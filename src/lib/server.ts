import { WebSocketServer, type WebSocket } from "ws";
import {
  getResponder,
  CiaoService,
  Protocol,
  Responder,
} from "@homebridge/ciao";
import {
  Driver,
  InclusionGrant,
  ZWaveError,
  ZWaveErrorCodes,
  getEnumMemberName,
} from "zwave-js";
import { libVersion } from "zwave-js";
import { DeferredPromise } from "alcalzone-shared/deferred-promise";
import { EventForwarder } from "./forward.js";
import { EventQueue } from "./event_queue.js";
import type * as OutgoingMessages from "./outgoing_message.js";
import { IncomingMessage } from "./incoming_message.js";
import { dumpLogConfig, dumpState } from "./state.js";
import { Server as HttpServer, createServer } from "http";
import { EventEmitter, once } from "events";
import {
  dnssdServiceType,
  version,
  minSchemaVersion,
  maxSchemaVersion,
  applicationName,
} from "./const.js";
import { NodeMessageHandler } from "./node/message_handler.js";
import { ControllerMessageHandler } from "./controller/message_handler.js";
import {
  BaseError,
  ErrorCode,
  SchemaIncompatibleError,
  UnknownCommandError,
} from "./error.js";
import { Instance } from "./instance.js";
import { ServerCommand } from "./command.js";
import { DriverMessageHandler } from "./driver/message_handler.js";
import {
  LogContexts,
  LoggingEventForwarder,
  preserveLogTransports,
} from "./logging.js";
import { BroadcastNodeMessageHandler } from "./broadcast_node/message_handler.js";
import { MulticastGroupMessageHandler } from "./multicast_group/message_handler.js";
import { EndpointMessageHandler } from "./endpoint/message_handler.js";
import { UtilsMessageHandler } from "./utils/message_handler.js";
import { inclusionUserCallbacks } from "./inclusion_user_callbacks.js";
import { MessageHandler } from "./message_handler.js";
import { ConfigManagerMessageHandler } from "./config_manager/message_handler.js";
import { ZnifferMessageHandler } from "./zniffer/message_handler.js";
import { stringifyReplacer } from "../util/stringify.js";
import type { McpRequestHandler } from "./mcp/server.js";

function getVersionData(driver: Driver): {
  homeId: number | undefined;
  driverVersion: string;
  serverVersion: string;
  minSchemaVersion: number;
  maxSchemaVersion: number;
} {
  return {
    homeId: driver.controller.homeId!,
    driverVersion: libVersion,
    serverVersion: version,
    minSchemaVersion: minSchemaVersion,
    maxSchemaVersion: maxSchemaVersion,
  };
}

export class Client {
  public receiveEvents = false;
  private _outstandingPing = false;
  public schemaVersion = minSchemaVersion;
  public receiveLogs = false;
  public additionalUserAgentComponents?: Record<string, string>;

  private instanceHandlers: Record<Instance, MessageHandler>;

  constructor(
    private socket: WebSocket,
    private clientsController: ClientsController,
    private driver: Driver,
    private logger: Logger,
    private remoteController: ZwavejsServerRemoteController,
  ) {
    socket.on("pong", () => {
      this._outstandingPing = false;
    });
    socket.on("message", (data: string) => this.receiveMessage(data));
    this.instanceHandlers = {
      [Instance.config_manager]: new ConfigManagerMessageHandler(this.driver),
      [Instance.controller]: new ControllerMessageHandler(
        this.clientsController,
        this.driver,
        this,
      ),
      [Instance.driver]: new DriverMessageHandler(
        this.remoteController,
        this.clientsController,
        this.logger,
        this.driver,
        this,
      ),
      [Instance.node]: new NodeMessageHandler(this.driver, this),
      [Instance.multicast_group]: new MulticastGroupMessageHandler(
        this.driver,
        this,
      ),
      [Instance.broadcast_node]: new BroadcastNodeMessageHandler(
        this.driver,
        this,
      ),
      [Instance.endpoint]: new EndpointMessageHandler(this.driver, this),
      [Instance.utils]: new UtilsMessageHandler(),
      [Instance.zniffer]: new ZnifferMessageHandler(driver, clientsController),
    };
  }

  get isConnected(): boolean {
    return this.socket.readyState === this.socket.OPEN;
  }

  private setSchemaVersion(schemaVersion: number) {
    // Handle schema version
    this.schemaVersion = schemaVersion;
    if (
      this.schemaVersion < minSchemaVersion ||
      this.schemaVersion > maxSchemaVersion
    ) {
      throw new SchemaIncompatibleError(this.schemaVersion);
    }
  }

  async receiveMessage(data: string) {
    let msg: IncomingMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      // We don't have the message ID. Just close it.
      this.logger.debug(`Unable to parse data: ${data}`);
      this.socket.close();
      return;
    }

    try {
      if (msg.command === ServerCommand.initialize) {
        this.setSchemaVersion(msg.schemaVersion);
        this.additionalUserAgentComponents = msg.additionalUserAgentComponents;
        this.sendResultSuccess(msg.messageId, {});
        return;
      }

      if (msg.command === ServerCommand.setApiSchema) {
        this.setSchemaVersion(msg.schemaVersion);
        this.sendResultSuccess(msg.messageId, {});
        return;
      }

      if (msg.command === ServerCommand.startListening) {
        this.sendResultSuccess(
          msg.messageId,
          { state: dumpState(this.driver, this.schemaVersion) },
          true,
        );
        this.receiveEvents = true;
        return;
      }

      if (msg.command === ServerCommand.updateLogConfig) {
        this.driver.updateLogConfig(
          preserveLogTransports(this.driver, msg.config),
        );
        this.sendResultSuccess(msg.messageId, {});
        return;
      }

      if (msg.command === ServerCommand.getLogConfig) {
        this.sendResultSuccess(msg.messageId, {
          config: dumpLogConfig(this.driver, this.schemaVersion),
        });
        return;
      }

      if (msg.command === ServerCommand.startListeningLogs) {
        this.receiveLogs = true;
        this.clientsController.configureLoggingEventForwarder(msg.filter);
        this.sendResultSuccess(msg.messageId, {});
        return;
      }

      if (msg.command === ServerCommand.stopListeningLogs) {
        this.receiveLogs = false;
        this.clientsController.cleanupLoggingEventForwarder();
        this.sendResultSuccess(msg.messageId, {});
        return;
      }

      const instance = msg.command.split(".")[0] as Instance;
      if (this.instanceHandlers[instance]) {
        return this.sendResultSuccess(
          msg.messageId,
          await this.instanceHandlers[instance].handle(msg),
        );
      }

      throw new UnknownCommandError(msg.command);
    } catch (err: unknown) {
      if (err instanceof BaseError) {
        this.logger.error("Message error", err);

        // name and stack are used to remove fields from args
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { errorCode, name, message, stack, ...args } = err;
        return this.sendResultError(msg.messageId, errorCode, message, args);
      }
      if (err instanceof ZWaveError) {
        this.logger.error("Z-Wave error", err);
        return this.sendResultZWaveError(msg.messageId, err.code, err.message);
      }

      let error: Error;

      if (err instanceof Error) {
        error = err;
      } else {
        error = new Error(`${err}`);
      }
      this.logger.error("Unexpected error", error);
      this.sendResultError(
        msg.messageId,
        ErrorCode.unknownError,
        error.stack ?? error.message,
        {},
      );
    }
  }

  sendVersion() {
    this.sendData({ type: "version", ...getVersionData(this.driver) });
  }

  sendResultSuccess(
    messageId: string,
    result: OutgoingMessages.OutgoingResultMessageSuccess["result"],
    compress = false,
  ) {
    this.sendData(
      { type: "result", success: true, messageId, result },
      compress,
    );
  }

  sendResultError(
    messageId: string,
    errorCode: Omit<ErrorCode, "zwaveError">,
    message: string,
    args: OutgoingMessages.JSONValue,
  ) {
    if (this.schemaVersion <= 31) {
      // `sendResultError` didn't support passing the error message before schema 32.
      // We `sendResultZWaveError` instead so that we can pass the error message in
      // for the client to consume and display.
      this.sendResultZWaveError(
        messageId,
        -1 as unknown as ZWaveErrorCodes,
        `${errorCode}: ${message}`,
      );
    } else {
      this.sendData({
        type: "result",
        success: false,
        messageId,
        errorCode,
        message,
        args,
      });
    }
  }

  sendResultZWaveError(
    messageId: string,
    zjsErrorCode: ZWaveErrorCodes,
    message: string,
  ) {
    if (this.schemaVersion <= 31) {
      this.sendData({
        type: "result",
        success: false,
        messageId,
        errorCode: ErrorCode.zwaveError,
        zwaveErrorCode: zjsErrorCode,
        zwaveErrorMessage: message,
      });
    } else {
      this.sendData({
        type: "result",
        success: false,
        messageId,
        errorCode: ErrorCode.zwaveError,
        zwaveErrorCode: zjsErrorCode,
        zwaveErrorCodeName: getEnumMemberName(ZWaveErrorCodes, zjsErrorCode),
        zwaveErrorMessage: message,
      });
    }
  }

  sendEvent(
    event: OutgoingMessages.OutgoingEvent,
    options?: {
      minSchemaVersion?: number;
      maxSchemaVersion?: number;
    },
  ) {
    if (this.schemaVersion < (options?.minSchemaVersion ?? 0)) return;
    if (this.schemaVersion > (options?.maxSchemaVersion ?? Infinity)) return;
    this.sendData({ type: "event", event });
  }

  trySendEvent(
    event: OutgoingMessages.OutgoingEvent,
    options?: {
      minSchemaVersion?: number;
      maxSchemaVersion?: number;
    },
  ) {
    if (!this.isConnected || !this.receiveEvents) return;
    this.sendEvent(event, options);
  }

  sendData(data: OutgoingMessages.OutgoingMessage, compress = false) {
    this.socket.send(JSON.stringify(data, stringifyReplacer), { compress });
  }

  checkAlive() {
    if (this._outstandingPing) {
      this.disconnect();
      return;
    }
    this._outstandingPing = true;
    this.socket.ping();
  }

  disconnect() {
    this.socket.close();
  }
}

export class ClientsController extends EventEmitter {
  public clients: Array<Client> = [];
  private pingInterval?: NodeJS.Timeout;
  private eventForwarder?: EventForwarder;
  private cleanupScheduled = false;
  private loggingEventForwarder?: LoggingEventForwarder;
  public grantSecurityClassesPromise?: DeferredPromise<InclusionGrant | false>;
  public validateDSKAndEnterPinPromise?: DeferredPromise<string | false>;

  /**
   * Queue of outgoing events
   */
  private eventQueue: EventQueue;

  constructor(
    public driver: Driver,
    private logger: Logger,
    private remoteController: ZwavejsServerRemoteController,
  ) {
    super();
    this.eventQueue = new EventQueue((error) => this.logEventError(error));
  }

  private logEventError(error: unknown) {
    this.logger.error(
      "Error sending event to clients",
      error instanceof Error ? error : new Error(`${error}`),
    );
  }

  addSocket(socket: WebSocket) {
    // Attach this first so that closing the socket below can never emit an
    // unhandled error event.
    socket.on("error", (error) => {
      this.logger.error("Client socket error", error);
    });

    if (!this.driver.ready) {
      // sendVersion() below reads driver.controller, which omits the home ID
      // or throws while the controller is gone. start() gates on driver.ready
      // too, but only once, at startup.
      this.logger.info("Rejecting new client, driver is not ready");
      socket.close(1013, "Driver is not ready");
      return;
    }

    this.logger.debug("New client");
    const client = new Client(
      socket,
      this,
      this.driver,
      this.logger,
      this.remoteController,
    );
    socket.on("close", (code, reason) => {
      this.logger.info("Client disconnected");
      this.logger.debug(`Code ${code}: ${reason}`);
      this.scheduleClientCleanup();
    });
    client.sendVersion();
    this.clients.push(client);

    if (this.pingInterval === undefined) {
      this.pingInterval = setInterval(() => {
        const newClients = [];

        for (const client of this.clients) {
          if (client.isConnected) {
            newClients.push(client);
          } else {
            client.disconnect();
          }
        }

        this.clients = newClients;
      }, 30000);
    }

    if (this.eventForwarder === undefined) {
      this.eventForwarder = new EventForwarder(this);
      this.eventForwarder.start();
    }
  }

  get loggingEventForwarderStarted(): boolean {
    return this.loggingEventForwarder?.started === true;
  }

  public restartLoggingEventForwarderIfNeeded() {
    this.loggingEventForwarder?.restartIfNeeded();
  }

  public configureLoggingEventForwarder(filter?: Partial<LogContexts>) {
    if (this.loggingEventForwarder === undefined) {
      this.loggingEventForwarder = new LoggingEventForwarder(
        this,
        this.driver,
        this.logger,
      );
    }
    if (!this.loggingEventForwarderStarted) {
      this.loggingEventForwarder?.start(filter);
    }
  }

  public cleanupLoggingEventForwarder() {
    if (
      this.clients.filter((cl) => cl.receiveLogs).length == 0 &&
      this.loggingEventForwarderStarted
    ) {
      this.loggingEventForwarder?.stop();
    }
  }

  private scheduleClientCleanup() {
    if (this.cleanupScheduled) {
      return;
    }
    this.cleanupScheduled = true;
    setTimeout(() => this.cleanupClients(), 0);
  }

  private cleanupClients() {
    this.cleanupScheduled = false;
    this.clients = this.clients.filter((cl) => cl.isConnected);
    this.cleanupLoggingEventForwarder();
  }

  public sendEventToListeningClients(
    event:
      | OutgoingMessages.OutgoingEvent
      | ((client: Client) => OutgoingMessages.OutgoingEvent),
    options?: {
      minSchemaVersion?: number;
      maxSchemaVersion?: number;
      lazy?: boolean;
    },
  ) {
    // Determine recipients ahead of time to avoid a data race when event handling takes long
    const recipients = this.clients.filter(
      (client) =>
        client.isConnected &&
        client.receiveEvents &&
        client.schemaVersion >= (options?.minSchemaVersion ?? 0) &&
        client.schemaVersion <= (options?.maxSchemaVersion ?? Infinity),
    );

    // Forward one event per event loop operation - in case the `event()` function does expensive work.
    for (const client of recipients) {
      let eventPayload = event;
      if (options?.lazy === false && typeof event === "function") {
        try {
          eventPayload = event(client);
        } catch (error) {
          this.logEventError(error);
          continue;
        }
      }
      this.eventQueue.push(() => {
        if (!client.isConnected) return;
        client.sendEvent(
          typeof eventPayload === "function"
            ? eventPayload(client)
            : eventPayload,
          options,
        );
      });
    }
  }

  disconnect() {
    if (this.pingInterval !== undefined) {
      clearInterval(this.pingInterval);
    }
    this.pingInterval = undefined;
    this.eventQueue.clear();
    this.clients.forEach((client) => client.disconnect());
    this.clients = [];
    this.cleanupLoggingEventForwarder();
  }
}

interface ZwavejsServerOptions {
  port?: number;
  host?: string;
  logger?: Logger;
  enableDNSServiceDiscovery?: boolean;
  /** Serve a read-only MCP server over Streamable HTTP on the `/mcp` path */
  enableMcp?: boolean;
}

export interface Logger {
  error(message: string | Error, error?: Error): void;
  warn(message: string): void;
  info(message: string): void;
  debug(message: string): void;
}

/**
 * This class allows the hard reset driver command to be passed to the
 * ClientsController, Client, and Message Handler instances without
 * providing access to the base server and eventing system.
 */
export class ZwavejsServerRemoteController {
  constructor(
    private driver: Driver,
    private zwaveJsServer: ZwavejsServer,
  ) {}

  public async hardResetController() {
    await this.driver.hardReset();
    this.zwaveJsServer.emit("hard reset");
  }
}

export class ZwavejsServer extends EventEmitter {
  private server?: HttpServer;
  private wsServer?: WebSocketServer;
  private mcpHandler?: McpRequestHandler;
  private destroyed = false;
  private sockets?: ClientsController;
  private logger: Logger;
  private defaultPort: number = 3000;
  private responder?: Responder;
  private service?: CiaoService;
  private remoteController: ZwavejsServerRemoteController;

  constructor(
    private driver: Driver,
    private options: ZwavejsServerOptions = {},
  ) {
    super();
    this.remoteController = new ZwavejsServerRemoteController(driver, this);
    this.logger = options.logger ?? console;
  }

  async start(shouldSetInclusionUserCallbacks: boolean = false) {
    if (!this.driver.ready) {
      throw new Error("Cannot start server when driver not ready");
    }

    this.destroyed = false;
    this.driver.updateUserAgent({ [applicationName]: version });
    // Load the MCP SDK only when the MCP server is enabled.
    const mcp = this.options.enableMcp
      ? await import("./mcp/server.js")
      : undefined;
    // Don't start a server that was destroyed while the SDK was loading.
    if (this.destroyed) return;
    this.server = createServer();
    if (mcp) {
      const { createMcpRequestHandler, mcpPath } = mcp;
      const mcpHandler = createMcpRequestHandler(this.driver, this.logger);
      this.mcpHandler = mcpHandler;
      this.server.on("request", (req, res) => {
        if (req.url?.split("?")[0] === mcpPath) {
          mcpHandler(req, res);
        } else {
          res.writeHead(404).end();
        }
      });
    }
    this.wsServer = new WebSocketServer({
      server: this.server,
      perMessageDeflate: true,
    });

    this.sockets = new ClientsController(
      this.driver,
      this.logger,
      this.remoteController,
    );
    if (shouldSetInclusionUserCallbacks) {
      this.setInclusionUserCallbacks();
    }
    this.wsServer.on("connection", (socket) => this.sockets!.addSocket(socket));

    const port = this.options.port || this.defaultPort;
    const host = this.options.host;
    const localEndpointString = `${host ?? "<all interfaces>"}:${port}`;

    this.logger.debug(`Starting server on ${localEndpointString}`);

    this.wsServer.on("error", this.onError.bind(this, this.wsServer));
    this.server.on("error", this.onError.bind(this, this.server));
    this.server.listen(port, host);
    await once(this.server, "listening");
    this.emit("listening");
    this.logger.info(`ZwaveJS server listening on ${localEndpointString}`);
    if (this.mcpHandler) {
      this.logger.info(`MCP server enabled on path ${this.mcpHandler.path}`);
    }
    if (this.options.enableDNSServiceDiscovery) {
      this.responder = getResponder();
      this.service = this.responder.createService({
        name: this.driver.controller.homeId!.toString(),
        port,
        type: dnssdServiceType,
        protocol: Protocol.TCP,
        txt: getVersionData(this.driver),
      });
      this.service.advertise().then(() => {
        this.logger.info(`DNS Service Discovery enabled`);
      });
    }
  }

  setInclusionUserCallbacks(): void {
    if (this.sockets === undefined) {
      throw new Error(
        "Server must be started before setting the inclusion user callbacks",
      );
    }
    this.driver.updateOptions({
      inclusionUserCallbacks: inclusionUserCallbacks(this.sockets),
    });
  }

  private onError(sourceClass: EventEmitter, error: Error) {
    this.emit("error", error, sourceClass);
    this.logger.error(error);
  }

  async destroy() {
    this.destroyed = true;
    this.logger.debug(`Closing server...`);
    if (this.sockets) {
      this.sockets.disconnect();
      this.sockets.removeAllListeners();
      delete this.sockets;
    }
    if (this.wsServer) {
      this.wsServer.close();
      await once(this.wsServer, "close");
      this.wsServer.removeAllListeners();
      delete this.wsServer;
    }
    if (this.server) {
      const closed = once(this.server, "close");
      this.server.close();
      // Close the MCP handler after the server stopped accepting requests.
      if (this.mcpHandler) {
        await this.mcpHandler.close();
        delete this.mcpHandler;
      }
      await closed;
      this.server.removeAllListeners();
      delete this.server;
    }
    if (this.service) {
      await this.service.end();
      await this.service.destroy();
      this.service.removeAllListeners();
      delete this.service;
    }
    if (this.responder) {
      await this.responder.shutdown();
      delete this.responder;
    }
    this.logger.info(`Server closed`);
  }
}
