import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cloud,
  CloudOff,
  Cpu,
  Radio,
  Thermometer,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { LabExperimentSummary, LabRuntimeProps } from '../types';
import {
  clamp,
  evaluateIoTPipeline,
  evaluateRuleCondition,
  mapAnalogToPwm,
  type CompareOp,
  type IoTProtocol,
  type IoTRule,
  type SensorReadings,
} from './engine';

type ScenarioId = 'smart-farm' | 'smart-classroom';
type InputMode = 'analog' | 'digital';

type Iot4StageParams = {
  scenario: ScenarioId;
  soilMoisture: number;
  temperature: number;
  light: number;
  distanceCm: number;
  protocol: IoTProtocol;
  networkOnline: boolean;
  latencyMs: number;
  threshold: number;
  soilOp: CompareOp;
  tempThreshold: number;
  lightThreshold: number;
};

type PhysicalPwmParams = {
  scenario: 'pwm-physical';
  inputMode: InputMode;
  sensorPercent: number;
  digitalHigh: boolean;
  pwmFrequencyHz: 490 | 980;
};

interface CloudLogPoint {
  step: number;
  soilMoisture: number;
  logged: boolean;
  triggeredCount: number;
}

type Iot4RuntimeState = {
  scopeKey: string;
  params: Iot4StageParams;
  cloudHistory: CloudLogPoint[];
};

type PwmRuntimeState = {
  scopeKey: string;
  params: PhysicalPwmParams;
};

const DEFAULT_IOT4_PARAMS: Iot4StageParams = {
  scenario: 'smart-farm',
  soilMoisture: 32,
  temperature: 26,
  light: 520,
  distanceCm: 45,
  protocol: 'MQTT',
  networkOnline: true,
  latencyMs: 120,
  threshold: 40,
  soilOp: '<',
  tempThreshold: 28,
  lightThreshold: 350,
};

const DEFAULT_PWM_PARAMS: PhysicalPwmParams = {
  scenario: 'pwm-physical',
  inputMode: 'analog',
  sensorPercent: 50,
  digitalHigh: true,
  pwmFrequencyHz: 490,
};

const PROTOCOLS: readonly IoTProtocol[] = ['Wi-Fi', 'MQTT', 'BLE'];
const COMPARE_OPS: readonly CompareOp[] = ['<', '<=', '>', '>='];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseCompareOp(value: unknown, fallback: CompareOp): CompareOp {
  if (value === '<' || value === '>' || value === '<=' || value === '>=') {
    return value;
  }
  return fallback;
}

function parseProtocol(value: unknown, fallback: IoTProtocol): IoTProtocol {
  if (value === 'Wi-Fi' || value === 'MQTT' || value === 'BLE') {
    return value;
  }
  return fallback;
}

function parseIot4StageParams(
  raw: Record<string, unknown> | undefined,
): Iot4StageParams {
  if (!raw) {
    return { ...DEFAULT_IOT4_PARAMS };
  }
  const scenario: ScenarioId =
    raw.scenario === 'smart-classroom' ? 'smart-classroom' : 'smart-farm';
  return {
    scenario,
    soilMoisture: isFiniteNumber(raw.soilMoisture)
      ? Math.round(clamp(raw.soilMoisture, 0, 100))
      : DEFAULT_IOT4_PARAMS.soilMoisture,
    temperature: isFiniteNumber(raw.temperature)
      ? Math.round(clamp(raw.temperature, 0, 45))
      : DEFAULT_IOT4_PARAMS.temperature,
    light: isFiniteNumber(raw.light)
      ? Math.round(clamp(raw.light, 0, 1000))
      : DEFAULT_IOT4_PARAMS.light,
    distanceCm: isFiniteNumber(raw.distanceCm)
      ? Math.round(clamp(raw.distanceCm, 2, 200))
      : DEFAULT_IOT4_PARAMS.distanceCm,
    protocol: parseProtocol(raw.protocol, DEFAULT_IOT4_PARAMS.protocol),
    networkOnline:
      typeof raw.networkOnline === 'boolean'
        ? raw.networkOnline
        : DEFAULT_IOT4_PARAMS.networkOnline,
    latencyMs: isFiniteNumber(raw.latencyMs)
      ? Math.round(clamp(raw.latencyMs, 20, 800))
      : DEFAULT_IOT4_PARAMS.latencyMs,
    threshold: isFiniteNumber(raw.threshold)
      ? Math.round(clamp(raw.threshold, 10, 90))
      : DEFAULT_IOT4_PARAMS.threshold,
    soilOp: parseCompareOp(raw.soilOp, DEFAULT_IOT4_PARAMS.soilOp),
    tempThreshold: isFiniteNumber(raw.tempThreshold)
      ? Math.round(clamp(raw.tempThreshold, 15, 40))
      : DEFAULT_IOT4_PARAMS.tempThreshold,
    lightThreshold: isFiniteNumber(raw.lightThreshold)
      ? Math.round(clamp(raw.lightThreshold, 100, 800))
      : DEFAULT_IOT4_PARAMS.lightThreshold,
  };
}

function parsePhysicalPwmParams(
  raw: Record<string, unknown> | undefined,
): PhysicalPwmParams {
  if (!raw) {
    return { ...DEFAULT_PWM_PARAMS };
  }
  const inputMode: InputMode =
    raw.inputMode === 'digital' ? 'digital' : 'analog';
  const pwmFrequencyHz: 490 | 980 =
    raw.pwmFrequencyHz === 980 ? 980 : 490;
  return {
    scenario: 'pwm-physical',
    inputMode,
    sensorPercent: isFiniteNumber(raw.sensorPercent)
      ? Math.round(clamp(raw.sensorPercent, 0, 100))
      : DEFAULT_PWM_PARAMS.sensorPercent,
    digitalHigh:
      typeof raw.digitalHigh === 'boolean'
        ? raw.digitalHigh
        : DEFAULT_PWM_PARAMS.digitalHigh,
    pwmFrequencyHz,
  };
}

function toRecord(
  obj: Iot4StageParams | PhysicalPwmParams,
): Record<string, unknown> {
  return { ...obj };
}

function buildRulesFromParams(p: Iot4StageParams): IoTRule[] {
  const isClassroom = p.scenario === 'smart-classroom';
  return [
    {
      id: 'soil-valve-local',
      sensor: 'soilMoisture',
      op: p.soilOp,
      threshold: p.threshold,
      target: 'servoValve',
      cloudDependent: false,
      label: isClassroom
        ? `화분 습도 ${p.soilOp} ${p.threshold}% → 자동 급수 밸브 [로컬 비상 제어]`
        : `토양 수분 ${p.soilOp} ${p.threshold}% → 급수 밸브 열기 [로컬 비상 제어]`,
    },
    {
      id: 'soil-cloud-alert',
      sensor: 'soilMoisture',
      op: p.soilOp,
      threshold: p.threshold,
      target: 'cloudAlert',
      cloudDependent: true,
      label: isClassroom
        ? `화분 습도 ${p.soilOp} ${p.threshold}% → 교사 앱 원격 알림 [클라우드 전용]`
        : `토양 수분 ${p.soilOp} ${p.threshold}% → 관리자 원격 알림 [클라우드 전용]`,
    },
    {
      id: 'temp-fan',
      sensor: 'temperature',
      op: '>=',
      threshold: p.tempThreshold,
      target: 'coolingFan',
      cloudDependent: false,
      label: `온도 >= ${p.tempThreshold}°C → 환기 팬 가동 [로컬 제어]`,
    },
    {
      id: 'light-led',
      sensor: 'light',
      op: '<',
      threshold: p.lightThreshold,
      target: 'ledPwm',
      cloudDependent: false,
      label: `조도 < ${p.lightThreshold}lx → 보조 LED PWM 점등 [로컬 제어]`,
    },
  ];
}

function buildIot4Summary(
  p: Iot4StageParams,
  seed: number,
): LabExperimentSummary {
  const readings: SensorReadings = {
    temperature: p.temperature,
    light: p.light,
    distanceCm: p.distanceCm,
    soilMoisture: p.soilMoisture,
  };
  const rules = buildRulesFromParams(p);
  const pipeline = evaluateIoTPipeline(
    readings,
    { protocol: p.protocol, online: p.networkOnline, latencyMs: p.latencyMs },
    rules,
  );

  const scenarioLabel =
    p.scenario === 'smart-classroom' ? '스마트 교실' : '스마트 팜';
  const networkText = p.networkOnline
    ? `${p.protocol} 연결 (${p.latencyMs}ms · 전송 성공)`
    : `${p.protocol} 단절 (오프라인 · 패킷 손실)`;
  const cloudText = pipeline.cloudAnalysis.logged
    ? `저장 완료 · 규칙 ${pipeline.cloudAnalysis.triggeredRuleIds.length}건 충족`
    : '저장 중단 (패킷 미수신)';
  const actuatorText = `서보 밸브 ${pipeline.actuatorOutput.servoAngleDeg}° · 팬 ${pipeline.actuatorOutput.coolingFanOn ? 'ON' : 'OFF'} · LED ${pipeline.actuatorOutput.ledPwmPercent}% · 원격알림 ${pipeline.actuatorOutput.cloudAlertActive ? '발송' : '미발송'}`;

  return {
    labTitle: '가상 피지컬 & IoT 시스템 랩',
    presetLabel: 'IoT 4단계 흐름 (스마트 팜·교실)',
    seed,
    params: [
      { label: '① 시나리오·구성요소', value: `${scenarioLabel} (센서→네트워크→클라우드→액추에이터)` },
      {
        label: '② 입력 센서 값',
        value: `토양 ${p.soilMoisture}% · 온도 ${p.temperature}°C · 조도 ${p.light}lx · 거리 ${p.distanceCm}cm`,
      },
      { label: '② 네트워크 설정', value: networkText },
      {
        label: '③ 제어 규칙 임계값',
        value: `토양 ${p.soilOp} ${p.threshold}% / 온도 >= ${p.tempThreshold}°C / 조도 < ${p.lightThreshold}lx`,
      },
    ],
    metrics: [
      {
        label: '패킷 상태 (② 전송)',
        value: `${pipeline.networkPacket.status === 'delivered' ? '전송 성공' : '패킷 손실'} (${pipeline.networkPacket.bytes}B)`,
      },
      { label: '클라우드 분석 (③ 저장)', value: cloudText },
      { label: '출력 결과 (④ 제어)', value: actuatorText },
      {
        label: '동작 모드 구분',
        value: p.networkOnline
          ? 'IoT 4단계 정상 연동'
          : pipeline.actuatorOutput.localFallbackActive
            ? '오프라인 — 로컬 제어기 비상 폴백만 동작'
            : '오프라인 — 원격 제어 중단',
      },
    ],
    observationNote:
      `[① 구성요소·동작 원리] ${scenarioLabel} 환경에서 4단계(감지→${p.protocol} 전송→클라우드 분석→제어)로 동작. ` +
      `[② 입출력 장치 구성] 입력(토양수분·온도·조도·초음파) → 출력(서보밸브·환기팬·보조LED·원격알림). ` +
      `[③ 제어 규칙 및 실행 결과] ${pipeline.cloudAnalysis.statusSummary} / ${actuatorText}.`,
    reproduceUrl: '',
  };
}

function buildPwmSummary(
  p: PhysicalPwmParams,
  seed: number,
): LabExperimentSummary {
  const effectivePercent =
    p.inputMode === 'digital' ? (p.digitalHigh ? 100 : 0) : p.sensorPercent;
  const mapped = mapAnalogToPwm(effectivePercent, 100);
  const voltage = ((mapped.adc10Bit / 1023) * 5).toFixed(2);
  const inputLabel =
    p.inputMode === 'digital'
      ? `디지털 입력(D2): ${p.digitalHigh ? 'HIGH (1)' : 'LOW (0)'}`
      : `아날로그 입력(A0): ${p.sensorPercent}%`;

  return {
    labTitle: '가상 피지컬 & IoT 시스템 랩',
    presetLabel: '가상 피지컬 PWM · 입출력 제어',
    seed,
    params: [
      { label: '① 입력 신호 모드', value: inputLabel },
      { label: 'PWM 반송 주파수', value: `${p.pwmFrequencyHz} Hz` },
    ],
    metrics: [
      {
        label: 'ADC 10비트 변환값',
        value: `${mapped.adc10Bit} / 1023 (${voltage}V)`,
      },
      { label: 'PWM 듀티 사이클', value: `${mapped.pwmPercent}%` },
      {
        label: '출력 액추에이터',
        value: `LED 밝기 ${mapped.pwmPercent}% · 서보 각도 ${mapped.servoAngleDeg}°`,
      },
    ],
    observationNote:
      `[① 구성요소·동작 원리] 마이크로컨트롤러가 ${p.inputMode === 'digital' ? '이산 디지털(0/1)' : '연속 아날로그(ADC 0~1023)'} 신호를 읽어 ${p.pwmFrequencyHz}Hz PWM 사각파로 변환. ` +
      `[② 입출력 장치 구성] 입력(${p.inputMode === 'digital' ? '버튼 스위치 D2' : '가변/조도 센서 A0'}) → 출력(PWM LED D9 · 서보모터 D10). ` +
      `[③ 제어 규칙 및 실행 결과] 듀티 사이클 ${mapped.pwmPercent}% 적용으로 LED 밝기 ${mapped.pwmPercent}%, 서보 혼 각도 ${mapped.servoAngleDeg}° 출력.`,
    reproduceUrl: '',
  };
}

function createInitialIotState(
  scopeKey: string,
  initialParams: Record<string, unknown> | undefined,
): Iot4RuntimeState {
  const initial = parseIot4StageParams(initialParams);
  const pipeline = evaluateIoTPipeline(
    {
      temperature: initial.temperature,
      light: initial.light,
      distanceCm: initial.distanceCm,
      soilMoisture: initial.soilMoisture,
    },
    {
      protocol: initial.protocol,
      online: initial.networkOnline,
      latencyMs: initial.latencyMs,
    },
    buildRulesFromParams(initial),
  );
  return {
    scopeKey,
    params: initial,
    cloudHistory: [
      {
        step: 1,
        soilMoisture: initial.soilMoisture,
        logged: pipeline.cloudAnalysis.logged,
        triggeredCount: pipeline.cloudAnalysis.triggeredRuleIds.length,
      },
    ],
  };
}

function createInitialPwmState(
  scopeKey: string,
  initialParams: Record<string, unknown> | undefined,
): PwmRuntimeState {
  return {
    scopeKey,
    params: parsePhysicalPwmParams(initialParams),
  };
}

export default function IotPhysicalLab({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const isPwmPreset = presetId === 'physical-pwm';
  const currentScopeKey = `${presetId}:${resetSignal}`;

  const [iotState, setIotState] = useState<Iot4RuntimeState>(() =>
    createInitialIotState(currentScopeKey, initialParams),
  );
  const [pwmState, setPwmState] = useState<PwmRuntimeState>(() =>
    createInitialPwmState(currentScopeKey, initialParams),
  );

  const latestPropsRef = useRef({
    seed,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });
  latestPropsRef.current = {
    seed,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  };

  useEffect(() => {
    const {
      initialParams: currentInitial,
      onPlaybackChange: emitPlayback,
    } = latestPropsRef.current;

    emitPlayback?.(null);

    if (presetId === 'physical-pwm') {
      setPwmState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : createInitialPwmState(currentScopeKey, currentInitial),
      );
    } else {
      setIotState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : createInitialIotState(currentScopeKey, currentInitial),
      );
    }
  }, [currentScopeKey, presetId]);

  useEffect(() => {
    const {
      onParamsChange: emitParams,
      onSummaryChange: emitSummary,
    } = latestPropsRef.current;

    if (isPwmPreset) {
      if (pwmState.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams(toRecord(pwmState.params), seed);
      emitSummary(buildPwmSummary(pwmState.params, seed));
    } else {
      if (iotState.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams(toRecord(iotState.params), seed);
      emitSummary(buildIot4Summary(iotState.params, seed));
    }
  }, [currentScopeKey, isPwmPreset, iotState, pwmState, seed]);

  const updateIotParams = useCallback(
    (updater: (prev: Iot4StageParams) => Iot4StageParams) => {
      setIotState((prev) => {
        const nextParams = updater(prev.params);
        const rules = buildRulesFromParams(nextParams);
        const pipe = evaluateIoTPipeline(
          {
            temperature: nextParams.temperature,
            light: nextParams.light,
            distanceCm: nextParams.distanceCm,
            soilMoisture: nextParams.soilMoisture,
          },
          {
            protocol: nextParams.protocol,
            online: nextParams.networkOnline,
            latencyMs: nextParams.latencyMs,
          },
          rules,
        );
        const nextStep =
          (prev.cloudHistory[prev.cloudHistory.length - 1]?.step ?? 0) + 1;
        const nextPoint: CloudLogPoint = {
          step: nextStep,
          soilMoisture: nextParams.soilMoisture,
          logged: pipe.cloudAnalysis.logged,
          triggeredCount: pipe.cloudAnalysis.triggeredRuleIds.length,
        };
        return {
          scopeKey: prev.scopeKey,
          params: nextParams,
          cloudHistory: [...prev.cloudHistory, nextPoint].slice(-12),
        };
      });
    },
    [],
  );

  const updatePwmParams = useCallback(
    (updater: (prev: PhysicalPwmParams) => PhysicalPwmParams) => {
      setPwmState((prev) => ({
        scopeKey: prev.scopeKey,
        params: updater(prev.params),
      }));
    },
    [],
  );

  const iotParams = iotState.params;
  const pwmParams = pwmState.params;
  const cloudHistory = iotState.cloudHistory;

  const iotRules = useMemo(
    () => buildRulesFromParams(iotParams),
    [iotParams],
  );

  const iotPipeline = useMemo(
    () =>
      evaluateIoTPipeline(
        {
          temperature: iotParams.temperature,
          light: iotParams.light,
          distanceCm: iotParams.distanceCm,
          soilMoisture: iotParams.soilMoisture,
        },
        {
          protocol: iotParams.protocol,
          online: iotParams.networkOnline,
          latencyMs: iotParams.latencyMs,
        },
        iotRules,
      ),
    [iotParams, iotRules],
  );

  if (isPwmPreset) {
    return (
      <PhysicalPwmStage
        params={pwmParams}
        presentationMode={presentationMode}
        onUpdate={updatePwmParams}
      />
    );
  }

  return (
    <Iot4StageView
      params={iotParams}
      rules={iotRules}
      pipeline={iotPipeline}
      cloudHistory={cloudHistory}
      presentationMode={presentationMode}
      onUpdate={updateIotParams}
    />
  );
}

function VirtualDesignNotice() {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 py-2.5 text-base text-[var(--p-muted)]"
    >
      <Cpu
        className="mt-1 h-4 w-4 shrink-0 text-[var(--p-accent)]"
        aria-hidden="true"
      />
      <p className="m-0 leading-relaxed">
        <strong className="font-medium text-[var(--p-ink)]">
          설계·연습용 가상 시뮬레이터:
        </strong>{' '}
        실물 센서와 마이크로컨트롤러를 배선하기 전에 구성요소, 제어 규칙, 네트워크 단절 상황을 미리 설계하고 검증하는 단계 도구입니다.
      </p>
    </div>
  );
}

interface Iot4StageViewProps {
  params: Iot4StageParams;
  rules: readonly IoTRule[];
  pipeline: ReturnType<typeof evaluateIoTPipeline>;
  cloudHistory: readonly CloudLogPoint[];
  presentationMode: boolean;
  onUpdate: (updater: (prev: Iot4StageParams) => Iot4StageParams) => void;
}

function Iot4StageView({
  params,
  rules,
  pipeline,
  cloudHistory,
  presentationMode,
  onUpdate,
}: Iot4StageViewProps) {
  const isOnline = params.networkOnline;
  const isClassroom = params.scenario === 'smart-classroom';

  return (
    <section
      data-lab-id="iot-physical-lab"
      data-preset-id="iot-4stage"
      aria-label="IoT 4단계 흐름 시뮬레이터"
      className="space-y-5"
    >
      <VirtualDesignNotice />

      {/* Scenario Switcher + Quick Network Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--p-line)] pb-4">
        <div
          role="group"
          aria-label="시나리오 선택"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={params.scenario === 'smart-farm'}
            onClick={() =>
              onUpdate((prev) => ({
                ...prev,
                scenario: 'smart-farm',
                soilMoisture: 32,
                temperature: 26,
                light: 520,
              }))
            }
            className={[
              'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
              params.scenario === 'smart-farm'
                ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
            ].join(' ')}
          >
            스마트 팜 온실
          </button>
          <button
            type="button"
            aria-pressed={params.scenario === 'smart-classroom'}
            onClick={() =>
              onUpdate((prev) => ({
                ...prev,
                scenario: 'smart-classroom',
                soilMoisture: 35,
                temperature: 29,
                light: 280,
              }))
            }
            className={[
              'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
              params.scenario === 'smart-classroom'
                ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
            ].join(' ')}
          >
            스마트 교실 환경
          </button>
        </div>

        <button
          type="button"
          aria-pressed={!isOnline}
          onClick={() =>
            onUpdate((prev) => ({ ...prev, networkOnline: !prev.networkOnline }))
          }
          className={[
            'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-4 text-[14px] font-medium transition-colors',
            isOnline
              ? 'border-[var(--p-accent)] bg-[var(--p-bg)] text-[var(--p-accent)] hover:bg-[var(--p-surface)]'
              : 'border-[var(--p-ink)] bg-[var(--p-ink)] text-[var(--p-bg)]',
          ].join(' ')}
        >
          {isOnline ? (
            <>
              <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>네트워크 연결됨 (클릭해 단절 실험)</span>
            </>
          ) : (
            <>
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>네트워크 단절됨 (클릭해 재연결)</span>
            </>
          )}
        </button>
      </div>

      {/* 4-Stage Interactive SVG Architecture Diagram */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[var(--p-ink)]'
                : 'text-[16px] font-medium text-[var(--p-ink)]'
            }
          >
            IoT 4단계 아키텍처 흐름도
          </h2>
          <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
            {isOnline
              ? `전송 성공 · ${pipeline.networkPacket.latencyMs}ms · ${pipeline.networkPacket.bytes}B`
              : '오프라인 단절 · 패킷 손실 (dropped)'}
          </span>
        </div>

        <svg
          viewBox="0 0 760 154"
          className="h-auto w-full"
          role="img"
          aria-label="감지, 네트워크 전송, 클라우드 저장·분석, 액추에이터 제어 4단계 IoT 흐름도"
        >
          {/* Stage 1: Sensing */}
          <rect
            x="8"
            y="18"
            width="160"
            height="118"
            rx="10"
            fill="#ffffff"
            stroke="#1a4be0"
            strokeWidth="1.5"
          />
          <text x="20" y="42" fontSize="13" fontWeight="600" fill="#1a4be0">
            1. 감지 (센서)
          </text>
          <text x="20" y="64" fontSize="12" fill="#111111">
            {isClassroom ? '화분 수분' : '토양 수분'}: {pipeline.sensing.soilMoisture}%
          </text>
          <text x="20" y="84" fontSize="12" fill="#111111">
            온도: {pipeline.sensing.temperature}°C
          </text>
          <text x="20" y="104" fontSize="12" fill="#111111">
            조도: {pipeline.sensing.light} lx
          </text>
          <text x="20" y="124" fontSize="11" fill="#595959">
            항상 보드에서 측정됨
          </text>

          {/* Arrow 1 -> 2 */}
          <line
            x1="168"
            y1="77"
            x2="198"
            y2="77"
            stroke="#1a4be0"
            strokeWidth="2"
          />
          <polygon points="198,72 206,77 198,82" fill="#1a4be0" />

          {/* Stage 2: Network */}
          <rect
            x="206"
            y="18"
            width="162"
            height="118"
            rx="10"
            fill="#ffffff"
            stroke={isOnline ? '#1a4be0' : '#111111'}
            strokeWidth="1.5"
            strokeDasharray={isOnline ? undefined : '5 4'}
          />
          <text
            x="218"
            y="42"
            fontSize="13"
            fontWeight="600"
            fill={isOnline ? '#1a4be0' : '#111111'}
          >
            2. 네트워크 전송
          </text>
          <text x="218" y="64" fontSize="12" fill="#111111">
            방식: {pipeline.networkPacket.protocol}
          </text>
          <text x="218" y="84" fontSize="12" fill="#111111">
            상태: {isOnline ? '전송 성공' : '패킷 손실'}
          </text>
          <text x="218" y="104" fontSize="12" fill="#595959">
            크기: {pipeline.networkPacket.bytes} Bytes
          </text>
          <text x="218" y="124" fontSize="11" fill="#595959">
            지연: {isOnline ? `${pipeline.networkPacket.latencyMs}ms` : '연결 끊김'}
          </text>

          {/* Arrow 2 -> 3 */}
          <line
            x1="368"
            y1="77"
            x2="398"
            y2="77"
            stroke={isOnline ? '#1a4be0' : '#595959'}
            strokeWidth="2"
            strokeDasharray={isOnline ? undefined : '4 4'}
          />
          {isOnline ? (
            <polygon points="398,72 406,77 398,82" fill="#1a4be0" />
          ) : (
            <text x="381" y="70" fontSize="15" fontWeight="700" fill="#111111">
              ×
            </text>
          )}

          {/* Stage 3: Cloud */}
          <rect
            x="406"
            y="18"
            width="162"
            height="118"
            rx="10"
            fill={isOnline ? '#ffffff' : '#f4f4f4'}
            stroke={isOnline ? '#1a4be0' : 'rgba(17,17,17,0.35)'}
            strokeWidth="1.5"
            strokeDasharray={isOnline ? undefined : '5 4'}
          />
          <text
            x="418"
            y="42"
            fontSize="13"
            fontWeight="600"
            fill={isOnline ? '#1a4be0' : '#595959'}
          >
            3. 클라우드 저장·분석
          </text>
          <text x="418" y="64" fontSize="12" fill={isOnline ? '#111111' : '#595959'}>
            로그: {pipeline.cloudAnalysis.logged ? '기록 중' : '중단 (미수신)'}
          </text>
          <text x="418" y="84" fontSize="12" fill={isOnline ? '#111111' : '#595959'}>
            충족 규칙: {pipeline.cloudAnalysis.triggeredRuleIds.length}건
          </text>
          <text x="418" y="104" fontSize="11" fill="#595959">
            {isOnline ? '원격 명령 전달 가능' : '클라우드 규칙 중단'}
          </text>

          {/* Arrow 3 -> 4 */}
          <line
            x1="568"
            y1="77"
            x2="598"
            y2="77"
            stroke={isOnline ? '#1a4be0' : '#595959'}
            strokeWidth="2"
            strokeDasharray={isOnline ? undefined : '4 4'}
          />
          {isOnline ? (
            <polygon points="598,72 606,77 598,82" fill="#1a4be0" />
          ) : (
            <text x="581" y="70" fontSize="15" fontWeight="700" fill="#111111">
              ×
            </text>
          )}

          {/* Stage 4: Actuator */}
          <rect
            x="606"
            y="18"
            width="146"
            height="118"
            rx="10"
            fill="#ffffff"
            stroke={
              isOnline || pipeline.actuatorOutput.localFallbackActive
                ? '#1a4be0'
                : 'rgba(17,17,17,0.35)'
            }
            strokeWidth="1.5"
          />
          <text x="618" y="42" fontSize="13" fontWeight="600" fill="#111111">
            4. 제어 (액추에이터)
          </text>
          <text x="618" y="64" fontSize="12" fill="#111111">
            밸브: {pipeline.actuatorOutput.servoAngleDeg}° · 팬{' '}
            {pipeline.actuatorOutput.coolingFanOn ? 'ON' : 'OFF'}
          </text>
          <text x="618" y="84" fontSize="12" fill="#111111">
            보조 LED: {pipeline.actuatorOutput.ledPwmPercent}%
          </text>
          <text
            x="618"
            y="104"
            fontSize="12"
            fontWeight="600"
            fill={pipeline.actuatorOutput.cloudAlertActive ? '#1a4be0' : '#595959'}
          >
            원격 알림: {pipeline.actuatorOutput.cloudAlertActive ? '발송' : '중단/대기'}
          </text>
          <text x="618" y="124" fontSize="11" fill="#595959">
            {pipeline.actuatorOutput.localFallbackActive
              ? '로컬 비상 폴백 중'
              : isOnline
                ? '클라우드 연동 제어'
                : '원격 제어 불가'}
          </text>
        </svg>
      </div>

      {/* Offline Misconception Banner (C4) */}
      {!isOnline && (
        <div
          role="status"
          className="rounded-[var(--r-md)] border border-[var(--p-ink)] bg-[var(--p-surface)] p-4"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-1 h-5 w-5 shrink-0 text-[var(--p-ink)]"
              aria-hidden="true"
            />
            <div className="space-y-1 text-base">
              <p className="m-0 font-medium text-[var(--p-ink)]">
                네트워크 단절 상태 — 단순 피지컬 컴퓨팅 vs IoT 차이 확인
              </p>
              <p className="m-0 text-[var(--p-muted)]">
                센서 감지는 보드에서 계속 작동하지만 네트워크 패킷이 손실되어{' '}
                <strong className="font-medium text-[var(--p-ink)]">
                  클라우드 기록·원격 알림은 동작하지 않습니다.
                </strong>{' '}
                {pipeline.actuatorOutput.localFallbackActive
                  ? '현재 급수 밸브 등 로컬 비상 제어 규칙만 보드 내부에서 폴백 실행 중입니다.'
                  : '현재 충족된 로컬 비상 제어 규칙이 없어 액추에이터가 대기 중입니다.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Detailed 2x2 Stage Panels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Stage 1 Controls */}
        <section
          aria-label="1단계 감지 센서 입력"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--p-line)] pb-2">
            <h3 className="flex items-center gap-1.5 text-[16px] font-medium text-[var(--p-ink)]">
              <Thermometer
                className="h-4 w-4 text-[var(--p-accent)]"
                aria-hidden="true"
              />
              <span>① 감지 (센서 입력 조절)</span>
            </h3>
            <span className="font-mono text-[13px] text-[var(--p-accent)]">
              LIVE
            </span>
          </div>

          <div className="space-y-3">
            <SensorSlider
              id="iot-soil-slider"
              label={isClassroom ? '화분 토양 수분' : '토양 수분'}
              value={params.soilMoisture}
              min={0}
              max={100}
              unit="%"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, soilMoisture: val }))
              }
            />
            <SensorSlider
              id="iot-temp-slider"
              label="온도"
              value={params.temperature}
              min={0}
              max={45}
              unit="°C"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, temperature: val }))
              }
            />
            <SensorSlider
              id="iot-light-slider"
              label="조도"
              value={params.light}
              min={0}
              max={1000}
              step={10}
              unit="lx"
              onChange={(val) => onUpdate((prev) => ({ ...prev, light: val }))}
            />
            <SensorSlider
              id="iot-dist-slider"
              label="초음파 거리"
              value={params.distanceCm}
              min={2}
              max={200}
              unit="cm"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, distanceCm: val }))
              }
            />
          </div>
        </section>

        {/* Stage 2 Network Controls */}
        <section
          aria-label="2단계 네트워크 전송 설정"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--p-line)] pb-2">
            <h3 className="flex items-center gap-1.5 text-[16px] font-medium text-[var(--p-ink)]">
              <Radio
                className="h-4 w-4 text-[var(--p-accent)]"
                aria-hidden="true"
              />
              <span>② 네트워크 전송</span>
            </h3>
            <span
              className={[
                'rounded px-2 py-0.5 font-mono text-[13px] font-medium',
                isOnline
                  ? 'bg-[var(--p-surface)] text-[var(--p-accent)]'
                  : 'bg-[var(--p-ink)] text-[var(--p-bg)]',
              ].join(' ')}
            >
              {isOnline ? '전송 성공' : '패킷 손실'}
            </span>
          </div>

          <div className="space-y-2">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              통신 프로토콜
            </span>
            <div role="group" aria-label="통신 프로토콜" className="flex gap-2">
              {PROTOCOLS.map((proto) => {
                const active = params.protocol === proto;
                return (
                  <button
                    key={proto}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdate((prev) => ({ ...prev, protocol: proto }))
                    }
                    className={[
                      'min-h-[44px] flex-1 rounded-[var(--r-btn)] border px-2 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)] hover:border-[rgba(17,17,17,0.3)]',
                    ].join(' ')}
                  >
                    {proto}
                  </button>
                );
              })}
            </div>
          </div>

          <SensorSlider
            id="iot-latency-slider"
            label="전송 지연 시간"
            value={params.latencyMs}
            min={20}
            max={800}
            step={10}
            unit="ms"
            onChange={(val) =>
              onUpdate((prev) => ({ ...prev, latencyMs: val }))
            }
          />

          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
            <div className="mb-1 flex items-center justify-between text-[13px] text-[var(--p-muted)]">
              <span>전송 패킷 페이로드</span>
              <span className="tabular-nums font-mono">
                {pipeline.networkPacket.bytes} Bytes
              </span>
            </div>
            <pre className="m-0 overflow-x-auto font-mono text-[13px] leading-snug text-[var(--p-ink)]">
              {pipeline.networkPacket.payloadJson}
            </pre>
          </div>
        </section>

        {/* Stage 3 Cloud Storage & Rules */}
        <section
          aria-label="3단계 클라우드 저장 및 규칙 편집"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--p-line)] pb-2">
            <h3 className="flex items-center gap-1.5 text-[16px] font-medium text-[var(--p-ink)]">
              {isOnline ? (
                <Cloud
                  className="h-4 w-4 text-[var(--p-accent)]"
                  aria-hidden="true"
                />
              ) : (
                <CloudOff
                  className="h-4 w-4 text-[var(--p-muted)]"
                  aria-hidden="true"
                />
              )}
              <span>③ 클라우드 저장·분석 & 규칙</span>
            </h3>
            <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
              기록 {cloudHistory.filter((pt) => pt.logged).length}/
              {cloudHistory.length}
            </span>
          </div>

          <p className="m-0 text-[14px] text-[var(--p-muted)]">
            {pipeline.cloudAnalysis.statusSummary}
          </p>

          {/* Time-series Cloud Log SVG */}
          <CloudTimeSeriesChart
            history={cloudHistory}
            threshold={params.threshold}
          />

          {/* Editable Rule Controls */}
          <div className="space-y-2.5 border-t border-[var(--p-line)] pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="iot-soil-op"
                className="text-[14px] font-medium text-[var(--p-ink)]"
              >
                토양 수분 조건 연산자
              </label>
              <select
                id="iot-soil-op"
                value={params.soilOp}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    soilOp: parseCompareOp(e.target.value, '<'),
                  }))
                }
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 font-mono text-[14px] text-[var(--p-ink)]"
              >
                {COMPARE_OPS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>

            <SensorSlider
              id="iot-threshold-slider"
              label="토양 수분 임계값"
              value={params.threshold}
              min={10}
              max={90}
              unit="%"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, threshold: val }))
              }
            />

            <SensorSlider
              id="iot-temp-threshold-slider"
              label="고온 환기 팬 기준"
              value={params.tempThreshold}
              min={15}
              max={40}
              unit="°C"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, tempThreshold: val }))
              }
            />

            <SensorSlider
              id="iot-light-threshold-slider"
              label="저조도 LED 점등 기준"
              value={params.lightThreshold}
              min={100}
              max={800}
              step={20}
              unit="lx"
              onChange={(val) =>
                onUpdate((prev) => ({ ...prev, lightThreshold: val }))
              }
            />
          </div>
        </section>

        {/* Stage 4 Actuators & Rule Results */}
        <section
          aria-label="4단계 액추에이터 제어 출력"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--p-line)] pb-2">
            <h3 className="flex items-center gap-1.5 text-[16px] font-medium text-[var(--p-ink)]">
              <Activity
                className="h-4 w-4 text-[var(--p-accent)]"
                aria-hidden="true"
              />
              <span>④ 제어 (액추에이터 동작)</span>
            </h3>
            <span className="font-mono text-[13px] text-[var(--p-muted)]">
              {pipeline.actuatorOutput.localFallbackActive
                ? '로컬 폴백 활성'
                : isOnline
                  ? '원격+로컬 연동'
                  : '원격 제어 중단'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <ActuatorCard
              title="급수 서보 밸브"
              value={`${pipeline.actuatorOutput.servoAngleDeg}°`}
              active={pipeline.actuatorOutput.servoAngleDeg > 0}
              detail={
                pipeline.actuatorOutput.servoAngleDeg > 0
                  ? '밸브 열림 (로컬 가능)'
                  : '밸브 닫힘'
              }
            />
            <ActuatorCard
              title="원격 클라우드 알림"
              value={
                pipeline.actuatorOutput.cloudAlertActive
                  ? '발송됨'
                  : isOnline
                    ? '대기 중'
                    : '차단됨'
              }
              active={pipeline.actuatorOutput.cloudAlertActive}
              detail={
                isOnline
                  ? '클라우드 규칙 충족 시 발송'
                  : '네트워크 단절로 발송 불가'
              }
            />
            <ActuatorCard
              title="환기 팬"
              value={pipeline.actuatorOutput.coolingFanOn ? 'ON' : 'OFF'}
              active={pipeline.actuatorOutput.coolingFanOn}
              detail={
                pipeline.actuatorOutput.coolingFanOn
                  ? '고온 감지 가동 중'
                  : '정지 상태'
              }
            />
            <ActuatorCard
              title="보조 LED (PWM)"
              value={`${pipeline.actuatorOutput.ledPwmPercent}%`}
              active={pipeline.actuatorOutput.ledPwmPercent > 0}
              detail={
                pipeline.actuatorOutput.ledPwmPercent > 0
                  ? '저조도 보정 점등'
                  : '소등 상태'
              }
            />
          </div>

          <div className="space-y-1.5 border-t border-[var(--p-line)] pt-2.5">
            <p className="m-0 text-[14px] font-medium text-[var(--p-ink)]">
              등록된 제어 규칙 판정
            </p>
            <ul className="m-0 list-none space-y-1.5 p-0 text-[13px]">
              {rules.map((rule) => {
                const conditionMet = evaluateRuleCondition(
                  rule,
                  pipeline.sensing,
                );
                let badgeText: string;
                if (isOnline) {
                  badgeText = conditionMet ? '클라우드 실행' : '미충족';
                } else if (rule.cloudDependent) {
                  badgeText = '단절(불가)';
                } else {
                  badgeText = conditionMet ? '로컬 폴백 실행' : '미충족 (대기)';
                }
                return (
                  <li
                    key={rule.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-1.5"
                  >
                    <span className="text-[var(--p-ink)]">{rule.label}</span>
                    <span className="shrink-0 font-mono text-[13px] text-[var(--p-muted)]">
                      {badgeText}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </section>
  );
}

interface CloudTimeSeriesChartProps {
  history: readonly CloudLogPoint[];
  threshold: number;
}

function CloudTimeSeriesChart({
  history,
  threshold,
}: CloudTimeSeriesChartProps) {
  const width = 320;
  const height = 104;
  const padL = 28;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (idx: number, total: number) =>
    total <= 1 ? padL + plotW / 2 : padL + (idx / (total - 1)) * plotW;
  const toY = (val: number) => padT + (1 - clamp(val, 0, 100) / 100) * plotH;

  const threshY = toY(threshold);

  // Build connected segments only between consecutive logged points
  const segments: string[] = [];
  let currentPath = '';
  history.forEach((pt, idx) => {
    if (!pt.logged) {
      if (currentPath) {
        segments.push(currentPath);
        currentPath = '';
      }
      return;
    }
    const x = toX(idx, history.length).toFixed(1);
    const y = toY(pt.soilMoisture).toFixed(1);
    currentPath = currentPath ? `${currentPath} L ${x} ${y}` : `M ${x} ${y}`;
  });
  if (currentPath) {
    segments.push(currentPath);
  }

  return (
    <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2">
      <div className="mb-1 flex items-center justify-between text-[13px] text-[var(--p-muted)]">
        <span>클라우드 시계열 로그 (토양 수분 %)</span>
        <span className="tabular-nums font-mono">임계선 {threshold}%</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="클라우드 토양 수분 시계열 로그 차트"
      >
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={padT + plotH}
          stroke="rgba(17,17,17,0.22)"
          strokeWidth="1"
        />
        <line
          x1={padL}
          y1={padT + plotH}
          x2={padL + plotW}
          y2={padT + plotH}
          stroke="rgba(17,17,17,0.22)"
          strokeWidth="1"
        />
        <line
          x1={padL}
          y1={threshY}
          x2={padL + plotW}
          y2={threshY}
          stroke="#595959"
          strokeWidth="1"
          strokeDasharray="4 3"
        />
        <text x="4" y={padT + 8} fontSize="10" fill="#595959">
          100
        </text>
        <text x="10" y={padT + plotH} fontSize="10" fill="#595959">
          0
        </text>

        {segments.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="#1a4be0"
            strokeWidth="2"
          />
        ))}

        {history.map((pt, idx) => {
          const cx = toX(idx, history.length);
          const cy = pt.logged ? toY(pt.soilMoisture) : padT + plotH - 4;
          return pt.logged ? (
            <circle
              key={pt.step}
              cx={cx}
              cy={cy}
              r="3.5"
              fill="#1a4be0"
              stroke="#ffffff"
              strokeWidth="1"
            />
          ) : (
            <circle
              key={pt.step}
              cx={cx}
              cy={cy}
              r="3.5"
              fill="#ffffff"
              stroke="#111111"
              strokeWidth="1.5"
              strokeDasharray="2 1"
            />
          );
        })}
      </svg>
    </div>
  );
}

interface PhysicalPwmStageProps {
  params: PhysicalPwmParams;
  presentationMode: boolean;
  onUpdate: (updater: (prev: PhysicalPwmParams) => PhysicalPwmParams) => void;
}

function PhysicalPwmStage({
  params,
  presentationMode,
  onUpdate,
}: PhysicalPwmStageProps) {
  const effectivePercent =
    params.inputMode === 'digital'
      ? params.digitalHigh
        ? 100
        : 0
      : params.sensorPercent;
  const mapped = mapAnalogToPwm(effectivePercent, 100);
  const voltage = ((mapped.adc10Bit / 1023) * 5).toFixed(2);
  const cycles = params.pwmFrequencyHz === 980 ? 6 : 4;

  // Build SVG PWM square wave path for `cycles` periods
  const waveW = 540;
  const waveH = 110;
  const startX = 40;
  const highY = 24;
  const lowY = 104;
  const periodW = waveW / cycles;
  const dutyRatio = mapped.pwmPercent / 100;

  let wavePath = '';
  for (let i = 0; i < cycles; i += 1) {
    const x0 = startX + i * periodW;
    const xEnd = x0 + periodW;
    if (mapped.pwmPercent <= 0) {
      wavePath += i === 0 ? `M ${x0} ${lowY} L ${xEnd} ${lowY}` : ` L ${xEnd} ${lowY}`;
    } else if (mapped.pwmPercent >= 100) {
      wavePath += i === 0 ? `M ${x0} ${highY} L ${xEnd} ${highY}` : ` L ${xEnd} ${highY}`;
    } else {
      const xFall = x0 + periodW * dutyRatio;
      wavePath +=
        i === 0
          ? `M ${x0} ${lowY} L ${x0} ${highY} L ${xFall.toFixed(1)} ${highY} L ${xFall.toFixed(1)} ${lowY} L ${xEnd.toFixed(1)} ${lowY}`
          : ` L ${x0} ${highY} L ${xFall.toFixed(1)} ${highY} L ${xFall.toFixed(1)} ${lowY} L ${xEnd.toFixed(1)} ${lowY}`;
    }
  }

  return (
    <section
      data-lab-id="iot-physical-lab"
      data-preset-id="physical-pwm"
      aria-label="가상 피지컬 PWM 입출력 제어 실험"
      className="space-y-5"
    >
      <VirtualDesignNotice />

      {/* Input Mode + PWM Frequency Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--p-line)] pb-4">
        <div
          role="group"
          aria-label="입력 신호 방식 선택"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={params.inputMode === 'analog'}
            onClick={() =>
              onUpdate((prev) => ({ ...prev, inputMode: 'analog' }))
            }
            className={[
              'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
              params.inputMode === 'analog'
                ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
            ].join(' ')}
          >
            아날로그 입력 (A0 · 연속값)
          </button>
          <button
            type="button"
            aria-pressed={params.inputMode === 'digital'}
            onClick={() =>
              onUpdate((prev) => ({ ...prev, inputMode: 'digital' }))
            }
            className={[
              'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
              params.inputMode === 'digital'
                ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
            ].join(' ')}
          >
            디지털 입력 (D2 · 0/1 스위치)
          </button>
        </div>

        <div
          role="group"
          aria-label="PWM 주파수 선택"
          className="flex items-center gap-2"
        >
          <span className="text-[13px] text-[var(--p-muted)]">PWM 주파수</span>
          {([490, 980] as const).map((freq) => {
            const active = params.pwmFrequencyHz === freq;
            return (
              <button
                key={freq}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdate((prev) => ({ ...prev, pwmFrequencyHz: freq }))
                }
                className={[
                  'min-h-[44px] rounded-[var(--r-btn)] border px-3 font-mono text-[13px] font-medium transition-colors',
                  active
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                {freq}Hz
              </button>
            );
          })}
        </div>
      </div>

      {/* Input Controls + 10-bit ADC Readout */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <h2 className="text-[16px] font-medium text-[var(--p-ink)]">
            {params.inputMode === 'analog'
              ? '아날로그 센서 입력 (0~100%)'
              : '디지털 스위치 입력 (LOW 0 / HIGH 1)'}
          </h2>

          {params.inputMode === 'analog' ? (
            <div className="space-y-3">
              <SensorSlider
                id="pwm-analog-slider"
                label="센서 입력 비율"
                value={params.sensorPercent}
                min={0}
                max={100}
                unit="%"
                onChange={(val) =>
                  onUpdate((prev) => ({ ...prev, sensorPercent: val }))
                }
              />
              <div className="flex flex-wrap gap-2">
                {[0, 25, 50, 75, 100].map((presetVal) => {
                  const isActive = params.sensorPercent === presetVal;
                  return (
                    <button
                      key={presetVal}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          sensorPercent: presetVal,
                        }))
                      }
                      className={[
                        'min-h-[44px] min-w-[48px] flex-1 rounded-[var(--r-btn)] border px-2 font-mono text-[13px] font-medium',
                        isActive
                          ? 'border-[var(--p-accent)] bg-[var(--p-surface)] text-[var(--p-accent)] underline underline-offset-4'
                          : 'border-[#737373] bg-[var(--p-bg)] text-[var(--p-ink)]',
                      ].join(' ')}
                    >
                      {presetVal}%
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="m-0 text-base text-[var(--p-muted)]">
                디지털 핀은 중간값 없이 0(LOW, 0V)과 1(HIGH, 5V) 두 상태만 표현합니다.
              </p>
              <button
                type="button"
                aria-pressed={params.digitalHigh}
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    digitalHigh: !prev.digitalHigh,
                  }))
                }
                className={[
                  'inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--r-btn)] border px-4 font-mono text-[15px] font-medium transition-colors',
                  params.digitalHigh
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                {params.digitalHigh ? 'HIGH (1 · 5.00V)' : 'LOW (0 · 0.00V)'}
              </button>
            </div>
          )}
        </div>

        {/* 10-bit ADC & PWM Metrics */}
        <div className="grid grid-cols-2 gap-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <MetricBox
            label="입력 전압"
            value={`${voltage} V`}
            sub="0.00V ~ 5.00V"
          />
          <MetricBox
            label="10비트 ADC 값"
            value={`${mapped.adc10Bit}`}
            sub="0 ~ 1023 단계"
          />
          <MetricBox
            label="PWM 듀티 사이클"
            value={`${mapped.pwmPercent}%`}
            sub={`${params.pwmFrequencyHz} Hz 사각파`}
          />
          <MetricBox
            label="서보 모터 각도"
            value={`${mapped.servoAngleDeg}°`}
            sub="0° ~ 180° 비례 변환"
          />
        </div>
      </div>

      {/* Real-time PWM Square Wave SVG Visualizer */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[var(--p-ink)]'
                : 'text-[16px] font-medium text-[var(--p-ink)]'
            }
          >
            실시간 PWM 사각파 파형 (Duty Cycle {mapped.pwmPercent}%)
          </h2>
          <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
            주기 {(1000 / params.pwmFrequencyHz).toFixed(2)}ms · HIGH 비율{' '}
            {mapped.pwmPercent}%
          </span>
        </div>

        <svg
          viewBox={`0 0 600 ${waveH + 26}`}
          className="h-auto w-full"
          role="img"
          aria-label={`듀티 사이클 ${mapped.pwmPercent}% PWM 사각파 그래프`}
        >
          {/* Reference voltage lines */}
          <line
            x1="40"
            y1={highY}
            x2="580"
            y2={highY}
            stroke="rgba(17,17,17,0.14)"
            strokeDasharray="4 4"
          />
          <line
            x1="40"
            y1={lowY}
            x2="580"
            y2={lowY}
            stroke="rgba(17,17,17,0.22)"
          />
          <text x="6" y={highY + 4} fontSize="11" fill="#595959">
            5V
          </text>
          <text x="6" y={lowY + 4} fontSize="11" fill="#595959">
            0V
          </text>

          {/* Highlight HIGH intervals */}
          {Array.from({ length: cycles }, (_, i) => {
            const x0 = startX + i * periodW;
            const highW = periodW * dutyRatio;
            if (highW <= 0) {
              return null;
            }
            return (
              <rect
                key={i}
                x={x0}
                y={highY}
                width={highW}
                height={lowY - highY}
                fill="#1a4be0"
                fillOpacity="0.1"
              />
            );
          })}

          {/* Square wave path */}
          <path
            d={wavePath}
            fill="none"
            stroke="#1a4be0"
            strokeWidth="2.5"
            strokeLinejoin="miter"
          />
          <text x="40" y={lowY + 20} fontSize="11" fill="#595959">
            시간 축 ({cycles}주기 · {params.pwmFrequencyHz}Hz)
          </text>
        </svg>
      </div>

      {/* LED Brightness & Servo Horn Output Visualizers */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-center justify-between gap-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <div className="space-y-1">
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              LED 밝기 미리보기 (핀 D9)
            </h3>
            <p className="m-0 text-[14px] text-[var(--p-muted)]">
              평균 전압 {((mapped.pwmPercent / 100) * 5).toFixed(2)}V 효과
            </p>
            <p className="tabular-nums m-0 font-mono text-[20px] font-medium text-[var(--p-ink)]">
              {mapped.pwmPercent}%
            </p>
          </div>
          <svg
            viewBox="0 0 100 100"
            className="h-24 w-24 shrink-0"
            role="img"
            aria-label={`LED 밝기 ${mapped.pwmPercent}%`}
          >
            <circle
              cx="50"
              cy="46"
              r="36"
              fill="#1a4be0"
              fillOpacity={0.04 + (mapped.pwmPercent / 100) * 0.42}
            />
            <circle
              cx="50"
              cy="46"
              r="20"
              fill="#1a4be0"
              fillOpacity={0.08 + (mapped.pwmPercent / 100) * 0.88}
              stroke="#111111"
              strokeWidth="1.5"
            />
            <rect
              x="40"
              y="66"
              width="20"
              height="12"
              rx="2"
              fill="#ffffff"
              stroke="#111111"
              strokeWidth="1.5"
            />
            <line
              x1="45"
              y1="78"
              x2="45"
              y2="92"
              stroke="#111111"
              strokeWidth="2"
            />
            <line
              x1="55"
              y1="78"
              x2="55"
              y2="90"
              stroke="#595959"
              strokeWidth="2"
            />
          </svg>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <div className="space-y-1">
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              서보 모터 혼 각도 (핀 D10)
            </h3>
            <p className="m-0 text-[14px] text-[var(--p-muted)]">
              0°(왼쪽) ~ 180°(오른쪽) 회전
            </p>
            <p className="tabular-nums m-0 font-mono text-[20px] font-medium text-[var(--p-ink)]">
              {mapped.servoAngleDeg}°
            </p>
          </div>
          <svg
            viewBox="0 0 140 96"
            className="h-24 w-36 shrink-0"
            role="img"
            aria-label={`서보 모터 각도 ${mapped.servoAngleDeg}도`}
          >
            <path
              d="M 20 76 A 50 50 0 0 1 120 76"
              fill="none"
              stroke="rgba(17,17,17,0.22)"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
            <text x="8" y="88" fontSize="10" fill="#595959">
              0°
            </text>
            <text x="64" y="18" fontSize="10" fill="#595959">
              90°
            </text>
            <text x="116" y="88" fontSize="10" fill="#595959">
              180°
            </text>
            <g transform={`translate(70, 76) rotate(${mapped.servoAngleDeg - 180})`}>
              <rect
                x="0"
                y="-5"
                width="44"
                height="10"
                rx="5"
                fill="#1a4be0"
              />
              <circle cx="0" cy="0" r="8" fill="#111111" />
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}

interface SensorSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
}

function SensorSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: SensorSliderProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[14px]">
        <label htmlFor={id} className="font-medium text-[var(--p-ink)]">
          {label}
        </label>
        <span className="tabular-nums font-mono font-medium text-[var(--p-ink)]">
          {value} {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
      />
    </div>
  );
}

interface ActuatorCardProps {
  title: string;
  value: string;
  active: boolean;
  detail: string;
}

function ActuatorCard({ title, value, active, detail }: ActuatorCardProps) {
  return (
    <div
      className={[
        'rounded-[var(--r-sm)] border p-3',
        active
          ? 'border-[var(--p-accent)] bg-[var(--p-surface)]'
          : 'border-[var(--p-line)] bg-[var(--p-bg)]',
      ].join(' ')}
    >
      <p className="m-0 text-[13px] text-[var(--p-muted)]">{title}</p>
      <p
        className={[
          'tabular-nums mt-1 font-mono text-[18px] font-medium',
          active ? 'text-[var(--p-accent)]' : 'text-[var(--p-ink)]',
        ].join(' ')}
      >
        {value}
      </p>
      <p className="m-0 mt-0.5 text-[13px] text-[var(--p-muted)]">{detail}</p>
    </div>
  );
}

interface MetricBoxProps {
  label: string;
  value: string;
  sub: string;
}

function MetricBox({ label, value, sub }: MetricBoxProps) {
  return (
    <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3">
      <p className="m-0 text-[13px] text-[var(--p-muted)]">{label}</p>
      <p className="tabular-nums m-0 mt-1 font-mono text-[18px] font-medium text-[var(--p-ink)]">
        {value}
      </p>
      <p className="m-0 mt-0.5 text-[13px] text-[var(--p-muted)]">{sub}</p>
    </div>
  );
}
