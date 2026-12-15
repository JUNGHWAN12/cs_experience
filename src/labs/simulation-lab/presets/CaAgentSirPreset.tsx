import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CA_CELL_COUNT,
  CA_GRID_SIZE,
  CA_MAX_TICKS,
  LAB_ID,
  LAB_TITLE,
  LIFE_PATTERN_OPTIONS,
  MAX_FOREST_DENSITY,
  MAX_INFECTION_RATE,
  MAX_RECOVERY_RATE,
  MAX_VACCINE_RATIO,
  MIN_FOREST_DENSITY,
  MIN_INFECTION_RATE,
  MIN_RECOVERY_RATE,
  MIN_VACCINE_RATIO,
  PRESET_LABELS,
  SIM_PALETTE,
  SIR_AGENT_COUNT,
  SIR_MAX_TICKS,
  computeNextSeed,
  createLifePatternGrid,
  drawFireCanvas,
  drawLifeCanvas,
  drawSirCanvas,
  getSafeContext2D,
  getSafeDpr,
  parseCaAgentSirParams,
  simulateForestFire,
  simulateLife,
  simulateSir,
  toCaAgentSirRecord,
  toggleLifeCell,
  type CaAgentSirParams,
  type CaSirSubMode,
  type ForestFireFrame,
  type ForestFireResult,
  type LifeFrame,
  type LifePattern,
  type LifeSimulationResult,
  type SimulationPresetId,
  type SirFrame,
  type SirSimulationResult,
} from '../engine';

interface GridCursor {
  row: number;
  col: number;
}

interface ScopedCaSirState {
  scopeKey: string;
  propSeed: number;
  effectiveSeed: number;
  params: CaAgentSirParams;
  customLifeGrid: Uint8Array | null;
  lifeModified: boolean;
  cursor: GridCursor;
  announcement?: string;
}

interface CaAgentSirPresetProps extends LabRuntimeProps {
  presetId: SimulationPresetId;
}

const SUB_MODE_OPTIONS: readonly {
  id: CaSirSubMode;
  label: string;
  badge: string;
}[] = [
  { id: 'sir', label: 'SIR 에이전트 모델', badge: '개체 수 변화' },
  { id: 'life', label: '콘웨이 생명 게임', badge: 'CA · 16×16' },
  { id: 'fire', label: '산불 확산 모델', badge: 'CA · 삼투' },
];

const FIRE_DENSITY_QUICK: readonly { label: string; value: number }[] = [
  { label: '0.40 낮음', value: 0.4 },
  { label: '0.60 임계 부근', value: 0.6 },
  { label: '0.75 높음', value: 0.75 },
];

const ROW_COL_INDICES = Array.from({ length: CA_GRID_SIZE }, (_, i) => i);
const DEFAULT_CANVAS_SIZE = 340;

function createInitialState(
  scopeKey: string,
  seed: number,
  rawInitial: unknown,
): ScopedCaSirState {
  return {
    scopeKey,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseCaAgentSirParams(rawInitial),
    customLifeGrid: null,
    lifeModified: false,
    cursor: { row: 7, col: 7 },
  };
}

function getLifePatternLabel(pattern: LifePattern): string {
  const found = LIFE_PATTERN_OPTIONS.find((opt) => opt.id === pattern);
  return found ? found.label : pattern;
}

function buildSummary(
  params: CaAgentSirParams,
  effectiveSeed: number,
  lifeModified: boolean,
  sirResult: SirSimulationResult,
  sirFrame: SirFrame,
  lifeResult: LifeSimulationResult,
  lifeFrame: LifeFrame,
  fireResult: ForestFireResult,
  fireFrame: ForestFireFrame,
): LabExperimentSummary {
  if (params.subMode === 'sir') {
    const maxTick = sirResult.frames[sirResult.frames.length - 1].tick;
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['ca-agent-sir'],
      seed: effectiveSeed,
      params: [
        { label: '실험 모델', value: 'SIR 에이전트 기반 모델 (N=100)' },
        { label: '감염률 (β)', value: params.infectionRate.toFixed(2) },
        { label: '회복률 (γ)', value: params.recoveryRate.toFixed(2) },
        {
          label: '초기 면역 비율',
          value: `${Math.round(params.vaccineRatio * 100)}% (${sirResult.initialR}명)`,
        },
        { label: '난수 시드', value: `#${effectiveSeed}` },
      ],
      metrics: [
        {
          label: '현재 시점 (tick)',
          value: `t = ${sirFrame.tick} / ${maxTick}`,
        },
        {
          label: '현재 S / I / R (합계)',
          value: `${sirFrame.s} / ${sirFrame.i} / ${sirFrame.r} (합 ${sirFrame.s + sirFrame.i + sirFrame.r})`,
        },
        {
          label: '최대 동시 감염 (Peak I)',
          value: `${sirResult.peakI}명 (t = ${sirResult.peakTick})`,
        },
        {
          label: '최종 감수성자 감염률',
          value: `${sirResult.attackRatePct.toFixed(1)}% (누적 ${sirResult.totalEverInfectedPct.toFixed(0)}%)`,
        },
        {
          label: '접촉 기반 R₀ / 유효 Rₑ',
          value: `${sirResult.r0Estimate.toFixed(2)} / ${sirResult.reEstimate.toFixed(2)}`,
        },
      ],
      observationNote: `감염률 ${params.infectionRate.toFixed(2)}, 회복률 ${params.recoveryRate.toFixed(2)}, 초기 면역 ${Math.round(params.vaccineRatio * 100)}% 조건에서 최대 감염자는 t=${sirResult.peakTick}에 ${sirResult.peakI}명이었고, 모든 시점에서 S+I+R=${SIR_AGENT_COUNT}이 보존되었습니다.`,
      reproduceUrl: '',
    };
  }

  if (params.subMode === 'life') {
    const maxTick = lifeResult.frames[lifeResult.frames.length - 1].tick;
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['ca-agent-sir'],
      seed: effectiveSeed,
      params: [
        { label: '실험 모델', value: '콘웨이 생명 게임 (16×16 토러스 CA)' },
        {
          label: '초기 패턴',
          value: lifeModified
            ? `${getLifePatternLabel(params.lifePattern)} (사용자 편집)`
            : getLifePatternLabel(params.lifePattern),
        },
        { label: '전이 규칙', value: 'B3/S23 (생존 2·3, 탄생 3)' },
        { label: '난수 시드', value: `#${effectiveSeed}` },
      ],
      metrics: [
        {
          label: '현재 세대 (tick)',
          value: `t = ${lifeFrame.tick} / ${maxTick}`,
        },
        {
          label: '현재 생존 셀',
          value: `${lifeFrame.aliveCount} / ${CA_CELL_COUNT}칸`,
        },
        {
          label: '직전 세대 변화',
          value: `탄생 +${lifeFrame.bornCount} · 소멸 -${lifeFrame.diedCount}`,
        },
        {
          label: '초기 / 최대 생존 셀',
          value: `${lifeResult.initialAlive}칸 / ${lifeResult.peakAlive}칸`,
        },
      ],
      observationNote: `${getLifePatternLabel(params.lifePattern)} 초기 배치(${lifeResult.initialAlive}칸)에서 B3/S23 국소 규칙을 적용해 t=${lifeFrame.tick} 세대에 ${lifeFrame.aliveCount}칸이 생존했습니다.`,
      reproduceUrl: '',
    };
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['ca-agent-sir'],
    seed: effectiveSeed,
    params: [
      { label: '실험 모델', value: '산불 확산 셀룰러 오토마타 (16×16)' },
      {
        label: '초기 숲 밀도 (p)',
        value: `${params.forestDensity.toFixed(2)} (${Math.round(params.forestDensity * 100)}%)`,
      },
      { label: '이웃 전파 규칙', value: '상·하·좌·우 4이웃 (von Neumann)' },
      { label: '난수 시드', value: `#${effectiveSeed}` },
    ],
    metrics: [
      {
        label: '현재 시점 (tick)',
        value: `t = ${fireFrame.tick} / ${fireResult.durationTicks}`,
      },
      {
        label: '현재 연소 / 전소 / 나무',
        value: `${fireFrame.burningCount} / ${fireFrame.burnedCount} / ${fireFrame.treeCount}칸`,
      },
      {
        label: '최종 소실 비율',
        value: `${fireResult.burnedRatioPct.toFixed(1)}% (${fireResult.totalBurned}/${fireResult.initialTrees}그루)`,
      },
      {
        label: '우측 경계 도달',
        value: fireResult.reachedRightEdge ? '도달 (관통 확산)' : '미도달 (중간 진화)',
      },
    ],
    observationNote: `숲 밀도 ${params.forestDensity.toFixed(2)}(시드 #${effectiveSeed})에서 왼쪽 열 점화 후 ${fireResult.durationTicks}단계 만에 전체 나무 ${fireResult.initialTrees}그루 중 ${fireResult.totalBurned}그루(${fireResult.burnedRatioPct.toFixed(1)}%)가 소실되었습니다.`,
    reproduceUrl: '',
  };
}

function SirTrajectoryChart({
  result,
  currentStep,
}: {
  result: SirSimulationResult;
  currentStep: number;
}) {
  const width = 560;
  const height = 240;
  const padLeft = 50;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const lastTick = Math.max(1, result.frames[result.frames.length - 1].tick);
  const toX = (tick: number) => padLeft + (tick / lastTick) * plotW;
  const toY = (val: number) =>
    padTop + ((result.agentCount - val) / result.agentCount) * plotH;

  const { sPts, iPts, iArea, rPts } = useMemo(() => {
    const sCoords: string[] = [];
    const iCoords: string[] = [];
    const rCoords: string[] = [];
    for (const f of result.frames) {
      const x = (padLeft + (f.tick / lastTick) * plotW).toFixed(1);
      sCoords.push(
        `${x},${(padTop + ((result.agentCount - f.s) / result.agentCount) * plotH).toFixed(1)}`,
      );
      iCoords.push(
        `${x},${(padTop + ((result.agentCount - f.i) / result.agentCount) * plotH).toFixed(1)}`,
      );
      rCoords.push(
        `${x},${(padTop + ((result.agentCount - f.r) / result.agentCount) * plotH).toFixed(1)}`,
      );
    }
    const baseY = (padTop + plotH).toFixed(1);
    const firstX = padLeft.toFixed(1);
    const endX = (padLeft + plotW).toFixed(1);
    return {
      sPts: sCoords.join(' '),
      iPts: iCoords.join(' '),
      iArea: `${firstX},${baseY} ${iCoords.join(' ')} ${endX},${baseY}`,
      rPts: rCoords.join(' '),
    };
  }, [result.frames, result.agentCount, lastTick, plotH, plotW]);

  const activeFrame =
    result.frames[Math.min(currentStep, result.frames.length - 1)];
  const playX = toX(activeFrame.tick);

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
          S · I · R 개체 수 변화 곡선
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 bg-[#111111]"
            />
            S 감수성
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 bg-[#1a4be0]"
            />
            I 감염
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#595959]"
            />
            R 회복/면역
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`SIR 개체 수 변화 곡선. 현재 t=${activeFrame.tick}에서 감수성 ${activeFrame.s}명, 감염 ${activeFrame.i}명, 회복 ${activeFrame.r}명`}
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

        {[100, 50, 0].map((val) => {
          const y = toY(val);
          return (
            <g key={val}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={val === 0 ? SIM_PALETTE.ink : SIM_PALETTE.line}
                strokeWidth={val === 0 ? 1.4 : 1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {val}
              </text>
            </g>
          );
        })}

        {result.frames.length > 1 && (
          <>
            <polygon points={iArea} fill={SIM_PALETTE.tintSoft} />
            <polyline
              fill="none"
              stroke={SIM_PALETTE.ink}
              strokeWidth={1.8}
              strokeLinejoin="round"
              points={sPts}
            />
            <polyline
              fill="none"
              stroke={SIM_PALETTE.muted}
              strokeWidth={1.9}
              strokeDasharray="6 4"
              strokeLinejoin="round"
              points={rPts}
            />
            <polyline
              fill="none"
              stroke={SIM_PALETTE.accent}
              strokeWidth={2.7}
              strokeLinejoin="round"
              points={iPts}
            />
          </>
        )}

        {/* Vertical playhead */}
        <line
          x1={playX}
          y1={padTop}
          x2={playX}
          y2={padTop + plotH}
          stroke={SIM_PALETTE.accent}
          strokeDasharray="4 3"
          strokeWidth={1.4}
        />
        <circle
          cx={playX}
          cy={toY(activeFrame.s)}
          r={4}
          fill={SIM_PALETTE.bg}
          stroke={SIM_PALETTE.ink}
          strokeWidth={1.8}
        />
        <rect
          x={playX - 4}
          y={toY(activeFrame.r) - 4}
          width={8}
          height={8}
          fill={SIM_PALETTE.muted}
        />
        <circle
          cx={playX}
          cy={toY(activeFrame.i)}
          r={4.8}
          fill={SIM_PALETTE.accent}
          stroke={SIM_PALETTE.bg}
          strokeWidth={1.5}
        />

        <text
          x={padLeft}
          y={height - 10}
          textAnchor="start"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = 0
        </text>
        <text
          x={padLeft + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fill={SIM_PALETTE.muted}
          fontSize={13}
        >
          시간 (tick)
        </text>
        <text
          x={padLeft + plotW}
          y={height - 10}
          textAnchor="end"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = {result.frames[result.frames.length - 1].tick}
        </text>
      </svg>
    </div>
  );
}

function LifeAliveChart({
  result,
  currentStep,
}: {
  result: LifeSimulationResult;
  currentStep: number;
}) {
  const width = 560;
  const height = 200;
  const padLeft = 50;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const lastTick = Math.max(1, result.frames[result.frames.length - 1].tick);
  const yMax = Math.max(10, Math.ceil(result.peakAlive * 1.2));
  const toX = (tick: number) => padLeft + (tick / lastTick) * plotW;
  const toY = (val: number) => padTop + ((yMax - val) / yMax) * plotH;

  const pts = result.frames
    .map((f) => `${toX(f.tick).toFixed(1)},${toY(f.aliveCount).toFixed(1)}`)
    .join(' ');
  const active = result.frames[Math.min(currentStep, result.frames.length - 1)];
  const playX = toX(active.tick);

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
        세대별 생존 셀 수 변화
      </h3>
      <svg
        role="img"
        aria-label={`세대별 생존 셀 수 그래프. 현재 t=${active.tick}세대 생존 셀 ${active.aliveCount}칸`}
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
        {[yMax, Math.round(yMax / 2), 0].map((v, idx) => {
          const y = toY(v);
          return (
            <g key={`ly-${idx}`}>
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
                {v}
              </text>
            </g>
          );
        })}
        {result.frames.length > 1 && (
          <polyline
            fill="none"
            stroke={SIM_PALETTE.accent}
            strokeWidth={2.4}
            strokeLinejoin="round"
            points={pts}
          />
        )}
        <line
          x1={playX}
          y1={padTop}
          x2={playX}
          y2={padTop + plotH}
          stroke={SIM_PALETTE.accent}
          strokeDasharray="4 3"
          strokeWidth={1.3}
        />
        <circle
          cx={playX}
          cy={toY(active.aliveCount)}
          r={4.8}
          fill={SIM_PALETTE.accent}
          stroke={SIM_PALETTE.bg}
          strokeWidth={1.5}
        />
        <text
          x={padLeft}
          y={height - 10}
          textAnchor="start"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = 0
        </text>
        <text
          x={padLeft + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fill={SIM_PALETTE.muted}
          fontSize={13}
        >
          세대 (tick)
        </text>
        <text
          x={padLeft + plotW}
          y={height - 10}
          textAnchor="end"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = {result.frames[result.frames.length - 1].tick}
        </text>
      </svg>
    </div>
  );
}

function FireSpreadChart({
  result,
  currentStep,
}: {
  result: ForestFireResult;
  currentStep: number;
}) {
  const width = 560;
  const height = 210;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const lastTick = Math.max(1, result.frames[result.frames.length - 1].tick);
  const denom = Math.max(1, result.initialTrees);
  const toX = (tick: number) => padLeft + (tick / lastTick) * plotW;
  const toY = (pct: number) => padTop + ((100 - pct) / 100) * plotH;

  const burnedPts = result.frames
    .map(
      (f) =>
        `${toX(f.tick).toFixed(1)},${toY(((f.burnedCount + f.burningCount) / denom) * 100).toFixed(1)}`,
    )
    .join(' ');
  const activePts = result.frames
    .map(
      (f) =>
        `${toX(f.tick).toFixed(1)},${toY((f.burningCount / denom) * 100).toFixed(1)}`,
    )
    .join(' ');
  const areaPts = `${toX(0).toFixed(1)},${toY(0).toFixed(1)} ${burnedPts} ${toX(result.frames[result.frames.length - 1].tick).toFixed(1)},${toY(0).toFixed(1)}`;

  const active = result.frames[Math.min(currentStep, result.frames.length - 1)];
  const playX = toX(active.tick);
  const activePct = ((active.burnedCount + active.burningCount) / denom) * 100;

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
          누적 소실률 · 동시 연소 비율 변화
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 bg-[#1a4be0]"
            />
            누적 소실률(%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#595959]"
            />
            연소 중(%)
          </span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`산불 확산 진행 그래프. 현재 t=${active.tick} 누적 소실률 ${activePct.toFixed(1)}%`}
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
        {[100, 50, 0].map((v) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={v === 0 ? SIM_PALETTE.ink : SIM_PALETTE.line}
                strokeWidth={v === 0 ? 1.4 : 1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={SIM_PALETTE.muted}
                fontSize={13}
                fontFamily="var(--font-mono)"
              >
                {v}%
              </text>
            </g>
          );
        })}
        {result.frames.length > 1 && (
          <>
            <polygon points={areaPts} fill={SIM_PALETTE.tintSoft} />
            <polyline
              fill="none"
              stroke={SIM_PALETTE.muted}
              strokeWidth={1.8}
              strokeDasharray="5 4"
              strokeLinejoin="round"
              points={activePts}
            />
            <polyline
              fill="none"
              stroke={SIM_PALETTE.accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
              points={burnedPts}
            />
          </>
        )}
        <line
          x1={playX}
          y1={padTop}
          x2={playX}
          y2={padTop + plotH}
          stroke={SIM_PALETTE.accent}
          strokeDasharray="4 3"
          strokeWidth={1.3}
        />
        <circle
          cx={playX}
          cy={toY(activePct)}
          r={4.8}
          fill={SIM_PALETTE.accent}
          stroke={SIM_PALETTE.bg}
          strokeWidth={1.5}
        />
        <text
          x={padLeft}
          y={height - 10}
          textAnchor="start"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = 0
        </text>
        <text
          x={padLeft + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fill={SIM_PALETTE.muted}
          fontSize={13}
        >
          확산 단계 (tick)
        </text>
        <text
          x={padLeft + plotW}
          y={height - 10}
          textAnchor="end"
          fill={SIM_PALETTE.muted}
          fontSize={13}
          fontFamily="var(--font-mono)"
        >
          t = {result.durationTicks}
        </text>
      </svg>
    </div>
  );
}

export default function CaAgentSirPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: CaAgentSirPresetProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedCaSirState>(() =>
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

  // Re-hydrate on resetSignal / preset scope or external seed change (clears manual Life edits)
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
          customLifeGrid: null,
          lifeModified: false,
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
  const { params, effectiveSeed, customLifeGrid, lifeModified, cursor } = state;

  const sirResult = useMemo(
    () =>
      simulateSir(
        {
          infectionRate: params.infectionRate,
          recoveryRate: params.recoveryRate,
          vaccineRatio: params.vaccineRatio,
        },
        effectiveSeed,
      ),
    [
      params.infectionRate,
      params.recoveryRate,
      params.vaccineRatio,
      effectiveSeed,
    ],
  );

  const initialLifeGrid = useMemo(
    () =>
      customLifeGrid ?? createLifePatternGrid(params.lifePattern, effectiveSeed),
    [customLifeGrid, params.lifePattern, effectiveSeed],
  );

  const lifeResult = useMemo(
    () => simulateLife(initialLifeGrid, CA_MAX_TICKS),
    [initialLifeGrid],
  );

  const fireResult = useMemo(
    () => simulateForestFire(params.forestDensity, effectiveSeed, CA_MAX_TICKS),
    [params.forestDensity, effectiveSeed],
  );

  const totalSteps =
    params.subMode === 'sir'
      ? sirResult.frames.length
      : params.subMode === 'life'
        ? lifeResult.frames.length
        : fireResult.frames.length;

  // Starts paused by default (honoring prefers-reduced-motion)
  const player = useStepPlayer(totalSteps, 240);
  const resetPlayer = player.reset;

  const playbackResetKey =
    params.subMode === 'sir'
      ? `${scopeKey}:sir:${effectiveSeed}:${params.infectionRate}:${params.recoveryRate}:${params.vaccineRatio}`
      : params.subMode === 'life'
        ? `${scopeKey}:life:${effectiveSeed}:${params.lifePattern}:${lifeModified ? 'm' : 'b'}`
        : `${scopeKey}:fire:${effectiveSeed}:${params.forestDensity}`;

  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const sirFrame =
    sirResult.frames[Math.min(player.currentStep, sirResult.frames.length - 1)];
  const lifeFrame =
    lifeResult.frames[
      Math.min(player.currentStep, lifeResult.frames.length - 1)
    ];
  const fireFrame =
    fireResult.frames[
      Math.min(player.currentStep, fireResult.frames.length - 1)
    ];

  const activeTick =
    params.subMode === 'sir'
      ? sirFrame.tick
      : params.subMode === 'life'
        ? lifeFrame.tick
        : fireFrame.tick;
  const maxTick = Math.max(0, totalSteps - 1);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `t = ${activeTick} / ${maxTick}`,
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
      activeTick,
      maxTick,
    ],
  );

  // Always emit playback in all 3 sub-modes; include scopeKey/resetSignal for step-0 reset re-emission
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [isSynced, scopeKey, resetSignal, stepPlayback]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Emit durable params ONLY (decoupled from player.currentStep, Life cell toggles, and cursor)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toCaAgentSirRecord(params),
      effectiveSeed,
    );
  }, [isSynced, scopeKey, resetSignal, params, effectiveSeed]);

  const summary = useMemo(
    () =>
      buildSummary(
        params,
        effectiveSeed,
        lifeModified,
        sirResult,
        sirFrame,
        lifeResult,
        lifeFrame,
        fireResult,
        fireFrame,
      ),
    [
      params,
      effectiveSeed,
      lifeModified,
      sirResult,
      sirFrame,
      lifeResult,
      lifeFrame,
      fireResult,
      fireFrame,
    ],
  );

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  // Paint DPR-scaled Canvas 2D for active sub-mode (getContext('2d') === null safe)
  useEffect(() => {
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

    if (params.subMode === 'sir') {
      drawSirCanvas(ctx, sirFrame, canvasSize);
    } else if (params.subMode === 'life') {
      drawLifeCanvas(
        ctx,
        lifeFrame.cells,
        canvasSize,
        cursor,
        player.currentStep === 0,
      );
    } else {
      drawFireCanvas(ctx, fireFrame.cells, canvasSize);
    }
  }, [
    params.subMode,
    sirFrame,
    lifeFrame.cells,
    fireFrame.cells,
    canvasSize,
    cursor,
    player.currentStep,
  ]);

  const updateParams = useCallback(
    (updater: (prev: CaAgentSirParams) => CaAgentSirParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return { ...prev, params: nextParams, announcement: undefined };
      });
    },
    [],
  );

  const handleNewSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
      customLifeGrid: null,
      lifeModified: false,
    }));
  }, []);

  const handleSelectLifePattern = useCallback((pattern: LifePattern) => {
    setState((prev) => ({
      ...prev,
      params:
        prev.params.lifePattern === pattern
          ? prev.params
          : { ...prev.params, lifePattern: pattern },
      customLifeGrid: null,
      lifeModified: false,
    }));
  }, []);

  const handleToggleLifeAt = useCallback(
    (row: number, col: number, announce = false) => {
      resetPlayer();
      setState((prev) => {
        const base =
          prev.customLifeGrid ??
          createLifePatternGrid(prev.params.lifePattern, prev.effectiveSeed);
        const grid = toggleLifeCell(base, row, col);
        const alive = grid[row * CA_GRID_SIZE + col] === 1;
        return {
          ...prev,
          customLifeGrid: grid,
          lifeModified: true,
          cursor: { row, col },
          announcement: announce
            ? `${row + 1}행 ${col + 1}열, 초기 셀 ${alive ? '생존' : '비어 있음'}`
            : prev.announcement,
        };
      });
    },
    [resetPlayer],
  );

  const handleClearLifeGrid = useCallback(() => {
    resetPlayer();
    setState((prev) => ({
      ...prev,
      customLifeGrid: new Uint8Array(CA_CELL_COUNT),
      lifeModified: true,
    }));
  }, [resetPlayer]);

  const handleRestoreLifePattern = useCallback(() => {
    resetPlayer();
    setState((prev) => ({
      ...prev,
      customLifeGrid: null,
      lifeModified: false,
    }));
  }, [resetPlayer]);

  const handleLifeCanvasPointerDown = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      if (params.subMode !== 'life') {
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const padRatio = 8 / Math.max(120, canvasSize);
      const normX = (event.clientX - rect.left) / rect.width;
      const normY = (event.clientY - rect.top) / rect.height;
      const plotX = (normX - padRatio) / (1 - padRatio * 2);
      const plotY = (normY - padRatio) / (1 - padRatio * 2);
      const col = Math.max(
        0,
        Math.min(CA_GRID_SIZE - 1, Math.floor(plotX * CA_GRID_SIZE)),
      );
      const row = Math.max(
        0,
        Math.min(CA_GRID_SIZE - 1, Math.floor(plotY * CA_GRID_SIZE)),
      );
      handleToggleLifeAt(row, col);
    },
    [params.subMode, canvasSize, handleToggleLifeAt],
  );

  const handleLifeKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (params.subMode !== 'life') {
        return;
      }
      const { key } = event;
      if (key === ' ' || key === 'Enter') {
        event.preventDefault();
        handleToggleLifeAt(cursor.row, cursor.col, true);
        return;
      }
      const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
      const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
      if (!dx && !dy) {
        return;
      }

      event.preventDefault();
      setState((prev) => {
        const row = (prev.cursor.row + dy + CA_GRID_SIZE) % CA_GRID_SIZE;
        const col = (prev.cursor.col + dx + CA_GRID_SIZE) % CA_GRID_SIZE;
        // Read the displayed generation on movement. Edits always reset to t = 0.
        const alive = lifeFrame.cells[row * CA_GRID_SIZE + col] === 1;
        return {
          ...prev,
          cursor: { row, col },
          announcement: `${row + 1}행 ${col + 1}열, ${alive ? '생존' : '비어 있음'}`,
        };
      });
    },
    [params.subMode, cursor, handleToggleLifeAt, lifeFrame.cells],
  );

  const headingClass = presentationMode
    ? 'm-0 text-[19px] font-medium text-[var(--p-ink)]'
    : 'm-0 text-[17px] font-medium text-[var(--p-ink)]';

  const cursorAliveInitial =
    initialLifeGrid[cursor.row * CA_GRID_SIZE + cursor.col] === 1;

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      data-sub-mode={params.subMode}
      data-seed={effectiveSeed}
      aria-label="SIR 에이전트 기반 모델, 콘웨이 생명 게임, 산불 확산 셀룰러 오토마타"
      className="space-y-5"
    >
      {/* Sub-mode Switcher */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>창발 · 개체 수 변화 모델 선택</h2>
          <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-muted)] tabular-nums">
            시드 #{effectiveSeed}
          </span>
        </div>

        <div
          role="group"
          aria-label="셀룰러 오토마타 및 에이전트 하위 모델 선택"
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

      {/* Controls per sub-mode + shared in-panel playback strip */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        {params.subMode === 'sir' && (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sir-infection-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    감염률 (β)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.infectionRate.toFixed(2)}
                  </span>
                </div>
                <input
                  id="sir-infection-slider"
                  type="range"
                  min={MIN_INFECTION_RATE}
                  max={MAX_INFECTION_RATE}
                  step={0.05}
                  value={params.infectionRate}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, infectionRate: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sir-recovery-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    회복률 (γ)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.recoveryRate.toFixed(2)}
                  </span>
                </div>
                <input
                  id="sir-recovery-slider"
                  type="range"
                  min={MIN_RECOVERY_RATE}
                  max={MAX_RECOVERY_RATE}
                  step={0.02}
                  value={params.recoveryRate}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, recoveryRate: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sir-vaccine-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    초기 면역(백신) 비율
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {Math.round(params.vaccineRatio * 100)}% ({sirResult.initialR}명)
                  </span>
                </div>
                <input
                  id="sir-vaccine-slider"
                  type="range"
                  min={MIN_VACCINE_RATIO}
                  max={MAX_VACCINE_RATIO}
                  step={0.05}
                  value={params.vaccineRatio}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({ ...prev, vaccineRatio: nextVal }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              에이전트 {SIR_AGENT_COUNT}명이 [0, 1] × [0, 1] 공간에서 이동하며
              접촉 반경 안에서 확률 β로 감염되고 매 단계 확률 γ로 회복합니다(최대{' '}
              {SIR_MAX_TICKS}단계, I = 0이면 조기 종료).
            </p>
          </>
        )}

        {params.subMode === 'life' && (
          <>
            <div className="space-y-2">
              <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                초기 패턴 선택 (B3/S23 · 16×16 연결 경계)
              </span>
              <div
                role="group"
                aria-label="생명 게임 초기 패턴 선택"
                className="flex flex-wrap gap-2"
              >
                {LIFE_PATTERN_OPTIONS.map((opt) => {
                  const active = params.lifePattern === opt.id && !lifeModified;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectLifePattern(opt.id)}
                      className={[
                        'min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-[14px] font-medium',
                        active
                          ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                          : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleRestoreLifePattern}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  패턴 복원
                </button>
                <button
                  type="button"
                  onClick={handleClearLifeGrid}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  격자 비우기
                </button>
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              생존 셀은 이웃 2~3개일 때 살아남고, 빈 셀은 이웃이 정확히 3개일 때
              탄생합니다. 캔버스를 클릭·탭하거나 아래 행/열 커서 컨트롤과
              Space/Enter 키로 t = 0 초기 셀을 편집할 수 있습니다.
            </p>
          </>
        )}

        {params.subMode === 'fire' && (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="space-y-1.5 md:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="fire-density-slider"
                    className="text-[14px] font-medium text-[var(--p-ink)]"
                  >
                    초기 숲 밀도 (p)
                  </label>
                  <span className="text-[14px] font-medium text-[var(--p-accent)] tabular-nums">
                    {params.forestDensity.toFixed(2)} (
                    {Math.round(params.forestDensity * 100)}%)
                  </span>
                </div>
                <input
                  id="fire-density-slider"
                  type="range"
                  min={MIN_FOREST_DENSITY}
                  max={MAX_FOREST_DENSITY}
                  step={0.05}
                  value={params.forestDensity}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    updateParams((prev) => ({
                      ...prev,
                      forestDensity: nextVal,
                    }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 md:col-span-6 md:justify-end">
                {FIRE_DENSITY_QUICK.map((q) => {
                  const active = Math.abs(params.forestDensity - q.value) < 0.01;
                  return (
                    <button
                      key={q.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateParams((prev) => ({
                          ...prev,
                          forestDensity: q.value,
                        }))
                      }
                      className={[
                        'min-h-[44px] rounded-[var(--r-btn)] border px-3 py-2 text-[14px] font-medium tabular-nums',
                        active
                          ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                          : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                      ].join(' ')}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="m-0 text-base text-[var(--p-muted)]">
              왼쪽 첫 열(파란 경계선)에서 불이 시작해 상·하·좌·우 4이웃 나무로
              번집니다. 2차원 4이웃 격자에서는 밀도{' '}
              <span className="font-mono text-[var(--p-ink)]">p ≈ 0.59</span>{' '}
              부근에서 급격한 확산 전이(삼투 임계 현상)가 나타납니다.
            </p>
          </>
        )}

        {/* In-panel playback strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--p-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={player.onPlayPause}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 py-2 text-[14px] font-medium text-[#ffffff]"
            >
              {player.isPlaying ? '일시정지' : '재생'}
            </button>
            <button
              type="button"
              onClick={() => player.onStepDelta(1)}
              disabled={player.currentStep >= totalSteps - 1}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)] disabled:opacity-50"
            >
              +1 단계
            </button>
            <button
              type="button"
              onClick={resetPlayer}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
            >
              처음으로
            </button>
            <button
              type="button"
              onClick={() => player.onSeek(Math.max(0, totalSteps - 1))}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
            >
              최종 단계
            </button>
            <button
              type="button"
              onClick={handleNewSeed}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 py-2 text-[14px] font-medium text-[var(--p-ink)]"
            >
              새 시드
            </button>
          </div>

          <span
            data-testid="ca-step-indicator"
            className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-1.5 text-[14px] font-medium text-[var(--p-ink)] tabular-nums"
          >
            t = {activeTick} / {maxTick}
          </span>
        </div>
      </div>

      {/* KPI Strip per sub-mode */}
      {params.subMode === 'sir' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              현재 S / I / R (보존 법칙)
            </div>
            <div
              data-testid="sir-counts"
              className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums"
            >
              {sirFrame.s} /{' '}
              <span className="text-[#1a4be0]">{sirFrame.i}</span> /{' '}
              {sirFrame.r}
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              합계 S+I+R = {sirFrame.s + sirFrame.i + sirFrame.r}명
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
            <div className="text-[13px] text-[var(--p-ink)]">
              최대 동시 감염 (Peak I)
            </div>
            <div
              data-testid="sir-peak-i"
              className="mt-1 text-[21px] font-medium text-[#1a4be0] tabular-nums"
            >
              {sirResult.peakI}명
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              정점 시점 t = {sirResult.peakTick}
              {sirResult.endedEarly ? ` · t=${maxTick} 종식` : ''}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              최종 감수성자 감염률
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              {sirResult.attackRatePct.toFixed(1)}%
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              신규 {sirResult.newlyInfectedCount} / 초기 S {sirResult.initialS}명
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              접촉 기반 R₀ / 유효 Rₑ
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              {sirResult.r0Estimate.toFixed(2)} /{' '}
              <span className="text-[#1a4be0]">
                {sirResult.reEstimate.toFixed(2)}
              </span>
            </div>
            <div className="text-[13px] text-[var(--p-muted)]">
              {sirResult.reEstimate < 1
                ? '유효 Rₑ < 1 (확산 억제)'
                : '유효 Rₑ ≥ 1 (확산 가능)'}
            </div>
          </div>
        </div>
      )}

      {params.subMode === 'life' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
            <div className="text-[13px] text-[var(--p-ink)]">현재 생존 셀</div>
            <div
              data-testid="life-alive-count"
              className="mt-1 text-[21px] font-medium text-[#1a4be0] tabular-nums"
            >
              {lifeFrame.aliveCount}칸
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              전체 {CA_CELL_COUNT}칸 중{' '}
              {((lifeFrame.aliveCount / CA_CELL_COUNT) * 100).toFixed(1)}%
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              직전 세대 탄생 / 소멸
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              +{lifeFrame.bornCount} / -{lifeFrame.diedCount}
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              현재 세대 t = {lifeFrame.tick}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              초기 / 최대 생존 셀
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              {lifeResult.initialAlive} / {lifeResult.peakAlive}칸
            </div>
            <div className="text-[13px] text-[var(--p-muted)]">
              {lifeResult.extinctAtTick !== null
                ? `t = ${lifeResult.extinctAtTick} 전멸`
                : `${CA_MAX_TICKS}세대까지 생존`}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              키보드 커서 위치
            </div>
            <div
              data-testid="life-cursor-readout"
              className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums"
            >
              {cursor.row + 1}행 {cursor.col + 1}열
            </div>
            <div className="text-[13px] text-[var(--p-muted)]">
              초기 상태: {cursorAliveInitial ? '생존 ■' : '비어 있음 □'}
            </div>
          </div>
        </div>
      )}

      {params.subMode === 'fire' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
            <div className="text-[13px] text-[var(--p-ink)]">
              최종 나무 소실률
            </div>
            <div
              data-testid="fire-burned-ratio"
              className="mt-1 text-[21px] font-medium text-[#1a4be0] tabular-nums"
            >
              {fireResult.burnedRatioPct.toFixed(1)}%
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              {fireResult.totalBurned} / {fireResult.initialTrees}그루 소실
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              현재 연소 / 전소
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              <span className="text-[#1a4be0]">{fireFrame.burningCount}</span> /{' '}
              {fireFrame.burnedCount}칸
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              생존 나무 {fireFrame.treeCount}칸
            </div>
          </div>

          <div
            className={[
              'rounded-[var(--r-md)] border p-3.5',
              fireResult.reachedRightEdge
                ? 'border-[#111111] bg-[#dbe5ff]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)]',
            ].join(' ')}
          >
            <div className="text-[13px] text-[var(--p-ink)]">
              우측 경계 도달 여부
            </div>
            <div className="mt-1 text-[19px] font-medium text-[var(--p-ink)]">
              {fireResult.reachedRightEdge ? '도달 (관통)' : '차단 (진화)'}
            </div>
            <div className="text-[13px] text-[var(--p-muted)] tabular-nums">
              총 확산 {fireResult.durationTicks}단계
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
            <div className="text-[13px] text-[var(--p-muted)]">
              삼투 임계 밀도 (p_c)
            </div>
            <div className="mt-1 text-[20px] font-medium text-[var(--p-ink)] tabular-nums">
              ~0.59
            </div>
            <div className="text-[13px] text-[var(--p-muted)]">
              {params.forestDensity >= 0.59
                ? '임계 이상 (대규모 확산 경향)'
                : '임계 미만 (국소 진화 경향)'}
            </div>
          </div>
        </div>
      )}

      {/* Main Visualization: DPR Canvas + Companion Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
              {params.subMode === 'sir'
                ? '에이전트 공간 시뮬레이션'
                : params.subMode === 'life'
                  ? '16×16 생명 게임 격자'
                  : '16×16 산불 확산 격자'}
            </h3>
          </div>

          {/* Colorblind-safe visual legend (strict white-link-blue) */}
          {params.subMode === 'sir' && (
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full border-2 border-[#111111] bg-[#ffffff]"
                />
                S 감수성 ○
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full bg-[#1a4be0] ring-2 ring-[#dbe5ff]"
                />
                I 감염 ●
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 bg-[#595959]"
                />
                R 회복/면역 ■
              </span>
            </div>
          )}

          {params.subMode === 'life' && (
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 bg-[#1a4be0]"
                />
                생존 셀 ■
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 border border-[var(--p-line)] bg-[#ffffff]"
                />
                빈 셀 □
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 border-2 border-[#111111] bg-[#dbe5ff]"
                />
                편집 커서
              </span>
            </div>
          )}

          {params.subMode === 'fire' && (
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 border border-[var(--p-line)] bg-[#ffffff]"
                />
                빈 땅
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="text-[13px] text-[#595959]">
                  ▲
                </span>
                나무
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]"
                />
                연소 중 ●
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center bg-[#e9edf7] text-[13px] leading-none text-[#595959]"
                >
                  ×
                </span>
                전소
              </span>
            </div>
          )}

          <div
            ref={stageRef}
            role={params.subMode === 'life' ? 'application' : undefined}
            aria-roledescription={params.subMode === 'life' ? '셀 격자' : undefined}
            tabIndex={params.subMode === 'life' ? 0 : undefined}
            onKeyDown={params.subMode === 'life' ? handleLifeKeyDown : undefined}
            aria-label={
              params.subMode === 'life'
                ? '16×16 생명 게임 격자. 방향키로 이동하고 Space 또는 Enter로 초기 셀 상태를 바꿉니다.'
                : undefined
            }
            className="mx-auto w-full max-w-[380px] overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)]"
          >
            <canvas
              ref={canvasRef}
              role="img"
              onPointerDown={
                params.subMode === 'life'
                  ? handleLifeCanvasPointerDown
                  : undefined
              }
              aria-label={
                params.subMode === 'sir'
                  ? `t=${sirFrame.tick} SIR 에이전트 공간. 감수성 ${sirFrame.s}명, 감염 ${sirFrame.i}명, 회복 ${sirFrame.r}명`
                  : params.subMode === 'life'
                    ? `t=${lifeFrame.tick} 생명 게임 격자. 생존 셀 ${lifeFrame.aliveCount}칸`
                    : `t=${fireFrame.tick} 산불 확산 격자. 연소 중 ${fireFrame.burningCount}칸, 전소 ${fireFrame.burnedCount}칸, 나무 ${fireFrame.treeCount}칸`
              }
              style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1' }}
              className={[
                'touch-canvas block',
                params.subMode === 'life' ? 'cursor-pointer' : '',
              ].join(' ')}
            />
            {params.subMode === 'life' && (
              <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {state.announcement}
              </span>
            )}
          </div>

          {/* Keyboard-accessible row/col cursor controls for Conway's Game of Life (avoids 16x16 button grid overflow) */}
          {params.subMode === 'life' && (
            <div className="space-y-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
              <p className="text-[13px] break-keep text-[#595959]">
                방향키로 이동 · Space 또는 Enter로 초기 셀 상태 변경 (t = 0)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-[13px] text-[var(--p-muted)]">
                  <span>행 (1~16)</span>
                  <select
                    aria-label="생명 게임 커서 행"
                    value={cursor.row}
                    onChange={(e) => {
                      const nextRow = Number(e.target.value);
                      setState((prev) => ({
                        ...prev,
                        cursor: { ...prev.cursor, row: nextRow },
                      }));
                    }}
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[14px] text-[var(--p-ink)] tabular-nums"
                  >
                    {ROW_COL_INDICES.map((r) => (
                      <option key={r} value={r}>
                        {r + 1}행
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[13px] text-[var(--p-muted)]">
                  <span>열 (1~16)</span>
                  <select
                    aria-label="생명 게임 커서 열"
                    value={cursor.col}
                    onChange={(e) => {
                      const nextCol = Number(e.target.value);
                      setState((prev) => ({
                        ...prev,
                        cursor: { ...prev.cursor, col: nextCol },
                      }));
                    }}
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[14px] text-[var(--p-ink)] tabular-nums"
                  >
                    {ROW_COL_INDICES.map((c) => (
                      <option key={c} value={c}>
                        {c + 1}열
                      </option>
                    ))}
                  </select>
                </label>

                <div className="col-span-2 flex items-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => handleToggleLifeAt(cursor.row, cursor.col)}
                    className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-3 py-2 text-[14px] font-medium text-[#ffffff]"
                  >
                    셀 토글
                  </button>
                </div>
              </div>
              {player.currentStep > 0 && (
                <p className="m-0 text-base text-[var(--p-muted)]">
                  재생 중 셀을 토글하면 자동으로 t = 0 초기 격자로 돌아가 반영됩니다.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-7">
          {params.subMode === 'sir' && (
            <SirTrajectoryChart
              result={sirResult}
              currentStep={player.currentStep}
            />
          )}
          {params.subMode === 'life' && (
            <LifeAliveChart
              result={lifeResult}
              currentStep={player.currentStep}
            />
          )}
          {params.subMode === 'fire' && (
            <FireSpreadChart
              result={fireResult}
              currentStep={player.currentStep}
            />
          )}

          {/* Contextual concept takeaway note */}
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <h3 className="m-0 text-[15px] font-medium text-[var(--p-ink)]">
              {params.subMode === 'sir'
                ? '매개변수 조절 탐구 포인트'
                : params.subMode === 'life'
                  ? '국소 규칙과 창발(Emergence) 관찰'
                  : '임계 밀도(~0.59)와 상전이 현상'}
            </h3>
            <p className="mt-1.5 mb-0 text-base text-[var(--p-ink)]">
              {params.subMode === 'sir'
                ? '초기 면역 비율을 높이면 유효 재생산지수 Rₑ = R₀ · (S₀/N)이 1 아래로 내려가면서 최대 동시 감염자(Peak I)가 뚜렷하게 낮아집니다(곡선 평탄화).'
                : params.subMode === 'life'
                  ? '각 셀은 오직 주변 8칸만 확인하지만, 전체 격자에서는 글라이더의 이동, 블링커·비컨의 주기 2 진동 같은 거시적 질서가 스스로 나타납니다.'
                  : '숲 밀도가 0.59보다 낮을 때는 불길이 금세 끊기지만, 0.59를 넘으면 연결된 나무 군집이 격자 끝까지 이어져 소실률이 급격히 치솟습니다.'}
            </p>
          </div>
        </div>
      </div>

      {/* Collapsible Educational Summary */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-[15px] font-medium text-[var(--p-ink)]">
          <span>
            셀룰러 오토마타 · 에이전트 기반 모델 · 개체 수 변화 모델 비교 요약
          </span>
          <span className="text-[13px] text-[var(--p-muted)]">펼쳐 보기</span>
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--p-line)] bg-[var(--p-bg)] p-4 md:grid-cols-3">
          <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5">
            <div className="text-[15px] font-medium text-[var(--p-ink)]">
              셀룰러 오토마타 (CA)
            </div>
            <p className="m-0 text-base text-[var(--p-ink)]">
              고정된 격자 칸이 인접 이웃 상태와 동일한 국소 규칙에 따라 동시
              갱신됩니다.
            </p>
            <div className="text-[13px] text-[var(--p-muted)]">
              예: 콘웨이 생명 게임(8이웃), 산불 확산(4이웃)
            </div>
          </div>

          <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5">
            <div className="text-[15px] font-medium text-[var(--p-ink)]">
              에이전트 기반 모델 (ABM)
            </div>
            <p className="m-0 text-base text-[var(--p-ink)]">
              자율적으로 이동하는 개별 행위자가 서로 상호작용하며 전체 시스템의
              변화를 만들어 냅니다.
            </p>
            <div className="text-[13px] text-[var(--p-muted)]">
              예: 공간 이동 SIR 감염병 에이전트(N=100)
            </div>
          </div>

          <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5">
            <div className="text-[15px] font-medium text-[var(--p-ink)]">
              개체 수 변화 · 검증
            </div>
            <p className="m-0 text-base text-[var(--p-ink)]">
              모든 시점에서 총 개체 수 불변식(S+I+R=N)과 반복 시드 실험으로
              모델의 정확성과 매개변수 민감도를 검증합니다.
            </p>
            <div className="text-[13px] text-[var(--p-muted)]">
              예: 감염률 β, 회복률 γ, 백신 비율 조절 실험
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
