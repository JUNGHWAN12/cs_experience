import { createSeededRng } from '../../lib/prng';

export type NetworkPresetId = 'wired-wireless' | 'packet-routing';

export type MediumId =
  | 'ethernet-utp'
  | 'fiber'
  | 'wifi'
  | 'ble'
  | 'cellular-5g';

export type MediumCategory = 'wired' | 'wireless';

export interface MediumSpec {
  id: MediumId;
  label: string;
  shortLabel: string;
  category: MediumCategory;
  categoryLabel: string;
  maxBandwidthMbps: number;
  baseRttMs: number;
  specRangeLabel: string;
  carrierType: string;
  summary: string;
}

export interface WiredWirelessParams {
  medium: MediumId;
  distanceM: number;
  obstacles: number;
  interference: number;
  payloadMb: number;
}

export interface MediumSimulationResult {
  medium: MediumId;
  category: MediumCategory;
  label: string;
  shortLabel: string;
  maxBandwidthMbps: number;
  signalStrengthPct: number;
  effectiveThroughputMbps: number;
  rttMs: number;
  lossRatePct: number;
  transferSeconds: number | null;
  reachable: boolean;
  packets: boolean[];
  deliveredCount: number;
  utpOverSpec: boolean;
  note: string;
}

export type NetworkDeviceId = 'nic' | 'ap' | 'switch' | 'router' | 'gateway';

export interface NetworkDeviceInfo {
  id: NetworkDeviceId;
  name: string;
  shortName: string;
  zoneLabel: string;
  layerLabel: string;
  addressType: string;
  connectionType: string;
  role: string;
  packetAction: string;
  exampleAddress: string;
}

export type TransportProtocol = 'TCP' | 'UDP';
export type CongestedLink = 'none' | 'R1-R2' | 'R1-R3';
export type NetworkLayerId = 'application' | 'transport' | 'network' | 'link';
export type NodeId = 'HostA' | 'R1' | 'R2' | 'R3' | 'R4' | 'HostB';

export interface PacketRoutingParams {
  protocol: TransportProtocol;
  dropPacketIndex: number;
  message: string;
  mtuBytes: number;
  congestedLink: CongestedLink;
}

export interface MessagePacket {
  index: number;
  seq: number;
  total: number;
  payload: string;
  payloadChars: number;
  payloadBytes: number;
}

export interface TopologyNode {
  id: NodeId;
  label: string;
  shortLabel: string;
  role: 'host' | 'router';
  ip: string;
  mac: string;
  domain?: string;
  x: number;
  y: number;
}

export interface TopologyLink {
  id: string;
  from: NodeId;
  to: NodeId;
  baseWeight: number;
  congestedWeight: number;
  congestibleKey?: Exclude<CongestedLink, 'none'>;
}

export interface NetworkLayerSpec {
  id: NetworkLayerId;
  name: string;
  englishName: string;
  pduLabel: string;
  addressOrKey: string;
  protocols: string;
  role: string;
}

export interface PacketHeader {
  seq: number;
  total: number;
  protocol: TransportProtocol;
  srcPort: number;
  dstPort: number;
  srcIP: string;
  dstIP: string;
  srcMAC: string;
  dstMAC: string;
  ttl: number;
  flags: string;
  payloadPreview: string;
}

export type RoutingStepKind =
  | 'dns'
  | 'encapsulate'
  | 'hop'
  | 'drop'
  | 'timeout'
  | 'ack'
  | 'reassemble';

export interface RoutingStep {
  stepIndex: number;
  kind: RoutingStepKind;
  activeLayer: NetworkLayerId;
  activePacketSeq: number | null;
  fromNode: NodeId | null;
  toNode: NodeId | null;
  activeLinkId: string | null;
  routeChoice: 'upper' | 'lower' | null;
  direction: 'forward' | 'reverse';
  isRetransmit: boolean;
  isCongestedHop: boolean;
  header: PacketHeader | null;
  packetPositions: Record<number, NodeId | 'dropped'>;
  arrivalOrder: number[];
  missingSeqs: number[];
  recoveredSeqs: number[];
  reassembledText: string;
  title: string;
  message: string;
  retransmitCountSoFar: number;
}

export interface ProtocolComparisonMetrics {
  protocol: TransportProtocol;
  totalSteps: number;
  retransmissions: number;
  deliveredPackets: number;
  totalPackets: number;
  missingSeqs: number[];
  outOfOrder: boolean;
  deliveryRatePct: number;
  integrityPct: number;
  reassembled: string;
  usedLowerPath: boolean;
}

export interface PacketRoutingSimulation {
  params: PacketRoutingParams;
  originalMessage: string;
  effectiveChunkSize: number;
  wasCappedToMaxPackets: boolean;
  packets: MessagePacket[];
  steps: RoutingStep[];
  summary: ProtocolComparisonMetrics;
  comparison: {
    tcp: ProtocolComparisonMetrics;
    udp: ProtocolComparisonMetrics;
  };
  dnsRecord: {
    domain: string;
    ip: string;
    recordType: 'A';
  };
}

export const PACKET_BURST_COUNT = 20;
export const MIN_DISTANCE_M = 1;
export const MAX_DISTANCE_M = 120;
export const MIN_OBSTACLES = 0;
export const MAX_OBSTACLES = 5;
export const MIN_INTERFERENCE = 0;
export const MAX_INTERFERENCE = 100;
export const MIN_PAYLOAD_MB = 1;
export const MAX_PAYLOAD_MB = 200;
export const UTP_SPEC_MAX_M = 100;

export const MIN_MTU_BYTES = 2;
export const MAX_MTU_BYTES = 8;
export const MAX_MESSAGE_CHARS = 32;
export const MAX_PACKETS = 8;
export const FALLBACK_MESSAGE = 'HELLO_NET';

export const ALL_MEDIA: readonly MediumId[] = [
  'ethernet-utp',
  'fiber',
  'wifi',
  'ble',
  'cellular-5g',
];

export const MEDIUM_SPECS: Readonly<Record<MediumId, MediumSpec>> = {
  'ethernet-utp': {
    id: 'ethernet-utp',
    label: 'UTP 이더넷',
    shortLabel: 'UTP 이더넷',
    category: 'wired',
    categoryLabel: '유선',
    maxBandwidthMbps: 1000,
    baseRttMs: 1.2,
    specRangeLabel: '권장 100m 이내',
    carrierType: '전기 신호 (구리 꼬임선)',
    summary:
      '교실·가정 LAN에서 널리 쓰는 유선 케이블입니다. 벽 장애물 영향은 없지만 100m를 넘기면 전기 신호 감쇠가 커집니다.',
  },
  fiber: {
    id: 'fiber',
    label: '광케이블',
    shortLabel: '광케이블',
    category: 'wired',
    categoryLabel: '유선',
    maxBandwidthMbps: 10000,
    baseRttMs: 0.6,
    specRangeLabel: '수 km 이상 (초장거리)',
    carrierType: '빛 신호 (광섬유 전반사)',
    summary:
      '유리·플라스틱 섬유 내부의 빛 전반사로 데이터를 보냅니다. 벽과 전자기 간섭에 면역이며 초고속·초저지연을 유지합니다.',
  },
  wifi: {
    id: 'wifi',
    label: 'Wi-Fi 6',
    shortLabel: 'Wi-Fi 6',
    category: 'wireless',
    categoryLabel: '무선',
    maxBandwidthMbps: 600,
    baseRttMs: 6.5,
    specRangeLabel: '실내 약 15~50m',
    carrierType: '전파 (2.4 / 5 GHz)',
    summary:
      '무선 AP를 통해 여러 단말이 자유롭게 접속하는 무선 LAN입니다. 콘크리트 벽과 인접 채널 전파 간섭에 민감합니다.',
  },
  ble: {
    id: 'ble',
    label: 'Bluetooth LE',
    shortLabel: 'Bluetooth LE',
    category: 'wireless',
    categoryLabel: '무선',
    maxBandwidthMbps: 2,
    baseRttMs: 18,
    specRangeLabel: '근거리 약 1~30m',
    carrierType: '저전력 전파 (2.4 GHz)',
    summary:
      '센서·이어폰 등 소형 IoT 기기용 저전력 근거리 통신입니다. 20~40m 이상이거나 벽이 여러 개 있으면 연결이 급격히 끊깁니다.',
  },
  'cellular-5g': {
    id: 'cellular-5g',
    label: '5G 셀룰러',
    shortLabel: '5G 셀룰러',
    category: 'wireless',
    categoryLabel: '무선',
    maxBandwidthMbps: 800,
    baseRttMs: 14,
    specRangeLabel: '기지국 반경 수백 m~수 km',
    carrierType: '이동통신 전파 (Sub-6 GHz)',
    summary:
      '이동통신 기지국을 통한 광역 무선 통신입니다. 비교적 먼 거리에서도 유지되지만 두꺼운 실내 벽과 간섭 시 속도가 떨어집니다.',
  },
};

export const NETWORK_DEVICES: readonly NetworkDeviceInfo[] = [
  {
    id: 'nic',
    name: '단말 NIC (네트워크 카드)',
    shortName: '단말 NIC',
    zoneLabel: '송·수신 단말',
    layerLabel: '링크 계층 (L2)',
    addressType: 'MAC 주소 (물리 주소)',
    connectionType: '유선(RJ-45) 또는 무선 안테나',
    role: '노트북·스마트폰·데스크톱의 데이터를 전기·빛·전파 신호로 바꾸어 네트워크에 보내고 받습니다.',
    packetAction: '제조사에서 부여한 고유 MAC 주소를 프레임 헤더에 기록합니다.',
    exampleAddress: 'MAC AA:10 / IP 192.168.1.10',
  },
  {
    id: 'ap',
    name: '무선 AP (Access Point)',
    shortName: '무선 AP',
    zoneLabel: '무선 접속 구간',
    layerLabel: '링크 계층 (L2)',
    addressType: 'MAC 주소 · SSID',
    connectionType: '무선(Wi-Fi) ↔ 유선(이더넷)',
    role: '교실 천장 등에 설치되어 무선 단말의 Wi-Fi 전파를 받아 유선 LAN 스위치로 이어 줍니다.',
    packetAction: '무선 프레임을 유선 이더넷 프레임으로 중계하며 암호화(WPA3)를 담당합니다.',
    exampleAddress: 'SSID School-WiFi / BSSID BB:0A',
  },
  {
    id: 'switch',
    name: '이더넷 스위치 (Switch)',
    shortName: '스위치',
    zoneLabel: '내부 유선 LAN',
    layerLabel: '링크 계층 (L2)',
    addressType: 'MAC 주소 테이블',
    connectionType: '다중 유선 포트 (UTP / 광)',
    role: '같은 교실·건물 안의 여러 컴퓨터와 무선 AP를 묶어 유선 근거리 통신망(LAN)을 구성합니다.',
    packetAction: '도착 MAC 주소를 확인해 불필요한 전체 전파 없이 해당 포트로만 프레임을 전달합니다.',
    exampleAddress: '포트 3 → AA:10, 포트 8 → BB:01',
  },
  {
    id: 'router',
    name: '공유기 · 라우터 (Router)',
    shortName: '라우터',
    zoneLabel: '네트워크 경로 선택',
    layerLabel: '네트워크 계층 (L3)',
    addressType: 'IP 주소 + MAC 주소',
    connectionType: 'LAN ↔ 서로 다른 네트워크(WAN)',
    role: '서로 다른 네트워크를 연결하고, 라우팅 테이블을 참고해 패킷이 갈 최적 경로를 선택합니다.',
    packetAction: '출발·도착 IP는 그대로 둔 채, 다음 구간으로 넘길 때 출발·도착 MAC 주소만 교체합니다.',
    exampleAddress: '내부 192.168.1.1 ↔ 외부 10.0.1.1',
  },
  {
    id: 'gateway',
    name: '모뎀 · 게이트웨이 (Gateway)',
    shortName: '인터넷 관문',
    zoneLabel: '외부 인터넷 경계',
    layerLabel: '네트워크·링크 경계',
    addressType: '공인 IP 주소 (NAT)',
    connectionType: '내부망 ↔ 통신사(ISP) 광·동축 회선',
    role: '가정·학교의 사설 네트워크를 통신사(ISP) 외부 인터넷망과 연결하는 출입구 역할을 합니다.',
    packetAction: '회선 신호 규격을 변환하고, 사설 IP와 공인 IP를 매핑해 외부 서버와 통신하게 합니다.',
    exampleAddress: '공인 IP 203.0.113.5 ↔ school.edu',
  },
];

export const DEFAULT_WIRED_WIRELESS_PARAMS: WiredWirelessParams = {
  medium: 'wifi',
  distanceM: 15,
  obstacles: 1,
  interference: 15,
  payloadMb: 25,
};

export const DEFAULT_PACKET_ROUTING_PARAMS: PacketRoutingParams = {
  protocol: 'TCP',
  dropPacketIndex: -1,
  message: 'HELLO_NET_2022',
  mtuBytes: 4,
  congestedLink: 'R1-R2',
};

export const TOPOLOGY_NODES: readonly TopologyNode[] = [
  {
    id: 'HostA',
    label: 'Host A (송신)',
    shortLabel: 'Host A',
    role: 'host',
    ip: '192.168.1.10',
    mac: 'AA:10',
    domain: 'student.local',
    x: 68,
    y: 130,
  },
  {
    id: 'R1',
    label: '라우터 R1',
    shortLabel: 'R1',
    role: 'router',
    ip: '10.0.1.1',
    mac: 'BB:01',
    x: 196,
    y: 130,
  },
  {
    id: 'R2',
    label: '라우터 R2',
    shortLabel: 'R2',
    role: 'router',
    ip: '10.0.2.1',
    mac: 'BB:02',
    x: 350,
    y: 58,
  },
  {
    id: 'R3',
    label: '라우터 R3',
    shortLabel: 'R3',
    role: 'router',
    ip: '10.0.3.1',
    mac: 'BB:03',
    x: 350,
    y: 202,
  },
  {
    id: 'R4',
    label: '라우터 R4',
    shortLabel: 'R4',
    role: 'router',
    ip: '10.0.4.1',
    mac: 'BB:04',
    x: 504,
    y: 130,
  },
  {
    id: 'HostB',
    label: 'Host B (수신)',
    shortLabel: 'Host B',
    role: 'host',
    ip: '192.0.2.10',
    mac: 'CC:20',
    domain: 'school.edu',
    x: 632,
    y: 130,
  },
];

export const TOPOLOGY_NODE_MAP: Readonly<Record<NodeId, TopologyNode>> = {
  HostA: TOPOLOGY_NODES[0],
  R1: TOPOLOGY_NODES[1],
  R2: TOPOLOGY_NODES[2],
  R3: TOPOLOGY_NODES[3],
  R4: TOPOLOGY_NODES[4],
  HostB: TOPOLOGY_NODES[5],
};

export const TOPOLOGY_LINKS: readonly TopologyLink[] = [
  { id: 'HostA-R1', from: 'HostA', to: 'R1', baseWeight: 1, congestedWeight: 1 },
  {
    id: 'R1-R2',
    from: 'R1',
    to: 'R2',
    baseWeight: 2,
    congestedWeight: 9,
    congestibleKey: 'R1-R2',
  },
  { id: 'R2-R4', from: 'R2', to: 'R4', baseWeight: 2, congestedWeight: 2 },
  {
    id: 'R1-R3',
    from: 'R1',
    to: 'R3',
    baseWeight: 3,
    congestedWeight: 9,
    congestibleKey: 'R1-R3',
  },
  { id: 'R3-R4', from: 'R3', to: 'R4', baseWeight: 3, congestedWeight: 3 },
  { id: 'R4-HostB', from: 'R4', to: 'HostB', baseWeight: 1, congestedWeight: 1 },
];

export const NETWORK_LAYERS: readonly NetworkLayerSpec[] = [
  {
    id: 'application',
    name: '응용 계층',
    englishName: 'Application',
    pduLabel: '메시지 (Data)',
    addressOrKey: '도메인 이름 (school.edu)',
    protocols: 'HTTP · HTTPS · DNS',
    role: '사용자가 입력한 메시지를 만들고 DNS로 도메인을 IP 주소로 변환합니다.',
  },
  {
    id: 'transport',
    name: '전송 계층',
    englishName: 'Transport',
    pduLabel: '세그먼트 / 데이터그램',
    addressOrKey: '포트 번호 · 순서 번호(Seq)',
    protocols: 'TCP · UDP',
    role: '데이터를 패킷 단위로 분할하고, TCP의 경우 순서 재정렬·ACK·재전송을 보장합니다.',
  },
  {
    id: 'network',
    name: '네트워크 계층',
    englishName: 'Network',
    pduLabel: '패킷 (Packet)',
    addressOrKey: '출발/도착 IP (종단간 고정)',
    protocols: 'IP · 라우팅',
    role: '출발지~목적지 논리 주소를 유지하며 라우터 간 최적 경로를 결정합니다.',
  },
  {
    id: 'link',
    name: '네트워크 접속(링크) 계층',
    englishName: 'Link',
    pduLabel: '프레임 (Frame)',
    addressOrKey: '출발/도착 MAC (홉마다 갱신)',
    protocols: 'Ethernet · Wi-Fi',
    role: '인접한 두 장치(홉) 사이의 물리 주소(MAC)를 사용해 실제 신호를 전송합니다.',
  },
];

export const SRC_HOST_IP = '192.168.1.10';
export const DST_HOST_IP = '192.0.2.10';
export const DST_DOMAIN = 'school.edu';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x7f) {
      bytes += 1;
    } else if (cp <= 0x7ff) {
      bytes += 2;
    } else if (cp <= 0xffff) {
      bytes += 3;
    } else {
      bytes += 4;
    }
  }
  return bytes;
}

function mixSeed(seed: number, salt: number): number {
  const safe = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 1;
  return (Math.imul(safe ^ (salt * 0x9e3779b1), 0x85ebca6b) + salt * 1013904223) >>> 0;
}

export function computeNextSeed(currentSeed: number): number {
  const safe = Number.isFinite(currentSeed) ? Math.trunc(currentSeed) >>> 0 : 1;
  const candidate = (Math.imul(safe, 1664525) + 1013904223) >>> 0;
  if (candidate === safe) {
    return ((candidate + 1) >>> 0) || 1;
  }
  return candidate || 1;
}

export function resolveNetworkPresetId(presetId: string): NetworkPresetId {
  return presetId === 'packet-routing' ? 'packet-routing' : 'wired-wireless';
}

export function isMediumId(value: unknown): value is MediumId {
  return (
    value === 'ethernet-utp' ||
    value === 'fiber' ||
    value === 'wifi' ||
    value === 'ble' ||
    value === 'cellular-5g'
  );
}

export function isTransportProtocol(value: unknown): value is TransportProtocol {
  return value === 'TCP' || value === 'UDP';
}

export function isCongestedLink(value: unknown): value is CongestedLink {
  return value === 'none' || value === 'R1-R2' || value === 'R1-R3';
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOwn(raw: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function parseWiredWirelessParams(
  raw: Record<string, unknown> | undefined,
): WiredWirelessParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_WIRED_WIRELESS_PARAMS };
  }
  const medium = readOwn(raw, 'medium');
  return {
    medium: isMediumId(medium)
      ? medium
      : DEFAULT_WIRED_WIRELESS_PARAMS.medium,
    distanceM: clampInt(
      readOwn(raw, 'distanceM'),
      MIN_DISTANCE_M,
      MAX_DISTANCE_M,
      DEFAULT_WIRED_WIRELESS_PARAMS.distanceM,
    ),
    obstacles: clampInt(
      readOwn(raw, 'obstacles'),
      MIN_OBSTACLES,
      MAX_OBSTACLES,
      DEFAULT_WIRED_WIRELESS_PARAMS.obstacles,
    ),
    interference: clampInt(
      readOwn(raw, 'interference'),
      MIN_INTERFERENCE,
      MAX_INTERFERENCE,
      DEFAULT_WIRED_WIRELESS_PARAMS.interference,
    ),
    payloadMb: clampInt(
      readOwn(raw, 'payloadMb'),
      MIN_PAYLOAD_MB,
      MAX_PAYLOAD_MB,
      DEFAULT_WIRED_WIRELESS_PARAMS.payloadMb,
    ),
  };
}

export function normalizeRawMessage(raw: string): string {
  const codePoints = Array.from(raw).slice(0, MAX_MESSAGE_CHARS);
  const sliced = codePoints.join('');
  if (sliced.trim().length === 0) {
    return FALLBACK_MESSAGE;
  }
  return sliced;
}

export function parsePacketRoutingParams(
  raw: Record<string, unknown> | undefined,
): PacketRoutingParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_PACKET_ROUTING_PARAMS };
  }
  const rawProtocol = readOwn(raw, 'protocol');
  const protocol = isTransportProtocol(rawProtocol)
    ? rawProtocol
    : DEFAULT_PACKET_ROUTING_PARAMS.protocol;
  const mtuBytes = clampInt(
    readOwn(raw, 'mtuBytes'),
    MIN_MTU_BYTES,
    MAX_MTU_BYTES,
    DEFAULT_PACKET_ROUTING_PARAMS.mtuBytes,
  );
  const rawCongested = readOwn(raw, 'congestedLink');
  const congestedLink = isCongestedLink(rawCongested)
    ? rawCongested
    : DEFAULT_PACKET_ROUTING_PARAMS.congestedLink;
  const ownMessage = readOwn(raw, 'message');
  const rawMessage =
    typeof ownMessage === 'string'
      ? normalizeRawMessage(ownMessage)
      : DEFAULT_PACKET_ROUTING_PARAMS.message;
  const packetCount = splitMessageIntoPackets(rawMessage, mtuBytes).length;
  const dropPacketIndex = clampInt(
    readOwn(raw, 'dropPacketIndex'),
    -1,
    packetCount - 1,
    DEFAULT_PACKET_ROUTING_PARAMS.dropPacketIndex,
  );

  return {
    protocol,
    dropPacketIndex,
    message: rawMessage,
    mtuBytes,
    congestedLink,
  };
}

/**
 * Simulates signal attenuation, RTT latency, throughput, packet loss rate,
 * transfer time, and a deterministic 20-packet burst trial for a given medium.
 * Uses common random numbers per (medium, seed) so deliveredCount stays
 * monotonically non-increasing as loss rate rises.
 */
export function simulateMedium(
  medium: MediumId,
  distanceM: number,
  obstacles: number,
  interference: number,
  payloadMb: number,
  seed: number,
): MediumSimulationResult {
  const safeMedium: MediumId = isMediumId(medium) ? medium : 'wifi';
  const spec = MEDIUM_SPECS[safeMedium];
  const d = clampInt(
    distanceM,
    MIN_DISTANCE_M,
    MAX_DISTANCE_M,
    DEFAULT_WIRED_WIRELESS_PARAMS.distanceM,
  );
  const obs = clampInt(
    obstacles,
    MIN_OBSTACLES,
    MAX_OBSTACLES,
    DEFAULT_WIRED_WIRELESS_PARAMS.obstacles,
  );
  const noise = clampInt(
    interference,
    MIN_INTERFERENCE,
    MAX_INTERFERENCE,
    DEFAULT_WIRED_WIRELESS_PARAMS.interference,
  );
  const sizeMb = clampInt(
    payloadMb,
    MIN_PAYLOAD_MB,
    MAX_PAYLOAD_MB,
    DEFAULT_WIRED_WIRELESS_PARAMS.payloadMb,
  );

  let signalStrengthPct = 100;
  let lossRatePct = 0;
  let effectiveThroughputMbps = spec.maxBandwidthMbps;
  let rttMs = spec.baseRttMs;
  let reachable = true;
  let utpOverSpec = false;
  let note = '';

  if (safeMedium === 'fiber') {
    // Optical fiber is immune to wall obstacles and electromagnetic interference.
    const distAtten = d * 0.008;
    signalStrengthPct = round1(clamp(100 - distAtten, 98, 100));
    lossRatePct = 0;
    effectiveThroughputMbps = round2(
      spec.maxBandwidthMbps * (1 - d * 0.00015) * 0.95,
    );
    rttMs = round1(spec.baseRttMs + d * 0.005);
    reachable = true;
    note =
      '빛 신호(전반사)로 전송하므로 콘크리트 벽과 전자기 간섭의 영향을 받지 않고 일정한 속도를 유지합니다.';
  } else if (safeMedium === 'ethernet-utp') {
    const overSpec = Math.max(0, d - UTP_SPEC_MAX_M);
    utpOverSpec = d > UTP_SPEC_MAX_M;
    const distAtten = d <= UTP_SPEC_MAX_M ? d * 0.14 : 14 + overSpec * 2.1;
    const emiAtten = noise * (0.015 + 0.065 * (d / MAX_DISTANCE_M));
    signalStrengthPct = round1(clamp(100 - distAtten - emiAtten, 12, 100));

    const longRunEmiLoss =
      d > 60 ? noise * 0.03 * ((d - 60) / (MAX_DISTANCE_M - 60)) : 0;
    lossRatePct = round1(clamp(overSpec * 1.45 + longRunEmiLoss, 0, 48));

    const specMultiplier = utpOverSpec ? 0.72 : 0.94;
    const factor = clamp(
      (signalStrengthPct / 100) * (1 - lossRatePct / 100) * specMultiplier,
      0.05,
      0.94,
    );
    effectiveThroughputMbps = round2(spec.maxBandwidthMbps * factor);
    rttMs = round1(
      spec.baseRttMs + d * 0.025 + overSpec * 1.1 + lossRatePct * 0.25,
    );
    reachable = true;

    if (utpOverSpec) {
      note = `UTP 권장 최대 길이(${UTP_SPEC_MAX_M}m)를 ${overSpec}m 초과해 감쇠와 손실이 급증합니다. 스위치 중계나 광케이블이 필요합니다.`;
    } else if (noise >= 60) {
      note =
        '유선 배선이라 벽 장애물 영향은 없지만, 강한 전자기 간섭이 길게 겹치면 차폐 케이블(STP)이나 광케이블이 유리합니다.';
    } else {
      note =
        '100m 이내 유선 구간에서 콘크리트 벽 영향 없이 낮은 지연과 안정적인 대역폭을 유지합니다.';
    }
  } else if (safeMedium === 'wifi') {
    const distAtten = d * 0.78;
    const wallAtten = obs * 13.5;
    const noiseAtten = noise * 0.28;
    signalStrengthPct = round1(
      clamp(100 - distAtten - wallAtten - noiseAtten, 0, 100),
    );
    reachable = signalStrengthPct >= 8;

    const lossRaw = !reachable
      ? 100
      : Math.max(0, (72 - signalStrengthPct) * 0.62) +
        noise * 0.16 +
        obs * 1.8;
    lossRatePct = round1(clamp(lossRaw, 0, 100));

    effectiveThroughputMbps = !reachable
      ? 0
      : round2(
          Math.max(
            0.5,
            spec.maxBandwidthMbps *
              Math.pow(signalStrengthPct / 100, 1.45) *
              (1 - lossRatePct / 100) *
              (1 - noise * 0.0025),
          ),
        );
    rttMs = !reachable
      ? 999
      : round1(
          spec.baseRttMs +
            d * 0.22 +
            obs * 5.5 +
            noise * 0.35 +
            lossRatePct * 1.4,
        );

    if (!reachable) {
      note =
        '신호 세기가 너무 약해 Wi-Fi 연결이 끊어졌습니다. 무선 AP를 가까이 배치하거나 유선 백홀을 추가해야 합니다.';
    } else if (obs >= 3) {
      note = `콘크리트 벽 ${obs}개를 통과하며 전파 감쇠가 크게 발생했습니다. 중계 AP 배치로 음영 지역을 줄일 수 있습니다.`;
    } else if (noise >= 50) {
      note =
        '주변 전파 간섭이 높아 충돌·재전송이 늘고 RTT 지연이 증가하고 있습니다.';
    } else {
      note =
        '케이블 없이 이동하며 접속할 수 있지만, 거리·벽·간섭 변화에 따라 속도와 손실률이 즉시 변합니다.';
    }
  } else if (safeMedium === 'ble') {
    const distAtten = d <= 20 ? d * 1.65 : 33 + (d - 20) * 3.1;
    const wallAtten = obs * 21;
    const noiseAtten = noise * 0.32;
    signalStrengthPct = round1(
      clamp(100 - distAtten - wallAtten - noiseAtten, 0, 100),
    );
    reachable = signalStrengthPct >= 10;

    const lossRaw = !reachable
      ? 100
      : Math.max(0, (75 - signalStrengthPct) * 0.85) +
        noise * 0.2 +
        obs * 2.5;
    lossRatePct = round1(clamp(lossRaw, 0, 100));

    effectiveThroughputMbps = !reachable
      ? 0
      : round2(
          Math.max(
            0.05,
            spec.maxBandwidthMbps *
              Math.pow(signalStrengthPct / 100, 1.5) *
              (1 - lossRatePct / 100),
          ),
        );
    rttMs = !reachable
      ? 999
      : round1(
          spec.baseRttMs +
            d * 0.85 +
            obs * 11 +
            noise * 0.45 +
            lossRatePct * 1.8,
        );

    if (!reachable) {
      note =
        'Bluetooth LE는 저전력 근거리 규격으로 20~40m 이상이거나 벽이 가로막으면 통신이 급격히 끊깁니다.';
    } else if (d > 20 || obs >= 2) {
      note =
        '유효 근거리 한계에 가까워 신호가 약해지고 있습니다. 대용량 파일보다 소량 센서 데이터 전송에 적합합니다.';
    } else {
      note =
        '전력 소모가 적어 웨어러블·센서 연결에 알맞지만, 최대 대역폭(2 Mbps)이 낮아 대용량 전송은 오래 걸립니다.';
    }
  } else {
    // cellular-5g
    const distAtten = d * 0.34;
    const wallAtten = obs * 11.5;
    const noiseAtten = noise * 0.22;
    signalStrengthPct = round1(
      clamp(100 - distAtten - wallAtten - noiseAtten, 0, 100),
    );
    reachable = signalStrengthPct >= 6;

    const lossRaw = !reachable
      ? 100
      : Math.max(0, (68 - signalStrengthPct) * 0.48) +
        noise * 0.1 +
        obs * 1.4;
    lossRatePct = round1(clamp(lossRaw, 0, 100));

    effectiveThroughputMbps = !reachable
      ? 0
      : round2(
          Math.max(
            1,
            spec.maxBandwidthMbps *
              Math.pow(signalStrengthPct / 100, 1.35) *
              (1 - lossRatePct / 100) *
              (1 - noise * 0.0018),
          ),
        );
    rttMs = !reachable
      ? 999
      : round1(
          spec.baseRttMs +
            d * 0.14 +
            obs * 4.5 +
            noise * 0.25 +
            lossRatePct * 1.1,
        );

    if (!reachable) {
      note =
        '실내 두꺼운 벽과 강한 간섭이 겹쳐 5G 수신 한계를 벗어났습니다. 실내 중계기나 Wi-Fi 전환이 필요합니다.';
    } else if (obs >= 3) {
      note =
        '원거리 커버리지는 우수하지만 콘크리트 벽을 여러 겹 지나며 실내 속도가 낮아졌습니다.';
    } else {
      note =
        '기지국 기반 광역 무선 통신으로 먼 거리에서도 높은 속도를 유지하지만 유선보다 왕복 지연(RTT)이 큽니다.';
    }
  }

  const mediumIndex = ALL_MEDIA.indexOf(safeMedium) + 1;
  const rng = createSeededRng(mixSeed(seed, mediumIndex));
  const packets: boolean[] = [];
  let deliveredCount = 0;

  for (let i = 0; i < PACKET_BURST_COUNT; i += 1) {
    const roll = rng() * 100;
    const delivered = reachable && roll >= lossRatePct;
    packets.push(delivered);
    if (delivered) {
      deliveredCount += 1;
    }
  }

  const transferSeconds =
    reachable && effectiveThroughputMbps > 0
      ? round2((sizeMb * 8) / effectiveThroughputMbps + rttMs / 1000)
      : null;

  return {
    medium: safeMedium,
    category: spec.category,
    label: spec.label,
    shortLabel: spec.shortLabel,
    maxBandwidthMbps: spec.maxBandwidthMbps,
    signalStrengthPct,
    effectiveThroughputMbps,
    rttMs,
    lossRatePct,
    transferSeconds,
    reachable,
    packets,
    deliveredCount,
    utpOverSpec,
    note,
  };
}

/**
 * Simulates all 5 wired and wireless media simultaneously under the same conditions.
 */
export function compareAllMedia(
  distanceM: number,
  obstacles: number,
  interference: number,
  payloadMb: number,
  seed: number,
): MediumSimulationResult[] {
  return ALL_MEDIA.map((medium) =>
    simulateMedium(medium, distanceM, obstacles, interference, payloadMb, seed),
  );
}

/**
 * Splits a UTF-8 message into at most MAX_PACKETS chunks by Unicode code points
 * so Korean syllables and astral characters are never broken mid-codepoint.
 */
export function splitMessageIntoPackets(
  message: string,
  mtuBytes: number,
): MessagePacket[] {
  const safeMessage = normalizeRawMessage(message);
  const chars = Array.from(safeMessage);
  const requestedChunk = clampInt(
    mtuBytes,
    MIN_MTU_BYTES,
    MAX_MTU_BYTES,
    DEFAULT_PACKET_ROUTING_PARAMS.mtuBytes,
  );
  const effectiveChunk = Math.max(
    requestedChunk,
    Math.ceil(chars.length / MAX_PACKETS),
  );

  const rawChunks: string[] = [];
  for (let i = 0; i < chars.length; i += effectiveChunk) {
    rawChunks.push(chars.slice(i, i + effectiveChunk).join(''));
  }

  const total = rawChunks.length;
  return rawChunks.map((payload, index) => ({
    index,
    seq: index + 1,
    total,
    payload,
    payloadChars: Array.from(payload).length,
    payloadBytes: utf8ByteLength(payload),
  }));
}

function getLinkId(from: NodeId, to: NodeId): string {
  const direct = TOPOLOGY_LINKS.find(
    (link) =>
      (link.from === from && link.to === to) ||
      (link.from === to && link.to === from),
  );
  return direct ? direct.id : `${from}-${to}`;
}

interface StreamEntry {
  seq: number;
  dropped: boolean;
  payload: string;
}

function buildReassembledText(
  protocol: TransportProtocol,
  packets: readonly MessagePacket[],
  arrivedSet: ReadonlySet<number>,
  droppedSet: ReadonlySet<number>,
  udpStream: readonly StreamEntry[],
): string {
  if (protocol === 'TCP') {
    if (arrivedSet.size === 0 && droppedSet.size === 0) {
      return '';
    }
    return packets
      .map((pkt) => {
        if (arrivedSet.has(pkt.seq)) {
          return pkt.payload;
        }
        return '□';
      })
      .join('');
  }
  return udpStream
    .map((entry) => (entry.dropped ? '□' : entry.payload))
    .join('');
}

function runSingleProtocolTrace(
  protocol: TransportProtocol,
  dropPacketIndex: number,
  congestedLink: CongestedLink,
  originalMessage: string,
  packets: readonly MessagePacket[],
): { steps: RoutingStep[]; summary: ProtocolComparisonMetrics } {
  const srcPort = 51420;
  const dstPort = protocol === 'TCP' ? 443 : 5353;
  const totalPackets = packets.length;

  const positions: Record<number, NodeId | 'dropped'> = {};
  for (const pkt of packets) {
    positions[pkt.seq] = 'HostA';
  }

  const arrivalOrder: number[] = [];
  const arrivedSet = new Set<number>();
  const droppedSet = new Set<number>();
  const recoveredSet = new Set<number>();
  const udpStream: StreamEntry[] = [];
  let retransmitCount = 0;
  let usedLowerPath = false;

  const steps: RoutingStep[] = [];

  const pushStep = (
    draft: Omit<
      RoutingStep,
      | 'stepIndex'
      | 'packetPositions'
      | 'arrivalOrder'
      | 'missingSeqs'
      | 'recoveredSeqs'
      | 'reassembledText'
      | 'retransmitCountSoFar'
    >,
  ) => {
    const missingSeqs = packets
      .filter((pkt) => droppedSet.has(pkt.seq) && !arrivedSet.has(pkt.seq))
      .map((pkt) => pkt.seq);
    steps.push({
      ...draft,
      stepIndex: steps.length,
      packetPositions: { ...positions },
      arrivalOrder: [...arrivalOrder],
      missingSeqs,
      recoveredSeqs: Array.from(recoveredSet).sort((a, b) => a - b),
      reassembledText: buildReassembledText(
        protocol,
        packets,
        arrivedSet,
        droppedSet,
        udpStream,
      ),
      retransmitCountSoFar: retransmitCount,
    });
  };

  // Step 0: DNS Lookup
  pushStep({
    kind: 'dns',
    activeLayer: 'application',
    activePacketSeq: null,
    fromNode: 'HostA',
    toNode: 'HostB',
    activeLinkId: null,
    routeChoice: null,
    direction: 'forward',
    isRetransmit: false,
    isCongestedHop: false,
    header: null,
    title: 'DNS 주소 조회',
    message: `Host A가 도메인 이름 "${DST_DOMAIN}"을(를) DNS 서버에 질의하여 목적지 IP 주소 ${DST_HOST_IP}를 알아냅니다.`,
  });

  // Step 1: 4-Layer Encapsulation & Packetization
  const firstPacket = packets[0];
  pushStep({
    kind: 'encapsulate',
    activeLayer: 'transport',
    activePacketSeq: firstPacket ? firstPacket.seq : null,
    fromNode: 'HostA',
    toNode: null,
    activeLinkId: null,
    routeChoice: null,
    direction: 'forward',
    isRetransmit: false,
    isCongestedHop: false,
    header: firstPacket
      ? {
          seq: firstPacket.seq,
          total: totalPackets,
          protocol,
          srcPort,
          dstPort,
          srcIP: SRC_HOST_IP,
          dstIP: DST_HOST_IP,
          srcMAC: TOPOLOGY_NODE_MAP.HostA.mac,
          dstMAC: TOPOLOGY_NODE_MAP.R1.mac,
          ttl: 64,
          flags: protocol === 'TCP' ? 'PSH, ACK' : 'DGRAM',
          payloadPreview: firstPacket.payload,
        }
      : null,
    title: '4계층 캡슐화 · 패킷 분할',
    message: `메시지 "${originalMessage}"을(를) ${totalPackets}개 패킷으로 나누고, ${protocol} 헤더(포트·순서번호), IP 헤더(종단간 주소), MAC 헤더(첫 홉 주소)를 순서대로 캡슐화합니다.`,
  });

  const emitHop = (
    pkt: MessagePacket,
    from: NodeId,
    to: NodeId,
    hopNumber: number,
    routeChoice: 'upper' | 'lower',
    options: { isRetransmit?: boolean; shouldDrop?: boolean } = {},
  ) => {
    const isRetransmit = options.isRetransmit === true;
    const shouldDrop = options.shouldDrop === true;
    const linkId = getLinkId(from, to);
    const isCongestedHop =
      (congestedLink === 'R1-R2' && linkId === 'R1-R2') ||
      (congestedLink === 'R1-R3' && linkId === 'R1-R3');

    if (from === 'R3' || to === 'R3') {
      usedLowerPath = true;
    }

    const fromMeta = TOPOLOGY_NODE_MAP[from];
    const toMeta = TOPOLOGY_NODE_MAP[to];
    const ttl = Math.max(1, 64 - (hopNumber - 1));
    const header: PacketHeader = {
      seq: pkt.seq,
      total: totalPackets,
      protocol,
      srcPort,
      dstPort,
      srcIP: SRC_HOST_IP,
      dstIP: DST_HOST_IP,
      srcMAC: fromMeta.mac,
      dstMAC: toMeta.mac,
      ttl,
      flags: isRetransmit
        ? 'RETX, PSH'
        : protocol === 'TCP'
          ? 'PSH, ACK'
          : 'DGRAM',
      payloadPreview: pkt.payload,
    };

    if (shouldDrop) {
      positions[pkt.seq] = 'dropped';
      droppedSet.add(pkt.seq);
      udpStream.push({ seq: pkt.seq, dropped: true, payload: pkt.payload });
      pushStep({
        kind: 'drop',
        activeLayer: 'link',
        activePacketSeq: pkt.seq,
        fromNode: from,
        toNode: to,
        activeLinkId: linkId,
        routeChoice,
        direction: 'forward',
        isRetransmit,
        isCongestedHop,
        header,
        title: `패킷 #${pkt.seq} 전송 중 손실`,
        message: `패킷 #${pkt.seq}("${pkt.payload}")이(가) ${from} → ${to} 구간에서 손실되었습니다. ${
          protocol === 'TCP'
            ? 'TCP는 ACK 미수신 타임아웃으로 누락을 감지해 재전송합니다.'
            : 'UDP는 확인 응답(ACK)이 없어 손실된 패킷을 복구하지 않습니다.'
        }`,
      });
      return;
    }

    positions[pkt.seq] = to;
    const arrivedAtHostB = to === 'HostB';
    if (arrivedAtHostB) {
      arrivalOrder.push(pkt.seq);
      arrivedSet.add(pkt.seq);
      if (isRetransmit) {
        recoveredSet.add(pkt.seq);
      } else {
        udpStream.push({ seq: pkt.seq, dropped: false, payload: pkt.payload });
      }
    }

    const isRouterDecision = from === 'R1';
    const layer: NetworkLayerId = isRouterDecision ? 'network' : 'link';
    const prefix = isRetransmit ? '[재전송] ' : '';

    let detail = '';
    if (arrivedAtHostB) {
      detail = `${prefix}패킷 #${pkt.seq}("${pkt.payload}")이(가) Host B에 도착했습니다. 도착 IP(${DST_HOST_IP}) 일치 확인, 마지막 홉 MAC ${fromMeta.mac} → ${toMeta.mac}.`;
    } else if (isCongestedHop) {
      detail = `${prefix}패킷 #${pkt.seq}이(가) 혼잡 링크 ${from} → ${to}에 진입해 지연됩니다. IP는 고정(${SRC_HOST_IP}→${DST_HOST_IP}), MAC은 ${fromMeta.mac} → ${toMeta.mac}로 교체.`;
    } else if (from === 'R1' && to === 'R3') {
      detail = `${prefix}R1이 R1-R2 혼잡을 피해 패킷 #${pkt.seq}을(를) 우회 경로 R3로 동적 라우팅합니다. IP 고정, MAC ${fromMeta.mac} → ${toMeta.mac}.`;
    } else if (from === 'R1' && to === 'R2' && congestedLink === 'R1-R3') {
      detail = `${prefix}R1이 혼잡한 R1-R3 링크를 피해 최적 경로인 R2로 패킷 #${pkt.seq}을(를) 유지 전달합니다. IP 고정(${SRC_HOST_IP}→${DST_HOST_IP}), MAC ${fromMeta.mac} → ${toMeta.mac}.`;
    } else {
      detail = `${prefix}패킷 #${pkt.seq}("${pkt.payload}") ${from} → ${to} 이동. 종단간 IP(${SRC_HOST_IP}→${DST_HOST_IP})는 유지되고 구간 MAC만 ${fromMeta.mac} → ${toMeta.mac}로 갱신됩니다.`;
    }

    pushStep({
      kind: 'hop',
      activeLayer: layer,
      activePacketSeq: pkt.seq,
      fromNode: from,
      toNode: to,
      activeLinkId: linkId,
      routeChoice,
      direction: 'forward',
      isRetransmit,
      isCongestedHop,
      header,
      title: `${prefix}패킷 #${pkt.seq}: ${from} → ${to}`,
      message: detail,
    });
  };

  // Emit initial transit steps
  if (congestedLink === 'R1-R2') {
    // Interleave adjacent pairs so even packet reroutes via R3 and overtakes odd packet stuck on R1-R2.
    for (let i = 0; i < packets.length; i += 2) {
      const oddPkt = packets[i];
      const evenPkt = packets[i + 1];

      if (!evenPkt) {
        // Single remaining packet reroutes cleanly via lower (R3) path.
        const dropThis = oddPkt.index === dropPacketIndex;
        emitHop(oddPkt, 'HostA', 'R1', 1, 'lower');
        emitHop(oddPkt, 'R1', 'R3', 2, 'lower');
        emitHop(oddPkt, 'R3', 'R4', 3, 'lower', { shouldDrop: dropThis });
        if (!dropThis) {
          emitHop(oddPkt, 'R4', 'HostB', 4, 'lower');
        }
        continue;
      }

      const dropOdd = oddPkt.index === dropPacketIndex;
      const dropEven = evenPkt.index === dropPacketIndex;

      // Odd packet enters congested R1-R2 and waits there while even packet bypasses via R3.
      emitHop(oddPkt, 'HostA', 'R1', 1, 'upper');
      emitHop(oddPkt, 'R1', 'R2', 2, 'upper');

      emitHop(evenPkt, 'HostA', 'R1', 1, 'lower');
      emitHop(evenPkt, 'R1', 'R3', 2, 'lower');
      emitHop(evenPkt, 'R3', 'R4', 3, 'lower', { shouldDrop: dropEven });
      if (!dropEven) {
        emitHop(evenPkt, 'R4', 'HostB', 4, 'lower');
      }

      emitHop(oddPkt, 'R2', 'R4', 3, 'upper', { shouldDrop: dropOdd });
      if (!dropOdd) {
        emitHop(oddPkt, 'R4', 'HostB', 4, 'upper');
      }
    }
  } else {
    // Clear upper path HostA -> R1 -> R2 -> R4 -> HostB (avoids R1-R3 when congested).
    for (const pkt of packets) {
      const dropThis = pkt.index === dropPacketIndex;
      emitHop(pkt, 'HostA', 'R1', 1, 'upper');
      emitHop(pkt, 'R1', 'R2', 2, 'upper');
      emitHop(pkt, 'R2', 'R4', 3, 'upper', { shouldDrop: dropThis });
      if (!dropThis) {
        emitHop(pkt, 'R4', 'HostB', 4, 'upper');
      }
    }
  }

  // TCP reliability phase: timeout detection, retransmission, ACK
  if (protocol === 'TCP') {
    const droppedPacket =
      dropPacketIndex >= 0 && dropPacketIndex < packets.length
        ? packets[dropPacketIndex]
        : null;

    if (droppedPacket) {
      pushStep({
        kind: 'timeout',
        activeLayer: 'transport',
        activePacketSeq: droppedPacket.seq,
        fromNode: 'HostA',
        toNode: null,
        activeLinkId: null,
        routeChoice: null,
        direction: 'forward',
        isRetransmit: false,
        isCongestedHop: false,
        header: null,
        title: `TCP 타임아웃 · 패킷 #${droppedPacket.seq} 재전송 트리거`,
        message: `Host A의 재전송 타이머(RTO)가 만료되어 패킷 #${droppedPacket.seq}의 ACK 미수신을 감지했습니다. 역방향 패킷 없이 송신측이 재전송을 시작합니다.`,
      });

      retransmitCount += 1;
      positions[droppedPacket.seq] = 'HostA';
      const bestRoute: 'upper' | 'lower' =
        congestedLink === 'R1-R2' ? 'lower' : 'upper';
      const midRouter: NodeId = bestRoute === 'lower' ? 'R3' : 'R2';

      emitHop(droppedPacket, 'HostA', 'R1', 1, bestRoute, {
        isRetransmit: true,
      });
      emitHop(droppedPacket, 'R1', midRouter, 2, bestRoute, {
        isRetransmit: true,
      });
      emitHop(droppedPacket, midRouter, 'R4', 3, bestRoute, {
        isRetransmit: true,
      });
      emitHop(droppedPacket, 'R4', 'HostB', 4, bestRoute, {
        isRetransmit: true,
      });
    }

    pushStep({
      kind: 'ack',
      activeLayer: 'transport',
      activePacketSeq: null,
      fromNode: 'HostB',
      toNode: 'HostA',
      activeLinkId: null,
      routeChoice: null,
      direction: 'reverse',
      isRetransmit: false,
      isCongestedHop: false,
      header: {
        seq: totalPackets,
        total: totalPackets,
        protocol: 'TCP',
        srcPort: dstPort,
        dstPort: srcPort,
        srcIP: DST_HOST_IP,
        dstIP: SRC_HOST_IP,
        srcMAC: TOPOLOGY_NODE_MAP.HostB.mac,
        dstMAC: TOPOLOGY_NODE_MAP.R4.mac,
        ttl: 64,
        flags: 'ACK (ALL)',
        payloadPreview: `ACK 1..${totalPackets}`,
      },
      title: 'TCP 확인 응답 (ACK) 완료',
      message: `Host B가 패킷 #1~#${totalPackets} 수신을 확인하는 ACK를 Host A로 회신합니다.`,
    });
  }

  // Final Reassembly Step
  const arrivedOutOfOrder = arrivalOrder.some(
    (seq, idx) => idx > 0 && seq < arrivalOrder[idx - 1],
  );
  const missingFinal = packets
    .filter((pkt) => !arrivedSet.has(pkt.seq))
    .map((pkt) => pkt.seq);
  const finalReassembled = buildReassembledText(
    protocol,
    packets,
    arrivedSet,
    droppedSet,
    udpStream,
  );

  let integrityPct = 100;
  if (protocol === 'TCP') {
    integrityPct = round1((arrivedSet.size / Math.max(1, totalPackets)) * 100);
  } else {
    const deliveredRatio = arrivedSet.size / Math.max(1, totalPackets);
    let inOrderCount = 0;
    for (let i = 0; i < packets.length; i += 1) {
      const entry = udpStream[i];
      if (entry && !entry.dropped && entry.seq === i + 1) {
        inOrderCount += 1;
      }
    }
    const orderRatio = inOrderCount / Math.max(1, totalPackets);
    integrityPct = arrivedOutOfOrder
      ? round1((deliveredRatio * 0.7 + orderRatio * 0.3) * 100)
      : round1(deliveredRatio * 100);
  }

  const deliveryRatePct = round1(
    (arrivedSet.size / Math.max(1, totalPackets)) * 100,
  );

  pushStep({
    kind: 'reassemble',
    activeLayer: 'application',
    activePacketSeq: null,
    fromNode: null,
    toNode: 'HostB',
    activeLinkId: null,
    routeChoice: null,
    direction: 'forward',
    isRetransmit: false,
    isCongestedHop: false,
    header: null,
    title:
      protocol === 'TCP'
        ? 'TCP 순서 재정렬 · 100% 복원 완료'
        : 'UDP 즉시 전달 완료',
    message:
      protocol === 'TCP'
        ? `Host B가 도착 순서(${arrivalOrder.map((s) => `#${s}`).join(' → ')})를 순서 번호(Seq) 기준으로 재정렬하여 "${finalReassembled}"을(를) 손실 없이 복원했습니다.${
            retransmitCount > 0 ? ` (재전송 ${retransmitCount}회 수행)` : ''
          }`
        : missingFinal.length > 0
          ? `UDP는 재전송 없이 도착한 패킷만 즉시 전달했습니다. 누락(${missingFinal.map((s) => `#${s}`).join(', ')}) 구간은 □로 남아 복원 결과는 "${finalReassembled}"입니다.`
          : arrivedOutOfOrder
            ? `모든 패킷이 도착했지만 UDP는 순서를 재정렬하지 않아 도착 순서(${arrivalOrder.map((s) => `#${s}`).join(' → ')})대로 "${finalReassembled}"이(가) 전달되었습니다.`
            : `손실·역전 없이 모든 패킷이 도착해 "${finalReassembled}"을(를) 적은 단계로 빠르게 전달했습니다.`,
  });

  const summary: ProtocolComparisonMetrics = {
    protocol,
    totalSteps: steps.length,
    retransmissions: retransmitCount,
    deliveredPackets: arrivedSet.size,
    totalPackets,
    missingSeqs: missingFinal,
    outOfOrder: arrivedOutOfOrder,
    deliveryRatePct,
    integrityPct,
    reassembled: finalReassembled,
    usedLowerPath,
  };

  return { steps, summary };
}

/**
 * Generates a deterministic step-by-step packet routing trace across the 6-node
 * topology along with simultaneous TCP vs UDP summary comparison metrics.
 */
export function simulatePacketRouting(
  rawParams: Partial<PacketRoutingParams> = {},
): PacketRoutingSimulation {
  const params = parsePacketRoutingParams({
    protocol: rawParams.protocol,
    dropPacketIndex: rawParams.dropPacketIndex,
    message: rawParams.message,
    mtuBytes: rawParams.mtuBytes,
    congestedLink: rawParams.congestedLink,
  });
  const originalMessage = params.message;
  const packets = splitMessageIntoPackets(originalMessage, params.mtuBytes);
  const charsLen = Array.from(originalMessage).length;
  const effectiveChunkSize = Math.max(
    params.mtuBytes,
    Math.ceil(charsLen / MAX_PACKETS),
  );
  const wasCappedToMaxPackets = effectiveChunkSize > params.mtuBytes;

  const tcpTrace = runSingleProtocolTrace(
    'TCP',
    params.dropPacketIndex,
    params.congestedLink,
    originalMessage,
    packets,
  );
  const udpTrace = runSingleProtocolTrace(
    'UDP',
    params.dropPacketIndex,
    params.congestedLink,
    originalMessage,
    packets,
  );

  const activeTrace = params.protocol === 'TCP' ? tcpTrace : udpTrace;

  return {
    params,
    originalMessage,
    effectiveChunkSize,
    wasCappedToMaxPackets,
    packets,
    steps: activeTrace.steps,
    summary: activeTrace.summary,
    comparison: {
      tcp: tcpTrace.summary,
      udp: udpTrace.summary,
    },
    dnsRecord: {
      domain: DST_DOMAIN,
      ip: DST_HOST_IP,
      recordType: 'A',
    },
  };
}
