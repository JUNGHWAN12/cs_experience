import {
  ML_REGRESSION_DATASETS,
  type MlRegressionDataset,
  type MlRegressionPoint,
} from '../../content/datasets';
import { createSeededRng } from '../../lib/prng';

export type RegressionPresetId =
  | 'stat-vs-ml-regression'
  | 'gradient-descent-poly';

export type RegressionDatasetId = 'study-score' | 'temp-power' | 'ad-visits';

export type GdPolySubMode = 'gd' | 'poly';

export type GdStepStatus =
  | 'converging'
  | 'converged'
  | 'oscillating'
  | 'diverged';

export type FitClassification = 'underfit' | 'good' | 'overfit';

export const MIN_TEST_RATIO = 0.15;
export const MAX_TEST_RATIO = 0.45;
export const STEP_TEST_RATIO = 0.05;

export const MIN_RIDGE_LAMBDA = 0;
export const MAX_RIDGE_LAMBDA = 10;
export const STEP_RIDGE_LAMBDA = 0.5;

export const MIN_POLY_DEGREE = 1;
export const MAX_POLY_DEGREE = 9;

export const MIN_LEARNING_RATE = 0.01;
export const MAX_LEARNING_RATE = 1.15;
export const DEFAULT_GD_MAX_STEPS = 40;

const LASSO_PENALTY_FACTOR = 0.6;
const GD_MAX_ABS_W = 1e4;
const GD_MAX_LOSS = 1e8;

export interface StatVsMlParams {
  testRatio: number;
  datasetId: RegressionDatasetId;
  ridgeLambda: number;
}

export const DEFAULT_STAT_VS_ML_PARAMS: Readonly<StatVsMlParams> = {
  testRatio: 0.25,
  datasetId: 'study-score',
  ridgeLambda: 0,
};

export interface GdPolyParams {
  degree: number;
  learningRate: number;
  subMode: GdPolySubMode;
  datasetId: RegressionDatasetId;
  testRatio: number;
}

export const DEFAULT_GD_POLY_PARAMS: Readonly<GdPolyParams> = {
  degree: 3,
  learningRate: 0.05,
  subMode: 'gd',
  datasetId: 'temp-power',
  testRatio: 0.25,
};

export interface RegressionMetrics {
  mae: number;
  mse: number;
  rmse: number;
  r2: number;
}

export interface LinearOlsResult extends RegressionMetrics {
  slope: number;
  intercept: number;
  meanX: number;
  meanY: number;
  predict: (x: number) => number;
  residuals: number[];
  residualStd: number;
}

export interface LinearTStatApprox {
  df: number;
  seSlope: number;
  tStatAbs: number;
  exactFit: boolean;
  note: string;
}

export interface TrainTestSplit {
  train: MlRegressionPoint[];
  test: MlRegressionPoint[];
  testRatioUsed: number;
}

export interface RegularizedComparison {
  lambda: number;
  olsStd: number;
  ridgeStd: number;
  lassoStd: number;
  olsSlope: number;
  ridgeSlope: number;
  lassoSlope: number;
  olsIntercept: number;
  ridgeIntercept: number;
  lassoIntercept: number;
  olsRmse: number;
  ridgeRmse: number;
  lassoRmse: number;
  lassoZeroed: boolean;
  lassoZeroThreshold: number;
}

export interface GradientDescentStep {
  step: number;
  w: number;
  slopeOrig: number;
  b: number;
  grad: number;
  loss: number;
  lossOrigMse: number;
  status: GdStepStatus;
}

export interface GradientDescentTrace {
  learningRate: number;
  wStar: number;
  minLoss: number;
  meanX: number;
  stdX: number;
  meanY: number;
  stdY: number;
  olsSlope: number;
  olsIntercept: number;
  steps: GradientDescentStep[];
  diverged: boolean;
  converged: boolean;
  oscillating: boolean;
  overflowStopped: boolean;
  lossAt: (w: number) => number;
}

export interface PolynomialFitResult {
  degree: number;
  coeffs: number[];
  mid: number;
  halfRange: number;
  predict: (x: number) => number;
  metrics: RegressionMetrics;
}

export interface DegreeErrorPoint {
  degree: number;
  trainRmse: number;
  testRmse: number;
  trainR2: number;
  testR2: number;
  classification: FitClassification;
}

export interface DegreeErrorCurveResult {
  points: DegreeErrorPoint[];
  bestDegree: number;
  minTestRmse: number;
}

export interface ResidualPatternNote {
  curved: boolean;
  edgeMean: number;
  centerMean: number;
  summary: string;
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getOwn(raw: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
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
  return Math.min(max, Math.max(min, Math.round(value)));
}

function roundToDecimals(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return normalizeZero(Math.round(value * factor) / factor);
}

export function snapTestRatio(value: unknown, fallback = 0.25): number {
  const clamped = clampNumber(value, MIN_TEST_RATIO, MAX_TEST_RATIO, fallback);
  const snapped = Math.round(clamped / STEP_TEST_RATIO) * STEP_TEST_RATIO;
  return roundToDecimals(
    Math.min(MAX_TEST_RATIO, Math.max(MIN_TEST_RATIO, snapped)),
    2,
  );
}

export function snapRidgeLambda(value: unknown, fallback = 0): number {
  const clamped = clampNumber(
    value,
    MIN_RIDGE_LAMBDA,
    MAX_RIDGE_LAMBDA,
    fallback,
  );
  const snapped = Math.round(clamped / STEP_RIDGE_LAMBDA) * STEP_RIDGE_LAMBDA;
  return roundToDecimals(
    Math.min(MAX_RIDGE_LAMBDA, Math.max(MIN_RIDGE_LAMBDA, snapped)),
    1,
  );
}

export function snapLearningRate(value: unknown, fallback = 0.05): number {
  const clamped = clampNumber(
    value,
    MIN_LEARNING_RATE,
    MAX_LEARNING_RATE,
    fallback,
  );
  return roundToDecimals(clamped, 2);
}

export function isRegressionDatasetId(
  value: unknown,
): value is RegressionDatasetId {
  return (
    value === 'study-score' || value === 'temp-power' || value === 'ad-visits'
  );
}

export function getRegressionDataset(
  id: RegressionDatasetId,
): MlRegressionDataset {
  const found = ML_REGRESSION_DATASETS.find((dataset) => dataset.id === id);
  return found ?? ML_REGRESSION_DATASETS[0];
}

export function computeNextSeed(currentSeed: number): number {
  const safe = Number.isFinite(currentSeed) ? currentSeed >>> 0 : 1;
  const candidate = (Math.imul(safe, 1664525) + 1013904223) >>> 0;
  const compact = (candidate % 99991) + 1;
  return compact === safe ? (compact % 99991) + 1 : compact;
}

export function parseStatVsMlParams(raw: unknown): StatVsMlParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_STAT_VS_ML_PARAMS };
  }
  const rawDataset = getOwn(raw, 'datasetId');
  return {
    testRatio: snapTestRatio(
      getOwn(raw, 'testRatio'),
      DEFAULT_STAT_VS_ML_PARAMS.testRatio,
    ),
    datasetId: isRegressionDatasetId(rawDataset)
      ? rawDataset
      : DEFAULT_STAT_VS_ML_PARAMS.datasetId,
    ridgeLambda: snapRidgeLambda(
      getOwn(raw, 'ridgeLambda'),
      DEFAULT_STAT_VS_ML_PARAMS.ridgeLambda,
    ),
  };
}

export function parseGdPolyParams(raw: unknown): GdPolyParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_GD_POLY_PARAMS };
  }
  const rawSubMode = getOwn(raw, 'subMode');
  const rawDataset = getOwn(raw, 'datasetId');
  return {
    degree: clampInt(
      getOwn(raw, 'degree'),
      MIN_POLY_DEGREE,
      MAX_POLY_DEGREE,
      DEFAULT_GD_POLY_PARAMS.degree,
    ),
    learningRate: snapLearningRate(
      getOwn(raw, 'learningRate'),
      DEFAULT_GD_POLY_PARAMS.learningRate,
    ),
    subMode:
      rawSubMode === 'poly' || rawSubMode === 'gd'
        ? rawSubMode
        : DEFAULT_GD_POLY_PARAMS.subMode,
    datasetId: isRegressionDatasetId(rawDataset)
      ? rawDataset
      : DEFAULT_GD_POLY_PARAMS.datasetId,
    testRatio: snapTestRatio(
      getOwn(raw, 'testRatio'),
      DEFAULT_GD_POLY_PARAMS.testRatio,
    ),
  };
}

export function evaluateRegressionMetrics(
  actuals: readonly number[],
  preds: readonly number[],
): RegressionMetrics {
  const n = Math.min(actuals.length, preds.length);
  if (n === 0) {
    return { mae: 0, mse: 0, rmse: 0, r2: 0 };
  }

  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumY += actuals[i];
  }
  const meanY = sumY / n;

  let sumAbs = 0;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i += 1) {
    const err = actuals[i] - preds[i];
    sumAbs += Math.abs(err);
    ssRes += err * err;
    const dev = actuals[i] - meanY;
    ssTot += dev * dev;
  }

  const mae = Number.isFinite(sumAbs / n) ? normalizeZero(sumAbs / n) : 0;
  const mse = Number.isFinite(ssRes / n) ? normalizeZero(ssRes / n) : 0;
  const rmse = Number.isFinite(Math.sqrt(mse))
    ? normalizeZero(Math.sqrt(mse))
    : 0;
  const r2 =
    ssTot <= 1e-12 || !Number.isFinite(ssRes / ssTot)
      ? 0
      : normalizeZero(1 - ssRes / ssTot);

  return { mae, mse, rmse, r2 };
}

export function fitLinearOls(
  points: readonly MlRegressionPoint[],
): LinearOlsResult {
  const n = points.length;
  if (n === 0) {
    return {
      slope: 0,
      intercept: 0,
      meanX: 0,
      meanY: 0,
      predict: () => 0,
      mae: 0,
      mse: 0,
      rmse: 0,
      r2: 0,
      residuals: [],
      residualStd: 0,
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

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = points[i].x - meanX;
    const dy = points[i].y - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  const slope =
    sxx <= 1e-12 || syy <= 1e-12 ? 0 : normalizeZero(sxy / sxx);
  const intercept = normalizeZero(meanY - slope * meanX);
  const predict = (x: number): number => slope * x + intercept;

  const actuals: number[] = new Array(n);
  const preds: number[] = new Array(n);
  const residuals: number[] = new Array(n);
  let ssRes = 0;
  for (let i = 0; i < n; i += 1) {
    const y = points[i].y;
    const yHat = predict(points[i].x);
    const res = y - yHat;
    actuals[i] = y;
    preds[i] = yHat;
    residuals[i] = normalizeZero(res);
    ssRes += res * res;
  }

  const metrics = evaluateRegressionMetrics(actuals, preds);
  const residualStd =
    n > 2
      ? normalizeZero(Math.sqrt(ssRes / (n - 2)))
      : metrics.rmse;

  return {
    slope,
    intercept,
    meanX,
    meanY,
    predict,
    ...metrics,
    residuals,
    residualStd,
  };
}

export function computeLinearTStatApprox(
  points: readonly MlRegressionPoint[],
  ols: LinearOlsResult,
): LinearTStatApprox {
  const n = points.length;
  const df = Math.max(0, n - 2);
  let sxx = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = points[i].x - ols.meanX;
    sxx += dx * dx;
  }

  if (df === 0 || sxx <= 1e-12) {
    return {
      df,
      seSlope: 0,
      tStatAbs: 0,
      exactFit: false,
      note: '표본이 부족하거나 x의 분산이 0이어서 기울기 오차를 계산할 수 없습니다.',
    };
  }

  const seSlope = normalizeZero(ols.residualStd / Math.sqrt(sxx));
  if (seSlope <= 1e-12) {
    if (Math.abs(ols.slope) <= 1e-12) {
      return {
        df,
        seSlope: 0,
        tStatAbs: 0,
        exactFit: true,
        note: '잔차와 기울기가 모두 0인 수평 직선입니다.',
      };
    }
    return {
      df,
      seSlope: 0,
      tStatAbs: 9999,
      exactFit: true,
      note: '잔차가 거의 없는 완전 선형 적합입니다.',
    };
  }

  const rawT = Math.abs(ols.slope / seSlope);
  const tStatAbs = Number.isFinite(rawT) ? Math.min(rawT, 9999) : 9999;
  const note =
    tStatAbs >= 2
      ? '표준오차 대비 기울기 크기(|t| ≥ 2)가 커 뚜렷한 선형 경향을 보입니다.'
      : '표준오차 대비 기울기 크기(|t| < 2)가 작아 직선 설명이 약합니다.';

  return { df, seSlope, tStatAbs, exactFit: false, note };
}

export function splitTrainTest(
  points: readonly MlRegressionPoint[],
  testRatio: number,
  seed: number,
): TrainTestSplit {
  const n = points.length;
  if (n === 0) {
    return { train: [], test: [], testRatioUsed: 0 };
  }

  // Shallow copy into a mutable array; never mutate frozen input dataset.
  const shuffled = [...points];
  const rng = createSeededRng(seed >>> 0);
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const safeRatio = clampNumber(testRatio, MIN_TEST_RATIO, MAX_TEST_RATIO, 0.25);
  let testCount: number;
  if (n >= 4) {
    const raw = Math.round(n * safeRatio);
    testCount = Math.max(2, Math.min(n - 2, raw));
  } else if (n >= 2) {
    testCount = Math.max(1, Math.min(n - 1, Math.round(n * safeRatio)));
  } else {
    testCount = 0;
  }

  const byX = (a: MlRegressionPoint, b: MlRegressionPoint) =>
    a.x !== b.x ? a.x - b.x : a.id.localeCompare(b.id);

  const test = shuffled.slice(0, testCount).sort(byX);
  const train = shuffled.slice(testCount).sort(byX);

  return {
    train,
    test,
    testRatioUsed: n > 0 ? test.length / n : 0,
  };
}

export function fitRegularizedComparison(
  points: readonly MlRegressionPoint[],
  lambda: number,
): RegularizedComparison {
  const safeLambda = clampNumber(lambda, 0, 1000, 0);
  const n = points.length;
  if (n === 0) {
    return {
      lambda: safeLambda,
      olsStd: 0,
      ridgeStd: 0,
      lassoStd: 0,
      olsSlope: 0,
      ridgeSlope: 0,
      lassoSlope: 0,
      olsIntercept: 0,
      ridgeIntercept: 0,
      lassoIntercept: 0,
      olsRmse: 0,
      ridgeRmse: 0,
      lassoRmse: 0,
      lassoZeroed: true,
      lassoZeroThreshold: 0,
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
  const stdX = Math.sqrt(varX / n);
  const stdY = Math.sqrt(varY / n);

  if (stdX <= 1e-12 || stdY <= 1e-12) {
    const actuals = points.map((p) => p.y);
    const constPreds = points.map(() => meanY);
    const rmse = evaluateRegressionMetrics(actuals, constPreds).rmse;
    return {
      lambda: safeLambda,
      olsStd: 0,
      ridgeStd: 0,
      lassoStd: 0,
      olsSlope: 0,
      ridgeSlope: 0,
      lassoSlope: 0,
      olsIntercept: normalizeZero(meanY),
      ridgeIntercept: normalizeZero(meanY),
      lassoIntercept: normalizeZero(meanY),
      olsRmse: rmse,
      ridgeRmse: rmse,
      lassoRmse: rmse,
      lassoZeroed: true,
      lassoZeroThreshold: 0,
    };
  }

  // On mean-normalized standardized x and y: sxx = 1, sxy = r (Pearson correlation).
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    const zx = (points[i].x - meanX) / stdX;
    const zy = (points[i].y - meanY) / stdY;
    sxx += zx * zx;
    sxy += zx * zy;
  }
  sxx /= n;
  sxy /= n;

  const olsStd = normalizeZero(sxy / sxx);
  const ridgeStd = normalizeZero(sxy / (sxx + safeLambda));
  const softMag = Math.max(0, Math.abs(sxy) - safeLambda * LASSO_PENALTY_FACTOR);
  const lassoStd =
    softMag === 0 ? 0 : normalizeZero((Math.sign(sxy) * softMag) / sxx);

  const scale = stdY / stdX;
  const olsSlope = normalizeZero(olsStd * scale);
  const ridgeSlope = normalizeZero(ridgeStd * scale);
  const lassoSlope = lassoStd === 0 ? 0 : normalizeZero(lassoStd * scale);

  const olsIntercept = normalizeZero(meanY - olsSlope * meanX);
  const ridgeIntercept = normalizeZero(meanY - ridgeSlope * meanX);
  const lassoIntercept = normalizeZero(meanY - lassoSlope * meanX);

  const actuals = points.map((p) => p.y);
  const olsRmse = evaluateRegressionMetrics(
    actuals,
    points.map((p) => olsSlope * p.x + olsIntercept),
  ).rmse;
  const ridgeRmse = evaluateRegressionMetrics(
    actuals,
    points.map((p) => ridgeSlope * p.x + ridgeIntercept),
  ).rmse;
  const lassoRmse = evaluateRegressionMetrics(
    actuals,
    points.map((p) => lassoSlope * p.x + lassoIntercept),
  ).rmse;

  return {
    lambda: safeLambda,
    olsStd,
    ridgeStd,
    lassoStd,
    olsSlope,
    ridgeSlope,
    lassoSlope,
    olsIntercept,
    ridgeIntercept,
    lassoIntercept,
    olsRmse,
    ridgeRmse,
    lassoRmse,
    lassoZeroed: lassoStd === 0,
    lassoZeroThreshold: normalizeZero(Math.abs(sxy) / LASSO_PENALTY_FACTOR),
  };
}

export function analyzeResidualPattern(
  points: readonly MlRegressionPoint[],
  residuals: readonly number[],
): ResidualPatternNote {
  const n = Math.min(points.length, residuals.length);
  if (n < 6) {
    return {
      curved: false,
      edgeMean: 0,
      centerMean: 0,
      summary: '표본 수가 적어 잔차 패턴을 단순 참고용으로 확인합니다.',
    };
  }

  const paired = points
    .slice(0, n)
    .map((p, i) => ({ x: p.x, r: residuals[i] }))
    .sort((a, b) => a.x - b.x);

  const q = Math.max(2, Math.floor(n / 4));
  let edgeSum = 0;
  let edgeCount = 0;
  let centerSum = 0;
  let centerCount = 0;
  let absSum = 0;

  for (let i = 0; i < n; i += 1) {
    absSum += Math.abs(paired[i].r);
    if (i < q || i >= n - q) {
      edgeSum += paired[i].r;
      edgeCount += 1;
    } else {
      centerSum += paired[i].r;
      centerCount += 1;
    }
  }

  const edgeMean = edgeCount > 0 ? edgeSum / edgeCount : 0;
  const centerMean = centerCount > 0 ? centerSum / centerCount : 0;
  const mae = absSum / n;
  const oppositeSigns = edgeMean * centerMean < 0;
  const curved =
    mae > 1e-6 && oppositeSigns && Math.abs(edgeMean - centerMean) > mae * 1.1;

  const summary = curved
    ? '양 끝단과 가운데의 잔차 부호가 반대로 쏠린 곡선(U/∩) 패턴이 보입니다. 직선보다 다항 회귀가 더 적합할 수 있습니다.'
    : '잔차가 0 기준선 위아래로 고르게 흩어져 있어 선형 관계 가정이 비교적 잘 맞습니다.';

  return {
    curved,
    edgeMean: normalizeZero(edgeMean),
    centerMean: normalizeZero(centerMean),
    summary,
  };
}

export function traceGradientDescent(
  points: readonly MlRegressionPoint[],
  learningRate: number,
  maxSteps = DEFAULT_GD_MAX_STEPS,
): GradientDescentTrace {
  const lr =
    typeof learningRate === 'number' && Number.isFinite(learningRate)
      ? Math.max(1e-4, learningRate)
      : DEFAULT_GD_POLY_PARAMS.learningRate;
  const safeMaxSteps = clampInt(maxSteps, 1, 200, DEFAULT_GD_MAX_STEPS);
  const n = points.length;

  if (n === 0) {
    return {
      learningRate: lr,
      wStar: 0,
      minLoss: 0,
      meanX: 0,
      stdX: 0,
      meanY: 0,
      stdY: 0,
      olsSlope: 0,
      olsIntercept: 0,
      steps: [
        {
          step: 0,
          w: 0,
          slopeOrig: 0,
          b: 0,
          grad: 0,
          loss: 0,
          lossOrigMse: 0,
          status: 'converged',
        },
      ],
      diverged: false,
      converged: true,
      oscillating: false,
      overflowStopped: false,
      lossAt: () => 0,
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
  const stdX = Math.sqrt(varX / n);
  const stdY = Math.sqrt(varY / n);

  if (stdX <= 1e-12) {
    const constMse = varY / n;
    return {
      learningRate: lr,
      wStar: 0,
      minLoss: 0,
      meanX,
      stdX: 0,
      meanY,
      stdY,
      olsSlope: 0,
      olsIntercept: normalizeZero(meanY),
      steps: [
        {
          step: 0,
          w: 0,
          slopeOrig: 0,
          b: normalizeZero(meanY),
          grad: 0,
          loss: 0,
          lossOrigMse: normalizeZero(constMse),
          status: 'converged',
        },
      ],
      diverged: false,
      converged: true,
      oscillating: false,
      overflowStopped: false,
      lossAt: () => 0,
    };
  }

  const zx = points.map((p) => (p.x - meanX) / stdX);
  const zy =
    stdY <= 1e-12 ? points.map(() => 0) : points.map((p) => (p.y - meanY) / stdY);

  let r = 0;
  let yNormSq = 0;
  for (let i = 0; i < n; i += 1) {
    r += zx[i] * zy[i];
    yNormSq += zy[i] * zy[i];
  }
  r /= n;
  yNormSq /= n;

  const wStar = normalizeZero(r);
  const minLoss = Math.max(0, normalizeZero(yNormSq - wStar * wStar));
  const scale = stdY / stdX;
  const olsSlope = normalizeZero(wStar * scale);
  const olsIntercept = normalizeZero(meanY - olsSlope * meanX);

  const lossAt = (w: number): number => {
    const raw = minLoss + (w - wStar) * (w - wStar);
    return Number.isFinite(raw) ? Math.min(GD_MAX_LOSS, Math.max(0, raw)) : GD_MAX_LOSS;
  };

  const makeOrig = (w: number) => {
    const slopeOrig = normalizeZero(w * scale);
    const b = normalizeZero(meanY - slopeOrig * meanX);
    const rawOrigMse =
      stdY <= 1e-12 ? 0 : lossAt(w) * stdY * stdY;
    const lossOrigMse = Number.isFinite(rawOrigMse)
      ? normalizeZero(rawOrigMse)
      : GD_MAX_LOSS;
    return { slopeOrig, b, lossOrigMse };
  };

  let w = wStar >= 0 ? -1.6 : 1.6;
  const initialLoss = lossAt(w);
  const steps: GradientDescentStep[] = [];
  let overflowStopped = false;
  let growingStreak = 0;
  let oscillatingAny = false;
  let divergedAny = false;

  const firstGrad = normalizeZero(2 * (w - wStar));
  const firstOrig = makeOrig(w);
  steps.push({
    step: 0,
    w: normalizeZero(w),
    slopeOrig: firstOrig.slopeOrig,
    b: firstOrig.b,
    grad: firstGrad,
    loss: normalizeZero(initialLoss),
    lossOrigMse: firstOrig.lossOrigMse,
    status: Math.abs(firstGrad) < 1e-3 ? 'converged' : 'converging',
  });

  for (let t = 1; t <= safeMaxSteps; t += 1) {
    const prev = steps[steps.length - 1];
    const gradPrev = 2 * (prev.w - wStar);
    const nextW = prev.w - lr * gradPrev;
    const nextRawLoss = minLoss + (nextW - wStar) * (nextW - wStar);

    if (
      !Number.isFinite(nextW) ||
      !Number.isFinite(nextRawLoss) ||
      Math.abs(nextW) > GD_MAX_ABS_W ||
      nextRawLoss > GD_MAX_LOSS
    ) {
      overflowStopped = true;
      divergedAny = true;
      const sign = nextW === 0 ? Math.sign(-gradPrev) || 1 : Math.sign(nextW);
      const clampedW = normalizeZero(sign * GD_MAX_ABS_W);
      const clampedGrad = normalizeZero(2 * (clampedW - wStar));
      const orig = makeOrig(clampedW);
      steps.push({
        step: t,
        w: clampedW,
        slopeOrig: orig.slopeOrig,
        b: orig.b,
        grad: clampedGrad,
        loss: GD_MAX_LOSS,
        lossOrigMse: orig.lossOrigMse,
        status: 'diverged',
      });
      break;
    }

    const nextGrad = normalizeZero(2 * (nextW - wStar));
    const nextLoss = normalizeZero(Math.max(0, nextRawLoss));
    const flippedSign = (nextW - wStar) * (prev.w - wStar) < 0;
    const grew = nextLoss > prev.loss + 1e-9;

    if (grew) {
      growingStreak += 1;
    } else {
      growingStreak = 0;
    }

    let status: GdStepStatus;
    if (
      growingStreak >= 2 ||
      (grew && nextLoss > initialLoss * 1.05)
    ) {
      status = 'diverged';
      divergedAny = true;
    } else if (Math.abs(nextGrad) < 1e-3) {
      status = 'converged';
    } else if (flippedSign) {
      status = 'oscillating';
      oscillatingAny = true;
    } else {
      status = 'converging';
    }

    const orig = makeOrig(nextW);
    steps.push({
      step: t,
      w: normalizeZero(nextW),
      slopeOrig: orig.slopeOrig,
      b: orig.b,
      grad: nextGrad,
      loss: nextLoss,
      lossOrigMse: orig.lossOrigMse,
      status,
    });
    w = nextW;
  }

  const last = steps[steps.length - 1];
  const converged = !divergedAny && Math.abs(last.w - wStar) < 0.02;

  return {
    learningRate: lr,
    wStar,
    minLoss,
    meanX,
    stdX,
    meanY,
    stdY,
    olsSlope,
    olsIntercept,
    steps,
    diverged: divergedAny,
    converged,
    oscillating: !divergedAny && oscillatingAny,
    overflowStopped,
    lossAt,
  };
}

function solveLinearSystem(matrix: number[][], rhs: number[]): number[] | null {
  const m = rhs.length;
  const a = matrix.map((row) => [...row]);
  const b = [...rhs];

  for (let col = 0; col < m; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(a[col][col]);
    for (let row = col + 1; row < m; row += 1) {
      const candidate = Math.abs(a[row][col]);
      if (candidate > maxAbs) {
        maxAbs = candidate;
        pivotRow = row;
      }
    }

    if (!Number.isFinite(maxAbs) || maxAbs <= 1e-14) {
      return null;
    }

    if (pivotRow !== col) {
      const tmpRow = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmpRow;
      const tmpVal = b[col];
      b[col] = b[pivotRow];
      b[pivotRow] = tmpVal;
    }

    const pivot = a[col][col];
    for (let row = col + 1; row < m; row += 1) {
      const factor = a[row][col] / pivot;
      a[row][col] = 0;
      for (let k = col + 1; k < m; k += 1) {
        a[row][k] -= factor * a[col][k];
      }
      b[row] -= factor * b[col];
    }
  }

  const sol = new Array<number>(m).fill(0);
  for (let row = m - 1; row >= 0; row -= 1) {
    let sum = b[row];
    for (let k = row + 1; k < m; k += 1) {
      sum -= a[row][k] * sol[k];
    }
    const val = sum / a[row][row];
    if (!Number.isFinite(val)) {
      return null;
    }
    sol[row] = normalizeZero(val);
  }

  return sol;
}

export function fitPolynomialRegression(
  points: readonly MlRegressionPoint[],
  degree: number,
  ridgeJitter = 1e-6,
): PolynomialFitResult {
  const safeDegree = clampInt(
    degree,
    MIN_POLY_DEGREE,
    MAX_POLY_DEGREE,
    DEFAULT_GD_POLY_PARAMS.degree,
  );
  const m = safeDegree + 1;
  const n = points.length;

  if (n === 0) {
    return {
      degree: safeDegree,
      coeffs: new Array<number>(m).fill(0),
      mid: 0,
      halfRange: 1,
      predict: () => 0,
      metrics: { mae: 0, mse: 0, rmse: 0, r2: 0 },
    };
  }

  let minX = points[0].x;
  let maxX = points[0].x;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    if (points[i].x < minX) minX = points[i].x;
    if (points[i].x > maxX) maxX = points[i].x;
    sumY += points[i].y;
  }
  const meanY = sumY / n;
  const mid = (minX + maxX) / 2;
  const halfRange = (maxX - minX) / 2;

  if (halfRange <= 1e-12) {
    const coeffs = new Array<number>(m).fill(0);
    coeffs[0] = normalizeZero(meanY);
    const predict = () => coeffs[0];
    const metrics = evaluateRegressionMetrics(
      points.map((p) => p.y),
      points.map(predict),
    );
    return { degree: safeDegree, coeffs, mid, halfRange: 0, predict, metrics };
  }

  const baseJitter =
    typeof ridgeJitter === 'number' && Number.isFinite(ridgeJitter) && ridgeJitter >= 0
      ? ridgeJitter
      : 1e-6;

  // Build X^T X and X^T y on normalized u in [-1, 1]
  const xtx: number[][] = Array.from({ length: m }, () =>
    new Array<number>(m).fill(0),
  );
  const xty = new Array<number>(m).fill(0);

  for (let i = 0; i < n; i += 1) {
    const u = (points[i].x - mid) / halfRange;
    const y = points[i].y;
    const powers = new Array<number>(m);
    powers[0] = 1;
    for (let j = 1; j < m; j += 1) {
      powers[j] = powers[j - 1] * u;
    }
    for (let r = 0; r < m; r += 1) {
      xty[r] += powers[r] * y;
      for (let c = r; c < m; c += 1) {
        xtx[r][c] += powers[r] * powers[c];
      }
    }
  }
  for (let r = 0; r < m; r += 1) {
    for (let c = 0; c < r; c += 1) {
      xtx[r][c] = xtx[c][r];
    }
  }

  let solved: number[] | null = null;
  for (const jitter of [baseJitter, Math.max(baseJitter * 100, 1e-4), 1e-2, 1]) {
    const reg = xtx.map((row, r) =>
      row.map((val, c) => (r === c ? val + jitter : val)),
    );
    solved = solveLinearSystem(reg, xty);
    if (solved !== null) {
      break;
    }
  }

  const coeffs =
    solved ??
    Array.from({ length: m }, (_, idx) => (idx === 0 ? normalizeZero(meanY) : 0));

  const predict = (x: number): number => {
    if (!Number.isFinite(x)) {
      return coeffs[0];
    }
    const u = (x - mid) / halfRange;
    let acc = coeffs[coeffs.length - 1];
    for (let j = coeffs.length - 2; j >= 0; j -= 1) {
      acc = acc * u + coeffs[j];
    }
    return Number.isFinite(acc) ? normalizeZero(acc) : coeffs[0];
  };

  const metrics = evaluateRegressionMetrics(
    points.map((p) => p.y),
    points.map((p) => predict(p.x)),
  );

  return {
    degree: safeDegree,
    coeffs,
    mid,
    halfRange,
    predict,
    metrics,
  };
}

export function buildDegreeErrorCurve(
  train: readonly MlRegressionPoint[],
  test: readonly MlRegressionPoint[],
  maxDegree = MAX_POLY_DEGREE,
): DegreeErrorCurveResult {
  const safeMax = clampInt(maxDegree, MIN_POLY_DEGREE, MAX_POLY_DEGREE, 9);
  const raw: {
    degree: number;
    trainRmse: number;
    testRmse: number;
    trainR2: number;
    testR2: number;
  }[] = [];

  const testActuals = test.map((p) => p.y);
  let bestDegree = 1;
  let minTestRmse = Number.POSITIVE_INFINITY;

  for (let d = 1; d <= safeMax; d += 1) {
    const fit = fitPolynomialRegression(train, d);
    const testEval = evaluateRegressionMetrics(
      testActuals,
      test.map((p) => fit.predict(p.x)),
    );
    raw.push({
      degree: d,
      trainRmse: fit.metrics.rmse,
      testRmse: testEval.rmse,
      trainR2: fit.metrics.r2,
      testR2: testEval.r2,
    });
    if (testEval.rmse < minTestRmse - 1e-9) {
      minTestRmse = testEval.rmse;
      bestDegree = d;
    }
  }

  const safeMin = Number.isFinite(minTestRmse) ? minTestRmse : 0;
  const threshold = safeMin > 1e-9 ? safeMin * 1.12 : 0.05;

  const points: DegreeErrorPoint[] = raw.map((item) => {
    let classification: FitClassification;
    if (item.degree === bestDegree) {
      classification = 'good';
    } else if (item.degree < bestDegree) {
      classification = item.testRmse > threshold ? 'underfit' : 'good';
    } else if (
      item.testRmse > threshold ||
      (item.degree >= bestDegree + 3 && item.trainRmse < item.testRmse * 0.85)
    ) {
      classification = 'overfit';
    } else {
      classification = 'good';
    }
    return { ...item, classification };
  });

  return {
    points,
    bestDegree,
    minTestRmse: safeMin,
  };
}

export function getDataExtent(points: readonly MlRegressionPoint[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (points.length === 0) {
    return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  }
  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;
  for (let i = 1; i < points.length; i += 1) {
    const { x, y } = points[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const padX = maxX > minX ? (maxX - minX) * 0.08 : 1;
  const padY = maxY > minY ? (maxY - minY) * 0.14 : 1;
  return {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: minY - padY,
    maxY: maxY + padY,
  };
}

export interface ClippedSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function clipLineToBox(
  slope: number,
  intercept: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): ClippedSegment | null {
  if (
    !Number.isFinite(slope) ||
    !Number.isFinite(intercept) ||
    minX >= maxX ||
    minY >= maxY
  ) {
    return null;
  }
  if (Math.abs(slope) <= 1e-12) {
    if (intercept < minY || intercept > maxY) {
      return null;
    }
    return { x1: minX, y1: intercept, x2: maxX, y2: intercept };
  }
  const xa = (minY - intercept) / slope;
  const xb = (maxY - intercept) / slope;
  const x1 = Math.max(minX, Math.min(xa, xb));
  const x2 = Math.min(maxX, Math.max(xa, xb));
  if (x1 > x2 || !Number.isFinite(x1) || !Number.isFinite(x2)) {
    return null;
  }
  const clampY = (y: number) => Math.min(maxY, Math.max(minY, y));
  return {
    x1,
    y1: clampY(slope * x1 + intercept),
    x2,
    y2: clampY(slope * x2 + intercept),
  };
}

export function safeSvgCoord(value: number, fallback: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : fallback;
}
