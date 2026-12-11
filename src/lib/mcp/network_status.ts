import {
  ControllerStatus,
  Driver,
  InterviewStage,
  NodeStatus,
  ProtocolDataRate,
  RouteStatistics,
  RssiError,
  ZWaveNode,
  isRssiError,
  libVersion,
} from "zwave-js";
import { version } from "../const.js";

type JsonObject = Record<string, unknown>;

/** Returns the name of an enum member in snake case, e.g. `protocol_info`. */
const enumName = (enumObject: Record<number, string>, value: number) =>
  (enumObject[value] ?? String(value))
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();

const isInterviewComplete = (node: ZWaveNode) =>
  node.interviewStage === InterviewStage.Complete;

const interviewStageName = (node: ZWaveNode) =>
  enumName(InterviewStage, node.interviewStage);

/** Sets `rssi`, or `rssi_error` when the RSSI is an error value. */
const addRssi = (result: JsonObject, rssi: number | undefined) => {
  if (rssi === undefined) return;
  if (isRssiError(rssi)) {
    result.rssi_error = enumName(RssiError, rssi);
  } else {
    result.rssi = rssi;
  }
};

const formatHomeId = (homeId: number | undefined) =>
  homeId === undefined
    ? undefined
    : `0x${homeId.toString(16).padStart(8, "0")}`;

/** Returns the node ID, and the name and location when they are set. */
const formatNodeRef = (node: ZWaveNode): JsonObject => {
  const result: JsonObject = { node_id: node.id };
  if (node.name) result.name = node.name;
  if (node.location) result.location = node.location;
  return result;
};

const formatRoute = (
  driver: Driver,
  route: RouteStatistics | undefined,
): JsonObject | undefined => {
  if (route === undefined) return undefined;
  const result: JsonObject = {};
  addRssi(result, route.rssi);
  if (route.protocolDataRate !== undefined) {
    result.protocol_data_rate = enumName(
      ProtocolDataRate,
      route.protocolDataRate,
    );
  }
  // A repeater may have been removed from the network since the route was used.
  result.repeaters = route.repeaters.map((nodeId) => {
    const repeater = driver.controller.nodes.get(nodeId);
    return repeater ? formatNodeRef(repeater) : { node_id: nodeId };
  });
  return result;
};

const formatStatistics = (driver: Driver, node: ZWaveNode): JsonObject => {
  const statistics = node.statistics;
  const result: JsonObject = {};
  addRssi(result, statistics.rssi);
  if (statistics.rtt !== undefined) result.rtt = statistics.rtt;
  result.commands_dropped_tx = statistics.commandsDroppedTX;
  result.commands_dropped_rx = statistics.commandsDroppedRX;
  result.timeout_response = statistics.timeoutResponse;
  const lastWorkingRoute = formatRoute(driver, statistics.lwr);
  if (lastWorkingRoute) result.last_working_route = lastWorkingRoute;
  const nextToLastWorkingRoute = formatRoute(driver, statistics.nlwr);
  if (nextToLastWorkingRoute) {
    result.next_to_last_working_route = nextToLastWorkingRoute;
  }
  return result;
};

/** Returns the status of one node. */
export const formatNode = (driver: Driver, node: ZWaveNode): JsonObject => {
  const result: JsonObject = {
    ...formatNodeRef(node),
    status: enumName(NodeStatus, node.status),
    interview_complete: isInterviewComplete(node),
  };
  if (!isInterviewComplete(node)) {
    result.interview_stage = interviewStageName(node);
  }
  // A node restored from cache is only ready once it is known not to be dead.
  result.ready = node.ready;
  if (node.lastSeen) result.last_seen = node.lastSeen.toISOString();
  result.is_controller_node = node.isControllerNode;
  result.statistics = formatStatistics(driver, node);
  return result;
};

/** Returns an overview of the network, without listing every node. */
export const formatNetwork = (driver: Driver): JsonObject => {
  if (!driver.ready) {
    return {
      driver_ready: false,
      driver_version: libVersion,
      server_version: version,
    };
  }
  // The controller node is counted, like in the state of the websocket API.
  const nodes = [...driver.controller.nodes.values()];
  const deadNodes = nodes
    .filter((node) => node.status === NodeStatus.Dead)
    .map((node) => ({ ...formatNodeRef(node), status: "dead" }));
  const incompleteInterviewNodes = nodes
    .filter((node) => !isInterviewComplete(node))
    .map((node) => ({
      ...formatNodeRef(node),
      status: enumName(NodeStatus, node.status),
      interview_stage: interviewStageName(node),
    }));
  return {
    driver_ready: true,
    home_id: formatHomeId(driver.controller.homeId),
    driver_version: libVersion,
    server_version: version,
    controller_status: enumName(ControllerStatus, driver.controller.status),
    node_count: nodes.length,
    dead_count: deadNodes.length,
    asleep_count: nodes.filter((node) => node.status === NodeStatus.Asleep)
      .length,
    incomplete_interview_count: incompleteInterviewNodes.length,
    dead_nodes: deadNodes,
    incomplete_interview_nodes: incompleteInterviewNodes,
  };
};
