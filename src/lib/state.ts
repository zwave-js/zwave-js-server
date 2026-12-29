import {
  ControllerStatus,
  Driver,
  ZWaveNode,
  Endpoint,
  EndpointGroup,
  TranslatedValueID,
  ValueMetadata,
  DeviceClass,
  CommandClass,
  InterviewStage,
  ZWaveLibraryTypes,
  FunctionType,
  ValueType,
  NodeStatus,
  DataRate,
  ZWavePlusNodeType,
  ZWavePlusRoleType,
  FLiRS,
  ProtocolVersion,
  Protocols,
  NodeType,
  NodeStatistics,
  ControllerStatistics,
  InclusionState,
  FoundNode,
  RebuildRoutesStatus,
  getEnumMemberName,
} from "zwave-js";
import { DeviceConfig, EndpointConfig } from "@zwave-js/config";
import {
  type AllowedValue,
  BasicDeviceClass,
  CommandClasses,
  ConfigurationMetadata,
  ConfigValue,
  ConfigValueFormat,
  dskToString,
  LogConfig,
  LongRangeChannel,
  MaybeNotKnown,
  RFRegion,
  SecurityClass,
  UnknownZWaveChipType,
  ValueChangeOptions,
  ValueMetadataAny,
  ValueMetadataBoolean,
  ValueMetadataBuffer,
  ValueMetadataDuration,
  ValueMetadataNumeric,
  ValueMetadataString,
  ZWaveApiVersion,
} from "@zwave-js/core";
import { numberFromLogLevel } from "../util/logger.js";

type Modify<T, R> = Omit<T, keyof R> & R;

type LogConfigState = Omit<LogConfig, "transports">;

export interface DriverStateSchema0 {
  logConfig: LogConfigState;
  statisticsEnabled: boolean;
}

export interface DriverStateSchema47 extends DriverStateSchema0 {
  ready: boolean;
  allNodesReady: boolean;
  configVersion: string;
}

export interface DriverStateSchema53 extends DriverStateSchema47 {
  serialPort?: string;
}

export type DriverState =
  | DriverStateSchema0
  | DriverStateSchema47
  | DriverStateSchema53;

export interface ControllerStateSchema0 {
  libraryVersion?: string;
  type?: ZWaveLibraryTypes;
  homeId?: number;
  ownNodeId?: number;
  isSecondary?: boolean;
  isUsingHomeIdFromOtherNetwork?: boolean;
  isSISPresent?: boolean;
  wasRealPrimary?: boolean;
  isStaticUpdateController?: boolean;
  isSlave?: boolean;
  serialApiVersion?: string;
  manufacturerId?: number;
  productType?: number;
  productId?: number;
  supportedFunctionTypes?: readonly FunctionType[];
  sucNodeId?: number;
  supportsTimers?: boolean;
  isHealNetworkActive: boolean;
  statistics: ControllerStatistics;
  inclusionState: InclusionState;
}

export type ControllerStateSchema16 = Omit<
  Modify<
    ControllerStateSchema0,
    {
      sdkVersion?: string;
      firmwareVersion?: string;
    }
  >,
  "libraryVersion" | "serialApiVersion"
>;

export type ControllerStateSchema22 = Omit<
  Modify<
    ControllerStateSchema16,
    {
      isPrimary?: boolean;
      isSUC?: boolean;
      nodeType?: NodeType;
    }
  >,
  "isSlave" | "isSecondary" | "isStaticUpdateController"
>;

export interface ControllerStateSchema25 extends ControllerStateSchema22 {
  rfRegion?: RFRegion;
}

export interface ControllerStateSchema31 extends ControllerStateSchema25 {
  status: ControllerStatus;
}

export type ControllerStateSchema32 = Omit<
  Modify<ControllerStateSchema31, { isRebuildingRoutes: boolean }>,
  "isHealNetworkActive"
>;

export type ControllerStateSchema34 = ControllerStateSchema32 & {
  rebuildRoutesProgress?: ReadonlyMap<number, RebuildRoutesStatus>;
};

export type ControllerStateSchema35 = ControllerStateSchema34 & {
  supportsLongRange: MaybeNotKnown<boolean>;
};

export type ControllerStateSchema36 = ControllerStateSchema35 & {
  maxLongRangePowerlevel: MaybeNotKnown<number>;
  longRangeChannel: MaybeNotKnown<LongRangeChannel>;
  supportsLongRangeAutoChannelSelection: MaybeNotKnown<boolean>;
};

export type ControllerStateSchema47 = ControllerStateSchema36 & {
  isSIS: MaybeNotKnown<boolean>;
  maxPayloadSize: MaybeNotKnown<number>;
  maxPayloadSizeLR: MaybeNotKnown<number>;
  zwaveApiVersion: MaybeNotKnown<ZWaveApiVersion>;
  zwaveChipType: MaybeNotKnown<string | UnknownZWaveChipType>;
};

export type ControllerState =
  | ControllerStateSchema0
  | ControllerStateSchema16
  | ControllerStateSchema22
  | ControllerStateSchema25
  | ControllerStateSchema31
  | ControllerStateSchema32
  | ControllerStateSchema34
  | ControllerStateSchema35
  | ControllerStateSchema36
  | ControllerStateSchema47;

export interface ZwaveState {
  driver: DriverState;
  controller: ControllerState;
  nodes: NodeState[];
}

export interface CommandClassState {
  id: number;
  name: string;
  version: number;
  isSecure: boolean;
}

export interface EndpointStateSchema0 {
  nodeId: number;
  index: number;
  installerIcon?: number;
  userIcon?: number;
}

export type EndpointStateSchema3 = Modify<
  EndpointStateSchema0,
  { deviceClass: DeviceClassState | null }
>;

export type EndpointStateSchema15 = Modify<
  EndpointStateSchema3,
  { commandClasses: CommandClassState[] }
>;

export type EndpointStateSchema26 = Modify<
  EndpointStateSchema15,
  { endpointLabel?: string }
>;

export type EndpointState =
  | EndpointStateSchema0
  | EndpointStateSchema3
  | EndpointStateSchema15
  | EndpointStateSchema26;

export interface DeviceClassState0 {
  basic: {
    key: number;
    label: string;
  };
  generic: {
    key: number;
    label: string;
  };
  specific: {
    key: number;
    label: string;
  };
  mandatorySupportedCCs: readonly CommandClasses[];
  mandatoryControlledCCs: readonly CommandClasses[];
}

export type DeviceClassState36 = Omit<
  DeviceClassState0,
  "mandatorySupportedCCs" | "mandatoryControlledCCs"
>;

export type DeviceClassState = DeviceClassState0 | DeviceClassState36;

export interface ValueState extends TranslatedValueID {
  metadata: ValueMetadata;
  ccVersion: number;
  value?: any;
}

export interface ValueMetadataStateSchema0 {
  type: ValueType;
  default?: any;
  readable: boolean;
  writeable: boolean;
  description?: string;
  label?: string;
  ccSpecific?: Record<string, any>;
  valueChangeOptions?: readonly (keyof ValueChangeOptions)[];
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  steps?: number;
  states?: Record<number, string>;
  unit?: string;
}

export interface ValueMetadataStateSchema28 extends ValueMetadataStateSchema0 {
  stateful?: boolean;
  secret?: boolean;
}

export interface ValueMetadataStateSchema46 extends ValueMetadataStateSchema28 {
  allowed?: readonly AllowedValue[];
}

export type ValueMetadataState =
  | ValueMetadataStateSchema0
  | ValueMetadataStateSchema28
  | ValueMetadataStateSchema46;

export interface ConfigurationMetadataStateSchema0 {
  type: ValueType;
  readable: boolean;
  writeable: boolean;
  description?: string;
  label?: string;
  ccSpecific?: Record<string, any>;
  valueChangeOptions?: readonly (keyof ValueChangeOptions)[];
  min?: ConfigValue;
  max?: ConfigValue;
  default?: ConfigValue;
  unit?: string;
  valueSize?: number;
  format?: ConfigValueFormat;
  name?: string;
  info?: string;
  noBulkSupport?: boolean;
  isAdvanced?: boolean;
  requiresReInclusion?: boolean;
  states?: Record<number, string>;
  allowManualEntry?: boolean;
  isFromConfig?: boolean;
}

export type ConfigurationMetadataStateSchema29 = Omit<
  ConfigurationMetadataStateSchema0,
  "name" | "info"
>;

export interface ConfigurationMetadataStateSchema46 extends ConfigurationMetadataStateSchema29 {
  allowed?: readonly AllowedValue[];
  purpose?: string;
}

export type ConfigurationMetadataState =
  | ConfigurationMetadataStateSchema0
  | ConfigurationMetadataStateSchema29
  | ConfigurationMetadataStateSchema46;

export type DeviceConfigState = Omit<
  DeviceConfig,
  | "paramInformation"
  | "endpoints"
  | "getAssociationConfigForEndpoint"
  | "getHash"
> & {
  endpoints?: ReadonlyMap<number, Omit<EndpointConfig, "paramInformation">>;
};

export interface NodeStateSchema0 extends EndpointStateSchema0 {
  status: NodeStatus;
  ready: boolean;
  isListening?: boolean;
  isFrequentListening: boolean | null;
  isRouting?: boolean;
  maxBaudRate?: DataRate;
  isSecure?: MaybeNotKnown<boolean>;
  version: number | null;
  isBeaming?: boolean;
  manufacturerId?: number;
  productId?: number;
  productType?: number;
  firmwareVersion?: string;
  zwavePlusVersion?: number;
  nodeType?: ZWavePlusNodeType;
  roleType?: ZWavePlusRoleType;
  name?: string;
  location?: string;
  deviceConfig?: DeviceConfig;
  label?: string;
  endpointCountIsDynamic?: boolean;
  endpointsHaveIdenticalCapabilities?: boolean;
  individualEndpointCount?: number;
  aggregatedEndpointCount?: number;
  interviewAttempts: number;
  interviewStage: InterviewStage;

  deviceClass: DeviceClass | null;

  endpoints: EndpointState[];
  values: ValueState[];
}

export type NodeStateSchema1 = Modify<
  NodeStateSchema0,
  { deviceClass: DeviceClassState | null; commandClasses: CommandClassState[] }
>;

export type NodeStateSchema3 = Omit<
  Modify<
    NodeStateSchema1,
    {
      isFrequentListening?: FLiRS;
      maxDataRate?: DataRate;
      supportedDataRates?: readonly DataRate[];
      protocolVersion?: ProtocolVersion;
      supportsBeaming?: boolean;
      supportsSecurity?: boolean;
      zwavePlusNodeType?: ZWavePlusNodeType;
      zwavePlusRoleType?: ZWavePlusRoleType;
      nodeType?: NodeType;
    }
  >,
  "maxBaudRate" | "version" | "isBeaming" | "roleType"
>;

export type NodeStateSchema4 = Modify<
  NodeStateSchema3,
  { interviewStage?: string }
>;

export interface NodeStateSchema5 extends NodeStateSchema4 {
  deviceDatabaseUrl?: string;
}

export interface NodeStateSchema7 extends NodeStateSchema5 {
  statistics: NodeStatistics;
}

export interface NodeStateSchema10 extends NodeStateSchema7 {
  highestSecurityClass: SecurityClass | undefined;
}

export interface NodeStateSchema14 extends NodeStateSchema10 {
  isControllerNode: boolean;
  keepAwake: boolean;
}

export type NodeStateSchema29 = Omit<NodeStateSchema14, "commandClasses">;

export interface NodeStateSchema30 extends NodeStateSchema29 {
  lastSeen: MaybeNotKnown<Date>;
}

export interface NodeStateSchema31 extends NodeStateSchema30 {
  defaultVolume?: number;
  defaultTransitionDuration?: string;
}

export interface NodeStateSchema35 extends NodeStateSchema31 {
  protocol: Protocols;
}

export interface NodeStateSchema42 extends NodeStateSchema35 {
  sdkVersion?: string;
}

export interface NodeStateSchema47 extends NodeStateSchema42 {
  canSleep: MaybeNotKnown<boolean>;
  supportsWakeUpOnDemand: MaybeNotKnown<boolean>;
  hardwareVersion: MaybeNotKnown<number>;
  hasSUCReturnRoute: boolean;
  manufacturer: MaybeNotKnown<string>;
  dsk?: string; // human-readable DSK string
}

export interface EndpointGroupState {
  id: number;
  label: string;
  isMainDevice: boolean;
  endpointIndices: number[];
}

export interface NodeStateSchema51 extends NodeStateSchema47 {
  endpointGroups?: EndpointGroupState[];
}

export type NodeStateSchema54 = Modify<
  NodeStateSchema51,
  { deviceConfig?: DeviceConfigState }
>;

export type NodeState =
  | NodeStateSchema0
  | NodeStateSchema1
  | NodeStateSchema3
  | NodeStateSchema4
  | NodeStateSchema5
  | NodeStateSchema7
  | NodeStateSchema10
  | NodeStateSchema14
  | NodeStateSchema29
  | NodeStateSchema30
  | NodeStateSchema31
  | NodeStateSchema35
  | NodeStateSchema42
  | NodeStateSchema47
  | NodeStateSchema51
  | NodeStateSchema54;

export interface FoundNodeStateSchema19 {
  nodeId: number;
  deviceClass: DeviceClassState | null;
  status: NodeStatus;
}

export type FoundNodeStateSchema22 = Omit<FoundNodeStateSchema19, "status">;

export type FoundNodeStateSchema23 = Modify<
  FoundNodeStateSchema22,
  { supportedCCs?: CommandClasses[]; controlledCCs?: CommandClasses[] }
>;

export type FoundNodeState =
  | FoundNodeStateSchema19
  | FoundNodeStateSchema22
  | FoundNodeStateSchema23;

export function getNodeValues(
  node: ZWaveNode,
  schemaVersion: number,
): ValueState[] {
  if (!node.ready) {
    // guard: do not request all values (and their metadata) while the node is still being interviewed.
    // once the node hits ready state, all values will be sent in the 'node ready' event.
    return [];
  }
  return Array.from(node.getDefinedValueIDs(), (valueId) =>
    dumpValue(node, valueId, schemaVersion),
  );
}

export const dumpValue = (
  node: ZWaveNode,
  valueArgs: TranslatedValueID,
  schemaVersion: number,
): ValueState => {
  // get CC Version for this endpoint, fallback to CC version of the node itself
  let ccVersion: number | undefined;

  if (valueArgs.endpoint !== undefined) {
    ccVersion = node
      .getEndpoint(valueArgs.endpoint)
      ?.getCCVersion(valueArgs.commandClass);
  }

  if (ccVersion === undefined) {
    ccVersion = node.getEndpoint(0).getCCVersion(valueArgs.commandClass);
  }

  let metadata: ValueMetadata | ConfigurationMetadata;

  if (valueArgs.commandClass === CommandClasses.Configuration) {
    metadata = dumpConfigurationMetadata(
      node.getValueMetadata(valueArgs) as ConfigurationMetadata,
      schemaVersion,
    );
  } else {
    metadata = dumpMetadata(node.getValueMetadata(valueArgs), schemaVersion);
  }

  return {
    endpoint: valueArgs.endpoint,
    commandClass: valueArgs.commandClass,
    commandClassName: valueArgs.commandClassName,
    property: valueArgs.property,
    propertyKey: valueArgs.propertyKey,
    propertyName: valueArgs.propertyName,
    propertyKeyName: valueArgs.propertyKeyName,
    ccVersion,
    // append metadata
    metadata,
    // append actual value
    value: node.getValue(valueArgs),
  };
};

export const dumpConfigurationMetadata = (
  metadata: ConfigurationMetadata,
  schemaVersion: number,
): ConfigurationMetadataState => {
  const base: ConfigurationMetadataStateSchema0 = {
    type: metadata.type,
    readable: metadata.readable,
    writeable: metadata.writeable,
    description: metadata.description,
    label: metadata.label,
    ccSpecific: metadata.ccSpecific,
    valueChangeOptions: metadata.valueChangeOptions,
    default: metadata.default,
    min: metadata.min,
    max: metadata.max,
    states: metadata.states,
    unit: metadata.unit,
    valueSize: metadata.valueSize,
    format: metadata.format,
    isAdvanced: metadata.isAdvanced,
    requiresReInclusion: metadata.requiresReInclusion,
    allowManualEntry: metadata.allowManualEntry,
    isFromConfig: metadata.isFromConfig,
  };

  if (schemaVersion < 2 && base.type === "buffer") {
    base.type = "string";
  }

  if (schemaVersion < 29) {
    base.name = metadata.label;
    base.info = metadata.description;
    return base;
  }

  if (schemaVersion < 46) {
    return base as ConfigurationMetadataStateSchema29;
  }

  const metadata46 = base as ConfigurationMetadataStateSchema46;
  metadata46.allowed = metadata.allowed;
  metadata46.purpose = metadata.purpose;
  return metadata46;
};

export const dumpMetadata = (
  metadata:
    | ValueMetadataAny
    | ValueMetadataBoolean
    | ValueMetadataBuffer
    | ValueMetadataDuration
    | ValueMetadataNumeric
    | ValueMetadataString,
  schemaVersion: number,
): ValueMetadataState => {
  const base: ValueMetadataStateSchema0 = {
    type: metadata.type,
    default: metadata.default,
    readable: metadata.readable,
    writeable: metadata.writeable,
    description: metadata.description,
    label: metadata.label,
    ccSpecific: metadata.ccSpecific,
    valueChangeOptions: metadata.valueChangeOptions,
  };

  if ("min" in metadata) {
    base.min = metadata.min;
  }

  if ("max" in metadata) {
    base.max = metadata.max;
  }

  if ("minLength" in metadata) {
    base.minLength = metadata.minLength;
  }

  if ("maxLength" in metadata) {
    base.maxLength = metadata.maxLength;
  }

  if ("steps" in metadata) {
    base.steps = metadata.steps;
  }

  if ("states" in metadata) {
    base.states = { ...metadata.states };
  }

  if ("unit" in metadata) {
    base.unit = metadata.unit;
  }

  if (schemaVersion < 2 && base.type === "buffer") {
    base.type = "string";
  }

  if (schemaVersion < 27) {
    return base;
  }

  const metadata28 = base as ValueMetadataStateSchema28;
  metadata28.stateful = metadata.stateful;
  metadata28.secret = metadata.secret;

  if (schemaVersion < 46) {
    return metadata28;
  }

  const metadata46 = metadata28 as ValueMetadataStateSchema46;
  if ("allowed" in metadata) {
    metadata46.allowed = metadata.allowed;
  }
  return metadata46;
};

const stripParamInformation = (
  deviceConfig: DeviceConfig,
): DeviceConfigState => {
  // Omit the parameter definitions because they make up much of the node state.
  // The metadata of the Configuration CC values already describes the parameters.
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const { paramInformation: _, endpoints, ...rest } = deviceConfig;
  if (!endpoints) return rest;
  return {
    ...rest,
    endpoints: new Map(
      [...endpoints].map(([index, { paramInformation: _, ...endpoint }]) => [
        index,
        endpoint,
      ]),
    ),
  };
  /* eslint-enable @typescript-eslint/no-unused-vars */
};

export const dumpNode = (node: ZWaveNode, schemaVersion: number): NodeState => {
  const base: Partial<NodeStateSchema0> = {
    nodeId: node.nodeId,
    index: node.index,
    installerIcon: node.installerIcon,
    userIcon: node.userIcon,
    status: node.status,
    ready: node.ready,
    isListening: node.isListening,
    isRouting: node.isRouting,
    isSecure: node.isSecure,
    manufacturerId: node.manufacturerId,
    productId: node.productId,
    productType: node.productType,
    firmwareVersion: node.firmwareVersion,
    zwavePlusVersion: node.zwavePlusVersion,
    name: node.name,
    location: node.location,
    deviceConfig: node.deviceConfig,
    label: node.label,
    endpointCountIsDynamic: node.endpointCountIsDynamic,
    endpointsHaveIdenticalCapabilities: node.endpointsHaveIdenticalCapabilities,
    individualEndpointCount: node.individualEndpointCount,
    aggregatedEndpointCount: node.aggregatedEndpointCount,
    interviewAttempts: node.interviewAttempts,
    endpoints: Array.from(node.getAllEndpoints(), (endpoint) =>
      dumpEndpoint(endpoint, schemaVersion),
    ),
    values: getNodeValues(node, schemaVersion),
  };

  // In schema 4 we started using the interview stage string instead of the enum number
  if (schemaVersion <= 3) base.interviewStage = node.interviewStage;

  // Handle schema 3 changes by transforming them into the properties that schema < 3 expects.
  if (schemaVersion < 3) {
    base.isFrequentListening = node.isFrequentListening
      ? Boolean(node.isFrequentListening)
      : null;
    base.maxBaudRate = node.maxDataRate;
    base.version = node.protocolVersion ? node.protocolVersion + 1 : null;
    base.isBeaming = node.supportsBeaming;
    base.nodeType = node.zwavePlusNodeType;
    base.roleType = node.zwavePlusRoleType;
  }

  if (schemaVersion == 0) {
    const node0 = base as NodeStateSchema0;
    node0.deviceClass = node.deviceClass || null;
    return node0;
  }

  // All schemas >= 1
  if (schemaVersion <= 2) {
    const node1 = base as NodeStateSchema1;
    node1.deviceClass = node.deviceClass
      ? dumpDeviceClass(node.deviceClass, schemaVersion)
      : null;
    node1.commandClasses = Array.from(node.getSupportedCCInstances(), (cc) =>
      dumpCommandClass(node, cc),
    );
    return node1;
  }

  if (schemaVersion == 3) {
    const node3 = base as NodeStateSchema3;

    // Add or update changed keys
    node3.isFrequentListening = node.isFrequentListening;
    node3.maxDataRate = node.maxDataRate;
    node3.supportedDataRates = node.supportedDataRates;
    node3.protocolVersion = node.protocolVersion;
    node3.supportsBeaming = node.supportsBeaming;
    node3.supportsSecurity = node.supportsSecurity;
    node3.nodeType = node.nodeType;
    node3.zwavePlusNodeType = node.zwavePlusNodeType;
    node3.zwavePlusRoleType = node.zwavePlusRoleType;
    node3.deviceClass = node.deviceClass
      ? dumpDeviceClass(node.deviceClass, schemaVersion)
      : null;
    node3.commandClasses = Array.from(node.getSupportedCCInstances(), (cc) =>
      dumpCommandClass(node, cc),
    );
    return node3;
  }

  const node4 = base as NodeStateSchema4;
  node4.isFrequentListening = node.isFrequentListening;
  node4.maxDataRate = node.maxDataRate;
  node4.supportedDataRates = node.supportedDataRates;
  node4.protocolVersion = node.protocolVersion;
  node4.supportsBeaming = node.supportsBeaming;
  node4.supportsSecurity = node.supportsSecurity;
  node4.nodeType = node.nodeType;
  node4.zwavePlusNodeType = node.zwavePlusNodeType;
  node4.zwavePlusRoleType = node.zwavePlusRoleType;
  node4.deviceClass = node.deviceClass
    ? dumpDeviceClass(node.deviceClass, schemaVersion)
    : null;
  if (schemaVersion <= 14) {
    node4.commandClasses = Array.from(node.getSupportedCCInstances(), (cc) =>
      dumpCommandClass(node, cc),
    );
  }
  node4.interviewStage = InterviewStage[node.interviewStage];
  if (schemaVersion == 4) {
    return node4;
  }

  const node5 = node4 as NodeStateSchema5;
  node5.deviceDatabaseUrl = node.deviceDatabaseUrl;
  if (schemaVersion <= 6) {
    return node5;
  }

  const node7 = node5 as NodeStateSchema7;
  node7.statistics = node.statistics;
  if (schemaVersion <= 9) {
    return node7;
  }

  const node10 = node7 as NodeStateSchema10;
  node10.highestSecurityClass = node.getHighestSecurityClass();
  if (schemaVersion <= 13) {
    return node10;
  }

  const node14 = node10 as NodeStateSchema14;
  node14.isControllerNode = node.isControllerNode;
  node14.keepAwake = node.keepAwake;
  if (schemaVersion == 14) {
    return node14;
  }

  if (schemaVersion <= 29) {
    return node14 as NodeStateSchema29;
  }

  const node30 = node14 as Partial<NodeStateSchema30>;
  node30.lastSeen = node.lastSeen;
  if (schemaVersion <= 30) {
    return node30 as NodeStateSchema30;
  }

  const node31 = node30 as NodeStateSchema31;
  node31.defaultVolume = node.defaultVolume;
  node31.defaultTransitionDuration = node.defaultTransitionDuration;
  if (schemaVersion <= 34) {
    return node31;
  }

  const node35 = node31 as NodeStateSchema35;
  node35.protocol = node.protocol;

  if (schemaVersion <= 41) {
    return node35;
  }

  const node42 = node35 as NodeStateSchema42;
  node42.sdkVersion = node.sdkVersion;
  if (schemaVersion < 47) {
    return node42;
  }

  const node47 = node42 as NodeStateSchema47;
  node47.canSleep = node.canSleep;
  node47.supportsWakeUpOnDemand = node.supportsWakeUpOnDemand;
  node47.hardwareVersion = node.hardwareVersion;
  node47.hasSUCReturnRoute = node.hasSUCReturnRoute;
  node47.manufacturer = node.manufacturer;
  if (node.dsk) {
    node47.dsk = dskToString(node.dsk);
  }
  if (schemaVersion < 51) {
    return node47;
  }

  const node51 = node47 as NodeStateSchema51;
  if (node.endpointGroups) {
    node51.endpointGroups = Array.from(
      node.endpointGroups.values(),
      dumpEndpointGroup,
    );
  }
  if (schemaVersion < 54) {
    return node51;
  }

  const node54 = node51 as NodeStateSchema54;
  // Schema 54 drops paramInformation from the device config and its endpoints
  if (node.deviceConfig) {
    node54.deviceConfig = stripParamInformation(node.deviceConfig);
  }
  return node54;
};

export const dumpEndpointGroup = (
  group: EndpointGroup,
): EndpointGroupState => ({
  id: group.id,
  label: group.label,
  isMainDevice: group.isMainDevice,
  endpointIndices: [...group.endpointIndices],
});

export const dumpFoundNode = (
  foundNode: FoundNode,
  schemaVersion: number,
): FoundNodeState => {
  const base: Partial<FoundNodeStateSchema19> = {
    nodeId: foundNode.id,
    deviceClass: foundNode.deviceClass
      ? dumpDeviceClass(foundNode.deviceClass, schemaVersion)
      : null,
  };
  if (schemaVersion < 22) {
    base.status = NodeStatus.Unknown;
    return base as FoundNodeStateSchema19;
  }
  if (schemaVersion < 23) {
    const node22 = base as FoundNodeStateSchema22;
    return node22;
  }
  const node23 = base as FoundNodeStateSchema23;
  node23.controlledCCs = foundNode.controlledCCs;
  node23.supportedCCs = foundNode.supportedCCs;
  return node23;
};

export const dumpEndpoint = (
  endpoint: Endpoint,
  schemaVersion: number,
): EndpointState => {
  const base: EndpointStateSchema0 = {
    nodeId: endpoint.nodeId,
    index: endpoint.index,
    installerIcon: endpoint.installerIcon,
    userIcon: endpoint.userIcon,
  };
  if (schemaVersion < 3) {
    return base as EndpointStateSchema0;
  }

  const endpoint3 = base as EndpointStateSchema3;
  endpoint3.deviceClass = endpoint.deviceClass
    ? dumpDeviceClass(endpoint.deviceClass, schemaVersion)
    : null;

  if (schemaVersion < 15) {
    return endpoint3;
  }

  const endpoint15 = endpoint3 as EndpointStateSchema15;
  endpoint15.commandClasses = Array.from(
    endpoint.getSupportedCCInstances(),
    (cc) => dumpCommandClass(endpoint, cc),
  );
  if (schemaVersion < 26) {
    return endpoint15;
  }

  const endpoint26 = endpoint15 as EndpointStateSchema26;
  endpoint26.endpointLabel = endpoint.endpointLabel;
  return endpoint26;
};

export const dumpDeviceClass = (
  deviceClass: DeviceClass,
  schemaVersion: number,
): DeviceClassState => {
  const base: Partial<DeviceClassState0> = {
    basic: {
      key: deviceClass.basic,
      label: getEnumMemberName(BasicDeviceClass, deviceClass.basic),
    },
    generic: {
      key: deviceClass.generic.key,
      label: deviceClass.generic.label,
    },
    specific: {
      key: deviceClass.specific.key,
      label: deviceClass.specific.label,
    },
  };
  if (schemaVersion < 36) {
    base.mandatoryControlledCCs = [];
    base.mandatorySupportedCCs = [];
    return base as DeviceClassState0;
  }
  const deviceClass36 = base as DeviceClassState36;
  return deviceClass36;
};

export const dumpCommandClass = (
  endpoint: Endpoint,
  commandClass: CommandClass,
): CommandClassState => ({
  id: commandClass.ccId,
  name: CommandClasses[commandClass.ccId],
  version: endpoint.getCCVersion(commandClass.ccId),
  isSecure: endpoint.isCCSecure(commandClass.ccId),
});

export const dumpLogConfig = (
  driver: Driver,
  schemaVersion: number,
): LogConfigState => {
  // transports is used to remove fields from partialLogConfig
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { transports, ...partialLogConfig } = driver.getLogConfig();
  if (schemaVersion < 3 && typeof partialLogConfig.level === "string") {
    const levelNum = numberFromLogLevel(partialLogConfig.level);
    if (levelNum != undefined) {
      partialLogConfig.level = levelNum;
    }
  }
  return partialLogConfig;
};

export const dumpDriver = (
  driver: Driver,
  schemaVersion: number,
): DriverState => {
  const base: DriverStateSchema0 = {
    logConfig: dumpLogConfig(driver, schemaVersion),
    statisticsEnabled: driver.statisticsEnabled,
  };

  if (schemaVersion < 47) {
    return base;
  }

  const driver47 = base as DriverStateSchema47;
  driver47.ready = driver.ready;
  driver47.allNodesReady = driver.allNodesReady;
  driver47.configVersion = driver.configVersion;

  if (schemaVersion < 53) {
    return driver47;
  }

  const driver53 = driver47 as DriverStateSchema53;
  driver53.serialPort = driver.serialPort;
  return driver53;
};

export const dumpController = (
  driver: Driver,
  schemaVersion: number,
): ControllerState => {
  const controller = driver.controller;
  const base: Partial<ControllerStateSchema0> = {
    type: controller.type,
    homeId: controller.homeId,
    ownNodeId: controller.ownNodeId,
    isUsingHomeIdFromOtherNetwork: controller.isUsingHomeIdFromOtherNetwork,
    isSISPresent: controller.isSISPresent,
    wasRealPrimary: controller.wasRealPrimary,
    manufacturerId: controller.manufacturerId,
    productType: controller.productType,
    productId: controller.productId,
    supportedFunctionTypes: controller.supportedFunctionTypes,
    sucNodeId: controller.sucNodeId,
    supportsTimers: controller.supportsTimers,
    statistics: controller.statistics,
    inclusionState: controller.inclusionState,
  };

  if (schemaVersion < 22) {
    if (controller.isPrimary !== undefined) {
      base.isSecondary = !controller.isPrimary;
    }
    base.isStaticUpdateController = controller.isSUC;
    base.isSlave = controller.nodeType === NodeType["End Node"];
  }

  if (schemaVersion <= 31) {
    base.isHealNetworkActive = controller.isRebuildingRoutes;
  }

  if (schemaVersion < 16) {
    const controller0 = base as ControllerStateSchema0;
    controller0.libraryVersion = controller.sdkVersion;
    controller0.serialApiVersion = controller.firmwareVersion;
    return controller0;
  }
  const controller16 = base as ControllerStateSchema16;
  controller16.sdkVersion = controller.sdkVersion;
  controller16.firmwareVersion = controller.firmwareVersion;
  if (schemaVersion < 22) {
    return controller16;
  }

  const controller22 = controller16 as ControllerStateSchema22;
  controller22.isPrimary = controller.isPrimary;
  controller22.isSUC = controller.isSUC;
  controller22.nodeType = controller.nodeType;
  if (schemaVersion < 25) {
    return controller22;
  }

  const controller25 = controller22 as ControllerStateSchema25;
  controller25.rfRegion = controller.rfRegion;
  if (schemaVersion < 31) {
    return controller25;
  }

  const controller31 = controller25 as ControllerStateSchema31;
  controller31.status = controller.status;
  if (schemaVersion <= 31) {
    return controller31;
  }

  const controller32 = controller31 as Partial<ControllerStateSchema32>;
  controller32.isRebuildingRoutes = controller.isRebuildingRoutes;
  if (schemaVersion < 34) {
    return controller32 as ControllerStateSchema32;
  }

  const controller34 = controller32 as ControllerStateSchema34;
  controller34.rebuildRoutesProgress = controller.rebuildRoutesProgress;
  if (schemaVersion < 35) {
    return controller34;
  }

  const controller35 = controller34 as ControllerStateSchema35;
  controller35.supportsLongRange = controller.supportsLongRange;
  if (schemaVersion < 36) {
    return controller35;
  }

  const controller36 = controller35 as ControllerStateSchema36;
  controller36.maxLongRangePowerlevel = controller.maxLongRangePowerlevel;
  controller36.longRangeChannel = controller.longRangeChannel;
  controller36.supportsLongRangeAutoChannelSelection =
    controller.supportsLongRangeAutoChannelSelection;
  if (schemaVersion < 47) {
    return controller36;
  }

  const controller47 = controller36 as ControllerStateSchema47;
  controller47.isSIS = controller.isSIS;
  controller47.maxPayloadSize = controller.maxPayloadSize;
  controller47.maxPayloadSizeLR = controller.maxPayloadSizeLR;
  controller47.zwaveApiVersion = controller.zwaveApiVersion;
  controller47.zwaveChipType = controller.zwaveChipType;
  return controller47;
};

export const dumpState = (
  driver: Driver,
  schemaVersion: number,
): ZwaveState => {
  const controller = driver.controller;
  return {
    driver: dumpDriver(driver, schemaVersion),
    controller: dumpController(driver, schemaVersion),
    nodes: Array.from(controller.nodes.values(), (node) =>
      dumpNode(node, schemaVersion),
    ),
  };
};
