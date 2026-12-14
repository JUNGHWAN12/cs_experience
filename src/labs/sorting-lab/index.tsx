import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useStepPlayer, type StepPlaybackState } from '../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../types';
import {
  INPUT_DISTRIBUTION_LABELS,
  SORT_ALGORITHM_LABELS,
  generateInputArray,
  generateSortSteps,
  type InputDistribution,
  type SortAlgorithm,
  type SortStep,
} from './engine';

interface SortingParams {
  algoA: SortAlgorithm;
  algoB: SortAlgorithm;
  size: number;
  distribution: InputDistribution;
}

interface SortingRuntimeState {
  scopeKey: string;
  params: SortingParams;
}

const ALL_ALGORITHMS: readonly SortAlgorithm[] = [
  'selection',
  'bubble',
  'insertion',
  'quick',
  'merge',
];

const ALL_DISTRIBUTIONS: readonly InputDistribution[] = [
  'random',
  'nearly-sorted',
  'sorted',
  'reversed',
];

const MIN_UI_SIZE = 6;
const MAX_UI_SIZE = 36;

function isSortAlgorithm(value: unknown): value is SortAlgorithm {
  return (
    value === 'selection' ||
    value === 'bubble' ||
    value === 'insertion' ||
    value === 'quick' ||
    value === 'merge'
  );
}

function isInputDistribution(value: unknown): value is InputDistribution {
  return (
    value === 'random' ||
    value === 'nearly-sorted' ||
    value === 'sorted' ||
    value === 'reversed'
  );
}

function getPresetDefaults(presetId: string): SortingParams {
  if (presetId === 'divide-conquer') {
    return {
      algoA: 'quick',
      algoB: 'merge',
      size: 24,
      distribution: 'random',
    };
  }
  return {
    algoA: 'selection',
    algoB: 'insertion',
    size: 16,
    distribution: 'nearly-sorted',
  };
}

function clampUiSize(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(MAX_UI_SIZE, Math.max(MIN_UI_SIZE, Math.round(value)));
}

function parseSortingParams(
  presetId: string,
  raw: Record<string, unknown> | undefined,
): SortingParams {
  const defaults = getPresetDefaults(presetId);
  if (!raw) {
    return defaults;
  }
  return {
    algoA: isSortAlgorithm(raw.algoA) ? raw.algoA : defaults.algoA,
    algoB: isSortAlgorithm(raw.algoB) ? raw.algoB : defaults.algoB,
    size: clampUiSize(raw.size, defaults.size),
    distribution: isInputDistribution(raw.distribution)
      ? raw.distribution
      : defaults.distribution,
  };
}

function toRecord(params: SortingParams): Record<string, unknown> {
  return {
    algoA: params.algoA,
    algoB: params.algoB,
    size: params.size,
    distribution: params.distribution,
  };
}

function computeNextSeed(currentSeed: number): number {
  const candidate = ((currentSeed >>> 0) * 1664525 + 1013904223) >>> 0;
  if (candidate === (currentSeed >>> 0)) {
    return ((candidate + 1) >>> 0) || 1;
  }
  return candidate || 1;
}

function describeWinner(
  algoA: SortAlgorithm,
  algoB: SortAlgorithm,
  finalA: SortStep,
  finalB: SortStep,
): string {
  const nameA = SORT_ALGORITHM_LABELS[algoA].name;
  const nameB = SORT_ALGORITHM_LABELS[algoB].name;
  if (finalA.comparisons < finalB.comparisons) {
    return `${nameA}이(가) 비교 횟수에서 우세 (${finalA.comparisons}회 vs ${finalB.comparisons}회)`;
  }
  if (finalB.comparisons < finalA.comparisons) {
    return `${nameB}이(가) 비교 횟수에서 우세 (${finalB.comparisons}회 vs ${finalA.comparisons}회)`;
  }
  if (finalA.swaps < finalB.swaps) {
    return `비교 횟수 동일(${finalA.comparisons}회), 교환은 ${nameA}이(가) 더 적음 (${finalA.swaps}회 vs ${finalB.swaps}회)`;
  }
  if (finalB.swaps < finalA.swaps) {
    return `비교 횟수 동일(${finalA.comparisons}회), 교환은 ${nameB}이(가) 더 적음 (${finalB.swaps}회 vs ${finalA.swaps}회)`;
  }
  return `두 알고리즘의 최종 비교(${finalA.comparisons}회)와 교환(${finalA.swaps}회) 횟수가 같습니다.`;
}

function buildSortingSummary(
  presetId: string,
  params: SortingParams,
  seed: number,
  finalA: SortStep,
  finalB: SortStep,
  currentStepA: SortStep,
  currentStepB: SortStep,
  currentStepIndex: number,
  maxSteps: number,
): LabExperimentSummary {
  const metaA = SORT_ALGORITHM_LABELS[params.algoA];
  const metaB = SORT_ALGORITHM_LABELS[params.algoB];
  const distLabel = INPUT_DISTRIBUTION_LABELS[params.distribution];
  const winnerText = describeWinner(params.algoA, params.algoB, finalA, finalB);

  return {
    labTitle: '정렬 알고리즘 비교 랩',
    presetLabel:
      presetId === 'divide-conquer'
        ? '퀵·병합 분할정복 비교'
        : '선택·버블·삽입 정렬 비교',
    seed,
    params: [
      { label: '알고리즘 A', value: metaA.name },
      { label: '알고리즘 B', value: metaB.name },
      { label: '배열 크기 · 상태', value: `${params.size}개 · ${distLabel}` },
    ],
    metrics: [
      {
        label: `A · ${metaA.name} (현재 / 최종)`,
        value: `비교 ${currentStepA.comparisons}회 (최종 ${finalA.comparisons}회) · 교환 ${currentStepA.swaps}회 (최종 ${finalA.swaps}회)`,
      },
      {
        label: `B · ${metaB.name} (현재 / 최종)`,
        value: `비교 ${currentStepB.comparisons}회 (최종 ${finalB.comparisons}회) · 교환 ${currentStepB.swaps}회 (최종 ${finalB.swaps}회)`,
      },
      {
        label: '진행 단계',
        value: `${currentStepIndex + 1} / ${maxSteps}`,
      },
      {
        label: '비교 판정',
        value: winnerText,
      },
    ],
    observationNote: `${distLabel} ${params.size}개 입력(시드 ${seed})에서 ${winnerText}.`,
    reproduceUrl: '',
  };
}

export default function SortingLab({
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

  const [state, setState] = useState<SortingRuntimeState>(() => ({
    scopeKey: currentScopeKey,
    params: parseSortingParams(presetId, initialParams),
  }));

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
    const nextInitial = latestPropsRef.current.initialParams;
    setState((prev) =>
      prev.scopeKey === currentScopeKey
        ? prev
        : {
            scopeKey: currentScopeKey,
            params: parseSortingParams(presetId, nextInitial),
          },
    );
  }, [currentScopeKey, presetId]);

  const params = state.params;

  const inputArray = useMemo(
    () => generateInputArray(params.size, params.distribution, seed),
    [params.size, params.distribution, seed],
  );

  const stepsA = useMemo(
    () => generateSortSteps(inputArray, params.algoA),
    [inputArray, params.algoA],
  );

  const stepsB = useMemo(
    () => generateSortSteps(inputArray, params.algoB),
    [inputArray, params.algoB],
  );

  const maxSteps = Math.max(stepsA.length, stepsB.length);
  const player = useStepPlayer(maxSteps, 300);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${seed}:${params.algoA}:${params.algoB}:${params.size}:${params.distribution}`;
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
    latestPropsRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback]);

  useEffect(() => {
    return () => {
      latestPropsRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const stepIdxA = Math.min(player.currentStep, stepsA.length - 1);
  const stepIdxB = Math.min(player.currentStep, stepsB.length - 1);
  const stepA = stepsA[stepIdxA];
  const stepB = stepsB[stepIdxB];
  const finalStepA = stepsA[stepsA.length - 1];
  const finalStepB = stepsB[stepsB.length - 1];

  useEffect(() => {
    if (state.scopeKey !== currentScopeKey) {
      return;
    }
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      latestPropsRef.current;
    emitParams(toRecord(state.params), seed);
    emitSummary(
      buildSortingSummary(
        presetId,
        state.params,
        seed,
        finalStepA,
        finalStepB,
        stepA,
        stepB,
        player.currentStep,
        maxSteps,
      ),
    );
  }, [
    state,
    currentScopeKey,
    seed,
    presetId,
    finalStepA,
    finalStepB,
    stepA,
    stepB,
    player.currentStep,
    maxSteps,
  ]);

  const updateParams = useCallback(
    (updater: (prev: SortingParams) => SortingParams) => {
      setState((prev) => ({
        scopeKey: prev.scopeKey,
        params: updater(prev.params),
      }));
    },
    [],
  );

  const handleNewSeed = useCallback(() => {
    const nextSeed = computeNextSeed(latestPropsRef.current.seed);
    resetPlayer();
    latestPropsRef.current.onParamsChange(toRecord(params), nextSeed);
  }, [params, resetPlayer]);

  const maxValue = useMemo(
    () => Math.max(100, ...inputArray),
    [inputArray],
  );

  const winnerSummary = useMemo(
    () => describeWinner(params.algoA, params.algoB, finalStepA, finalStepB),
    [params.algoA, params.algoB, finalStepA, finalStepB],
  );

  return (
    <section
      data-lab-id="sorting-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="정렬 알고리즘 비교 랩"
      className="space-y-5"
    >
      {/* Controls Bar */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
            <span>알고리즘 A</span>
            <select
              aria-label="알고리즘 A 선택"
              value={params.algoA}
              onChange={(e) => {
                const next = e.target.value;
                if (isSortAlgorithm(next)) {
                  updateParams((prev) => ({ ...prev, algoA: next }));
                }
              }}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
            >
              {ALL_ALGORITHMS.map((algo) => (
                <option key={algo} value={algo}>
                  {SORT_ALGORITHM_LABELS[algo].name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
            <span>알고리즘 B</span>
            <select
              aria-label="알고리즘 B 선택"
              value={params.algoB}
              onChange={(e) => {
                const next = e.target.value;
                if (isSortAlgorithm(next)) {
                  updateParams((prev) => ({ ...prev, algoB: next }));
                }
              }}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
            >
              {ALL_ALGORITHMS.map((algo) => (
                <option key={algo} value={algo}>
                  {SORT_ALGORITHM_LABELS[algo].name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              입력 배열 상태
            </span>
            <div
              role="group"
              aria-label="입력 배열 상태"
              className="flex flex-wrap gap-2"
            >
              {ALL_DISTRIBUTIONS.map((dist) => {
                const active = params.distribution === dist;
                return (
                  <button
                    key={dist}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, distribution: dist }))
                    }
                    className={[
                      'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
                    ].join(' ')}
                  >
                    {INPUT_DISTRIBUTION_LABELS[dist]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[180px] flex-1 flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
              <span className="flex items-center justify-between gap-2">
                <span>배열 크기</span>
                <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                  {params.size}개
                </span>
              </span>
              <span className="flex min-h-[44px] items-center">
                <input
                  type="range"
                  aria-label="배열 크기"
                  min={MIN_UI_SIZE}
                  max={MAX_UI_SIZE}
                  value={params.size}
                  onChange={(e) => {
                    const nextSize = clampUiSize(
                      Number(e.target.value),
                      params.size,
                    );
                    updateParams((prev) => ({ ...prev, size: nextSize }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
                />
              </span>
            </label>

            <button
              type="button"
              onClick={handleNewSeed}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>새 시드 생성</span>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                #{seed}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Color Legend */}
      <div
        aria-label="막대 상태 범례"
        className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-[var(--p-muted)]"
      >
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#737373]"
          />
          <span>미정렬</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]"
          />
          <span>현재 비교 / 교환</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] border-2 border-[#1a4be0] bg-[#595959]"
          />
          <span>피벗 (Quick)</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#111111]"
          />
          <span>정렬 확정</span>
        </span>
      </div>

      {/* Side-by-Side Comparison Panels */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AlgorithmPanel
          slotLabel="A"
          algorithm={params.algoA}
          step={stepA}
          finalStep={finalStepA}
          stepIndex={stepIdxA}
          totalSteps={stepsA.length}
          maxValue={maxValue}
          presentationMode={presentationMode}
        />
        <AlgorithmPanel
          slotLabel="B"
          algorithm={params.algoB}
          step={stepB}
          finalStep={finalStepB}
          stepIndex={stepIdxB}
          totalSteps={stepsB.length}
          maxValue={maxValue}
          presentationMode={presentationMode}
        />
      </div>

      {/* Summary Verdict Banner */}
      <div
        role="status"
        aria-live="polite"
        className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] px-4 py-3 text-base text-[var(--p-ink)]"
      >
        <span className="font-medium text-[var(--p-accent)]">최종 비교 결과: </span>
        <span>{winnerSummary}</span>
      </div>
    </section>
  );
}

interface AlgorithmPanelProps {
  slotLabel: 'A' | 'B';
  algorithm: SortAlgorithm;
  step: SortStep;
  finalStep: SortStep;
  stepIndex: number;
  totalSteps: number;
  maxValue: number;
  presentationMode: boolean;
}

function AlgorithmPanel({
  slotLabel,
  algorithm,
  step,
  finalStep,
  stepIndex,
  totalSteps,
  maxValue,
  presentationMode,
}: AlgorithmPanelProps) {
  const meta = SORT_ALGORITHM_LABELS[algorithm];
  const isDone = stepIndex >= totalSteps - 1;
  const comparingSet = new Set(step.comparing);
  const swappingSet = new Set(step.swapping);
  const sortedSet = new Set(step.sortedIndices);
  const showLabels = step.array.length <= 24;

  return (
    <article
      aria-label={`알고리즘 ${slotLabel}: ${meta.name}`}
      className="flex flex-col justify-between gap-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
    >
      {/* Header + Counters */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--r-sm)] bg-[var(--p-surface)] font-mono text-[13px] font-medium text-[var(--p-ink)]">
              {slotLabel}
            </span>
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[var(--p-ink)]'
                  : 'text-[16px] font-medium text-[var(--p-ink)]'
              }
            >
              {meta.name}
            </h2>
          </div>

          <span
            className={[
              'rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium',
              isDone
                ? 'bg-[#111111] text-[#ffffff]'
                : 'bg-[var(--p-surface)] text-[var(--p-muted)]',
            ].join(' ')}
          >
            {isDone ? '정렬 완료' : `단계 ${stepIndex + 1}/${totalSteps}`}
          </span>
        </div>

        {/* Complexity & Stability Metadata */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--p-muted)]">
          <span>
            최선 <code className="font-mono text-[var(--p-ink)]">{meta.best}</code>
          </span>
          <span>
            평균 <code className="font-mono text-[var(--p-ink)]">{meta.avg}</code>
          </span>
          <span>
            최악 <code className="font-mono text-[var(--p-ink)]">{meta.worst}</code>
          </span>
          <span className="rounded bg-[var(--p-surface)] px-1.5 py-0.5 text-[var(--p-ink)]">
            {meta.stable ? '안정 정렬' : '불안정 정렬'}
          </span>
        </div>

        {/* Tabular Counters */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="rounded-[var(--r-sm)] bg-[var(--p-surface)] px-3 py-2">
            <div className="text-[13px] text-[var(--p-muted)]">비교 횟수</div>
            <div className="tabular-nums font-mono text-[16px] font-medium text-[var(--p-ink)]">
              {step.comparisons}
              <span className="ml-1.5 text-[13px] font-normal text-[var(--p-muted)]">
                / 최종 {finalStep.comparisons}
              </span>
            </div>
          </div>
          <div className="rounded-[var(--r-sm)] bg-[var(--p-surface)] px-3 py-2">
            <div className="text-[13px] text-[var(--p-muted)]">교환 · 이동</div>
            <div className="tabular-nums font-mono text-[16px] font-medium text-[var(--p-ink)]">
              {step.swaps}
              <span className="ml-1.5 text-[13px] font-normal text-[var(--p-muted)]">
                / 최종 {finalStep.swaps}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bar Chart Stage */}
      <div
        role="img"
        aria-label={`${meta.name} 배열 상태: ${step.message}`}
        className={[
          'flex flex-col justify-end rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 pt-4 pb-2',
          presentationMode ? 'h-56' : 'h-48',
        ].join(' ')}
      >
        <div className="flex h-full items-end gap-[2px] sm:gap-1">
          {step.array.map((value, idx) => {
            const isSwapping = swappingSet.has(idx);
            const isComparing = comparingSet.has(idx);
            const isPivot = step.pivotIndex === idx;
            const isSorted = sortedSet.has(idx);
            const inRange =
              step.range !== undefined &&
              idx >= step.range[0] &&
              idx <= step.range[1];

            let barColor = '#737373';
            if (isSwapping || isComparing) {
              barColor = '#1a4be0';
            } else if (isSorted) {
              barColor = '#111111';
            } else if (isPivot) {
              barColor = '#595959';
            }

            const heightPercent = Math.max(
              10,
              Math.round((value / maxValue) * 100),
            );

            return (
              <div
                key={idx}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                title={`[${idx}] = ${value}`}
              >
                {showLabels && (
                  <span
                    className={[
                      'tabular-nums font-mono text-[11px] leading-none',
                      isSwapping || isComparing
                        ? 'font-semibold text-[#1a4be0]'
                        : 'text-[var(--p-muted)]',
                    ].join(' ')}
                  >
                    {value}
                  </span>
                )}
                <div
                  style={{
                    height: `${heightPercent}%`,
                    backgroundColor: barColor,
                  }}
                  className={[
                    'w-full rounded-t-[3px] transition-all duration-150',
                    isSwapping ? 'ring-2 ring-[#111111]' : '',
                    isPivot && !isSwapping && !isComparing
                      ? 'ring-2 ring-[#1a4be0]'
                      : '',
                  ].join(' ')}
                />
                <div
                  aria-hidden="true"
                  className={[
                    'h-[3px] w-full rounded-full',
                    inRange ? 'bg-[#1a4be0]' : 'bg-transparent',
                  ].join(' ')}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Explanation */}
      <p className="m-0 min-h-[2.75rem] text-base leading-relaxed text-[var(--p-muted)]">
        {step.message}
      </p>
    </article>
  );
}
