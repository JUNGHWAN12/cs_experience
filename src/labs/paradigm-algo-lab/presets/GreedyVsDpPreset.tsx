import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  COIN_AMOUNT_MAX,
  COIN_AMOUNT_MIN,
  COIN_SETS,
  DP_VS_DC_ROWS,
  KNAPSACK_CAP_MAX,
  KNAPSACK_CAP_MIN,
  MEMO_VS_TAB_ROWS,
  clampInt,
  formatBound,
  parseGreedyVsDpParams,
  traceCoinChangeComparison,
  traceKnapsackDpComparison,
  type CoinChangeTraceResult,
  type CoinDpAction,
  type CoinDpStep,
  type CoinSetId,
  type GreedyDpProblem,
  type GreedyVsDpParams,
  type KnapsackDpDecision,
  type KnapsackDpStep,
  type KnapsackDpTraceResult,
} from '../engine';

interface ScopedGreedyDpState {
  scopeKey: string;
  params: GreedyVsDpParams;
}

const COIN_BADGE: Record<CoinDpAction, { label: string; className: string }> = {
  init: {
    label: '기저 초기화',
    className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  },
  compare: {
    label: '후보 유지',
    className: 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]',
  },
  update: {
    label: '최솟값 갱신',
    className: 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
  },
  done: {
    label: '역추적 완료',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
};

const KS_BADGE: Record<
  KnapsackDpDecision,
  { label: string; className: string }
> = {
  init: {
    label: '기저 초기화',
    className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  },
  'skip-heavy': {
    label: '용량 초과 (제외)',
    className: 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#595959]',
  },
  skip: {
    label: '제외 유지',
    className: 'border border-[#111111] bg-[#ffffff] text-[#111111]',
  },
  take: {
    label: '담기 선택',
    className: 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
  },
  done: {
    label: '최적해 확정',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
};

function toParamRecord(params: GreedyVsDpParams): Record<string, unknown> {
  return {
    problem: params.problem,
    amount: params.amount,
    coinSet: params.coinSet,
    capacity: params.capacity,
  };
}

function buildCoinSummary(
  params: GreedyVsDpParams,
  seed: number,
  trace: CoinChangeTraceResult,
  step: CoinDpStep,
): LabExperimentSummary {
  const greedyLabel = trace.greedy.possible
    ? `${trace.greedy.count}개 (${trace.greedy.coins.join('+')})`
    : '불가';
  const dpLabel = trace.dpOptimal.possible
    ? `${trace.dpOptimal.count}개 (${trace.dpOptimal.coins.join('+')})`
    : '불가';

  return {
    labTitle: '알고리즘 설계(백트래킹·분기한정·탐욕·DP) 랩',
    presetLabel: '탐욕법 반례 대 동적계획법(DP)',
    seed,
    params: [
      { label: '비교 문제', value: '거스름돈 (기본 예제)' },
      { label: '동전 구성', value: COIN_SETS[params.coinSet].label },
      { label: '목표 금액', value: `${params.amount}원` },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${step.stepIndex + 1} / ${trace.steps.length}`,
      },
      { label: '탐욕법 결과', value: greedyLabel },
      { label: 'DP 최적 결과', value: dpLabel },
      {
        label: '탐욕 최적 여부',
        value: trace.isGreedyOptimal ? '최적 일치' : '반례 발생',
      },
    ],
    observationNote: trace.isGreedyOptimal
      ? `${COIN_SETS[params.coinSet].shortLabel}로 ${params.amount}원을 거슬러 줄 때 탐욕과 DP 모두 ${dpLabel}로 동일합니다.`
      : `${COIN_SETS[params.coinSet].shortLabel}로 ${params.amount}원을 만들 때 탐욕(${greedyLabel})은 최적을 놓쳤지만 DP는 ${dpLabel}를 찾았습니다.`,
    reproduceUrl: '',
  };
}

function buildKnapsackDpSummary(
  params: GreedyVsDpParams,
  seed: number,
  trace: KnapsackDpTraceResult,
  step: KnapsackDpStep,
): LabExperimentSummary {
  return {
    labTitle: '알고리즘 설계(백트래킹·분기한정·탐욕·DP) 랩',
    presetLabel: '탐욕법 반례 대 동적계획법(DP)',
    seed,
    params: [
      { label: '비교 문제', value: '0/1 배낭 (심화 예제)' },
      { label: '배낭 최대 용량', value: `${params.capacity}` },
      { label: '물건 개수', value: `${trace.items.length}개` },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${step.stepIndex + 1} / ${trace.steps.length}`,
      },
      {
        label: '탐욕법(0/1) 가치',
        value: `${trace.greedyValue} (${trace.greedyItems.join('+') || '없음'})`,
      },
      {
        label: '2D DP 최적 가치',
        value: `${trace.dpValue} (${trace.dpItems.join('+') || '없음'})`,
      },
      {
        label: '분할 배낭 상한',
        value: formatBound(trace.fractionalValue),
      },
      {
        label: '탐욕 최적 여부',
        value: trace.isGreedyOptimal ? '최적 일치' : '반례 발생',
      },
    ],
    observationNote: trace.isGreedyOptimal
      ? `용량 ${params.capacity} 배낭에서 가치 밀도 탐욕과 2D DP 모두 가치 ${trace.dpValue}를 달성했습니다.`
      : `용량 ${params.capacity} 배낭에서 0/1 탐욕은 가치 ${trace.greedyValue}에 그쳤지만, 2D DP는 가치 ${trace.dpValue}(+${trace.dpValue - trace.greedyValue})의 최적 조합을 찾았습니다.`,
    reproduceUrl: '',
  };
}

export default function GreedyVsDpPreset({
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
  const [state, setState] = useState<ScopedGreedyDpState>(() => ({
    scopeKey: currentScopeKey,
    params: parseGreedyVsDpParams(initialParams),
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
        params: parseGreedyVsDpParams(nextInitial),
      };
    });
  }, [currentScopeKey]);

  const isSynced = state.scopeKey === currentScopeKey;
  const params = state.params;

  const coinTrace = useMemo(
    () =>
      params.problem === 'coin-change'
        ? traceCoinChangeComparison(params.amount, params.coinSet)
        : null,
    [params.problem, params.amount, params.coinSet],
  );

  const ksTrace = useMemo(
    () =>
      params.problem === 'knapsack-dp'
        ? traceKnapsackDpComparison(params.capacity)
        : null,
    [params.problem, params.capacity],
  );

  const totalSteps =
    params.problem === 'coin-change'
      ? (coinTrace?.steps.length ?? 1)
      : (ksTrace?.steps.length ?? 1);

  const player = useStepPlayer(totalSteps, 450);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.problem}:${params.amount}:${params.coinSet}:${params.capacity}`;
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
  const activeCoinStep = coinTrace ? coinTrace.steps[safeStepIdx] : null;
  const activeKsStep = ksTrace ? ksTrace.steps[safeStepIdx] : null;

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    if (params.problem === 'coin-change' && coinTrace && activeCoinStep) {
      refs.current.onSummaryChange(
        buildCoinSummary(params, seed, coinTrace, activeCoinStep),
      );
    } else if (params.problem === 'knapsack-dp' && ksTrace && activeKsStep) {
      refs.current.onSummaryChange(
        buildKnapsackDpSummary(params, seed, ksTrace, activeKsStep),
      );
    }
  }, [
    params,
    seed,
    coinTrace,
    activeCoinStep,
    ksTrace,
    activeKsStep,
    currentScopeKey,
    resetSignal,
    isSynced,
  ]);

  const ksBacktrackSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeKsStep) {
      return set;
    }
    for (const [r, c] of activeKsStep.backtrackPath) {
      set.add(`${r}:${c}`);
    }
    return set;
  }, [activeKsStep]);

  const handleProblemChange = (nextProblem: GreedyDpProblem) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, problem: nextProblem },
    }));
  };

  const handleCoinSetChange = (nextSet: CoinSetId) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, coinSet: nextSet },
    }));
  };

  const handleAmountChange = (rawValue: number) => {
    setState((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        amount: clampInt(
          rawValue,
          COIN_AMOUNT_MIN,
          COIN_AMOUNT_MAX,
          prev.params.amount,
        ),
      },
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
  const coinMaxVal = useMemo(() => {
    if (!activeCoinStep) {
      return 1;
    }
    let m = 1;
    for (const v of activeCoinStep.dp) {
      if (v !== null && v > m) {
        m = v;
      }
    }
    return m;
  }, [activeCoinStep]);

  return (
    <section
      data-lab-id="paradigm-algo-lab"
      data-preset-id="greedy-vs-dp"
      className="space-y-5"
    >
      {/* Controls */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="비교 문제 선택"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={params.problem === 'coin-change'}
              onClick={() => handleProblemChange('coin-change')}
              className={
                params.problem === 'coin-change'
                  ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 text-[14px] font-medium text-[#ffffff]'
                  : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-4 text-[14px] font-medium text-[#111111]'
              }
            >
              거스름돈 (탐욕 반례 대 DP)
            </button>
            <button
              type="button"
              aria-pressed={params.problem === 'knapsack-dp'}
              onClick={() => handleProblemChange('knapsack-dp')}
              className={
                params.problem === 'knapsack-dp'
                  ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 text-[14px] font-medium text-[#ffffff]'
                  : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-4 text-[14px] font-medium text-[#111111]'
              }
            >
              0/1 배낭 (2D DP 테이블 대 탐욕)
            </button>
          </div>

          {params.problem === 'coin-change' && (
            <div
              role="group"
              aria-label="동전 구성 선택"
              className="flex flex-wrap gap-2"
            >
              {(['counterexample', 'canonical'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={params.coinSet === id}
                  onClick={() => handleCoinSetChange(id)}
                  className={
                    params.coinSet === id
                      ? 'min-h-[44px] rounded-[var(--r-btn)] border border-[#111111] bg-[#111111] px-3 text-[13px] font-medium text-[#ffffff]'
                      : 'min-h-[44px] rounded-[var(--r-btn)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111]'
                  }
                >
                  {COIN_SETS[id].label}
                </button>
              ))}
            </div>
          )}
        </div>

        {params.problem === 'coin-change' ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="coin-amount-slider"
                className="text-[14px] font-medium text-[#111111]"
              >
                거스름돈 목표 금액
              </label>
              <span className="tabular-nums text-[14px] font-medium text-[#1a4be0]">
                {params.amount}원 (기본 예제 · 1D DP)
              </span>
            </div>
            <input
              id="coin-amount-slider"
              type="range"
              min={COIN_AMOUNT_MIN}
              max={COIN_AMOUNT_MAX}
              step={1}
              value={params.amount}
              onChange={(e) => handleAmountChange(Number(e.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <p className="text-[13px] text-[#595959] break-words">
              {COIN_SETS[params.coinSet].note}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="dp-cap-slider"
                className="text-[14px] font-medium text-[#111111]"
              >
                배낭 최대 용량 W
              </label>
              <span className="tabular-nums text-[14px] font-medium text-[#1a4be0]">
                W = {params.capacity} (심화 예제 · 2D DP)
              </span>
            </div>
            <input
              id="dp-cap-slider"
              type="range"
              min={KNAPSACK_CAP_MIN}
              max={KNAPSACK_CAP_MAX}
              step={1}
              value={params.capacity}
              onChange={(e) => handleCapacityChange(Number(e.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <p className="text-[13px] text-[#595959] break-words">
              분기한정법 프리셋과 동일한 5개 물건(A~E)을 사용합니다. 용량 4, 6,
              7에서 0/1 탐욕 반례를 확인할 수 있습니다.
            </p>
          </div>
        )}
      </div>

      {/* Side-by-side Result Cards */}
      {params.problem === 'coin-change' && coinTrace && (
        <div className="grid gap-3 md:grid-cols-2">
          <div
            className={
              coinTrace.isGreedyOptimal
                ? 'space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4'
                : 'space-y-2 rounded-[var(--r-md)] border border-[#111111] bg-[#f4f4f4] p-4'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-[#111111]">
                탐욕법 (Greedy · 큰 동전 우선)
              </span>
              <span
                className={
                  coinTrace.isGreedyOptimal
                    ? 'inline-flex items-center rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]'
                    : 'inline-flex items-center rounded-[var(--r-sm)] bg-[#111111] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]'
                }
              >
                {coinTrace.isGreedyOptimal ? '최적해 일치' : '탐욕 반례 발생!'}
              </span>
            </div>
            <div className="tabular-nums text-2xl font-medium text-[#111111]">
              {coinTrace.greedy.possible ? `${coinTrace.greedy.count}개` : '불가'}
            </div>
            <div className="tabular-nums text-[14px] text-[#595959] break-words">
              선택:{' '}
              {coinTrace.greedy.possible
                ? coinTrace.greedy.coins.join(' + ')
                : '조합 없음'}
            </div>
          </div>

          <div className="space-y-2 rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-[#111111]">
                동적계획법 (DP · 1D 타뷸레이션)
              </span>
              <span className="inline-flex items-center rounded-[var(--r-sm)] bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
                최적해 보장
              </span>
            </div>
            <div className="tabular-nums text-2xl font-medium text-[#1a4be0]">
              {coinTrace.dpOptimal.possible
                ? `${coinTrace.dpOptimal.count}개`
                : '불가'}
            </div>
            <div className="tabular-nums text-[14px] text-[#111111] break-words">
              선택:{' '}
              {coinTrace.dpOptimal.possible
                ? coinTrace.dpOptimal.coins.join(' + ')
                : '조합 없음'}
              {!coinTrace.isGreedyOptimal &&
                coinTrace.greedy.count !== null &&
                coinTrace.dpOptimal.count !== null && (
                  <span className="ml-2 text-[13px] font-medium text-[#1a4be0]">
                    (탐욕보다 {coinTrace.greedy.count - coinTrace.dpOptimal.count}개 적음)
                  </span>
                )}
            </div>
          </div>
        </div>
      )}

      {params.problem === 'knapsack-dp' && ksTrace && (
        <div className="grid gap-3 md:grid-cols-2">
          <div
            className={
              ksTrace.isGreedyOptimal
                ? 'space-y-2 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4'
                : 'space-y-2 rounded-[var(--r-md)] border border-[#111111] bg-[#f4f4f4] p-4'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-[#111111]">
                탐욕법 (가치 밀도 v/w 우선 · 0/1)
              </span>
              <span
                className={
                  ksTrace.isGreedyOptimal
                    ? 'inline-flex items-center rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]'
                    : 'inline-flex items-center rounded-[var(--r-sm)] bg-[#111111] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]'
                }
              >
                {ksTrace.isGreedyOptimal ? '최적해 일치' : '탐욕 반례 발생!'}
              </span>
            </div>
            <div className="tabular-nums text-2xl font-medium text-[#111111]">
              가치 {ksTrace.greedyValue}
            </div>
            <div className="tabular-nums text-[14px] text-[#595959] break-words">
              선택: {ksTrace.greedyItems.join(' + ') || '없음'} (무게{' '}
              {ksTrace.greedyWeight}/{ksTrace.capacity}) · 분할 배낭 상한{' '}
              {formatBound(ksTrace.fractionalValue)}
            </div>
          </div>

          <div className="space-y-2 rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-[#111111]">
                동적계획법 (2D DP · B&amp;B와 동일 최적)
              </span>
              <span className="inline-flex items-center rounded-[var(--r-sm)] bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
                최적해 보장
              </span>
            </div>
            <div className="tabular-nums text-2xl font-medium text-[#1a4be0]">
              가치 {ksTrace.dpValue}
            </div>
            <div className="tabular-nums text-[14px] text-[#111111] break-words">
              선택: {ksTrace.dpItems.join(' + ') || '없음'} (무게{' '}
              {ksTrace.dpWeight}/{ksTrace.capacity})
              {!ksTrace.isGreedyOptimal && (
                <span className="ml-2 text-[13px] font-medium text-[#1a4be0]">
                  (탐욕 대비 +{ksTrace.dpValue - ksTrace.greedyValue})
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step Narration & Transition Formula */}
      {params.problem === 'coin-change' && coinTrace && activeCoinStep && (
        <div className="space-y-2.5 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${COIN_BADGE[activeCoinStep.action].className}`}
            >
              {COIN_BADGE[activeCoinStep.action].label}
            </span>
            <span className="tabular-nums text-[13px] text-[#595959]">
              단계 {activeCoinStep.stepIndex + 1} / {coinTrace.steps.length}
            </span>
          </div>
          <p className={`${proseSize} break-words text-[#111111]`}>
            {activeCoinStep.message}
          </p>
          <div className="rounded-[var(--r-sm)] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-2 font-mono text-[14px] tabular-nums text-[#111111] break-words">
            {activeCoinStep.formula}
          </div>
        </div>
      )}

      {params.problem === 'knapsack-dp' && ksTrace && activeKsStep && (
        <div className="space-y-2.5 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${KS_BADGE[activeKsStep.decision].className}`}
            >
              {KS_BADGE[activeKsStep.decision].label}
            </span>
            <span className="tabular-nums text-[13px] text-[#595959]">
              단계 {activeKsStep.stepIndex + 1} / {ksTrace.steps.length}
            </span>
          </div>
          <p className={`${proseSize} break-words text-[#111111]`}>
            {activeKsStep.message}
          </p>
          <div className="rounded-[var(--r-sm)] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-2 font-mono text-[14px] tabular-nums text-[#111111] break-words">
            {activeKsStep.formula}
          </div>
        </div>
      )}

      {/* 1D DP Table + Bar Strip (Coin Change) */}
      {params.problem === 'coin-change' && coinTrace && activeCoinStep && (
        <div className="space-y-3 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-medium text-[#111111]">
              1차원 DP 타뷸레이션 테이블 (dp[a] = a원 최소 동전 수)
            </h3>
            <span className="text-[13px] text-[#595959]">
              점화식: dp[a] = min(dp[a − c] + 1)
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <table className="w-full min-w-[460px] border-collapse text-center tabular-nums">
              <thead>
                <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                  <th className="sticky left-0 bg-[#f4f4f4] px-2.5 py-2 text-left">
                    금액 a
                  </th>
                  {activeCoinStep.dp.map((_, a) => (
                    <th key={a} className="min-w-[42px] px-2 py-2">
                      {a}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px]">
                <tr>
                  <th
                    scope="row"
                    className="sticky left-0 bg-[#ffffff] px-2.5 py-2 text-left text-[13px] font-medium text-[#595959]"
                  >
                    막대
                  </th>
                  {activeCoinStep.dp.map((val, a) => {
                    const isActive = activeCoinStep.activeAmount === a;
                    const isSource = activeCoinStep.sourceAmount === a;
                    const isTrace = activeCoinStep.backtrackCells.includes(a);
                    const pct =
                      val === null
                        ? 0
                        : val === 0
                          ? 8
                          : Math.round((val / coinMaxVal) * 100);
                    return (
                      <td key={a} className="px-1.5 py-2 align-bottom">
                        <div className="mx-auto flex h-14 w-5 items-end justify-center rounded-[4px] bg-[#f4f4f4]">
                          {val !== null && (
                            <div
                              style={{ height: `${pct}%` }}
                              className={
                                isActive
                                  ? 'w-full rounded-[4px] bg-[#1a4be0]'
                                  : isSource || isTrace
                                    ? 'w-full rounded-[4px] bg-[#111111]'
                                    : 'w-full rounded-[4px] bg-[#dbe5ff]'
                              }
                            />
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th
                    scope="row"
                    className="sticky left-0 bg-[#ffffff] px-2.5 py-2.5 text-left text-[13px] font-medium text-[#111111]"
                  >
                    dp[a]
                  </th>
                  {activeCoinStep.dp.map((val, a) => {
                    const isActive = activeCoinStep.activeAmount === a;
                    const isSource = activeCoinStep.sourceAmount === a;
                    const isTrace = activeCoinStep.backtrackCells.includes(a);
                    const cellClass = isActive
                      ? 'bg-[#1a4be0] font-semibold text-[#ffffff]'
                      : isSource
                        ? 'bg-[#dbe5ff] font-semibold text-[#111111]'
                        : isTrace
                          ? 'bg-[#e9edf7] font-semibold text-[#1a4be0]'
                          : 'bg-[#ffffff] text-[#111111]';
                    const display =
                      val !== null
                        ? String(val)
                        : activeCoinStep.action === 'done'
                          ? '불가'
                          : '—';
                    return (
                      <td
                        key={a}
                        className={`border-l border-[rgba(17,17,17,0.12)] px-2 py-2.5 ${cellClass}`}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th
                    scope="row"
                    className="sticky left-0 bg-[#ffffff] px-2.5 py-2 text-left text-[13px] font-medium text-[#595959]"
                  >
                    선택 동전
                  </th>
                  {activeCoinStep.choice.map((c, a) => (
                    <td
                      key={a}
                      className="border-l border-[rgba(17,17,17,0.12)] px-2 py-2 text-[13px] text-[#595959]"
                    >
                      {c !== null ? `+${c}` : '—'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-[#595959]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] bg-[#1a4be0]" />
              현재 계산 칸 dp[a]
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#dbe5ff]" />
              참조 이전 칸 dp[a − c]
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#e9edf7]" />
              최적 역추적 경로
            </span>
          </div>
        </div>
      )}

      {/* 2D DP Table (0/1 Knapsack) */}
      {params.problem === 'knapsack-dp' && ksTrace && activeKsStep && (
        <div className="space-y-3 rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-medium text-[#111111]">
              2차원 DP 테이블 dp[i][w] (물건 i까지, 용량 w 최대 가치)
            </h3>
            <span className="text-[13px] text-[#595959]">
              dp[i][w] = max(dp[i−1][w], vᵢ + dp[i−1][w−wᵢ])
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <table className="w-full min-w-[520px] border-collapse text-center tabular-nums">
              <thead>
                <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                  <th className="sticky left-0 bg-[#f4f4f4] px-3 py-2 text-left">
                    물건 \ 용량 w
                  </th>
                  {Array.from({ length: ksTrace.capacity + 1 }, (_, w) => (
                    <th key={w} className="min-w-[44px] px-2 py-2">
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px]">
                {activeKsStep.table.map((row, i) => {
                  const item = i > 0 ? ksTrace.items[i - 1] : null;
                  const rowLabel = item
                    ? `${item.name} (w=${item.weight}, v=${item.value})`
                    : '0 (없음)';
                  return (
                    <tr key={i}>
                      <th
                        scope="row"
                        className="sticky left-0 whitespace-nowrap bg-[#ffffff] px-3 py-2 text-left text-[13px] font-medium text-[#111111]"
                      >
                        {rowLabel}
                      </th>
                      {row.map((val, w) => {
                        const isActive =
                          activeKsStep.activeCell?.[0] === i &&
                          activeKsStep.activeCell?.[1] === w;
                        const isSkipSrc =
                          activeKsStep.skipSource?.[0] === i &&
                          activeKsStep.skipSource?.[1] === w;
                        const isTakeSrc =
                          activeKsStep.takeSource?.[0] === i &&
                          activeKsStep.takeSource?.[1] === w;
                        const isBacktrack = ksBacktrackSet.has(`${i}:${w}`);

                        const cellClass = isActive
                          ? 'bg-[#1a4be0] font-semibold text-[#ffffff]'
                          : isSkipSrc || isTakeSrc
                            ? 'bg-[#dbe5ff] font-semibold text-[#111111]'
                            : isBacktrack
                              ? 'bg-[#e9edf7] font-semibold text-[#1a4be0]'
                              : 'bg-[#ffffff] text-[#111111]';

                        return (
                          <td
                            key={w}
                            className={`border-l border-[rgba(17,17,17,0.12)] px-2 py-2 ${cellClass}`}
                          >
                            {val !== null ? val : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-[#595959]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] bg-[#1a4be0]" />
              현재 칸 dp[i][w]
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#dbe5ff]" />
              비교 참조 칸 (제외 dp[i−1][w] · 담기 dp[i−1][w−wᵢ])
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#e9edf7]" />
              최적 선택 역추적 경로
            </span>
          </div>
        </div>
      )}

      {/* Collapsible Concept Deep-Dive */}
      <div className="space-y-3">
        <details className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
          <summary className="flex min-h-[44px] cursor-pointer items-center justify-between px-4 py-2.5 text-[14px] font-medium text-[#111111]">
            <span>메모이제이션(Top-Down) vs 타뷸레이션(Bottom-Up)</span>
            <span className="text-[13px] text-[#595959]">펼쳐서 비교</span>
          </summary>
          <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] p-4">
            <p className={`${proseSize} break-words text-[#595959]`}>
              두 방식 모두 중복 계산을 저장해 시간 복잡도를 줄이지만, 문제를
              풀어 나가는 방향과 메모리 채우기 순서가 다릅니다. 위 시각화는 작은
              상태부터 차례로 채우는 타뷸레이션 방식입니다.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                    <th className="px-3 py-2">구분</th>
                    <th className="px-3 py-2">메모이제이션 (Top-Down)</th>
                    <th className="px-3 py-2">타뷸레이션 (Bottom-Up)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px]">
                  {MEMO_VS_TAB_ROWS.map((row) => (
                    <tr key={row.aspect}>
                      <td className="px-3 py-2 font-medium text-[#111111]">
                        {row.aspect}
                      </td>
                      <td className="px-3 py-2 text-[#111111]">{row.left}</td>
                      <td className="px-3 py-2 text-[#111111]">{row.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>

        <details className="rounded-[var(--r-md)] border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
          <summary className="flex min-h-[44px] cursor-pointer items-center justify-between px-4 py-2.5 text-[14px] font-medium text-[#111111]">
            <span>동적계획법(DP) vs 분할정복법의 차이</span>
            <span className="text-[13px] text-[#595959]">펼쳐서 비교</span>
          </summary>
          <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] p-4">
            <p className={`${proseSize} break-words text-[#595959]`}>
              동적계획법과 분할정복법 모두 큰 문제를 작은 부분 문제로 나누어
              해결합니다. 그러나 동적계획법은{' '}
              <strong className="font-medium text-[#111111]">
                최적 부분 구조
              </strong>
              와 함께 같은 부분 문제가 반복 등장하는{' '}
              <strong className="font-medium text-[#111111]">
                중복 부분 문제
              </strong>{' '}
              성질이 있을 때 결과를 저장·재사용한다는 점이 핵심 차이입니다.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                    <th className="px-3 py-2">구분</th>
                    <th className="px-3 py-2">동적계획법 (DP)</th>
                    <th className="px-3 py-2">분할정복법</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(17,17,17,0.12)] text-[14px]">
                  {DP_VS_DC_ROWS.map((row) => (
                    <tr key={row.aspect}>
                      <td className="px-3 py-2 font-medium text-[#111111]">
                        {row.aspect}
                      </td>
                      <td className="px-3 py-2 text-[#111111]">{row.left}</td>
                      <td className="px-3 py-2 text-[#111111]">{row.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
