export type IoTProtocol = 'Wi-Fi' | 'MQTT' | 'BLE';
export type SensorKey = 'temperature' | 'light' | 'distanceCm' | 'soilMoisture';
export type CompareOp = '<' | '>' | '<=' | '>=';
export type ActuatorKey = 'ledPwm' | 'servoValve' | 'coolingFan' | 'cloudAlert';

export interface SensorReadings {
  temperature: number;
  light: number;
  distanceCm: number;
  soilMoisture: number;
}

export interface NetworkConfig {
  protocol: IoTProtocol;
  online: boolean;
  latencyMs: number;
}

export interface IoTRule {
  id: string;
  sensor: SensorKey;
  op: CompareOp;
  threshold: number;
  target: ActuatorKey;
  cloudDependent: boolean;
  label: string;
}

export interface IoTPipelineState {
  sensing: SensorReadings;
  networkPacket: {
    status: 'delivered' | 'dropped';
    protocol: IoTProtocol;
    latencyMs: number;
    payloadJson: string;
    bytes: number;
  };
  cloudAnalysis: {
    logged: boolean;
    triggeredRuleIds: string[];
    statusSummary: string;
  };
  actuatorOutput: {
    ledPwmPercent: number;
    servoAngleDeg: number;
    coolingFanOn: boolean;
    cloudAlertActive: boolean;
    localFallbackActive: boolean;
  };
}

export const DEFAULT_IOT_RULES: readonly IoTRule[] = [
  {
    id: 'soil-valve-local',
    sensor: 'soilMoisture',
    op: '<',
    threshold: 40,
    target: 'servoValve',
    cloudDependent: false,
    label: '토양 수분 임계값 미만 시 급수 밸브(서보) 열기 [로컬 비상 제어]',
  },
  {
    id: 'soil-cloud-alert',
    sensor: 'soilMoisture',
    op: '<',
    threshold: 40,
    target: 'cloudAlert',
    cloudDependent: true,
    label: '토양 건조 감지 시 원격 알림 발송 [클라우드 전용]',
  },
  {
    id: 'temp-fan',
    sensor: 'temperature',
    op: '>=',
    threshold: 28,
    target: 'coolingFan',
    cloudDependent: false,
    label: '실내·온실 고온 시 환기 팬 가동 [로컬 제어]',
  },
  {
    id: 'light-led',
    sensor: 'light',
    op: '<',
    threshold: 350,
    target: 'ledPwm',
    cloudDependent: false,
    label: '조도 부족 시 생장·보조 LED 밝기(PWM) 증가 [로컬 제어]',
  },
];

/**
 * Clamps a numeric value into [min, max], safely recovering non-finite or NaN inputs.
 */
export function clamp(value: number, min: number, max: number): number {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  if (Number.isNaN(value)) {
    return low;
  }
  if (value < low) {
    return low;
  }
  if (value > high) {
    return high;
  }
  return value;
}

/**
 * Maps an analog sensor reading into PWM duty percentage (0..100),
 * servo horn angle (0..180 deg), and 10-bit ADC readout (0..1023).
 */
export function mapAnalogToPwm(
  rawValue: number,
  maxRaw = 100,
): { pwmPercent: number; servoAngleDeg: number; adc10Bit: number } {
  const safeMax = Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : 100;
  const safeRaw = Number.isFinite(rawValue) ? rawValue : 0;
  const ratio = clamp(safeRaw, 0, safeMax) / safeMax;

  return {
    pwmPercent: Math.round(ratio * 100),
    servoAngleDeg: Math.round(ratio * 180),
    adc10Bit: Math.round(ratio * 1023),
  };
}

function sanitizeReadings(readings: SensorReadings): SensorReadings {
  return {
    temperature: Math.round(clamp(readings.temperature, -20, 60) * 10) / 10,
    light: Math.round(clamp(readings.light, 0, 1000)),
    distanceCm: Math.round(clamp(readings.distanceCm, 2, 400)),
    soilMoisture: Math.round(clamp(readings.soilMoisture, 0, 100)),
  };
}

function matchesRule(value: number, op: CompareOp, threshold: number): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(threshold)) {
    return false;
  }
  switch (op) {
    case '<':
      return value < threshold;
    case '>':
      return value > threshold;
    case '<=':
      return value <= threshold;
    case '>=':
      return value >= threshold;
  }
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Evaluates whether a single rule's threshold condition is satisfied by the given sensor readings.
 */
export function evaluateRuleCondition(
  rule: IoTRule,
  readings: SensorReadings,
): boolean {
  const sensing = sanitizeReadings(readings);
  return matchesRule(sensing[rule.sensor], rule.op, rule.threshold);
}

/**
 * Evaluates the 4-stage IoT architecture pipeline:
 * Sensing -> Network Transmission -> Cloud Storage/Analysis -> Actuator Control.
 * Preserves live local sensing and distinguishes local fallback from cloud alerts when offline.
 */
export function evaluateIoTPipeline(
  readings: SensorReadings,
  network: NetworkConfig,
  rules: readonly IoTRule[],
): IoTPipelineState {
  const sensing = sanitizeReadings(readings);
  const safeProtocol: IoTProtocol =
    network.protocol === 'Wi-Fi' ||
    network.protocol === 'MQTT' ||
    network.protocol === 'BLE'
      ? network.protocol
      : 'MQTT';
  const configuredLatency = Math.round(clamp(network.latencyMs, 0, 5000));
  const payloadJson = JSON.stringify({
    protocol: safeProtocol,
    sensors: sensing,
  });
  const bytes = utf8ByteLength(payloadJson);

  const matchingRules = rules.filter((rule) =>
    matchesRule(sensing[rule.sensor], rule.op, rule.threshold),
  );

  if (network.online) {
    const triggeredRuleIds = matchingRules.map((rule) => rule.id);
    const activeTargets = new Set<ActuatorKey>(
      matchingRules.map((rule) => rule.target),
    );
    const ledPwmPercent = activeTargets.has('ledPwm')
      ? clamp(Math.round(((1000 - sensing.light) / 1000) * 100), 30, 100)
      : 0;

    return {
      sensing,
      networkPacket: {
        status: 'delivered',
        protocol: safeProtocol,
        latencyMs: configuredLatency,
        payloadJson,
        bytes,
      },
      cloudAnalysis: {
        logged: true,
        triggeredRuleIds,
        statusSummary:
          triggeredRuleIds.length > 0
            ? `클라우드 저장 완료 · 규칙 ${triggeredRuleIds.length}건 충족 및 제어 명령 전달`
            : '클라우드 저장 완료 · 모든 센서 수치가 정상 범위입니다.',
      },
      actuatorOutput: {
        ledPwmPercent,
        servoAngleDeg: activeTargets.has('servoValve') ? 90 : 0,
        coolingFanOn: activeTargets.has('coolingFan'),
        cloudAlertActive: activeTargets.has('cloudAlert'),
        localFallbackActive: false,
      },
    };
  }

  // Offline: sensing continues, but packet drops and cloud storage/alerts cannot run.
  // Only non-cloud-dependent rules execute via direct local controller fallback.
  const localRules = matchingRules.filter(
    (rule) => !rule.cloudDependent && rule.target !== 'cloudAlert',
  );
  const localTargets = new Set<ActuatorKey>(
    localRules.map((rule) => rule.target),
  );
  const localFallbackActive = localRules.length > 0;
  const ledPwmPercent = localTargets.has('ledPwm')
    ? clamp(Math.round(((1000 - sensing.light) / 1000) * 100), 30, 100)
    : 0;

  return {
    sensing,
    networkPacket: {
      status: 'dropped',
      protocol: safeProtocol,
      latencyMs: 0,
      payloadJson,
      bytes,
    },
    cloudAnalysis: {
      logged: false,
      triggeredRuleIds: [],
      statusSummary: localFallbackActive
        ? '네트워크 단절 · 클라우드 저장·원격 알림 중단 (로컬 제어기 비상 동작 중)'
        : '네트워크 단절 · 패킷 손실로 클라우드 저장 및 원격 제어가 중단되었습니다.',
    },
    actuatorOutput: {
      ledPwmPercent,
      servoAngleDeg: localTargets.has('servoValve') ? 90 : 0,
      coolingFanOn: localTargets.has('coolingFan'),
      cloudAlertActive: false,
      localFallbackActive,
    },
  };
}
