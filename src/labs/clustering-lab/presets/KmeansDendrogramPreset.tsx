import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ML_CLUSTERING_DATASETS } from '../../../content/datasets';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CUT_HEIGHT_STEP,
  KMEANS_DENDROGRAM_PRESET_LABEL,
  LAB_TITLE,
  MAX_CUT_HEIGHT,
  MAX_K,
  MIN_CUT_HEIGHT,
  MIN_K,
  buildHierarchicalTree,
  clampInt,
  clampNumber,
  computeNextSeed,
  computeSilhouetteScore,
  cutDendrogram,
  getClusterToken,
  getClusteringDataset,
  getHierarchicalDataset,
  getShapePolygonPoints,
  interpretKMeansClusters,
  parseKmeansDendrogramParams,
  traceKMeans,
  type ClusterVisualToken,
  type ClusteringDatasetId,
  type DendrogramCutResult,
  type DendrogramTree,
  type DistanceMetric,
  type KMeansStep,
  type KmeansDendrogramParams,
  type KmeansSubMode,
  type LinkageMode,
} from '../engine';

interface ScopedKmeansState {
  scopeKey: string;
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: KmeansDendrogramParams;
}

const SUBMODE_OPTIONS: readonly { id: KmeansSubMode; label: string }[] = [
  { id: 'kmeans', label: 'k-평균 (중심 이동)' },
  { id: 'dendrogram', label: '계층적 군집 (덴드로그램)' },
];

const METRIC_OPTIONS: readonly { id: DistanceMetric; label: string }[] = [
  { id: 'euclidean', label: '유클리드 (L2)' },
  { id: 'manhattan', label: '맨해튼 (L1)' },
];

const LINKAGE_OPTIONS: readonly { id: LinkageMode; label: string }[] = [
  { id: 'single', label: '최단 (single)' },
  { id: 'complete', label: '최장 (complete)' },
  { id: 'average', label: '평균 (average)' },
];

const GRID_TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];

function toRecord(params: KmeansDendrogramParams): Record<string, unknown> {
  return {
    k: params.k,
    subMode: params.subMode,
    metric: params.metric,
    linkage: params.linkage,
    cutHeight: params.cutHeight,
    datasetId: params.datasetId,
  };
}

function pillClass(active: boolean): string {
  return [
    'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border px-3.5 py-2 text-[14px] font-medium transition-colors',
    active
      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
  ].join(' ');
}

function getMetricLabel(metric: DistanceMetric): string {
  return metric === 'manhattan' ? '맨해튼 (L1)' : '유클리드 (L2)';
}

function getLinkageLabel(linkage: LinkageMode): string {
  if (linkage === 'single') {
    return '최단 (single)';
  }
  if (linkage === 'complete') {
    return '최장 (complete)';
  }
  return '평균 (average)';
}

function getPhaseBadge(
  step: KMeansStep,
  stepIndex: number,
  totalSteps: number,
): { text: string; className: string } {
  if (step.converged) {
    return {
      text: '수렴 완료',
      className: 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
    };
  }
  if (step.phase === 'init') {
    return {
      text: `초기화 (${stepIndex + 1}/${totalSteps})`,
      className: 'border border-[var(--p-line)] bg-[var(--p-surface)] text-[#111111]',
    };
  }
  if (step.phase === 'assign') {
    return {
      text: `반복 ${step.iteration} · 할당`,
      className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
    };
  }
  return {
    text: `반복 ${step.iteration} · 중심 이동`,
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  };
}

function ClusterSvgMarker({
  token,
  cx,
  cy,
  r = 6,
  strokeWidth = 1.6,
}: {
  token: ClusterVisualToken;
  cx: number;
  cy: number;
  r?: number;
  strokeWidth?: number;
}) {
  if (token.shape === 'circle') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={token.fill}
        stroke={token.stroke}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (token.shape === 'square' || token.shape === 'ring-square') {
    const side = r * 1.85;
    return (
      <rect
        x={cx - side / 2}
        y={cy - side / 2}
        width={side}
        height={side}
        rx={1.5}
        fill={token.fill}
        stroke={token.stroke}
        strokeWidth={token.shape === 'ring-square' ? strokeWidth + 0.5 : strokeWidth}
      />
    );
  }
  return (
    <polygon
      points={getShapePolygonPoints(token.shape, cx, cy, r)}
      fill={token.fill}
      stroke={token.stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  );
}

function buildSummary(
  params: KmeansDendrogramParams,
  seed: number,
  datasetTitle: string,
  step: KMeansStep,
  finalStep: KMeansStep,
  currentStep: number,
  totalSteps: number,
  silhouette: number | null,
  tree: DendrogramTree,
  cut: DendrogramCutResult,
): LabExperimentSummary {
  const metricLabel = getMetricLabel(params.metric);

  if (params.subMode === 'dendrogram') {
    const linkageLabel = getLinkageLabel(params.linkage);
    const hierDataset = getHierarchicalDataset();
    const groupsText = cut.clusters
      .map((members) => `{${members.map((idx) => hierDataset.points[idx].id).join(',')}}`)
      .join(' · ');

    return {
      labTitle: LAB_TITLE,
      presetLabel: KMEANS_DENDROGRAM_PRESET_LABEL,
      seed,
      params: [
        { label: '분석 모드', value: '계층적 군집 (덴드로그램)' },
        { label: '데이터셋', value: `${hierDataset.title} (${hierDataset.sourceLabel})` },
        { label: '거리 척도', value: metricLabel },
        { label: '연결 기준', value: linkageLabel },
        { label: '컷 높이', value: params.cutHeight.toFixed(2) },
      ],
      metrics: [
        { label: '분할된 군집 수', value: `${cut.clusterCount}개 (총 ${tree.leafCount}개 지점)` },
        { label: '총 병합 단계', value: `${tree.merges.length}단계` },
        { label: '최대 병합 거리', value: tree.maxHeight.toFixed(3) },
        { label: '현재 군집 구성', value: groupsText },
      ],
      observationNote: `${linkageLabel} 연결법과 ${metricLabel} 거리로 8개 지점(A~H)을 상향식 병합한 뒤 컷 높이 ${params.cutHeight.toFixed(2)}에서 자르면 ${cut.clusterCount}개 군집(${groupsText})으로 나뉩니다.`,
      reproduceUrl: '',
    };
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: KMEANS_DENDROGRAM_PRESET_LABEL,
    seed,
    params: [
      { label: '분석 모드', value: 'k-평균 (중심 이동)' },
      { label: '데이터셋', value: datasetTitle },
      { label: '군집 수 (k)', value: `${params.k}개` },
      { label: '거리 척도', value: metricLabel },
    ],
    metrics: [
      { label: '진행 단계', value: `${currentStep + 1} / ${totalSteps}` },
      {
        label: '현재 WCSS (군집 내 응집도)',
        value: step.phase === 'init' ? '할당 전' : step.wcss.toFixed(4),
      },
      { label: '최종 WCSS', value: finalStep.wcss.toFixed(4) },
      {
        label: '평균 중심 간 거리 (분리도)',
        value: step.meanInterCentroidDist.toFixed(3),
      },
      {
        label: '평균 실루엣 계수',
        value: silhouette === null ? '할당 전' : silhouette.toFixed(3),
      },
      {
        label: '수렴 여부',
        value: finalStep.converged
          ? `수렴 완료 (${finalStep.iteration}회 반복)`
          : `최대 반복 도달 (${finalStep.iteration}회)`,
      },
    ],
    observationNote: `${datasetTitle}에서 시드 #${seed}, k=${params.k}, ${metricLabel} 거리로 k-평균을 실행한 결과 최종 WCSS는 ${finalStep.wcss.toFixed(4)}, 평균 중심 간 거리는 ${finalStep.meanInterCentroidDist.toFixed(3)}입니다.`,
    reproduceUrl: '',
  };
}

export default function KmeansDendrogramPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const scopeKey = presetId;
  const [state, setState] = useState<ScopedKmeansState>(() => ({
    scopeKey,
    resetSignal,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseKmeansDendrogramParams(initialParams),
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
      if (prev.scopeKey !== scopeKey || prev.resetSignal !== resetSignal) {
        return {
          scopeKey,
          resetSignal,
          propSeed: seed,
          effectiveSeed: seed,
          params: parseKmeansDendrogramParams(nextInitial),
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
  }, [scopeKey, resetSignal, seed]);

  const params = state.params;
  const activeSeed = state.effectiveSeed;
  const isSynced =
    state.scopeKey === scopeKey &&
    state.resetSignal === resetSignal &&
    state.propSeed === seed;

  const kmeansDataset = useMemo(
    () => getClusteringDataset(params.datasetId),
    [params.datasetId],
  );
  const hierDataset = getHierarchicalDataset();
  const activeDataset =
    params.subMode === 'dendrogram' ? hierDataset : kmeansDataset;

  const kmeansSteps = useMemo(
    () => traceKMeans(kmeansDataset.points, params.k, params.metric, activeSeed),
    [kmeansDataset.points, params.k, params.metric, activeSeed],
  );

  const player = useStepPlayer(kmeansSteps.length, 650);
  const resetPlayer = player.reset;

  const playbackInputKey = `${scopeKey}:${resetSignal}:${activeSeed}:${params.datasetId}:${params.k}:${params.metric}:${params.subMode}`;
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
    if (params.subMode === 'kmeans') {
      callbacksRef.current.onPlaybackChange?.(stepPlayback);
    } else {
      callbacksRef.current.onPlaybackChange?.(null);
    }
  }, [
    params.subMode,
    stepPlayback,
    scopeKey,
    resetSignal,
    state.resetSignal,
    isSynced,
  ]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const safeStepIdx = Math.min(player.currentStep, kmeansSteps.length - 1);
  const activeStep = kmeansSteps[safeStepIdx];
  const finalStep = kmeansSteps[kmeansSteps.length - 1];

  const activeSilhouette = useMemo(() => {
    if (activeStep.phase === 'init') {
      return null;
    }
    return computeSilhouetteScore(kmeansDataset.points, activeStep.assignments);
  }, [activeStep, kmeansDataset.points]);

  const interpretations = useMemo(
    () =>
      interpretKMeansClusters(
        kmeansDataset.points,
        activeStep,
        params.datasetId,
        params.metric,
      ),
    [kmeansDataset.points, activeStep, params.datasetId, params.metric],
  );

  const hierTree = useMemo(
    () =>
      buildHierarchicalTree(hierDataset.points, params.linkage, params.metric),
    [hierDataset.points, params.linkage, params.metric],
  );

  const hierCut = useMemo(
    () => cutDendrogram(hierTree, params.cutHeight),
    [hierTree, params.cutHeight],
  );

  // Decoupled from player.currentStep so playback ticks never emit onParamsChange.
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toRecord(state.params),
      state.effectiveSeed,
    );
  }, [state, scopeKey, resetSignal, seed, isSynced]);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(
        state.params,
        state.effectiveSeed,
        kmeansDataset.title,
        activeStep,
        finalStep,
        safeStepIdx,
        kmeansSteps.length,
        activeSilhouette,
        hierTree,
        hierCut,
      ),
    );
  }, [
    state,
    scopeKey,
    resetSignal,
    seed,
    isSynced,
    kmeansDataset.title,
    activeStep,
    finalStep,
    safeStepIdx,
    kmeansSteps.length,
    activeSilhouette,
    hierTree,
    hierCut,
  ]);

  const updateParams = useCallback(
    (updater: (prev: KmeansDendrogramParams) => KmeansDendrogramParams) => {
      setState((prev) => {
        const next = updater(prev.params);
        if (next === prev.params) {
          return prev;
        }
        return { ...prev, params: next };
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
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const phaseBadge = getPhaseBadge(activeStep, safeStepIdx, kmeansSteps.length);

  // Dendrogram layout coordinates
  const dendroW = 460;
  const dendroH = 320;
  const dPadL = 52;
  const dPadR = 24;
  const dPadT = 24;
  const dPadB = 56;
  const dPlotW = dendroW - dPadL - dPadR;
  const dPlotH = dendroH - dPadT - dPadB;
  const dendroAxisMax = Math.max(
    MAX_CUT_HEIGHT,
    Math.ceil(hierTree.maxHeight * 10) / 10,
  );
  const dendroY = (h: number) =>
    dPadT + dPlotH * (1 - Math.max(0, h) / dendroAxisMax);

  const nodePosX = useMemo(() => {
    const pos = new Map<number, number>();
    const count = hierTree.leafOrder.length;
    hierTree.leafOrder.forEach((leafId, orderIdx) => {
      const x =
        count > 1
          ? dPadL + (orderIdx / (count - 1)) * dPlotW
          : dPadL + dPlotW / 2;
      pos.set(leafId, x);
    });
    for (const node of hierTree.merges) {
      if (node.left !== null && node.right !== null) {
        const lx = pos.get(node.left) ?? dPadL;
        const rx = pos.get(node.right) ?? dPadL;
        pos.set(node.id, (lx + rx) / 2);
      }
    }
    return pos;
  }, [hierTree, dPlotW]);

  // Scatter coordinate mapper (shared [0, 1] x [0, 1])
  const kW = 480;
  const kH = 340;
  const kPadL = 52;
  const kPadR = 22;
  const kPadT = 20;
  const kPadB = 46;
  const kPlotW = kW - kPadL - kPadR;
  const kPlotH = kH - kPadT - kPadB;
  const kx = (v: number) => kPadL + v * kPlotW;
  const ky = (v: number) => kPadT + (1 - v) * kPlotH;

  const hW = 400;
  const hH = 320;
  const hPadL = 46;
  const hPadR = 20;
  const hPadT = 22;
  const hPadB = 44;
  const hPlotW = hW - hPadL - hPadR;
  const hPlotH = hH - hPadT - hPadB;
  const hx = (v: number) => hPadL + v * hPlotW;
  const hy = (v: number) => hPadT + (1 - v) * hPlotH;

  const dendroYTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = dendroAxisMax <= 1.2 ? 0.2 : 0.3;
    for (let t = 0; t <= dendroAxisMax + 1e-9; t += step) {
      ticks.push(Math.round(t * 10) / 10);
    }
    return ticks;
  }, [dendroAxisMax]);

  return (
    <section
      data-lab-id="clustering-lab"
      data-preset-id="kmeans-dendrogram"
      data-seed={activeSeed}
      aria-label="k-평균 중심 이동 및 계층적 군집 덴드로그램"
      className="space-y-5"
    >
      {/* S5 Source Badge & Mode Header */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="군집 분석 방식 선택"
            className="flex flex-wrap gap-2"
          >
            {SUBMODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={params.subMode === opt.id}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, subMode: opt.id }))
                }
                className={pillClass(params.subMode === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span
            data-source-badge="synthetic"
            className="inline-flex max-w-full items-center rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-1.5 text-[13px] font-medium text-[#111111] break-words"
          >
            출처: {activeDataset.sourceLabel}
          </span>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          {params.subMode === 'kmeans' ? (
            <>
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
                <span>데이터셋</span>
                <select
                  aria-label="데이터셋 선택"
                  value={params.datasetId}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      datasetId: e.target.value as ClusteringDatasetId,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
                >
                  {ML_CLUSTERING_DATASETS.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-3">
                <span className="flex items-center justify-between gap-2">
                  <span>군집 수 (k)</span>
                  <span className="tabular-nums font-mono text-[14px] font-semibold text-[#1a4be0]">
                    k = {params.k}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="군집 수 k"
                  min={MIN_K}
                  max={MAX_K}
                  step={1}
                  value={params.k}
                  onChange={(e) => {
                    const nextK = clampInt(
                      Number(e.target.value),
                      MIN_K,
                      MAX_K,
                      params.k,
                    );
                    updateParams((prev) => ({ ...prev, k: nextK }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>
            </>
          ) : (
            <>
              <div className="space-y-1.5 lg:col-span-5">
                <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                  연결 기준 (Linkage)
                </span>
                <div
                  role="group"
                  aria-label="계층적 군집 연결 기준"
                  className="flex flex-wrap gap-2"
                >
                  {LINKAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={params.linkage === opt.id}
                      onClick={() =>
                        updateParams((prev) => ({ ...prev, linkage: opt.id }))
                      }
                      className={`${pillClass(params.linkage === opt.id)} flex-1`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-3">
                <span className="flex items-center justify-between gap-2">
                  <span>컷 높이 (Cut)</span>
                  <span className="tabular-nums font-mono text-[14px] font-semibold text-[#1a4be0]">
                    {params.cutHeight.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="덴드로그램 컷 높이"
                  min={MIN_CUT_HEIGHT}
                  max={MAX_CUT_HEIGHT}
                  step={CUT_HEIGHT_STEP}
                  value={params.cutHeight}
                  onChange={(e) => {
                    const nextCut = clampNumber(
                      Number(e.target.value),
                      MIN_CUT_HEIGHT,
                      MAX_CUT_HEIGHT,
                      params.cutHeight,
                      2,
                    );
                    updateParams((prev) => ({ ...prev, cutHeight: nextCut }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>
            </>
          )}

          {/* Distance Metric Toggle (shared in both sub-modes) */}
          <div className="space-y-1.5 lg:col-span-4">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              거리 척도 (유사도 기준)
            </span>
            <div
              role="group"
              aria-label="거리 척도 선택"
              className="flex flex-wrap gap-2"
            >
              {METRIC_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={params.metric === opt.id}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, metric: opt.id }))
                  }
                  className={`${pillClass(params.metric === opt.id)} flex-1`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {params.subMode === 'kmeans' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--p-line)] pt-3">
            <button
              type="button"
              onClick={handleNewSeed}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[#1a4be0] hover:text-[#1a4be0]"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>새 초기 중심 (시드)</span>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                #{activeSeed}
              </span>
            </button>
            <p className="m-0 text-base text-[var(--p-muted)] break-words">
              {activeDataset.description}
            </p>
          </div>
        )}

        {params.subMode === 'dendrogram' && (
          <p className="m-0 border-t border-[var(--p-line)] pt-3 text-base text-[var(--p-muted)] break-words">
            {hierDataset.description}
          </p>
        )}
      </div>

      {/* ================================================================
          SUB-MODE 1: k-MEANS STEP-BY-STEP
         ================================================================ */}
      {params.subMode === 'kmeans' ? (
        <>
          {/* Live KPI Cards */}
          <div
            aria-label="k-평균 군집 평가 지표"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-[var(--p-muted)]">
                  현재 단계
                </span>
                <span
                  className={`rounded-[var(--r-sm)] px-2 py-0.5 text-[13px] font-medium ${phaseBadge.className}`}
                >
                  {phaseBadge.text}
                </span>
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {safeStepIdx + 1} / {kmeansSteps.length}
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                {finalStep.converged
                  ? `${finalStep.iteration}회 반복 후 수렴`
                  : `최대 ${finalStep.iteration}회 반복`}
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                군집 내 제곱거리 (WCSS)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
                {activeStep.phase === 'init'
                  ? '—'
                  : activeStep.wcss.toFixed(4)}
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                최종 {finalStep.wcss.toFixed(4)} · 낮을수록 응집
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                평균 중심 간 거리
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {activeStep.meanInterCentroidDist.toFixed(3)}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                높을수록 군집 간 상이성↑
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                평균 실루엣 계수
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {activeSilhouette === null
                  ? '—'
                  : activeSilhouette.toFixed(3)}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                범위 −1~+1 (1에 가까울수록 뚜렷)
              </div>
            </div>
          </div>

          {/* Step narrative banner */}
          <div
            role="status"
            aria-live="polite"
            className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] px-4 py-3"
          >
            <p className="m-0 text-base font-medium text-[#111111] break-words">
              {activeStep.message}
            </p>
          </div>

          {/* Scatter Plot & Legend */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                k-평균 산점도 · 중심 이동 궤적 ({kmeansDataset.title})
              </h2>
              <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
                총 {kmeansDataset.points.length}개 데이터 · {getMetricLabel(params.metric)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <svg
                role="img"
                aria-label={`${kmeansDataset.title} k-평균 군집 산점도, 현재 ${safeStepIdx + 1}단계/${kmeansSteps.length}단계`}
                viewBox={`0 0 ${kW} ${kH}`}
                style={{ minWidth: '340px' }}
                className="mx-auto block h-auto w-full max-w-[640px]"
              >
                <rect
                  x={kPadL}
                  y={kPadT}
                  width={kPlotW}
                  height={kPlotH}
                  fill="#ffffff"
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />

                {/* Grid & ticks */}
                {GRID_TICKS.map((t) => {
                  const px = kx(t);
                  const py = ky(t);
                  return (
                    <g key={t}>
                      <line
                        x1={px}
                        y1={kPadT}
                        x2={px}
                        y2={kPadT + kPlotH}
                        stroke="rgba(17,17,17,0.08)"
                        strokeWidth={1}
                      />
                      <line
                        x1={kPadL}
                        y1={py}
                        x2={kPadL + kPlotW}
                        y2={py}
                        stroke="rgba(17,17,17,0.08)"
                        strokeWidth={1}
                      />
                      <text
                        x={px}
                        y={kPadT + kPlotH + 17}
                        textAnchor="middle"
                        fontSize={12}
                        fill="#595959"
                      >
                        {t.toFixed(1)}
                      </text>
                      <text
                        x={kPadL - 8}
                        y={py + 4}
                        textAnchor="end"
                        fontSize={12}
                        fill="#595959"
                      >
                        {t.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Axis labels */}
                <text
                  x={kPadL + kPlotW / 2}
                  y={kH - 6}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                >
                  {kmeansDataset.xLabel}
                </text>
                <text
                  x={15}
                  y={kPadT + kPlotH / 2}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                  transform={`rotate(-90 15 ${kPadT + kPlotH / 2})`}
                >
                  {kmeansDataset.yLabel}
                </text>

                {/* Faint assignment spokes (intra-cluster distance visualization) */}
                {activeStep.phase !== 'init' &&
                  kmeansDataset.points.map((pt, idx) => {
                    const cid = activeStep.assignments[idx];
                    if (cid < 0 || cid >= activeStep.centroids.length) {
                      return null;
                    }
                    const c = activeStep.centroids[cid];
                    return (
                      <line
                        key={`spoke-${pt.id}`}
                        x1={kx(pt.x)}
                        y1={ky(pt.y)}
                        x2={kx(c.x)}
                        y2={ky(c.y)}
                        stroke="rgba(17,17,17,0.13)"
                        strokeWidth={1}
                        strokeDasharray="2 3"
                      />
                    );
                  })}

                {/* Data points with colorblind-safe distinct SVG shapes */}
                {kmeansDataset.points.map((pt, idx) => {
                  const cid = activeStep.assignments[idx];
                  if (cid < 0) {
                    return (
                      <circle
                        key={pt.id}
                        cx={kx(pt.x)}
                        cy={ky(pt.y)}
                        r={5}
                        fill="#ffffff"
                        stroke="#595959"
                        strokeWidth={1.5}
                      />
                    );
                  }
                  return (
                    <ClusterSvgMarker
                      key={pt.id}
                      token={getClusterToken(cid)}
                      cx={kx(pt.x)}
                      cy={ky(pt.y)}
                      r={5.5}
                    />
                  );
                })}

                {/* Centroid movement trails */}
                {activeStep.centroidTrails.map((trail, cid) => {
                  if (trail.length < 2) {
                    return null;
                  }
                  const pts = trail
                    .map((p) => `${kx(p.x).toFixed(1)},${ky(p.y).toFixed(1)}`)
                    .join(' ');
                  return (
                    <g key={`trail-${cid}`}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#1a4be0"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                      {trail.slice(0, -1).map((p, tIdx) => (
                        <circle
                          key={`hist-${cid}-${tIdx}`}
                          cx={kx(p.x)}
                          cy={ky(p.y)}
                          r={3}
                          fill="#ffffff"
                          stroke="#1a4be0"
                          strokeWidth={1.5}
                        />
                      ))}
                    </g>
                  );
                })}

                {/* Current centroids (+ inside crisp ring) */}
                {activeStep.centroids.map((c, cid) => {
                  const cx = kx(c.x);
                  const cy = ky(c.y);
                  const token = getClusterToken(cid);
                  const crossColor =
                    token.fill === '#111111' ||
                    token.fill === '#1a4be0' ||
                    token.fill === '#595959'
                      ? '#ffffff'
                      : '#111111';
                  return (
                    <g key={`centroid-${cid}`}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={12}
                        fill="#ffffff"
                        stroke="#111111"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={9}
                        fill={token.fill}
                        stroke={token.stroke}
                        strokeWidth={1.5}
                      />
                      <line
                        x1={cx - 5}
                        y1={cy}
                        x2={cx + 5}
                        y2={cy}
                        stroke={crossColor}
                        strokeWidth={2}
                      />
                      <line
                        x1={cx}
                        y1={cy - 5}
                        x2={cx}
                        y2={cy + 5}
                        stroke={crossColor}
                        strokeWidth={2}
                      />
                      <text
                        x={cx + 13}
                        y={cy - 9}
                        fontSize={12}
                        fontWeight={600}
                        fill="#111111"
                      >
                        C{cid + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Colorblind-safe Legend */}
            <div
              aria-label="군집 기호 범례"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--p-line)] pt-3 text-[13px] text-[var(--p-ink)]"
            >
              {activeStep.centroids.map((_, cid) => {
                const token = getClusterToken(cid);
                return (
                  <span key={cid} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-[4px] border text-[13px]"
                      style={{
                        backgroundColor: token.fill,
                        borderColor: token.stroke,
                        color: token.textOnFill,
                      }}
                    >
                      {token.symbol}
                    </span>
                    <span className="tabular-nums">
                      군집 {cid + 1} ({activeStep.clusterSizes[cid] ?? 0})
                    </span>
                  </span>
                );
              })}
              <span className="inline-flex items-center gap-1.5 text-[var(--p-muted)]">
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#111111] bg-[#ffffff] font-mono text-[13px] font-semibold text-[#111111]"
                >
                  +
                </span>
                <span>군집 중심 (C1~C{activeStep.centroids.length}) · 점선=이동 궤적</span>
              </span>
            </div>
          </article>

          {/* Per-cluster Interpretation Table */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>군집 결과 해석 (군집별 요약)</h2>
            <p className="m-0 text-base text-[var(--p-muted)]">
              비지도 학습은 정답 이름이 없으므로, 각 군집의 중심 좌표와 크기·평균
              반경을 바탕으로 집단의 특성을 직접 해석합니다.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-ink)]">
                    <th className="px-3 py-2.5">군집</th>
                    <th className="px-3 py-2.5">크기 (비율)</th>
                    <th className="px-3 py-2.5">중심 좌표 (x₁, x₂)</th>
                    <th className="px-3 py-2.5">평균 반경</th>
                    <th className="px-3 py-2.5">특성 해석</th>
                  </tr>
                </thead>
                <tbody>
                  {interpretations.map((row) => {
                    const token = getClusterToken(row.clusterId);
                    return (
                      <tr
                        key={row.clusterId}
                        className="border-b border-[var(--p-line)] last:border-b-0"
                      >
                        <td className="px-3 py-2.5 font-medium text-[var(--p-ink)]">
                          <span className="inline-flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="inline-flex h-5 w-5 items-center justify-center rounded-[4px] border text-[13px]"
                              style={{
                                backgroundColor: token.fill,
                                borderColor: token.stroke,
                                color: token.textOnFill,
                              }}
                            >
                              {token.symbol}
                            </span>
                            <span>C{row.clusterId + 1}</span>
                          </span>
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono text-[14px]">
                          {row.size}개 ({row.sharePct.toFixed(0)}%)
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono text-[14px]">
                          ({row.centroid.x.toFixed(2)}, {row.centroid.y.toFixed(2)})
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono text-[14px]">
                          {row.size > 0 ? row.meanRadius.toFixed(3) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[14px] text-[var(--p-ink)] break-words">
                          {row.summary}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        </>
      ) : (
        /* ================================================================
           SUB-MODE 2: HIERARCHICAL CLUSTERING DENDROGRAM (C3)
           ================================================================ */
        <>
          <div
            aria-label="계층적 군집 요약 지표"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                분할된 군집 수
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
                {hierCut.clusterCount}개
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                전체 {hierTree.leafCount}개 지점 (A~H)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                현재 컷 높이
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {params.cutHeight.toFixed(2)}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                낮출수록 더 잘게 분할
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                연결 기준 · 거리
              </div>
              <div className="mt-2 text-[17px] font-semibold text-[var(--p-ink)]">
                {getLinkageLabel(params.linkage)}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                {getMetricLabel(params.metric)}
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                최대 병합 거리
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {hierTree.maxHeight.toFixed(3)}
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                총 {hierTree.merges.length}회 상향식 병합
              </div>
            </div>
          </div>

          {/* Side-by-side Dendrogram & 8-Point Scatter */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h2 className={headingClass}>병합 덴드로그램 (Dendrogram)</h2>
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label={`A부터 H까지 8개 지점의 계층적 군집 덴드로그램, 컷 높이 ${params.cutHeight.toFixed(2)}, 현재 ${hierCut.clusterCount}개 군집`}
                  viewBox={`0 0 ${dendroW} ${dendroH}`}
                  style={{ minWidth: '340px' }}
                  className="block h-auto w-full"
                >
                  <rect
                    x={dPadL}
                    y={dPadT}
                    width={dPlotW}
                    height={dPlotH}
                    fill="#ffffff"
                    stroke="rgba(17,17,17,0.18)"
                    strokeWidth={1}
                  />

                  {/* Y-axis ticks */}
                  {dendroYTicks.map((tick) => {
                    const py = dendroY(tick);
                    return (
                      <g key={tick}>
                        <line
                          x1={dPadL}
                          y1={py}
                          x2={dPadL + dPlotW}
                          y2={py}
                          stroke="rgba(17,17,17,0.08)"
                          strokeWidth={1}
                        />
                        <text
                          x={dPadL - 8}
                          y={py + 4}
                          textAnchor="end"
                          fontSize={12}
                          fill="#595959"
                        >
                          {tick.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  <text
                    x={14}
                    y={dPadT + dPlotH / 2}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                    transform={`rotate(-90 14 ${dPadT + dPlotH / 2})`}
                  >
                    병합 거리
                  </text>

                  {/* U-shaped merge branches */}
                  {hierTree.merges.map((node) => {
                    if (node.left === null || node.right === null) {
                      return null;
                    }
                    const leftNode = hierTree.nodes[node.left];
                    const rightNode = hierTree.nodes[node.right];
                    const lx = nodePosX.get(node.left) ?? dPadL;
                    const rx = nodePosX.get(node.right) ?? dPadL;
                    const ly = dendroY(leftNode.height);
                    const ry = dendroY(rightNode.height);
                    const my = dendroY(node.height);
                    const mergedUnderCut = node.height <= params.cutHeight;
                    const strokeColor = mergedUnderCut ? '#1a4be0' : '#595959';

                    return (
                      <g key={`branch-${node.id}`}>
                        <path
                          d={`M ${lx.toFixed(1)} ${ly.toFixed(1)} V ${my.toFixed(1)} H ${rx.toFixed(1)} V ${ry.toFixed(1)}`}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={mergedUnderCut ? 2.5 : 1.6}
                          strokeDasharray={mergedUnderCut ? undefined : '4 3'}
                        />
                        <circle
                          cx={(lx + rx) / 2}
                          cy={my}
                          r={3}
                          fill={mergedUnderCut ? '#1a4be0' : '#ffffff'}
                          stroke={strokeColor}
                          strokeWidth={1.4}
                        />
                      </g>
                    );
                  })}

                  {/* Horizontal dashed cut line */}
                  <line
                    x1={dPadL}
                    y1={dendroY(params.cutHeight)}
                    x2={dPadL + dPlotW}
                    y2={dendroY(params.cutHeight)}
                    stroke="#1a4be0"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                  />
                  <rect
                    x={dPadL + dPlotW - 86}
                    y={Math.max(dPadT + 2, dendroY(params.cutHeight) - 22)}
                    width={82}
                    height={19}
                    rx={4}
                    fill="#1a4be0"
                  />
                  <text
                    x={dPadL + dPlotW - 45}
                    y={Math.max(dPadT + 15, dendroY(params.cutHeight) - 9)}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={600}
                    fill="#ffffff"
                  >
                    컷 {params.cutHeight.toFixed(2)}
                  </text>

                  {/* Non-crossing leaf nodes */}
                  {hierTree.leafOrder.map((leafIdx) => {
                    const lx = nodePosX.get(leafIdx) ?? dPadL;
                    const ly = dendroY(0);
                    const cid = hierCut.assignments[leafIdx] ?? 0;
                    const token = getClusterToken(cid);
                    return (
                      <g key={`leaf-${leafIdx}`}>
                        <ClusterSvgMarker
                          token={token}
                          cx={lx}
                          cy={ly + 14}
                          r={6}
                        />
                        <text
                          x={lx}
                          y={ly + 36}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={600}
                          fill="#111111"
                        >
                          {hierDataset.points[leafIdx].id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </article>

            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h2 className={headingClass}>8개 지점 산점도 (실시간 분할)</h2>
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label={`A부터 H까지 8개 지점 산점도, 현재 ${hierCut.clusterCount}개 군집으로 분할됨`}
                  viewBox={`0 0 ${hW} ${hH}`}
                  style={{ minWidth: '300px' }}
                  className="block h-auto w-full"
                >
                  <rect
                    x={hPadL}
                    y={hPadT}
                    width={hPlotW}
                    height={hPlotH}
                    fill="#ffffff"
                    stroke="rgba(17,17,17,0.18)"
                    strokeWidth={1}
                  />

                  {GRID_TICKS.map((t) => (
                    <g key={t}>
                      <line
                        x1={hx(t)}
                        y1={hPadT}
                        x2={hx(t)}
                        y2={hPadT + hPlotH}
                        stroke="rgba(17,17,17,0.08)"
                        strokeWidth={1}
                      />
                      <line
                        x1={hPadL}
                        y1={hy(t)}
                        x2={hPadL + hPlotW}
                        y2={hy(t)}
                        stroke="rgba(17,17,17,0.08)"
                        strokeWidth={1}
                      />
                      <text
                        x={hx(t)}
                        y={hPadT + hPlotH + 17}
                        textAnchor="middle"
                        fontSize={12}
                        fill="#595959"
                      >
                        {t.toFixed(1)}
                      </text>
                      <text
                        x={hPadL - 7}
                        y={hy(t) + 4}
                        textAnchor="end"
                        fontSize={12}
                        fill="#595959"
                      >
                        {t.toFixed(1)}
                      </text>
                    </g>
                  ))}

                  <text
                    x={hPadL + hPlotW / 2}
                    y={hH - 6}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                  >
                    {hierDataset.xLabel}
                  </text>
                  <text
                    x={14}
                    y={hPadT + hPlotH / 2}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                    transform={`rotate(-90 14 ${hPadT + hPlotH / 2})`}
                  >
                    {hierDataset.yLabel}
                  </text>

                  {/* Soft dashed grouping circles for multi-point clusters */}
                  {hierCut.clusters.map((members, cid) => {
                    if (members.length < 2) {
                      return null;
                    }
                    let mx = 0;
                    let my = 0;
                    for (const idx of members) {
                      mx += hx(hierDataset.points[idx].x);
                      my += hy(hierDataset.points[idx].y);
                    }
                    mx /= members.length;
                    my /= members.length;
                    let maxR = 0;
                    for (const idx of members) {
                      const d = Math.hypot(
                        hx(hierDataset.points[idx].x) - mx,
                        hy(hierDataset.points[idx].y) - my,
                      );
                      if (d > maxR) {
                        maxR = d;
                      }
                    }
                    return (
                      <circle
                        key={`hull-${cid}`}
                        cx={mx}
                        cy={my}
                        r={maxR + 18}
                        fill="#e9edf7"
                        fillOpacity={0.45}
                        stroke="#1a4be0"
                        strokeWidth={1.5}
                        strokeDasharray="5 3"
                      />
                    );
                  })}

                  {/* Points A..H */}
                  {hierDataset.points.map((pt, idx) => {
                    const cid = hierCut.assignments[idx] ?? 0;
                    const token = getClusterToken(cid);
                    const px = hx(pt.x);
                    const py = hy(pt.y);
                    return (
                      <g key={pt.id}>
                        <ClusterSvgMarker token={token} cx={px} cy={py} r={7.5} />
                        <text
                          x={px}
                          y={py - 12}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={600}
                          fill="#111111"
                        >
                          {pt.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </article>
          </div>

          {/* Real-time cluster membership badges */}
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5 text-[14px]">
            <span className="font-medium text-[var(--p-ink)]">현재 분할 결과:</span>
            {hierCut.clusters.map((members, cid) => {
              const token = getClusterToken(cid);
              const ids = members.map((i) => hierDataset.points[i].id).join(', ');
              return (
                <span
                  key={cid}
                  className="inline-flex items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-ink)] break-words"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border text-[13px]"
                    style={{
                      backgroundColor: token.fill,
                      borderColor: token.stroke,
                      color: token.textOnFill,
                    }}
                  >
                    {token.symbol}
                  </span>
                  <span className="font-mono">{`{${ids}}`}</span>
                </span>
              );
            })}
          </div>

          {/* Merge Order Table */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>단계별 상향식 병합 순서</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-ink)]">
                    <th className="px-3 py-2.5">단계</th>
                    <th className="px-3 py-2.5">병합 대상</th>
                    <th className="px-3 py-2.5">병합 거리</th>
                    <th className="px-3 py-2.5">병합 결과</th>
                    <th className="px-3 py-2.5">현재 컷 상태</th>
                  </tr>
                </thead>
                <tbody>
                  {hierTree.merges.map((node, idx) => {
                    const leftLabel =
                      node.left !== null ? hierTree.nodes[node.left].label : '';
                    const rightLabel =
                      node.right !== null ? hierTree.nodes[node.right].label : '';
                    const merged = node.height <= params.cutHeight;
                    return (
                      <tr
                        key={node.id}
                        className="border-b border-[var(--p-line)] last:border-b-0"
                      >
                        <td className="tabular-nums px-3 py-2.5 font-mono">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          {`{${leftLabel}} + {${rightLabel}}`}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono">
                          {node.height.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          {`{${node.label}}`}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={
                              merged
                                ? 'inline-block rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]'
                                : 'inline-block rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-0.5 text-[13px] text-[var(--p-muted)]'
                            }
                          >
                            {merged ? '병합됨 (≤ 컷)' : '분리됨 (> 컷)'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}

      {/* Concept Reference Accordion */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] px-4">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-medium text-[var(--p-ink)]">
          핵심 개념 정리: 거리 척도 · 응집도/분리도 · k-평균 vs 계층적 군집
        </summary>
        <div className="space-y-2 pb-4 text-base text-[var(--p-ink)]">
          <p className="m-0">
            <strong>유사도와 거리:</strong> 유클리드 거리(L2)는 두 점 사이의 직선
            거리 √(Δx²+Δy²), 맨해튼 거리(L1)는 격자 축을 따라 이동한 거리
            |Δx|+|Δy|입니다.
          </p>
          <p className="m-0">
            <strong>군집 내 유사성 · 군집 간 상이성:</strong> 좋은 군집은 같은
            군집 안 데이터끼리 가깝고(WCSS 낮음), 서로 다른 군집 중심끼리는 멀리
            떨어져(평균 중심 거리 높음) 있습니다.
          </p>
          <p className="m-0">
            <strong>k-평균 vs 계층적 군집:</strong> k-평균은 군집 수 k를 미리
            정해야 하고 초기 중심(시드)에 따라 결과가 달라질 수 있지만, 계층적
            군집은 덴드로그램을 만든 뒤 컷 높이를 옮겨 원하는 개수로 분할할 수
            있습니다.
          </p>
        </div>
      </details>
    </section>
  );
}
