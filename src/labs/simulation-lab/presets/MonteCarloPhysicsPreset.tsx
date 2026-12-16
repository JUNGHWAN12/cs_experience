import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  GRAVITY_PRESETS,
  LAB_ID,
  LAB_TITLE,
  MAX_ANGLE_DEG,
  MAX_ARRIVAL_RATE,
  MAX_DRAG,
  MAX_MC_SAMPLES,
  MAX_PHYSICS_STEPS,
  MAX_SERVICE_RATE,
  MAX_V0,
  MC_SAMPLES_STEP,
  MIN_ANGLE_DEG,
  MIN_ARRIVAL_RATE,
  MIN_DRAG,
  MIN_MC_SAMPLES,
  MIN_SERVICE_RATE,
  MIN_V0,
  PRESET_LABELS,
  QUEUE_HORIZON_MIN,
  SIMULATION_CONCEPT_ROWS,
  SIM_PALETTE,
  computeNextSeed,
  drawMonteCarloCanvas,
  getGravityLabel,
  getSafeContext2D,
  getSafeDpr,
  parseMonteCarloPhysicsParams,
  simulateMonteCarlo,
  simulateProjectile,
  simulateQueue,
  toMonteCarloPhysicsRecord,
  type MonteCarloCheckpoint,
  type MonteCarloPhysicsParams,
  type MonteCarloSubMode,
  type ProjectileResult,
  type QueueSimulationResult,
  type SimulationPresetId,
} from '../engine';

interface ScopedMcPhysicsState {
  scopeKey: string;
  propSeed: number;
  effectiveSeed: number;
  params: MonteCarloPhysicsParams;
}

interface MonteCarloPhysicsPresetProps extends LabRuntimeProps {
  presetId: SimulationPresetId;
}

const SUB_MODE_OPTIONS: readonly {
  id: MonteCarloSubMode;
  label: string;
  badge: string;
}[] = [
  { id: 'montecarlo', label: '몬테카를로 π 추정', badge: '확률적' },
  { id: 'physics', label: '물리 포물선', badge: '결정적' },
  { id: 'queue', label: '대기 행렬 (M/M/c)', badge: '확률적' },
];

const SERVER_OPTIONS = [1, 2, 3] as const;
const DEFAULT_CANVAS_SIZE = 340;

function createInitialState(
  scopeKey: string,
  seed: number,
  rawInitial: unknown,
): ScopedMcPhysicsState {
  return {
    scopeKey,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseMonteCarloPhysicsParams(rawInitial),
  };
}

function buildSummary(
  params: MonteCarloPhysicsParams,
  effectiveSeed: number,
  activeCheckpoint: MonteCarloCheckpoint,
  totalCheckpoints: number,
  projectile: ProjectileResult,
  queueResult: QueueSimulationResult,
): LabExperimentSummary {
  if (params.subMode === 'montecarlo') {
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['monte-carlo-physics'],
      seed: effectiveSeed,
      params: [
        { label: '실험 모델', value: '몬테카를로 π 추정 (확률적 모델)' },
        { label: '목표 표본 수', value: `${params.samples.toLocaleString()}개` },
        { label: '난수 시드', value: `#${effectiveSeed}` },
      ],
      metrics: [
        {
          label: '누적 표본 진행',
          value: `${activeCheckpoint.count.toLocaleString()} / ${params.samples.toLocaleString()} (${activeCheckpoint.percent}%)`,
        },
        {
          label: '사분원 내부 점',
          value: `${activeCheckpoint.insideCount.toLocaleString()}개`,
        },
        {
          label: '추정 원주율 (π̂)',
          value: activeCheckpoint.piEstimate.toFixed(5),
        },
        {
          label: '절대 오차 (|π̂ − π|)',
          value: activeCheckpoint.absError.toFixed(5),
        },
        {
          label: '재생 단계',
          value: `${activeCheckpoint.stepIndex + 1} / ${totalCheckpoints}`,
        },
      ],
      observationNote: `시드 #${effectiveSeed}에서 표본 ${activeCheckpoint.count.toLocaleString()}개 중 ${activeCheckpoint.insideCount.toLocaleString()}개가 사분원 내부에 놓여 π̂ = ${activeCheckpoint.piEstimate.toFixed(5)}(오차 ${activeCheckpoint.absError.toFixed(5)})로 수렴하고 있습니다.`,
      reproduceUrl: '',
    };
  }

  if (params.subMode === 'physics') {
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['monte-carlo-physics'],
      seed: effectiveSeed,
      params: [
        { label: '실험 모델', value: '물리 포물선 운동 (결정적 모델)' },
        { label: '초기 속력 (v₀)', value: `${params.v0} m/s` },
        { label: '발사 각도 (θ)', value: `${params.angleDeg}°` },
        { label: '중력 가속도 (g)', value: getGravityLabel(params.gravity) },
        { label: '공기 저항 계수 (k)', value: `${params.drag.toFixed(3)} s⁻¹` },
      ],
      metrics: [
        {
          label: '수평 사거리 (저항 적용)',
          value: `${projectile.simRange.toFixed(2)} m`,
        },
        {
          label: '무저항 이론 사거리',
          value: `${projectile.analyticRange.toFixed(2)} m`,
        },
        {
          label: '최고 높이 (시뮬레이션 / 이론)',
          value: `${projectile.simMaxHeight.toFixed(2)} m / ${projectile.analyticMaxHeight.toFixed(2)} m`,
        },
        {
          label: '비행 시간 (시뮬레이션 / 이론)',
          value: `${projectile.simFlightTime.toFixed(2)} s / ${projectile.analyticFlightTime.toFixed(2)} s`,
        },
        {
          label: '수치 적분 단계',
          value: `${projectile.stepCount}단계 (Δt=${projectile.dt.toFixed(3)}s)`,
        },
      ],
      observationNote: `v₀=${params.v0} m/s, θ=${params.angleDeg}°, ${getGravityLabel(params.gravity)}, 공기 저항 k=${params.drag.toFixed(3)} 조건에서 수평 사거리는 ${projectile.simRange.toFixed(2)} m(무저항 이론 대비 ${projectile.rangeRetentionPct.toFixed(1)}%)입니다.`,
      reproduceUrl: '',
    };
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['monte-carlo-physics'],
    seed: effectiveSeed,
    params: [
      { label: '실험 모델', value: '대기 행렬 M/M/c (확률적 사건 모델)' },
      { label: '도착률 (λ)', value: `${params.arrivalRate.toFixed(2)} 명/분` },
      { label: '처리율 (μ)', value: `${params.serviceRate.toFixed(2)} 명/분` },
      { label: '창구 수 (c)', value: `${params.servers}개` },
      { label: '시뮬레이션 기간', value: `${QUEUE_HORIZON_MIN}분` },
    ],
    metrics: [
      {
        label: '교통 밀도 (ρ)',
        value: `${queueResult.trafficIntensity.toFixed(2)} (${queueResult.isSaturated ? '포화 경고' : '안정 구간'})`,
      },
      {
        label: '평균 대기 시간',
        value: `${queueResult.avgWaitMin.toFixed(2)}분`,
      },
      {
        label: '최대 대기열 길이',
        value: `${queueResult.maxQueueLength}명`,
      },
      {
        label: '처리 완료 / 총 도착',
        value: `${queueResult.servedCount} / ${queueResult.totalArrivals}명`,
      },
      {
        label: '창구 평균 가동률',
        value: `${queueResult.utilizationPct.toFixed(1)}%`,
      },
    ],
    observationNote: `λ=${params.arrivalRate.toFixed(2)}, μ=${params.serviceRate.toFixed(2)}, 창구 ${params.servers}개에서 교통 밀도 ρ=${queueResult.trafficIntensity.toFixed(2)}(${queueResult.isSaturated ? '포화' : '안정'})이며 120분간 평균 대기 ${queueResult.avgWaitMin.toFixed(2)}분, 최대 대기열 ${queueResult.maxQueueLength}명이 관찰되었습니다.`,
    reproduceUrl: '',
  };
}

function MonteCarloConvergenceChart({
  checkpoints,
  activeIndex,
  totalSamples,
}: {
  checkpoints: readonly MonteCarloCheckpoint[];
  activeIndex: number;
  totalSamples: number;
}) {
  const width = 560;
  const height = 240;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { yMin, yMax, ticks, activePoints, previewPoints, activeCoord } =
    useMemo(() => {
      let lo = 2.6;
      let hi = 3.7;
      for (const cp of checkpoints) {
        if (cp.piEstimate < lo) lo = cp.piEstimate - 0.1;
        if (cp.piEstimate > hi) hi = cp.piEstimate + 0.1;
      }
      lo = Math.max(0, Math.floor(lo * 5) / 5);
      hi = Math.min(4.2, Math.ceil(hi * 5) / 5);
      const span = Math.max(0.4, hi - lo);
      const toX = (count: number) =>
        padLeft + (count / Math.max(1, totalSamples)) * plotW;
      const toY = (val: number) => padTop + ((hi - val) / span) * plotH;

      const allCoords: string[] = [];
      const shownCoords: string[] = [];
      for (let i = 0; i < checkpoints.length; i += 1) {
        const cp = checkpoints[i];
        const coord = `${toX(cp.count).toFixed(1)},${toY(cp.piEstimate).toFixed(1)}`;
        allCoords.push(coord);
        if (i <= activeIndex) {
          shownCoords.push(coord);
        }
      }

      const cur = checkpoints[Math.min(activeIndex, checkpoints.length - 1)];
      const yTicks = [hi, Math.PI, lo];
      return {
        yMin: lo,
        yMax: hi,
        ticks: yTicks,
        activePoints: shownCoords.join(' '),
        previewPoints: allCoords.join(' '),
        activeCoord: cur
          ? { x: toX(cur.count), y: toY(cur.piEstimate), cp: cur }
          : null,
      };
    }, [checkpoints, activeIndex, totalSamples, plotH, plotW]);

  const toY = (val: number) =>
    padTop + ((yMax - val) / Math.max(0.4, yMax - yMin)) * plotH;
  const piY = toY(Math.PI);

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
          표본 수(n) 증가에 따른 π̂ 수렴 곡선
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 bg-[#1a4be0]"
            />
            추정값 π̂(n)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#595959]"
            />
            이론값 π ≈ 3.14159
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`표본 ${activeCoord?.cp.count ?? 0}개까지 원주율 추정값 ${activeCoord?.cp.piEstimate.toFixed(4) ?? ''}의 수렴 곡선`}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full select-none"
      >
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={plotH}
          fill={SIM_PALETTE.bg}
          stroke={SIM_PALETTE.line}
          strokeWidth={1}
        />

        {ticks.map((tick, idx) => {
          const y = toY(tick);
          const isPi = idx === 1;
          return (
            <g key={`${idx}-${tick.toFixed(3)}`}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={isPi ? SIM_PALETTE.muted : SIM_PALETTE.line}
                strokeDasharray={isPi ? '6 4' : undefined}
                strokeWidth={isPi ? 1.5 : 1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={isPi ? SIM_PALETTE.ink : SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {isPi ? 'π' : tick.toFixed(2)}
              </text>
            </g>
          );
        })}

        <text
          x={padLeft + plotW - 4}
          y={Math.max(padTop + 14, piY - 6)}
          textAnchor="end"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          π = 3.14159
        </text>

        {checkpoints.length > 1 && (
          <polyline
            fill="none"
            stroke={SIM_PALETTE.tintMid}
            strokeWidth={1.6}
            strokeLinejoin="round"
            points={previewPoints}
          />
        )}

        {activeIndex >= 1 && (
          <polyline
            fill="none"
            stroke={SIM_PALETTE.accent}
            strokeWidth={2.5}
            strokeLinejoin="round"
            points={activePoints}
          />
        )}

        {activeCoord && (
          <g>
            <line
              x1={activeCoord.x}
              y1={padTop}
              x2={activeCoord.x}
              y2={padTop + plotH}
              stroke={SIM_PALETTE.line}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={5}
              fill={SIM_PALETTE.accent}
              stroke={SIM_PALETTE.bg}
              strokeWidth={1.8}
            />
          </g>
        )}

        <text
          x={padLeft}
          y={height - 10}
          textAnchor="start"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          n = 0
        </text>
        <text
          x={padLeft + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fill={SIM_PALETTE.muted}
          fontSize={13}
        >
          표본 수 (n)
        </text>
        <text
          x={padLeft + plotW}
          y={height - 10}
          textAnchor="end"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          {totalSamples.toLocaleString()}
        </text>
      </svg>
    </div>
  );
}

function ProjectileTrajectoryChart({
  projectile,
}: {
  projectile: ProjectileResult;
}) {
  const width = 640;
  const height = 280;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxX = Math.max(10, projectile.analyticRange * 1.08);
  const maxY = Math.max(5, projectile.analyticMaxHeight * 1.18);

  const toX = (x: number) => padLeft + (x / maxX) * plotW;
  const toY = (y: number) => padTop + ((maxY - y) / maxY) * plotH;

  const analyticStr = projectile.analyticPoints
    .map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
    .join(' ');
  const simStr = projectile.simPoints
    .map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
    .join(' ');

  const yTicks = [maxY, maxY / 2, 0];
  const xTicks = [0, maxX / 2, maxX];
  const landSimX = toX(projectile.simRange);
  const landTheoryX = toX(projectile.analyticRange);
  const groundY = toY(0);

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
          포물선 궤적 비교 (수치 시뮬레이션 대 무저항 이론 검증)
        </h3>
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 bg-[#1a4be0]"
            />
            공기 저항 적용 (RK4)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#595959]"
            />
            무저항 이론 곡선
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`초기 속력 ${projectile.v0}m/s, 각도 ${projectile.angleDeg}도 포물선 궤적. 시뮬레이션 사거리 ${projectile.simRange.toFixed(1)}m, 무저항 이론 사거리 ${projectile.analyticRange.toFixed(1)}m`}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full select-none"
      >
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={plotH}
          fill={SIM_PALETTE.bg}
          stroke={SIM_PALETTE.line}
          strokeWidth={1}
        />

        {yTicks.map((val, idx) => {
          const y = toY(val);
          return (
            <g key={`y-${idx}`}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={idx === 2 ? SIM_PALETTE.ink : SIM_PALETTE.line}
                strokeWidth={idx === 2 ? 1.5 : 1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {val.toFixed(0)}m
              </text>
            </g>
          );
        })}

        {xTicks.map((val, idx) => {
          const x = toX(val);
          return (
            <g key={`x-${idx}`}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={padTop + plotH}
                stroke={SIM_PALETTE.line}
                strokeWidth={1}
              />
              <text
                x={x}
                y={groundY + 18}
                textAnchor={idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle'}
                fill={SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {val.toFixed(0)}m
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke={SIM_PALETTE.muted}
          strokeWidth={2}
          strokeDasharray="7 5"
          strokeLinejoin="round"
          points={analyticStr}
        />

        <polyline
          fill="none"
          stroke={SIM_PALETTE.accent}
          strokeWidth={2.8}
          strokeLinejoin="round"
          points={simStr}
        />

        <circle
          cx={landTheoryX}
          cy={groundY}
          r={4}
          fill={SIM_PALETTE.bg}
          stroke={SIM_PALETTE.muted}
          strokeWidth={2}
        />
        <circle
          cx={landSimX}
          cy={groundY}
          r={5}
          fill={SIM_PALETTE.accent}
          stroke={SIM_PALETTE.bg}
          strokeWidth={1.5}
        />

        <text
          x={padLeft + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          fill={SIM_PALETTE.muted}
          fontSize={13}
        >
          수평 거리 x (m)
        </text>
      </svg>
    </div>
  );
}

function QueueTimelineChart({ result }: { result: QueueSimulationResult }) {
  const width = 640;
  const height = 240;
  const padLeft = 52;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMax = Math.max(4, Math.ceil(result.maxQueueLength * 1.15));
  const toX = (minute: number) =>
    padLeft + (minute / Math.max(1, result.horizonMin)) * plotW;
  const toY = (q: number) => padTop + ((yMax - q) / yMax) * plotH;

  const linePoints = result.timeline
    .map((pt) => `${toX(pt.minute).toFixed(1)},${toY(pt.queueLength).toFixed(1)}`)
    .join(' ');
  const areaPoints = `${toX(0).toFixed(1)},${toY(0).toFixed(1)} ${linePoints} ${toX(result.horizonMin).toFixed(1)},${toY(0).toFixed(1)}`;
  const avgY = toY(result.avgQueueLength);
  const yTicks = [yMax, Math.round(yMax / 2), 0];

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
          시간(0~120분)에 따른 대기열 길이 변화
        </h3>
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 bg-[#1a4be0]"
            />
            대기 인원 Lq(t)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#595959]"
            />
            평균 대기열 ({result.avgQueueLength.toFixed(1)}명)
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`120분 동안의 대기열 길이 그래프. 최대 대기열 ${result.maxQueueLength}명, 평균 대기열 ${result.avgQueueLength.toFixed(1)}명`}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full select-none"
      >
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={plotH}
          fill={SIM_PALETTE.bg}
          stroke={SIM_PALETTE.line}
          strokeWidth={1}
        />

        {yTicks.map((tick, idx) => {
          const y = toY(tick);
          return (
            <g key={`qy-${idx}`}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={idx === 2 ? SIM_PALETTE.ink : SIM_PALETTE.line}
                strokeWidth={idx === 2 ? 1.4 : 1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {tick}명
              </text>
            </g>
          );
        })}

        <polygon points={areaPoints} fill={SIM_PALETTE.tintSoft} />

        <line
          x1={padLeft}
          y1={avgY}
          x2={padLeft + plotW}
          y2={avgY}
          stroke={SIM_PALETTE.muted}
          strokeDasharray="6 4"
          strokeWidth={1.5}
        />

        <polyline
          fill="none"
          stroke={SIM_PALETTE.accent}
          strokeWidth={2.2}
          strokeLinejoin="round"
          points={linePoints}
        />

        {[0, 30, 60, 90, 120].map((min) => (
          <text
            key={min}
            x={toX(min)}
            y={height - 10}
            textAnchor={min === 0 ? 'start' : min === 120 ? 'end' : 'middle'}
            fill={SIM_PALETTE.muted}
            fontSize={13}
            fontFamily="var(--font-mono)"
          >
            {min}분
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function MonteCarloPhysicsPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: MonteCarloPhysicsPresetProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedMcPhysicsState>(() =>
    createInitialState(scopeKey, seed, initialParams),
  );
  const [canvasSize, setCanvasSize] = useState<number>(DEFAULT_CANVAS_SIZE);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Post-render ref sync ONLY (zero render-time ref mutations)
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Re-hydrate on resetSignal / preset scope or external prop seed changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey !== scopeKey) {
        return createInitialState(scopeKey, seed, nextInitial);
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          propSeed: seed,
          effectiveSeed: seed,
        };
      }
      return prev;
    });
  }, [scopeKey, seed]);

  // Responsive square canvas measurement
  useEffect(() => {
    const el = stageRef.current;
    if (!el) {
      return;
    }
    const updateSize = () => {
      const measured = Math.floor(el.getBoundingClientRect().width);
      if (measured >= 140) {
        setCanvasSize(Math.min(440, measured));
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'function') {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [state.params.subMode]);

  const isSynced = state.scopeKey === scopeKey && state.propSeed === seed;
  const { params, effectiveSeed } = state;

  const mcResult = useMemo(
    () => simulateMonteCarlo(params.samples, effectiveSeed),
    [params.samples, effectiveSeed],
  );

  const projectile = useMemo(
    () =>
      simulateProjectile({
        v0: params.v0,
        angleDeg: params.angleDeg,
        gravity: params.gravity,
        drag: params.drag,
      }),
    [params.v0, params.angleDeg, params.gravity, params.drag],
  );

  const queueResult = useMemo(
    () =>
      simulateQueue(
        params.arrivalRate,
        params.serviceRate,
        params.servers,
        effectiveSeed,
      ),
    [params.arrivalRate, params.serviceRate, params.servers, effectiveSeed],
  );

  const totalMcSteps = mcResult.checkpoints.length;
  const player = useStepPlayer(totalMcSteps, 380);
  const resetPlayer = player.reset;

  const playbackResetKey = `${scopeKey}:${effectiveSeed}:${params.samples}:${params.subMode}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const activeCheckpoint =
    mcResult.checkpoints[
      Math.min(player.currentStep, mcResult.checkpoints.length - 1)
    ];

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `${activeCheckpoint.count.toLocaleString()} / ${params.samples.toLocaleString()} (${activeCheckpoint.percent}%)`,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    }),
    [
      player.currentStep,
      player.totalSteps,
      player.isPlaying,
      player.speedMs,
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
      activeCheckpoint.count,
      activeCheckpoint.percent,
      params.samples,
    ],
  );

  // Emit playback ONLY for Monte Carlo sub-mode; emit null for physics & queue
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    if (params.subMode === 'montecarlo') {
      callbacksRef.current.onPlaybackChange?.(stepPlayback);
    } else {
      callbacksRef.current.onPlaybackChange?.(null);
    }
  }, [isSynced, scopeKey, resetSignal, params.subMode, stepPlayback]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Emit durable params ONLY (strictly decoupled from player.currentStep)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toMonteCarloPhysicsRecord(params),
      effectiveSeed,
    );
  }, [isSynced, scopeKey, resetSignal, params, effectiveSeed]);

  const summary = useMemo(
    () =>
      buildSummary(
        params,
        effectiveSeed,
        activeCheckpoint,
        totalMcSteps,
        projectile,
        queueResult,
      ),
    [
      params,
      effectiveSeed,
      activeCheckpoint,
      totalMcSteps,
      projectile,
      queueResult,
    ],
  );

  // Emit experiment summary (includes scopeKey/resetSignal so step-0 reset always re-emits)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  // Paint DPR-scaled Monte Carlo Canvas 2D
  useEffect(() => {
    if (params.subMode !== 'montecarlo') {
      return;
    }
    const canvas = canvasRef.current;
    const ctx = getSafeContext2D(canvas);
    if (!canvas || !ctx) {
      return;
    }
    const dpr = getSafeDpr();
    const pixelSize = Math.max(1, Math.round(canvasSize * dpr));
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMonteCarloCanvas(ctx, mcResult, activeCheckpoint.count, canvasSize);
  }, [params.subMode, mcResult, activeCheckpoint.count, canvasSize]);

  const updateParams = useCallback(
    (updater: (prev: MonteCarloPhysicsParams) => MonteCarloPhysicsParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return { ...prev, params: nextParams };
      });
    },
    [],
  );

  const handleNewSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
  }, []);

  const headingClass = presentationMode
    ? 'm-0 text-[19px] font-medium text-[var(--p-ink)]'
    : 'm-0 text-[17px] font-medium text-[var(--p-ink)]';

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      data-sub-mode={params.subMode}
      data-seed={effectiveSeed}
      aria-label="몬테카를로 원주율 추정, 물리 포물선, 대기 행렬 모의 실험"
      className="space-y-5"
    >
      {/* Sub-mode Switcher */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>실험 모델 선택</h2>
          <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-muted)] tabular-nums">
            시드 #{effectiveSeed}
          </span>
        </div>

        <div
          role="group"
          aria-label="시뮬레이션 하위 모델 선택"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {SUB_MODE_OPTIONS.map((opt) => {
            const active = params.subMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updateParams((prev) =>
                    prev.subMode === opt.id ? prev : { ...prev, subMode: opt.id },
                  )
                }
                className={[
                  'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--r-btn)] border px-3.5 py-2 text-left text-[14px] font-medium transition-colors',
                  active
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                ].join(' ')}
              >
                <span>{opt.label}</span>
                <span
                  className={[
                    'rounded-[var(--r-sm)] px-2 py-0.5 text-[13px]',
                    active
                      ? 'bg-[#ffffff] text-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#595959]',
                  ].join(' ')}
                >
                  {opt.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-mode 1: Monte Carlo π Estimation */}
      {params.subMode === 'montecarlo' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="space-y-1.5 md:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="mc-samples-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    전체 표본 수 (N)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.samples.toLocaleString()}개 (상한 {MAX_MC_SAMPLES.toLocaleString()})
                  </span>
                </div>
                <input
                  id="mc-samples-slider"
                  type="range"
                  min={MIN_MC_SAMPLES}
                  max={MAX_MC_SAMPLES}
                  step={MC_SAMPLES_STEP}
                  value={params.samples}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, samples: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 md:col-span-6 md:justify-end">
                <button
                  type="button"
                  onClick={player.onPlayPause}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 py-2 text-[14px] font-medium text-[#ffffff]"
                >
                  {player.isPlaying ? '일시정지' : '수렴 재생'}
                </button>
                <button
                  type="button"
                  onClick={() => player.onStepDelta(1)}
                  disabled={player.currentStep >= totalMcSteps - 1}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)] disabled:opacity-50"
                >
                  +1 단계
                </button>
                <button
                  type="button"
                  onClick={() => player.onSeek(totalMcSteps - 1)}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  최종 결과
                </button>
                <button
                  type="button"
                  onClick={handleNewSeed}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  새 시드
                </button>
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              단위 정사각형 [0, 1] × [0, 1]에 난수 점을 뿌려{' '}
              <span className="font-mono text-[var(--p-ink)]">x² + y² ≤ 1</span>
              인 사분원 내부 비율에 4를 곱하면 원주율 π에 가까워집니다.
            </p>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                현재 표본 진행
              </div>
              <div
                data-testid="mc-progress-count"
                className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums"
              >
                {activeCheckpoint.count.toLocaleString()} /{' '}
                {params.samples.toLocaleString()}
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                단계 {activeCheckpoint.stepIndex + 1}/{totalMcSteps} (
                {activeCheckpoint.percent}%)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                사분원 내부 / 외부
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-accent)] tabular-nums">
                {activeCheckpoint.insideCount.toLocaleString()}개
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                외부 {activeCheckpoint.outsideCount.toLocaleString()}개 (비율{' '}
                {((activeCheckpoint.insideCount / activeCheckpoint.count) * 100).toFixed(1)}
                %)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
              <div className="text-[13px] text-[var(--p-ink)]">
                추정 원주율 (π̂)
              </div>
              <div
                data-testid="mc-pi-estimate"
                className="mt-1 text-[22px] font-medium text-[#1a4be0] tabular-nums"
              >
                {activeCheckpoint.piEstimate.toFixed(5)}
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                이론값 π = 3.14159…
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                절대 오차 |π̂ − π|
              </div>
              <div
                data-testid="mc-pi-error"
                className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums"
              >
                {activeCheckpoint.absError.toFixed(5)}
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                상대 오차 {((activeCheckpoint.absError / Math.PI) * 100).toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Canvas + Convergence Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
                  단위 정사각형 · 사분원 표본 분포
                </h3>
                <div className="flex items-center gap-3 text-[13px] text-[var(--p-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-full bg-[#1a4be0]"
                    />
                    내부 ●
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 bg-[#8a8a8a]"
                    />
                    외부 ▪
                  </span>
                </div>
              </div>

              <div
                ref={stageRef}
                className="mx-auto w-full max-w-[380px] overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)]"
              >
                <canvas
                  ref={canvasRef}
                  role="img"
                  aria-label={`단위 사분원 몬테카를로 표본 ${activeCheckpoint.count}개 시각화. 내부 ${activeCheckpoint.insideCount}개, 추정 원주율 ${activeCheckpoint.piEstimate.toFixed(4)}`}
                  style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1' }}
                  className="touch-canvas block"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <MonteCarloConvergenceChart
                checkpoints={mcResult.checkpoints}
                activeIndex={player.currentStep}
                totalSamples={params.samples}
              />
            </div>
          </div>
        </div>
      )}

      {/* Sub-mode 2: Projectile Physics */}
      {params.subMode === 'physics' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="phys-v0-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    초기 속력 (v₀)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.v0} m/s
                  </span>
                </div>
                <input
                  id="phys-v0-slider"
                  type="range"
                  min={MIN_V0}
                  max={MAX_V0}
                  step={1}
                  value={params.v0}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, v0: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="phys-angle-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    발사 각도 (θ)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.angleDeg}°
                  </span>
                </div>
                <input
                  id="phys-angle-slider"
                  type="range"
                  min={MIN_ANGLE_DEG}
                  max={MAX_ANGLE_DEG}
                  step={1}
                  value={params.angleDeg}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, angleDeg: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="phys-drag-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    선형 공기 저항 계수 (k)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.drag.toFixed(3)} s⁻¹
                  </span>
                </div>
                <input
                  id="phys-drag-slider"
                  type="range"
                  min={MIN_DRAG}
                  max={MAX_DRAG}
                  step={0.005}
                  value={params.drag}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, drag: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                  중력 가속도 (g) 행성 프리셋
                </span>
                <div
                  role="group"
                  aria-label="중력 가속도 프리셋 선택"
                  className="flex flex-wrap gap-2"
                >
                  {GRAVITY_PRESETS.map((gp) => {
                    const active = Math.abs(params.gravity - gp.value) < 0.02;
                    return (
                      <button
                        key={gp.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateParams((prev) => ({ ...prev, gravity: gp.value }))
                        }
                        className={[
                          'min-h-[44px] rounded-[var(--r-btn)] border px-3 py-2 text-[14px] font-medium tabular-nums',
                          active
                            ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                            : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                        ].join(' ')}
                      >
                        {gp.label} {gp.value} m/s²
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      updateParams((prev) => ({
                        ...prev,
                        angleDeg: 45,
                        drag: 0,
                      }))
                    }
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2 text-[14px] font-medium text-[var(--p-ink)] hover:bg-[#e9edf7]"
                  >
                    45° 무저항 검증
                  </button>
                </div>
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              공기 저항이 없을 때(k = 0) 수평 사거리는{' '}
              <span className="font-mono text-[var(--p-ink)]">
                R = v₀² sin(2θ) / g
              </span>
              로 θ = 45°에서 최대가 됩니다. 저항 계수 k를 높이며 RK4 수치 적분 궤적과
              무저항 이론 곡선의 차이를 검증해 보세요.
            </p>
          </div>

          {/* Physics KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
              <div className="text-[13px] text-[var(--p-ink)]">
                수평 사거리 (R)
              </div>
              <div
                data-testid="physics-sim-range"
                className="mt-1 text-[21px] font-medium text-[#1a4be0] tabular-nums"
              >
                {projectile.simRange.toFixed(2)} m
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                이론 {projectile.analyticRange.toFixed(2)} m (유지{' '}
                {projectile.rangeRetentionPct.toFixed(1)}%)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                최고 높이 (H)
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
                {projectile.simMaxHeight.toFixed(2)} m
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                무저항 이론 {projectile.analyticMaxHeight.toFixed(2)} m
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                비행 시간 (T)
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
                {projectile.simFlightTime.toFixed(2)} s
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                무저항 이론 {projectile.analyticFlightTime.toFixed(2)} s
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                수치 적분 (RK4)
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
                {projectile.stepCount}단계
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                Δt = {projectile.dt.toFixed(3)}s (상한 {MAX_PHYSICS_STEPS})
              </div>
            </div>
          </div>

          <ProjectileTrajectoryChart projectile={projectile} />
        </div>
      )}

      {/* Sub-mode 3: M/M/c Queue Simulation */}
      {params.subMode === 'queue' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="space-y-1.5 md:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="queue-arrival-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    도착률 λ (명/분)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.arrivalRate.toFixed(2)}
                  </span>
                </div>
                <input
                  id="queue-arrival-slider"
                  type="range"
                  min={MIN_ARRIVAL_RATE}
                  max={MAX_ARRIVAL_RATE}
                  step={0.05}
                  value={params.arrivalRate}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, arrivalRate: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="queue-service-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    창구별 처리율 μ (명/분)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.serviceRate.toFixed(2)}
                  </span>
                </div>
                <input
                  id="queue-service-slider"
                  type="range"
                  min={MIN_SERVICE_RATE}
                  max={MAX_SERVICE_RATE}
                  step={0.05}
                  value={params.serviceRate}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, serviceRate: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                  창구 수 (c) · 시드 재실행
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {SERVER_OPTIONS.map((c) => {
                    const active = params.servers === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateParams((prev) => ({ ...prev, servers: c }))
                        }
                        className={[
                          'min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-[14px] font-medium tabular-nums',
                          active
                            ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                            : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                        ].join(' ')}
                      >
                        {c}개
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleNewSeed}
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    새 시드
                  </button>
                </div>
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              급식실·매표소처럼 고객이 포아송 과정으로 도착하고 지수 분포 시간 동안
              서비스를 받는 M/M/c 대기 행렬을 120분간 모의 실험합니다. 교통 밀도{' '}
              <span className="font-mono text-[var(--p-ink)]">
                ρ = λ / (c · μ)
              </span>
              가 1 이상이면 대기열이 해소되지 않고 계속 길어집니다.
            </p>
          </div>

          {/* Queue KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div
              className={[
                'rounded-[var(--r-md)] border p-3.5',
                queueResult.isSaturated
                  ? 'border-[#111111] bg-[#dbe5ff]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)]',
              ].join(' ')}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[13px] text-[var(--p-ink)]">
                  교통 밀도 (ρ)
                </span>
                <span
                  data-testid="queue-saturation-badge"
                  className={[
                    'rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium',
                    queueResult.isSaturated
                      ? 'bg-[#111111] text-[#ffffff]'
                      : 'bg-[#e9edf7] text-[#111111]',
                  ].join(' ')}
                >
                  {queueResult.isSaturated ? '포화 경고 (ρ ≥ 1)' : '안정 (ρ < 1)'}
                </span>
              </div>
              <div className="mt-1 text-[21px] font-medium text-[var(--p-ink)] tabular-nums">
                {queueResult.trafficIntensity.toFixed(2)}
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                용량 c·μ = {(params.servers * params.serviceRate).toFixed(2)} 명/분
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                평균 대기 시간
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-accent)] tabular-nums">
                {queueResult.avgWaitMin.toFixed(2)}분
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                {queueResult.theoreticalWaitMin !== null
                  ? `Erlang-C 이론 ${queueResult.theoreticalWaitMin.toFixed(2)}분`
                  : '포화 구간 (이론상 발산)'}
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                최대 / 평균 대기열
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
                {queueResult.maxQueueLength}명
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                평균 {queueResult.avgQueueLength.toFixed(1)}명 · 종료 시{' '}
                {queueResult.waitingAtEnd}명 대기
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                120분 처리 실적
              </div>
              <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
                {queueResult.servedCount} / {queueResult.totalArrivals}명
              </div>
              <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
                창구 가동률 {queueResult.utilizationPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <QueueTimelineChart result={queueResult} />
        </div>
      )}

      {/* Collapsible Educational Summary Card */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-[15px] font-medium text-[var(--p-ink)]">
          <span>
            시뮬레이션 모델 표현 · 결정적 vs 확률적 모델 · 구현 · 검증(Validation)
            요약
          </span>
          <span className="text-[13px] text-[var(--p-muted)]">펼쳐 보기</span>
        </summary>
        <div className="space-y-3 border-t border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <p className="m-0 text-base text-[var(--p-muted)]">
            시뮬레이션은 실제 실험이 어렵거나 비용이 큰 문제를 수학적·알고리즘적
            모델로 표현해 컴퓨터로 반복 검증하는 탐구 방법입니다.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {SIMULATION_CONCEPT_ROWS.map((row) => (
              <div
                key={row.topic}
                className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5"
              >
                <div className="text-[15px] font-medium text-[var(--p-ink)]">
                  {row.topic}
                </div>
                <p className="m-0 text-base text-[var(--p-ink)]">
                  {row.meaning}
                </p>
                <div className="text-[13px] text-[var(--p-muted)]">
                  랩 예시: {row.labExample}
                </div>
              </div>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}
