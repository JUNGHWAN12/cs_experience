import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ML_CLUSTERING_DATASETS } from '../../../content/datasets';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  DBSCAN_PCA_PRESET_LABEL,
  EPS_STEP,
  LAB_TITLE,
  MAX_EPS,
  MIN_EPS,
  MIN_PTS_HIGH,
  MIN_PTS_LOW,
  buildElbowAndSilhouette,
  clampInt,
  clampNumber,
  computePca2D,
  getClusterToken,
  getClusteringDataset,
  getShapePolygonPoints,
  parseDbscanPcaParams,
  projectOntoAngle,
  runDbscan,
  type AngleProjectionResult,
  type ClusterVisualToken,
  type ClusteringDatasetId,
  type DbscanPcaParams,
  type DbscanPcaSubMode,
  type DbscanResult,
  type ElbowSilhouetteSummary,
  type Pca2DResult,
} from '../engine';

interface ScopedDbscanState {
  scopeKey: string;
  resetSignal: number;
  propSeed: number;
  params: DbscanPcaParams;
}

const SUBMODE_OPTIONS: readonly { id: DbscanPcaSubMode; label: string }[] = [
  { id: 'dbscan', label: 'DBSCAN 밀도 군집' },
  { id: 'elbow-silhouette', label: '엘보 · 실루엣 (k 선택)' },
  { id: 'pca', label: '2D→1D PCA 차원 축소' },
];

const RECOMMENDED_DATASET: Record<DbscanPcaSubMode, ClusteringDatasetId> = {
  dbscan: 'two-moons',
  'elbow-silhouette': 'three-blobs',
  pca: 'correlated-ellipse',
};

const GRID_TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];

function toRecord(params: DbscanPcaParams): Record<string, unknown> {
  return {
    eps: params.eps,
    minPts: params.minPts,
    subMode: params.subMode,
    datasetId: params.datasetId,
    pcaAngleDeg: params.pcaAngleDeg,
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

function DbscanShapeMarker({
  token,
  cx,
  cy,
  isBorder,
}: {
  token: ClusterVisualToken;
  cx: number;
  cy: number;
  isBorder: boolean;
}) {
  const r = isBorder ? 6.2 : 6;
  const fill = isBorder ? '#ffffff' : token.fill;
  const stroke = isBorder
    ? token.fill === '#1a4be0' || token.stroke === '#1a4be0'
      ? '#1a4be0'
      : '#111111'
    : token.stroke;
  const strokeWidth = isBorder ? 2.4 : 1.5;

  if (token.shape === 'circle') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={isBorder ? '3 1.5' : undefined}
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
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={isBorder ? '3 1.5' : undefined}
      />
    );
  }
  return (
    <polygon
      points={getShapePolygonPoints(token.shape, cx, cy, r)}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      strokeDasharray={isBorder ? '3 1.5' : undefined}
    />
  );
}

function buildSummary(
  params: DbscanPcaParams,
  seed: number,
  datasetTitle: string,
  sourceLabel: string,
  dbscan: DbscanResult,
  elbow: ElbowSilhouetteSummary,
  pca: Pca2DResult,
  proj: AngleProjectionResult,
): LabExperimentSummary {
  if (params.subMode === 'elbow-silhouette') {
    const recEntry = elbow.entries.find((e) => e.k === elbow.recommendedK);
    const first = elbow.entries[0];
    const last = elbow.entries[elbow.entries.length - 1];
    return {
      labTitle: LAB_TITLE,
      presetLabel: DBSCAN_PCA_PRESET_LABEL,
      seed,
      params: [
        { label: '분석 모드', value: '엘보 · 실루엣 (k 선택)' },
        { label: '데이터셋', value: `${datasetTitle} (${sourceLabel})` },
        { label: '탐색 범위', value: 'k = 2 ~ 6 (유클리드)' },
      ],
      metrics: [
        { label: '추천 군집 수 (최고 실루엣)', value: `k = ${elbow.recommendedK}` },
        {
          label: '추천 k 평균 실루엣 계수',
          value: recEntry ? recEntry.silhouette.toFixed(3) : '—',
        },
        {
          label: '추천 k WCSS',
          value: recEntry ? recEntry.wcss.toFixed(4) : '—',
        },
        {
          label: 'WCSS 범위 (k=2 → k=6)',
          value:
            first && last
              ? `${first.wcss.toFixed(4)} → ${last.wcss.toFixed(4)}`
              : '—',
        },
      ],
      observationNote: `${datasetTitle}에서 k=2~6을 비교한 결과 평균 실루엣 계수가 가장 높은 k=${elbow.recommendedK}(${recEntry ? recEntry.silhouette.toFixed(3) : '0.000'})가 추천됩니다.`,
      reproduceUrl: '',
    };
  }

  if (params.subMode === 'pca') {
    const isAuto = params.pcaAngleDeg < 0;
    const retainedPct = (proj.explainedRatio * 100).toFixed(1);
    const pc1Pct = (pca.explainedRatio1 * 100).toFixed(1);
    const pc2Pct = (pca.explainedRatio2 * 100).toFixed(1);
    return {
      labTitle: LAB_TITLE,
      presetLabel: DBSCAN_PCA_PRESET_LABEL,
      seed,
      params: [
        { label: '분석 모드', value: '2D→1D PCA 차원 축소' },
        { label: '데이터셋', value: `${datasetTitle} (${sourceLabel})` },
        {
          label: '사영 축 각도 (θ)',
          value: isAuto
            ? `${pca.pc1AngleDeg.toFixed(1)}° (PC1 자동 고정)`
            : `${proj.angleDeg.toFixed(1)}°`,
        },
      ],
      metrics: [
        { label: '현재 보존된 분산 비율', value: `${retainedPct}%` },
        {
          label: '최적 PC1 분산 비율',
          value: `${pc1Pct}% (θ=${pca.pc1AngleDeg.toFixed(1)}°)`,
        },
        { label: 'PC2 분산 비율', value: `${pc2Pct}%` },
        {
          label: '총 분산 (λ₁ + λ₂)',
          value: `${pca.totalVariance.toFixed(4)} (MSE ${proj.reconstructionMse.toFixed(4)})`,
        },
      ],
      observationNote: `${datasetTitle}을 각도 ${proj.angleDeg.toFixed(1)}° 직선으로 1차원 사영하면 전체 분산의 ${retainedPct}%가 보존됩니다(최적 PC1: ${pc1Pct}%).`,
      reproduceUrl: '',
    };
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: DBSCAN_PCA_PRESET_LABEL,
    seed,
    params: [
      { label: '분석 모드', value: 'DBSCAN 밀도 군집' },
      { label: '데이터셋', value: `${datasetTitle} (${sourceLabel})` },
      { label: '이웃 반경 (ε)', value: params.eps.toFixed(2) },
      { label: '최소 이웃 수 (minPts)', value: `${params.minPts}개` },
    ],
    metrics: [
      { label: '발견된 군집 수', value: `${dbscan.clusterCount}개` },
      { label: '핵심점 (Core)', value: `${dbscan.coreCount}개` },
      { label: '경계점 (Border)', value: `${dbscan.borderCount}개` },
      { label: '잡음점 (Noise)', value: `${dbscan.noiseCount}개` },
    ],
    observationNote: `${datasetTitle}에서 ε=${params.eps.toFixed(2)}, minPts=${params.minPts}로 DBSCAN을 실행해 ${dbscan.clusterCount}개 군집(핵심 ${dbscan.coreCount}, 경계 ${dbscan.borderCount}, 잡음 ${dbscan.noiseCount})을 찾았습니다.`,
    reproduceUrl: '',
  };
}

export default function DbscanPcaPreset({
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
  const clipId = useId();
  const [state, setState] = useState<ScopedDbscanState>(() => ({
    scopeKey,
    resetSignal,
    propSeed: seed,
    params: parseDbscanPcaParams(initialParams),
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
          params: parseDbscanPcaParams(nextInitial),
        };
      }
      if (prev.propSeed !== seed) {
        return { ...prev, propSeed: seed };
      }
      return prev;
    });
  }, [scopeKey, resetSignal, seed]);

  const params = state.params;
  const isSynced =
    state.scopeKey === scopeKey &&
    state.resetSignal === resetSignal &&
    state.propSeed === seed;

  const dataset = useMemo(
    () => getClusteringDataset(params.datasetId),
    [params.datasetId],
  );

  const dbscanResult = useMemo(
    () => runDbscan(dataset.points, params.eps, params.minPts),
    [dataset.points, params.eps, params.minPts],
  );

  const elbowResult = useMemo(
    () => buildElbowAndSilhouette(dataset.points, seed),
    [dataset.points, seed],
  );

  const pcaResult = useMemo(
    () => computePca2D(dataset.points),
    [dataset.points],
  );

  const effectiveAngleDeg =
    params.pcaAngleDeg < 0 ? pcaResult.pc1AngleDeg : params.pcaAngleDeg;

  const projectionResult = useMemo(
    () =>
      projectOntoAngle(
        dataset.points,
        pcaResult.meanX,
        pcaResult.meanY,
        effectiveAngleDeg,
      ),
    [dataset.points, pcaResult.meanX, pcaResult.meanY, effectiveAngleDeg],
  );

  // Fixed dataset-specific 1D scale so spread changes visibly as θ rotates.
  const maxRadiusFromMean = useMemo(() => {
    let maxR = 0.25;
    for (const pt of dataset.points) {
      const r = Math.hypot(pt.x - pcaResult.meanX, pt.y - pcaResult.meanY);
      if (r > maxR) {
        maxR = r;
      }
    }
    return Math.ceil(maxR * 10) / 10;
  }, [dataset.points, pcaResult.meanX, pcaResult.meanY]);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [scopeKey, resetSignal, state.resetSignal, isSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), seed);
  }, [state, scopeKey, resetSignal, seed, isSynced]);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(
        state.params,
        seed,
        dataset.title,
        dataset.sourceLabel,
        dbscanResult,
        elbowResult,
        pcaResult,
        projectionResult,
      ),
    );
  }, [
    state,
    scopeKey,
    resetSignal,
    seed,
    isSynced,
    dataset.title,
    dataset.sourceLabel,
    dbscanResult,
    elbowResult,
    pcaResult,
    projectionResult,
  ]);

  const updateParams = useCallback(
    (updater: (prev: DbscanPcaParams) => DbscanPcaParams) => {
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

  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const recommendedDsId = RECOMMENDED_DATASET[params.subMode];
  const recommendedDs = getClusteringDataset(recommendedDsId);

  // Equal-aspect square plot for true ε circles & true 90° PCA projections
  const sqSize = 290;
  const padL = 52;
  const padR = 24;
  const padT = 22;
  const padB = 46;
  const svgW = padL + sqSize + padR;
  const svgH = padT + sqSize + padB;
  const sx = (v: number) => padL + v * sqSize;
  const sy = (v: number) => padT + (1 - v) * sqSize;

  // Representative point for DBSCAN ε sample circle
  const samplePointIdx = useMemo(() => {
    const coreIdx = dbscanResult.pointTypes.findIndex((t) => t === 'core');
    return coreIdx >= 0 ? coreIdx : 0;
  }, [dbscanResult.pointTypes]);

  const samplePoint = dataset.points[samplePointIdx];

  // Line endpoints extending across [0, 1] x [0, 1] through (meanX, meanY)
  const makeAxisLine = (ux: number, uy: number) => {
    const span = 1.6;
    return {
      x1: sx(pcaResult.meanX - ux * span),
      y1: sy(pcaResult.meanY - uy * span),
      x2: sx(pcaResult.meanX + ux * span),
      y2: sy(pcaResult.meanY + uy * span),
    };
  };

  const pc1Line = makeAxisLine(pcaResult.pc1.x, pcaResult.pc1.y);
  const pc2Line = makeAxisLine(pcaResult.pc2.x, pcaResult.pc2.y);
  const projLine = makeAxisLine(
    projectionResult.unit.x,
    projectionResult.unit.y,
  );

  // Elbow / Silhouette chart geometry
  const chW = 420;
  const chH = 260;
  const cPadL = 56;
  const cPadR = 24;
  const cPadT = 26;
  const cPadB = 42;
  const cPlotW = chW - cPadL - cPadR;
  const cPlotH = chH - cPadT - cPadB;
  const maxWcss = Math.max(
    0.05,
    ...elbowResult.entries.map((e) => e.wcss),
  );
  const minSil = Math.min(0, ...elbowResult.entries.map((e) => e.silhouette));
  const silMinAxis = minSil < 0 ? Math.max(-1, Math.floor(minSil * 5) / 5) : 0;
  const silMaxAxis = 1;
  const silRange = silMaxAxis - silMinAxis;
  const silY = (val: number) =>
    cPadT + cPlotH * (1 - (val - silMinAxis) / silRange);

  const recEntry = elbowResult.entries.find(
    (e) => e.k === elbowResult.recommendedK,
  );

  // 1D PCA strip geometry
  const stripW = 540;
  const stripH = 112;
  const stPadL = 40;
  const stPadR = 40;
  const stPlotW = stripW - stPadL - stPadR;
  const stX = (t: number) =>
    stPadL + ((t + maxRadiusFromMean) / (2 * maxRadiusFromMean)) * stPlotW;
  const projStd = Math.sqrt(projectionResult.projectedVariance);

  const isAutoPc1 = params.pcaAngleDeg < 0;

  return (
    <section
      data-lab-id="clustering-lab"
      data-preset-id="dbscan-pca"
      data-seed={seed}
      aria-label="DBSCAN 밀도 군집, 엘보·실루엣 계수, 2D→1D PCA 차원 축소"
      className="space-y-5"
    >
      {/* Controls Bar + S5 Source Badge */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="확장 분석 모드 선택"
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
            출처: {dataset.sourceLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-5">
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

          {params.subMode === 'dbscan' && (
            <>
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
                <span className="flex items-center justify-between gap-2">
                  <span>반경 ε (eps)</span>
                  <span className="tabular-nums font-mono text-[14px] font-semibold text-[#1a4be0]">
                    {params.eps.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="반경 eps"
                  min={MIN_EPS}
                  max={MAX_EPS}
                  step={EPS_STEP}
                  value={params.eps}
                  onChange={(e) => {
                    const nextEps = clampNumber(
                      Number(e.target.value),
                      MIN_EPS,
                      MAX_EPS,
                      params.eps,
                      2,
                    );
                    updateParams((prev) => ({ ...prev, eps: nextEps }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-3">
                <span className="flex items-center justify-between gap-2">
                  <span>최소 이웃 수 (minPts)</span>
                  <span className="tabular-nums font-mono text-[14px] font-semibold text-[#1a4be0]">
                    {params.minPts}개
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="최소 이웃 수 minPts"
                  min={MIN_PTS_LOW}
                  max={MIN_PTS_HIGH}
                  step={1}
                  value={params.minPts}
                  onChange={(e) => {
                    const nextMinPts = clampInt(
                      Number(e.target.value),
                      MIN_PTS_LOW,
                      MIN_PTS_HIGH,
                      params.minPts,
                    );
                    updateParams((prev) => ({ ...prev, minPts: nextMinPts }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>
            </>
          )}

          {params.subMode === 'elbow-silhouette' && (
            <div className="flex flex-wrap items-center gap-2 lg:col-span-7">
              <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2 text-[14px] text-[var(--p-ink)]">
                k = 2 ~ 6 다중 시작 k-평균 자동 비교 (시드 #{seed})
              </span>
            </div>
          )}

          {params.subMode === 'pca' && (
            <>
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
                <span className="flex items-center justify-between gap-2">
                  <span>사영 축 각도 θ</span>
                  <span className="tabular-nums font-mono text-[14px] font-semibold text-[#1a4be0]">
                    {effectiveAngleDeg.toFixed(1)}°
                    {isAutoPc1 ? ' (PC1)' : ''}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="사영 축 각도"
                  min={0}
                  max={180}
                  step={1}
                  value={Math.round(effectiveAngleDeg)}
                  onChange={(e) => {
                    const nextDeg = clampNumber(
                      Number(e.target.value),
                      0,
                      180,
                      Math.round(effectiveAngleDeg),
                      1,
                    );
                    updateParams((prev) => ({ ...prev, pcaAngleDeg: nextDeg }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>

              <div className="lg:col-span-3">
                <button
                  type="button"
                  aria-pressed={isAutoPc1}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, pcaAngleDeg: -1 }))
                  }
                  className={`${pillClass(isAutoPc1)} w-full`}
                >
                  최적 PC1 축 맞추기
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--p-line)] pt-3">
          <p className="m-0 text-base text-[var(--p-muted)] break-words">
            {dataset.description}
          </p>
          {params.datasetId !== recommendedDsId && (
            <button
              type="button"
              onClick={() =>
                updateParams((prev) => ({
                  ...prev,
                  datasetId: recommendedDsId,
                }))
              }
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#e9edf7] px-3.5 text-[13px] font-medium text-[#111111] transition-colors hover:bg-[#1a4be0] hover:text-[#ffffff]"
            >
              추천 데이터: {recommendedDs.title}
            </button>
          )}
        </div>
      </div>

      {/* ================================================================
          SUB-MODE 1: DBSCAN
         ================================================================ */}
      {params.subMode === 'dbscan' && (
        <>
          <div
            aria-label="DBSCAN 밀도 군집 지표"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                발견된 군집 수
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
                {dbscanResult.clusterCount}개
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                k 사전 지정 불필요
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                핵심점 (Core ●)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {dbscanResult.coreCount}개
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                ε 반경 내 ≥ {params.minPts}개 (본인 포함)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                경계점 (Border ○)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {dbscanResult.borderCount}개
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                핵심점 이웃에 속한 외곽점
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                잡음점 (Noise ×)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {dbscanResult.noiseCount}개
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                어느 군집에도 미포함 (이상치)
              </div>
            </div>
          </div>

          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                DBSCAN 밀도 군집 산점도 ({dataset.title})
              </h2>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                ε = {params.eps.toFixed(2)} · minPts = {params.minPts}
              </span>
            </div>

            <div className="overflow-x-auto">
              <svg
                role="img"
                aria-label={`${dataset.title} DBSCAN 산점도, 군집 ${dbscanResult.clusterCount}개, 핵심점 ${dbscanResult.coreCount}개, 경계점 ${dbscanResult.borderCount}개, 잡음점 ${dbscanResult.noiseCount}개`}
                viewBox={`0 0 ${svgW} ${svgH}`}
                style={{ minWidth: '320px' }}
                className="mx-auto block h-auto w-full max-w-[460px]"
              >
                <defs>
                  <clipPath id={`${clipId}-dbscan`}>
                    <rect x={padL} y={padT} width={sqSize} height={sqSize} />
                  </clipPath>
                </defs>

                <rect
                  x={padL}
                  y={padT}
                  width={sqSize}
                  height={sqSize}
                  fill="#ffffff"
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />

                {GRID_TICKS.map((t) => (
                  <g key={t}>
                    <line
                      x1={sx(t)}
                      y1={padT}
                      x2={sx(t)}
                      y2={padT + sqSize}
                      stroke="rgba(17,17,17,0.08)"
                      strokeWidth={1}
                    />
                    <line
                      x1={padL}
                      y1={sy(t)}
                      x2={padL + sqSize}
                      y2={sy(t)}
                      stroke="rgba(17,17,17,0.08)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx(t)}
                      y={padT + sqSize + 17}
                      textAnchor="middle"
                      fontSize={12}
                      fill="#595959"
                    >
                      {t.toFixed(1)}
                    </text>
                    <text
                      x={padL - 8}
                      y={sy(t) + 4}
                      textAnchor="end"
                      fontSize={12}
                      fill="#595959"
                    >
                      {t.toFixed(1)}
                    </text>
                  </g>
                ))}

                <text
                  x={padL + sqSize / 2}
                  y={svgH - 6}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                >
                  {dataset.xLabel}
                </text>
                <text
                  x={15}
                  y={padT + sqSize / 2}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                  transform={`rotate(-90 15 ${padT + sqSize / 2})`}
                >
                  {dataset.yLabel}
                </text>

                {/* Sample ε radius circle around a representative point */}
                {samplePoint && (
                  <g clipPath={`url(#${clipId}-dbscan)`}>
                    <circle
                      cx={sx(samplePoint.x)}
                      cy={sy(samplePoint.y)}
                      r={params.eps * sqSize}
                      fill="#dbe5ff"
                      fillOpacity={0.35}
                      stroke="#1a4be0"
                      strokeWidth={1.6}
                      strokeDasharray="5 3"
                    />
                    <line
                      x1={sx(samplePoint.x)}
                      y1={sy(samplePoint.y)}
                      x2={sx(samplePoint.x + params.eps)}
                      y2={sy(samplePoint.y)}
                      stroke="#1a4be0"
                      strokeWidth={1.3}
                    />
                    <text
                      x={sx(samplePoint.x + params.eps * 0.5)}
                      y={sy(samplePoint.y) - 6}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={600}
                      fill="#1a4be0"
                    >
                      ε={params.eps.toFixed(2)}
                    </text>
                  </g>
                )}

                {/* Points: Core (filled shape), Border (hollow dashed shape), Noise (×) */}
                {dataset.points.map((pt, idx) => {
                  const px = sx(pt.x);
                  const py = sy(pt.y);
                  const label = dbscanResult.labels[idx];
                  const pType = dbscanResult.pointTypes[idx];

                  if (pType === 'noise' || label < 0) {
                    const arm = 5.5;
                    return (
                      <g key={pt.id}>
                        <line
                          x1={px - arm}
                          y1={py - arm}
                          x2={px + arm}
                          y2={py + arm}
                          stroke="#111111"
                          strokeWidth={2.2}
                        />
                        <line
                          x1={px + arm}
                          y1={py - arm}
                          x2={px - arm}
                          y2={py + arm}
                          stroke="#111111"
                          strokeWidth={2.2}
                        />
                        {dbscanResult.noiseCount <= 8 && (
                          <text
                            x={px}
                            y={py - 10}
                            textAnchor="middle"
                            fontSize={12}
                            fontWeight={600}
                            fill="#595959"
                          >
                            {pt.id}
                          </text>
                        )}
                      </g>
                    );
                  }

                  return (
                    <DbscanShapeMarker
                      key={pt.id}
                      token={getClusterToken(label)}
                      cx={px}
                      cy={py}
                      isBorder={pType === 'border'}
                    />
                  );
                })}
              </svg>
            </div>

            {/* Colorblind-safe Legend */}
            <div
              aria-label="DBSCAN 점 유형 및 군집 범례"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--p-line)] pt-3 text-[13px] text-[var(--p-ink)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 rounded-full border border-[#111111] bg-[#1a4be0]"
                />
                <span>핵심점 (채움)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 rounded-full border-2 border-dashed border-[#1a4be0] bg-[#ffffff]"
                />
                <span>경계점 (속 빈 테두리)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 w-4 items-center justify-center font-mono text-[14px] font-bold text-[#111111]"
                >
                  ×
                </span>
                <span>잡음점 (Noise)</span>
              </span>
              {Array.from({ length: Math.min(dbscanResult.clusterCount, 6) }).map(
                (_, cid) => {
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
                      <span>군집 {cid + 1}</span>
                    </span>
                  );
                },
              )}
              {samplePoint && (
                <span className="text-[var(--p-muted)]">
                  · 파란 점선 원 = {samplePoint.id} 기준 반경 ε
                </span>
              )}
            </div>
          </article>
        </>
      )}

      {/* ================================================================
          SUB-MODE 2: ELBOW & SILHOUETTE
         ================================================================ */}
      {params.subMode === 'elbow-silhouette' && (
        <>
          <div
            aria-label="적정 k 추천 지표"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <div className="rounded-[var(--r-md)] border-2 border-[#1a4be0] bg-[#e9edf7] p-4">
              <div className="text-[14px] font-medium text-[#111111]">
                추천 군집 수 (실루엣 최대)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[24px] font-semibold text-[#1a4be0]">
                k = {elbowResult.recommendedK}
              </div>
              <div className="mt-1 text-[13px] text-[#111111]">
                평균 실루엣 계수 최고점
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                추천 k 평균 실루엣 계수
              </div>
              <div className="mt-2 tabular-nums font-mono text-[24px] font-semibold text-[var(--p-ink)]">
                {recEntry ? recEntry.silhouette.toFixed(3) : '—'}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                s(i) = (b − a) / max(a, b) ∈ [−1, 1]
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                추천 k WCSS
              </div>
              <div className="mt-2 tabular-nums font-mono text-[24px] font-semibold text-[var(--p-ink)]">
                {recEntry ? recEntry.wcss.toFixed(4) : '—'}
              </div>
              <div className="mt-1 text-[13px] text-[var(--p-muted)]">
                감소 폭이 꺾이는 팔꿈치 지점 확인
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Elbow WCSS Line Chart */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h2 className={headingClass}>엘보 기법 (WCSS 꺾은선 그래프)</h2>
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label={`${dataset.title} 엘보 기법 WCSS 그래프, k=2부터 6까지, 추천 k=${elbowResult.recommendedK}`}
                  viewBox={`0 0 ${chW} ${chH}`}
                  style={{ minWidth: '300px' }}
                  className="block h-auto w-full"
                >
                  <rect
                    x={cPadL}
                    y={cPadT}
                    width={cPlotW}
                    height={cPlotH}
                    fill="#ffffff"
                    stroke="rgba(17,17,17,0.18)"
                    strokeWidth={1}
                  />
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = cPadT + cPlotH * (1 - frac);
                    const val = maxWcss * frac;
                    return (
                      <g key={frac}>
                        <line
                          x1={cPadL}
                          y1={y}
                          x2={cPadL + cPlotW}
                          y2={y}
                          stroke="rgba(17,17,17,0.08)"
                          strokeWidth={1}
                        />
                        <text
                          x={cPadL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize={12}
                          fill="#595959"
                        >
                          {val.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Polyline */}
                  {elbowResult.entries.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#111111"
                      strokeWidth={2.4}
                      points={elbowResult.entries
                        .map((entry, idx) => {
                          const x =
                            cPadL +
                            (idx / (elbowResult.entries.length - 1)) * cPlotW;
                          const y =
                            cPadT + cPlotH * (1 - entry.wcss / maxWcss);
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ')}
                    />
                  )}

                  {elbowResult.entries.map((entry, idx) => {
                    const x =
                      elbowResult.entries.length > 1
                        ? cPadL +
                          (idx / (elbowResult.entries.length - 1)) * cPlotW
                        : cPadL + cPlotW / 2;
                    const y = cPadT + cPlotH * (1 - entry.wcss / maxWcss);
                    const isRec = entry.k === elbowResult.recommendedK;
                    return (
                      <g key={entry.k}>
                        {isRec && (
                          <line
                            x1={x}
                            y1={cPadT}
                            x2={x}
                            y2={cPadT + cPlotH}
                            stroke="#1a4be0"
                            strokeWidth={1.5}
                            strokeDasharray="4 3"
                          />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isRec ? 7.5 : 5}
                          fill={isRec ? '#1a4be0' : '#ffffff'}
                          stroke={isRec ? '#111111' : '#111111'}
                          strokeWidth={2}
                        />
                        <text
                          x={x}
                          y={Math.max(cPadT + 12, y - 11)}
                          textAnchor="middle"
                          fontSize={12}
                          fontWeight={isRec ? 700 : 500}
                          fill={isRec ? '#1a4be0' : '#111111'}
                        >
                          {entry.wcss.toFixed(2)}
                        </text>
                        <text
                          x={x}
                          y={cPadT + cPlotH + 18}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={isRec ? 700 : 500}
                          fill={isRec ? '#1a4be0' : '#111111'}
                        >
                          k={entry.k}
                        </text>
                      </g>
                    );
                  })}

                  <text
                    x={14}
                    y={cPadT + cPlotH / 2}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                    transform={`rotate(-90 14 ${cPadT + cPlotH / 2})`}
                  >
                    WCSS
                  </text>
                </svg>
              </div>
            </article>

            {/* Silhouette Score Bar Chart */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h2 className={headingClass}>평균 실루엣 계수 막대 그래프</h2>
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label={`${dataset.title} 평균 실루엣 계수 막대 그래프, 추천 k=${elbowResult.recommendedK}`}
                  viewBox={`0 0 ${chW} ${chH}`}
                  style={{ minWidth: '300px' }}
                  className="block h-auto w-full"
                >
                  <rect
                    x={cPadL}
                    y={cPadT}
                    width={cPlotW}
                    height={cPlotH}
                    fill="#ffffff"
                    stroke="rgba(17,17,17,0.18)"
                    strokeWidth={1}
                  />

                  {[silMinAxis, 0, 0.25, 0.5, 0.75, 1]
                    .filter((v, i, arr) => v >= silMinAxis && arr.indexOf(v) === i)
                    .map((tick) => {
                      const y = silY(tick);
                      return (
                        <g key={tick}>
                          <line
                            x1={cPadL}
                            y1={y}
                            x2={cPadL + cPlotW}
                            y2={y}
                            stroke={
                              tick === 0
                                ? 'rgba(17,17,17,0.4)'
                                : 'rgba(17,17,17,0.08)'
                            }
                            strokeWidth={tick === 0 ? 1.4 : 1}
                          />
                          <text
                            x={cPadL - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize={12}
                            fill="#595959"
                          >
                            {tick.toFixed(2)}
                          </text>
                        </g>
                      );
                    })}

                  {elbowResult.entries.map((entry, idx) => {
                    const slotW = cPlotW / Math.max(1, elbowResult.entries.length);
                    const barW = Math.min(44, slotW * 0.62);
                    const cx = cPadL + slotW * (idx + 0.5);
                    const zeroY = silY(0);
                    const valY = silY(entry.silhouette);
                    const topY = Math.min(zeroY, valY);
                    const barH = Math.max(2, Math.abs(zeroY - valY));
                    const isRec = entry.k === elbowResult.recommendedK;

                    return (
                      <g key={entry.k}>
                        <rect
                          x={cx - barW / 2}
                          y={topY}
                          width={barW}
                          height={barH}
                          rx={4}
                          fill={isRec ? '#1a4be0' : '#dbe5ff'}
                          stroke={isRec ? '#111111' : '#1a4be0'}
                          strokeWidth={isRec ? 2 : 1.2}
                        />
                        <text
                          x={cx}
                          y={Math.max(cPadT + 12, topY - 6)}
                          textAnchor="middle"
                          fontSize={12}
                          fontWeight={isRec ? 700 : 500}
                          fill={isRec ? '#1a4be0' : '#111111'}
                        >
                          {entry.silhouette.toFixed(2)}
                        </text>
                        <text
                          x={cx}
                          y={cPadT + cPlotH + 18}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={isRec ? 700 : 500}
                          fill={isRec ? '#1a4be0' : '#111111'}
                        >
                          k={entry.k}
                        </text>
                      </g>
                    );
                  })}

                  <text
                    x={14}
                    y={cPadT + cPlotH / 2}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#111111"
                    transform={`rotate(-90 14 ${cPadT + cPlotH / 2})`}
                  >
                    실루엣
                  </text>
                </svg>
              </div>
            </article>
          </div>

          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>k별 WCSS 감소폭 및 실루엣 계수 표</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-ink)]">
                    <th className="px-3 py-2.5">군집 수 (k)</th>
                    <th className="px-3 py-2.5">WCSS</th>
                    <th className="px-3 py-2.5">직전 대비 감소폭</th>
                    <th className="px-3 py-2.5">평균 실루엣 계수</th>
                    <th className="px-3 py-2.5">비고</th>
                  </tr>
                </thead>
                <tbody>
                  {elbowResult.entries.map((entry, idx) => {
                    const prev = idx > 0 ? elbowResult.entries[idx - 1] : null;
                    const drop = prev ? prev.wcss - entry.wcss : null;
                    const isRec = entry.k === elbowResult.recommendedK;
                    return (
                      <tr
                        key={entry.k}
                        className={`border-b border-[var(--p-line)] last:border-b-0 ${isRec ? 'bg-[#e9edf7]' : ''}`}
                      >
                        <td className="tabular-nums px-3 py-2.5 font-mono font-semibold">
                          k = {entry.k}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono">
                          {entry.wcss.toFixed(4)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono">
                          {drop === null ? '—' : `−${drop.toFixed(4)}`}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 font-mono">
                          {entry.silhouette.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5">
                          {isRec ? (
                            <span className="inline-block rounded-[var(--r-sm)] bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
                              추천 k
                            </span>
                          ) : (
                            <span className="text-[13px] text-[var(--p-muted)]">
                              후보
                            </span>
                          )}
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

      {/* ================================================================
          SUB-MODE 3: 2D -> 1D PCA
         ================================================================ */}
      {params.subMode === 'pca' && (
        <>
          <div
            aria-label="PCA 분산 보존 지표"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <div className="rounded-[var(--r-md)] border-2 border-[#1a4be0] bg-[#e9edf7] p-4">
              <div className="text-[14px] font-medium text-[#111111]">
                보존된 분산 비율
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[#1a4be0]">
                {(projectionResult.explainedRatio * 100).toFixed(1)}%
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[#111111]">
                현재 θ = {effectiveAngleDeg.toFixed(1)}°
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                최적 PC1 분산 비율
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {(pcaResult.explainedRatio1 * 100).toFixed(1)}%
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                λ₁={pcaResult.lambda1.toFixed(4)} ({pcaResult.pc1AngleDeg.toFixed(1)}°)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                PC2 분산 비율 (직교축)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {(pcaResult.explainedRatio2 * 100).toFixed(1)}%
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                λ₂={pcaResult.lambda2.toFixed(4)}
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="text-[14px] font-medium text-[var(--p-muted)]">
                손실 (복원 오차 MSE)
              </div>
              <div className="mt-2 tabular-nums font-mono text-[22px] font-semibold text-[var(--p-ink)]">
                {projectionResult.reconstructionMse.toFixed(4)}
              </div>
              <div className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                총 분산 {pcaResult.totalVariance.toFixed(4)}
              </div>
            </div>
          </div>

          <article className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                2D → 1D 수직 사영 (주성분 분석 PCA · {dataset.title})
              </h2>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                사영 분산 {projectionResult.projectedVariance.toFixed(4)} / 최대{' '}
                {pcaResult.lambda1.toFixed(4)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <svg
                role="img"
                aria-label={`${dataset.title} 2D에서 1D로의 PCA 사영 산점도, 현재 각도 ${effectiveAngleDeg.toFixed(1)}도, 보존 분산 ${(projectionResult.explainedRatio * 100).toFixed(1)}%`}
                viewBox={`0 0 ${svgW} ${svgH}`}
                style={{ minWidth: '320px' }}
                className="mx-auto block h-auto w-full max-w-[460px]"
              >
                <defs>
                  <clipPath id={`${clipId}-pca`}>
                    <rect x={padL} y={padT} width={sqSize} height={sqSize} />
                  </clipPath>
                </defs>

                <rect
                  x={padL}
                  y={padT}
                  width={sqSize}
                  height={sqSize}
                  fill="#ffffff"
                  stroke="rgba(17,17,17,0.22)"
                  strokeWidth={1}
                />

                {GRID_TICKS.map((t) => (
                  <g key={t}>
                    <line
                      x1={sx(t)}
                      y1={padT}
                      x2={sx(t)}
                      y2={padT + sqSize}
                      stroke="rgba(17,17,17,0.08)"
                      strokeWidth={1}
                    />
                    <line
                      x1={padL}
                      y1={sy(t)}
                      x2={padL + sqSize}
                      y2={sy(t)}
                      stroke="rgba(17,17,17,0.08)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx(t)}
                      y={padT + sqSize + 17}
                      textAnchor="middle"
                      fontSize={12}
                      fill="#595959"
                    >
                      {t.toFixed(1)}
                    </text>
                    <text
                      x={padL - 8}
                      y={sy(t) + 4}
                      textAnchor="end"
                      fontSize={12}
                      fill="#595959"
                    >
                      {t.toFixed(1)}
                    </text>
                  </g>
                ))}

                <text
                  x={padL + sqSize / 2}
                  y={svgH - 6}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                >
                  {dataset.xLabel}
                </text>
                <text
                  x={15}
                  y={padT + sqSize / 2}
                  textAnchor="middle"
                  fontSize={13}
                  fill="#111111"
                  transform={`rotate(-90 15 ${padT + sqSize / 2})`}
                >
                  {dataset.yLabel}
                </text>

                <g clipPath={`url(#${clipId}-pca)`}>
                  {/* Orthogonal PC2 reference line */}
                  <line
                    x1={pc2Line.x1}
                    y1={pc2Line.y1}
                    x2={pc2Line.x2}
                    y2={pc2Line.y2}
                    stroke="#595959"
                    strokeWidth={1.3}
                    strokeDasharray="3 4"
                  />
                  {/* Optimal PC1 reference line */}
                  <line
                    x1={pc1Line.x1}
                    y1={pc1Line.y1}
                    x2={pc1Line.x2}
                    y2={pc1Line.y2}
                    stroke="#111111"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                  {/* Current projection axis line */}
                  <line
                    x1={projLine.x1}
                    y1={projLine.y1}
                    x2={projLine.x2}
                    y2={projLine.y2}
                    stroke="#1a4be0"
                    strokeWidth={2.5}
                  />

                  {/* Perpendicular drop segments (residuals) */}
                  {projectionResult.projected.map((item) => (
                    <line
                      key={`drop-${item.id}`}
                      x1={sx(item.x)}
                      y1={sy(item.y)}
                      x2={sx(item.px)}
                      y2={sy(item.py)}
                      stroke="rgba(17,17,17,0.32)"
                      strokeWidth={1.1}
                    />
                  ))}

                  {/* Projected 1D footprints on line */}
                  {projectionResult.projected.map((item) => (
                    <circle
                      key={`foot-${item.id}`}
                      cx={sx(item.px)}
                      cy={sy(item.py)}
                      r={3.5}
                      fill="#1a4be0"
                      stroke="#ffffff"
                      strokeWidth={1}
                    />
                  ))}

                  {/* Original 2D points */}
                  {dataset.points.map((pt) => (
                    <circle
                      key={`orig-${pt.id}`}
                      cx={sx(pt.x)}
                      cy={sy(pt.y)}
                      r={4.5}
                      fill="#111111"
                      stroke="#ffffff"
                      strokeWidth={1}
                    />
                  ))}

                  {/* Dataset mean center */}
                  <circle
                    cx={sx(pcaResult.meanX)}
                    cy={sy(pcaResult.meanY)}
                    r={6.5}
                    fill="#ffffff"
                    stroke="#1a4be0"
                    strokeWidth={2.2}
                  />

                  {/* PC1 / PC2 labels near scaled eigenvectors */}
                  <text
                    x={sx(pcaResult.meanX + pcaResult.pc1.x * 0.28) + 6}
                    y={sy(pcaResult.meanY + pcaResult.pc1.y * 0.28) - 6}
                    fontSize={12}
                    fontWeight={700}
                    fill="#111111"
                  >
                    PC1
                  </text>
                  <text
                    x={sx(pcaResult.meanX + pcaResult.pc2.x * 0.22) + 6}
                    y={sy(pcaResult.meanY + pcaResult.pc2.y * 0.22) - 4}
                    fontSize={12}
                    fontWeight={600}
                    fill="#595959"
                  >
                    PC2
                  </text>
                </g>
              </svg>
            </div>

            {/* 1D Compressed Strip */}
            <div className="space-y-2 border-t border-[var(--p-line)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium text-[var(--p-ink)]">
                  1D 압축 축 (사영 좌표 t · 고정 스케일 ±{maxRadiusFromMean.toFixed(1)})
                </h3>
                <span className="tabular-nums font-mono text-[13px] text-[#1a4be0]">
                  표준편차 σ = {projStd.toFixed(3)} · 보존율{' '}
                  {(projectionResult.explainedRatio * 100).toFixed(1)}%
                </span>
              </div>
              <div className="overflow-x-auto">
                <svg
                  role="img"
                  aria-label={`1차원 압축 축 스트립, 현재 표준편차 ${projStd.toFixed(3)}, 보존 분산 비율 ${(projectionResult.explainedRatio * 100).toFixed(1)}%`}
                  viewBox={`0 0 ${stripW} ${stripH}`}
                  style={{ minWidth: '320px' }}
                  className="mx-auto block h-auto w-full max-w-[600px]"
                >
                  <rect
                    x={stPadL}
                    y={16}
                    width={stPlotW}
                    height={56}
                    rx={8}
                    fill="#f4f4f4"
                    stroke="rgba(17,17,17,0.14)"
                    strokeWidth={1}
                  />
                  {/* ±1σ band */}
                  <rect
                    x={stX(-projStd)}
                    y={24}
                    width={Math.max(2, stX(projStd) - stX(-projStd))}
                    height={40}
                    rx={4}
                    fill="#dbe5ff"
                    stroke="#1a4be0"
                    strokeWidth={1.2}
                  />
                  {/* Horizontal axis */}
                  <line
                    x1={stPadL + 8}
                    y1={44}
                    x2={stPadL + stPlotW - 8}
                    y2={44}
                    stroke="#111111"
                    strokeWidth={1.5}
                  />
                  {/* Center mean tick */}
                  <line
                    x1={stX(0)}
                    y1={20}
                    x2={stX(0)}
                    y2={68}
                    stroke="#1a4be0"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                  />
                  {/* Projected 1D dots */}
                  {projectionResult.projected.map((item) => (
                    <circle
                      key={`strip-${item.id}`}
                      cx={stX(item.t)}
                      cy={44}
                      r={4.8}
                      fill="#1a4be0"
                      fillOpacity={0.85}
                      stroke="#ffffff"
                      strokeWidth={1}
                    />
                  ))}
                  {/* Axis tick labels */}
                  <text
                    x={stPadL}
                    y={92}
                    textAnchor="start"
                    fontSize={12}
                    fill="#595959"
                  >
                    −{maxRadiusFromMean.toFixed(1)}
                  </text>
                  <text
                    x={stX(0)}
                    y={92}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={600}
                    fill="#111111"
                  >
                    0 (평균 · ±1σ 파란 구간)
                  </text>
                  <text
                    x={stPadL + stPlotW}
                    y={92}
                    textAnchor="end"
                    fontSize={12}
                    fill="#595959"
                  >
                    +{maxRadiusFromMean.toFixed(1)}
                  </text>
                </svg>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--p-line)] pt-3 text-[13px] text-[var(--p-muted)]">
              <span>● 원본 2D 데이터</span>
              <span className="text-[#1a4be0]">━ 현재 사영 축 (θ) · 사영 점</span>
              <span>╌ 최적 PC1 축 (분산 최대)</span>
              <span>┄ PC2 축 (PC1과 직교)</span>
            </div>
          </article>
        </>
      )}

      {/* Concept Reference Accordion */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] px-4">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-medium text-[var(--p-ink)]">
          핵심 개념 정리: DBSCAN · 엘보/실루엣 · 주성분 분석(PCA)
        </summary>
        <div className="space-y-2 pb-4 text-base text-[var(--p-ink)]">
          <p className="m-0">
            <strong>DBSCAN:</strong> 중심 거리가 아니라 밀도(반경 ε 안의 이웃 수
            ≥ minPts)로 군집을 확장하므로 초승달 같은 비선형 분포를 찾고 이상치를
            잡음점(×)으로 분리할 수 있습니다.
          </p>
          <p className="m-0">
            <strong>엘보 기법 &amp; 실루엣 계수:</strong> WCSS는 k가 커질수록
            줄어들어 감소 폭이 완만해지는 지점을 찾고, 실루엣 계수는 군집 내
            거리(a)와 가장 가까운 다른 군집 거리(b)를 비교해 +1에 가까울수록
            우수한 분할임을 나타냅니다.
          </p>
          <p className="m-0">
            <strong>PCA(주성분 분석):</strong> 고차원 데이터를 정보(분산)가 가장
            많이 보존되는 직교 축(PC1, PC2)으로 사영해 차원을 줄입니다. 보존된
            분산과 수직 사영 오차(MSE)의 합은 항상 전체 분산과 같습니다.
          </p>
        </div>
      </details>
    </section>
  );
}
