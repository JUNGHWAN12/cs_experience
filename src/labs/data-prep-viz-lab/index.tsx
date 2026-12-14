import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DATASETS,
  JOIN_DATASET_PAIR,
  SIMPSON_DATASET,
  type CurriculumDataset,
  type DatasetColumn,
} from '../../content/datasets';
import type { LabExperimentSummary, LabRuntimeProps } from '../types';
import {
  buildHistogramBins,
  clampNumber,
  computeDescriptiveStats,
  computeLinearFit,
  evaluateSimpsonsParadox,
  handleMissingValues,
  joinTables,
  normalizeColumn,
  pearsonCorrelation,
  type JoinType,
  type MissingStrategy,
  type NormalizationMode,
} from './engine';

type ActivePresetId = 'preprocess-iqr' | 'viz-distortion-corr' | 'table-join';

interface PreprocessState {
  datasetId: string;
  column: string;
  missingStrategy: MissingStrategy;
  removeOutliers: boolean;
  normalization: NormalizationMode;
}

interface VizDistortionState {
  datasetId: string;
  barColumn: string;
  xColumn: string;
  yColumn: string;
  truncateYAxis: boolean;
  truncateStartPercent: number;
  excludeScatterOutlier: boolean;
  showSimpsonSubgroups: boolean;
  selectedPointIndex: number | null;
}

interface TableJoinState {
  joinType: JoinType;
}

interface ScopedState<T> {
  scopeKey: string;
  data: T;
}

const MISSING_STRATEGY_OPTIONS: readonly {
  id: MissingStrategy;
  label: string;
}[] = [
  { id: 'keep', label: '유지 (Keep)' },
  { id: 'drop', label: '행 삭제 (Drop)' },
  { id: 'mean', label: '평균 대체 (Mean)' },
  { id: 'median', label: '중앙값 대체 (Median)' },
];

const NORMALIZATION_OPTIONS: readonly {
  id: NormalizationMode;
  label: string;
}[] = [
  { id: 'none', label: '원본 (Raw)' },
  { id: 'minmax', label: 'Min-Max (0~1)' },
  { id: 'zscore', label: 'Z-점수 (Z-score)' },
];

function resolvePresetId(presetId: string): ActivePresetId {
  if (presetId === 'viz-distortion-corr') {
    return 'viz-distortion-corr';
  }
  if (presetId === 'table-join') {
    return 'table-join';
  }
  return 'preprocess-iqr';
}

function getDatasetById(
  datasetId: unknown,
  fallbackId: string,
): CurriculumDataset {
  if (typeof datasetId === 'string') {
    const found = DATASETS.find((d) => d.id === datasetId);
    if (found) {
      return found;
    }
  }
  return DATASETS.find((d) => d.id === fallbackId) ?? DATASETS[0];
}

function resolveNumericColumn(
  dataset: CurriculumDataset,
  candidate: unknown,
  fallbackIndex = 0,
): string {
  if (
    typeof candidate === 'string' &&
    dataset.numericColumns.includes(candidate)
  ) {
    return candidate;
  }
  return (
    dataset.numericColumns[fallbackIndex] ??
    dataset.numericColumns[0] ??
    ''
  );
}

function isMissingStrategy(value: unknown): value is MissingStrategy {
  return (
    value === 'keep' ||
    value === 'drop' ||
    value === 'mean' ||
    value === 'median'
  );
}

function isNormalizationMode(value: unknown): value is NormalizationMode {
  return value === 'none' || value === 'minmax' || value === 'zscore';
}

function createPreprocessState(
  raw: Record<string, unknown> | undefined,
): PreprocessState {
  const dataset = getDatasetById(raw?.datasetId, 'student-sleep-score');
  const defaultColumn =
    dataset.id === 'student-sleep-score'
      ? 'sleepHours'
      : (dataset.numericColumns[0] ?? '');
  const column =
    typeof raw?.column === 'string' && dataset.numericColumns.includes(raw.column)
      ? raw.column
      : defaultColumn;

  return {
    datasetId: dataset.id,
    column,
    missingStrategy: isMissingStrategy(raw?.missingStrategy)
      ? raw.missingStrategy
      : 'median',
    removeOutliers:
      typeof raw?.removeOutliers === 'boolean' ? raw.removeOutliers : false,
    normalization: isNormalizationMode(raw?.normalization)
      ? raw.normalization
      : 'none',
  };
}

function createVizState(
  raw: Record<string, unknown> | undefined,
): VizDistortionState {
  const dataset = getDatasetById(raw?.datasetId, 'temp-icecream');
  const barColumn = resolveNumericColumn(dataset, raw?.barColumn, 0);
  const xColumn = resolveNumericColumn(dataset, raw?.xColumn, 0);
  const yColumn = resolveNumericColumn(
    dataset,
    raw?.yColumn,
    dataset.numericColumns.length > 1 ? 1 : 0,
  );
  const truncateYAxis =
    typeof raw?.truncateYAxis === 'boolean' ? raw.truncateYAxis : false;
  const rawPercent =
    typeof raw?.truncateStartPercent === 'number' &&
    Number.isFinite(raw.truncateStartPercent)
      ? Math.round(clampNumber(raw.truncateStartPercent, 0, 95))
      : truncateYAxis
        ? 85
        : 0;

  return {
    datasetId: dataset.id,
    barColumn,
    xColumn,
    yColumn,
    truncateYAxis,
    truncateStartPercent: rawPercent,
    excludeScatterOutlier:
      typeof raw?.excludeScatterOutlier === 'boolean'
        ? raw.excludeScatterOutlier
        : false,
    showSimpsonSubgroups:
      typeof raw?.showSimpsonSubgroups === 'boolean'
        ? raw.showSimpsonSubgroups
        : false,
    selectedPointIndex: null,
  };
}

function createJoinState(
  raw: Record<string, unknown> | undefined,
): TableJoinState {
  const joinType: JoinType = raw?.joinType === 'left' ? 'left' : 'inner';
  return { joinType };
}

function formatMetric(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) {
    return '-';
  }
  return value.toFixed(digits);
}

function getColumnMeta(
  dataset: CurriculumDataset,
  key: string,
): DatasetColumn | undefined {
  return dataset.columns.find((col) => col.key === key);
}

function buildPresetLabel(presetId: ActivePresetId): string {
  if (presetId === 'viz-distortion-corr') {
    return '차트 왜곡 · 상관계수 & 심슨의 역설';
  }
  if (presetId === 'table-join') {
    return '두 테이블 통합 (Inner / Left Join)';
  }
  return '결측치 · IQR 이상치 전처리 & 정규화';
}

function SourceBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
      <span
        aria-hidden="true"
        className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
      />
      <span>{label}</span>
    </span>
  );
}

export default function DataPrepVizLab(props: LabRuntimeProps) {
  const {
    presetId,
    presentationMode,
    resetSignal,
    seed,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  } = props;

  const activePreset = resolvePresetId(presetId);
  const currentScopeKey = `${activePreset}:${resetSignal}`;
  const scatterRef = useRef<SVGSVGElement>(null);
  const scatterW = 480;
  const [hitRadius, setHitRadius] = useState(22);

  useEffect(() => {
    const svg = scatterRef.current;
    if (!svg || typeof ResizeObserver !== 'function') return;
    // Allow a pixel on each side for subpixel rounding as the viewBox scales.
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width > 0) setHitRadius((23 * scatterW) / contentRect.width);
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [activePreset]);

  const [preprocessScoped, setPreprocessScoped] = useState<
    ScopedState<PreprocessState>
  >(() => ({
    scopeKey: currentScopeKey,
    data: createPreprocessState(initialParams),
  }));

  const [vizScoped, setVizScoped] = useState<ScopedState<VizDistortionState>>(
    () => ({
      scopeKey: currentScopeKey,
      data: createVizState(initialParams),
    }),
  );

  const [joinScoped, setJoinScoped] = useState<ScopedState<TableJoinState>>(
    () => ({
      scopeKey: currentScopeKey,
      data: createJoinState(initialParams),
    }),
  );

  const callbacksRef = useRef({
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });
  const initialParamsRef = useRef(initialParams);

  useEffect(() => {
    callbacksRef.current = {
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
    initialParamsRef.current = initialParams;
  });

  useEffect(() => {
    if (activePreset === 'preprocess-iqr') {
      setPreprocessScoped((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              data: createPreprocessState(initialParamsRef.current),
            },
      );
    } else if (activePreset === 'viz-distortion-corr') {
      setVizScoped((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              data: createVizState(initialParamsRef.current),
            },
      );
    } else {
      setJoinScoped((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              data: createJoinState(initialParamsRef.current),
            },
      );
    }
  }, [activePreset, currentScopeKey]);

  // Clear playback bar for non-step-playback lab
  useEffect(() => {
    callbacksRef.current.onPlaybackChange?.(null);
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, [activePreset]);

  // -------------------------------------------------------------------------
  // Preset 1: Preprocess + IQR derived values
  // -------------------------------------------------------------------------
  const prepState = preprocessScoped.data;
  const prepDataset = useMemo(
    () => getDatasetById(prepState.datasetId, 'student-sleep-score'),
    [prepState.datasetId],
  );
  const prepColumn = resolveNumericColumn(prepDataset, prepState.column, 0);
  const prepColMeta = getColumnMeta(prepDataset, prepColumn);
  const prepLabelCol = prepDataset.columns[0];

  const prepPipeline = useMemo(() => {
    const rawValues = prepDataset.rows.map((r) => {
      const v = r[prepColumn];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    });
    const rawStats = computeDescriptiveStats(rawValues);

    const missingAppliedRows = handleMissingValues(
      prepDataset.rows,
      prepColumn,
      prepState.missingStrategy,
    );

    // Track original indices when 'drop' is used so we know which rows survived
    const missingAppliedWithMeta = missingAppliedRows.map((row, idx) => {
      const labelValue = String(row[prepLabelCol.key] ?? `#${idx + 1}`);
      const originalRow = prepDataset.rows.find(
        (orig) => String(orig[prepLabelCol.key]) === labelValue,
      );
      const originalVal = originalRow?.[prepColumn];
      const wasMissing =
        originalVal === null ||
        originalVal === undefined ||
        (typeof originalVal === 'number' && !Number.isFinite(originalVal));
      const val = row[prepColumn];
      const numericVal =
        typeof val === 'number' && Number.isFinite(val) ? val : null;
      return {
        row,
        label: labelValue,
        numericVal,
        wasMissing,
        wasImputed:
          wasMissing &&
          (prepState.missingStrategy === 'mean' ||
            prepState.missingStrategy === 'median') &&
          numericVal !== null,
      };
    });

    const valuesAfterMissing = missingAppliedWithMeta.map((m) => m.numericVal);
    const statsBeforeOutlier = computeDescriptiveStats(valuesAfterMissing);
    const outlierIndexSet = new Set(statsBeforeOutlier.outlierIndices);

    const activeItems = prepState.removeOutliers
      ? missingAppliedWithMeta.filter((_, idx) => !outlierIndexSet.has(idx))
      : missingAppliedWithMeta;

    const activeValues = activeItems.map((item) => item.numericVal);
    const activeStats = computeDescriptiveStats(activeValues);
    const normalizedValues = normalizeColumn(
      activeValues,
      prepState.normalization,
    );
    const normalizedStats = computeDescriptiveStats(normalizedValues);
    const histogramBins = buildHistogramBins(
      prepState.normalization === 'none' ? activeValues : normalizedValues,
      6,
    );

    const droppedCount = prepDataset.rows.length - missingAppliedRows.length;
    const removedOutlierCount = prepState.removeOutliers
      ? statsBeforeOutlier.outlierIndices.length
      : 0;

    return {
      rawStats,
      statsBeforeOutlier,
      outlierIndexSet,
      missingAppliedWithMeta,
      activeItems,
      activeStats,
      normalizedValues,
      normalizedStats,
      histogramBins,
      droppedCount,
      removedOutlierCount,
    };
  }, [
    prepDataset,
    prepColumn,
    prepLabelCol.key,
    prepState.missingStrategy,
    prepState.removeOutliers,
    prepState.normalization,
  ]);

  // -------------------------------------------------------------------------
  // Preset 2: Viz Distortion + Scatter Correlation + Simpson's Paradox
  // -------------------------------------------------------------------------
  const vizState = vizScoped.data;
  const vizDataset = useMemo(
    () => getDatasetById(vizState.datasetId, 'temp-icecream'),
    [vizState.datasetId],
  );
  const vizLabelCol = vizDataset.columns[0];
  const vizBarColumn = resolveNumericColumn(vizDataset, vizState.barColumn, 0);
  const vizXColumn = resolveNumericColumn(vizDataset, vizState.xColumn, 0);
  const vizYColumn = resolveNumericColumn(
    vizDataset,
    vizState.yColumn,
    vizDataset.numericColumns.length > 1 ? 1 : 0,
  );

  const vizBarData = useMemo(() => {
    const items = vizDataset.rows
      .map((row) => {
        const val = row[vizBarColumn];
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          return null;
        }
        return {
          label: String(row[vizLabelCol.key] ?? ''),
          value: val,
        };
      })
      .filter((item): item is { label: string; value: number } => item !== null);

    const values = items.map((i) => i.value);
    const minVal = values.length > 0 ? Math.min(...values) : 0;
    const maxVal = values.length > 0 ? Math.max(...values) : 1;

    const effectivePercent = vizState.truncateYAxis
      ? clampNumber(vizState.truncateStartPercent, 0, 95)
      : 0;
    const truncatedStart =
      minVal > 0 ? Math.floor((minVal * effectivePercent) / 100) : 0;
    const safeTruncatedStart =
      truncatedStart >= maxVal ? Math.max(0, minVal - 1) : truncatedStart;

    const trueRatio = minVal > 0 ? maxVal / minVal : 1;
    const distortedMinH = Math.max(0.01, minVal - safeTruncatedStart);
    const distortedMaxH = Math.max(0.01, maxVal - safeTruncatedStart);
    const visualRatio = distortedMaxH / distortedMinH;

    return {
      items,
      minVal,
      maxVal,
      effectivePercent,
      safeTruncatedStart,
      trueRatio,
      visualRatio,
    };
  }, [
    vizDataset.rows,
    vizLabelCol.key,
    vizBarColumn,
    vizState.truncateYAxis,
    vizState.truncateStartPercent,
  ]);

  const vizScatterData = useMemo(() => {
    const xRaw = vizDataset.rows.map((r) => {
      const v = r[vizXColumn];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    });
    const yRaw = vizDataset.rows.map((r) => {
      const v = r[vizYColumn];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    });
    const xOutliers = new Set(computeDescriptiveStats(xRaw).outlierIndices);
    const yOutliers = new Set(computeDescriptiveStats(yRaw).outlierIndices);

    const allPoints = vizDataset.rows
      .map((row, idx) => {
        const x = xRaw[idx];
        const y = yRaw[idx];
        if (x === null || y === null) {
          return null;
        }
        const isOutlier = xOutliers.has(idx) || yOutliers.has(idx);
        return {
          idx,
          label: String(row[vizLabelCol.key] ?? `#${idx + 1}`),
          x,
          y,
          isOutlier,
        };
      })
      .filter(
        (
          p,
        ): p is {
          idx: number;
          label: string;
          x: number;
          y: number;
          isOutlier: boolean;
        } => p !== null,
      );

    const activePoints = vizState.excludeScatterOutlier
      ? allPoints.filter((p) => !p.isOutlier)
      : allPoints;

    const corrAll = pearsonCorrelation(
      allPoints.map((p) => p.x),
      allPoints.map((p) => p.y),
    );
    const corrActive = pearsonCorrelation(
      activePoints.map((p) => p.x),
      activePoints.map((p) => p.y),
    );
    const linearFit = computeLinearFit(
      activePoints.map((p) => p.x),
      activePoints.map((p) => p.y),
    );
    const hasOutliers = allPoints.some((p) => p.isOutlier);

    return {
      allPoints,
      activePoints,
      corrAll,
      corrActive,
      linearFit,
      hasOutliers,
    };
  }, [
    vizDataset.rows,
    vizLabelCol.key,
    vizXColumn,
    vizYColumn,
    vizState.excludeScatterOutlier,
  ]);

  const simpsonEvaluation = useMemo(
    () => evaluateSimpsonsParadox(SIMPSON_DATASET.records),
    [],
  );

  // -------------------------------------------------------------------------
  // Preset 3: Table Join derived values
  // -------------------------------------------------------------------------
  const joinState = joinScoped.data;
  const joinResult = useMemo(() => {
    const leftRows = JOIN_DATASET_PAIR.leftTable.rows;
    const rightRows = JOIN_DATASET_PAIR.rightTable.rows;
    const key = JOIN_DATASET_PAIR.joinKey;

    const leftKeySet = new Set(
      leftRows.map((r) => r[key]).filter((v): v is string | number => v !== null),
    );
    const rightKeySet = new Set(
      rightRows.map((r) => r[key]).filter((v): v is string | number => v !== null),
    );
    const matchedKeySet = new Set(
      [...leftKeySet].filter((k) => rightKeySet.has(k)),
    );

    const rows = joinTables(leftRows, rightRows, key, joinState.joinType);
    const nullRowCount = rows.filter((r) => r.clubName === null).length;

    return {
      rows,
      matchedKeySet,
      nullRowCount,
    };
  }, [joinState.joinType]);

  // -------------------------------------------------------------------------
  // Sync params & summary outside state updaters
  // -------------------------------------------------------------------------
  useEffect(() => {
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;

    if (activePreset === 'preprocess-iqr') {
      if (preprocessScoped.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams(
        {
          datasetId: prepDataset.id,
          column: prepColumn,
          missingStrategy: prepState.missingStrategy,
          removeOutliers: prepState.removeOutliers,
          normalization: prepState.normalization,
        },
        seed,
      );
      const stats = prepPipeline.activeStats;
      const summary: LabExperimentSummary = {
        labTitle: '데이터 전처리·시각화 & 통계 랩',
        presetLabel: buildPresetLabel(activePreset),
        seed,
        params: [
          { label: '데이터셋', value: prepDataset.title },
          { label: '대상 열', value: prepColMeta?.label ?? prepColumn },
          {
            label: '결측치 처리',
            value:
              MISSING_STRATEGY_OPTIONS.find(
                (o) => o.id === prepState.missingStrategy,
              )?.label ?? prepState.missingStrategy,
          },
          {
            label: 'IQR 이상치 제거',
            value: prepState.removeOutliers ? '제거함' : '포함',
          },
          {
            label: '정규화',
            value:
              NORMALIZATION_OPTIONS.find((o) => o.id === prepState.normalization)
                ?.label ?? prepState.normalization,
          },
        ],
        metrics: [
          { label: '유효 행 수', value: `${stats.count}행` },
          { label: '평균 (Mean)', value: formatMetric(stats.mean) },
          { label: '중앙값 (Median)', value: formatMetric(stats.median) },
          { label: '표준편차 (StdDev)', value: formatMetric(stats.stdDev) },
          { label: '사분위 범위 (IQR)', value: formatMetric(stats.iqr) },
          {
            label: '탐지된 이상치',
            value: `${prepPipeline.statsBeforeOutlier.outlierIndices.length}건`,
          },
        ],
        observationNote:
          prepPipeline.statsBeforeOutlier.outlierIndices.length > 0
            ? `이상치 포함 평균 ${formatMetric(prepPipeline.statsBeforeOutlier.mean)} vs 제거 후 평균 ${formatMetric(stats.mean)}`
            : '탐지된 IQR 이상치가 없습니다.',
        reproduceUrl: '',
      };
      emitSummary(summary);
      return;
    }

    if (activePreset === 'viz-distortion-corr') {
      if (vizScoped.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams(
        {
          datasetId: vizDataset.id,
          barColumn: vizBarColumn,
          xColumn: vizXColumn,
          yColumn: vizYColumn,
          truncateYAxis: vizState.truncateYAxis,
          truncateStartPercent: vizState.truncateStartPercent,
          excludeScatterOutlier: vizState.excludeScatterOutlier,
          showSimpsonSubgroups: vizState.showSimpsonSubgroups,
        },
        seed,
      );
      const summary: LabExperimentSummary = {
        labTitle: '데이터 전처리·시각화 & 통계 랩',
        presetLabel: buildPresetLabel(activePreset),
        seed,
        params: [
          { label: '데이터셋', value: vizDataset.title },
          {
            label: 'Y축 절단',
            value: vizState.truncateYAxis
              ? `시작 ${vizBarData.safeTruncatedStart} (${vizState.truncateStartPercent}%)`
              : '0 기준선 (정직)',
          },
          {
            label: '산점도 이상치',
            value: vizState.excludeScatterOutlier ? '제외' : '포함',
          },
          {
            label: '심슨의 역설 보기',
            value: vizState.showSimpsonSubgroups ? '학과별 분해' : '전체 집계',
          },
        ],
        metrics: [
          {
            label: '실제 최댓값/최솟값 배율',
            value: `${vizBarData.trueRatio.toFixed(2)}x`,
          },
          {
            label: '시각적 막대 배율',
            value: `${vizBarData.visualRatio.toFixed(2)}x`,
          },
          {
            label: '피어슨 상관계수 r',
            value:
              vizScatterData.corrActive.r !== null
                ? vizScatterData.corrActive.r.toFixed(3)
                : '-',
          },
          {
            label: '유효 쌍 수 (n)',
            value: `${vizScatterData.corrActive.pairCount}쌍`,
          },
          {
            label: '심슨 역설 판정',
            value: simpsonEvaluation.paradoxDetected ? '역전 탐지됨' : '없음',
          },
        ],
        observationNote:
          'Y축 절단 배율, 이상치 유무에 따른 r 변화, 전체 집계 대비 세부 집단 합격률 역전을 비교했습니다.',
        reproduceUrl: '',
      };
      emitSummary(summary);
      return;
    }

    if (joinScoped.scopeKey !== currentScopeKey) {
      return;
    }
    emitParams({ joinType: joinState.joinType }, seed);
    emitSummary({
      labTitle: '데이터 전처리·시각화 & 통계 랩',
      presetLabel: buildPresetLabel(activePreset),
      seed,
      params: [
        { label: '조인 방식', value: joinState.joinType === 'inner' ? 'INNER JOIN' : 'LEFT JOIN' },
        { label: '기준 키', value: JOIN_DATASET_PAIR.joinKey },
      ],
      metrics: [
        { label: '왼쪽 테이블 행 수', value: `${JOIN_DATASET_PAIR.leftTable.rows.length}행` },
        { label: '오른쪽 테이블 행 수', value: `${JOIN_DATASET_PAIR.rightTable.rows.length}행` },
        { label: '조인 결과 행 수', value: `${joinResult.rows.length}행` },
        { label: '미매칭 NULL 행', value: `${joinResult.nullRowCount}행` },
      ],
      observationNote:
        joinState.joinType === 'inner'
          ? '양쪽 테이블에 모두 존재하는 키만 결합했습니다.'
          : '왼쪽 테이블 모든 행을 유지하고 미매칭 오른쪽 속성을 NULL로 채웠습니다.',
      reproduceUrl: '',
    });
  }, [
    activePreset,
    currentScopeKey,
    seed,
    preprocessScoped.scopeKey,
    prepDataset,
    prepColumn,
    prepColMeta,
    prepState,
    prepPipeline,
    vizScoped.scopeKey,
    vizDataset,
    vizBarColumn,
    vizXColumn,
    vizYColumn,
    vizState,
    vizBarData,
    vizScatterData,
    simpsonEvaluation,
    joinScoped.scopeKey,
    joinState.joinType,
    joinResult,
  ]);

  // -------------------------------------------------------------------------
  // Render Helpers
  // -------------------------------------------------------------------------
  const containerTextClass = presentationMode ? 'text-base md:text-lg' : 'text-base';

  if (activePreset === 'preprocess-iqr') {
    const boxStats = prepPipeline.statsBeforeOutlier;
    const activeStats = prepPipeline.activeStats;
    const minPlot = boxStats.min ?? 0;
    const maxPlot = boxStats.max ?? 1;
    const span = maxPlot - minPlot;
    const plotWidth = 520;
    const padX = 36;
    const innerWidth = plotWidth - padX * 2;
    const mapX = (v: number): number => {
      if (!Number.isFinite(v) || span <= 0) {
        return padX + innerWidth / 2;
      }
      return padX + ((v - minPlot) / span) * innerWidth;
    };

    const bins = prepPipeline.histogramBins;
    const maxBinCount = Math.max(1, ...bins.map((b) => b.count));

    return (
      <section
        data-lab-id="data-prep-viz-lab"
        data-preset-id={activePreset}
        aria-label="결측치 · IQR 이상치 전처리 & 정규화"
        className={`space-y-6 ${containerTextClass}`}
      >
        {/* S5 Source Header */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-[#111111]">
              {prepDataset.title}
            </h2>
            <SourceBadge label={prepDataset.sourceLabel} />
          </div>
          <p className="mt-2 text-sm text-[#595959] leading-relaxed">
            {prepDataset.description}
          </p>
        </div>

        {/* Controls Panel */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4 sm:p-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prep-dataset-select"
                className="block text-sm font-medium text-[#111111] mb-1.5"
              >
                데이터셋 선택
              </label>
              <select
                id="prep-dataset-select"
                aria-label="데이터셋 선택"
                value={prepDataset.id}
                onChange={(e) => {
                  const nextDs = getDatasetById(e.target.value, 'student-sleep-score');
                  const nextCol = nextDs.numericColumns[0] ?? '';
                  setPreprocessScoped((prev) => ({
                    scopeKey: prev.scopeKey,
                    data: {
                      ...prev.data,
                      datasetId: nextDs.id,
                      column: nextCol,
                    },
                  }));
                }}
                className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-3 py-2 text-sm text-[#111111]"
              >
                {DATASETS.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prep-column-select"
                className="block text-sm font-medium text-[#111111] mb-1.5"
              >
                분석 열 선택
              </label>
              <select
                id="prep-column-select"
                aria-label="분석 열 선택"
                value={prepColumn}
                onChange={(e) => {
                  const nextCol = e.target.value;
                  setPreprocessScoped((prev) => ({
                    scopeKey: prev.scopeKey,
                    data: {
                      ...prev.data,
                      column: nextCol,
                    },
                  }));
                }}
                className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-3 py-2 text-sm text-[#111111]"
              >
                {prepDataset.numericColumns.map((colKey) => {
                  const meta = getColumnMeta(prepDataset, colKey);
                  return (
                    <option key={colKey} value={colKey}>
                      {meta ? `${meta.label}${meta.unit ? ` (${meta.unit})` : ''}` : colKey}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div>
              <span className="block text-sm font-medium text-[#111111] mb-1.5">
                결측치 처리 방식
              </span>
              <div className="flex flex-wrap gap-2">
                {MISSING_STRATEGY_OPTIONS.map((opt) => {
                  const active = prepState.missingStrategy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setPreprocessScoped((prev) => ({
                          scopeKey: prev.scopeKey,
                          data: { ...prev.data, missingStrategy: opt.id },
                        }))
                      }
                      className={`min-h-[44px] rounded-[var(--r-btn)] border px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                          : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#111111] mb-1.5">
                이상치 처리 (1.5 × IQR)
              </span>
              <button
                type="button"
                aria-pressed={prepState.removeOutliers}
                onClick={() =>
                  setPreprocessScoped((prev) => ({
                    scopeKey: prev.scopeKey,
                    data: {
                      ...prev.data,
                      removeOutliers: !prev.data.removeOutliers,
                    },
                  }))
                }
                className={`min-h-[44px] w-full sm:w-auto rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
                  prepState.removeOutliers
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                    : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
                }`}
              >
                {prepState.removeOutliers
                  ? `IQR 이상치 제거 ON (${prepPipeline.removedOutlierCount}건 제외됨)`
                  : `IQR 이상치 제거 OFF (${prepPipeline.statsBeforeOutlier.outlierIndices.length}건 탐지)`}
              </button>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#111111] mb-1.5">
                정규화 / 표준화
              </span>
              <div className="flex flex-wrap gap-2">
                {NORMALIZATION_OPTIONS.map((opt) => {
                  const active = prepState.normalization === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setPreprocessScoped((prev) => ({
                          scopeKey: prev.scopeKey,
                          data: { ...prev.data, normalization: opt.id },
                        }))
                      }
                      className={`min-h-[44px] rounded-[var(--r-btn)] border px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                          : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Live Stats Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
            <div className="text-[13px] text-[#595959]">평균 (Mean)</div>
            <div
              data-testid="stat-mean-value"
              className="mt-1 text-xl font-medium text-[#111111] tabular-nums"
            >
              {formatMetric(activeStats.mean)}
              {prepColMeta?.unit ? (
                <span className="ml-1 text-[13px] text-[#595959]">
                  {prepColMeta.unit}
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
            <div className="text-[13px] text-[#595959]">중앙값 (Median)</div>
            <div
              data-testid="stat-median-value"
              className="mt-1 text-xl font-medium text-[#1a4be0] tabular-nums"
            >
              {formatMetric(activeStats.median)}
              {prepColMeta?.unit ? (
                <span className="ml-1 text-[13px] text-[#595959]">
                  {prepColMeta.unit}
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
            <div className="text-[13px] text-[#595959]">표준편차 (StdDev)</div>
            <div
              data-testid="stat-stddev-value"
              className="mt-1 text-xl font-medium text-[#111111] tabular-nums"
            >
              {formatMetric(activeStats.stdDev)}
            </div>
          </div>

          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
            <div className="text-[13px] text-[#595959]">IQR (Q3 − Q1)</div>
            <div
              data-testid="stat-iqr-value"
              className="mt-1 text-xl font-medium text-[#111111] tabular-nums"
            >
              {formatMetric(activeStats.iqr)}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
            <div className="text-[13px] text-[#595959]">탐지 이상치 / 유효행</div>
            <div
              data-testid="stat-outliers-value"
              className="mt-1 text-xl font-medium text-[#111111] tabular-nums"
            >
              {prepPipeline.statsBeforeOutlier.outlierIndices.length}건 /{' '}
              {activeStats.count}행
            </div>
          </div>
        </div>

        {/* Visualizations: Box Plot + Histogram */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Box Plot */}
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-medium text-[#111111]">
                IQR 상자 그림 (Box Plot · 원본 분포 기준)
              </h3>
              <span className="text-[13px] text-[#595959] tabular-nums">
                상한 울타리: {formatMetric(boxStats.upperFence)}
              </span>
            </div>
            {boxStats.count > 0 &&
            boxStats.q1 !== null &&
            boxStats.q3 !== null &&
            boxStats.median !== null &&
            boxStats.mean !== null ? (
              <svg
                viewBox={`0 0 ${plotWidth} 160`}
                role="img"
                aria-label="IQR 상자 그림"
                className="w-full h-auto"
              >
                {/* Baseline */}
                <line
                  x1={padX}
                  y1={126}
                  x2={plotWidth - padX}
                  y2={126}
                  stroke="rgba(17,17,17,0.18)"
                  strokeWidth={1}
                />
                {/* Whisker range (non-outlier min..max or fences) */}
                {(() => {
                  const nonOutliers = prepPipeline.missingAppliedWithMeta
                    .map((item, idx) =>
                      !prepPipeline.outlierIndexSet.has(idx)
                        ? item.numericVal
                        : null,
                    )
                    .filter((v): v is number => v !== null);
                  const wMin =
                    nonOutliers.length > 0 ? Math.min(...nonOutliers) : minPlot;
                  const wMax =
                    nonOutliers.length > 0 ? Math.max(...nonOutliers) : maxPlot;
                  const xWMin = mapX(wMin);
                  const xWMax = mapX(wMax);
                  const xQ1 = mapX(boxStats.q1!);
                  const xQ3 = mapX(boxStats.q3!);
                  const xMed = mapX(boxStats.median!);
                  const xMean = mapX(activeStats.mean ?? boxStats.mean!);
                  const boxWidth = Math.max(4, xQ3 - xQ1);

                  return (
                    <>
                      <line
                        x1={xWMin}
                        y1={64}
                        x2={xWMax}
                        y2={64}
                        stroke="#111111"
                        strokeWidth={1.5}
                      />
                      <line
                        x1={xWMin}
                        y1={50}
                        x2={xWMin}
                        y2={78}
                        stroke="#111111"
                        strokeWidth={1.5}
                      />
                      <line
                        x1={xWMax}
                        y1={50}
                        x2={xWMax}
                        y2={78}
                        stroke="#111111"
                        strokeWidth={1.5}
                      />
                      {/* IQR Box */}
                      <rect
                        x={xQ1}
                        y={38}
                        width={boxWidth}
                        height={52}
                        fill="rgba(26, 75, 224, 0.14)"
                        stroke="#1a4be0"
                        strokeWidth={2}
                        rx={4}
                      />
                      {/* Median line */}
                      <line
                        x1={xMed}
                        y1={36}
                        x2={xMed}
                        y2={92}
                        stroke="#1a4be0"
                        strokeWidth={3}
                      />
                      {/* Active Mean marker (diamond) */}
                      <polygon
                        points={`${xMean},20 ${xMean + 6},27 ${xMean},34 ${xMean - 6},27`}
                        fill="#111111"
                      />
                      <text
                        x={xMean}
                        y={15}
                        textAnchor="middle"
                        fontSize={11}
                        fill="#111111"
                      >
                        평균
                      </text>
                      {/* Outlier dots */}
                      {prepPipeline.statsBeforeOutlier.outlierIndices.map(
                        (outIdx) => {
                          const val =
                            prepPipeline.missingAppliedWithMeta[outIdx]
                              ?.numericVal;
                          if (val === null || val === undefined) {
                            return null;
                          }
                          const cx = mapX(val);
                          return (
                            <g key={outIdx}>
                              <circle
                                cx={cx}
                                cy={64}
                                r={6}
                                fill={
                                  prepState.removeOutliers ? '#ffffff' : '#1a4be0'
                                }
                                stroke="#1a4be0"
                                strokeWidth={2}
                                strokeDasharray={
                                  prepState.removeOutliers ? '2 2' : undefined
                                }
                              />
                              <text
                                x={cx}
                                y={108}
                                textAnchor="middle"
                                fontSize={11}
                                fill="#1a4be0"
                              >
                                이상치 {val}
                              </text>
                            </g>
                          );
                        },
                      )}
                      {/* Min / Q1 / Med / Q3 / Max labels */}
                      <text
                        x={padX}
                        y={144}
                        textAnchor="start"
                        fontSize={11}
                        fill="#595959"
                      >
                        최소 {formatMetric(minPlot, 1)}
                      </text>
                      <text
                        x={xMed}
                        y={144}
                        textAnchor="middle"
                        fontSize={11}
                        fill="#1a4be0"
                      >
                        중앙 {formatMetric(boxStats.median, 1)}
                      </text>
                      <text
                        x={plotWidth - padX}
                        y={144}
                        textAnchor="end"
                        fontSize={11}
                        fill="#595959"
                      >
                        최대 {formatMetric(maxPlot, 1)}
                      </text>
                    </>
                  );
                })()}
              </svg>
            ) : (
              <p className="text-sm text-[#595959] py-8 text-center">
                유효한 수치 데이터가 없습니다.
              </p>
            )}
          </div>

          {/* Histogram */}
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-medium text-[#111111]">
                값 분포 히스토그램 (
                {prepState.normalization === 'none'
                  ? '원본 스케일'
                  : prepState.normalization === 'minmax'
                    ? 'Min-Max [0, 1]'
                    : 'Z-score 표준화'}
                )
              </h3>
              <span className="text-[13px] text-[#595959] tabular-nums">
                범위: {formatMetric(prepPipeline.normalizedStats.min)} ~{' '}
                {formatMetric(prepPipeline.normalizedStats.max)}
              </span>
            </div>
            {bins.length > 0 ? (
              <svg
                viewBox="0 0 520 160"
                role="img"
                aria-label="전처리 후 값 분포 히스토그램"
                className="w-full h-auto"
              >
                <line
                  x1={32}
                  y1={124}
                  x2={492}
                  y2={124}
                  stroke="rgba(17,17,17,0.18)"
                  strokeWidth={1}
                />
                {bins.map((bin, idx) => {
                  const slotWidth = 460 / bins.length;
                  const barWidth = Math.max(12, slotWidth - 10);
                  const barHeight = (bin.count / maxBinCount) * 92;
                  const x = 32 + idx * slotWidth + (slotWidth - barWidth) / 2;
                  const y = 124 - barHeight;
                  return (
                    <g key={`${idx}-${bin.start}`}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        fill="#1a4be0"
                        fillOpacity={0.82}
                        rx={3}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={Math.max(14, y - 5)}
                        textAnchor="middle"
                        fontSize={11}
                        fill="#111111"
                      >
                        {bin.count}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={142}
                        textAnchor="middle"
                        fontSize={11}
                        fill="#595959"
                      >
                        {bin.start.toFixed(1)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <p className="text-sm text-[#595959] py-8 text-center">
                히스토그램을 그릴 유효 데이터가 없습니다.
              </p>
            )}
          </div>
        </div>

        {/* Data Preview Table */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-medium text-[#111111]">
              전처리 결과 데이터 미리보기 ({prepPipeline.activeItems.length}행 표시
              {prepPipeline.droppedCount > 0
                ? `, 결측 삭제 ${prepPipeline.droppedCount}행`
                : ''}
              )
            </h3>
          </div>
          <div className="max-h-72 overflow-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
            <table
              aria-label="전처리 데이터 미리보기 테이블"
              className="w-full border-collapse text-sm"
            >
              <thead className="sticky top-0 bg-[#f4f4f4] text-left text-[13px] text-[#595959]">
                <tr>
                  <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                    {prepLabelCol.label}
                  </th>
                  <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                    전처리 값 ({prepColMeta?.label ?? prepColumn})
                  </th>
                  <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                    정규화 값
                  </th>
                  <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                    상태
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--p-line)]">
                {prepPipeline.activeItems.map((item, idx) => {
                  const normVal = prepPipeline.normalizedValues[idx];
                  const origMissingIndex = prepPipeline.missingAppliedWithMeta.indexOf(item);
                  const isOutlier = prepPipeline.outlierIndexSet.has(origMissingIndex);

                  return (
                    <tr
                      key={`${item.label}-${idx}`}
                      className={
                        isOutlier
                          ? 'bg-[rgba(26,75,224,0.06)]'
                          : item.wasImputed
                            ? 'bg-[#f4f4f4]'
                            : 'bg-white'
                      }
                    >
                      <td className="px-3 py-2 font-medium text-[#111111]">
                        {item.label}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[#111111]">
                        {item.numericVal !== null ? (
                          formatMetric(item.numericVal)
                        ) : (
                          <span className="inline-block rounded px-2 py-0.5 text-[13px] font-medium bg-[#f4f4f4] border border-[var(--p-line)] text-[#595959]">
                            NULL
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[#595959]">
                        {normVal !== null ? formatMetric(normVal, 3) : '-'}
                      </td>
                      <td className="px-3 py-2">
                        {item.numericVal === null ? (
                          <span className="inline-block rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-0.5 text-[13px] text-[#595959]">
                            결측치
                          </span>
                        ) : isOutlier ? (
                          <span className="inline-block rounded-full bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-white">
                            IQR 이상치
                          </span>
                        ) : item.wasImputed ? (
                          <span className="inline-block rounded-full border border-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-[#1a4be0]">
                            대체됨
                          </span>
                        ) : (
                          <span className="text-[13px] text-[#595959]">정상</span>
                        )}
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

  if (activePreset === 'viz-distortion-corr') {
    // Scatter plot bounds
    const xs = vizScatterData.allPoints.map((p) => p.x);
    const ys = vizScatterData.allPoints.map((p) => p.y);
    const xMin = xs.length > 0 ? Math.min(...xs) : 0;
    const xMax = xs.length > 0 ? Math.max(...xs) : 1;
    const yMin = ys.length > 0 ? Math.min(...ys) : 0;
    const yMax = ys.length > 0 ? Math.max(...ys) : 1;
    const xSpan = xMax - xMin;
    const ySpan = yMax - yMin;

    const scatterH = 260;
    const sPadL = 48;
    const sPadR = 24;
    const sPadT = 20;
    const sPadB = 36;
    const mapSX = (x: number): number =>
      xSpan <= 0
        ? sPadL + (scatterW - sPadL - sPadR) / 2
        : sPadL + ((x - xMin) / xSpan) * (scatterW - sPadL - sPadR);
    const mapSY = (y: number): number =>
      ySpan <= 0
        ? sPadT + (scatterH - sPadT - sPadB) / 2
        : scatterH -
          sPadB -
          ((y - yMin) / ySpan) * (scatterH - sPadT - sPadB);

    const selectPoint = (idx: number) =>
      setVizScoped((prev) => ({
        ...prev,
        data: { ...prev.data, selectedPointIndex: idx },
      }));

    // Transparent hit circles can overlap. Prefer the closest mark over SVG paint order.
    const nearestPoint = (clientX: number, clientY: number, fallback: number) => {
      const bounds = scatterRef.current?.getBoundingClientRect();
      if (!bounds?.width || !bounds.height) return fallback;
      const x = (clientX - bounds.left) * scatterW / bounds.width;
      const y = (clientY - bounds.top) * scatterH / bounds.height;
      let nearest = fallback;
      let distance = Infinity;
      for (const pt of vizScatterData.allPoints) {
        const d = Math.hypot(mapSX(pt.x) - x, mapSY(pt.y) - y);
        if (d < distance) {
          nearest = pt.idx;
          distance = d;
        }
      }
      return nearest;
    };

    const selectedPoint =
      vizState.selectedPointIndex !== null
        ? vizScatterData.allPoints.find(
            (p) => p.idx === vizState.selectedPointIndex,
          ) ?? null
        : null;

    const xMeta = getColumnMeta(vizDataset, vizXColumn);
    const yMeta = getColumnMeta(vizDataset, vizYColumn);
    const barMeta = getColumnMeta(vizDataset, vizBarColumn);

    return (
      <section
        data-lab-id="data-prep-viz-lab"
        data-preset-id={activePreset}
        aria-label="차트 왜곡 · 상관계수 & 심슨의 역설"
        className={`space-y-6 ${containerTextClass}`}
      >
        {/* Source Header & Dataset Switch */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-[#111111]">
              {vizDataset.title}
            </h2>
            <SourceBadge label={vizDataset.sourceLabel} />
          </div>
          <p className="text-sm text-[#595959] leading-relaxed">
            {vizDataset.description}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="viz-dataset-select"
              className="text-sm font-medium text-[#111111]"
            >
              시각화 데이터셋:
            </label>
            <select
              id="viz-dataset-select"
              aria-label="시각화 데이터셋 선택"
              value={vizDataset.id}
              onChange={(e) => {
                const nextDs = getDatasetById(e.target.value, 'temp-icecream');
                setVizScoped((prev) => ({
                  scopeKey: prev.scopeKey,
                  data: {
                    ...prev.data,
                    datasetId: nextDs.id,
                    barColumn: nextDs.numericColumns[0] ?? '',
                    xColumn: nextDs.numericColumns[0] ?? '',
                    yColumn:
                      nextDs.numericColumns[1] ??
                      nextDs.numericColumns[0] ??
                      '',
                    selectedPointIndex: null,
                  },
                }));
              }}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-3 py-2 text-sm text-[#111111]"
            >
              {DATASETS.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Part 1: Y-axis Baseline Distortion */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-medium text-[#111111]">
                1. Y축 기준선 왜곡 비교 ({barMeta?.label ?? vizBarColumn})
              </h3>
              <p className="text-sm text-[#595959]">
                실제 최댓값/최솟값 비율은{' '}
                <strong className="text-[#111111] tabular-nums">
                  {vizBarData.trueRatio.toFixed(2)}배
                </strong>
                이지만, 절단된 Y축에서는{' '}
                <strong className="text-[#1a4be0] tabular-nums">
                  {vizBarData.visualRatio.toFixed(2)}배
                </strong>
                처럼 보입니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={vizState.truncateYAxis}
                onClick={() =>
                  setVizScoped((prev) => {
                    const nextTruncate = !prev.data.truncateYAxis;
                    return {
                      scopeKey: prev.scopeKey,
                      data: {
                        ...prev.data,
                        truncateYAxis: nextTruncate,
                        truncateStartPercent:
                          nextTruncate && prev.data.truncateStartPercent === 0
                            ? 85
                            : prev.data.truncateStartPercent,
                      },
                    };
                  })
                }
                className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
                  vizState.truncateYAxis
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                    : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
                }`}
              >
                Y축 하단 절단 비교
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-[var(--r-sm)] bg-[#f4f4f4] px-4 py-2.5 border border-[var(--p-line)]">
            <label
              htmlFor="y-truncate-slider"
              className="text-sm font-medium text-[#111111]"
            >
              절단된 Y축 시작값 비율 ({vizBarData.effectivePercent}% · 시작값{' '}
              <span className="tabular-nums">{vizBarData.safeTruncatedStart}</span>)
            </label>
            <input
              id="y-truncate-slider"
              aria-label="절단된 Y축 시작값 비율"
              type="range"
              min={0}
              max={95}
              step={5}
              disabled={!vizState.truncateYAxis}
              value={vizBarData.effectivePercent}
              onChange={(e) => {
                const nextPct = Number(e.target.value);
                setVizScoped((prev) => ({
                  scopeKey: prev.scopeKey,
                  data: {
                    ...prev.data,
                    truncateYAxis: nextPct > 0,
                    truncateStartPercent: nextPct,
                  },
                }));
              }}
              className="min-h-[44px] flex-1 min-w-[160px] accent-[#1a4be0] disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Honest Chart (0 baseline) */}
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] p-3">
              <div className="mb-2 flex items-center justify-between text-[13px]">
                <span className="font-medium text-[#111111]">
                  정직한 막대그래프 (Y축 시작 = 0)
                </span>
                <span className="text-[#595959] tabular-nums">
                  배율 {vizBarData.trueRatio.toFixed(2)}x
                </span>
              </div>
              <svg
                viewBox="0 0 420 180"
                role="img"
                aria-label="0부터 시작하는 정직한 막대그래프"
                className="w-full h-auto"
              >
                <line
                  x1={38}
                  y1={146}
                  x2={406}
                  y2={146}
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />
                <text x={32} y={148} textAnchor="end" fontSize={11} fill="#595959">
                  0
                </text>
                <text x={32} y={24} textAnchor="end" fontSize={11} fill="#595959">
                  {vizBarData.maxVal}
                </text>
                {vizBarData.items.map((item, idx) => {
                  const slot = 368 / Math.max(1, vizBarData.items.length);
                  const barW = Math.max(10, slot - 8);
                  const denom = Math.max(1, vizBarData.maxVal);
                  const h = (item.value / denom) * 124;
                  const x = 38 + idx * slot + (slot - barW) / 2;
                  const y = 146 - h;
                  return (
                    <g key={item.label}>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(1, h)}
                        fill="#111111"
                        fillOpacity={0.78}
                        rx={2}
                      />
                      <text
                        x={x + barW / 2}
                        y={164}
                        textAnchor="middle"
                        fontSize={9}
                        fill="#595959"
                      >
                        {item.label.slice(0, 4)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Truncated Chart */}
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] p-3">
              <div className="mb-2 flex items-center justify-between text-[13px]">
                <span className="font-medium text-[#1a4be0]">
                  절단된 막대그래프 (Y축 시작 = {vizBarData.safeTruncatedStart})
                </span>
                <span className="font-medium text-[#1a4be0] tabular-nums">
                  시각 배율 {vizBarData.visualRatio.toFixed(2)}x
                </span>
              </div>
              <svg
                viewBox="0 0 420 180"
                role="img"
                aria-label="Y축 시작값이 절단된 막대그래프"
                className="w-full h-auto"
              >
                <line
                  x1={38}
                  y1={146}
                  x2={406}
                  y2={146}
                  stroke="#1a4be0"
                  strokeWidth={1.5}
                />
                <text x={32} y={148} textAnchor="end" fontSize={11} fill="#1a4be0">
                  {vizBarData.safeTruncatedStart}
                </text>
                <text x={32} y={24} textAnchor="end" fontSize={11} fill="#595959">
                  {vizBarData.maxVal}
                </text>
                {vizBarData.items.map((item, idx) => {
                  const slot = 368 / Math.max(1, vizBarData.items.length);
                  const barW = Math.max(10, slot - 8);
                  const denom = Math.max(
                    1,
                    vizBarData.maxVal - vizBarData.safeTruncatedStart,
                  );
                  const h =
                    (Math.max(0, item.value - vizBarData.safeTruncatedStart) /
                      denom) *
                    124;
                  const x = 38 + idx * slot + (slot - barW) / 2;
                  const y = 146 - h;
                  return (
                    <g key={item.label}>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(1, h)}
                        fill="#1a4be0"
                        fillOpacity={0.85}
                        rx={2}
                      />
                      <text
                        x={x + barW / 2}
                        y={164}
                        textAnchor="middle"
                        fontSize={9}
                        fill="#595959"
                      >
                        {item.label.slice(0, 4)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Part 2: Scatter Plot + Pearson r */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-medium text-[#111111]">
                2. 산점도와 피어슨 상관계수 (r)
              </h3>
              <p className="text-sm text-[#595959]">
                {xMeta?.label ?? vizXColumn} 대 {yMeta?.label ?? vizYColumn} 관계를
                비교합니다.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="scatter-pearson-r"
                className="rounded-full border border-[#1a4be0] bg-[#f4f4f4] px-3.5 py-1.5 text-sm font-medium text-[#1a4be0] tabular-nums"
              >
                r ={' '}
                {vizScatterData.corrActive.r !== null
                  ? vizScatterData.corrActive.r.toFixed(3)
                  : '-'}{' '}
                (n={vizScatterData.corrActive.pairCount})
              </span>
              <button
                type="button"
                aria-pressed={vizState.excludeScatterOutlier}
                disabled={!vizScatterData.hasOutliers}
                onClick={() =>
                  setVizScoped((prev) => ({
                    scopeKey: prev.scopeKey,
                    data: {
                      ...prev.data,
                      excludeScatterOutlier: !prev.data.excludeScatterOutlier,
                    },
                  }))
                }
                className={`min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-sm font-medium transition-colors ${
                  vizState.excludeScatterOutlier
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                    : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
                } disabled:opacity-50`}
              >
                축제·오입력 이상치 제외
              </button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] p-3">
              <svg
                ref={scatterRef}
                viewBox={`0 0 ${scatterW} ${scatterH}`}
                role="group"
                aria-label="상관관계 산점도"
                className="w-full h-auto overflow-visible"
              >
                {/* Axes */}
                <line
                  x1={sPadL}
                  y1={scatterH - sPadB}
                  x2={scatterW - sPadR}
                  y2={scatterH - sPadB}
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />
                <line
                  x1={sPadL}
                  y1={sPadT}
                  x2={sPadL}
                  y2={scatterH - sPadB}
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />
                {/* Regression line */}
                {vizScatterData.linearFit ? (
                  <line
                    x1={mapSX(xMin)}
                    y1={mapSY(
                      vizScatterData.linearFit.slope * xMin +
                        vizScatterData.linearFit.intercept,
                    )}
                    x2={mapSX(xMax)}
                    y2={mapSY(
                      vizScatterData.linearFit.slope * xMax +
                        vizScatterData.linearFit.intercept,
                    )}
                    stroke="#1a4be0"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                ) : null}
                {/* Points */}
                {vizScatterData.allPoints.map((pt) => {
                  const excluded =
                    vizState.excludeScatterOutlier && pt.isOutlier;
                  const cx = mapSX(pt.x);
                  const cy = mapSY(pt.y);
                  const isSelected = vizState.selectedPointIndex === pt.idx;
                  return (
                    <g
                      key={pt.idx}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${pt.label}: ${xMeta?.label ?? vizXColumn} ${pt.x}, ${yMeta?.label ?? vizYColumn} ${pt.y}`}
                      onClick={(e) => selectPoint(
                        e.detail === 0 ? pt.idx : nearestPoint(e.clientX, e.clientY, pt.idx),
                      )}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectPoint(pt.idx);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <circle cx={cx} cy={cy} r={hitRadius} fill="transparent" />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 7 : 5.5}
                        fill={
                          excluded
                            ? '#ffffff'
                            : pt.isOutlier
                              ? '#1a4be0'
                              : '#111111'
                        }
                        fillOpacity={excluded ? 1 : 0.88}
                        stroke={pt.isOutlier ? '#1a4be0' : '#111111'}
                        strokeWidth={excluded ? 2 : isSelected ? 2.5 : 1}
                        strokeDasharray={excluded ? '2 2' : undefined}
                      />
                    </g>
                  );
                })}
                <text
                  x={(sPadL + scatterW - sPadR) / 2}
                  y={scatterH - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fill="#595959"
                >
                  {xMeta?.label ?? vizXColumn} ({xMin} ~ {xMax})
                </text>
                <text
                  x={10}
                  y={sPadT + 10}
                  fontSize={11}
                  fill="#595959"
                >
                  {yMax}
                </text>
                <text
                  x={10}
                  y={scatterH - sPadB}
                  fontSize={11}
                  fill="#595959"
                >
                  {yMin}
                </text>
              </svg>
            </div>

            <div className="min-w-0 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-4 space-y-3 text-sm">
              <div className="font-medium text-[#111111]">축 변수 변경</div>
              <div className="space-y-2">
                <label className="block text-[13px] text-[#595959]">
                  X축 변수
                  <select
                    aria-label="산점도 X축 선택"
                    value={vizXColumn}
                    onChange={(e) =>
                      setVizScoped((prev) => ({
                        scopeKey: prev.scopeKey,
                        data: { ...prev.data, xColumn: e.target.value },
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-2.5 py-1.5 text-sm text-[#111111]"
                  >
                    {vizDataset.numericColumns.map((c) => (
                      <option key={c} value={c}>
                        {getColumnMeta(vizDataset, c)?.label ?? c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] text-[#595959]">
                  Y축 변수
                  <select
                    aria-label="산점도 Y축 선택"
                    value={vizYColumn}
                    onChange={(e) =>
                      setVizScoped((prev) => ({
                        scopeKey: prev.scopeKey,
                        data: { ...prev.data, yColumn: e.target.value },
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-2.5 py-1.5 text-sm text-[#111111]"
                  >
                    {vizDataset.numericColumns.map((c) => (
                      <option key={c} value={c}>
                        {getColumnMeta(vizDataset, c)?.label ?? c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-[13px] text-[#595959]">
                산점도 지점 선택
                <select
                  value={selectedPoint?.idx ?? ''}
                  onChange={(e) => selectPoint(Number(e.target.value))}
                  className="mt-1 min-h-[44px] min-w-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-white px-2.5 py-1.5 text-sm text-[#111111]"
                >
                  <option value="" disabled>지점을 선택하세요</option>
                  {vizScatterData.allPoints.map((pt) => (
                    <option key={pt.idx} value={pt.idx}>
                      {pt.label} (X={pt.x}, Y={pt.y})
                    </option>
                  ))}
                </select>
              </label>

              <div className="border-t border-[var(--p-line)] pt-2 text-[13px] text-[#595959] tabular-nums">
                <p role="status" className={selectedPoint ? 'text-[#111111]' : undefined}>
                  {selectedPoint ? (
                    <>
                      선택 지점: <strong>{selectedPoint.label}</strong> (X=
                      {selectedPoint.x}, Y={selectedPoint.y})
                    </>
                  ) : '산점도나 목록에서 지점을 선택하면 좌표를 확인할 수 있습니다.'}
                </p>
                {vizDataset.id === 'temp-icecream' ? (
                  <p className="mt-1.5">
                    참고: 아이스크림 판매량과 수영장 방문객의 높은 상관은
                    제3변수(기온)에 의한 의사 상관입니다.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Part 3: Simpson's Paradox */}
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-medium text-[#111111]">
                3. {SIMPSON_DATASET.title}
              </h3>
              <p className="text-sm text-[#595959] mt-0.5">
                {SIMPSON_DATASET.description}
              </p>
            </div>
            <SourceBadge label={SIMPSON_DATASET.sourceLabel} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              aria-pressed={vizState.showSimpsonSubgroups}
              onClick={() =>
                setVizScoped((prev) => ({
                  scopeKey: prev.scopeKey,
                  data: {
                    ...prev.data,
                    showSimpsonSubgroups: !prev.data.showSimpsonSubgroups,
                  },
                }))
              }
              className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
                vizState.showSimpsonSubgroups
                  ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                  : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
              }`}
            >
              {vizState.showSimpsonSubgroups
                ? '세부 학과별 분해 보기 ON'
                : '세부 학과별 분해 보기'}
            </button>

            <span className="rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
              {simpsonEvaluation.paradoxDetected
                ? '심슨의 역설 탐지: 전체 승자와 학과별 승자가 정반대'
                : '역전 없음'}
            </span>
          </div>

          {!vizState.showSimpsonSubgroups ? (
            <div className="space-y-3 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
              <div className="text-sm font-medium text-[#111111]">
                전체 합산 합격률 (집단 크기 차이 미반영)
              </div>
              {simpsonEvaluation.overallByGroup.map((g) => (
                <div key={g.group} className="space-y-1">
                  <div className="flex justify-between text-sm tabular-nums">
                    <span className="font-medium text-[#111111]">
                      {g.group}
                    </span>
                    <span className="text-[#111111]">
                      {g.admitted}/{g.total} ({(g.rate * 100).toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-6 w-full rounded-[var(--r-sm)] bg-white border border-[var(--p-line)] overflow-hidden">
                    <div
                      data-simpson-group={g.group}
                      className="h-full transition-all"
                      style={{
                        width: `${Math.round(g.rate * 100)}%`,
                        backgroundColor:
                          g.group === '지원군 A' ? '#1a4be0' : '#595959',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {simpsonEvaluation.bySubgroup.map((sub) => (
                <div
                  key={sub.subgroup}
                  className="space-y-3 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-4"
                >
                  <div className="text-sm font-medium text-[#111111]">
                    {sub.subgroup} 세부 합격률
                  </div>
                  {sub.groups.map((g) => (
                    <div key={g.group} className="space-y-1">
                      <div className="flex justify-between text-sm tabular-nums">
                        <span className="font-medium text-[#111111]">
                          {g.group}
                        </span>
                        <span className="text-[#111111]">
                          {g.admitted}/{g.total} ({(g.rate * 100).toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-6 w-full rounded-[var(--r-sm)] bg-white border border-[var(--p-line)] overflow-hidden">
                        <div
                          data-simpson-group={g.group}
                          className="h-full transition-all"
                          style={{
                            width: `${Math.round(g.rate * 100)}%`,
                            backgroundColor:
                              g.group === '지원군 A' ? '#1a4be0' : '#595959',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // -------------------------------------------------------------------------
  // Preset 3: Table Join
  // -------------------------------------------------------------------------
  const { leftTable, rightTable, joinKey } = JOIN_DATASET_PAIR;

  return (
    <section
      data-lab-id="data-prep-viz-lab"
      data-preset-id={activePreset}
      aria-label="두 테이블 통합 (Inner / Left Join)"
      className={`space-y-6 ${containerTextClass}`}
    >
      {/* S5 Source Header */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-[#111111]">
            {JOIN_DATASET_PAIR.title}
          </h2>
          <SourceBadge label={JOIN_DATASET_PAIR.sourceLabel} />
        </div>
        <p className="mt-2 text-sm text-[#595959] leading-relaxed">
          {JOIN_DATASET_PAIR.description}
        </p>
      </div>

      {/* Join Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={joinState.joinType === 'inner'}
            onClick={() =>
              setJoinScoped((prev) => ({
                scopeKey: prev.scopeKey,
                data: { joinType: 'inner' },
              }))
            }
            className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
              joinState.joinType === 'inner'
                ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
            }`}
          >
            내부 조인 (INNER JOIN)
          </button>
          <button
            type="button"
            aria-pressed={joinState.joinType === 'left'}
            onClick={() =>
              setJoinScoped((prev) => ({
                scopeKey: prev.scopeKey,
                data: { joinType: 'left' },
              }))
            }
            className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
              joinState.joinType === 'left'
                ? 'border-[#1a4be0] bg-[#1a4be0] text-white'
                : 'border-[var(--p-line)] bg-white text-[#111111] hover:bg-[#f4f4f4]'
            }`}
          >
            왼쪽 외부 조인 (LEFT JOIN)
          </button>
        </div>

        <div className="text-sm text-[#595959] tabular-nums">
          기준 키 <strong className="text-[#111111]">{joinKey}</strong> · 매칭
          키 {joinResult.matchedKeySet.size}종 · 결과{' '}
          <strong className="text-[#1a4be0]">{joinResult.rows.length}행</strong>
        </div>
      </div>

      {/* Two Source Tables Side by Side */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
          <h3 className="mb-2.5 text-sm font-medium text-[#111111]">
            {leftTable.label} ({leftTable.rows.length}행)
          </h3>
          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
            <table
              aria-label="왼쪽 학생 기본 정보 테이블"
              className="w-full border-collapse text-sm"
            >
              <thead className="bg-[#f4f4f4] text-left text-[13px] text-[#595959]">
                <tr>
                  {leftTable.columns.map((col) => (
                    <th
                      key={col.key}
                      className="border-b border-[var(--p-line)] px-3 py-2"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--p-line)]">
                {leftTable.rows.map((row) => {
                  const keyVal = row[joinKey];
                  const isMatched =
                    keyVal !== null && joinResult.matchedKeySet.has(keyVal);
                  return (
                    <tr
                      key={String(keyVal)}
                      className={
                        isMatched ? 'bg-[rgba(26,75,224,0.06)]' : 'bg-[#f4f4f4]'
                      }
                    >
                      {leftTable.columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2 tabular-nums ${
                            col.key === joinKey
                              ? isMatched
                                ? 'font-medium text-[#1a4be0]'
                                : 'font-medium text-[#595959]'
                              : 'text-[#111111]'
                          }`}
                        >
                          {String(row[col.key] ?? '')}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
          <h3 className="mb-2.5 text-sm font-medium text-[#111111]">
            {rightTable.label} ({rightTable.rows.length}행)
          </h3>
          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
            <table
              aria-label="오른쪽 동아리 활동 테이블"
              className="w-full border-collapse text-sm"
            >
              <thead className="bg-[#f4f4f4] text-left text-[13px] text-[#595959]">
                <tr>
                  {rightTable.columns.map((col) => (
                    <th
                      key={col.key}
                      className="border-b border-[var(--p-line)] px-3 py-2"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--p-line)]">
                {rightTable.rows.map((row) => {
                  const keyVal = row[joinKey];
                  const isMatched =
                    keyVal !== null && joinResult.matchedKeySet.has(keyVal);
                  return (
                    <tr
                      key={String(keyVal)}
                      className={
                        isMatched ? 'bg-[rgba(26,75,224,0.06)]' : 'bg-[#f4f4f4]'
                      }
                    >
                      {rightTable.columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2 tabular-nums ${
                            col.key === joinKey
                              ? isMatched
                                ? 'font-medium text-[#1a4be0]'
                                : 'font-medium text-[#595959]'
                              : 'text-[#111111]'
                          }`}
                        >
                          {String(row[col.key] ?? '')}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Result Joined Table */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#111111]">
            조인 결과 ({joinState.joinType.toUpperCase()} JOIN ·{' '}
            {joinResult.rows.length}행)
          </h3>
          <span className="text-[13px] text-[#595959]">
            {joinState.joinType === 'inner'
              ? '양쪽 모두 키가 일치하는 행만 포함 (S103, S106, S109 제외)'
              : '왼쪽 학생 테이블을 모두 보존하며 미가입 학생은 NULL로 표시'}
          </span>
        </div>
        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
          <table
            aria-label="조인 결과 테이블"
            className="w-full border-collapse text-sm"
          >
            <thead className="bg-[#f4f4f4] text-left text-[13px] text-[#595959]">
              <tr>
                <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                  학번
                </th>
                <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                  이름
                </th>
                <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                  반
                </th>
                <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                  동아리
                </th>
                <th className="border-b border-[var(--p-line)] px-3 py-2.5">
                  활동 시간
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--p-line)]">
              {joinResult.rows.map((row, idx) => {
                const isNullRow = row.clubName === null;
                return (
                  <tr
                    key={`${String(row.studentId)}-${idx}`}
                    className={isNullRow ? 'bg-[#f4f4f4]' : 'bg-white'}
                  >
                    <td className="px-3 py-2 font-medium text-[#1a4be0] tabular-nums">
                      {String(row.studentId ?? '')}
                    </td>
                    <td className="px-3 py-2 text-[#111111]">
                      {String(row.name ?? '')}
                    </td>
                    <td className="px-3 py-2 text-[#595959]">
                      {String(row.grade ?? '')}
                    </td>
                    <td className="px-3 py-2">
                      {row.clubName !== null ? (
                        <span className="text-[#111111]">
                          {String(row.clubName)}
                        </span>
                      ) : (
                        <span className="inline-block rounded border border-[var(--p-line)] bg-white px-2 py-0.5 text-[13px] font-medium text-[#595959]">
                          NULL
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {row.hours !== null ? (
                        <span className="text-[#111111]">
                          {String(row.hours)}시간
                        </span>
                      ) : (
                        <span className="inline-block rounded border border-[var(--p-line)] bg-white px-2 py-0.5 text-[13px] font-medium text-[#595959]">
                          NULL
                        </span>
                      )}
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
