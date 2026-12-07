import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  LAB_TITLE,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  PRESET_LABELS,
  THRESHOLD_STEP,
  buildThresholdCurve,
  computeConfusionMetrics,
  formatPercent,
  getScoreDataset,
  normalizeThreshold,
  parseConfusionMetricsParams,
  type ConfusionMetricsParams,
  type ScoreDatasetId,
} from '../engine';

interface ScopedConfusionState {
  scopeKey: string;
  params: ConfusionMetricsParams;
}

const DATASET_OPTIONS: readonly { id: ScoreDatasetId; label: string }[] = [
  { id: 'imbalanced-screening', label: '불균형: 양성 10% (선별 검사)' },
  { id: 'balanced-spam', label: '균형: 양성 50% (스팸 필터)' },
];

const SCENARIO_CHIPS: readonly { value: number; label: string }[] = [
  { value: 0.25, label: '높은 재현율 0.25' },
  { value: 0.5, label: '기본 0.50' },
  { value: 0.8, label: '높은 정밀도 0.80' },
  { value: 0.95, label: '전부 음성 0.95' },
];

const DOT_SVG_W = 680;
const DOT_SVG_H = 220;
const DOT_PAD_L = 104;
const DOT_PAD_R = 24;
const DOT_PAD_T = 32;
const DOT_PAD_B = 34;
const DOT_PLOT_W = DOT_SVG_W - DOT_PAD_L - DOT_PAD_R;
const DOT_PLOT_H = DOT_SVG_H - DOT_PAD_T - DOT_PAD_B;

const CURVE_W = 320;
const CURVE_H = 250;
const CURVE_PAD_L = 52;
const CURVE_PAD_R = 20;
const CURVE_PAD_T = 20;
const CURVE_PAD_B = 44;
const CURVE_PLOT_W = CURVE_W - CURVE_PAD_L - CURVE_PAD_R;
const CURVE_PLOT_H = CURVE_H - CURVE_PAD_T - CURVE_PAD_B;

function toRecord(params: ConfusionMetricsParams): Record<string, unknown> {
  return {
    threshold: params.threshold,
    scoreDataset: params.scoreDataset,
  };
}

function fmtCellPct(count: number, total: number): string {
  if (total <= 0) {
    return '0.0%';
  }
  return `${((count / total) * 100).toFixed(1)}%`;
}

function mapCurveX(val: number): number {
  return Number((CURVE_PAD_L + Math.min(1, Math.max(0, val)) * CURVE_PLOT_W).toFixed(2));
}

function mapCurveY(val: number): number {
  return Number(
    (CURVE_PAD_T + (1 - Math.min(1, Math.max(0, val))) * CURVE_PLOT_H).toFixed(2),
  );
}

interface PlacedDot {
  id: string;
  prob: number;
  actual: 0 | 1;
  cx: number;
  cy: number;
}

function layoutScoreDots(
  samples: readonly { id: string; prob: number; actual: 0 | 1 }[],
): PlacedDot[] {
  const bucketCounts = new Map<string, number>();
  const posBaseY = DOT_PAD_T + DOT_PLOT_H * 0.28;
  const negBaseY = DOT_PAD_T + DOT_PLOT_H * 0.72;

  return samples.map((s) => {
    const bin = Math.round(s.prob * 50); // 0.02 width bins for clean vertical stacking
    const key = `${s.actual}:${bin}`;
    const slot = bucketCounts.get(key) ?? 0;
    bucketCounts.set(key, slot + 1);

    const offsetIndex = slot === 0 ? 0 : slot % 2 === 1 ? Math.ceil(slot / 2) : -slot / 2;
    const baseY = s.actual === 1 ? posBaseY + 4 : negBaseY - 4;
    const rawCy = baseY + offsetIndex * 9.5;
    const minCy = s.actual === 1 ? DOT_PAD_T + 24 : DOT_PAD_T + DOT_PLOT_H / 2 + 8;
    const maxCy = s.actual === 1 ? DOT_PAD_T + DOT_PLOT_H / 2 - 8 : DOT_PAD_T + DOT_PLOT_H - 24;
    const cy = Number(Math.min(maxCy, Math.max(minCy, rawCy)).toFixed(2));
    const cx = Number(
      (DOT_PAD_L + Math.min(1, Math.max(0, s.prob)) * DOT_PLOT_W).toFixed(2),
    );
    return {
      id: s.id,
      prob: s.prob,
      actual: s.actual,
      cx,
      cy,
    };
  });
}

export default function ConfusionMetricsPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedConfusionState>(() => ({
    scopeKey,
    params: parseConfusionMetricsParams(initialParams),
  }));

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Effect 1: Post-render ref sync ONLY
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Effect 2: Re-hydrate cleanly on resetSignal / preset scope changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) =>
      prev.scopeKey === scopeKey
        ? prev
        : {
            scopeKey,
            params: parseConfusionMetricsParams(nextInitial),
          },
    );
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;

  // Effect 3: Clear playback bar on mount, synced resetSignal, and unmount
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [isSynced, scopeKey]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const { params } = state;
  const dataset = useMemo(
    () => getScoreDataset(params.scoreDataset),
    [params.scoreDataset],
  );

  const metrics = useMemo(
    () => computeConfusionMetrics(dataset.samples, params.threshold),
    [dataset.samples, params.threshold],
  );

  const curves = useMemo(
    () => buildThresholdCurve(dataset.samples),
    [dataset.samples],
  );

  const placedDots = useMemo(
    () => layoutScoreDots(dataset.samples),
    [dataset.samples],
  );

  const summary = useMemo<LabExperimentSummary>(() => {
    const paradoxNote =
      params.scoreDataset === 'imbalanced-screening' && metrics.predictedPositive === 0
        ? `양성 예측이 0건이어도 정확도가 ${formatPercent(metrics.accuracy)}로 높게 보이지만 재현율은 0.0%, 정밀도·F1은 정의 불가 (0/0)입니다.`
        : `임계값 ${params.threshold.toFixed(2)}에서 TP=${metrics.tp}, FP=${metrics.fp}, FN=${metrics.fn}, TN=${metrics.tn}입니다.`;

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['confusion-metrics'],
      seed,
      params: [
        { label: '점수 데이터셋', value: dataset.title },
        { label: '분류 임계값', value: params.threshold.toFixed(2) },
      ],
      metrics: [
        { label: '정확도 (Accuracy)', value: formatPercent(metrics.accuracy) },
        { label: '정밀도 (Precision)', value: formatPercent(metrics.precision) },
        { label: '재현율 (Recall)', value: formatPercent(metrics.recall) },
        { label: 'F1-Score', value: formatPercent(metrics.f1) },
        {
          label: 'ROC AUC (근사)',
          value: curves.aucRoc !== null ? curves.aucRoc.toFixed(3) : '정의 불가',
        },
        {
          label: '혼동 행렬 (TP·FP·FN·TN)',
          value: `${metrics.tp} · ${metrics.fp} · ${metrics.fn} · ${metrics.tn}`,
        },
      ],
      observationNote: `${paradoxNote} (${dataset.sourceLabel})`,
      reproduceUrl: '',
    };
  }, [
    params.scoreDataset,
    params.threshold,
    seed,
    dataset.title,
    dataset.sourceLabel,
    metrics,
    curves.aucRoc,
  ]);

  // Effect 4: Emit URL params on synced state/reset changes
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(params), seed);
  }, [isSynced, scopeKey, params, seed]);

  // Effect 5: Emit summary on synced state/reset changes
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, summary]);

  const updateParams = useCallback(
    (updater: (prev: ConfusionMetricsParams) => ConfusionMetricsParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return { scopeKey: prev.scopeKey, params: nextParams };
      });
    },
    [],
  );

  const thresholdX = Number(
    (DOT_PAD_L + params.threshold * DOT_PLOT_W).toFixed(2),
  );
  const posRate =
    metrics.total > 0 ? metrics.actualPositive / metrics.total : 0;

  const rocPolyline = useMemo(
    () =>
      curves.rocPoints
        .map((pt) => `${mapCurveX(pt.fpr)},${mapCurveY(pt.tpr)}`)
        .join(' '),
    [curves.rocPoints],
  );

  const prPolyline = useMemo(
    () =>
      curves.prPoints
        .map((pt) => `${mapCurveX(pt.recall)},${mapCurveY(pt.precision)}`)
        .join(' '),
    [curves.prPoints],
  );

  const bodyClass = presentationMode
    ? 'text-lg leading-relaxed text-[var(--p-muted)] break-words'
    : 'text-base leading-relaxed text-[var(--p-muted)] break-words';
  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const kpiCards = [
    {
      id: 'accuracy',
      title: '정확도 (Accuracy)',
      value: formatPercent(metrics.accuracy),
      fraction: `${metrics.tp + metrics.tn} / ${metrics.total}`,
      formula: '(TP + TN) / 전체',
      meaning: '전체 예측 중 실제로 맞힌 비율',
      isNull: metrics.accuracy === null,
    },
    {
      id: 'precision',
      title: '정밀도 (Precision)',
      value: formatPercent(metrics.precision),
      fraction: `${metrics.tp} / ${metrics.predictedPositive}`,
      formula: 'TP / (TP + FP)',
      meaning: '양성으로 예측한 것 중 실제 양성 비율',
      isNull: metrics.precision === null,
    },
    {
      id: 'recall',
      title: '재현율 (Recall)',
      value: formatPercent(metrics.recall),
      fraction: `${metrics.tp} / ${metrics.actualPositive}`,
      formula: 'TP / (TP + FN)',
      meaning: '실제 양성 중 모델이 찾아낸 비율',
      isNull: metrics.recall === null,
    },
    {
      id: 'f1',
      title: 'F1-Score',
      value: formatPercent(metrics.f1),
      fraction:
        metrics.precision !== null && metrics.recall !== null
          ? `2·${metrics.precision.toFixed(2)}·${metrics.recall.toFixed(2)} / ${(metrics.precision + metrics.recall).toFixed(2)}`
          : '0 / 0',
      formula: '2 · P · R / (P + R)',
      meaning: '정밀도와 재현율의 조화 평균',
      isNull: metrics.f1 === null,
    },
  ];

  const isImbalanced = params.scoreDataset === 'imbalanced-screening';
  const allNegativeTrap = metrics.predictedPositive === 0;

  return (
    <section
      data-lab-id="classification-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="혼동 행렬과 분류 평가 지표 체험"
      className="space-y-5"
    >
      {/* Source badge & dataset description */}
      <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{dataset.sourceLabel}</span>
          </span>
          <span className="tabular-nums text-[13px] font-medium text-[var(--p-muted)]">
            총 {metrics.total}건 (실제 양성 {metrics.actualPositive}건 ·{' '}
            {fmtCellPct(metrics.actualPositive, metrics.total)})
          </span>
        </div>
        <p className={bodyClass}>{dataset.description}</p>
      </div>

      {/* Controls: Dataset toggle + Threshold slider + Scenario chips */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="space-y-1.5">
          <span className="block text-[14px] font-medium text-[var(--p-ink)]">
            점수 데이터셋
          </span>
          <div
            role="group"
            aria-label="분류 점수 데이터셋 선택"
            className="flex flex-wrap gap-2"
          >
            {DATASET_OPTIONS.map((opt) => {
              const active = params.scoreDataset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, scoreDataset: opt.id }))
                  }
                  className={[
                    'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                    active
                      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>분류 임계값 (Threshold, p ≥ t 이면 양성 예측)</span>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2.5 py-0.5 font-mono text-[15px] font-medium text-[#1a4be0]">
              t = {params.threshold.toFixed(2)}
            </span>
          </span>
          <input
            type="range"
            aria-label="분류 임계값"
            min={MIN_THRESHOLD}
            max={MAX_THRESHOLD}
            step={THRESHOLD_STEP}
            value={params.threshold}
            onChange={(event) => {
              const nextT = normalizeThreshold(
                Number(event.target.value),
                params.threshold,
              );
              updateParams((prev) => ({ ...prev, threshold: nextT }));
            }}
            className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
          />
        </label>

        <div
          role="group"
          aria-label="빠른 임계값 시나리오"
          className="flex flex-wrap gap-2"
        >
          {SCENARIO_CHIPS.map((chip) => {
            const active = Math.abs(params.threshold - chip.value) < 1e-6;
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, threshold: chip.value }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                  active
                    ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                ].join(' ')}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accuracy paradox / trade-off callout */}
      <aside
        aria-label="평가 지표 해석 안내"
        className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4"
      >
        {isImbalanced ? (
          <p className="text-base leading-relaxed text-[#111111] break-words">
            <strong>불균형 데이터 정확도 함정:</strong>{' '}
            {allNegativeTrap ? (
              <>
                현재 임계값{' '}
                <code className="tabular-nums font-mono">
                  t = {params.threshold.toFixed(2)}
                </code>
                에서는 50건 모두를 음성으로 예측합니다. 정확도는{' '}
                <strong className="tabular-nums">
                  {formatPercent(metrics.accuracy)}
                </strong>
                로 높아 보이지만, 실제 양성 {metrics.actualPositive}건을 단
                1건도 찾지 못해{' '}
                <strong className="tabular-nums">
                  재현율 {formatPercent(metrics.recall)}
                </strong>
                이며 분모(TP+FP)가 0이므로 정밀도·F1-Score는{' '}
                <strong>정의 불가 (0/0)</strong>가 됩니다.
              </>
            ) : (
              <>
                실제 양성이 10%(5/50)뿐인 선별 검사에서는 <strong>정확도</strong>
                만 보면 모델 성능을 오판하기 쉽습니다. 위{' '}
                <strong>전부 음성 0.95</strong> 버튼을 눌러 정확도 90.0%일 때
                재현율(0.0%)과 정밀도(정의 불가 0/0)가 어떻게 변하는지 확인해
                보세요.
              </>
            )}
          </p>
        ) : (
          <p className="text-base leading-relaxed text-[#111111] break-words">
            <strong>정밀도–재현율 트레이드오프:</strong> 임계값을 낮추면 스팸을
            놓치는 일(FN)은 줄어 <strong>재현율</strong>이 올라가지만, 정상
            메일을 스팸으로 오판(FP)할 가능성이 커져 <strong>정밀도</strong>가
            떨어집니다. 반대로 임계값을 높이면 정밀도는 오르고 재현율이
            낮아집니다.
          </p>
        )}
      </aside>

      {/* 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <article
            key={card.id}
            className={[
              'flex flex-col justify-between gap-2 rounded-[var(--r-md)] border p-4',
              card.isNull
                ? 'border-[#111111] bg-[#f4f4f4]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)]',
            ].join(' ')}
          >
            <div className="space-y-1">
              <h3 className="text-[14px] font-medium text-[var(--p-muted)]">
                {card.title}
              </h3>
              <p
                className={[
                  'tabular-nums font-medium break-words',
                  card.isNull
                    ? 'text-[18px] text-[#111111]'
                    : 'text-2xl text-[#1a4be0]',
                ].join(' ')}
              >
                {card.value}
              </p>
            </div>
            <div className="space-y-0.5 border-t border-[var(--p-line)] pt-2 text-[13px]">
              <p className="tabular-nums font-mono text-[var(--p-ink)]">
                {card.formula} = {card.fraction}
              </p>
              <p className="text-[var(--p-muted)]">{card.meaning}</p>
            </div>
          </article>
        ))}
      </div>

      {/* 2x2 Confusion Matrix semantic table */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>2×2 혼동 행렬 (Confusion Matrix)</h2>
          <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
            위양성률(FPR) = {formatPercent(metrics.fpr)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)]">
                <th
                  scope="col"
                  className="px-3 py-2.5 text-[13px] font-medium text-[var(--p-muted)]"
                >
                  실제 \ 예측
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  예측 양성 (p ≥ {params.threshold.toFixed(2)})
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  예측 음성 (p &lt; {params.threshold.toFixed(2)})
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right text-[13px] font-medium text-[var(--p-muted)]"
                >
                  합계
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[var(--p-line)]">
                <th
                  scope="row"
                  className="bg-[var(--p-surface)] px-3 py-3 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  <div>실제 양성 (1)</div>
                  <div className="text-[13px] font-normal text-[var(--p-muted)]">
                    {dataset.positiveLabel}
                  </div>
                </th>
                <td className="border-2 border-[#1a4be0] bg-[#e9edf7] px-3 py-3 align-top">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#1a4be0]">
                      TP (진양성)
                    </span>
                    <span className="tabular-nums text-[20px] font-medium text-[#1a4be0]">
                      {metrics.tp}건
                    </span>
                  </div>
                  <div className="tabular-nums text-[13px] text-[#111111]">
                    전체의 {fmtCellPct(metrics.tp, metrics.total)}
                  </div>
                  <div className="mt-1 text-[13px] text-[#595959]">
                    실제 양성을 정확히 포착
                  </div>
                </td>
                <td className="border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-3 align-top">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--p-ink)]">
                      FN (위음성)
                    </span>
                    <span className="tabular-nums text-[20px] font-medium text-[var(--p-ink)]">
                      {metrics.fn}건
                    </span>
                  </div>
                  <div className="tabular-nums text-[13px] text-[var(--p-ink)]">
                    전체의 {fmtCellPct(metrics.fn, metrics.total)}
                  </div>
                  <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                    실제 양성인데 놓침 (미탐)
                  </div>
                </td>
                <td className="tabular-nums bg-[var(--p-surface)] px-3 py-3 text-right font-medium text-[var(--p-ink)]">
                  {metrics.actualPositive}건
                </td>
              </tr>
              <tr className="border-b border-[var(--p-line)]">
                <th
                  scope="row"
                  className="bg-[var(--p-surface)] px-3 py-3 text-[14px] font-medium text-[var(--p-ink)]"
                >
                  <div>실제 음성 (0)</div>
                  <div className="text-[13px] font-normal text-[var(--p-muted)]">
                    {dataset.negativeLabel}
                  </div>
                </th>
                <td className="border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-3 align-top">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--p-ink)]">
                      FP (위양성)
                    </span>
                    <span className="tabular-nums text-[20px] font-medium text-[var(--p-ink)]">
                      {metrics.fp}건
                    </span>
                  </div>
                  <div className="tabular-nums text-[13px] text-[var(--p-ink)]">
                    전체의 {fmtCellPct(metrics.fp, metrics.total)}
                  </div>
                  <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                    실제 음성인데 양성 오판
                  </div>
                </td>
                <td className="border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-3 align-top">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--p-ink)]">
                      TN (진음성)
                    </span>
                    <span className="tabular-nums text-[20px] font-medium text-[var(--p-ink)]">
                      {metrics.tn}건
                    </span>
                  </div>
                  <div className="tabular-nums text-[13px] text-[var(--p-ink)]">
                    전체의 {fmtCellPct(metrics.tn, metrics.total)}
                  </div>
                  <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                    실제 음성을 정확히 판정
                  </div>
                </td>
                <td className="tabular-nums bg-[var(--p-surface)] px-3 py-3 text-right font-medium text-[var(--p-ink)]">
                  {metrics.actualNegative}건
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-ink)]">
                <th scope="row" className="px-3 py-2 text-[var(--p-muted)]">
                  예측 합계
                </th>
                <td className="tabular-nums px-3 py-2">
                  {metrics.predictedPositive}건
                </td>
                <td className="tabular-nums px-3 py-2">
                  {metrics.predictedNegative}건
                </td>
                <td className="tabular-nums px-3 py-2 text-right">
                  {metrics.total}건
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </article>

      {/* Predicted probability dot plot SVG */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>예측 확률 분포 점 도표</h2>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-ink)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]"
              />
              <span>실제 양성 ●</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 bg-[#111111]"
              />
              <span>실제 음성 ■</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
          <svg
            role="img"
            aria-label={`${dataset.title} 예측 확률 분포 점 도표. 임계값 ${params.threshold.toFixed(
              2,
            )} 기준 TP ${metrics.tp}건, FN ${metrics.fn}건, FP ${metrics.fp}건, TN ${metrics.tn}건.`}
            viewBox={`0 0 ${DOT_SVG_W} ${DOT_SVG_H}`}
            className="block h-auto w-full min-w-[520px]"
          >
            {/* Left predicted-negative shading */}
            <rect
              x={DOT_PAD_L}
              y={DOT_PAD_T}
              width={Math.max(0, thresholdX - DOT_PAD_L)}
              height={DOT_PLOT_H}
              fill="#f4f4f4"
            />
            {/* Right predicted-positive shading */}
            <rect
              x={thresholdX}
              y={DOT_PAD_T}
              width={Math.max(0, DOT_PAD_L + DOT_PLOT_W - thresholdX)}
              height={DOT_PLOT_H}
              fill="#e9edf7"
            />

            {/* Lane separator */}
            <line
              x1={DOT_PAD_L}
              y1={DOT_PAD_T + DOT_PLOT_H / 2}
              x2={DOT_PAD_L + DOT_PLOT_W}
              y2={DOT_PAD_T + DOT_PLOT_H / 2}
              stroke="#b8b8b8"
              strokeDasharray="4 4"
            />

            {/* Plot frame */}
            <rect
              x={DOT_PAD_L}
              y={DOT_PAD_T}
              width={DOT_PLOT_W}
              height={DOT_PLOT_H}
              fill="none"
              stroke="#111111"
              strokeWidth={1}
            />

            {/* Lane labels */}
            <text
              x={DOT_PAD_L - 10}
              y={DOT_PAD_T + DOT_PLOT_H * 0.28 + 4}
              textAnchor="end"
              fontSize={13}
              fill="#1a4be0"
              fontWeight={600}
            >
              실제 양성 (1)
            </text>
            <text
              x={DOT_PAD_L - 10}
              y={DOT_PAD_T + DOT_PLOT_H * 0.72 + 4}
              textAnchor="end"
              fontSize={13}
              fill="#111111"
              fontWeight={600}
            >
              실제 음성 (0)
            </text>

            {/* Quadrant corner labels */}
            <text
              x={DOT_PAD_L + 8}
              y={DOT_PAD_T + 16}
              fontSize={13}
              fill="#595959"
            >
              FN: {metrics.fn}
            </text>
            <text
              x={DOT_PAD_L + DOT_PLOT_W - 8}
              y={DOT_PAD_T + 16}
              textAnchor="end"
              fontSize={13}
              fill="#1a4be0"
              fontWeight={600}
            >
              TP: {metrics.tp}
            </text>
            <text
              x={DOT_PAD_L + 8}
              y={DOT_PAD_T + DOT_PLOT_H - 8}
              fontSize={13}
              fill="#595959"
            >
              TN: {metrics.tn}
            </text>
            <text
              x={DOT_PAD_L + DOT_PLOT_W - 8}
              y={DOT_PAD_T + DOT_PLOT_H - 8}
              textAnchor="end"
              fontSize={13}
              fill="#111111"
            >
              FP: {metrics.fp}
            </text>

            {/* Vertical threshold line */}
            <line
              x1={thresholdX}
              y1={DOT_PAD_T - 6}
              x2={thresholdX}
              y2={DOT_PAD_T + DOT_PLOT_H + 4}
              stroke="#1a4be0"
              strokeWidth={2.5}
            />
            <text
              x={Math.min(
                DOT_PAD_L + DOT_PLOT_W - 28,
                Math.max(DOT_PAD_L + 28, thresholdX),
              )}
              y={DOT_PAD_T - 12}
              textAnchor="middle"
              fontSize={13}
              fill="#1a4be0"
              fontWeight={600}
            >
              t = {params.threshold.toFixed(2)}
            </text>

            {/* Dots (no interactive handlers inside role="img" SVG) */}
            {placedDots.map((dot) =>
              dot.actual === 1 ? (
                <circle
                  key={dot.id}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={5}
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth={1.2}
                />
              ) : (
                <rect
                  key={dot.id}
                  x={dot.cx - 4.2}
                  y={dot.cy - 4.2}
                  width={8.4}
                  height={8.4}
                  fill="#111111"
                  stroke="#ffffff"
                  strokeWidth={1}
                />
              ),
            )}

            {/* X-axis ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
              const tx = Number((DOT_PAD_L + tick * DOT_PLOT_W).toFixed(2));
              return (
                <text
                  key={tick}
                  x={tx}
                  y={DOT_PAD_T + DOT_PLOT_H + 20}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                >
                  {tick.toFixed(2)}
                </text>
              );
            })}
          </svg>
        </div>
      </article>

      {/* ROC & PR Curves */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>ROC 곡선 (FPR – TPR)</h2>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2.5 py-0.5 font-mono text-[13px] font-medium text-[#111111]">
              AUC ≈ {curves.aucRoc !== null ? curves.aucRoc.toFixed(3) : '-'}
            </span>
          </div>
          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
            <svg
              role="img"
              aria-label={`ROC 곡선. 근사 AUC ${
                curves.aucRoc !== null ? curves.aucRoc.toFixed(3) : '정의 불가'
              }, 현재 임계값 FPR ${formatPercent(metrics.fpr)}, 재현율 ${formatPercent(
                metrics.recall,
              )}.`}
              viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
              className="block h-auto w-full min-w-[260px]"
            >
              {/* Grid lines */}
              {[0, 0.5, 1].map((t) => (
                <g key={t}>
                  <line
                    x1={CURVE_PAD_L}
                    y1={mapCurveY(t)}
                    x2={CURVE_PAD_L + CURVE_PLOT_W}
                    y2={mapCurveY(t)}
                    stroke="#e0e0e0"
                  />
                  <line
                    x1={mapCurveX(t)}
                    y1={CURVE_PAD_T}
                    x2={mapCurveX(t)}
                    y2={CURVE_PAD_T + CURVE_PLOT_H}
                    stroke="#e0e0e0"
                  />
                  <text
                    x={CURVE_PAD_L - 8}
                    y={mapCurveY(t) + 4}
                    textAnchor="end"
                    fontSize={13}
                    fill="#111111"
                  >
                    {t.toFixed(1)}
                  </text>
                  <text
                    x={mapCurveX(t)}
                    y={CURVE_PAD_T + CURVE_PLOT_H + 18}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                  >
                    {t.toFixed(1)}
                  </text>
                </g>
              ))}

              {/* Random baseline diagonal */}
              <line
                x1={mapCurveX(0)}
                y1={mapCurveY(0)}
                x2={mapCurveX(1)}
                y2={mapCurveY(1)}
                stroke="#737373"
                strokeDasharray="4 4"
              />

              {/* Frame */}
              <rect
                x={CURVE_PAD_L}
                y={CURVE_PAD_T}
                width={CURVE_PLOT_W}
                height={CURVE_PLOT_H}
                fill="none"
                stroke="#111111"
              />

              {/* ROC curve */}
              {rocPolyline && (
                <polyline
                  points={rocPolyline}
                  fill="none"
                  stroke="#111111"
                  strokeWidth={2.2}
                />
              )}

              {/* Active threshold point */}
              {metrics.fpr !== null && metrics.recall !== null && (
                <circle
                  cx={mapCurveX(metrics.fpr)}
                  cy={mapCurveY(metrics.recall)}
                  r={6}
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              )}

              <text
                x={CURVE_PAD_L + CURVE_PLOT_W / 2}
                y={CURVE_H - 6}
                textAnchor="middle"
                fontSize={13}
                fill="#595959"
              >
                위양성률 (FPR)
              </text>
              <text
                x={14}
                y={CURVE_PAD_T + CURVE_PLOT_H / 2}
                textAnchor="middle"
                fontSize={13}
                fill="#595959"
                transform={`rotate(-90 14 ${CURVE_PAD_T + CURVE_PLOT_H / 2})`}
              >
                재현율 (TPR)
              </text>
            </svg>
          </div>
          <p className="text-[13px] text-[var(--p-muted)]">
            곡선이 왼쪽 위 모서리(0, 1)에 가까울수록 양성·음성 구분 성능이
            우수합니다.
          </p>
        </article>

        <article className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>PR 곡선 (정밀도 – 재현율)</h2>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#f4f4f4] px-2.5 py-0.5 font-mono text-[13px] font-medium text-[#111111]">
              기준선 {fmtCellPct(metrics.actualPositive, metrics.total)}
            </span>
          </div>
          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
            <svg
              role="img"
              aria-label={`정밀도-재현율(PR) 곡선. 현재 임계값 재현율 ${formatPercent(
                metrics.recall,
              )}, 정밀도 ${formatPercent(metrics.precision)}.`}
              viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
              className="block h-auto w-full min-w-[260px]"
            >
              {[0, 0.5, 1].map((t) => (
                <g key={t}>
                  <line
                    x1={CURVE_PAD_L}
                    y1={mapCurveY(t)}
                    x2={CURVE_PAD_L + CURVE_PLOT_W}
                    y2={mapCurveY(t)}
                    stroke="#e0e0e0"
                  />
                  <line
                    x1={mapCurveX(t)}
                    y1={CURVE_PAD_T}
                    x2={mapCurveX(t)}
                    y2={CURVE_PAD_T + CURVE_PLOT_H}
                    stroke="#e0e0e0"
                  />
                  <text
                    x={CURVE_PAD_L - 8}
                    y={mapCurveY(t) + 4}
                    textAnchor="end"
                    fontSize={13}
                    fill="#111111"
                  >
                    {t.toFixed(1)}
                  </text>
                  <text
                    x={mapCurveX(t)}
                    y={CURVE_PAD_T + CURVE_PLOT_H + 18}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                  >
                    {t.toFixed(1)}
                  </text>
                </g>
              ))}

              {/* Positive prevalence horizontal baseline */}
              <line
                x1={mapCurveX(0)}
                y1={mapCurveY(posRate)}
                x2={mapCurveX(1)}
                y2={mapCurveY(posRate)}
                stroke="#737373"
                strokeDasharray="4 4"
              />

              {/* Frame */}
              <rect
                x={CURVE_PAD_L}
                y={CURVE_PAD_T}
                width={CURVE_PLOT_W}
                height={CURVE_PLOT_H}
                fill="none"
                stroke="#111111"
              />

              {/* PR curve */}
              {prPolyline && (
                <polyline
                  points={prPolyline}
                  fill="none"
                  stroke="#111111"
                  strokeWidth={2.2}
                />
              )}

              {/* Active threshold point (only when precision is defined) */}
              {metrics.precision !== null && metrics.recall !== null && (
                <circle
                  cx={mapCurveX(metrics.recall)}
                  cy={mapCurveY(metrics.precision)}
                  r={6}
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              )}

              <text
                x={CURVE_PAD_L + CURVE_PLOT_W / 2}
                y={CURVE_H - 6}
                textAnchor="middle"
                fontSize={13}
                fill="#595959"
              >
                재현율 (Recall)
              </text>
              <text
                x={14}
                y={CURVE_PAD_T + CURVE_PLOT_H / 2}
                textAnchor="middle"
                fontSize={13}
                fill="#595959"
                transform={`rotate(-90 14 ${CURVE_PAD_T + CURVE_PLOT_H / 2})`}
              >
                정밀도 (Precision)
              </text>
            </svg>
          </div>
          <p className="text-[13px] text-[var(--p-muted)]">
            {metrics.precision === null
              ? '현재 임계값에서는 양성 예측(TP+FP)이 0건이라 정밀도가 정의되지 않아 활성 점을 표시하지 않습니다.'
              : '불균형 데이터에서는 양성 비율 점선 대비 오른쪽 위(1, 1)에 가까울수록 우수합니다.'}
          </p>
        </article>
      </div>
    </section>
  );
}
