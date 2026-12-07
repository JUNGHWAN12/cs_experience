import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BasketTransaction } from '../../../content/datasets';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  MAX_CONFIDENCE_LIMIT,
  MAX_SUPPORT_LIMIT,
  MAX_TRANSACTIONS,
  MIN_CONFIDENCE_LIMIT,
  MIN_SUPPORT_LIMIT,
  cloneTransactions,
  formatItemset,
  formatPercent,
  formatRuleInterpretation,
  getBasketDataset,
  parseAprioriBasketParams,
  runApriori,
  sortRules,
  type AprioriBasketParams,
  type AprioriCandidate,
  type AprioriResult,
  type AprioriStep,
  type AssociationRule,
  type BasketDatasetId,
  type LiftRelation,
  type RuleSortBy,
} from '../engine';

interface ScopedBasketState {
  scopeKey: string;
  params: AprioriBasketParams;
  transactions: BasketTransaction[];
  nextTxSeq: number;
  draftItems: string[];
  showBelowConfidence: boolean;
  selectedRuleId: string | null;
  isCustomTransactions: boolean;
}

const DATASET_OPTIONS: readonly { id: BasketDatasetId; label: string }[] = [
  { id: 'school-canteen', label: '학교 매점 12거래' },
  { id: 'convenience-store', label: '편의점 10거래' },
];

const SORT_OPTIONS: readonly { id: RuleSortBy; label: string }[] = [
  { id: 'lift', label: '향상도 (Lift)' },
  { id: 'confidence', label: '신뢰도 (Confidence)' },
  { id: 'support', label: '지지도 (Support)' },
];

function createInitialState(
  scopeKey: string,
  rawInitial: unknown,
): ScopedBasketState {
  const params = parseAprioriBasketParams(rawInitial);
  const dataset = getBasketDataset(params.datasetId);
  return {
    scopeKey,
    params,
    transactions: cloneTransactions(dataset.transactions),
    nextTxSeq: dataset.transactions.length + 1,
    draftItems: [],
    showBelowConfidence: false,
    selectedRuleId: null,
    isCustomTransactions: false,
  };
}

function toParamsRecord(params: AprioriBasketParams): Record<string, unknown> {
  return {
    minSupport: params.minSupport,
    minConfidence: params.minConfidence,
    datasetId: params.datasetId,
    sortBy: params.sortBy,
  };
}

function formatTxId(datasetId: BasketDatasetId, seq: number): string {
  const prefix = datasetId === 'convenience-store' ? 'C' : 'T';
  return `${prefix}${String(seq).padStart(2, '0')}`;
}

function getSortLabel(sortBy: RuleSortBy): string {
  return SORT_OPTIONS.find((option) => option.id === sortBy)?.label ?? sortBy;
}

function getRelationMeta(relation: LiftRelation): {
  label: string;
  className: string;
} {
  if (relation === 'positive') {
    return {
      label: '양의 상관 (>1)',
      className: 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
    };
  }
  if (relation === 'independent') {
    return {
      label: '독립 (≈1)',
      className: 'border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]',
    };
  }
  return {
    label: '음의 상관 (<1)',
    className: 'border-dashed border-[#111111] bg-[#ffffff] text-[#111111]',
  };
}

function getCandidateBadge(candidate: AprioriCandidate): {
  label: string;
  className: string;
} {
  if (candidate.status === 'frequent') {
    return {
      label: '빈발 유지',
      className: 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
    };
  }
  if (candidate.status === 'pruned-subset') {
    return {
      label: '하향 폐쇄성 사전 가지치기',
      className: 'border-dashed border-[#111111] bg-[#ffffff] text-[#111111]',
    };
  }
  return {
    label: '지지도 미달 제외',
    className:
      'border-dashed border-[rgba(17,17,17,0.35)] bg-[#f4f4f4] text-[#595959]',
  };
}

function buildSummary(
  params: AprioriBasketParams,
  datasetTitle: string,
  seed: number,
  result: AprioriResult,
  topPassedRule: AssociationRule | undefined,
  activeStep: AprioriStep | undefined,
  currentStep: number,
  isCustomTransactions: boolean,
): LabExperimentSummary {
  const topRuleText = topPassedRule
    ? `${formatItemset(topPassedRule.antecedent)} → ${formatItemset(topPassedRule.consequent)} (Lift ${topPassedRule.lift.toFixed(2)})`
    : '없음';
  const stepValue =
    result.steps.length > 0 && activeStep
      ? `${currentStep + 1} / ${result.steps.length} (${activeStep.code})`
      : '0 / 0 (거래 없음)';

  const observationNote =
    result.totalTransactions === 0
      ? '현재 거래 데이터가 0건입니다. 거래를 추가하거나 기본 거래를 복원해 연관 규칙을 계산해 보세요.'
      : topPassedRule
        ? formatRuleInterpretation(topPassedRule, result.totalTransactions)
        : `거래 ${result.totalTransactions}건에서 최소 지지도 ${formatPercent(params.minSupport, 0)}, 최소 신뢰도 ${formatPercent(params.minConfidence, 0)}를 동시에 만족하는 규칙이 없습니다.`;

  return {
    labTitle: '연관 분석(장바구니 분석) 랩',
    presetLabel: '지지도 · 신뢰도 · 향상도 & Apriori',
    seed,
    params: [
      { label: '데이터셋', value: datasetTitle },
      {
        label: '최소 지지도 (minSupport)',
        value: `${formatPercent(params.minSupport, 0)} (${params.minSupport.toFixed(2)})`,
      },
      {
        label: '최소 신뢰도 (minConfidence)',
        value: `${formatPercent(params.minConfidence, 0)} (${params.minConfidence.toFixed(2)})`,
      },
      { label: '규칙 정렬 기준', value: getSortLabel(params.sortBy) },
    ],
    metrics: [
      {
        label: '거래 수',
        value: `${result.totalTransactions}건${isCustomTransactions ? ' (편집됨)' : ''}`,
      },
      {
        label: '빈발 항목 집합 수',
        value: `${result.totalFrequentItemsets}개`,
      },
      {
        label: '스캔 후보 / 전체 가능 조합',
        value: `${result.totalScannedCandidates} / ${result.maxPossibleItemsets}개`,
      },
      {
        label: '하향 폐쇄성 사전 가지치기',
        value: `${result.totalPrunedBySubset}개`,
      },
      {
        label: '통과 연관 규칙 수',
        value: `${result.passedRules.length}개 (후보 ${result.allCandidateRules.length}개)`,
      },
      { label: '대표 규칙 (1위)', value: topRuleText },
      { label: 'Apriori 진행 단계', value: stepValue },
    ],
    observationNote,
    reproduceUrl: '',
  };
}

export default function AprioriBasketPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const activePreset = presetId === 'apriori-basket' ? 'apriori-basket' : 'apriori-basket';
  const scopeKey = `${activePreset}:${resetSignal}`;

  const [state, setState] = useState<ScopedBasketState>(() =>
    createInitialState(scopeKey, initialParams),
  );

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
    setState((prev) =>
      prev.scopeKey === scopeKey
        ? prev
        : createInitialState(scopeKey, nextInitial),
    );
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;
  const { params, transactions, draftItems, showBelowConfidence } = state;

  const dataset = useMemo(
    () => getBasketDataset(params.datasetId),
    [params.datasetId],
  );

  const result = useMemo(
    () =>
      runApriori(
        transactions,
        dataset.catalog,
        params.minSupport,
        params.minConfidence,
        3,
      ),
    [transactions, dataset.catalog, params.minSupport, params.minConfidence],
  );

  const sortedPassedRules = useMemo(
    () => sortRules(result.passedRules, params.sortBy),
    [result.passedRules, params.sortBy],
  );

  const visibleRules = useMemo(
    () =>
      showBelowConfidence
        ? sortRules(result.allCandidateRules, params.sortBy)
        : sortedPassedRules,
    [
      showBelowConfidence,
      result.allCandidateRules,
      params.sortBy,
      sortedPassedRules,
    ],
  );

  const selectedRule = useMemo(() => {
    if (visibleRules.length === 0) {
      return null;
    }
    if (state.selectedRuleId) {
      const matched = visibleRules.find(
        (rule) => rule.id === state.selectedRuleId,
      );
      if (matched) {
        return matched;
      }
    }
    return visibleRules[0];
  }, [visibleRules, state.selectedRuleId]);

  const player = useStepPlayer(result.steps.length, 700);
  const resetPlayer = player.reset;

  const txSignature = useMemo(
    () => transactions.map((tx) => `${tx.id}:${tx.items.join(',')}`).join('|'),
    [transactions],
  );
  const playbackResetKey = `${scopeKey}:${params.datasetId}:${params.minSupport}:${txSignature}`;

  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const activeStep =
    result.steps.length > 0
      ? result.steps[Math.min(player.currentStep, result.steps.length - 1)]
      : undefined;

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel:
        result.steps.length > 0 && activeStep
          ? `${player.currentStep + 1} / ${player.totalSteps} · ${activeStep.code}`
          : '거래 없음',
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
      result.steps.length,
      activeStep,
    ],
  );

  // Sync playback state (re-emits on resetSignal even at step 0)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, scopeKey, resetSignal, isSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Sync URL params (strictly decoupled from player.currentStep)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), seed);
  }, [params, seed, scopeKey, resetSignal, isSynced]);

  // Sync experiment summary (re-emits on resetSignal even at step 0)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(
        params,
        dataset.title,
        seed,
        result,
        sortedPassedRules[0],
        activeStep,
        player.currentStep,
        state.isCustomTransactions,
      ),
    );
  }, [
    params,
    dataset.title,
    seed,
    result,
    sortedPassedRules,
    activeStep,
    player.currentStep,
    state.isCustomTransactions,
    scopeKey,
    resetSignal,
    isSynced,
  ]);

  const handleSelectDataset = useCallback((datasetId: BasketDatasetId) => {
    setState((prev) => {
      if (prev.params.datasetId === datasetId) {
        return prev;
      }
      const nextDataset = getBasketDataset(datasetId);
      return {
        ...prev,
        params: { ...prev.params, datasetId },
        transactions: cloneTransactions(nextDataset.transactions),
        nextTxSeq: nextDataset.transactions.length + 1,
        draftItems: [],
        selectedRuleId: null,
        isCustomTransactions: false,
      };
    });
  }, []);

  const handleSupportChange = useCallback((value: number) => {
    if (!Number.isFinite(value)) {
      return;
    }
    const clamped =
      Math.round(
        Math.min(MAX_SUPPORT_LIMIT, Math.max(MIN_SUPPORT_LIMIT, value)) * 100,
      ) / 100;
    setState((prev) =>
      prev.params.minSupport === clamped
        ? prev
        : { ...prev, params: { ...prev.params, minSupport: clamped } },
    );
  }, []);

  const handleConfidenceChange = useCallback((value: number) => {
    if (!Number.isFinite(value)) {
      return;
    }
    const clamped =
      Math.round(
        Math.min(MAX_CONFIDENCE_LIMIT, Math.max(MIN_CONFIDENCE_LIMIT, value)) *
          100,
      ) / 100;
    setState((prev) =>
      prev.params.minConfidence === clamped
        ? prev
        : { ...prev, params: { ...prev.params, minConfidence: clamped } },
    );
  }, []);

  const handleSortChange = useCallback((sortBy: RuleSortBy) => {
    setState((prev) =>
      prev.params.sortBy === sortBy
        ? prev
        : { ...prev, params: { ...prev.params, sortBy } },
    );
  }, []);

  const handleToggleDraftItem = useCallback((item: string) => {
    setState((prev) => {
      const exists = prev.draftItems.includes(item);
      const nextDraft = exists
        ? prev.draftItems.filter((entry) => entry !== item)
        : [...prev.draftItems, item];
      return { ...prev, draftItems: nextDraft };
    });
  }, []);

  const handleAddTransaction = useCallback(() => {
    setState((prev) => {
      if (
        prev.draftItems.length === 0 ||
        prev.transactions.length >= MAX_TRANSACTIONS
      ) {
        return prev;
      }
      const currentCatalog = getBasketDataset(prev.params.datasetId).catalog;
      const orderedItems = currentCatalog.filter((item) =>
        prev.draftItems.includes(item),
      );
      const nextTx: BasketTransaction = {
        id: formatTxId(prev.params.datasetId, prev.nextTxSeq),
        items: orderedItems.length > 0 ? orderedItems : [...prev.draftItems],
      };
      return {
        ...prev,
        transactions: [...prev.transactions, nextTx],
        nextTxSeq: prev.nextTxSeq + 1,
        draftItems: [],
        isCustomTransactions: true,
      };
    });
  }, []);

  const handleToggleTxItem = useCallback((txId: string, item: string) => {
    setState((prev) => {
      const currentCatalog = getBasketDataset(prev.params.datasetId).catalog;
      const nextTransactions = prev.transactions.map((tx) => {
        if (tx.id !== txId) {
          return tx;
        }
        const hasItem = tx.items.includes(item);
        const updated = hasItem
          ? tx.items.filter((entry) => entry !== item)
          : [...tx.items, item];
        const ordered = currentCatalog.filter((cat) => updated.includes(cat));
        const extras = updated.filter((entry) => !currentCatalog.includes(entry));
        return { ...tx, items: [...ordered, ...extras] };
      });
      return {
        ...prev,
        transactions: nextTransactions,
        isCustomTransactions: true,
      };
    });
  }, []);

  const handleDeleteTransaction = useCallback((txId: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== txId),
      isCustomTransactions: true,
    }));
  }, []);

  const handleRestoreTransactions = useCallback(() => {
    setState((prev) => {
      const currentDataset = getBasketDataset(prev.params.datasetId);
      return {
        ...prev,
        transactions: cloneTransactions(currentDataset.transactions),
        nextTxSeq: currentDataset.transactions.length + 1,
        draftItems: [],
        isCustomTransactions: false,
      };
    });
  }, []);

  const scanSavedRatio =
    result.maxPossibleItemsets > 0
      ? Math.max(
          0,
          (result.maxPossibleItemsets - result.totalScannedCandidates) /
            result.maxPossibleItemsets,
        )
      : 0;
  const filteredOutRuleCount =
    result.allCandidateRules.length - result.passedRules.length;
  const proseClass = presentationMode ? 'text-base md:text-lg' : 'text-base';
  const pruningTip =
    params.datasetId === 'school-canteen'
      ? '팁: 최소 지지도를 25%로 낮추면 {삼각김밥, 컵라면, 생수}가 {컵라면, 생수} 미빈발 때문에 스캔 전에 가지치기됩니다.'
      : '팁: 최소 지지도를 20%로 낮추면 {아메리카노, 샌드위치, 생수} 사전 가지치기와 Lift=1(독립)·Lift<1(음의 상관) 규칙을 함께 볼 수 있습니다.';

  return (
    <section
      data-lab-id="association-lab"
      data-preset-id={activePreset}
      className="space-y-6 text-[#111111]"
    >
      {/* 헤더 · 출처 배지 (S5) · 데이터셋 선택 */}
      <div className="rounded-[12px] border border-[var(--p-line)] bg-[#f4f4f4] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--p-line)] bg-[#ffffff] px-3 py-1.5 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{dataset.sourceLabel}</span>
          </span>

          <div
            role="group"
            aria-label="장바구니 데이터셋 선택"
            className="flex flex-wrap gap-2"
          >
            {DATASET_OPTIONS.map((option) => {
              const active = params.datasetId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectDataset(option.id)}
                  className={`min-h-[44px] rounded-[8px] border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                    active
                      ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className={`${proseClass} leading-relaxed text-[#111111] break-words`}>
          {dataset.description}
        </p>

        {/* 임계값 슬라이더 */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="apriori-min-support"
                className="text-[14px] font-medium text-[#111111]"
              >
                최소 지지도 (minSupport)
              </label>
              <span className="tabular-nums text-[14px] font-semibold text-[#1a4be0]">
                {formatPercent(params.minSupport, 0)} (
                {params.minSupport.toFixed(2)})
                {result.totalTransactions > 0
                  ? ` · ${result.minSupportCount}/${result.totalTransactions}건 이상`
                  : ''}
              </span>
            </div>
            <input
              id="apriori-min-support"
              type="range"
              min={MIN_SUPPORT_LIMIT}
              max={MAX_SUPPORT_LIMIT}
              step={0.05}
              value={params.minSupport}
              onChange={(event) =>
                handleSupportChange(Number(event.target.value))
              }
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <p className="text-[13px] text-[#595959] break-words">
              전체 거래 중 함께 등장하는 비율 P(A ∩ B). 낮출수록 후보가 늘고
              희귀 규칙이 드러납니다.
            </p>
          </div>

          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="apriori-min-confidence"
                className="text-[14px] font-medium text-[#111111]"
              >
                최소 신뢰도 (minConfidence)
              </label>
              <span className="tabular-nums text-[14px] font-semibold text-[#1a4be0]">
                {formatPercent(params.minConfidence, 0)} (
                {params.minConfidence.toFixed(2)})
              </span>
            </div>
            <input
              id="apriori-min-confidence"
              type="range"
              min={MIN_CONFIDENCE_LIMIT}
              max={MAX_CONFIDENCE_LIMIT}
              step={0.05}
              value={params.minConfidence}
              onChange={(event) =>
                handleConfidenceChange(Number(event.target.value))
              }
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <p className="text-[13px] text-[#595959] break-words">
              A를 산 거래 중 B도 함께 산 조건부 비율 P(B | A). B가 원래 많이
              팔리면 높아도 Lift &lt; 1일 수 있습니다.
            </p>
          </div>
        </div>
      </div>

      {/* KPI 요약 스트립 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="text-[13px] text-[#595959]">
            전체 가능 조합 수 (2<sup>{result.catalogSize}</sup> − 1)
          </div>
          <div className="mt-1 tabular-nums text-xl font-semibold text-[#111111]">
            {result.maxPossibleItemsets}개
          </div>
          <div className="mt-1 text-[13px] text-[#595959]">
            품목 {result.catalogSize}개 기준 비공집합
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="text-[13px] text-[#595959]">실제 스캔 후보 수</div>
          <div className="mt-1 tabular-nums text-xl font-semibold text-[#1a4be0]">
            {result.totalScannedCandidates}개
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[#595959]">
            전수 탐색 대비 {formatPercent(scanSavedRatio, 1)} 생략
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="text-[13px] text-[#595959]">사전 가지치기 수</div>
          <div className="mt-1 tabular-nums text-xl font-semibold text-[#111111]">
            {result.totalPrunedBySubset}개
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[#595959]">
            지지도 미달 제외 {result.totalPrunedBySupport}개
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="text-[13px] text-[#595959]">통과 연관 규칙 / 거래</div>
          <div className="mt-1 tabular-nums text-xl font-semibold text-[#111111]">
            {result.passedRules.length}개 / {result.totalTransactions}건
          </div>
          <div className="mt-1 tabular-nums text-[13px] text-[#595959]">
            빈발 집합 {result.totalFrequentItemsets}개 · 후보 규칙{' '}
            {result.allCandidateRules.length}개
          </div>
        </div>
      </div>

      {/* Apriori 단계별 가지치기 시각화 */}
      <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-medium text-[#111111]">
            Apriori 단계별 후보 생성 · 가지치기
          </h3>
          {activeStep && (
            <span className="tabular-nums rounded-full border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-medium text-[#111111]">
              단계 {player.currentStep + 1} / {result.steps.length} ·{' '}
              {activeStep.code}
            </span>
          )}
        </div>

        {result.steps.length === 0 ? (
          <div className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.3)] bg-[#f4f4f4] p-5 text-center space-y-3">
            <p className={`${proseClass} text-[#595959]`}>
              거래 데이터가 0건이라 Apriori 단계를 계산할 수 없습니다. 아래에서
              거래를 추가하거나 기본 거래를 복원해 보세요.
            </p>
            <button
              type="button"
              onClick={handleRestoreTransactions}
              className="min-h-[44px] rounded-[8px] border border-[#1a4be0] bg-[#1a4be0] px-4 py-2 text-[14px] font-medium text-[#ffffff]"
            >
              기본 거래 복원
            </button>
          </div>
        ) : (
          <>
            <div
              role="group"
              aria-label="Apriori 실행 단계 이동"
              className="flex flex-wrap gap-2"
            >
              {result.steps.map((step, idx) => {
                const isCurrent = idx === player.currentStep;
                return (
                  <button
                    key={step.code}
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => player.onSeek(idx)}
                    className={`min-h-[44px] rounded-[8px] border px-3 py-1.5 text-[14px] font-medium tabular-nums transition-colors ${
                      isCurrent
                        ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {step.code === 'RULES' ? '규칙 완료' : step.code}
                  </button>
                );
              })}
            </div>

            {activeStep && (
              <div className="space-y-4">
                <div className="rounded-[8px] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#111111]">
                      {activeStep.title}
                    </span>
                    <span className="tabular-nums text-[13px] text-[#595959]">
                      스캔 {activeStep.scannedCount} · 사전 가지치기{' '}
                      {activeStep.prunedBySubsetCount} · 지지도 미달{' '}
                      {activeStep.prunedBySupportCount} · 빈발{' '}
                      {activeStep.frequentCount}
                    </span>
                  </div>
                  <p className={`${proseClass} text-[#111111] break-words`}>
                    {activeStep.description}
                  </p>
                </div>

                {activeStep.phase === 'rules' ? (
                  <div className="rounded-[8px] border border-[#1a4be0] bg-[#e9edf7] p-4 space-y-2">
                    <div className="text-[15px] font-medium text-[#111111]">
                      규칙 생성 재료가 된 빈발 항목 집합 (k ≥ 2):{' '}
                      <span className="tabular-nums font-semibold text-[#1a4be0]">
                        {activeStep.candidates.length}개
                      </span>
                    </div>
                    {activeStep.candidates.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {activeStep.candidates.map((item) => (
                          <span
                            key={item.key}
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#1a4be0] bg-[#ffffff] px-3 py-1.5 text-[14px] tabular-nums text-[#111111]"
                          >
                            <span>{formatItemset(item.items)}</span>
                            <span className="text-[13px] text-[#595959]">
                              {item.count}/{result.totalTransactions} (
                              {formatPercent(item.support)})
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[14px] text-[#595959]">
                        크기 2 이상 빈발 집합이 없습니다. 최소 지지도를 낮추거나
                        함께 구매되는 거래를 추가해 보세요.
                      </p>
                    )}
                  </div>
                ) : activeStep.candidates.length === 0 ? (
                  <p className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.3)] bg-[#f4f4f4] p-4 text-[14px] text-[#595959]">
                    이 단계에서 유지된 빈발 항목 집합이 없습니다.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[var(--p-line)] text-[13px] font-medium text-[#595959]">
                          <th className="py-2.5 pr-3">항목 집합</th>
                          <th className="py-2.5 px-3 w-[40%]">
                            지지도 막대 (기준 {formatPercent(params.minSupport, 0)})
                          </th>
                          <th className="py-2.5 px-3 text-right">빈도 / 비율</th>
                          <th className="py-2.5 pl-3">판정</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--p-line)] text-[14px]">
                        {activeStep.candidates.map((candidate) => {
                          const badge = getCandidateBadge(candidate);
                          const isPrePruned =
                            candidate.status === 'pruned-subset';
                          const isFrequent = candidate.status === 'frequent';
                          const barWidth = Math.min(
                            100,
                            Math.max(0, candidate.support * 100),
                          );
                          const thresholdLeft = Math.min(
                            100,
                            Math.max(0, params.minSupport * 100),
                          );

                          return (
                            <tr
                              key={candidate.key}
                              className={isFrequent ? 'bg-[#ffffff]' : 'bg-[#f4f4f4]/60'}
                            >
                              <td className="py-2.5 pr-3 font-medium text-[#111111] break-words">
                                <div>{formatItemset(candidate.items)}</div>
                                {candidate.missingSubset && (
                                  <div className="mt-0.5 text-[13px] font-normal text-[#595959]">
                                    미빈발 부분집합:{' '}
                                    {formatItemset(candidate.missingSubset)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="relative h-5 w-full overflow-hidden rounded-[4px] border border-[var(--p-line)] bg-[#f4f4f4]">
                                  {!isPrePruned && (
                                    <div
                                      className={`h-full ${
                                        isFrequent
                                          ? 'bg-[#1a4be0]'
                                          : 'bg-[#595959]/45'
                                      }`}
                                      style={{ width: `${barWidth}%` }}
                                    />
                                  )}
                                  <div
                                    aria-hidden="true"
                                    className="absolute top-0 bottom-0 w-[2px] bg-[#111111]"
                                    style={{ left: `${thresholdLeft}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-[#111111] whitespace-nowrap">
                                {isPrePruned ? (
                                  <span className="text-[13px] text-[#595959]">
                                    스캔 생략
                                  </span>
                                ) : (
                                  `${candidate.count} / ${result.totalTransactions} (${formatPercent(candidate.support)})`
                                )}
                              </td>
                              <td className="py-2.5 pl-3">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {result.totalPrunedBySubset === 0 && (
                  <p className="text-[13px] text-[#595959] break-words">
                    {pruningTip}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 연관 규칙 결과표 + 선택 규칙 해석 카드 */}
      <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-medium text-[#111111]">
            연관 규칙 결과표 (A → B)
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="apriori-sort-by"
              className="text-[14px] text-[#595959]"
            >
              정렬
            </label>
            <select
              id="apriori-sort-by"
              value={params.sortBy}
              onChange={(event) =>
                handleSortChange(event.target.value as RuleSortBy)
              }
              className="min-h-[44px] rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] px-3 py-2 text-[14px] text-[#111111]"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={showBelowConfidence}
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  showBelowConfidence: !prev.showBelowConfidence,
                }))
              }
              className={`min-h-[44px] rounded-[8px] border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                showBelowConfidence
                  ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                  : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#111111] hover:border-[#111111]'
              }`}
            >
              신뢰도 미달 규칙도 보기 ({filteredOutRuleCount})
            </button>
          </div>
        </div>

        {visibleRules.length === 0 ? (
          <div className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.3)] bg-[#f4f4f4] p-4 space-y-1">
            <p className={`${proseClass} text-[#111111]`}>
              {result.allCandidateRules.length > 0
                ? `최소 신뢰도 ${formatPercent(params.minConfidence, 0)}를 통과한 규칙이 없습니다. 위의 "신뢰도 미달 규칙도 보기"를 켜거나 신뢰도 슬라이더를 낮춰 보세요.`
                : '표시할 연관 규칙이 없습니다. 최소 지지도를 낮추거나 거래 데이터를 편집해 보세요.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--p-line)] text-[13px] font-medium text-[#595959]">
                    <th className="py-2.5 pr-3">규칙 (클릭해 해석 보기)</th>
                    <th className="py-2.5 px-3 text-right">지지도</th>
                    <th className="py-2.5 px-3 text-right">신뢰도</th>
                    <th className="py-2.5 px-3 text-right">향상도 (Lift)</th>
                    <th className="py-2.5 px-3">상관 관계</th>
                    <th className="py-2.5 pl-3">신뢰도 판정</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--p-line)] text-[14px]">
                  {visibleRules.map((rule) => {
                    const isSelected = selectedRule?.id === rule.id;
                    const relationMeta = getRelationMeta(rule.relation);
                    const ruleText = `${formatItemset(rule.antecedent)} → ${formatItemset(rule.consequent)}`;
                    return (
                      <tr
                        key={rule.id}
                        className={
                          isSelected
                            ? 'bg-[#e9edf7]'
                            : rule.passesConfidence
                              ? 'bg-[#ffffff]'
                              : 'bg-[#f4f4f4]/60'
                        }
                      >
                        <td className="py-1.5 pr-3">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              setState((prev) => ({
                                ...prev,
                                selectedRuleId: rule.id,
                              }))
                            }
                            className={`min-h-[44px] w-full rounded-[8px] px-2.5 py-2 text-left text-[14px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-[#1a4be0] text-[#ffffff]'
                                : 'text-[#111111] hover:bg-[#f4f4f4]'
                            }`}
                          >
                            {ruleText}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          {formatPercent(rule.support)}{' '}
                          <span className="text-[13px] text-[#595959]">
                            ({rule.count}/{result.totalTransactions})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          {formatPercent(rule.confidence)}{' '}
                          <span className="text-[13px] text-[#595959]">
                            ({rule.count}/{rule.countA})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#111111] whitespace-nowrap">
                          {rule.lift.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${relationMeta.className}`}
                          >
                            {relationMeta.label}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${
                              rule.passesConfidence
                                ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                                : 'border-dashed border-[rgba(17,17,17,0.35)] bg-[#ffffff] text-[#595959]'
                            }`}
                          >
                            {rule.passesConfidence ? '통과' : '미달'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selectedRule && (
              <div
                aria-label="선택 규칙 해석 카드"
                className="rounded-[12px] border border-[#1a4be0] bg-[#f4f4f4] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-base font-semibold text-[#111111] break-words">
                    선택 규칙 해석: {formatItemset(selectedRule.antecedent)} →{' '}
                    {formatItemset(selectedRule.consequent)}
                  </div>
                  <span
                    className={`rounded-full border px-3 py-0.5 text-[13px] font-medium ${getRelationMeta(selectedRule.relation).className}`}
                  >
                    {getRelationMeta(selectedRule.relation).label}
                  </span>
                </div>

                <p className={`${proseClass} leading-relaxed text-[#111111] break-words`}>
                  {formatRuleInterpretation(
                    selectedRule,
                    result.totalTransactions,
                  )}
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3 space-y-1">
                    <div className="text-[13px] font-medium text-[#595959]">
                      지지도 (Support) = P(A ∩ B)
                    </div>
                    <div className="tabular-nums text-[15px] font-semibold text-[#111111]">
                      {selectedRule.count} / {result.totalTransactions} ={' '}
                      {formatPercent(selectedRule.support)}
                    </div>
                    <div className="tabular-nums text-[13px] text-[#595959]">
                      기준 {formatPercent(params.minSupport, 0)} 이상 통과
                    </div>
                  </div>

                  <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3 space-y-1">
                    <div className="text-[13px] font-medium text-[#595959]">
                      신뢰도 (Confidence) = P(B | A)
                    </div>
                    <div className="tabular-nums text-[15px] font-semibold text-[#111111]">
                      {selectedRule.count} / {selectedRule.countA} ={' '}
                      {formatPercent(selectedRule.confidence)}
                    </div>
                    <div className="tabular-nums text-[13px] text-[#595959]">
                      기준 {formatPercent(params.minConfidence, 0)}{' '}
                      {selectedRule.passesConfidence ? '통과' : '미달 (참고 표시)'}
                    </div>
                  </div>

                  <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3 space-y-1">
                    <div className="text-[13px] font-medium text-[#595959]">
                      향상도 (Lift) = Conf / P(B)
                    </div>
                    <div className="tabular-nums text-[15px] font-semibold text-[#1a4be0]">
                      ({selectedRule.count}/{selectedRule.countA}) ÷ (
                      {selectedRule.countB}/{result.totalTransactions}) ={' '}
                      {selectedRule.lift.toFixed(2)}
                    </div>
                    <div className="tabular-nums text-[13px] text-[#595959]">
                      B 단독 구매율 P(B) = {formatPercent(selectedRule.supportB)}
                    </div>
                  </div>
                </div>

                {selectedRule.relation === 'negative' && (
                  <p className="text-[13px] text-[#111111] break-words">
                    주의: {formatItemset(selectedRule.consequent)}의 전체 구매율(
                    {formatPercent(selectedRule.supportB)})보다{' '}
                    {formatItemset(selectedRule.antecedent)} 구매 시의 조건부
                    구매율({formatPercent(selectedRule.confidence)})이 더 낮아
                    Lift &lt; 1입니다. 신뢰도만 높다고 추천하면 오판할 수
                    있습니다.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 인터랙티브 거래(장바구니) 편집기 */}
      <div className="rounded-[12px] border border-[var(--p-line)] bg-[#ffffff] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-medium text-[#111111]">
              거래(장바구니) 데이터 편집기
            </h3>
            <p className="text-[13px] text-[#595959] tabular-nums">
              현재 {transactions.length} / {MAX_TRANSACTIONS}건
              {state.isCustomTransactions ? ' · 사용자 편집 중' : ' · 기본 데이터'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRestoreTransactions}
            disabled={!state.isCustomTransactions}
            className="min-h-[44px] rounded-[8px] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] font-medium text-[#111111] disabled:cursor-not-allowed disabled:opacity-50"
          >
            기본 거래 복원
          </button>
        </div>

        {/* 빠른 거래 추가 바 */}
        <div className="rounded-[8px] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5 space-y-3">
          <div className="text-[14px] font-medium text-[#111111]">
            새 거래 추가 (품목을 1개 이상 선택하세요)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dataset.catalog.map((item) => {
              const selected = draftItems.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleToggleDraftItem(item)}
                  className={`min-h-[44px] rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-colors ${
                    selected
                      ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                  }`}
                >
                  {selected ? `✓ ${item}` : `+ ${item}`}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleAddTransaction}
              disabled={
                draftItems.length === 0 ||
                transactions.length >= MAX_TRANSACTIONS
              }
              className="min-h-[44px] rounded-[8px] border border-[#111111] bg-[#111111] px-4 py-2 text-[14px] font-medium text-[#ffffff] disabled:cursor-not-allowed disabled:opacity-40"
            >
              거래 추가
            </button>
          </div>
          {transactions.length >= MAX_TRANSACTIONS && (
            <p className="text-[13px] text-[#595959]">
              최대 {MAX_TRANSACTIONS}건까지 추가할 수 있습니다. 기존 거래를
              삭제한 뒤 추가해 주세요.
            </p>
          )}
        </div>

        {/* 거래 목록 */}
        {transactions.length === 0 ? (
          <p className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.3)] bg-[#f4f4f4] p-4 text-[14px] text-[#595959]">
            등록된 거래가 없습니다. 위에서 품목을 선택해 거래를 추가하거나
            &ldquo;기본 거래 복원&rdquo;을 눌러 주세요.
          </p>
        ) : (
          <ul aria-label="거래 장바구니 목록" className="space-y-2">
            {transactions.map((tx) => (
              <li
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-2.5 sm:p-3"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <span className="inline-flex min-w-[46px] justify-center rounded-[6px] bg-[#f4f4f4] px-2 py-1 font-mono text-[13px] font-semibold tabular-nums text-[#111111]">
                    {tx.id}
                  </span>
                  {dataset.catalog.map((item) => {
                    const included = tx.items.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={included}
                        aria-label={`${tx.id} 거래에서 ${item} ${included ? '제거' : '추가'}`}
                        onClick={() => handleToggleTxItem(tx.id, item)}
                        className={`min-h-[44px] rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${
                          included
                            ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                            : 'border-dashed border-[var(--p-line)] bg-[#ffffff] text-[#595959] hover:border-[#111111]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label={`${tx.id} 거래 삭제`}
                  onClick={() => handleDeleteTransaction(tx.id)}
                  className="min-h-[44px] rounded-[8px] border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1.5 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 핵심 개념 정리 */}
      <details className="rounded-[12px] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
        <summary className="min-h-[44px] flex cursor-pointer items-center text-[15px] font-medium text-[#111111]">
          핵심 개념 한눈에 보기 (장바구니 분석 · 지지도 · 신뢰도 · 향상도 · Apriori)
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-base leading-relaxed text-[#111111]">
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3">
            <strong>장바구니 분석</strong>: 거래 기록에서 함께 자주 등장하는
            품목 조합과 규칙(A → B)을 찾는 비지도 학습 기법입니다. 매장 진열·묶음
            추천에 활용됩니다.
          </div>
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3">
            <strong>지지도 (Support)</strong>: 전체 거래 N건 중 A와 B가 함께
            포함된 비율 P(A ∩ B)입니다. 너무 드문 우연한 조합을 거르는 기준이
            됩니다.
          </div>
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3">
            <strong>신뢰도 (Confidence)</strong>: A를 산 거래 중 B도 함께 산
            조건부 확률 P(B | A) = P(A ∩ B) / P(A)입니다. 방향에 따라 A → B와
            B → A 값이 다릅니다.
          </div>
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3">
            <strong>향상도 (Lift)</strong>: 신뢰도를 B의 기본 구매율 P(B)로 나눈
            값입니다. Lift &gt; 1이면 양의 상관, ≈ 1이면 독립, &lt; 1이면 음의
            상관입니다. 인기 품목(P(B)가 큼)에 의한 착시를 보정합니다.
          </div>
          <div className="rounded-[8px] border border-[var(--p-line)] bg-[#ffffff] p-3 md:col-span-2">
            <strong>Apriori 알고리즘과 하향 폐쇄성</strong>: &ldquo;어떤 집합이
            빈발하지 않으면 그것을 포함하는 더 큰 집합도 절대 빈발할 수
            없다&rdquo;는 원리를 이용해, 미빈발 (k−1)-부분집합이 하나라도 있으면
            거래를 스캔하지 않고 사전 가지치기합니다.
          </div>
        </div>
      </details>
    </section>
  );
}
