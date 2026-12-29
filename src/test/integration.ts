import * as assert from "assert";
import dns from "node:dns";
import { EventEmitter } from "node:events";
import ws from "ws";
import { ConditionalDeviceConfig } from "@zwave-js/config";
import type { LogConfig } from "@zwave-js/core";
import Transport from "winston-transport";
import {
  ControllerStatus,
  InterviewStage,
  NodeStatus,
  ProtocolDataRate,
  RemoveNodeReason,
  RssiError,
  libVersion,
} from "zwave-js";
import {
  Client as McpClient,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { ZwavejsServer } from "../lib/server.js";
import { createMockDriver } from "../mock/index.js";
import { minSchemaVersion, maxSchemaVersion } from "../lib/const.js";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const serverVersion: string = require("../../package.json").version;

dns.setDefaultResultOrder("ipv4first");

const PORT = 45001;
const MCP_PORT = 45002;
type LogTransport = LogConfig["transports"][number];

const createNextMessage = (socket: ws) => {
  let waitingListener: ((msg: unknown) => void) | undefined;
  const pendingMessages: unknown[] = [];

  socket.on("message", (data: string) => {
    const msg = JSON.parse(data);
    if (!waitingListener) {
      pendingMessages.push(msg);
      return;
    }
    const listener = waitingListener;
    waitingListener = undefined;
    listener(msg);
  });

  return () => {
    if (pendingMessages.length) {
      return pendingMessages.splice(0, 1)[0];
    }
    return new Promise((resolve) => {
      waitingListener = resolve;
    });
  };
};

const waitForResult = async (
  nextMessage: ReturnType<typeof createNextMessage>,
  messageId: string,
) => {
  for (;;) {
    const message = await Promise.race([
      nextMessage(),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                `Timed out while waiting for result message ${messageId}`,
              ),
            ),
          5000,
        ),
      ),
    ]);
    if (
      typeof message === "object" &&
      message !== undefined &&
      message !== null &&
      "type" in message &&
      message.type === "result" &&
      "messageId" in message &&
      message.messageId === messageId
    ) {
      return message;
    }
  }
};

class MockTransport extends Transport {
  public log(_info: unknown, next: () => void): void {
    next();
  }
}

const runTest = async () => {
  const driver = createMockDriver();
  const customTransport = new MockTransport() as LogTransport;
  driver.updateLogConfig({ transports: [customTransport] });
  const server = new ZwavejsServer(driver, { port: PORT });
  await server.start(true);
  let socket: ws | undefined = undefined;

  try {
    socket = new ws(`ws://localhost:${PORT}`);
    const nextMessage = createNextMessage(socket);
    await new Promise((resolve) => socket!.once("open", resolve));

    assert.deepEqual(await nextMessage(), {
      driverVersion: libVersion,
      homeId: 1,
      serverVersion,
      minSchemaVersion: minSchemaVersion,
      maxSchemaVersion: maxSchemaVersion,
      type: "version",
    });

    socket.send(
      JSON.stringify({
        command: "initialize",
        messageId: "initialize",
        schemaVersion: maxSchemaVersion,
      }),
    );

    assert.deepEqual(await nextMessage(), {
      type: "result",
      success: true,
      messageId: "initialize",
      result: {},
    });

    socket.send(
      JSON.stringify({
        messageId: "my-msg-id!",
        command: "start_listening",
      }),
    );

    assert.deepEqual(await nextMessage(), {
      type: "result",
      success: true,
      messageId: "my-msg-id!",
      result: {
        state: {
          driver: {
            logConfig: { enabled: true, level: "debug" },
            statisticsEnabled: true,
            ready: true,
            allNodesReady: true,
            configVersion: "0.0.0-mock",
            serialPort: "/dev/serial/by-id/usb-mock",
          },
          controller: { homeId: 1, status: ControllerStatus.Ready },
          nodes: [],
        },
      },
    });

    socket.send(
      JSON.stringify({
        messageId: "start-listening-logs",
        command: "driver.start_listening_logs",
      }),
    );

    assert.deepEqual(await nextMessage(), {
      type: "result",
      success: true,
      messageId: "start-listening-logs",
      result: {},
    });

    assert.equal(
      driver.getLogConfig().transports?.includes(customTransport),
      true,
    );
    assert.equal(driver.getLogConfig().transports?.length, 2);

    socket.send(
      JSON.stringify({
        messageId: "update-log-config",
        command: "driver.update_log_config",
        config: {
          enabled: true,
          level: "info",
          transports: [],
        },
      }),
    );

    assert.deepEqual(await nextMessage(), {
      type: "event",
      event: {
        source: "driver",
        event: "log config updated",
        config: {
          enabled: true,
          level: "info",
        },
      },
    });

    assert.deepEqual(await waitForResult(nextMessage, "update-log-config"), {
      type: "result",
      success: true,
      messageId: "update-log-config",
      result: {},
    });

    assert.equal(driver.getLogConfig().level, "info");
    assert.equal(
      driver.getLogConfig().transports?.includes(customTransport),
      true,
    );
    assert.equal(driver.getLogConfig().transports?.length, 2);

    socket.send(
      JSON.stringify({
        messageId: "stop-listening-logs",
        command: "driver.stop_listening_logs",
      }),
    );

    assert.deepEqual(await nextMessage(), {
      type: "result",
      success: true,
      messageId: "stop-listening-logs",
      result: {},
    });

    assert.deepEqual(driver.getLogConfig().transports, [customTransport]);

    // A client that connects while the driver is not ready is refused, because
    // the version message we send on connect needs the home ID.
    const mockDriver = driver as unknown as { ready: boolean };
    mockDriver.ready = false;
    const rejectedSocket = new ws(`ws://localhost:${PORT}`);
    try {
      const rejectedMessages: unknown[] = [];
      rejectedSocket.on("message", (data: string) =>
        rejectedMessages.push(JSON.parse(data)),
      );
      const closeCode = await new Promise<number>((resolve, reject) => {
        rejectedSocket.once("close", resolve);
        rejectedSocket.once("error", reject);
        setTimeout(
          () => reject(new Error("Client was not refused within 5 seconds")),
          5000,
        ).unref();
      });
      assert.equal(closeCode, 1013);
      assert.deepEqual(rejectedMessages, []);
    } finally {
      rejectedSocket.close();
      mockDriver.ready = true;
    }

    // Without enableMcp, plain HTTP requests are not handled.
    const httpServer = (server as unknown as { server: import("http").Server })
      .server;
    assert.equal(httpServer.listenerCount("request"), 0);

    console.log("Integration tests passed :)");
  } finally {
    if (socket) {
      socket.close();
    }
    await server.destroy();
  }
};

const mockNode = (id: number, overrides: Record<string, unknown> = {}) =>
  Object.assign(new EventEmitter(), {
    id,
    name: undefined,
    location: undefined,
    status: NodeStatus.Alive,
    ready: true,
    interviewStage: InterviewStage.Complete,
    lastSeen: undefined,
    isControllerNode: false,
    statistics: {
      commandsTX: 0,
      commandsRX: 0,
      commandsDroppedTX: 0,
      commandsDroppedRX: 0,
      timeoutResponse: 0,
    },
    ...overrides,
  });

const parseToolResult = (result: unknown) => {
  const { content, isError } = result as {
    content: { type: string; text: string }[];
    isError?: boolean;
  };
  assert.equal(isError, undefined);
  assert.equal(content.length, 1);
  return JSON.parse(content[0].text);
};

const connectMcpClient = async (
  options?: ConstructorParameters<typeof McpClient>[1],
) => {
  const client = new McpClient(
    { name: "integration-test", version: "1.0.0" },
    options,
  );
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL(`http://localhost:${MCP_PORT}/mcp`),
    ),
  );
  return client;
};

const runMcpTest = async () => {
  const driver = createMockDriver();
  const mockNodes = driver.controller.nodes as unknown as Map<number, unknown>;
  for (const node of [
    mockNode(1, { isControllerNode: true }),
    mockNode(2, {
      name: "Kitchen light",
      location: "Kitchen",
      lastSeen: new Date("2026-12-09T10:00:00.000Z"),
      statistics: {
        commandsTX: 10,
        commandsRX: 9,
        commandsDroppedTX: 1,
        commandsDroppedRX: 0,
        timeoutResponse: 2,
        rtt: 31.5,
        rssi: -70,
        lwr: {
          protocolDataRate: ProtocolDataRate.ZWave_100k,
          repeaters: [3, 9],
          rssi: -65,
        },
        nlwr: {
          protocolDataRate: ProtocolDataRate.ZWave_40k,
          repeaters: [],
          rssi: RssiError.NoSignalDetected,
        },
      },
    }),
    mockNode(3, { name: "Hallway sensor", status: NodeStatus.Asleep }),
    // A dead node restored from cache has a complete interview, but is not ready.
    mockNode(4, { name: "Garage door", status: NodeStatus.Dead, ready: false }),
    mockNode(5, {
      status: NodeStatus.Unknown,
      ready: false,
      interviewStage: InterviewStage.NodeInfo,
    }),
  ]) {
    mockNodes.set(node.id, node);
  }

  const server = new ZwavejsServer(driver, { port: MCP_PORT, enableMcp: true });
  await server.start();
  const clients: McpClient[] = [];
  let socket: ws | undefined = undefined;

  try {
    // The websocket API keeps working next to the MCP server.
    socket = new ws(`ws://localhost:${MCP_PORT}`);
    const nextMessage = createNextMessage(socket);
    await new Promise((resolve) => socket!.once("open", resolve));
    assert.equal(((await nextMessage()) as { type: string }).type, "version");

    // Other paths are not served.
    assert.equal(
      (await fetch(`http://localhost:${MCP_PORT}/other`)).status,
      404,
    );

    // The server is stateless, so there is no stream to open with GET.
    assert.equal((await fetch(`http://localhost:${MCP_PORT}/mcp`)).status, 405);

    // A client of a 2025 protocol revision, which opens with initialize.
    const client = await connectMcpClient();
    clients.push(client);
    assert.deepEqual(client.getServerVersion()?.name, "zwave-js-server");

    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ["get_network_status"],
    );
    assert.deepEqual(tools[0].annotations, {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });

    assert.deepEqual(
      parseToolResult(
        await client.callTool({ name: "get_network_status", arguments: {} }),
      ),
      {
        driver_ready: true,
        home_id: "0x00000001",
        driver_version: libVersion,
        server_version: serverVersion,
        controller_status: "ready",
        node_count: 5,
        dead_count: 1,
        asleep_count: 1,
        incomplete_interview_count: 1,
        dead_nodes: [{ node_id: 4, name: "Garage door", status: "dead" }],
        incomplete_interview_nodes: [
          { node_id: 5, status: "unknown", interview_stage: "node_info" },
        ],
      },
    );

    assert.deepEqual(
      parseToolResult(
        await client.callTool({
          name: "get_network_status",
          arguments: { node_id: 2 },
        }),
      ),
      {
        node_id: 2,
        name: "Kitchen light",
        location: "Kitchen",
        status: "alive",
        interview_complete: true,
        ready: true,
        last_seen: "2026-12-09T10:00:00.000Z",
        is_controller_node: false,
        statistics: {
          rssi: -70,
          rtt: 31.5,
          commands_dropped_tx: 1,
          commands_dropped_rx: 0,
          timeout_response: 2,
          last_working_route: {
            rssi: -65,
            protocol_data_rate: "zwave_100k",
            repeaters: [{ node_id: 3, name: "Hallway sensor" }, { node_id: 9 }],
          },
          next_to_last_working_route: {
            rssi_error: "no_signal_detected",
            protocol_data_rate: "zwave_40k",
            repeaters: [],
          },
        },
      },
    );

    assert.deepEqual(
      parseToolResult(
        await client.callTool({
          name: "get_network_status",
          arguments: { node_id: 5 },
        }),
      ),
      {
        node_id: 5,
        status: "unknown",
        interview_complete: false,
        interview_stage: "node_info",
        ready: false,
        is_controller_node: false,
        statistics: {
          commands_dropped_tx: 0,
          commands_dropped_rx: 0,
          timeout_response: 0,
        },
      },
    );

    assert.deepEqual(
      parseToolResult(
        await client.callTool({
          name: "get_network_status",
          arguments: { node_id: 4 },
        }),
      ),
      {
        node_id: 4,
        name: "Garage door",
        status: "dead",
        interview_complete: true,
        ready: false,
        is_controller_node: false,
        statistics: {
          commands_dropped_tx: 0,
          commands_dropped_rx: 0,
          timeout_response: 0,
        },
      },
    );

    const unknownNode = (await client.callTool({
      name: "get_network_status",
      arguments: { node_id: 42 },
    })) as { content: { text: string }[]; isError?: boolean };
    assert.equal(unknownNode.isError, true);
    assert.match(unknownNode.content[0].text, /Node 42 not found/);

    // The input schema rejects node IDs that are not positive integers.
    for (const nodeId of [0, -1, 1.5, "2"]) {
      const invalid = (await client.callTool({
        name: "get_network_status",
        arguments: { node_id: nodeId },
      })) as { isError?: boolean };
      assert.equal(invalid.isError, true);
    }

    // A driver that is not ready gives a normal result that says so.
    const mockDriver = driver as unknown as { ready: boolean };
    mockDriver.ready = false;
    try {
      assert.deepEqual(
        parseToolResult(
          await client.callTool({
            name: "get_network_status",
            arguments: { node_id: 2 },
          }),
        ),
        {
          driver_ready: false,
          driver_version: libVersion,
          server_version: serverVersion,
        },
      );
    } finally {
      mockDriver.ready = true;
    }

    // Clients of the current protocol revision are served too.
    const modernClient = await connectMcpClient({
      versionNegotiation: { mode: "auto" },
    });
    clients.push(modernClient);
    assert.deepEqual(
      (await modernClient.listTools()).tools.map((tool) => tool.name),
      ["get_network_status"],
    );

    console.log("MCP integration tests passed :)");
  } finally {
    for (const client of clients) {
      await client.close();
    }
    if (socket) {
      socket.close();
    }
    await server.destroy();
  }
};

const runDestroyDuringStartTest = async () => {
  // A server destroyed while the MCP SDK is loading does not start listening.
  const server = new ZwavejsServer(createMockDriver(), {
    port: MCP_PORT,
    enableMcp: true,
  });
  const started = server.start();
  await server.destroy();
  await started;
  const httpServer = (server as unknown as { server?: import("http").Server })
    .server;
  assert.equal(httpServer, undefined);
  console.log("MCP destroy during start test passed :)");
};

const withTimeout = async <T>(promise: T | Promise<T>, name: string) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Timed out while waiting for ${name}`)),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

const runNodeStateOmitsParamInformationTest = async () => {
  const deviceConfig = new ConditionalDeviceConfig("test.json", true, {
    manufacturer: "Test Manufacturer",
    manufacturerId: "0x0001",
    label: "Test Device",
    description: "Device with config parameters",
    devices: [{ productType: "0x0002", productId: "0x0003" }],
    firmwareVersion: { min: "0.0", max: "255.255" },
    endpoints: {
      "0": { label: "Root" },
      "1": {
        label: "Relay",
        paramInformation: [
          {
            "#": "2",
            label: "Relay mode",
            valueSize: 1,
            minValue: 0,
            maxValue: 1,
            defaultValue: 0,
          },
        ],
      },
    },
    associations: { "1": { label: "Lifeline", maxNodes: 5, isLifeline: true } },
    paramInformation: [
      {
        "#": "1",
        label: "LED",
        valueSize: 1,
        minValue: 0,
        maxValue: 1,
        defaultValue: 0,
      },
    ],
  }).evaluate();
  assert.equal(deviceConfig.paramInformation?.size, 1);
  assert.equal(deviceConfig.endpoints?.get(1)?.paramInformation?.size, 1);

  // Set up a server with one node that uses this device config
  const node = mockNode(2, {
    nodeId: 2,
    index: 0,
    deviceConfig,
    getAllEndpoints: () => [],
    getDefinedValueIDs: () => [],
    getSupportedCCInstances: () => [],
    getHighestSecurityClass: () => undefined,
    tryGetNode: () => node,
  });
  const driver = createMockDriver();
  (driver.controller.nodes as unknown as Map<number, unknown>).set(2, node);
  Object.assign(driver, {
    configManager: { lookupDevice: async () => deviceConfig },
  });
  Object.assign(driver.controller.nodes, { getOrThrow: () => node });

  const server = new ZwavejsServer(driver, { port: PORT });
  await server.start();

  try {
    for (const schemaVersion of new Set([
      minSchemaVersion,
      53,
      54,
      maxSchemaVersion,
    ])) {
      const hasParamInformation = schemaVersion < 54;
      const socket = new ws(`ws://localhost:${PORT}`);
      try {
        const nextMessage = createNextMessage(socket);
        await withTimeout(
          nextMessage(),
          `version message, schema ${schemaVersion}`,
        );
        const sendCommand = async (command: string, args: object = {}) => {
          socket.send(JSON.stringify({ messageId: command, command, ...args }));
          const response = (await waitForResult(nextMessage, command)) as any;
          assert.equal(response.success, true, `${command} failed`);
          return response.result;
        };
        const nextEvent = (event: string) =>
          withTimeout(
            (async () => {
              for (;;) {
                const message = (await nextMessage()) as any;
                if (message.event?.event === event) return message.event;
              }
            })(),
            `"${event}" event, schema ${schemaVersion}`,
          );
        await sendCommand("initialize", { schemaVersion });

        // Collect the node state from every command and event that sends it
        const nodeStates: Record<string, any> = {
          start_listening: (await sendCommand("start_listening")).state
            .nodes[0],
          "node.get_state": (await sendCommand("node.get_state", { nodeId: 2 }))
            .state,
          "endpoint.get_node_unsafe": (
            await sendCommand("endpoint.get_node_unsafe", { nodeId: 2 })
          ).node,
          "endpoint.try_get_node": (
            await sendCommand("endpoint.try_get_node", { nodeId: 2 })
          ).node,
        };
        node.emit("ready", node);
        nodeStates["ready"] = (await nextEvent("ready")).nodeState;
        driver.controller.emit("node added", node as any, {} as any);
        nodeStates["node added"] = (await nextEvent("node added")).node;
        driver.controller.emit(
          "node removed",
          node as any,
          RemoveNodeReason.Excluded,
        );
        nodeStates["node removed"] = (await nextEvent("node removed")).node;

        for (const [source, state] of Object.entries(nodeStates)) {
          const message = `${source}, schema ${schemaVersion}`;
          assert.equal(
            "paramInformation" in state.deviceConfig,
            hasParamInformation,
            message,
          );
          assert.equal(state.deviceConfig.label, "Test Device", message);
          assert.equal(
            state.deviceConfig.endpoints["0"].label,
            "Root",
            message,
          );
          assert.equal(
            state.deviceConfig.endpoints["1"].label,
            "Relay",
            message,
          );
          assert.equal(
            "paramInformation" in state.deviceConfig.endpoints["1"],
            hasParamInformation,
            message,
          );
          assert.equal(
            state.deviceConfig.associations["1"].label,
            "Lifeline",
            message,
          );
          if (hasParamInformation) {
            for (const config of [
              state.deviceConfig,
              state.deviceConfig.endpoints["1"],
            ]) {
              assert.equal(
                Object.keys(config.paramInformation._map).length,
                1,
                message,
              );
            }
          }
        }

        // A device config that a client looks up explicitly stays complete
        const { config } = await sendCommand("config_manager.lookup_device", {
          manufacturerId: 1,
          productType: 2,
          productId: 3,
        });
        assert.equal(Object.keys(config.paramInformation._map).length, 1);
        assert.equal(
          Object.keys(config.endpoints["1"].paramInformation._map).length,
          1,
        );
      } finally {
        socket.close();
      }
    }
    console.log("Node state omits paramInformation test passed :)");
  } finally {
    await server.destroy();
  }
};

const runAllTests = async () => {
  await runTest();
  await runNodeStateOmitsParamInformationTest();
  await runMcpTest();
  await runDestroyDuringStartTest();
};

runAllTests();
