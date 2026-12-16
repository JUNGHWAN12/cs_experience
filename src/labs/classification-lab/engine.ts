import {
  CLASSIFICATION_SCORE_DATASETS,
  ML_CLASSIFICATION_DATASETS,
  type ClassificationScoreDataset,
  type ClassificationScoreSample,
  type MlClassPoint,
  type MlClassificationDataset,
} from '../../content/datasets';

export type ClassificationPresetId = 'decision-boundaries' | 'confusion-metrics';
export type ClassifierModelId = 'knn' | 'tree' | 'logistic';
export type BoundaryDatasetId =
  | 'linear-sep'
  | 'moons-nonlinear'
  | 'overlap-noise';
export type ScoreDatasetId = 'imbalanced-screening' | 'balanced-spam';
export type TreeFeature = 'x' | 'y';

export const LAB_TITLE = '분류 & 성능 평가 랩';

export const PRESET_LABELS: Readonly<Record<ClassificationPresetId, string>> = {
  'decision-boundaries': 'k-NN · 결정 트리 · 로지스틱 경계',
  'confusion-metrics': '혼동 행렬 · 정밀도 · 재현율 · F1',
};

export const MODEL_LABELS: Readonly<Record<ClassifierModelId, string>> = {
  knn: 'k-NN (k-최근접 이웃)',
  tree: '결정 트리 (CART)',
  logistic: '로지스틱 회귀',
};

export const MIN_K = 1;
export const MAX_K = 15;
export const MIN_TREE_DEPTH = 1;
export const MAX_TREE_DEPTH = 5;
export const MAX_ADDED_POINTS = 20;
export const MIN_THRESHOLD = 0.05;
export const MAX_THRESHOLD = 0.95;
export const THRESHOLD_STEP = 0.05;
export const DEFAULT_GRID_RES = 44;

export interface DecisionBoundariesParams {
  model: ClassifierModelId;
  k: number;
  maxDepth: number;
  datasetId: BoundaryDatasetId;
}

export interface ConfusionMetricsParams {
  threshold: number;
  scoreDataset: ScoreDatasetId;
}

export interface ClassPrediction {
  label: 0 | 1;
  prob1: number;
}

export interface ConfusionCounts {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

export interface ClassifierEvaluation {
  correct: number;
  total: number;
  accuracy: number | null;
  confusion: ConfusionCounts;
}

export interface TreeLeafNode {
  kind: 'leaf';
  depth: number;
  prediction: 0 | 1;
  prob1: number;
  count: number;
  count0: number;
  count1: number;
  gini: number;
}

export interface TreeSplitNode {
  kind: 'split';
  depth: number;
  feature: TreeFeature;
  threshold: number;
  gini: number;
  weightedChildGini: number;
  giniGain: number;
  count: number;
  count0: number;
  count1: number;
  prediction: 0 | 1;
  prob1: number;
  left: TreeNode;
  right: TreeNode;
}

export type TreeNode = TreeLeafNode | TreeSplitNode;

export interface LogisticModel {
  w1: number;
  w2: number;
  bias: number;
  meanX: number;
  meanY: number;
  stdX: number;
  stdY: number;
  epochs: number;
  learningRate: number;
  finalLoss: number;
  predictProb: (x: number, y: number) => number;
  predictLabel: (x: number, y: number) => 0 | 1;
}

export interface ConfusionMetricsResult extends ConfusionCounts {
  threshold: number;
  total: number;
  actualPositive: number;
  actualNegative: number;
  predictedPositive: number;
  predictedNegative: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  fpr: number | null;
}

export interface ThresholdCurvePoint extends ConfusionCounts {
  threshold: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  fpr: number | null;
}

export interface ThresholdCurveResult {
  points: ThresholdCurvePoint[];
  rocPoints: { threshold: number; fpr: number; tpr: number }[];
  prPoints: { threshold: number; recall: number; precision: number }[];
  aucRoc: number | null;
}

export interface SiblingClassifierInfo {
  id: string;
  name: string;
  coreIdea: string;
  boundaryShape: string;
  strength: string;
}

export const SIBLING_CLASSIFIERS: readonly SiblingClassifierInfo[] = [
  {
    id: 'naive-bayes',
    name: '나이브 베이즈 (Naive Bayes)',
    coreIdea:
      '베이즈 정리로 각 클래스의 조건부 확률 P(클래스 | 특성)을 계산해 가장 높은 확률의 클래스로 분류합니다. 모든 특성이 서로 독립이라고 가정합니다.',
    boundaryShape: '선형 또는 부드러운 2차 곡선 경계',
    strength:
      '계산이 매우 빠르고 적은 데이터에서도 안정적이며, 스팸 메일·문서 분류 같은 텍스트 문제에 널리 쓰입니다.',
  },
  {
    id: 'svm',
    name: '서포트 벡터 머신 (SVM)',
    coreIdea:
      '두 클래스를 나누는 경계 가운데 가장 가까운 데이터 점(서포트 벡터)까지의 여백(마진)을 최대화하는 초평면을 찾습니다.',
    boundaryShape: '선형 초평면 (커널 기법 적용 시 비선형 곡선)',
    strength:
      '고차원 데이터와 경계 여백 확보에 강하며, 과적합에 비교적 덜 민감합니다.',
  },
  {
    id: 'random-forest',
    name: '랜덤 포레스트 (Random Forest)',
    coreIdea:
      '표본과 특성을 무작위로 추출해 서로 다른 결정 트리를 여러 개 학습시킨 뒤, 다수결 투표로 최종 클래스를 결정하는 앙상블 기법입니다.',
    boundaryShape: '여러 축 평행 경계가 평균화된 안정적 계단형 경계',
    strength:
      '단일 결정 트리에서 깊은 깊이로 인해 발생하는 과적합을 효과적으로 완화하고 예측 정확도를 높입니다.',
  },
];

export const DEFAULT_DECISION_BOUNDARIES_PARAMS: Readonly<DecisionBoundariesParams> =
  {
    model: 'logistic',
    k: 3,
    maxDepth: 2,
    datasetId: 'moons-nonlinear',
  };

export const DEFAULT_CONFUSION_METRICS_PARAMS: Readonly<ConfusionMetricsParams> =
  {
    threshold: 0.5,
    scoreDataset: 'imbalanced-screening',
  };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getOwnField(raw: unknown, key: string): unknown {
  if (!isPlainRecord(raw)) {
    return undefined;
  }
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function clampNumber(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

export function clampInt(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(raw)));
}

/**
 * Clamps k into [1, 15] and snaps any even input deterministically to an odd integer.
 */
export function normalizeOddK(raw: unknown, fallback = 3): number {
  const clamped = clampInt(raw, MIN_K, MAX_K, fallback);
  if (clamped % 2 === 1) {
    return clamped;
  }
  return clamped >= MAX_K ? MAX_K : clamped + 1;
}

export function normalizeThreshold(raw: unknown, fallback = 0.5): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  const clamped = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, raw));
  const snapped = Math.round(clamped / THRESHOLD_STEP) * THRESHOLD_STEP;
  return Number(
    Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, snapped)).toFixed(2),
  );
}

function isClassifierModelId(value: unknown): value is ClassifierModelId {
  return value === 'knn' || value === 'tree' || value === 'logistic';
}

function isBoundaryDatasetId(value: unknown): value is BoundaryDatasetId {
  return (
    value === 'linear-sep' ||
    value === 'moons-nonlinear' ||
    value === 'overlap-noise'
  );
}

function isScoreDatasetId(value: unknown): value is ScoreDatasetId {
  return value === 'imbalanced-screening' || value === 'balanced-spam';
}

export function parseDecisionBoundariesParams(
  raw: unknown,
): DecisionBoundariesParams {
  const rawModel = getOwnField(raw, 'model');
  const rawK = getOwnField(raw, 'k');
  const rawMaxDepth = getOwnField(raw, 'maxDepth');
  const rawDatasetId = getOwnField(raw, 'datasetId');

  return {
    model: isClassifierModelId(rawModel)
      ? rawModel
      : DEFAULT_DECISION_BOUNDARIES_PARAMS.model,
    k: normalizeOddK(rawK, DEFAULT_DECISION_BOUNDARIES_PARAMS.k),
    maxDepth: clampInt(
      rawMaxDepth,
      MIN_TREE_DEPTH,
      MAX_TREE_DEPTH,
      DEFAULT_DECISION_BOUNDARIES_PARAMS.maxDepth,
    ),
    datasetId: isBoundaryDatasetId(rawDatasetId)
      ? rawDatasetId
      : DEFAULT_DECISION_BOUNDARIES_PARAMS.datasetId,
  };
}

export function parseConfusionMetricsParams(
  raw: unknown,
): ConfusionMetricsParams {
  const rawThreshold = getOwnField(raw, 'threshold');
  const rawScoreDataset = getOwnField(raw, 'scoreDataset');

  return {
    threshold: normalizeThreshold(
      rawThreshold,
      DEFAULT_CONFUSION_METRICS_PARAMS.threshold,
    ),
    scoreDataset: isScoreDatasetId(rawScoreDataset)
      ? rawScoreDataset
      : DEFAULT_CONFUSION_METRICS_PARAMS.scoreDataset,
  };
}

export function getBoundaryDataset(
  datasetId: BoundaryDatasetId,
): MlClassificationDataset {
  return (
    ML_CLASSIFICATION_DATASETS.find((d) => d.id === datasetId) ??
    ML_CLASSIFICATION_DATASETS[0]
  );
}

export function getScoreDataset(
  datasetId: ScoreDatasetId,
): ClassificationScoreDataset {
  return (
    CLASSIFICATION_SCORE_DATASETS.find((d) => d.id === datasetId) ??
    CLASSIFICATION_SCORE_DATASETS[0]
  );
}

// =========================================================================
// 1. k-Nearest Neighbors (k-NN)
// =========================================================================

interface NeighborEntry {
  distSq: number;
  label: 0 | 1;
  index: number;
}

function isNeighborBefore(a: NeighborEntry, b: NeighborEntry): boolean {
  if (a.distSq !== b.distSq) {
    return a.distSq < b.distSq;
  }
  if (a.label !== b.label) {
    return a.label < b.label;
  }
  return a.index < b.index;
}

/**
 * Predicts class label and class-1 vote ratio using Euclidean k-NN.
 * Never mutates input points. Ties break by closer summed distance, then label 0.
 */
export function predictKnn(
  points: readonly MlClassPoint[],
  x: number,
  y: number,
  k: number,
): ClassPrediction {
  const n = points.length;
  if (n === 0) {
    return { label: 0, prob1: 0 };
  }

  const effectiveK = Math.min(
    n,
    Math.max(1, Number.isFinite(k) ? Math.round(k) : 1),
  );
  const top: NeighborEntry[] = [];

  for (let i = 0; i < n; i += 1) {
    const pt = points[i];
    const dx = pt.x - x;
    const dy = pt.y - y;
    const entry: NeighborEntry = {
      distSq: dx * dx + dy * dy,
      label: pt.label,
      index: i,
    };

    if (
      top.length === effectiveK &&
      !isNeighborBefore(entry, top[top.length - 1])
    ) {
      continue;
    }

    let pos = top.length;
    if (pos < effectiveK) {
      top.push(entry);
    } else {
      pos = effectiveK - 1;
      top[pos] = entry;
    }
    while (pos > 0 && isNeighborBefore(top[pos], top[pos - 1])) {
      const tmp = top[pos - 1];
      top[pos - 1] = top[pos];
      top[pos] = tmp;
      pos -= 1;
    }
  }

  let votes1 = 0;
  let distSum0 = 0;
  let distSum1 = 0;
  for (let i = 0; i < top.length; i += 1) {
    const d = Math.sqrt(top[i].distSq);
    if (top[i].label === 1) {
      votes1 += 1;
      distSum1 += d;
    } else {
      distSum0 += d;
    }
  }

  const votes0 = top.length - votes1;
  const prob1 = votes1 / top.length;

  if (votes1 > votes0) {
    return { label: 1, prob1 };
  }
  if (votes0 > votes1) {
    return { label: 0, prob1 };
  }
  // Exact vote tie (when effectiveK is even): closer distance wins, then label 0
  if (distSum1 < distSum0 - 1e-12) {
    return { label: 1, prob1 };
  }
  return { label: 0, prob1 };
}

// =========================================================================
// 2. Decision Tree (CART, axis-aligned binary splits minimizing Gini)
// =========================================================================

export function computeGini(count0: number, count1: number): number {
  const total = count0 + count1;
  if (total <= 0) {
    return 0;
  }
  const p0 = count0 / total;
  const p1 = count1 / total;
  return Math.max(0, 1 - p0 * p0 - p1 * p1);
}

function buildTreeNode(
  subset: readonly MlClassPoint[],
  depth: number,
  maxDepth: number,
): TreeNode {
  const count = subset.length;
  let count1 = 0;
  for (let i = 0; i < count; i += 1) {
    if (subset[i].label === 1) {
      count1 += 1;
    }
  }
  const count0 = count - count1;
  const prediction: 0 | 1 = count1 > count0 ? 1 : 0;
  const prob1 = count === 0 ? 0 : count1 / count;
  const gini = computeGini(count0, count1);

  if (count < 2 || depth >= maxDepth || gini <= 1e-12) {
    return {
      kind: 'leaf',
      depth,
      prediction,
      prob1,
      count,
      count0,
      count1,
      gini,
    };
  }

  let bestFeature: TreeFeature | null = null;
  let bestThreshold = 0;
  let bestWeightedGini = gini;

  const features: readonly TreeFeature[] = ['x', 'y'];
  for (const feature of features) {
    const vals = subset.map((p) => p[feature]).sort((a, b) => a - b);

    for (let i = 0; i < vals.length - 1; i += 1) {
      if (vals[i + 1] - vals[i] <= 1e-12) {
        continue;
      }
      const threshold = (vals[i] + vals[i + 1]) / 2;
      let left0 = 0;
      let left1 = 0;
      for (let j = 0; j < count; j += 1) {
        const pt = subset[j];
        if (pt[feature] <= threshold) {
          if (pt.label === 1) {
            left1 += 1;
          } else {
            left0 += 1;
          }
        }
      }
      const leftN = left0 + left1;
      const rightN = count - leftN;
      if (leftN === 0 || rightN === 0) {
        continue;
      }
      const right0 = count0 - left0;
      const right1 = count1 - left1;
      const weighted =
        (leftN / count) * computeGini(left0, left1) +
        (rightN / count) * computeGini(right0, right1);

      if (weighted < bestWeightedGini - 1e-12) {
        bestWeightedGini = weighted;
        bestFeature = feature;
        bestThreshold = threshold;
      }
    }
  }

  if (bestFeature === null) {
    return {
      kind: 'leaf',
      depth,
      prediction,
      prob1,
      count,
      count0,
      count1,
      gini,
    };
  }

  const leftPoints: MlClassPoint[] = [];
  const rightPoints: MlClassPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const pt = subset[i];
    if (pt[bestFeature] <= bestThreshold) {
      leftPoints.push(pt);
    } else {
      rightPoints.push(pt);
    }
  }

  const giniGain = Math.max(0, gini - bestWeightedGini);

  return {
    kind: 'split',
    depth,
    feature: bestFeature,
    threshold: bestThreshold,
    gini,
    weightedChildGini: bestWeightedGini,
    giniGain,
    count,
    count0,
    count1,
    prediction,
    prob1,
    left: buildTreeNode(leftPoints, depth + 1, maxDepth),
    right: buildTreeNode(rightPoints, depth + 1, maxDepth),
  };
}

export function trainDecisionTree(
  points: readonly MlClassPoint[],
  maxDepth: number,
): TreeNode {
  const depthLimit = clampInt(maxDepth, 0, MAX_TREE_DEPTH, 2);
  return buildTreeNode(points, 0, depthLimit);
}

export function predictTree(
  root: TreeNode,
  x: number,
  y: number,
): ClassPrediction {
  let curr: TreeNode = root;
  while (curr.kind === 'split') {
    const val = curr.feature === 'x' ? x : y;
    curr = val <= curr.threshold ? curr.left : curr.right;
  }
  return { label: curr.prediction, prob1: curr.prob1 };
}

export function formatTreeRules(
  root: TreeNode,
  class0Label = '클래스 0',
  class1Label = '클래스 1',
): string[] {
  const lines: string[] = [];

  function walk(node: TreeNode, prefix: string, branchTag: string): void {
    const labelText = node.prediction === 1 ? class1Label : class0Label;
    if (node.kind === 'leaf') {
      const majCount = node.prediction === 1 ? node.count1 : node.count0;
      lines.push(
        `${prefix}${branchTag}리프 → ${labelText} (${majCount}/${node.count}, 지니 ${node.gini.toFixed(3)})`,
      );
      return;
    }

    const featName = node.feature === 'x' ? 'x₁' : 'x₂';
    lines.push(
      `${prefix}${branchTag}${featName} <= ${node.threshold.toFixed(2)} | 지니 ${node.gini.toFixed(3)} → ${node.weightedChildGini.toFixed(3)} (감소 Δ${node.giniGain.toFixed(3)}, n=${node.count})`,
    );
    const childPrefix = branchTag ? `${prefix}  ` : '';
    walk(node.left, childPrefix, '├─ [예] ');
    walk(node.right, childPrefix, '└─ [아니오] ');
  }

  walk(root, '', '');
  return lines;
}

export function getTreeStats(root: TreeNode): {
  leaves: number;
  splits: number;
  actualDepth: number;
} {
  if (root.kind === 'leaf') {
    return { leaves: 1, splits: 0, actualDepth: root.depth };
  }
  const left = getTreeStats(root.left);
  const right = getTreeStats(root.right);
  return {
    leaves: left.leaves + right.leaves,
    splits: 1 + left.splits + right.splits,
    actualDepth: Math.max(left.actualDepth, right.actualDepth),
  };
}

// =========================================================================
// 3. Logistic Regression (deterministic batch GD with L2 regularization)
// =========================================================================

export function sigmoid(z: number): number {
  if (Number.isNaN(z)) {
    return 0.5;
  }
  const clamped = Math.min(30, Math.max(-30, z));
  return 1 / (1 + Math.exp(-clamped));
}

export function trainLogisticRegression(
  points: readonly MlClassPoint[],
  epochs = 250,
  lr = 2.0,
): LogisticModel {
  const n = points.length;
  const safeEpochs = clampInt(epochs, 1, 2000, 250);
  const safeLr = Number.isFinite(lr) && lr > 0 ? Math.min(20, lr) : 2.0;

  if (n === 0) {
    const predictProb = () => 0.5;
    return {
      w1: 0,
      w2: 0,
      bias: 0,
      meanX: 0,
      meanY: 0,
      stdX: 1,
      stdY: 1,
      epochs: safeEpochs,
      learningRate: safeLr,
      finalLoss: 0,
      predictProb,
      predictLabel: () => 0,
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += points[i].x;
    sumY += points[i].y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = points[i].x - meanX;
    const dy = points[i].y - meanY;
    varX += dx * dx;
    varY += dy * dy;
  }
  const rawStdX = Math.sqrt(varX / n);
  const rawStdY = Math.sqrt(varY / n);
  const stdX = rawStdX > 1e-8 ? rawStdX : 1;
  const stdY = rawStdY > 1e-8 ? rawStdY : 1;

  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    xs[i] = (points[i].x - meanX) / stdX;
    ys[i] = (points[i].y - meanY) / stdY;
  }

  const l2 = 1e-3;
  let sw1 = 0;
  let sw2 = 0;
  let sb = 0;

  for (let ep = 0; ep < safeEpochs; ep += 1) {
    let gw1 = 0;
    let gw2 = 0;
    let gb = 0;
    for (let i = 0; i < n; i += 1) {
      const p = sigmoid(sw1 * xs[i] + sw2 * ys[i] + sb);
      const err = p - points[i].label;
      gw1 += err * xs[i];
      gw2 += err * ys[i];
      gb += err;
    }
    sw1 -= safeLr * (gw1 / n + l2 * sw1);
    sw2 -= safeLr * (gw2 / n + l2 * sw2);
    sb -= safeLr * (gb / n);
  }

  const w1 = sw1 / stdX;
  const w2 = sw2 / stdY;
  const bias = sb - (sw1 * meanX) / stdX - (sw2 * meanY) / stdY;

  const predictProb = (x: number, y: number): number =>
    sigmoid(w1 * x + w2 * y + bias);
  const predictLabel = (x: number, y: number): 0 | 1 =>
    predictProb(x, y) >= 0.5 ? 1 : 0;

  let lossSum = 0;
  for (let i = 0; i < n; i += 1) {
    const p = Math.min(1 - 1e-12, Math.max(1e-12, predictProb(points[i].x, points[i].y)));
    lossSum +=
      points[i].label === 1 ? -Math.log(p) : -Math.log(1 - p);
  }

  return {
    w1,
    w2,
    bias,
    meanX,
    meanY,
    stdX,
    stdY,
    epochs: safeEpochs,
    learningRate: safeLr,
    finalLoss: lossSum / n,
    predictProb,
    predictLabel,
  };
}

// =========================================================================
// 4. Classifier Evaluation & Boundary Grid
// =========================================================================

export function evaluateClassifierAccuracy(
  points: readonly MlClassPoint[],
  predictLabel: (x: number, y: number) => 0 | 1,
): ClassifierEvaluation {
  const total = points.length;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (let i = 0; i < total; i += 1) {
    const pt = points[i];
    const pred = predictLabel(pt.x, pt.y);
    if (pt.label === 1 && pred === 1) tp += 1;
    else if (pt.label === 0 && pred === 1) fp += 1;
    else if (pt.label === 1 && pred === 0) fn += 1;
    else tn += 1;
  }

  const correct = tp + tn;
  return {
    correct,
    total,
    accuracy: total === 0 ? null : correct / total,
    confusion: { tp, fp, fn, tn },
  };
}

/**
 * Evaluates class-1 probability across a gridRes x gridRes lattice over [0, 1] x [0, 1].
 * Row 0 corresponds to top (y near 1), row (gridRes - 1) to bottom (y near 0).
 */
export function computeBoundaryGrid(
  points: readonly MlClassPoint[],
  params: Pick<DecisionBoundariesParams, 'model' | 'k' | 'maxDepth'>,
  gridRes = DEFAULT_GRID_RES,
  precomputed?: { tree?: TreeNode; logistic?: LogisticModel },
): Float32Array {
  const res = clampInt(gridRes, 4, 120, DEFAULT_GRID_RES);
  const grid = new Float32Array(res * res);

  if (points.length === 0) {
    return grid;
  }

  const safeK = Math.min(
    points.length,
    Math.max(1, Number.isFinite(params.k) ? Math.round(params.k) : 3),
  );
  const tree =
    params.model === 'tree'
      ? (precomputed?.tree ?? trainDecisionTree(points, params.maxDepth))
      : null;
  const logistic =
    params.model === 'logistic'
      ? (precomputed?.logistic ?? trainLogisticRegression(points))
      : null;

  for (let row = 0; row < res; row += 1) {
    const y = 1 - (row + 0.5) / res;
    const rowOffset = row * res;
    for (let col = 0; col < res; col += 1) {
      const x = (col + 0.5) / res;
      if (params.model === 'knn') {
        grid[rowOffset + col] = predictKnn(points, x, y, safeK).prob1;
      } else if (tree !== null) {
        grid[rowOffset + col] = predictTree(tree, x, y).prob1;
      } else if (logistic !== null) {
        grid[rowOffset + col] = logistic.predictProb(x, y);
      }
    }
  }

  return grid;
}

// =========================================================================
// 5. Confusion Matrix & Threshold Curves (strict null zero-denominator guards)
// =========================================================================

export function computeConfusionMetrics(
  samples: readonly ClassificationScoreSample[],
  threshold: number,
): ConfusionMetricsResult {
  const safeThreshold = Number.isFinite(threshold) ? threshold : 0.5;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const pred: 0 | 1 = sample.prob >= safeThreshold ? 1 : 0;
    if (sample.actual === 1 && pred === 1) tp += 1;
    else if (sample.actual === 0 && pred === 1) fp += 1;
    else if (sample.actual === 1 && pred === 0) fn += 1;
    else tn += 1;
  }

  const total = tp + fp + fn + tn;
  const actualPositive = tp + fn;
  const actualNegative = fp + tn;
  const predictedPositive = tp + fp;
  const predictedNegative = fn + tn;

  const accuracy = total === 0 ? null : (tp + tn) / total;
  const precision = predictedPositive === 0 ? null : tp / predictedPositive;
  const recall = actualPositive === 0 ? null : tp / actualPositive;
  const f1 =
    precision === null || recall === null || precision + recall === 0
      ? null
      : (2 * precision * recall) / (precision + recall);
  const fpr = actualNegative === 0 ? null : fp / actualNegative;

  return {
    threshold: safeThreshold,
    tp,
    fp,
    fn,
    tn,
    total,
    actualPositive,
    actualNegative,
    predictedPositive,
    predictedNegative,
    accuracy,
    precision,
    recall,
    f1,
    fpr,
  };
}

export function buildThresholdCurve(
  samples: readonly ClassificationScoreSample[],
): ThresholdCurveResult {
  const points: ThresholdCurvePoint[] = [];

  for (let i = 0; i <= 20; i += 1) {
    const threshold = Number((i * 0.05).toFixed(2));
    const m = computeConfusionMetrics(samples, threshold);
    points.push({
      threshold,
      tp: m.tp,
      fp: m.fp,
      fn: m.fn,
      tn: m.tn,
      accuracy: m.accuracy,
      precision: m.precision,
      recall: m.recall,
      f1: m.f1,
      fpr: m.fpr,
    });
  }

  const rocPoints: { threshold: number; fpr: number; tpr: number }[] = [];
  const prPoints: { threshold: number; recall: number; precision: number }[] =
    [];

  // Walk from threshold 1.00 down to 0.00 so FPR and recall progress left-to-right
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const pt = points[i];
    if (pt.fpr !== null && pt.recall !== null) {
      rocPoints.push({ threshold: pt.threshold, fpr: pt.fpr, tpr: pt.recall });
    }
    if (pt.precision !== null && pt.recall !== null) {
      prPoints.push({
        threshold: pt.threshold,
        recall: pt.recall,
        precision: pt.precision,
      });
    }
  }

  let aucRoc: number | null = null;
  if (rocPoints.length > 0) {
    const anchored = [...rocPoints];
    if (anchored[0].fpr > 0 || anchored[0].tpr > 0) {
      anchored.unshift({ threshold: 1, fpr: 0, tpr: 0 });
    }
    const tail = anchored[anchored.length - 1];
    if (tail.fpr < 1 || tail.tpr < 1) {
      anchored.push({ threshold: 0, fpr: 1, tpr: 1 });
    }
    anchored.sort((a, b) => (a.fpr !== b.fpr ? a.fpr - b.fpr : a.tpr - b.tpr));

    let area = 0;
    for (let i = 1; i < anchored.length; i += 1) {
      const df = anchored[i].fpr - anchored[i - 1].fpr;
      area += (df * (anchored[i].tpr + anchored[i - 1].tpr)) / 2;
    }
    aucRoc = Math.min(1, Math.max(0, area));
  }

  return { points, rocPoints, prPoints, aucRoc };
}

export function formatPercent(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return '정의 불가 (0/0)';
  }
  return `${(value * 100).toFixed(digits)}%`;
}
