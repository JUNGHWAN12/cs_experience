import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ACTION_ARROWS,
  ACTION_NAMES,
  ALPHA_MAX,
  ALPHA_MIN,
  EPSILON_MAX,
  EPSILON_MIN,
  GAMMA_MAX,
  GAMMA_MIN,
  GRID_MAPS,
  MAX_EPISODE_HISTORY,
  MAX_TOTAL_EPISODES,
  RECENT_SUCCESS_WINDOW,
  clampParam,
  cloneQTable,
  computeMovingAverage,
  createMapGrid,
  createTrainingState,
  findCellIndex,
  formatSigned,
  fromStateIndex,
  getBestActions,
  getCellPolicyPreview,
  getMapPreset,
  isUnlearnedRow,
  parseGridworldParams,
  runEpisodes,
  toggleCell,
  traceGreedyPolicy,
  type CellEditTool,
  type CellType,
  type EpisodeRecord,
  type GreedyPolicyTrace,
  type GridworldParams,
  type MapId,
  type PolicyStatus,
  type QRow,
  type TrainingState,
} from '../engine';

type ActiveTool = 'inspect' | 'wall' | 'trap';

interface ScopedRlState {
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: GridworldParams;
  training: TrainingState;
  selectedCell: number;
  activeTool: ActiveTool;
  mapModified: boolean;
}

const TOOL_OPTIONS: readonly { id: ActiveTool; label: string }[] = [
  { id: 'inspect', label: '셀 검사(클릭)' },
  { id: 'wall', label: '벽 토글' },
  { id: 'trap', label: '함정 토글' },
];

const RL_LOOP_STEPS: readonly string[] = [
  '에이전트',
  '행동(a)',
  '환경',
  "다음 상태(s') · 보상(r)",
  'Q-테이블 갱신',
];

const CELL_TYPE_LABEL: Record<CellType, string> = {
  start: '출발 (S)',
  goal: '목표 (G · +10)',
  trap: '함정 (T · -10)',
  wall: '벽 (이동 불가)',
  empty: '빈 칸 (-0.2/이동)',
};

const OUTCOME_LABEL: Record<'move' | 'bump' | 'goal' | 'trap', string> = {
  move: '이동',
  bump: '벽/경계 충돌',
  goal: '목표 도달',
  trap: '함정 진입',
};

function createInitialScopedState(
  resetSignal: number,
  seed: number,
  rawInitial: unknown,
): ScopedRlState {
  const params = parseGridworldParams(rawInitial);
  const grid = createMapGrid(params.mapId);
  return {
    resetSignal,
    propSeed: seed,
    effectiveSeed: seed,
    params,
    training: createTrainingState(seed, grid),
    selectedCell: findCellIndex(grid, 'start'),
    activeTool: 'inspect',
    mapModified: false,
  };
}

function toParamsRecord(params: GridworldParams): Record<string, unknown> {
  return {
    epsilon: params.epsilon,
    alpha: params.alpha,
    gamma: params.gamma,
    mapId: params.mapId,
  };
}

function describePolicyStatus(status: PolicyStatus): {
  short: string;
  badgeClass: string;
  guidance: string;
} {
  switch (status) {
    case 'goal':
      return {
        short: '목표 도달',
        badgeClass: 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
        guidance:
          '학습된 탐욕 정책(argmax Q)이 출발에서 목표까지 도달합니다. 상단 재생 버튼으로 경로를 단계별로 확인해 보세요.',
      };
    case 'trap':
      return {
        short: '함정 진입',
        badgeClass: 'border-[#111111] bg-[#e5e5e5] text-[#111111]',
        guidance:
          '현재 탐욕 정책이 함정으로 향합니다. 에피소드를 더 학습시켜 함정 주변의 Q-값을 낮춰 보세요.',
      };
    case 'cycle':
      return {
        short: '순환 감지',
        badgeClass: 'border-[#595959] bg-[#f4f4f4] text-[#111111]',
        guidance:
          '탐욕 정책이 같은 칸을 맴돌거나 벽에 막혀 있습니다. 에피소드를 추가로 실행하거나 탐험률(ε)을 높여 새 경로를 찾으세요.',
      };
    case 'unlearned':
      return {
        short: '미학습',
        badgeClass: 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)]',
        guidance:
          '아직 출발 칸의 Q-값이 모두 0입니다. +1, +10, 또는 +50 에피소드 버튼을 눌러 학습을 시작해 보세요.',
      };
    case 'max-steps':
      return {
        short: '단계 초과',
        badgeClass: 'border-[#595959] bg-[#f4f4f4] text-[#111111]',
        guidance:
          '허용된 최대 정책 단계 안에 목표에 도달하지 못했습니다. 추가 학습이 필요합니다.',
      };
  }
}

function getValueTintClass(maxQ: number, isUnlearned: boolean): string {
  if (isUnlearned || Math.abs(maxQ) < 0.001) {
    return 'border border-[var(--p-line)] bg-[#ffffff] text-[#111111]';
  }
  if (maxQ < 0) {
    return 'border border-dashed border-[#595959] bg-[#e5e5e5] text-[#111111]';
  }
  if (maxQ >= 6.5) {
    return 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
  }
  if (maxQ >= 3.5) {
    return 'border border-[#1a4be0] bg-[#c2d4ff] text-[#111111]';
  }
  if (maxQ >= 1.2) {
    return 'border border-[#7c9ef2] bg-[#dbe5ff] text-[#111111]';
  }
  return 'border border-[#a7bff5] bg-[#eef3ff] text-[#111111]';
}

function formatTerm(value: number): string {
  const fixed = value.toFixed(2);
  return value < 0 ? `(${fixed})` : fixed;
}

function computeExploreRatios(training: TrainingState): {
  totalMoves: number;
  explorePct: number;
  exploitPct: number;
} {
  const totalMoves = training.exploreMoves + training.exploitMoves;
  if (totalMoves === 0) {
    return { totalMoves: 0, explorePct: 0, exploitPct: 0 };
  }
  const explorePct = Math.round((training.exploreMoves / totalMoves) * 100);
  return { totalMoves, explorePct, exploitPct: 100 - explorePct };
}

function buildSummary(
  params: GridworldParams,
  seed: number,
  training: TrainingState,
  mapModified: boolean,
  policyTrace: GreedyPolicyTrace,
  currentStep: number,
  totalSteps: number,
): LabExperimentSummary {
  const mapPreset = getMapPreset(params.mapId);
  const statusMeta = describePolicyStatus(policyTrace.status);
  const { totalMoves, explorePct, exploitPct } = computeExploreRatios(training);
  const policyMetric =
    policyTrace.status === 'goal'
      ? `${statusMeta.short} · ${policyTrace.pathLength}칸 (누적 보상 ${formatSigned(policyTrace.totalReward, 1)})`
      : statusMeta.short;

  return {
    labTitle: '강화학습(그리드월드 & Q-러닝) 랩',
    presetLabel: '그리드월드 탐험(ε) 대 활용 & Q-테이블',
    seed,
    params: [
      {
        label: '지도',
        value: mapModified ? `${mapPreset.label} (사용자 편집)` : mapPreset.label,
      },
      { label: '탐험률 (ε)', value: params.epsilon.toFixed(2) },
      { label: '학습률 (α)', value: params.alpha.toFixed(2) },
      { label: '할인율 (γ)', value: params.gamma.toFixed(2) },
    ],
    metrics: [
      {
        label: '학습 에피소드',
        value: `${training.totalEpisodes}회 (목표 ${training.goalCount} · 함정 ${training.trapCount} · 초과 ${training.timeoutCount})`,
      },
      {
        label: '목표 도달률',
        value:
          training.totalEpisodes > 0
            ? `${training.recentSuccessRatePct}% (최근 ${Math.min(training.history.length, RECENT_SUCCESS_WINDOW)}회)`
            : '학습 전',
      },
      {
        label: '탐험 / 활용 비율',
        value:
          totalMoves > 0
            ? `${explorePct}% / ${exploitPct}% (${training.exploreMoves}/${training.exploitMoves}회)`
            : '0% / 0%',
      },
      {
        label: '최적 정책 결과',
        value: policyMetric,
      },
      {
        label: '정책 재생 단계',
        value: `${currentStep + 1} / ${totalSteps}`,
      },
    ],
    observationNote:
      training.totalEpisodes === 0
        ? `${mapPreset.label}에서 ε=${params.epsilon.toFixed(2)}, α=${params.alpha.toFixed(2)}, γ=${params.gamma.toFixed(2)} 설정으로 학습 대기 중입니다.`
        : `${mapPreset.label}(ε=${params.epsilon.toFixed(2)}, α=${params.alpha.toFixed(2)}, γ=${params.gamma.toFixed(2)})에서 ${training.totalEpisodes}회 학습 후 최근 목표 도달률은 ${training.recentSuccessRatePct}%, 탐욕 정책 상태는 '${policyMetric}'입니다.`,
    reproduceUrl: '',
  };
}

function LearningCurveChart({
  history,
  totalEpisodes,
}: {
  history: readonly EpisodeRecord[];
  totalEpisodes: number;
}) {
  const width = 640;
  const height = 210;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { rawPoints, maPoints, yMin, yMax, ticks, firstEp, lastEp, singlePt } =
    useMemo(() => {
      if (history.length === 0) {
        return {
          rawPoints: '',
          maPoints: '',
          yMin: -12,
          yMax: 12,
          ticks: [10, 0, -10],
          firstEp: 1,
          lastEp: 1,
          singlePt: null as { x: number; y: number } | null,
        };
      }
      const ma = computeMovingAverage(history, 10);
      let minVal = -10;
      let maxVal = 10;
      for (let i = 0; i < history.length; i += 1) {
        const v = history[i].totalReward;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      const lo = Math.floor((minVal - 1.5) / 2) * 2;
      const hi = Math.ceil((maxVal + 1.5) / 2) * 2;
      const span = Math.max(1, hi - lo);
      const count = history.length;
      const toX = (idx: number) =>
        count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
      const toY = (val: number) => padTop + ((hi - val) / span) * plotH;

      const rawCoords: string[] = [];
      const maCoords: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const x = toX(i).toFixed(1);
        rawCoords.push(`${x},${toY(history[i].totalReward).toFixed(1)}`);
        maCoords.push(`${x},${toY(ma[i]).toFixed(1)}`);
      }
      const tickSet = new Set<number>([hi, 10, 0, -10, lo]);
      const validTicks = [...tickSet]
        .filter((t) => t >= lo && t <= hi)
        .sort((a, b) => b - a);
      const filteredTicks: number[] = [];
      for (const t of validTicks) {
        if (
          filteredTicks.length === 0 ||
          Math.abs(toY(t) - toY(filteredTicks[filteredTicks.length - 1])) >= 22
        ) {
          filteredTicks.push(t);
        }
      }

      return {
        rawPoints: rawCoords.join(' '),
        maPoints: maCoords.join(' '),
        yMin: lo,
        yMax: hi,
        ticks: filteredTicks,
        firstEp: history[0].episode,
        lastEp: history[count - 1].episode,
        singlePt:
          count === 1 ? { x: toX(0), y: toY(history[0].totalReward) } : null,
      };
    }, [history, plotH, plotW]);

  const toY = (val: number) =>
    padTop + ((yMax - val) / Math.max(1, yMax - yMin)) * plotH;

  return (
    <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-[17px] font-medium text-[var(--p-ink)]">
          에피소드별 누적 보상 학습 곡선
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--p-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 bg-[#8c8c8c]"
            />
            에피소드 보상
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1 w-4 rounded-sm bg-[#1a4be0]"
            />
            10회 이동평균
          </span>
        </div>
      </div>

      {totalEpisodes > MAX_EPISODE_HISTORY && (
        <p className="m-0 text-[13px] text-[var(--p-muted)] tabular-nums">
          최근 {MAX_EPISODE_HISTORY}개 에피소드({firstEp}~{lastEp}회) 구간을
          표시합니다.
        </p>
      )}

      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={
            history.length === 0
              ? '아직 학습된 에피소드가 없는 빈 학습 곡선 차트'
              : `에피소드 ${firstEp}부터 ${lastEp}까지의 누적 보상 및 10회 이동평균 곡선`
          }
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[320px] select-none"
        >
          <rect
            x={padLeft}
            y={padTop}
            width={plotW}
            height={plotH}
            fill="#f9f9f9"
            stroke="#d9d9d9"
            strokeWidth={1}
          />
          {ticks.map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke={tick === 0 ? '#595959' : '#e0e0e0'}
                  strokeDasharray={tick === 0 ? '4 3' : undefined}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#595959"
                  fontSize={13}
                  fontFamily="var(--font-mono)"
                >
                  {tick > 0 ? `+${tick}` : tick}
                </text>
              </g>
            );
          })}

          {history.length === 0 ? (
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH / 2 + 5}
              textAnchor="middle"
              fill="#595959"
              fontSize={14}
            >
              +1 / +10 / +50 에피소드 버튼으로 학습을 시작하세요
            </text>
          ) : history.length === 1 && singlePt ? (
            <circle
              cx={singlePt.x}
              cy={singlePt.y}
              r={4.5}
              fill="#1a4be0"
            />
          ) : (
            <>
              <polyline
                fill="none"
                stroke="#8c8c8c"
                strokeWidth={1.3}
                strokeLinejoin="round"
                points={rawPoints}
              />
              <polyline
                fill="none"
                stroke="#1a4be0"
                strokeWidth={2.5}
                strokeLinejoin="round"
                points={maPoints}
              />
            </>
          )}

          <text
            x={padLeft}
            y={height - 10}
            textAnchor="start"
            fill="#595959"
            fontSize={13}
            fontFamily="var(--font-mono)"
          >
            {history.length > 0 ? `EP ${firstEp}` : 'EP 0'}
          </text>
          <text
            x={padLeft + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            fill="#595959"
            fontSize={13}
          >
            학습 에피소드
          </text>
          <text
            x={padLeft + plotW}
            y={height - 10}
            textAnchor="end"
            fill="#595959"
            fontSize={13}
            fontFamily="var(--font-mono)"
          >
            {history.length > 0 ? `EP ${lastEp}` : ''}
          </text>
        </svg>
      </div>
    </div>
  );
}

export default function GridworldQlearningPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedRlState>(() =>
    createInitialScopedState(resetSignal, seed, initialParams),
  );
  const [showQValues, setShowQValues] = useState(true);

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.resetSignal !== resetSignal) {
        return createInitialScopedState(resetSignal, seed, nextInitial);
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          propSeed: seed,
          effectiveSeed: seed,
          training: createTrainingState(seed, prev.training.grid),
        };
      }
      return prev;
    });
  }, [resetSignal, seed]);

  const { params, training, selectedCell, activeTool, mapModified } = state;
  const activeSeed = state.effectiveSeed;
  const isStateSynced =
    state.resetSignal === resetSignal && state.propSeed === seed;

  const policyTrace = useMemo(
    () => traceGreedyPolicy(training.grid, training.qTable),
    [training.grid, training.qTable],
  );

  const totalSteps = policyTrace.steps.length;
  const player = useStepPlayer(totalSteps, 450);
  const resetPlayer = player.reset;

  const gridSignature = useMemo(
    () => training.grid.join(','),
    [training.grid],
  );

  const playbackScopeKey = `${resetSignal}:${activeSeed}:${params.mapId}:${training.totalEpisodes}:${gridSignature}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackScopeKey, resetPlayer]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `${player.currentStep + 1} / ${player.totalSteps}`,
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
    ],
  );

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, resetSignal, state.resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Decoupled from player.currentStep, episode clicks, cell clicks, and tool switches.
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), activeSeed);
  }, [params, activeSeed, resetSignal, seed, isStateSynced]);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(
        params,
        activeSeed,
        training,
        mapModified,
        policyTrace,
        player.currentStep,
        totalSteps,
      ),
    );
  }, [
    params,
    activeSeed,
    training,
    mapModified,
    policyTrace,
    player.currentStep,
    totalSteps,
    resetSignal,
    state.resetSignal,
    seed,
    isStateSynced,
  ]);

  const handleSelectMap = useCallback((nextMapId: MapId) => {
    setState((prev) => {
      if (prev.params.mapId === nextMapId && !prev.mapModified) {
        return prev;
      }
      const nextGrid = createMapGrid(nextMapId);
      return {
        ...prev,
        params:
          prev.params.mapId === nextMapId
            ? prev.params
            : { ...prev.params, mapId: nextMapId },
        training: createTrainingState(prev.effectiveSeed, nextGrid),
        selectedCell: findCellIndex(nextGrid, 'start'),
        mapModified: false,
      };
    });
  }, []);

  const handleResetMap = useCallback(() => {
    setState((prev) => {
      const nextGrid = createMapGrid(prev.params.mapId);
      return {
        ...prev,
        training: createTrainingState(prev.effectiveSeed, nextGrid),
        selectedCell: findCellIndex(nextGrid, 'start'),
        mapModified: false,
      };
    });
  }, []);

  const handleTrain = useCallback((count: number) => {
    setState((prev) => ({
      ...prev,
      training: runEpisodes(prev.training, count, prev.params),
    }));
  }, []);

  const handleResetQ = useCallback(() => {
    setState((prev) => ({
      ...prev,
      training: createTrainingState(prev.effectiveSeed, prev.training.grid),
    }));
  }, []);

  const handleCellClick = useCallback((idx: number) => {
    setState((prev) => {
      const { row, col } = fromStateIndex(idx);
      if (prev.activeTool === 'inspect') {
        return { ...prev, selectedCell: idx };
      }
      const currentCell = prev.training.grid[idx];
      if (currentCell === 'start' || currentCell === 'goal') {
        return { ...prev, selectedCell: idx };
      }
      const editTool: CellEditTool = prev.activeTool;
      const nextGrid = toggleCell(prev.training.grid, row, col, editTool);
      const nextQ = cloneQTable(prev.training.qTable);
      nextQ[idx] = [0, 0, 0, 0];
      return {
        ...prev,
        selectedCell: idx,
        mapModified: true,
        training: {
          ...prev.training,
          grid: nextGrid,
          qTable: nextQ,
        },
      };
    });
  }, []);

  const activePolicyStep =
    policyTrace.steps[Math.min(player.currentStep, totalSteps - 1)];
  const visitedPathSet = useMemo(() => {
    const set = new Set<number>();
    const upto = Math.min(player.currentStep, totalSteps - 1);
    for (let i = 0; i <= upto; i += 1) {
      set.add(policyTrace.steps[i].state);
    }
    return set;
  }, [policyTrace.steps, player.currentStep, totalSteps]);

  const mapPreset = getMapPreset(params.mapId);
  const statusMeta = describePolicyStatus(policyTrace.status);
  const { totalMoves, explorePct, exploitPct } = computeExploreRatios(training);
  const atEpisodeCap = training.totalEpisodes >= MAX_TOTAL_EPISODES;

  const selectedPos = fromStateIndex(selectedCell);
  const selectedType = training.grid[selectedCell];
  const selectedQ: QRow = training.qTable[selectedCell];
  const selectedUnlearned = isUnlearnedRow(selectedQ);
  const selectedBestSet = useMemo(
    () => (selectedUnlearned ? new Set<number>() : new Set(getBestActions(selectedQ))),
    [selectedQ, selectedUnlearned],
  );
  const maxAbsSelectedQ = Math.max(
    1,
    Math.abs(selectedQ[0]),
    Math.abs(selectedQ[1]),
    Math.abs(selectedQ[2]),
    Math.abs(selectedQ[3]),
  );

  const lastUpdate = training.lastUpdate;
  const headingClass = presentationMode
    ? 'm-0 text-[19px] font-medium text-[var(--p-ink)]'
    : 'm-0 text-[17px] font-medium text-[var(--p-ink)]';

  return (
    <section
      data-lab-id="reinforcement-lab"
      data-preset-id={presetId}
      data-seed={activeSeed}
      aria-label="강화학습 그리드월드 및 Q-러닝 시뮬레이터"
      className="space-y-5"
    >
      {/* Compact RL Loop Strip */}
      <div
        aria-label="강화학습 상호작용 순환 구조"
        className="flex flex-wrap items-center gap-1.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--p-ink)]"
      >
        {RL_LOOP_STEPS.map((stepText, idx) => (
          <span key={stepText} className="inline-flex items-center gap-1.5">
            <span
              className={[
                'rounded-[var(--r-sm)] border px-2.5 py-1',
                idx === 4 && lastUpdate
                  ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
              ].join(' ')}
            >
              {stepText}
            </span>
            {idx < RL_LOOP_STEPS.length - 1 && (
              <span aria-hidden="true" className="text-[var(--p-muted)]">
                →
              </span>
            )}
          </span>
        ))}
      </div>

      {/* Controls Card */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        {/* Map selector & Edit tools */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="space-y-1.5 lg:col-span-6">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              격자 지도 선택
            </span>
            <div
              role="group"
              aria-label="격자 지도 선택"
              className="flex flex-wrap gap-2"
            >
              {GRID_MAPS.map((m) => {
                const active = params.mapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectMap(m.id)}
                    className={[
                      'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 lg:col-span-6">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              격자 편집 도구
            </span>
            <div className="flex flex-wrap gap-2">
              <div
                role="group"
                aria-label="격자 클릭 도구"
                className="flex flex-1 flex-wrap gap-2"
              >
                {TOOL_OPTIONS.map((tool) => {
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setState((prev) => ({ ...prev, activeTool: tool.id }))
                      }
                      className={[
                        'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                        active
                          ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                          : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                      ].join(' ')}
                    >
                      {tool.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleResetMap}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
              >
                지도 초기화
              </button>
            </div>
          </div>
        </div>

        <p className="m-0 break-words text-base text-[var(--p-muted)]">
          {mapPreset.description}
        </p>

        {/* Hyperparameter sliders */}
        <div className="grid grid-cols-1 gap-4 border-t border-[var(--p-line)] pt-3.5 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-[14px] font-medium text-[var(--p-ink)]">
            <span className="flex items-center justify-between gap-2">
              <span>탐험률 ε (무작위 비율)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                {params.epsilon.toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              aria-label="탐험률 ε"
              min={EPSILON_MIN}
              max={EPSILON_MAX}
              step={0.05}
              value={params.epsilon}
              onChange={(e) => {
                const next = clampParam(
                  Number(e.target.value),
                  EPSILON_MIN,
                  EPSILON_MAX,
                  params.epsilon,
                );
                setState((prev) => ({
                  ...prev,
                  params: { ...prev.params, epsilon: next },
                }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
            <span className="text-[13px] font-normal text-[var(--p-muted)]">
              0.00 활용 전용 · 1.00 탐험 전용
            </span>
          </label>

          <label className="flex flex-col gap-1 text-[14px] font-medium text-[var(--p-ink)]">
            <span className="flex items-center justify-between gap-2">
              <span>학습률 α (갱신 폭)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                {params.alpha.toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              aria-label="학습률 α"
              min={ALPHA_MIN}
              max={ALPHA_MAX}
              step={0.05}
              value={params.alpha}
              onChange={(e) => {
                const next = clampParam(
                  Number(e.target.value),
                  ALPHA_MIN,
                  ALPHA_MAX,
                  params.alpha,
                );
                setState((prev) => ({
                  ...prev,
                  params: { ...prev.params, alpha: next },
                }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
            <span className="text-[13px] font-normal text-[var(--p-muted)]">
              새 보상 경험을 반영하는 비중
            </span>
          </label>

          <label className="flex flex-col gap-1 text-[14px] font-medium text-[var(--p-ink)]">
            <span className="flex items-center justify-between gap-2">
              <span>할인율 γ (미래 가치)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                {params.gamma.toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              aria-label="할인율 γ"
              min={GAMMA_MIN}
              max={GAMMA_MAX}
              step={0.01}
              value={params.gamma}
              onChange={(e) => {
                const next = clampParam(
                  Number(e.target.value),
                  GAMMA_MIN,
                  GAMMA_MAX,
                  params.gamma,
                );
                setState((prev) => ({
                  ...prev,
                  params: { ...prev.params, gamma: next },
                }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
            <span className="text-[13px] font-normal text-[var(--p-muted)]">
              0.10 근시안적 · 0.99 장기 보상 중시
            </span>
          </label>
        </div>

        {/* Episode Training Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--p-line)] pt-3.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={atEpisodeCap}
              onClick={() => handleTrain(1)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-action)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] transition-colors hover:bg-[#111111] disabled:cursor-not-allowed disabled:opacity-45"
            >
              +1 에피소드
            </button>
            <button
              type="button"
              disabled={atEpisodeCap}
              onClick={() => handleTrain(10)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-action)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-action)] transition-colors hover:bg-[#dbe5ff] disabled:cursor-not-allowed disabled:opacity-45"
            >
              +10 에피소드
            </button>
            <button
              type="button"
              disabled={atEpisodeCap}
              onClick={() => handleTrain(50)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-action)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-action)] transition-colors hover:bg-[#dbe5ff] disabled:cursor-not-allowed disabled:opacity-45"
            >
              +50 에피소드
            </button>
          </div>
          <button
            type="button"
            onClick={handleResetQ}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[#111111]"
          >
            Q-테이블 초기화
          </button>
        </div>

        {atEpisodeCap && (
          <p
            role="status"
            className="m-0 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#eef3ff] px-3 py-2 text-[14px] text-[#111111]"
          >
            최대 학습 상한({MAX_TOTAL_EPISODES} 에피소드)에 도달했습니다. 다시
            실험하려면 Q-테이블 초기화를 눌러 주세요.
          </p>
        )}
      </div>

      {/* KPI Strip */}
      <div
        aria-label="학습 핵심 지표"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
          <div className="text-[13px] font-medium text-[var(--p-muted)]">
            학습 에피소드
          </div>
          <div
            data-testid="episode-count"
            className="mt-1 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]"
          >
            {training.totalEpisodes}
            <span className="ml-1 text-[14px] font-normal text-[var(--p-muted)]">
              / {MAX_TOTAL_EPISODES}
            </span>
          </div>
          <div className="mt-0.5 tabular-nums text-[13px] text-[var(--p-muted)]">
            목표 {training.goalCount} · 함정 {training.trapCount} · 초과{' '}
            {training.timeoutCount}
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
          <div className="text-[13px] font-medium text-[var(--p-muted)]">
            목표 도달률
          </div>
          <div className="mt-1 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
            {training.totalEpisodes > 0
              ? `${training.recentSuccessRatePct}%`
              : '—'}
          </div>
          <div className="mt-0.5 tabular-nums text-[13px] text-[var(--p-muted)]">
            {training.totalEpisodes > 0
              ? `최근 ${Math.min(training.history.length, RECENT_SUCCESS_WINDOW)}회 기준`
              : '에피소드 실행 전'}
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
          <div className="text-[13px] font-medium text-[var(--p-muted)]">
            탐험 / 활용 비율
          </div>
          <div className="mt-1 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
            {totalMoves > 0 ? `${explorePct}% / ${exploitPct}%` : '—'}
          </div>
          <div className="mt-0.5 tabular-nums text-[13px] text-[var(--p-muted)]">
            탐험 {training.exploreMoves} · 활용 {training.exploitMoves}
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
          <div className="text-[13px] font-medium text-[var(--p-muted)]">
            최적 경로 길이
          </div>
          <div className="mt-1 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
            {policyTrace.status === 'goal'
              ? `${policyTrace.pathLength}칸`
              : statusMeta.short}
          </div>
          <div className="mt-0.5 tabular-nums text-[13px] text-[var(--p-muted)]">
            {policyTrace.status === 'goal'
              ? `누적 보상 ${formatSigned(policyTrace.totalReward, 1)}`
              : '탐욕 정책(argmax Q)'}
          </div>
        </div>
      </div>

      {/* Main 2-column Stage: 5x5 Gridworld + Q-value / Bellman Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 5x5 Interactive Grid */}
        <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>5×5 그리드월드 · 최적 정책</h2>
            <button
              type="button"
              aria-pressed={showQValues}
              onClick={() => setShowQValues((v) => !v)}
              className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[13px] font-medium text-[var(--p-ink)] hover:border-[var(--p-accent)]"
            >
              maxQ 수치 {showQValues ? '숨기기' : '표시'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[var(--p-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-[3px] border border-[#a7bff5] bg-[#dbe5ff]"
              />
              양(+)의 maxQ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]"
              />
              높은 가치 · 목표
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-[3px] border border-dashed border-[#595959] bg-[#e5e5e5]"
              />
              음(−)의 가치 · 함정
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-full bg-[#111111]"
              />
              재생 에이전트
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div
              role="group"
              aria-label="5×5 그리드월드 격자"
              className="mx-auto grid max-w-[440px] min-w-[290px] grid-cols-5 gap-1.5 sm:gap-2"
            >
              {training.grid.map((cell, idx) => {
                const { row, col } = fromStateIndex(idx);
                const qRow = training.qTable[idx];
                const preview = getCellPolicyPreview(qRow);
                const isSelected = selectedCell === idx;
                const isAgentHere = activePolicyStep.state === idx;
                const isOnPath =
                  visitedPathSet.has(idx) &&
                  cell !== 'wall' &&
                  training.totalEpisodes > 0;

                let cellClass = getValueTintClass(
                  preview.maxQ,
                  preview.isUnlearned,
                );
                if (cell === 'wall') {
                  cellClass = 'border border-[#2b2b2b] bg-[#2b2b2b] text-[#ffffff]';
                } else if (cell === 'goal') {
                  cellClass =
                    'border-2 border-[#111111] bg-[#1a4be0] text-[#ffffff]';
                } else if (cell === 'trap') {
                  cellClass =
                    'border-2 border-dashed border-[#111111] bg-[#e5e5e5] text-[#111111]';
                }

                const ringClass = isSelected
                  ? 'ring-2 ring-[#111111] ring-offset-1'
                  : isAgentHere
                    ? 'ring-2 ring-[#1a4be0] ring-offset-1'
                    : isOnPath
                      ? 'ring-1 ring-[#1a4be0]'
                      : '';

                const labelParts = [
                  `${row + 1}행 ${col + 1}열`,
                  CELL_TYPE_LABEL[cell],
                ];
                if (cell === 'empty' || cell === 'start') {
                  labelParts.push(
                    preview.isUnlearned
                      ? '미학습'
                      : `최대 Q ${preview.maxQ.toFixed(2)}, 정책 ${ACTION_NAMES[preview.action ?? 0]}`,
                  );
                }
                if (isAgentHere) {
                  labelParts.push('에이전트 현재 위치');
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    data-cell-index={idx}
                    aria-label={labelParts.join(', ')}
                    aria-pressed={isSelected}
                    onClick={() => handleCellClick(idx)}
                    className={[
                      'relative flex min-h-[58px] min-w-[52px] flex-col items-center justify-center rounded-[var(--r-sm)] p-1 text-center transition-colors sm:min-h-[68px]',
                      cellClass,
                      ringClass,
                    ].join(' ')}
                  >
                    {isAgentHere && (
                      <span
                        aria-hidden="true"
                        className={[
                          'absolute top-1 right-1 h-2.5 w-2.5 rounded-full border',
                          cell === 'goal' || preview.maxQ >= 6.5
                            ? 'border-[#111111] bg-[#ffffff]'
                            : 'border-[#ffffff] bg-[#111111]',
                        ].join(' ')}
                      />
                    )}

                    {cell === 'wall' ? (
                      <span className="text-[13px] font-medium">벽</span>
                    ) : cell === 'goal' ? (
                      <>
                        <span className="text-[14px] font-semibold">G</span>
                        <span className="tabular-nums font-mono text-[13px]">
                          +10
                        </span>
                      </>
                    ) : cell === 'trap' ? (
                      <>
                        <span className="text-[14px] font-semibold">T</span>
                        <span className="tabular-nums font-mono text-[13px]">
                          -10
                        </span>
                      </>
                    ) : (
                      <>
                        {cell === 'start' && (
                          <span className="absolute top-1 left-1 rounded px-1 text-[13px] leading-none font-semibold">
                            S
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className={
                            presentationMode
                              ? 'text-[20px] leading-none font-semibold'
                              : 'text-[18px] leading-none font-semibold'
                          }
                        >
                          {preview.arrow}
                        </span>
                        {showQValues && (
                          <span className="mt-1 tabular-nums font-mono text-[13px] leading-none">
                            {preview.isUnlearned
                              ? '0.0'
                              : preview.maxQ.toFixed(1)}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {mapModified && (
            <p className="m-0 text-[13px] text-[var(--p-muted)]">
              지도가 수정되었습니다. 추가 에피소드를 학습하거나 Q-테이블을
              초기화해 바뀐 환경의 정책을 확인하세요. (S·G 칸은 보호됩니다.)
            </p>
          )}

          {/* Greedy policy replay status box */}
          <div
            role="status"
            aria-live="polite"
            className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-[var(--r-sm)] border px-2 py-0.5 text-[13px] font-medium ${statusMeta.badgeClass}`}
                >
                  탐욕 정책: {statusMeta.short}
                </span>
                <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                  단계 {player.currentStep + 1} / {totalSteps}
                </span>
              </div>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-ink)]">
                누적 보상 {formatSigned(activePolicyStep.cumulativeReward, 1)}
              </span>
            </div>
            <p className="m-0 break-words text-[14px] font-medium text-[var(--p-ink)]">
              {activePolicyStep.label}
            </p>
            <p className="m-0 break-words text-[13px] text-[var(--p-muted)]">
              {statusMeta.guidance}
            </p>
          </div>
        </article>

        {/* Right column: Q-value & Bellman Update Inspector */}
        <article
          aria-label="선택 셀 Q-값 및 벨만 갱신식 검사기"
          className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 lg:col-span-5"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                선택 셀 Q-값 ({selectedPos.row + 1}행 {selectedPos.col + 1}열)
              </h2>
              <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--p-ink)]">
                {CELL_TYPE_LABEL[selectedType]}
              </span>
            </div>

            {selectedType === 'wall' ||
            selectedType === 'goal' ||
            selectedType === 'trap' ? (
              <p className="m-0 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 text-base text-[var(--p-muted)]">
                {selectedType === 'wall'
                  ? '벽 칸에는 에이전트가 진입할 수 없어(충돌 보상 -0.5) 별도 Q-값을 저장하지 않습니다.'
                  : '종료 상태(목표/함정)에 도달하면 에피소드가 끝나므로 다음 상태의 최대 Q-값은 0으로 계산합니다.'}
              </p>
            ) : (
              <div className="space-y-2">
                {([0, 1, 2, 3] as const).map((a) => {
                  const val = selectedQ[a];
                  const isBest = selectedBestSet.has(a);
                  const barPct = Math.min(
                    100,
                    Math.round((Math.abs(val) / maxAbsSelectedQ) * 100),
                  );
                  return (
                    <div
                      key={a}
                      className={[
                        'rounded-[var(--r-sm)] border px-3 py-2',
                        isBest
                          ? 'border-[#1a4be0] bg-[#eef3ff]'
                          : 'border-[var(--p-line)] bg-[var(--p-surface)]',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2 text-[14px]">
                        <span className="font-medium text-[var(--p-ink)]">
                          {ACTION_ARROWS[a]} {ACTION_NAMES[a]}
                          {isBest && (
                            <span className="ml-2 rounded bg-[#1a4be0] px-1.5 py-0.5 text-[13px] text-[#ffffff]">
                              최적
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums font-mono text-[14px] font-semibold text-[var(--p-ink)]">
                          {formatSigned(val, 2)}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#e5e5e5]"
                      >
                        <div
                          className={
                            val >= 0
                              ? 'h-full bg-[#1a4be0]'
                              : 'h-full bg-[#595959]'
                          }
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Latest Bellman Update Substitution */}
          <div className="space-y-2 border-t border-[var(--p-line)] pt-3.5">
            <h3 className="m-0 text-[16px] font-medium text-[var(--p-ink)]">
              최근 벨만 갱신식 (Q-러닝)
            </h3>
            <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 py-2 font-mono text-[13px] text-[var(--p-ink)]">
              Q(s,a) ← Q + α × [r + γ × maxQ(s&apos;) − Q]
            </div>

            {lastUpdate ? (
              <div className="space-y-2 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#eef3ff] p-3 text-[14px] text-[#111111]">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[13px]">
                  <span className="tabular-nums font-medium">
                    EP {lastUpdate.episode} · 스텝 {lastUpdate.step} (
                    {lastUpdate.wasExploration ? '탐험 ε' : '활용 greedy'})
                  </span>
                  <span>{OUTCOME_LABEL[lastUpdate.outcome]}</span>
                </div>
                <div className="tabular-nums text-[13px] text-[#111111]">
                  {(() => {
                    const sPos = fromStateIndex(lastUpdate.state);
                    const nPos = fromStateIndex(lastUpdate.nextState);
                    return `상태 (${sPos.row + 1},${sPos.col + 1}) ${ACTION_ARROWS[lastUpdate.action]} → (${nPos.row + 1},${nPos.col + 1}), r = ${formatSigned(lastUpdate.reward, 1)}`;
                  })()}
                </div>
                <div className="overflow-x-auto rounded bg-[#ffffff] px-2.5 py-2 font-mono text-[13px] tabular-nums text-[#111111]">
                  {lastUpdate.oldQ.toFixed(2)} + {lastUpdate.alpha.toFixed(2)} ×
                  [{formatSigned(lastUpdate.reward, 1)} +{' '}
                  {lastUpdate.gamma.toFixed(2)} ×{' '}
                  {formatTerm(lastUpdate.maxNextQ)} −{' '}
                  {formatTerm(lastUpdate.oldQ)}] ={' '}
                  <strong className="text-[#1a4be0]">
                    {lastUpdate.newQ.toFixed(2)}
                  </strong>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[13px] tabular-nums text-[#111111]">
                  <span>TD 목표: {lastUpdate.tdTarget.toFixed(2)}</span>
                  <span>TD 오차: {formatSigned(lastUpdate.tdError, 2)}</span>
                </div>
                {lastUpdate.done && (
                  <p className="m-0 text-[13px] text-[#595959]">
                    종료 상태에 도달했으므로 maxQ(s&apos;) = 0으로 대입했습니다.
                  </p>
                )}
              </div>
            ) : (
              <p className="m-0 break-words text-base text-[var(--p-muted)]">
                에피소드를 실행하면 가장 마지막 전이에서 계산된 실제 벨만
                갱신식 대입 결과가 여기에 표시됩니다.
              </p>
            )}
          </div>
        </article>
      </div>

      {/* Learning Curve SVG */}
      <LearningCurveChart
        history={training.history}
        totalEpisodes={training.totalEpisodes}
      />

      {/* Concept Reference */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] px-4 py-2">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-medium text-[var(--p-ink)]">
          핵심 개념 정리 · 강화학습 &amp; Q-러닝
        </summary>
        <div className="space-y-2 pb-3 pt-1 text-base text-[var(--p-ink)]">
          <p className="m-0 break-words">
            <strong>강화학습</strong>은 정답 라벨 대신 에이전트가 환경에서
            행동(a)을 선택하고 보상(r)과 다음 상태(s&apos;)를 받으며 누적
            보상을 최대화하는 정책(π)을 스스로 찾는 학습 방법입니다.
          </p>
          <p className="m-0 break-words">
            <strong>Q-러닝</strong>은 각 상태-행동 쌍의 기대 보상 Q(s, a)를
            표(Q-테이블)에 기록하고, ε-greedy 전략으로 <strong>탐험</strong>(새
            경로 시도)과 <strong>활용</strong>(현재 최고 Q 선택)의 균형을
            맞추며 벨만 갱신식으로 값을 점진적으로 개선합니다.
          </p>
          <p className="m-0 text-[14px] text-[var(--p-muted)]">
            보상 규칙: 목표(G) +10 · 함정(T) -10 · 일반 이동 -0.2 · 벽/경계
            충돌 -0.5 (제자리 유지) · 에피소드당 최대 80스텝.
          </p>
        </div>
      </details>
    </section>
  );
}
