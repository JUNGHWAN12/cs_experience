import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  KNAPSACK_CAP_MAX,
  KNAPSACK_CAP_MIN,
  KNAPSACK_ITEMS,
  N_QUEENS_MAX,
  N_QUEENS_MAX_STEPS,
  N_QUEENS_MIN,
  SEARCH_COMPARISON_ROWS,
  clampInt,
  formatBound,
  parseBacktrackingBnbParams,
  traceKnapsackBnb,
  traceNQueens,
  type BacktrackingBnbParams,
  type BacktrackingProblem,
  type BnbNodeStatus,
  type BnbStep,
  type BnbTraceResult,
  type NQueensAction,
  type NQueensFindMode,
  type NQueensStep,
  type NQueensTraceResult,
} from '../engine';

interface ScopedBnbState {
  scopeKey: string;
  params: BacktrackingBnbParams;
}

const NQ_ACTION_BADGE: Record<
  NQueensAction,
  { label: string; className: string }
> = {
  try: {
    label: '후보 생성',
    className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  },
  place: {
    label: '퀸 배치',
    className: 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
  },
  conflict: {
    label: '충돌 · 가지치기',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
  backtrack: {
    label: '되돌아가기',
    className: 'border border-[#111111] bg-[#f4f4f4] text-[#111111]',
  },
  solution: {
    label: '해 발견',
    className: 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]',
  },
  done: {
    label: '탐색 완료',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
};

function getBnbNodeVisual(status: BnbNodeStatus): {
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash: string | undefined;
  ink: string;
  subInk: string;
  tag: string;
} {
  switch (status) {
    case 'best':
      return {
        fill: '#1a4be0',
        stroke: '#111111',
        strokeWidth: 1.8,
        dash: undefined,
        ink: '#ffffff',
        subInk: '#dbe5ff',
        tag: 'BEST',
      };
    case 'active':
      return {
        fill: '#dbe5ff',
        stroke: '#1a4be0',
        strokeWidth: 2.2,
        dash: undefined,
        ink: '#111111',
        subInk: '#111111',
        tag: '확장',
      };
    case 'queued':
      return {
        fill: '#e9edf7',
        stroke: '#1a4be0',
        strokeWidth: 1.2,
        dash: undefined,
        ink: '#111111',
        subInk: '#595959',
        tag: '대기',
      };
    case 'pruned-bound':
      return {
        fill: '#f4f4f4',
        stroke: '#111111',
        strokeWidth: 1.2,
        dash: '4 3',
        ink: '#595959',
        subInk: '#595959',
        tag: 'ub≤best',
      };
    case 'pruned-weight':
      return {
        fill: '#f4f4f4',
        stroke: '#595959',
        strokeWidth: 1.2,
        dash: '2 3',
        ink: '#595959',
        subInk: '#595959',
        tag: '초과',
      };
    case 'expanded':
    default:
      return {
        fill: '#ffffff',
        stroke: 'rgba(17,17,17,0.35)',
        strokeWidth: 1,
        dash: undefined,
        ink: '#111111',
        subInk: '#595959',
        tag: '',
      };
  }
}

function toParamRecord(params: BacktrackingBnbParams): Record<string, unknown> {
  if (params.findMode === 'all') {
    return {
      problem: params.problem,
      n: params.n,
      capacity: params.capacity,
      findMode: 'all',
    };
  }
  return {
    problem: params.problem,
    n: params.n,
    capacity: params.capacity,
  };
}

function buildNQueensSummary(
  params: BacktrackingBnbParams,
  seed: number,
  trace: NQueensTraceResult,
  step: NQueensStep,
): LabExperimentSummary {
  return {
    labTitle: '알고리즘 설계(백트래킹·분기한정·탐욕·DP) 랩',
    presetLabel: '백트래킹 · 분기한정법 가지치기',
    seed,
    params: [
      { label: '탐색 문제', value: 'N-퀸 백트래킹' },
      { label: '체스판 크기 n', value: `${params.n}×${params.n}` },
      {
        label: '탐색 범위',
        value: params.findMode === 'first' ? '첫 번째 해' : '전체 해',
      },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${step.stepIndex + 1} / ${trace.steps.length}`,
      },
      {
        label: '전체 탐색 상태 수',
        value: `${trace.bruteForceStates.toLocaleString()}개`,
      },
      { label: '실제 방문 노드', value: `${step.visitedNodes}개` },
      { label: '가지치기 배제 수', value: `${step.prunedNodes}회` },
      {
        label: '발견 해 / 전체 해',
        value: `${step.solutionsFound} / ${trace.totalSolutions}개`,
      },
      { label: '탐색 절감률', value: `${trace.reductionPercent.toFixed(1)}%` },
    ],
    observationNote: `${params.n}-퀸 문제에서 무차별 전체 탐색(${trace.bruteForceStates.toLocaleString()}개) 대신 제약 조건 위반을 즉시 배제해 ${trace.visitedNodes}개 후보만 검사했습니다(전체 해 ${trace.totalSolutions}개).`,
    reproduceUrl: '',
  };
}

function buildBnbSummary(
  params: BacktrackingBnbParams,
  seed: number,
  trace: BnbTraceResult,
  step: BnbStep,
): LabExperimentSummary {
  const prunedTotal = step.prunedByWeight + step.prunedByBound;
  return {
    labTitle: '알고리즘 설계(백트래킹·분기한정·탐욕·DP) 랩',
    presetLabel: '백트래킹 · 분기한정법 가지치기',
    seed,
    params: [
      { label: '탐색 문제', value: '0/1 배낭 분기한정법' },
      { label: '배낭 최대 용량', value: `${params.capacity}` },
      { label: '물건 개수', value: `${trace.items.length}개` },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${step.stepIndex + 1} / ${trace.steps.length}`,
      },
      {
        label: '전체 상태 공간 노드',
        value: `${trace.exhaustiveStates}개`,
      },
      { label: '생성 노드 수', value: `${step.visitedNodes}개` },
      {
        label: '배제된 가지 수',
        value: `${prunedTotal}개 (무게 ${step.prunedByWeight} · 상한 ${step.prunedByBound})`,
      },
      {
        label: '현재 최적 가치',
        value: `${step.bestValue} (${step.bestItems.join('+') || '없음'})`,
      },
      { label: '노드 절감률', value: `${trace.reductionPercent.toFixed(1)}%` },
    ],
    observationNote: `용량 ${params.capacity} 배낭에서 분할 상한(ub) 기반 분기한정법으로 최적 가치 ${trace.bestValue}(${trace.bestItems.join('+') || '없음'})를 찾으며, 전체 ${trace.exhaustiveStates}개 중 ${trace.visitedNodes}개 노드만 생성했습니다.`,
    reproduceUrl: '',
  };
}

export default function BacktrackingBnbPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `${presetId}:${resetSignal}`;
  const [state, setState] = useState<ScopedBnbState>(() => ({
    scopeKey: currentScopeKey,
    params: parseBacktrackingBnbParams(initialParams),
  }));

  const refs = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    refs.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    const nextInitial = refs.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey === currentScopeKey) {
        return prev;
      }
      return {
        scopeKey: currentScopeKey,
        params: parseBacktrackingBnbParams(nextInitial),
      };
    });
  }, [currentScopeKey]);

  const isSynced = state.scopeKey === currentScopeKey;
  const params = state.params;

  const nQueensTrace = useMemo(
    () =>
      params.problem === 'n-queens'
        ? traceNQueens(params.n, params.findMode)
        : null,
    [params.problem, params.n, params.findMode],
  );

  const bnbTrace = useMemo(
    () =>
      params.problem === 'knapsack-bnb'
        ? traceKnapsackBnb(params.capacity)
        : null,
    [params.problem, params.capacity],
  );

  const totalSteps =
    params.problem === 'n-queens'
      ? (nQueensTrace?.steps.length ?? 1)
      : (bnbTrace?.steps.length ?? 1);

  const player = useStepPlayer(totalSteps, 550);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.problem}:${params.n}:${params.capacity}:${params.findMode}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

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
    if (!isSynced) {
      return;
    }
    refs.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, currentScopeKey, resetSignal, isSynced]);

  useEffect(() => {
    return () => {
      refs.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    refs.current.onParamsChange(toParamRecord(state.params), seed);
  }, [state, seed, currentScopeKey, resetSignal, isSynced]);

  const safeStepIdx = Math.min(player.currentStep, Math.max(0, totalSteps - 1));
  const activeNqStep = nQueensTrace ? nQueensTrace.steps[safeStepIdx] : null;
  const activeBnbStep = bnbTrace ? bnbTrace.steps[safeStepIdx] : null;

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    if (params.problem === 'n-queens' && nQueensTrace && activeNqStep) {
      refs.current.onSummaryChange(
        buildNQueensSummary(params, seed, nQueensTrace, activeNqStep),
      );
    } else if (params.problem === 'knapsack-bnb' && bnbTrace && activeBnbStep) {
      refs.current.onSummaryChange(
        buildBnbSummary(params, seed, bnbTrace, activeBnbStep),
      );
    }
  }, [
    params,
    seed,
    nQueensTrace,
    activeNqStep,
    bnbTrace,
    activeBnbStep,
    currentScopeKey,
    resetSignal,
    isSynced,
  ]);

  const bestPathIds = useMemo(() => {
    const ids = new Set<number>();
    if (!activeBnbStep) {
      return ids;
    }
    const map = new Map(activeBnbStep.nodes.map((node) => [node.id, node]));
    let cur: number | null = activeBnbStep.bestNodeId;
    while (cur !== null) {
      ids.add(cur);
      cur = map.get(cur)?.parentId ?? null;
    }
    return ids;
  }, [activeBnbStep]);

  const handleProblemChange = (nextProblem: BacktrackingProblem) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, problem: nextProblem },
    }));
  };

  const handleNChange = (rawValue: number) => {
    setState((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        n: clampInt(rawValue, N_QUEENS_MIN, N_QUEENS_MAX, prev.params.n),
      },
    }));
  };

  const handleFindModeChange = (nextMode: NQueensFindMode) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, findMode: nextMode },
    }));
  };

  const handleCapacityChange = (rawValue: number) => {
    setState((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        capacity: clampInt(
          rawValue,
          KNAPSACK_CAP_MIN,
          KNAPSACK_CAP_MAX,
          prev.params.capacity,
        ),
      },
    }));
  };

  const proseSize = presentationMode ? 'text-lg' : 'text-base';

  return (
    <section
      data-lab-id="paradigm-algo-lab"
      data-preset-id="backtracking-bnb"
      className="space-y-5"
    >
      {/* Controls */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="대표 예제 선택"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={params.problem === 'n-queens'}
              onClick={() => handleProblemChange('n-queens')}
              className={
                params.problem === 'n-queens'
                  ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 text-[14px] font-medium text-[#ffffff]'
                  : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-4 text-[14px] font-medium text-[#111111]'
              }
            >
              N-퀸 백트래킹
            </button>
            <button
              type="button"
              aria-pressed={params.problem === 'knapsack-bnb'}
              onClick={() => handleProblemChange('knapsack-bnb')}
              className={
                params.problem === 'knapsack-bnb'
                  ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 text-[14px] font-medium text-[#ffffff]'
                  : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-4 text-[14px] font-medium text-[#111111]'
              }
            >
              0/1 배낭 분기한정법 (B&amp;B)
            </button>
          </div>

          {params.problem === 'n-queens' && (
            <div
              role="group"
              aria-label="N-퀸 탐색 범위"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={params.findMode === 'first'}
                onClick={() => handleFindModeChange('first')}
                className={
                  params.findMode === 'first'
                    ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#111111] bg-[#111111] px-3 text-[13px] font-medium text-[#ffffff]'
                    : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111]'
                }
              >
                첫 번째 해
              </button>
              <button
                type="button"
                aria-pressed={params.findMode === 'all'}
                onClick={() => handleFindModeChange('all')}
                className={
                  params.findMode === 'all'
                    ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#111111] bg-[#111111] px-3 text-[13px] font-medium text-[#ffffff]'
                    : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111]'
                }
              >
                전체 해 탐색
              </button>
            </div>
          )}
        </div>

        {params.problem === 'n-queens' ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="nq-size-slider"
                className="text-[14px] font-medium text-[#111111]"
              >
                체스판 크기 n
              </label>
              <span className="tabular-nums text-[14px] font-medium text-[#1a4be0]">
                {params.n}×{params.n} (전체 해 {nQueensTrace?.totalSolutions}개)
              </span>
            </div>
            <input
              id="nq-size-slider"
              type="range"
              min={N_QUEENS_MIN}
              max={N_QUEENS_MAX}
              step={1}
              value={params.n}
              onChange={(e) => handleNChange(Number(e.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            {nQueensTrace?.truncated && (
              <p className="text-[13px] text-[#595959] break-words">
                빠른 재생을 위해 중간 단계는 최대 {N_QUEENS_MAX_STEPS}단계까지
                기록하고, 전체 방문·배제 수치와 최종 해는 정확히 집계합니다.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="bnb-cap-slider"
                className="text-[14px] font-medium text-[#111111]"
              >
                배낭 최대 용량 W
              </label>
              <span className="tabular-nums text-[14px] font-medium text-[#1a4be0]">
                W = {params.capacity} (물건 5개 · 가치 밀도 내림차순)
              </span>
            </div>
            <input
              id="bnb-cap-slider"
              type="range"
              min={KNAPSACK_CAP_MIN}
              max={KNAPSACK_CAP_MAX}
              step={1}
              value={params.capacity}
              onChange={(e) => handleCapacityChange(Number(e.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
          </div>
        )}
      </div>

      {/* KPI Strip */}
      {params.problem === 'n-queens' && nQueensTrace && activeNqStep && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">전체 탐색(무차별)</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#111111]">
              {nQueensTrace.bruteForceStates.toLocaleString()}개
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              nⁿ 배치 (순열 n! = {nQueensTrace.permutationStates.toLocaleString()})
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">실제 방문 노드</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#1a4be0]">
              {activeNqStep.visitedNodes.toLocaleString()}개
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              완료 기준 {nQueensTrace.visitedNodes.toLocaleString()}개
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">가지치기 배제 수</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#111111]">
              {activeNqStep.prunedNodes.toLocaleString()}회
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              완료 기준 {nQueensTrace.prunedNodes.toLocaleString()}회
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
            <div className="text-[13px] text-[#111111]">탐색 절감률</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#1a4be0]">
              {nQueensTrace.reductionPercent.toFixed(1)}%
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              발견 해 {activeNqStep.solutionsFound} / {nQueensTrace.totalSolutions}개
            </div>
          </div>
        </div>
      )}

      {params.problem === 'knapsack-bnb' && bnbTrace && activeBnbStep && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">전체 탐색(무차별)</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#111111]">
              {bnbTrace.exhaustiveStates}노드
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              2⁶−1 (단말 2⁵ = {bnbTrace.exhaustiveLeaves}개)
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">실제 방문 노드</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#1a4be0]">
              {activeBnbStep.visitedNodes}노드
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              완료 기준 {bnbTrace.visitedNodes}노드
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5">
            <div className="text-[13px] text-[#595959]">가지치기 배제 수</div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#111111]">
              {activeBnbStep.prunedByWeight + activeBnbStep.prunedByBound}개
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              무게 {activeBnbStep.prunedByWeight} · 상한{' '}
              {activeBnbStep.prunedByBound}
            </div>
          </div>
          <div className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
            <div className="text-[13px] text-[#111111]">
              최적 가치 (절감 {bnbTrace.reductionPercent.toFixed(1)}%)
            </div>
            <div className="mt-1 tabular-nums text-xl font-medium text-[#1a4be0]">
              {activeBnbStep.bestValue}
            </div>
            <div className="mt-0.5 tabular-nums text-[13px] text-[#595959]">
              조합: {activeBnbStep.bestItems.join(' + ') || '없음'} (w=
              {activeBnbStep.bestWeight}/{bnbTrace.capacity})
            </div>
          </div>
        </div>
      )}

      {/* Step Narration */}
      {params.problem === 'n-queens' && nQueensTrace && activeNqStep && (
        <div className="space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${NQ_ACTION_BADGE[activeNqStep.action].className}`}
            >
              {NQ_ACTION_BADGE[activeNqStep.action].label}
            </span>
            <span className="tabular-nums text-[13px] text-[#595959]">
              단계 {activeNqStep.stepIndex + 1} / {nQueensTrace.steps.length}
            </span>
          </div>
          <p className={`${proseSize} break-words text-[#111111]`}>
            {activeNqStep.message}
          </p>
        </div>
      )}

      {params.problem === 'knapsack-bnb' && bnbTrace && activeBnbStep && (
        <div className="space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                activeBnbStep.stepIndex === bnbTrace.steps.length - 1
                  ? 'inline-flex items-center rounded-[var(--r-sm)] border border-[#111111] bg-[#111111] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]'
                  : 'inline-flex items-center rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#dbe5ff] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]'
              }
            >
              {activeBnbStep.stepIndex === 0
                ? '초기화'
                : activeBnbStep.stepIndex === bnbTrace.steps.length - 1
                  ? '최적해 확정'
                  : `노드 #${activeBnbStep.activeNodeId} 평가`}
            </span>
            <span className="tabular-nums text-[13px] text-[#595959]">
              단계 {activeBnbStep.stepIndex + 1} / {bnbTrace.steps.length}
            </span>
          </div>
          <p className={`${proseSize} break-words text-[#111111]`}>
            {activeBnbStep.message}
          </p>
        </div>
      )}

      {/* Main Visualization: N-Queens */}
      {params.problem === 'n-queens' && nQueensTrace && activeNqStep && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
            <NQueensBoardSvg n={nQueensTrace.n} step={activeNqStep} />
          </div>

          <div className="space-y-3 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
            <h3 className="text-base font-medium text-[#111111]">
              현재 상태 벡터 (행 → 배치 열)
            </h3>
            <div className="flex flex-wrap gap-2">
              {activeNqStep.board.map((col, row) => {
                const isTryingRow = activeNqStep.tryRow === row;
                return (
                  <div
                    key={row}
                    className={
                      col >= 0
                        ? 'rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2 text-[13px] tabular-nums text-[#111111]'
                        : isTryingRow
                          ? 'rounded-[var(--r-sm)] border border-[#111111] bg-[#ffffff] px-3 py-2 text-[13px] tabular-nums text-[#111111]'
                          : 'rounded-[var(--r-sm)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2 text-[13px] tabular-nums text-[#595959]'
                    }
                  >
                    {row + 1}행: {col >= 0 ? `${col + 1}열` : '미배치'}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-[13px] text-[#595959]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]" />
                배치된 퀸 (Q)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 border border-dashed border-[#111111] bg-[#e9edf7]" />
                충돌 후보 (× · 가지치기)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 border border-[#1a4be0] bg-[#dbe5ff]" />
                검사/해 강조 칸
              </span>
            </div>

            <div className="space-y-1.5 border-t border-[rgba(17,17,17,0.12)] pt-3">
              <div className="text-[14px] font-medium text-[#111111]">
                핵심 원리: 경우 생성과 상태 공간 배제(가지치기)
              </div>
              <p className={`${proseSize} break-words text-[#595959]`}>
                각 행에 퀸을 하나씩 놓으며 경우를 생성하되, 같은 열이나
                대각선에서 이미 놓인 퀸과 충돌하면 그 아래 하위 트리 전체를
                탐색하지 않고 즉시 되돌아갑니다(백트래킹).
              </p>
              <p className="tabular-nums text-[13px] text-[#595959]">
                참고 · N-퀸 전체 해 개수: n=4 → 2개, n=5 → 10개, n=6 → 4개 (첫
                번째 해: [
                {nQueensTrace.firstSolution.map((c) => c + 1).join(', ')}])
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Visualization: Knapsack B&B */}
      {params.problem === 'knapsack-bnb' && bnbTrace && activeBnbStep && (
        <div className="space-y-4">
          {/* Item Table */}
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
            <table className="w-full min-w-[440px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                  <th className="px-3.5 py-2.5">물건</th>
                  <th className="px-3.5 py-2.5">품목</th>
                  <th className="px-3.5 py-2.5 text-right">무게 (w)</th>
                  <th className="px-3.5 py-2.5 text-right">가치 (v)</th>
                  <th className="px-3.5 py-2.5 text-right">가치 밀도 (v/w)</th>
                  <th className="px-3.5 py-2.5 text-center">현재 최적</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px] tabular-nums">
                {KNAPSACK_ITEMS.map((item) => {
                  const chosen = activeBnbStep.bestItems.includes(item.name);
                  return (
                    <tr
                      key={item.id}
                      className={chosen ? 'bg-[#e9edf7]' : 'bg-[#ffffff]'}
                    >
                      <td className="px-3.5 py-2 font-medium text-[#111111]">
                        {item.name}
                      </td>
                      <td className="px-3.5 py-2 text-[#111111]">
                        {item.label}
                      </td>
                      <td className="px-3.5 py-2 text-right text-[#111111]">
                        {item.weight}
                      </td>
                      <td className="px-3.5 py-2 text-right text-[#111111]">
                        {item.value}
                      </td>
                      <td className="px-3.5 py-2 text-right font-medium text-[#1a4be0]">
                        {item.ratio.toFixed(1)}
                      </td>
                      <td className="px-3.5 py-2 text-center text-[13px]">
                        {chosen ? (
                          <span className="inline-block rounded-[var(--r-sm)] bg-[#1a4be0] px-2 py-0.5 font-medium text-[#ffffff]">
                            선택
                          </span>
                        ) : (
                          <span className="text-[#595959]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* State Space Tree SVG */}
          <div className="space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-medium text-[#111111]">
                상태 공간 트리 (최상 우선 분기한정법 · 상한 ub)
              </h3>
              <span className="text-[13px] text-[#595959]">
                상한 ub = 현재 가치 + 남은 용량 분할 배낭 최대 가치
              </span>
            </div>

            <div className="overflow-x-auto pb-1">
              <svg
                role="img"
                aria-label={`용량 ${bnbTrace.capacity} 0/1 배낭 분기한정법 상태 공간 트리, 생성 노드 ${activeBnbStep.visitedNodes}개, 현재 최적 가치 ${activeBnbStep.bestValue}`}
                viewBox={`0 0 ${bnbTrace.layout.width} ${bnbTrace.layout.height}`}
                style={{ minWidth: `${bnbTrace.layout.width}px` }}
                className="block h-auto w-full"
              >
                {/* Edges */}
                {activeBnbStep.nodes.map((node) => {
                  if (node.parentId === null) {
                    return null;
                  }
                  const parent = activeBnbStep.nodes.find(
                    (candidate) => candidate.id === node.parentId,
                  );
                  if (!parent) {
                    return null;
                  }
                  const onBestPath =
                    bestPathIds.has(parent.id) && bestPathIds.has(node.id);
                  const isPruned =
                    node.status === 'pruned-bound' ||
                    node.status === 'pruned-weight';
                  const midX = (parent.x + node.x) / 2;
                  const midY = (parent.y + 27 + (node.y - 27)) / 2;
                  const edgeLabel =
                    node.decision === 'take'
                      ? `+${node.itemName}`
                      : `-${node.itemName}`;

                  return (
                    <g key={`edge-${node.id}`}>
                      <line
                        x1={parent.x}
                        y1={parent.y + 27}
                        x2={node.x}
                        y2={node.y - 27}
                        stroke={
                          onBestPath
                            ? '#1a4be0'
                            : isPruned
                              ? '#595959'
                              : 'rgba(17,17,17,0.28)'
                        }
                        strokeWidth={onBestPath ? 2.5 : 1.2}
                        strokeDasharray={isPruned ? '4 3' : undefined}
                      />
                      <rect
                        x={midX - 14}
                        y={midY - 8}
                        width={28}
                        height={16}
                        rx={4}
                        fill="#ffffff"
                      />
                      <text
                        x={midX}
                        y={midY + 4}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={onBestPath ? 700 : 500}
                        fill={onBestPath ? '#1a4be0' : '#595959'}
                      >
                        {edgeLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Nodes */}
                {activeBnbStep.nodes.map((node) => {
                  const visual = getBnbNodeVisual(node.status);
                  const title =
                    node.decision === 'root'
                      ? '#0 루트'
                      : `#${node.id} ${node.decision === 'take' ? '+' : '-'}${node.itemName}`;
                  const ubLine =
                    node.status === 'pruned-weight'
                      ? '무게 초과'
                      : `ub=${formatBound(node.upperBound)}`;

                  return (
                    <g key={`node-${node.id}`}>
                      <rect
                        x={node.x - 48}
                        y={node.y - 27}
                        width={96}
                        height={54}
                        rx={8}
                        fill={visual.fill}
                        stroke={visual.stroke}
                        strokeWidth={visual.strokeWidth}
                        strokeDasharray={visual.dash}
                      />
                      <text
                        x={node.x}
                        y={node.y - 10}
                        textAnchor="middle"
                        fontSize={10.5}
                        fontWeight={600}
                        fill={visual.ink}
                      >
                        {title}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + 5}
                        textAnchor="middle"
                        fontSize={10}
                        fill={visual.subInk}
                      >
                        w={node.weight} · v={node.value}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + 19}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={600}
                        fill={visual.ink}
                      >
                        {ubLine}
                      </text>
                      {visual.tag !== '' && (
                        <g>
                          <rect
                            x={node.x + 12}
                            y={node.y - 36}
                            width={42}
                            height={15}
                            rx={4}
                            fill={
                              node.status === 'best' ? '#111111' : '#e9edf7'
                            }
                            stroke={
                              node.status === 'pruned-bound' ||
                              node.status === 'pruned-weight'
                                ? '#111111'
                                : '#1a4be0'
                            }
                            strokeWidth={0.8}
                          />
                          <text
                            x={node.x + 33}
                            y={node.y - 25}
                            textAnchor="middle"
                            fontSize={8.5}
                            fontWeight={600}
                            fill={
                              node.status === 'best' ? '#ffffff' : '#111111'
                            }
                          >
                            {visual.tag}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[rgba(17,17,17,0.12)] pt-2.5 text-[13px] text-[#595959]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] bg-[#1a4be0]" />
                최적 경로/해 (BEST)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#dbe5ff]" />
                현재 확장 노드
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#e9edf7]" />
                우선순위 큐 대기
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[2px] border border-dashed border-[#111111] bg-[#f4f4f4]" />
                가지치기 (ub ≤ best / 초과 무게)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Paradigm Comparison Table */}
      <div className="space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
        <h3 className="text-base font-medium text-[#111111]">
          탐색 기반 알고리즘 비교: 전체 탐색 vs 백트래킹 vs 분기한정법
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                <th className="px-3 py-2.5">알고리즘</th>
                <th className="px-3 py-2.5">탐색 목표</th>
                <th className="px-3 py-2.5">가지치기 기준</th>
                <th className="px-3 py-2.5">탐색 순서</th>
                <th className="px-3 py-2.5">대표 예제</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px]">
              {SEARCH_COMPARISON_ROWS.map((row) => {
                const isActive =
                  (params.problem === 'n-queens' &&
                    row.method.includes('백트래킹')) ||
                  (params.problem === 'knapsack-bnb' &&
                    row.method.includes('분기한정법'));
                return (
                  <tr
                    key={row.method}
                    className={isActive ? 'bg-[#e9edf7]' : 'bg-[#ffffff]'}
                  >
                    <td className="px-3 py-2.5 font-medium text-[#111111]">
                      {row.method}
                    </td>
                    <td className="px-3 py-2.5 text-[#111111]">
                      {row.searchGoal}
                    </td>
                    <td className="px-3 py-2.5 text-[#111111]">
                      {row.pruningRule}
                    </td>
                    <td className="px-3 py-2.5 text-[#595959]">{row.order}</td>
                    <td className="px-3 py-2.5 text-[#595959]">
                      {row.example}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function NQueensBoardSvg({ n, step }: { n: number; step: NQueensStep }) {
  const pad = 28;
  const boardPx = 288;
  const cell = boardPx / n;
  const total = pad + boardPx + 10;
  const isSolvedStep = step.action === 'solution' || step.action === 'done';

  const centerOf = (r: number, c: number) => ({
    x: pad + c * cell + cell / 2,
    y: pad + r * cell + cell / 2,
  });

  return (
    <svg
      role="img"
      aria-label={`${n}×${n} N-퀸 체스판, 현재 ${step.board.filter((c) => c >= 0).length}개 퀸 배치, ${NQ_ACTION_BADGE[step.action].label}`}
      viewBox={`0 0 ${total} ${total}`}
      className="mx-auto block h-auto w-full max-w-[326px]"
    >
      {/* Column & Row indices */}
      {Array.from({ length: n }, (_, i) => (
        <g key={`label-${i}`}>
          <text
            x={pad + i * cell + cell / 2}
            y={18}
            textAnchor="middle"
            fontSize={12}
            fontWeight={500}
            fill="#595959"
          >
            {i + 1}
          </text>
          <text
            x={14}
            y={pad + i * cell + cell / 2 + 4}
            textAnchor="middle"
            fontSize={12}
            fontWeight={500}
            fill="#595959"
          >
            {i + 1}
          </text>
        </g>
      ))}

      {/* Board cells */}
      {Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (_, c) => {
          const isDarkTile = (r + c) % 2 === 1;
          const isCandidate = step.tryRow === r && step.tryCol === c;
          const isConflictSource = step.conflictCoords.some(
            ([cr, cc]) => cr === r && cc === c,
          );
          let fill = isDarkTile ? '#f4f4f4' : '#ffffff';
          if (isCandidate && step.action === 'conflict') {
            fill = '#e9edf7';
          } else if (isCandidate && (step.action === 'try' || step.action === 'place')) {
            fill = '#dbe5ff';
          } else if (isCandidate && step.action === 'backtrack') {
            fill = '#e9edf7';
          } else if (isConflictSource) {
            fill = '#dbe5ff';
          } else if (isSolvedStep && step.board[r] === c) {
            fill = '#e9edf7';
          }

          return (
            <rect
              key={`cell-${r}-${c}`}
              x={pad + c * cell}
              y={pad + r * cell}
              width={cell}
              height={cell}
              fill={fill}
              stroke="rgba(17,17,17,0.16)"
              strokeWidth={1}
            />
          );
        }),
      )}

      {/* Outer board frame */}
      <rect
        x={pad}
        y={pad}
        width={boardPx}
        height={boardPx}
        fill="none"
        stroke="#111111"
        strokeWidth={1.5}
      />

      {/* Dashed conflict rays */}
      {step.action === 'conflict' &&
        step.tryRow !== null &&
        step.tryCol !== null &&
        step.conflictCoords.map(([cr, cc]) => {
          const from = centerOf(cr, cc);
          const to = centerOf(step.tryRow!, step.tryCol!);
          return (
            <line
              key={`ray-${cr}-${cc}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="#111111"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          );
        })}

      {/* Placed queens */}
      {step.board.map((col, row) => {
        if (col < 0) {
          return null;
        }
        const { x, y } = centerOf(row, col);
        const radius = cell * 0.34;
        return (
          <g key={`queen-${row}`}>
            <circle
              cx={x}
              cy={y}
              r={radius}
              fill="#1a4be0"
              stroke={isSolvedStep ? '#111111' : '#ffffff'}
              strokeWidth={isSolvedStep ? 2 : 1.5}
            />
            <text
              x={x}
              y={y + radius * 0.36}
              textAnchor="middle"
              fontSize={Math.max(13, Math.round(cell * 0.36))}
              fontWeight={700}
              fill="#ffffff"
            >
              Q
            </text>
          </g>
        );
      })}

      {/* Candidate overlays */}
      {step.tryRow !== null &&
        step.tryCol !== null &&
        step.action === 'conflict' && (() => {
          const { x, y } = centerOf(step.tryRow, step.tryCol);
          const d = cell * 0.22;
          return (
            <g>
              <rect
                x={pad + step.tryCol * cell + 3}
                y={pad + step.tryRow * cell + 3}
                width={cell - 6}
                height={cell - 6}
                fill="none"
                stroke="#111111"
                strokeWidth={1.8}
                strokeDasharray="4 3"
              />
              <line
                x1={x - d}
                y1={y - d}
                x2={x + d}
                y2={y + d}
                stroke="#111111"
                strokeWidth={2.5}
              />
              <line
                x1={x + d}
                y1={y - d}
                x2={x - d}
                y2={y + d}
                stroke="#111111"
                strokeWidth={2.5}
              />
            </g>
          );
        })()}

      {step.tryRow !== null &&
        step.tryCol !== null &&
        step.action === 'try' && (
          <rect
            x={pad + step.tryCol * cell + 3}
            y={pad + step.tryRow * cell + 3}
            width={cell - 6}
            height={cell - 6}
            fill="none"
            stroke="#1a4be0"
            strokeWidth={2}
            strokeDasharray="4 3"
          />
        )}

      {step.tryRow !== null &&
        step.tryCol !== null &&
        step.action === 'backtrack' && (() => {
          const { x, y } = centerOf(step.tryRow, step.tryCol);
          return (
            <g>
              <rect
                x={pad + step.tryCol * cell + 3}
                y={pad + step.tryRow * cell + 3}
                width={cell - 6}
                height={cell - 6}
                fill="none"
                stroke="#595959"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
              <text
                x={x}
                y={y + 6}
                textAnchor="middle"
                fontSize={18}
                fontWeight={700}
                fill="#111111"
              >
                ↩
              </text>
            </g>
          );
        })()}
    </svg>
  );
}
