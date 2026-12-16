import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useRovingFocus } from '../../../lib/rovingFocus';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  HASH_TABLE_SIZE_OPTIONS,
  MAX_ARRAY_SIZE,
  MAX_TABLE_SIZE,
  MIN_ARRAY_SIZE,
  MIN_TABLE_SIZE,
  buildHashTable,
  clampInt,
  computeHash,
  computeNextSeed,
  generateSortedDataset,
  getMissingTarget,
  getNextValidTableSize,
  parseSearchCompareParams,
  traceBinarySearch,
  traceHashSearch,
  traceLinearSearch,
  type BinarySearchStep,
  type HashCollisionMode,
  type HashSearchStep,
  type HashTableResult,
  type LinearSearchStep,
  type SearchCompareParams,
} from '../engine';

interface ScopedSearchState {
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: SearchCompareParams;
}

const HASH_MODE_OPTIONS: readonly { id: HashCollisionMode; label: string }[] = [
  { id: 'chaining', label: '체이닝' },
  { id: 'linear-probing', label: '선형 조사' },
];

function toRecord(params: SearchCompareParams): Record<string, unknown> {
  return {
    size: params.size,
    targetIndex: params.targetIndex,
    hashMode: params.hashMode,
    tableSize: params.tableSize,
    targetMissing: params.targetMissing,
  };
}

function getStatusBadge(
  done: boolean,
  foundIndex: number | null,
  stepIdx: number,
  totalSteps: number,
): { text: string; className: string } {
  if (!done) {
    return {
      text: `단계 ${stepIdx + 1}/${totalSteps}`,
      className:
        'border border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)]',
    };
  }
  if (foundIndex !== null) {
    return {
      text: '완료 · 발견',
      className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
    };
  }
  return {
    text: '완료 · 미발견',
    className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  };
}

function buildSearchSummary(
  params: SearchCompareParams,
  seed: number,
  target: number,
  hashTable: HashTableResult,
  linearStep: LinearSearchStep,
  finalLinear: LinearSearchStep,
  binaryStep: BinarySearchStep,
  finalBinary: BinarySearchStep,
  hashStep: HashSearchStep,
  finalHash: HashSearchStep,
  currentStep: number,
  totalSteps: number,
): LabExperimentSummary {
  const modeLabel = params.hashMode === 'chaining' ? '체이닝' : '선형 조사';
  const targetLabel = params.targetMissing
    ? `${target} (없는 값 · 최악)`
    : `${target} (인덱스 ${params.targetIndex})`;
  const alpha = hashTable.loadFactor.toFixed(2);
  const hashSpreadLabel =
    params.hashMode === 'chaining'
      ? `최대 체인 ${hashTable.maxChainLength}`
      : `최대 군집 ${hashTable.maxClusterLength}`;

  const metrics: { label: string; value: string }[] = [
    {
      label: '선형 탐색 비교 (현재 / 최종)',
      value: `${linearStep.comparisons}회 / 최종 ${finalLinear.comparisons}회 (${
        finalLinear.foundIndex !== null ? '발견' : '미발견'
      })`,
    },
    {
      label: '이진 탐색 비교 (현재 / 최종)',
      value: `${binaryStep.comparisons}회 / 최종 ${finalBinary.comparisons}회 (${
        finalBinary.foundIndex !== null ? '발견' : '미발견'
      })`,
    },
    {
      label: '해시 탐색 비교 (현재 / 최종)',
      value: `${hashStep.comparisons}회 / 최종 ${finalHash.comparisons}회 · 탐사 ${finalHash.probeCount}회 (${
        finalHash.foundIndex !== null ? '발견' : '미발견'
      })`,
    },
    {
      label: '해시 적재율 · 충돌',
      value: `α = ${alpha} · 충돌 ${hashTable.collisionCount}건 · ${hashSpreadLabel}`,
    },
    {
      label: '진행 단계',
      value: `${currentStep + 1} / ${totalSteps}`,
    },
  ];

  if (hashTable.unplacedCount > 0) {
    metrics.push({
      label: '미배치 데이터 (선형 조사)',
      value: `${hashTable.unplacedCount}개 (테이블 크기 부족)`,
    });
  }

  return {
    labTitle: '탐색 & 빅오(Big-O) 랩',
    presetLabel: '선형 · 이진 · 해시 탐색 비교',
    seed,
    params: [
      { label: '배열 크기', value: `${params.size}개` },
      { label: '탐색 목표', value: targetLabel },
      { label: '해시 충돌 처리', value: modeLabel },
      { label: '해시 테이블 크기', value: `${params.tableSize}칸` },
    ],
    metrics,
    observationNote: `정렬된 ${params.size}개 배열(시드 ${seed})에서 목표값 ${target} 탐색 시 최종 비교 횟수는 선형 ${finalLinear.comparisons}회, 이진 ${finalBinary.comparisons}회, 해시(${modeLabel}, α=${alpha}) ${finalHash.comparisons}회입니다.`,
    reproduceUrl: '',
  };
}

export default function SearchComparePreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedSearchState>(() => ({
    resetSignal,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseSearchCompareParams(initialParams),
  }));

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
        return {
          resetSignal,
          propSeed: seed,
          effectiveSeed: seed,
          params: parseSearchCompareParams(nextInitial),
        };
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
  }, [resetSignal, seed]);

  const params = state.params;
  const activeSeed = state.effectiveSeed;
  const isStateSynced =
    state.resetSignal === resetSignal && state.propSeed === seed;

  const dataset = useMemo(
    () => generateSortedDataset(params.size, activeSeed),
    [params.size, activeSeed],
  );
  const { buttonProps: linearTileProps } = useRovingFocus(dataset.length);
  const { buttonProps: binaryTileProps } = useRovingFocus(dataset.length);
  const [targetAnnouncement, setTargetAnnouncement] = useState('');

  const safeTargetIndex = Math.min(params.targetIndex, dataset.length - 1);
  const target = useMemo(
    () =>
      params.targetMissing
        ? getMissingTarget(dataset)
        : dataset[safeTargetIndex],
    [dataset, params.targetMissing, safeTargetIndex],
  );

  const hashTable = useMemo(
    () => buildHashTable(dataset, params.tableSize, params.hashMode),
    [dataset, params.tableSize, params.hashMode],
  );

  const linearSteps = useMemo(
    () => traceLinearSearch(dataset, target),
    [dataset, target],
  );
  const binarySteps = useMemo(
    () => traceBinarySearch(dataset, target),
    [dataset, target],
  );
  const hashSteps = useMemo(
    () => traceHashSearch(hashTable, target),
    [hashTable, target],
  );

  const totalSteps = Math.max(
    linearSteps.length,
    binarySteps.length,
    hashSteps.length,
  );
  const player = useStepPlayer(totalSteps, 450);
  const resetPlayer = player.reset;

  const playbackInputKey = `${resetSignal}:${activeSeed}:${params.size}:${safeTargetIndex}:${params.hashMode}:${params.tableSize}:${params.targetMissing}`;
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

  const linearIdx = Math.min(player.currentStep, linearSteps.length - 1);
  const binaryIdx = Math.min(player.currentStep, binarySteps.length - 1);
  const hashIdx = Math.min(player.currentStep, hashSteps.length - 1);

  const linearStep = linearSteps[linearIdx];
  const binaryStep = binarySteps[binaryIdx];
  const hashStep = hashSteps[hashIdx];

  const finalLinear = linearSteps[linearSteps.length - 1];
  const finalBinary = binarySteps[binarySteps.length - 1];
  const finalHash = hashSteps[hashSteps.length - 1];

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toRecord(state.params),
      state.effectiveSeed,
    );
  }, [state, resetSignal, seed, isStateSynced]);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSearchSummary(
        state.params,
        state.effectiveSeed,
        target,
        hashTable,
        linearStep,
        finalLinear,
        binaryStep,
        finalBinary,
        hashStep,
        finalHash,
        player.currentStep,
        totalSteps,
      ),
    );
  }, [
    state,
    resetSignal,
    seed,
    isStateSynced,
    target,
    hashTable,
    linearStep,
    finalLinear,
    binaryStep,
    finalBinary,
    hashStep,
    finalHash,
    player.currentStep,
    totalSteps,
  ]);

  const updateParams = useCallback(
    (updater: (prev: SearchCompareParams) => SearchCompareParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return {
          ...prev,
          params: nextParams,
        };
      });
    },
    [],
  );

  function handleSelectTile(index: number, detail: number) {
    setTargetAnnouncement(
      detail === 0 ? `탐색 목표 선택, 인덱스 ${index}, 값 ${dataset[index]}` : '',
    );
    updateParams((prev) => ({
      ...prev,
      targetIndex: Math.max(0, Math.min(prev.size - 1, index)),
      targetMissing: false,
    }));
  }

  const handleNewSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
  }, []);

  const tableSizeOptions = useMemo(() => {
    if (HASH_TABLE_SIZE_OPTIONS.includes(params.tableSize)) {
      return [...HASH_TABLE_SIZE_OPTIONS];
    }
    return [...HASH_TABLE_SIZE_OPTIONS, params.tableSize].sort((a, b) => a - b);
  }, [params.tableSize]);

  const suggestedPrime = getNextValidTableSize(params.size);
  const homeBucket = computeHash(target, params.tableSize);
  const binaryWorstNow = Math.ceil(Math.log2(params.size + 1));
  const binaryWorstDouble = Math.ceil(Math.log2(params.size * 2 + 1));

  const linearCheckedSet = useMemo(
    () => new Set(linearStep.checkedIndices),
    [linearStep.checkedIndices],
  );
  const binaryCheckedSet = useMemo(
    () => new Set(binaryStep.checkedIndices),
    [binaryStep.checkedIndices],
  );
  const probedOrderMap = useMemo(() => {
    const map = new Map<number, number>();
    hashStep.probedBuckets.forEach((slotIdx, order) => {
      if (!map.has(slotIdx)) {
        map.set(slotIdx, order + 1);
      }
    });
    return map;
  }, [hashStep.probedBuckets]);

  const linearBadge = getStatusBadge(
    linearStep.done,
    linearStep.foundIndex,
    linearIdx,
    linearSteps.length,
  );
  const binaryBadge = getStatusBadge(
    binaryStep.done,
    binaryStep.foundIndex,
    binaryIdx,
    binarySteps.length,
  );
  const hashBadge = getStatusBadge(
    hashStep.done,
    hashStep.foundIndex,
    hashIdx,
    hashSteps.length,
  );

  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const hashComplexityText =
    params.hashMode === 'chaining'
      ? 'O(1+α)'
      : hashTable.loadFactor < 1
        ? 'O(1/(1-α))'
        : '최악 O(m)';

  return (
    <section
      data-lab-id="search-bigo-lab"
      data-preset-id="search-compare"
      data-seed={activeSeed}
      aria-label="선형·이진·해시 탐색 비교"
      className="space-y-5"
    >
      {/* Controls Bar */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          {/* Array size slider */}
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
            <span className="flex items-center justify-between gap-2">
              <span>배열 크기 (n)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                {params.size}개
              </span>
            </span>
            <input
              type="range"
              aria-label="배열 크기"
              min={MIN_ARRAY_SIZE}
              max={MAX_ARRAY_SIZE}
              value={params.size}
              onChange={(event) => {
                const nextSize = clampInt(
                  Number(event.target.value),
                  MIN_ARRAY_SIZE,
                  MAX_ARRAY_SIZE,
                  params.size,
                );
                updateParams((prev) => ({
                  ...prev,
                  size: nextSize,
                  targetIndex: Math.min(prev.targetIndex, nextSize - 1),
                }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
          </label>

          {/* Collision resolution toggle */}
          <div className="space-y-1.5 lg:col-span-4">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              해시 충돌 해결 방식
            </span>
            <div
              role="group"
              aria-label="해시 충돌 해결 방식"
              className="flex flex-wrap gap-2"
            >
              {HASH_MODE_OPTIONS.map((option) => {
                const active = params.hashMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, hashMode: option.id }))
                    }
                    className={[
                      'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hash table size select */}
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
            <span>해시 테이블 크기 (m)</span>
            <select
              aria-label="해시 테이블 크기"
              value={params.tableSize}
              onChange={(event) => {
                const nextVal = clampInt(
                  Number(event.target.value),
                  MIN_TABLE_SIZE,
                  MAX_TABLE_SIZE,
                  params.tableSize,
                );
                updateParams((prev) => ({ ...prev, tableSize: nextVal }));
              }}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
            >
              {tableSizeOptions.map((sizeOpt) => {
                const isPrimePreset = HASH_TABLE_SIZE_OPTIONS.includes(sizeOpt);
                return (
                  <option key={sizeOpt} value={sizeOpt}>
                    {sizeOpt}칸{isPrimePreset ? ' (소수)' : ''}
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--p-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={params.targetMissing}
              onClick={() =>
                updateParams((prev) => ({
                  ...prev,
                  targetMissing: !prev.targetMissing,
                }))
              }
              className={[
                'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                params.targetMissing
                  ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
              ].join(' ')}
            >
              없는 값 탐색(최악)
            </button>

            <button
              type="button"
              onClick={handleNewSeed}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>새 시드 생성</span>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                #{activeSeed}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[14px] text-[var(--p-ink)]">
            <span className="inline-flex items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-1.5">
              <span className="text-[var(--p-muted)]">목표값</span>
              <strong className="tabular-nums font-mono text-[15px] font-semibold text-[var(--p-accent)]">
                {target}
              </strong>
              <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
                {params.targetMissing
                  ? '(최댓값 + 7 · 미존재)'
                  : `[${safeTargetIndex}]`}
              </span>
            </span>
            <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
              h({target}) = {homeBucket}
            </span>
          </div>
        </div>

        <p className="m-0 text-base text-[var(--p-muted)]">
          아래 정렬된 배열의 아무 타일이나 클릭하면 해당 값을 탐색 목표로 바로
          바꿀 수 있습니다.
        </p>
        <span role="status" aria-atomic="true" className="sr-only">
          {targetAnnouncement}
        </span>
      </div>

      {/* Linear probing overflow banner */}
      {params.hashMode === 'linear-probing' && hashTable.unplacedCount > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-3 rounded-[var(--r-md)] border-2 border-[#1a4be0] bg-[#e9edf7] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <p className="m-0 text-base font-medium text-[#111111]">
              선형 조사 테이블 용량 부족: {hashTable.unplacedCount}개 데이터
              미배치
            </p>
            <p className="m-0 text-base text-[#111111]">
              선형 조사는 한 슬롯에 하나의 값만 저장하므로 테이블 크기(m=
              {params.tableSize})가 데이터 개수(n={params.size}) 이상이어야
              합니다. 무한 루프를 막기 위해 초과분은 건너뛰었으며, 탐색도 최대{' '}
              {params.tableSize}회까지만 순회합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              updateParams((prev) => ({ ...prev, tableSize: suggestedPrime }))
            }
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-4 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#111111]"
          >
            테이블 크기를 {suggestedPrime}칸으로 늘리기
          </button>
        </div>
      )}

      {/* Live 3-column KPI comparison bar */}
      <div
        aria-label="탐색 효율 실시간 비교 지표"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[var(--p-ink)]">
              선형 탐색 · <code className="font-mono">O(n)</code>
            </span>
            <span
              className={`rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium ${linearBadge.className}`}
            >
              {linearBadge.text}
            </span>
          </div>
          <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
            {linearStep.comparisons}회
            <span className="ml-2 text-[14px] font-normal text-[var(--p-muted)]">
              / 최종 {finalLinear.comparisons}회
            </span>
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
            최악 비교 {params.size}회 · 전체의{' '}
            {Math.round((finalLinear.comparisons / params.size) * 100)}% 확인
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[var(--p-ink)]">
              이진 탐색 · <code className="font-mono">O(log n)</code>
            </span>
            <span
              className={`rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium ${binaryBadge.className}`}
            >
              {binaryBadge.text}
            </span>
          </div>
          <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
            {binaryStep.comparisons}회
            <span className="ml-2 text-[14px] font-normal text-[var(--p-muted)]">
              / 최종 {finalBinary.comparisons}회
            </span>
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
            이론 상한 ⌈log₂({params.size}+1)⌉ = {binaryWorstNow}회
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[var(--p-ink)]">
              해시 탐색 · <code className="font-mono">{hashComplexityText}</code>
            </span>
            <span
              className={`rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium ${hashBadge.className}`}
            >
              {hashBadge.text}
            </span>
          </div>
          <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
            {hashStep.comparisons}회
            <span className="ml-2 text-[14px] font-normal text-[var(--p-muted)]">
              / 최종 {finalHash.comparisons}회
            </span>
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
            적재율 α = {hashTable.loadFactor.toFixed(2)} · 충돌{' '}
            {hashTable.collisionCount}건 ·{' '}
            {params.hashMode === 'chaining'
              ? `최대 체인 ${hashTable.maxChainLength}`
              : `최대 군집 ${hashTable.maxClusterLength}`}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div
        aria-label="탐색 상태 범례"
        className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[var(--p-muted)]"
      >
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]"
          />
          <span>현재 검사 · 발견</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] border border-[#1a4be0] bg-[#e9edf7]"
          />
          <span>이미 확인함 / 홈 버킷</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] border-2 border-[#111111] bg-[#ffffff]"
          />
          <span>목표 위치</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[3px] border border-dashed border-[#595959] bg-[#f4f4f4]"
          />
          <span>제외된 구간 (이진 탐색)</span>
        </span>
      </div>

      {/* 1. Linear Search Stage */}
      <article
        aria-label="선형 탐색 시각화"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={headingClass}>1. 선형 탐색 (Linear Search)</h2>
            <span className="rounded-[var(--r-sm)] bg-[var(--p-surface)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]">
              최선 O(1) · 평균/최악 O(n)
            </span>
          </div>
          <span
            className={`rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${linearBadge.className}`}
          >
            {linearBadge.text}
          </span>
        </div>

        <p className="m-0 text-[13px] break-keep text-[#595959]">
          좌우 방향키로 이동 · Space 또는 Enter로 목표 선택
        </p>
        <div
          role="group"
          aria-label="선형 탐색 정렬 배열"
          onBlur={() => setTargetAnnouncement('')}
          className="flex flex-wrap gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5"
        >
          {dataset.map((value, idx) => {
            const isFound = linearStep.foundIndex === idx;
            const isCurrent = linearStep.index === idx;
            const isChecked = linearCheckedSet.has(idx);
            const isTargetTile = !params.targetMissing && idx === safeTargetIndex;

            let toneClass =
              'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]';
            if (isFound) {
              toneClass =
                'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] ring-2 ring-[#111111]';
            } else if (isCurrent) {
              toneClass = 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
            } else if (isChecked) {
              toneClass = 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]';
            }

            return (
              <button
                key={idx}
                type="button"
                {...linearTileProps(idx)}
                aria-pressed={isTargetTile}
                aria-label={`인덱스 ${idx}, 값 ${value}${
                  isTargetTile ? ', 현재 목표' : ''
                }`}
                onClick={(event) => handleSelectTile(idx, event.detail)}
                className={[
                  'inline-flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-[var(--r-sm)] border px-1.5 py-1 transition-colors',
                  toneClass,
                  isTargetTile && !isFound
                    ? 'ring-2 ring-inset ring-[#111111]'
                    : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'tabular-nums font-mono text-[13px] leading-none',
                    isFound || isCurrent ? 'text-[#dbe5ff]' : 'text-[#595959]',
                  ].join(' ')}
                >
                  {idx}
                </span>
                <span className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold leading-none">
                  {value}
                </span>
              </button>
            );
          })}
        </div>

        <p className="m-0 text-base leading-relaxed text-[var(--p-muted)]">
          {linearStep.label}
        </p>
      </article>

      {/* 2. Binary Search Stage */}
      <article
        aria-label="이진 탐색 시각화"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={headingClass}>2. 이진 탐색 (Binary Search)</h2>
            <span className="rounded-[var(--r-sm)] bg-[var(--p-surface)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]">
              정렬 필수 · O(log n)
            </span>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2 py-0.5 font-mono text-[13px] font-medium text-[#111111]">
              {binaryStep.low <= binaryStep.high
                ? `low=${binaryStep.low} · high=${binaryStep.high}${
                    binaryStep.mid !== null ? ` · mid=${binaryStep.mid}` : ''
                  }`
                : `low(${binaryStep.low}) > high(${binaryStep.high}) · 구간 종료`}
            </span>
          </div>
          <span
            className={`rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${binaryBadge.className}`}
          >
            {binaryBadge.text}
          </span>
        </div>

        <p className="m-0 text-[13px] break-keep text-[#595959]">
          좌우 방향키로 이동 · Space 또는 Enter로 목표 선택
        </p>
        <div
          role="group"
          aria-label="이진 탐색 정렬 배열"
          onBlur={() => setTargetAnnouncement('')}
          className="flex flex-wrap gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5"
        >
          {dataset.map((value, idx) => {
            const isFound = binaryStep.foundIndex === idx;
            const isMid = binaryStep.mid === idx;
            const isLow = binaryStep.low === idx && binaryStep.low <= binaryStep.high;
            const isHigh = binaryStep.high === idx && binaryStep.low <= binaryStep.high;
            const isOutOfBounds = idx < binaryStep.low || idx > binaryStep.high;
            const isNewlyEliminated =
              binaryStep.eliminatedRange !== null &&
              idx >= binaryStep.eliminatedRange[0] &&
              idx <= binaryStep.eliminatedRange[1];
            const isChecked = binaryCheckedSet.has(idx);
            const isTargetTile = !params.targetMissing && idx === safeTargetIndex;

            const markers: string[] = [];
            if (isLow) markers.push('L');
            if (isMid) markers.push('M');
            if (isHigh) markers.push('H');
            const markerText = markers.join('·');

            let toneClass =
              'border-[rgba(17,17,17,0.28)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]';
            if (isFound) {
              toneClass =
                'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] ring-2 ring-[#111111]';
            } else if (isMid) {
              toneClass = 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
            } else if (isOutOfBounds) {
              toneClass =
                'border-dashed border-[#595959] bg-[#f4f4f4] text-[#595959]';
            } else if (isNewlyEliminated) {
              toneClass =
                'border-dashed border-[#595959] bg-[#f4f4f4] text-[#595959] line-through';
            } else if (isChecked) {
              toneClass = 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]';
            }

            return (
              <button
                key={idx}
                type="button"
                {...binaryTileProps(idx)}
                aria-pressed={isTargetTile}
                aria-label={`이진 탐색 인덱스 ${idx}, 값 ${value}${
                  markerText ? `, 포인터 ${markerText}` : ''
                }${isOutOfBounds ? ', 제외됨' : isNewlyEliminated ? ', 이번 단계에서 제외됨' : ''}`}
                onClick={(event) => handleSelectTile(idx, event.detail)}
                className={[
                  'inline-flex min-h-[44px] min-w-[48px] flex-col items-center justify-center rounded-[var(--r-sm)] border px-1.5 py-1 transition-colors',
                  toneClass,
                  isTargetTile && !isFound && !isOutOfBounds
                    ? 'ring-2 ring-inset ring-[#111111]'
                    : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'tabular-nums font-mono text-[13px] leading-none',
                    isFound || isMid
                      ? 'font-semibold text-[#dbe5ff]'
                      : markerText
                        ? 'font-semibold text-[#1a4be0]'
                        : 'text-[#595959]',
                  ].join(' ')}
                >
                  {markerText || idx}
                </span>
                <span className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold leading-none">
                  {value}
                </span>
              </button>
            );
          })}
        </div>

        <p className="m-0 text-base leading-relaxed text-[var(--p-muted)]">
          {binaryStep.label}
        </p>
      </article>

      {/* 3. Hash Search Stage */}
      <article
        aria-label="해시 탐색 시각화"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={headingClass}>
              3. 해시 탐색 —{' '}
              {params.hashMode === 'chaining'
                ? '체이닝 (Chaining)'
                : '선형 조사 (Linear Probing)'}
            </h2>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[var(--p-surface)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]">
              h(k) = k mod {params.tableSize}
            </span>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2 py-0.5 font-mono text-[13px] font-medium text-[#111111]">
              α = {hashTable.loadFactor.toFixed(2)} · 충돌{' '}
              {hashTable.collisionCount}건
            </span>
          </div>
          <span
            className={`rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium ${hashBadge.className}`}
          >
            {hashBadge.text}
          </span>
        </div>

        {params.hashMode === 'chaining' ? (
          <div
            aria-label="체이닝 해시 버킷 목록"
            className="grid grid-cols-1 gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 sm:grid-cols-2 xl:grid-cols-3"
          >
            {hashTable.buckets.map((bucket, bucketIdx) => {
              const isHome = bucketIdx === hashStep.homeBucket;
              const isCurrentBucket = bucketIdx === hashStep.currentBucket;
              const collisions = Math.max(0, bucket.length - 1);

              return (
                <div
                  key={bucketIdx}
                  className={[
                    'flex flex-col gap-1.5 rounded-[var(--r-sm)] border p-2.5 transition-colors',
                    isHome
                      ? 'border-[#1a4be0] bg-[#e9edf7]'
                      : 'border-[var(--p-line)] bg-[#ffffff]',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums font-mono text-[13px] font-semibold text-[#111111]">
                      버킷 [{bucketIdx}]
                      {isHome ? ' · 홈' : ''}
                    </span>
                    {collisions > 0 && (
                      <span className="tabular-nums rounded bg-[#f4f4f4] px-1.5 py-0.5 text-[13px] text-[#595959]">
                        충돌 ×{collisions}
                      </span>
                    )}
                  </div>

                  {bucket.length === 0 ? (
                    <span className="text-[13px] text-[#595959]">비어 있음</span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {bucket.map((entry, pos) => {
                        const isActiveNode =
                          isCurrentBucket && hashStep.chainPosition === pos;
                        const isFoundNode =
                          hashStep.foundBucket === bucketIdx &&
                          hashStep.foundIndex === entry.sourceIndex;
                        const wasPassed =
                          isCurrentBucket &&
                          ((hashStep.chainPosition !== null &&
                            pos < hashStep.chainPosition) ||
                            (hashStep.done &&
                              hashStep.foundIndex === null &&
                              hashStep.chainPosition === null));

                        let nodeClass =
                          'border-[var(--p-line)] bg-[#f4f4f4] text-[#111111]';
                        if (isFoundNode) {
                          nodeClass =
                            'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] ring-2 ring-[#111111]';
                        } else if (isActiveNode) {
                          nodeClass =
                            'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
                        } else if (wasPassed) {
                          nodeClass =
                            'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]';
                        }

                        return (
                          <span
                            key={`${entry.sourceIndex}-${entry.key}`}
                            className="inline-flex items-center gap-1"
                          >
                            {pos > 0 && (
                              <span
                                aria-hidden="true"
                                className="text-[13px] text-[#595959]"
                              >
                                →
                              </span>
                            )}
                            <span
                              className={`tabular-nums rounded border px-2 py-0.5 font-mono text-[14px] font-medium ${nodeClass}`}
                            >
                              {entry.key}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--p-muted)]">
              <span>
                배치됨: {hashTable.placedCount} / {hashTable.tableSize}칸
                {hashTable.unplacedCount > 0
                  ? ` (미배치 ${hashTable.unplacedCount}개)`
                  : ''}
              </span>
              <span>
                충돌 시 오른쪽 슬롯으로 이동 · [{params.tableSize - 1}] 다음은
                [0]으로 순환
              </span>
            </div>

            <div
              aria-label="선형 조사 해시 슬롯 격자"
              className="flex flex-wrap gap-2"
            >
              {hashTable.slots.map((entry, slotIdx) => {
                const isHome = slotIdx === hashStep.homeBucket;
                const isCurrent = slotIdx === hashStep.currentBucket;
                const isFound = hashStep.foundBucket === slotIdx;
                const probeOrder = probedOrderMap.get(slotIdx);
                const isDisplaced =
                  entry !== null && entry.homeBucket !== slotIdx;

                let slotClass =
                  'border-[var(--p-line)] bg-[#ffffff] text-[#111111]';
                if (isFound) {
                  slotClass =
                    'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] ring-2 ring-[#111111]';
                } else if (isCurrent) {
                  slotClass = 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
                } else if (probeOrder !== undefined) {
                  slotClass = 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]';
                } else if (isHome) {
                  slotClass = 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]';
                } else if (entry === null) {
                  slotClass =
                    'border-dashed border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]';
                }

                return (
                  <div
                    key={slotIdx}
                    className={`flex min-w-[66px] flex-col items-center rounded-[var(--r-sm)] border px-2 py-1.5 transition-colors ${slotClass}`}
                  >
                    <span
                      className={[
                        'tabular-nums font-mono text-[13px] leading-tight',
                        isFound || isCurrent
                          ? 'text-[#dbe5ff]'
                          : 'text-[#595959]',
                      ].join(' ')}
                    >
                      [{slotIdx}]
                      {probeOrder !== undefined ? ` #${probeOrder}` : ''}
                    </span>
                    <span className="tabular-nums font-mono text-[15px] font-semibold leading-tight">
                      {entry !== null ? entry.key : '빈 칸'}
                    </span>
                    {isDisplaced && entry !== null && (
                      <span
                        className={[
                          'tabular-nums font-mono text-[13px] leading-tight',
                          isFound || isCurrent
                            ? 'text-[#dbe5ff]'
                            : 'text-[#1a4be0]',
                        ].join(' ')}
                      >
                        h={entry.homeBucket}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="m-0 text-base leading-relaxed text-[var(--p-muted)]">
          {hashStep.label}
        </p>
      </article>

      {/* Misconception check callouts */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <h3 className="text-[15px] font-medium text-[#111111]">
            오개념 확인 · 데이터가 2배 늘면 이진 탐색도 2배 느려질까?
          </h3>
          <p className="mt-1.5 mb-0 text-base leading-relaxed text-[var(--p-muted)]">
            현재 <code className="font-mono text-[#111111]">n={params.size}</code>
            에서 선형 탐색 최악은{' '}
            <strong className="tabular-nums text-[#111111]">
              {params.size}회 → {params.size * 2}회
            </strong>
            (2배)로 늘어나지만, 이진 탐색 최악은 매 단계 절반을 버리므로{' '}
            <strong className="tabular-nums text-[#1a4be0]">
              {binaryWorstNow}회 → {binaryWorstDouble}회
            </strong>
            로 단 1회만 늘어납니다.
          </p>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <h3 className="text-[15px] font-medium text-[#111111]">
            오개념 확인 · 해시 탐색은 충돌이 나도 항상 비교 1회일까?
          </h3>
          <p className="mt-1.5 mb-0 text-base leading-relaxed text-[var(--p-muted)]">
            아니요. 현재 적재율{' '}
            <strong className="tabular-nums text-[#111111]">
              α={hashTable.loadFactor.toFixed(2)}
            </strong>
            에서 충돌이{' '}
            <strong className="tabular-nums text-[#111111]">
              {hashTable.collisionCount}건
            </strong>{' '}
            발생했고, 목표값 <code className="font-mono">{target}</code> 탐색은
            키 비교{' '}
            <strong className="tabular-nums text-[#1a4be0]">
              {finalHash.comparisons}회
            </strong>
            (탐사 {finalHash.probeCount}회)가 걸렸습니다. 충돌이 한곳에 몰리면
            최악 <code className="font-mono text-[#111111]">O(n)</code>까지
            늘어납니다.
          </p>
        </div>
      </div>
    </section>
  );
}
