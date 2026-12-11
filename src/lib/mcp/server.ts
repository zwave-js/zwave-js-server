import type { IncomingMessage, ServerResponse } from "http";
import { format } from "util";
import type { Driver } from "zwave-js";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import * as z from "zod/v4";
import { applicationName, version } from "../const.js";
import type { Logger } from "../logger.js";
import { formatNetwork, formatNode } from "./network_status.js";

export const mcpPath = "/mcp";

const TOOL_DESCRIPTION =
  "Get the status of the Z-Wave network, for example when a Z-Wave device " +
  "is unavailable or does not respond. Without arguments, return the home ID, " +
  "the driver and server versions, the controller status, node counts, and " +
  "the dead nodes and nodes with an incomplete interview. With a node_id, " +
  "return the status of that node: whether it is alive, dead, asleep or " +
  "awake, its interview, when it was last seen, and its signal and route " +
  "statistics. RSSI values are in dBm and the round-trip time (rtt) is in " +
  "ms. A node with an incomplete interview may need to be " +
  "re-interviewed. A dead node with a complete interview does not need a " +
  "re-interview, even when it is not ready because it has not been heard " +
  "from since the driver started. This tool only reads what the driver " +
  "already knows and sends nothing to the network.";

const jsonResult = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data) }],
});

/** Creates an MCP server with the read-only tools for a driver. */
export const createMcpServer = (driver: Driver): McpServer => {
  const server = new McpServer({ name: applicationName, version });
  server.registerTool(
    "get_network_status",
    {
      title: "Get Z-Wave network status",
      description: TOOL_DESCRIPTION,
      inputSchema: z.object({
        node_id: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("The ID of a Z-Wave node to get the status of."),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ node_id }) => {
      if (node_id === undefined || !driver.ready) {
        return jsonResult(formatNetwork(driver));
      }
      const node = driver.controller.nodes.get(node_id);
      if (!node) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Node ${node_id} not found in the Z-Wave network`,
            },
          ],
          isError: true,
        };
      }
      return jsonResult(formatNode(driver, node));
    },
  );
  return server;
};

export type McpRequestHandler = ((
  req: IncomingMessage,
  res: ServerResponse,
) => void) & { close: () => Promise<void> };

/**
 * Creates a stateless Streamable HTTP request handler for the MCP server.
 * Every request is served by a fresh MCP server instance.
 */
export const createMcpRequestHandler = (
  driver: Driver,
  logger: Logger,
): McpRequestHandler => {
  const handler = createMcpHandler(() => createMcpServer(driver), {
    onerror: (error) => logger.warn(`MCP error: ${error.message}`),
    logger: {
      debug: (...args) => logger.debug(`MCP: ${format(...args)}`),
      warn: (...args) => logger.warn(`MCP: ${format(...args)}`),
    },
  });
  const nodeHandler = toNodeHandler(handler, {
    onerror: (error) => logger.error("MCP request failed", error),
  });
  const requestHandler = (req: IncomingMessage, res: ServerResponse) => {
    // toNodeHandler answers and reports its own errors. This only catches a
    // failure while writing the response, so make sure the response ends.
    nodeHandler(req, res).catch((error) => {
      logger.error("Writing the MCP response failed", error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  };
  return Object.assign(requestHandler, { close: () => handler.close() });
};
