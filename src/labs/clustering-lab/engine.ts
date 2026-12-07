import {
  HIERARCHICAL_SAMPLE_DATASET,
  ML_CLUSTERING_DATASETS,
  type MlClusterPoint,
  type MlClusteringDataset,
} from '../../content/datasets';
import { createSeededRng } from '../../lib/prng';

export const LAB_TITLE = '군집 분석 & 차원 축소 랩';
export const KMEANS_DENDROGRAM_PRESET_LABEL =
  'k-평균 중심 이동 · 계층적 덴드로그램';
export const DBSCAN_PCA_PRESET_LABEL = 'DBSCAN · 엘보/실루엣 · 2D→1D PCA';

export type ClusteringPresetId = 'kmeans-dendrogram' | 'dbscan-pca';
export type ClusteringDatasetId =
  | 'three-blobs'
  | 'two-moons'
  | 'correlated-ellipse';
export type DistanceMetric = 'euclidean' | 'manhattan';
export type LinkageMode = 'single' | 'complete' | 'average';
export type KmeansSubMode = 'kmeans' | 'dendrogram';
export type DbscanPcaSubMode = 'dbscan' | 'elbow-silhouette' | 'pca';
export type DbscanPointType = 'core' | 'border' | 'noise';

export interface Point2D {
  x: number;
  y: number;
}

export interface KmeansDendrogramParams {
  k: number;
  subMode: KmeansSubMode;
  metric: DistanceMetric;
  linkage: LinkageMode;
  cutHeight: number;
  datasetId: ClusteringDatasetId;
}

export interface DbscanPcaParams {
  eps: number;
  minPts: number;
  subMode: DbscanPcaSubMode;
  datasetId: ClusteringDatasetId;
  pcaAngleDeg: number;
}

export const MIN_K = 2;
export const MAX_K = 6;
export const MIN_CUT_HEIGHT = 0.05;
export const MAX_CUT_HEIGHT = 1.1;
export const CUT_HEIGHT_STEP = 0.05;
export const MIN_EPS = 0.06;
export const MAX_EPS = 0.55;
export const EPS_STEP = 0.01;
export const MIN_PTS_LOW = 2;
export const MIN_PTS_HIGH = 8;

export const DEFAULT_KMEANS_DENDROGRAM_PARAMS: Readonly<KmeansDendrogramParams> =
  Object.freeze({
    k: 3,
    subMode: 'kmeans',
    metric: 'euclidean',
    linkage: 'average',
    cutHeight: 0.45,
    datasetId: 'three-blobs',
  });

export const DEFAULT_DBSCAN_PCA_PARAMS: Readonly<DbscanPcaParams> =
  Object.freeze({
    eps: 0.25,
    minPts: 4,
    subMode: 'dbscan',
    datasetId: 'two-moons',
    pcaAngleDeg: -1,
  });

export type ClusterShapeKind =
  | 'circle'
  | 'square'
  | 'triangle-up'
  | 'diamond'
  | 'triangle-down'
  | 'star'
  | 'hexagon'
  | 'ring-square';

export interface ClusterVisualToken {
  fill: string;
  stroke: string;
  textOnFill: string;
  symbol: string;
  shape: ClusterShapeKind;
  name: string;
}

/**
 * Colorblind-safe monochrome + link-blue cluster tokens paired with distinct SVG shapes.
 */
export const CLUSTER_TOKENS: readonly ClusterVisualToken[] = Object.freeze([
  {
    fill: '#1a4be0',
    stroke: '#111111',
    textOnFill: '#ffffff',
    symbol: '●',
    shape: 'circle',
    name: '원',
  },
  {
    fill: '#111111',
    stroke: '#111111',
    textOnFill: '#ffffff',
    symbol: '■',
    shape: 'square',
    name: '사각형',
  },
  {
    fill: '#595959',
    stroke: '#111111',
    textOnFill: '#ffffff',
    symbol: '▲',
    shape: 'triangle-up',
    name: '위삼각형',
  },
  {
    fill: '#dbe5ff',
    stroke: '#1a4be0',
    textOnFill: '#111111',
    symbol: '◆',
    shape: 'diamond',
    name: '마름모',
  },
  {
    fill: '#ffffff',
    stroke: '#111111',
    textOnFill: '#111111',
    symbol: '▼',
    shape: 'triangle-down',
    name: '아래삼각형',
  },
  {
    fill: '#e9edf7',
    stroke: '#1a4be0',
    textOnFill: '#111111',
    symbol: '★',
    shape: 'star',
    name: '별',
  },
  {
    fill: '#ffffff',
    stroke: '#1a4be0',
    textOnFill: '#111111',
    symbol: '⬡',
    shape: 'hexagon',
    name: '육각형',
  },
  {
    fill: '#f4f4f4',
    stroke: '#595959',
    textOnFill: '#111111',
    symbol: '□',
    shape: 'ring-square',
    name: '빈사각형',
  },
]);

export function getClusterToken(clusterIndex: number): ClusterVisualToken {
  const safe =
    ((Math.trunc(clusterIndex) % CLUSTER_TOKENS.length) +
      CLUSTER_TOKENS.length) %
    CLUSTER_TOKENS.length;
  return CLUSTER_TOKENS[safe];
}

/**
 * Pure SVG polygon point string helper for non-circle cluster marker shapes.
 */
export function getShapePolygonPoints(
  shape: ClusterShapeKind,
  cx: number,
  cy: number,
  r: number,
): string {
  const fmt = (n: number) => n.toFixed(1);
  if (shape === 'triangle-up') {
    const h = r * 1.15;
    const w = r * 1.12;
    return `${fmt(cx)},${fmt(cy - h)} ${fmt(cx + w)},${fmt(cy + h * 0.78)} ${fmt(cx - w)},${fmt(cy + h * 0.78)}`;
  }
  if (shape === 'triangle-down') {
    const h = r * 1.15;
    const w = r * 1.12;
    return `${fmt(cx - w)},${fmt(cy - h * 0.78)} ${fmt(cx + w)},${fmt(cy - h * 0.78)} ${fmt(cx)},${fmt(cy + h)}`;
  }
  if (shape === 'diamond') {
    const d = r * 1.22;
    return `${fmt(cx)},${fmt(cy - d)} ${fmt(cx + d)},${fmt(cy)} ${fmt(cx)},${fmt(cy + d)} ${fmt(cx - d)},${fmt(cy)}`;
  }
  if (shape === 'star') {
    const pts: string[] = [];
    const outer = r * 1.32;
    const inner = r * 0.58;
    for (let i = 0; i < 10; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? outer : inner;
      pts.push(`${fmt(cx + Math.cos(ang) * rad)},${fmt(cy + Math.sin(ang) * rad)}`);
    }
    return pts.join(' ');
  }
  if (shape === 'hexagon') {
    const pts: string[] = [];
    const rad = r * 1.14;
    for (let i = 0; i < 6; i += 1) {
      const ang = (i * Math.PI) / 3;
      pts.push(`${fmt(cx + Math.cos(ang) * rad)},${fmt(cy + Math.sin(ang) * rad)}`);
    }
    return pts.join(' ');
  }
  return '';
}

export function resolveClusteringPresetId(
  presetId: string,
): ClusteringPresetId {
  return presetId === 'dbscan-pca' ? 'dbscan-pca' : 'kmeans-dendrogram';
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function readOwn(obj: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

export function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  decimals = 2,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.max(min, Math.min(max, value));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function parseDatasetId(
  raw: unknown,
  fallback: ClusteringDatasetId,
): ClusteringDatasetId {
  if (
    raw === 'three-blobs' ||
    raw === 'two-moons' ||
    raw === 'correlated-ellipse'
  ) {
    return raw;
  }
  return fallback;
}

export function parseKmeansDendrogramParams(
  raw: unknown,
): KmeansDendrogramParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_KMEANS_DENDROGRAM_PARAMS };
  }
  const rawSub = readOwn(raw, 'subMode');
  const rawMetric = readOwn(raw, 'metric');
  const rawLinkage = readOwn(raw, 'linkage');
  const rawCut = readOwn(raw, 'cutHeight');
  const cutSnapped =
    typeof rawCut === 'number' && Number.isFinite(rawCut)
      ? Math.round(rawCut / CUT_HEIGHT_STEP) * CUT_HEIGHT_STEP
      : DEFAULT_KMEANS_DENDROGRAM_PARAMS.cutHeight;

  return {
    k: clampInt(
      readOwn(raw, 'k'),
      MIN_K,
      MAX_K,
      DEFAULT_KMEANS_DENDROGRAM_PARAMS.k,
    ),
    subMode:
      rawSub === 'kmeans' || rawSub === 'dendrogram'
        ? rawSub
        : DEFAULT_KMEANS_DENDROGRAM_PARAMS.subMode,
    metric:
      rawMetric === 'euclidean' || rawMetric === 'manhattan'
        ? rawMetric
        : DEFAULT_KMEANS_DENDROGRAM_PARAMS.metric,
    linkage:
      rawLinkage === 'single' ||
      rawLinkage === 'complete' ||
      rawLinkage === 'average'
        ? rawLinkage
        : DEFAULT_KMEANS_DENDROGRAM_PARAMS.linkage,
    cutHeight: clampNumber(
      cutSnapped,
      MIN_CUT_HEIGHT,
      MAX_CUT_HEIGHT,
      DEFAULT_KMEANS_DENDROGRAM_PARAMS.cutHeight,
      2,
    ),
    datasetId: parseDatasetId(
      readOwn(raw, 'datasetId'),
      DEFAULT_KMEANS_DENDROGRAM_PARAMS.datasetId,
    ),
  };
}

export function parseDbscanPcaParams(raw: unknown): DbscanPcaParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_DBSCAN_PCA_PARAMS };
  }
  const rawSub = readOwn(raw, 'subMode');
  const rawAngle = readOwn(raw, 'pcaAngleDeg');
  let pcaAngleDeg = DEFAULT_DBSCAN_PCA_PARAMS.pcaAngleDeg;
  if (typeof rawAngle === 'number' && Number.isFinite(rawAngle)) {
    if (rawAngle < 0) {
      pcaAngleDeg = -1;
    } else {
      pcaAngleDeg = clampNumber(rawAngle, 0, 180, -1, 1);
    }
  }

  return {
    eps: clampNumber(
      readOwn(raw, 'eps'),
      MIN_EPS,
      MAX_EPS,
      DEFAULT_DBSCAN_PCA_PARAMS.eps,
      2,
    ),
    minPts: clampInt(
      readOwn(raw, 'minPts'),
      MIN_PTS_LOW,
      MIN_PTS_HIGH,
      DEFAULT_DBSCAN_PCA_PARAMS.minPts,
    ),
    subMode:
      rawSub === 'dbscan' ||
      rawSub === 'elbow-silhouette' ||
      rawSub === 'pca'
        ? rawSub
        : DEFAULT_DBSCAN_PCA_PARAMS.subMode,
    datasetId: parseDatasetId(
      readOwn(raw, 'datasetId'),
      DEFAULT_DBSCAN_PCA_PARAMS.datasetId,
    ),
    pcaAngleDeg,
  };
}

export function getClusteringDataset(
  datasetId: ClusteringDatasetId,
): MlClusteringDataset {
  return (
    ML_CLUSTERING_DATASETS.find((d) => d.id === datasetId) ??
    ML_CLUSTERING_DATASETS[0]
  );
}

export function getHierarchicalDataset(): MlClusteringDataset {
  return HIERARCHICAL_SAMPLE_DATASET;
}

export function computeNextSeed(currentSeed: number): number {
  const safe = Number.isFinite(currentSeed) ? Math.trunc(currentSeed) >>> 0 : 1;
  const mixed =
    (Math.imul(safe ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
  const candidate = (mixed % 9999) + 1;
  return candidate === safe ? (candidate % 9999) + 1 : candidate;
}

/**
 * Computes 2D distance using Euclidean (L2) or Manhattan (L1) metric.
 */
export function distance2D(
  a: Point2D,
  b: Point2D,
  metric: DistanceMetric,
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  if (metric === 'manhattan') {
    return Math.abs(dx) + Math.abs(dy);
  }
  return Math.hypot(dx, dy);
}

export type KMeansPhase = 'init' | 'assign' | 'update';

export interface KMeansStep {
  phase: KMeansPhase;
  iteration: number;
  centroids: Point2D[];
  centroidTrails: Point2D[][];
  assignments: number[];
  wcss: number;
  meanInterCentroidDist: number;
  clusterSizes: number[];
  converged: boolean;
  emptyClusterRescued: boolean;
  message: string;
}

function computeMeanInterCentroidDist(
  centroids: readonly Point2D[],
  metric: DistanceMetric,
): number {
  const c = centroids.length;
  if (c < 2) {
    return 0;
  }
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < c - 1; i += 1) {
    for (let j = i + 1; j < c; j += 1) {
      sum += distance2D(centroids[i], centroids[j], metric);
      pairs += 1;
    }
  }
  return pairs > 0 ? sum / pairs : 0;
}

function computeWcss(
  points: readonly Point2D[],
  centroids: readonly Point2D[],
  assignments: readonly number[],
  metric: DistanceMetric,
): number {
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const cid = assignments[i];
    if (cid >= 0 && cid < centroids.length) {
      const d = distance2D(points[i], centroids[cid], metric);
      total += d * d;
    }
  }
  return total;
}

function clonePoint(p: Point2D): Point2D {
  return { x: p.x, y: p.y };
}

function cloneTrails(trails: readonly (readonly Point2D[])[]): Point2D[][] {
  return trails.map((trail) => trail.map(clonePoint));
}

/**
 * Deterministic step-by-step k-Means tracer with empty-cluster safe rescue.
 * Never mutates the input points array.
 */
export function traceKMeans(
  points: readonly MlClusterPoint[],
  k: number,
  metric: DistanceMetric,
  seed: number,
  maxIters = 15,
): KMeansStep[] {
  const n = points.length;
  if (n === 0) {
    return [
      {
        phase: 'init',
        iteration: 0,
        centroids: [],
        centroidTrails: [],
        assignments: [],
        wcss: 0,
        meanInterCentroidDist: 0,
        clusterSizes: [],
        converged: true,
        emptyClusterRescued: false,
        message: '데이터가 비어 있어 군집을 초기화할 수 없습니다.',
      },
    ];
  }

  const requestedK = Number.isFinite(k) ? Math.floor(k) : 1;
  const safeK = Math.max(1, Math.min(requestedK, n));
  const safeMaxIters = Number.isFinite(maxIters)
    ? Math.max(1, Math.floor(maxIters))
    : 15;

  const rng = createSeededRng(seed);
  const indices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    indices.push(i);
  }
  for (let i = 0; i < safeK; i += 1) {
    const swapIdx = i + Math.floor(rng() * (n - i));
    const tmp = indices[i];
    indices[i] = indices[swapIdx];
    indices[swapIdx] = tmp;
  }

  let centroids: Point2D[] = indices
    .slice(0, safeK)
    .map((idx) => ({ x: points[idx].x, y: points[idx].y }));
  const trails: Point2D[][] = centroids.map((c) => [clonePoint(c)]);
  const steps: KMeansStep[] = [];

  const metricName = metric === 'manhattan' ? '맨해튼' : '유클리드';
  steps.push({
    phase: 'init',
    iteration: 0,
    centroids: centroids.map(clonePoint),
    centroidTrails: cloneTrails(trails),
    assignments: new Array<number>(n).fill(-1),
    wcss: 0,
    meanInterCentroidDist: computeMeanInterCentroidDist(centroids, metric),
    clusterSizes: new Array<number>(safeK).fill(0),
    converged: false,
    emptyClusterRescued: false,
    message: `시드 #${seed}로 서로 다른 데이터 ${safeK}개를 초기 중심으로 선택했습니다 (${metricName} 거리).`,
  });

  let prevAssignments: number[] | null = null;

  for (let iter = 1; iter <= safeMaxIters; iter += 1) {
    const assignments = new Array<number>(n).fill(0);
    const clusterSizes = new Array<number>(safeK).fill(0);
    let changedCount = 0;

    for (let i = 0; i < n; i += 1) {
      let bestC = 0;
      let bestDist = distance2D(points[i], centroids[0], metric);
      for (let c = 1; c < safeK; c += 1) {
        const d = distance2D(points[i], centroids[c], metric);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      clusterSizes[bestC] += 1;
      if (prevAssignments !== null && prevAssignments[i] !== bestC) {
        changedCount += 1;
      }
    }

    const stabilized = prevAssignments !== null && changedCount === 0;
    const assignWcss = computeWcss(points, centroids, assignments, metric);
    const assignInter = computeMeanInterCentroidDist(centroids, metric);

    steps.push({
      phase: 'assign',
      iteration: iter,
      centroids: centroids.map(clonePoint),
      centroidTrails: cloneTrails(trails),
      assignments: [...assignments],
      wcss: assignWcss,
      meanInterCentroidDist: assignInter,
      clusterSizes: [...clusterSizes],
      converged: stabilized,
      emptyClusterRescued: false,
      message: stabilized
        ? `반복 ${iter} (할당): 모든 점의 소속 군집이 이전과 같아 수렴했습니다.`
        : prevAssignments === null
          ? `반복 ${iter} (할당): 모든 데이터 ${n}개를 가장 가까운 초기 중심에 배정했습니다.`
          : `반복 ${iter} (할당): 데이터 ${changedCount}개의 소속 군집이 바뀌었습니다.`,
    });

    if (stabilized) {
      break;
    }

    prevAssignments = assignments;

    const sumX = new Array<number>(safeK).fill(0);
    const sumY = new Array<number>(safeK).fill(0);
    for (let i = 0; i < n; i += 1) {
      const cid = assignments[i];
      sumX[cid] += points[i].x;
      sumY[cid] += points[i].y;
    }

    const rescuedIndices = new Set<number>();
    let emptyClusterRescued = false;
    const nextCentroids: Point2D[] = [];

    for (let c = 0; c < safeK; c += 1) {
      if (clusterSizes[c] > 0) {
        nextCentroids.push({
          x: sumX[c] / clusterSizes[c],
          y: sumY[c] / clusterSizes[c],
        });
      } else {
        emptyClusterRescued = true;
        let farIdx = -1;
        let farDist = -1;
        for (let i = 0; i < n; i += 1) {
          if (rescuedIndices.has(i)) {
            continue;
          }
          const d = distance2D(points[i], centroids[assignments[i]], metric);
          if (d > farDist) {
            farDist = d;
            farIdx = i;
          }
        }
        if (farIdx >= 0) {
          rescuedIndices.add(farIdx);
          nextCentroids.push({ x: points[farIdx].x, y: points[farIdx].y });
        } else {
          nextCentroids.push(clonePoint(centroids[c]));
        }
      }
    }

    let maxShift = 0;
    for (let c = 0; c < safeK; c += 1) {
      const shift = distance2D(centroids[c], nextCentroids[c], metric);
      if (shift > maxShift) {
        maxShift = shift;
      }
      trails[c].push(clonePoint(nextCentroids[c]));
    }

    centroids = nextCentroids;
    const updateWcss = computeWcss(points, centroids, assignments, metric);
    const updateInter = computeMeanInterCentroidDist(centroids, metric);

    const hitLimit = iter === safeMaxIters;
    steps.push({
      phase: 'update',
      iteration: iter,
      centroids: centroids.map(clonePoint),
      centroidTrails: cloneTrails(trails),
      assignments: [...assignments],
      wcss: updateWcss,
      meanInterCentroidDist: updateInter,
      clusterSizes: [...clusterSizes],
      converged: false,
      emptyClusterRescued,
      message: emptyClusterRescued
        ? `반복 ${iter} (중심 이동): 빈 군집 중심을 가장 먼 데이터 위치로 재배치했습니다 (최대 이동 ${maxShift.toFixed(3)}).`
        : hitLimit
          ? `반복 ${iter} (중심 이동): 최대 반복(${safeMaxIters}회)에 도달해 종료했습니다.`
          : `반복 ${iter} (중심 이동): 각 군집의 평균 좌표로 중심을 이동했습니다 (최대 이동 ${maxShift.toFixed(3)}).`,
    });
  }

  return steps;
}

export interface ClusterInterpretation {
  clusterId: number;
  size: number;
  sharePct: number;
  centroid: Point2D;
  meanRadius: number;
  summary: string;
}

function levelWord(value: number, mean: number, spread: number): string {
  const band = Math.max(0.08, spread * 0.45);
  if (value >= mean + band) {
    return '높음';
  }
  if (value <= mean - band) {
    return '낮음';
  }
  return '보통';
}

export function interpretKMeansClusters(
  points: readonly MlClusterPoint[],
  step: KMeansStep,
  datasetId: ClusteringDatasetId,
  metric: DistanceMetric,
): ClusterInterpretation[] {
  const n = points.length;
  const k = step.centroids.length;
  if (n === 0 || k === 0) {
    return [];
  }

  let meanX = 0;
  let meanY = 0;
  for (const p of points) {
    meanX += p.x;
    meanY += p.y;
  }
  meanX /= n;
  meanY /= n;

  let varX = 0;
  let varY = 0;
  for (const p of points) {
    varX += (p.x - meanX) ** 2;
    varY += (p.y - meanY) ** 2;
  }
  const stdX = Math.sqrt(varX / n);
  const stdY = Math.sqrt(varY / n);

  const shortX =
    datasetId === 'three-blobs'
      ? '방문'
      : datasetId === 'correlated-ellipse'
        ? '독서'
        : 'x₁';
  const shortY =
    datasetId === 'three-blobs'
      ? '구매'
      : datasetId === 'correlated-ellipse'
        ? '어휘'
        : 'x₂';

  return step.centroids.map((centroid, cid) => {
    const size = step.clusterSizes[cid] ?? 0;
    let distSum = 0;
    for (let i = 0; i < n; i += 1) {
      if (step.assignments[i] === cid) {
        distSum += distance2D(points[i], centroid, metric);
      }
    }
    const meanRadius = size > 0 ? distSum / size : 0;
    const lx = levelWord(centroid.x, meanX, stdX);
    const ly = levelWord(centroid.y, meanY, stdY);

    let summary = `${shortX} ${lx} · ${shortY} ${ly}`;
    if (step.phase === 'init') {
      summary = '초기 중심 (할당 전)';
    } else if (size === 0) {
      summary = '빈 군집 (다음 갱신 시 재배치)';
    } else if (datasetId === 'three-blobs') {
      if (lx === '낮음' && ly === '낮음') {
        summary = `${summary} (저빈도·소액군)`;
      } else if (lx === '높음' && ly === '낮음') {
        summary = `${summary} (고빈도·소액군)`;
      } else if (ly === '높음') {
        summary = `${summary} (고구매 핵심군)`;
      }
    }

    return {
      clusterId: cid,
      size,
      sharePct: n > 0 ? (size / n) * 100 : 0,
      centroid,
      meanRadius,
      summary,
    };
  });
}

// =========================================================================
// Hierarchical Agglomerative Clustering & Dendrogram (C3)
// =========================================================================

export interface DendrogramNode {
  id: number;
  left: number | null;
  right: number | null;
  height: number;
  members: number[];
  label: string;
}

export interface DendrogramTree {
  nodes: DendrogramNode[];
  merges: DendrogramNode[];
  rootId: number | null;
  leafOrder: number[];
  maxHeight: number;
  leafCount: number;
  linkage: LinkageMode;
  metric: DistanceMetric;
}

export interface DendrogramCutResult {
  assignments: number[];
  clusterCount: number;
  clusters: number[][];
}

function computeLinkageDistance(
  membersA: readonly number[],
  membersB: readonly number[],
  distMatrix: readonly (readonly number[])[],
  linkage: LinkageMode,
): number {
  if (linkage === 'single') {
    let best = Number.POSITIVE_INFINITY;
    for (const a of membersA) {
      for (const b of membersB) {
        const d = distMatrix[a][b];
        if (d < best) {
          best = d;
        }
      }
    }
    return Number.isFinite(best) ? best : 0;
  }
  if (linkage === 'complete') {
    let best = 0;
    for (const a of membersA) {
      for (const b of membersB) {
        const d = distMatrix[a][b];
        if (d > best) {
          best = d;
        }
      }
    }
    return best;
  }
  // UPGMA unweighted average across all cross-cluster pairs
  let sum = 0;
  let count = 0;
  for (const a of membersA) {
    for (const b of membersB) {
      sum += distMatrix[a][b];
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Bottom-up agglomerative hierarchical clustering producing a non-crossing dendrogram.
 */
export function buildHierarchicalTree(
  points: readonly MlClusterPoint[],
  linkage: LinkageMode,
  metric: DistanceMetric,
): DendrogramTree {
  const n = points.length;
  if (n === 0) {
    return {
      nodes: [],
      merges: [],
      rootId: null,
      leafOrder: [],
      maxHeight: 0,
      leafCount: 0,
      linkage,
      metric,
    };
  }

  const distMatrix: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(0),
  );
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const d = distance2D(points[i], points[j], metric);
      distMatrix[i][j] = d;
      distMatrix[j][i] = d;
    }
  }

  const nodes: DendrogramNode[] = points.map((p, idx) => ({
    id: idx,
    left: null,
    right: null,
    height: 0,
    members: [idx],
    label: p.id,
  }));

  const activeIds: number[] = points.map((_, idx) => idx);
  const merges: DendrogramNode[] = [];

  while (activeIds.length > 1) {
    let bestI = 0;
    let bestJ = 1;
    let bestDist = Number.POSITIVE_INFINITY;

    for (let i = 0; i < activeIds.length - 1; i += 1) {
      const nodeA = nodes[activeIds[i]];
      for (let j = i + 1; j < activeIds.length; j += 1) {
        const nodeB = nodes[activeIds[j]];
        const d = computeLinkageDistance(
          nodeA.members,
          nodeB.members,
          distMatrix,
          linkage,
        );
        if (d < bestDist - 1e-12) {
          bestDist = d;
          bestI = i;
          bestJ = j;
        }
      }
    }

    const leftId = activeIds[bestI];
    const rightId = activeIds[bestJ];
    const leftNode = nodes[leftId];
    const rightNode = nodes[rightId];
    const safeHeight = Math.max(bestDist, leftNode.height, rightNode.height);
    const mergedMembers = [...leftNode.members, ...rightNode.members].sort(
      (a, b) => a - b,
    );
    const mergedLabel = mergedMembers.map((idx) => points[idx].id).join('·');

    const mergeNode: DendrogramNode = {
      id: nodes.length,
      left: leftId,
      right: rightId,
      height: safeHeight,
      members: mergedMembers,
      label: mergedLabel,
    };

    nodes.push(mergeNode);
    merges.push(mergeNode);

    activeIds.splice(bestJ, 1);
    activeIds.splice(bestI, 1, mergeNode.id);
  }

  const rootId = activeIds[0];
  const leafOrder: number[] = [];
  const collectLeaves = (nodeId: number) => {
    const node = nodes[nodeId];
    if (node.left === null || node.right === null) {
      leafOrder.push(node.id);
      return;
    }
    collectLeaves(node.left);
    collectLeaves(node.right);
  };
  collectLeaves(rootId);

  const maxHeight = merges.length > 0 ? merges[merges.length - 1].height : 0;

  return {
    nodes,
    merges,
    rootId,
    leafOrder,
    maxHeight,
    leafCount: n,
    linkage,
    metric,
  };
}

/**
 * Cuts a dendrogram horizontally at cutHeight.
 * Returns monotonic cluster counts (1..n) as cutHeight decreases.
 */
export function cutDendrogram(
  tree: DendrogramTree,
  cutHeight: number,
): DendrogramCutResult {
  if (tree.rootId === null || tree.leafCount === 0) {
    return { assignments: [], clusterCount: 0, clusters: [] };
  }

  const safeCut = Number.isFinite(cutHeight) ? cutHeight : 0;
  const rawClusters: number[][] = [];

  const visit = (nodeId: number) => {
    const node = tree.nodes[nodeId];
    if (node.left === null || node.right === null || node.height <= safeCut) {
      rawClusters.push([...node.members]);
      return;
    }
    visit(node.left);
    visit(node.right);
  };

  visit(tree.rootId);

  rawClusters.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));

  const assignments = new Array<number>(tree.leafCount).fill(0);
  rawClusters.forEach((members, cid) => {
    for (const idx of members) {
      assignments[idx] = cid;
    }
  });

  return {
    assignments,
    clusterCount: rawClusters.length,
    clusters: rawClusters,
  };
}

// =========================================================================
// DBSCAN Density-Based Clustering
// =========================================================================

export interface DbscanResult {
  labels: number[];
  pointTypes: DbscanPointType[];
  clusterCount: number;
  coreCount: number;
  borderCount: number;
  noiseCount: number;
  neighborCounts: number[];
}

/**
 * Standard DBSCAN using inclusive Euclidean epsilon-neighborhood (dist(p, q) <= eps, including p).
 */
export function runDbscan(
  points: readonly MlClusterPoint[],
  eps: number,
  minPts: number,
): DbscanResult {
  const n = points.length;
  if (n === 0) {
    return {
      labels: [],
      pointTypes: [],
      clusterCount: 0,
      coreCount: 0,
      borderCount: 0,
      noiseCount: 0,
      neighborCounts: [],
    };
  }

  const safeEps = Number.isFinite(eps) ? Math.max(0, eps) : 0;
  const safeMinPts = Number.isFinite(minPts)
    ? Math.max(1, Math.floor(minPts))
    : 2;
  const threshold = safeEps > 0 ? safeEps + 1e-12 : 0;

  const neighbors: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i += 1) {
    neighbors[i].push(i);
    for (let j = i + 1; j < n; j += 1) {
      const d = distance2D(points[i], points[j], 'euclidean');
      if (d <= threshold) {
        neighbors[i].push(j);
        neighbors[j].push(i);
      }
    }
  }

  const isCore = neighbors.map((list) => list.length >= safeMinPts);
  const visited = new Array<boolean>(n).fill(false);
  const labels = new Array<number>(n).fill(-1);
  let clusterId = 0;

  for (let i = 0; i < n; i += 1) {
    if (visited[i]) {
      continue;
    }
    visited[i] = true;
    if (!isCore[i]) {
      continue;
    }

    labels[i] = clusterId;
    const queue: number[] = [...neighbors[i]];
    const queued = new Set<number>(queue);
    let head = 0;

    while (head < queue.length) {
      const q = queue[head];
      head += 1;
      if (!visited[q]) {
        visited[q] = true;
        if (isCore[q]) {
          for (const nb of neighbors[q]) {
            if (!queued.has(nb)) {
              queued.add(nb);
              queue.push(nb);
            }
          }
        }
      }
      if (labels[q] === -1) {
        labels[q] = clusterId;
      }
    }

    clusterId += 1;
  }

  const pointTypes: DbscanPointType[] = new Array<DbscanPointType>(n);
  let coreCount = 0;
  let borderCount = 0;
  let noiseCount = 0;

  for (let i = 0; i < n; i += 1) {
    if (isCore[i]) {
      pointTypes[i] = 'core';
      coreCount += 1;
    } else if (labels[i] >= 0) {
      pointTypes[i] = 'border';
      borderCount += 1;
    } else {
      pointTypes[i] = 'noise';
      noiseCount += 1;
    }
  }

  return {
    labels,
    pointTypes,
    clusterCount: clusterId,
    coreCount,
    borderCount,
    noiseCount,
    neighborCounts: neighbors.map((list) => list.length),
  };
}

// =========================================================================
// Silhouette Score & Elbow Curve
// =========================================================================

/**
 * Exact mean Silhouette coefficient in [-1, 1].
 * Singleton clusters yield s(i) = 0; fewer than 2 non-empty clusters yields 0. Never NaN.
 */
export function computeSilhouetteScore(
  points: readonly MlClusterPoint[],
  assignments: readonly number[],
): number {
  const n = points.length;
  if (n < 2 || assignments.length !== n) {
    return 0;
  }

  const clusters = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const label = assignments[i];
    if (!Number.isInteger(label) || label < 0) {
      continue;
    }
    const bucket = clusters.get(label);
    if (bucket) {
      bucket.push(i);
    } else {
      clusters.set(label, [i]);
    }
  }

  if (clusters.size < 2) {
    return 0;
  }

  const entries = Array.from(clusters.entries());
  let scoreSum = 0;
  let evaluatedCount = 0;

  for (const [label, members] of entries) {
    if (members.length <= 1) {
      evaluatedCount += members.length;
      continue;
    }

    for (const i of members) {
      let intraSum = 0;
      for (const j of members) {
        if (i !== j) {
          intraSum += distance2D(points[i], points[j], 'euclidean');
        }
      }
      const a = intraSum / (members.length - 1);

      let b = Number.POSITIVE_INFINITY;
      for (const [otherLabel, otherMembers] of entries) {
        if (otherLabel === label || otherMembers.length === 0) {
          continue;
        }
        let interSum = 0;
        for (const j of otherMembers) {
          interSum += distance2D(points[i], points[j], 'euclidean');
        }
        const meanInter = interSum / otherMembers.length;
        if (meanInter < b) {
          b = meanInter;
        }
      }

      if (Number.isFinite(b)) {
        const denom = Math.max(a, b);
        const s = denom > 0 ? (b - a) / denom : 0;
        scoreSum += s;
      }
      evaluatedCount += 1;
    }
  }

  if (evaluatedCount === 0) {
    return 0;
  }
  const mean = scoreSum / evaluatedCount;
  return Math.max(-1, Math.min(1, mean));
}

export interface ElbowSilhouetteEntry {
  k: number;
  wcss: number;
  silhouette: number;
}

export interface ElbowSilhouetteSummary {
  entries: ElbowSilhouetteEntry[];
  recommendedK: number;
}

/**
 * Evaluates k = kMin..kMax using deterministic multi-start k-Means (lowest WCSS per k)
 * to produce stable Elbow (WCSS) and Silhouette series.
 */
export function buildElbowAndSilhouette(
  points: readonly MlClusterPoint[],
  seed: number,
  kMin = MIN_K,
  kMax = MAX_K,
): ElbowSilhouetteSummary {
  const n = points.length;
  const low = Math.max(2, Math.floor(kMin));
  const high = Math.min(Math.floor(kMax), n);
  const entries: ElbowSilhouetteEntry[] = [];

  if (n < 2 || high < low) {
    return { entries, recommendedK: low };
  }

  const restartOffsets = [0, 101, 211, 307, 409];

  for (let k = low; k <= high; k += 1) {
    let bestFinal: KMeansStep | null = null;
    for (const offset of restartOffsets) {
      const steps = traceKMeans(points, k, 'euclidean', (seed + offset) >>> 0);
      const finalStep = steps[steps.length - 1];
      if (!bestFinal || finalStep.wcss < bestFinal.wcss) {
        bestFinal = finalStep;
      }
    }
    if (bestFinal) {
      entries.push({
        k,
        wcss: bestFinal.wcss,
        silhouette: computeSilhouetteScore(points, bestFinal.assignments),
      });
    }
  }

  let recommendedK = entries[0]?.k ?? low;
  let bestSil = Number.NEGATIVE_INFINITY;
  for (const entry of entries) {
    if (entry.silhouette > bestSil + 1e-12) {
      bestSil = entry.silhouette;
      recommendedK = entry.k;
    }
  }

  return { entries, recommendedK };
}

// =========================================================================
// Analytical 2D PCA & Arbitrary-Angle Projection
// =========================================================================

export interface Pca2DResult {
  meanX: number;
  meanY: number;
  cxx: number;
  cxy: number;
  cyy: number;
  totalVariance: number;
  lambda1: number;
  lambda2: number;
  pc1: Point2D;
  pc2: Point2D;
  pc1AngleDeg: number;
  explainedRatio1: number;
  explainedRatio2: number;
}

/**
 * Exact analytical 2x2 symmetric covariance eigendecomposition.
 * Guarantees lambda1 >= lambda2 >= 0, lambda1 + lambda2 === cxx + cyy, and orthogonal unit PCs.
 */
export function computePca2D(points: readonly MlClusterPoint[]): Pca2DResult {
  const n = points.length;
  if (n === 0) {
    return {
      meanX: 0,
      meanY: 0,
      cxx: 0,
      cxy: 0,
      cyy: 0,
      totalVariance: 0,
      lambda1: 0,
      lambda2: 0,
      pc1: { x: 1, y: 0 },
      pc2: { x: 0, y: 1 },
      pc1AngleDeg: 0,
      explainedRatio1: 0,
      explainedRatio2: 0,
    };
  }

  let meanX = 0;
  let meanY = 0;
  for (const p of points) {
    meanX += p.x;
    meanY += p.y;
  }
  meanX /= n;
  meanY /= n;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }
  cxx /= n;
  cxy /= n;
  cyy /= n;

  const trace = cxx + cyy;
  const diff = cxx - cyy;
  const disc = Math.hypot(diff, 2 * cxy);
  const lambda1 = Math.max(0, 0.5 * (trace + disc));
  const lambda2 = Math.max(0, 0.5 * (trace - disc));

  let vx = 1;
  let vy = 0;
  if (disc > 0) {
    if (Math.abs(cxy) > 1e-15) {
      if (cxx >= cyy) {
        vx = lambda1 - cyy;
        vy = cxy;
      } else {
        vx = cxy;
        vy = lambda1 - cxx;
      }
      const len = Math.hypot(vx, vy);
      if (len > 0) {
        vx /= len;
        vy /= len;
      }
    } else if (cyy > cxx) {
      vx = 0;
      vy = 1;
    }
  }

  if (vy < 0 || (vy === 0 && vx < 0)) {
    vx = -vx;
    vy = -vy;
  }

  const pc1: Point2D = { x: vx, y: vy };
  const pc2: Point2D = { x: -vy, y: vx };

  const rawDeg = (Math.atan2(pc1.y, pc1.x) * 180) / Math.PI;
  const wrappedDeg = ((rawDeg % 180) + 180) % 180;
  const pc1AngleDeg = Math.abs(wrappedDeg - 180) < 1e-12 ? 0 : wrappedDeg;

  const totalVariance = trace;
  const explainedRatio1 =
    totalVariance > 0 ? Math.min(1, lambda1 / totalVariance) : 0;
  const explainedRatio2 =
    totalVariance > 0 ? Math.max(0, Math.min(1, lambda2 / totalVariance)) : 0;

  return {
    meanX,
    meanY,
    cxx,
    cxy,
    cyy,
    totalVariance,
    lambda1,
    lambda2,
    pc1,
    pc2,
    pc1AngleDeg,
    explainedRatio1,
    explainedRatio2,
  };
}

export interface ProjectedPoint {
  id: string;
  x: number;
  y: number;
  px: number;
  py: number;
  t: number;
}

export interface AngleProjectionResult {
  angleDeg: number;
  unit: Point2D;
  projected: ProjectedPoint[];
  projectedVariance: number;
  totalVariance: number;
  explainedRatio: number;
  reconstructionMse: number;
}

/**
 * Projects 2D points orthogonally onto the line through (meanX, meanY) at angleDeg.
 */
export function projectOntoAngle(
  points: readonly MlClusterPoint[],
  meanX: number,
  meanY: number,
  angleDeg: number,
): AngleProjectionResult {
  const safeAngle = Number.isFinite(angleDeg) ? angleDeg : 0;
  const rad = (safeAngle * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const n = points.length;

  if (n === 0) {
    return {
      angleDeg: safeAngle,
      unit: { x: ux, y: uy },
      projected: [],
      projectedVariance: 0,
      totalVariance: 0,
      explainedRatio: 0,
      reconstructionMse: 0,
    };
  }

  const projected: ProjectedPoint[] = [];
  let sumT = 0;
  let residualSqSum = 0;
  let totalSqSum = 0;

  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    const t = dx * ux + dy * uy;
    const px = meanX + t * ux;
    const py = meanY + t * uy;
    const rx = p.x - px;
    const ry = p.y - py;
    projected.push({ id: p.id, x: p.x, y: p.y, px, py, t });
    sumT += t;
    residualSqSum += rx * rx + ry * ry;
    totalSqSum += dx * dx + dy * dy;
  }

  const meanT = sumT / n;
  let varSum = 0;
  for (const item of projected) {
    const dt = item.t - meanT;
    varSum += dt * dt;
  }
  const projectedVariance = varSum / n;
  const totalVariance = totalSqSum / n;
  const explainedRatio =
    totalVariance > 0 ? Math.min(1, projectedVariance / totalVariance) : 0;

  return {
    angleDeg: safeAngle,
    unit: { x: ux, y: uy },
    projected,
    projectedVariance,
    totalVariance,
    explainedRatio,
    reconstructionMse: residualSqSum / n,
  };
}
