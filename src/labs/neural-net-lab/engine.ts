import { createSeededRng } from '../../lib/prng';

export const LAB_ID = 'neural-net-lab' as const;
export const LAB_TITLE = '퍼셉트론·인공신경망 & 딥러닝 랩' as const;

export type NeuralNetPresetId = 'perceptron-mlp' | 'cnn-filter';

export const PRESET_LABELS: Record<NeuralNetPresetId, string> = {
  'perceptron-mlp': '단층 퍼셉트론 · 다층 신경망 XOR',
  'cnn-filter': '3×3 CNN 합성곱 필터 체험',
};

// =============================================================================
// Shared helpers (prototype-safe parsing & numeric utilities)
// =============================================================================

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getOwn(raw: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function clampInt(value: number, min: number, max: number): number {
  return Math.round(clampNumber(value, min, max));
}

export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatSigned(value: number, decimals = 2): string {
  const clean = roundTo(value, decimals);
  const absStr = Math.abs(clean).toFixed(decimals);
  return clean < 0 ? `−${absStr}` : `+${absStr}`;
}

export function formatPlain(value: number, decimals = 2): string {
  const clean = roundTo(value, decimals);
  const absStr = Math.abs(clean).toFixed(decimals);
  return clean < 0 ? `−${absStr}` : absStr;
}

// =============================================================================
// Preset 1: Perceptron & MLP (AND / OR / XOR)
// =============================================================================

export type LogicGateId = 'AND' | 'OR' | 'XOR';
export type NetworkArchId = 'single' | 'mlp';
export type ActivationId = 'sigmoid' | 'tanh' | 'relu';
export type PlotActivationId = 'step' | ActivationId;

export interface GateSample {
  readonly x1: 0 | 1;
  readonly x2: 0 | 1;
  readonly target: 0 | 1;
  readonly label: string;
}

export interface GateMeta {
  readonly id: LogicGateId;
  readonly label: string;
  readonly linearlySeparable: boolean;
  readonly maxLinearCorrect: number;
  readonly summary: string;
  readonly samples: readonly GateSample[];
  readonly optimalSingle: {
    readonly w1: number;
    readonly w2: number;
    readonly bias: number;
  };
}

export const LOGIC_GATE_IDS: readonly LogicGateId[] = ['AND', 'OR', 'XOR'];

export const LOGIC_GATES: Record<LogicGateId, GateMeta> = {
  AND: {
    id: 'AND',
    label: 'AND',
    linearlySeparable: true,
    maxLinearCorrect: 4,
    summary: '두 입력이 모두 1일 때만 1을 출력합니다. 직선 하나로 분리할 수 있습니다.',
    samples: [
      { x1: 0, x2: 0, target: 0, label: '(0, 0)' },
      { x1: 0, x2: 1, target: 0, label: '(0, 1)' },
      { x1: 1, x2: 0, target: 0, label: '(1, 0)' },
      { x1: 1, x2: 1, target: 1, label: '(1, 1)' },
    ],
    optimalSingle: { w1: 1.5, w2: 1.5, bias: -2.2 },
  },
  OR: {
    id: 'OR',
    label: 'OR',
    linearlySeparable: true,
    maxLinearCorrect: 4,
    summary: '두 입력 중 하나 이상이 1이면 1을 출력합니다. 직선 하나로 분리할 수 있습니다.',
    samples: [
      { x1: 0, x2: 0, target: 0, label: '(0, 0)' },
      { x1: 0, x2: 1, target: 1, label: '(0, 1)' },
      { x1: 1, x2: 0, target: 1, label: '(1, 0)' },
      { x1: 1, x2: 1, target: 1, label: '(1, 1)' },
    ],
    optimalSingle: { w1: 1.5, w2: 1.5, bias: -0.7 },
  },
  XOR: {
    id: 'XOR',
    label: 'XOR',
    linearlySeparable: false,
    maxLinearCorrect: 3,
    summary:
      '두 입력이 서로 다를 때만 1을 출력합니다. 대각선 분포라 직선 하나로는 최대 3/4(75%)만 맞힐 수 있습니다.',
    samples: [
      { x1: 0, x2: 0, target: 0, label: '(0, 0)' },
      { x1: 0, x2: 1, target: 1, label: '(0, 1)' },
      { x1: 1, x2: 0, target: 1, label: '(1, 0)' },
      { x1: 1, x2: 1, target: 0, label: '(1, 1)' },
    ],
    optimalSingle: { w1: 1.5, w2: 1.5, bias: -0.7 },
  },
};

export interface ActivationMeta {
  readonly id: PlotActivationId;
  readonly label: string;
  readonly formula: string;
  readonly rangeLabel: string;
  readonly derivativeFormula: string;
  readonly derivativeNote: string;
}

export const PLOT_ACTIVATION_IDS: readonly PlotActivationId[] = [
  'step',
  'sigmoid',
  'tanh',
  'relu',
];

export const HIDDEN_ACTIVATION_IDS: readonly ActivationId[] = [
  'sigmoid',
  'tanh',
  'relu',
];

export const ACTIVATION_META: Record<PlotActivationId, ActivationMeta> = {
  step: {
    id: 'step',
    label: '계단 (Step)',
    formula: 'z ≥ 0 ? 1 : 0',
    rangeLabel: '{0, 1}',
    derivativeFormula: '0 (z ≠ 0)',
    derivativeNote: '기울기가 대부분 0이고 z=0에서 불연속이라 역전파 학습에 쓸 수 없습니다.',
  },
  sigmoid: {
    id: 'sigmoid',
    label: 'Sigmoid',
    formula: '1 / (1 + e⁻ᶻ)',
    rangeLabel: '(0, 1)',
    derivativeFormula: 'σ(z)·(1 − σ(z))',
    derivativeNote: '출력을 확률처럼 해석할 수 있지만 |z|가 크면 기울기가 0에 가까워집니다(최대 0.25).',
  },
  tanh: {
    id: 'tanh',
    label: 'Tanh',
    formula: '(eᶻ − e⁻ᶻ) / (eᶻ + e⁻ᶻ)',
    rangeLabel: '(−1, 1)',
    derivativeFormula: '1 − tanh²(z)',
    derivativeNote: '0을 중심으로 대칭이고 최대 기울기가 1이라 Sigmoid보다 은닉층 학습이 빠른 편입니다.',
  },
  relu: {
    id: 'relu',
    label: 'ReLU',
    formula: 'max(0, z)',
    rangeLabel: '[0, ∞)',
    derivativeFormula: 'z > 0 ? 1 : 0',
    derivativeNote: '양수 구간 기울기가 1로 유지되지만, 음수에만 머무르면 뉴런이 비활성화(Dead ReLU)될 수 있습니다.',
  },
};

export function sigmoid(z: number): number {
  if (!Number.isFinite(z)) {
    return z > 0 ? 1 : 0;
  }
  const clamped = clampNumber(z, -60, 60);
  return 1 / (1 + Math.exp(-clamped));
}

export function applyActivation(kind: PlotActivationId, z: number): number {
  if (!Number.isFinite(z)) {
    if (kind === 'step') {
      return z >= 0 ? 1 : 0;
    }
    if (kind === 'sigmoid') {
      return z > 0 ? 1 : 0;
    }
    if (kind === 'tanh') {
      return z > 0 ? 1 : -1;
    }
    return z > 0 ? 60 : 0;
  }
  switch (kind) {
    case 'step':
      return z >= 0 ? 1 : 0;
    case 'sigmoid':
      return sigmoid(z);
    case 'tanh':
      return Math.tanh(z);
    case 'relu':
      return z > 0 ? z : 0;
  }
}

export function applyActivationDerivative(
  kind: PlotActivationId,
  z: number,
): number {
  if (!Number.isFinite(z)) {
    return kind === 'relu' && z > 0 ? 1 : 0;
  }
  switch (kind) {
    case 'step':
      return 0;
    case 'sigmoid': {
      const s = sigmoid(z);
      return s * (1 - s);
    }
    case 'tanh': {
      const t = Math.tanh(z);
      return 1 - t * t;
    }
    case 'relu':
      return z > 0 ? 1 : 0;
  }
}

export const WEIGHT_MIN = -3;
export const WEIGHT_MAX = 3;
export const HIDDEN_UNITS_MIN = 2;
export const HIDDEN_UNITS_MAX = 4;
export const LEARNING_RATE_MIN = 0.1;
export const LEARNING_RATE_MAX = 1.5;
export const DOMAIN_MIN = -0.25;
export const DOMAIN_MAX = 1.25;
export const BOUNDARY_GRID_RES = 48;

export interface PerceptronMlpParams {
  readonly gate: LogicGateId;
  readonly hiddenUnits: number;
  readonly arch: NetworkArchId;
  readonly activation: ActivationId;
  readonly learningRate: number;
  readonly w1: number;
  readonly w2: number;
  readonly bias: number;
}

export const DEFAULT_PERCEPTRON_MLP_PARAMS: PerceptronMlpParams = {
  gate: 'XOR',
  hiddenUnits: 2,
  arch: 'single',
  activation: 'sigmoid',
  learningRate: 0.6,
  w1: 1.5,
  w2: 1.5,
  bias: -0.7,
};

function isLogicGateId(value: unknown): value is LogicGateId {
  return value === 'AND' || value === 'OR' || value === 'XOR';
}

function isNetworkArchId(value: unknown): value is NetworkArchId {
  return value === 'single' || value === 'mlp';
}

function isActivationId(value: unknown): value is ActivationId {
  return value === 'sigmoid' || value === 'tanh' || value === 'relu';
}

export function parsePerceptronMlpParams(raw: unknown): PerceptronMlpParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_PERCEPTRON_MLP_PARAMS };
  }

  const rawGate = getOwn(raw, 'gate');
  const rawHidden = getOwn(raw, 'hiddenUnits');
  const rawArch = getOwn(raw, 'arch');
  const rawActivation = getOwn(raw, 'activation');
  const rawLr = getOwn(raw, 'learningRate');
  const rawW1 = getOwn(raw, 'w1');
  const rawW2 = getOwn(raw, 'w2');
  const rawBias = getOwn(raw, 'bias');

  return {
    gate: isLogicGateId(rawGate) ? rawGate : DEFAULT_PERCEPTRON_MLP_PARAMS.gate,
    hiddenUnits:
      typeof rawHidden === 'number' && Number.isFinite(rawHidden)
        ? clampInt(rawHidden, HIDDEN_UNITS_MIN, HIDDEN_UNITS_MAX)
        : DEFAULT_PERCEPTRON_MLP_PARAMS.hiddenUnits,
    arch: isNetworkArchId(rawArch)
      ? rawArch
      : DEFAULT_PERCEPTRON_MLP_PARAMS.arch,
    activation: isActivationId(rawActivation)
      ? rawActivation
      : DEFAULT_PERCEPTRON_MLP_PARAMS.activation,
    learningRate:
      typeof rawLr === 'number' && Number.isFinite(rawLr)
        ? roundTo(
            clampNumber(rawLr, LEARNING_RATE_MIN, LEARNING_RATE_MAX),
            2,
          )
        : DEFAULT_PERCEPTRON_MLP_PARAMS.learningRate,
    w1:
      typeof rawW1 === 'number' && Number.isFinite(rawW1)
        ? roundTo(clampNumber(rawW1, WEIGHT_MIN, WEIGHT_MAX), 1)
        : DEFAULT_PERCEPTRON_MLP_PARAMS.w1,
    w2:
      typeof rawW2 === 'number' && Number.isFinite(rawW2)
        ? roundTo(clampNumber(rawW2, WEIGHT_MIN, WEIGHT_MAX), 1)
        : DEFAULT_PERCEPTRON_MLP_PARAMS.w2,
    bias:
      typeof rawBias === 'number' && Number.isFinite(rawBias)
        ? roundTo(clampNumber(rawBias, WEIGHT_MIN, WEIGHT_MAX), 1)
        : DEFAULT_PERCEPTRON_MLP_PARAMS.bias,
  };
}

export interface SinglePerceptronRow {
  readonly x1: 0 | 1;
  readonly x2: 0 | 1;
  readonly target: 0 | 1;
  readonly label: string;
  readonly z: number;
  readonly stepOut: 0 | 1;
  readonly sigmoidOut: number;
  readonly sigmoidPred: 0 | 1;
  readonly correctStep: boolean;
  readonly squaredError: number;
}

export interface SinglePerceptronEval {
  readonly rows: readonly SinglePerceptronRow[];
  readonly correctCount: number;
  readonly accuracy: number;
  readonly mse: number;
}

export function predictSinglePerceptron(
  x1: number,
  x2: number,
  w1: number,
  w2: number,
  bias: number,
): { z: number; stepOut: 0 | 1; sigmoidOut: number } {
  const z = w1 * x1 + w2 * x2 + bias;
  const stepOut: 0 | 1 = z >= 0 ? 1 : 0;
  const sigmoidOut = sigmoid(z);
  return { z, stepOut, sigmoidOut };
}

export function evaluateSinglePerceptron(
  gate: LogicGateId,
  w1: number,
  w2: number,
  bias: number,
): SinglePerceptronEval {
  const samples = LOGIC_GATES[gate].samples;
  let correctCount = 0;
  let sqSum = 0;

  const rows: SinglePerceptronRow[] = samples.map((sample) => {
    const { z, stepOut, sigmoidOut } = predictSinglePerceptron(
      sample.x1,
      sample.x2,
      w1,
      w2,
      bias,
    );
    const sigmoidPred: 0 | 1 = sigmoidOut >= 0.5 ? 1 : 0;
    const correctStep = stepOut === sample.target;
    if (correctStep) {
      correctCount += 1;
    }
    const diff = sigmoidOut - sample.target;
    const squaredError = diff * diff;
    sqSum += squaredError;
    return {
      x1: sample.x1,
      x2: sample.x2,
      target: sample.target,
      label: sample.label,
      z,
      stepOut,
      sigmoidOut,
      sigmoidPred,
      correctStep,
      squaredError,
    };
  });

  return {
    rows,
    correctCount,
    accuracy: correctCount / samples.length,
    mse: sqSum / samples.length,
  };
}

export function computeSingleBoundaryGrid(
  w1: number,
  w2: number,
  bias: number,
  gridRes = BOUNDARY_GRID_RES,
): Float32Array {
  const safeRes = Math.max(4, Math.floor(gridRes));
  const grid = new Float32Array(safeRes * safeRes);
  const span = DOMAIN_MAX - DOMAIN_MIN;

  for (let row = 0; row < safeRes; row += 1) {
    const x2 = DOMAIN_MAX - ((row + 0.5) / safeRes) * span;
    const offset = row * safeRes;
    for (let col = 0; col < safeRes; col += 1) {
      const x1 = DOMAIN_MIN + ((col + 0.5) / safeRes) * span;
      grid[offset + col] = sigmoid(w1 * x1 + w2 * x2 + bias);
    }
  }
  return grid;
}

// =============================================================================
// MLP Training (deterministic seeded full-batch backprop with momentum)
// =============================================================================

export const MLP_TOTAL_EPOCHS = 2000;
export const MLP_MOMENTUM = 0.9;

export const MLP_SNAPSHOT_EPOCHS: readonly number[] = [
  0, 10, 25, 50, 80, 120, 160, 200, 260, 320, 400, 500, 600, 700, 800, 900,
  1000, 1150, 1300, 1450, 1600, 1750, 1850, 1925, 2000,
];

export interface MlpPredictionRow {
  readonly x1: 0 | 1;
  readonly x2: 0 | 1;
  readonly target: 0 | 1;
  readonly label: string;
  readonly hiddenPre: readonly number[];
  readonly hiddenAct: readonly number[];
  readonly outPre: number;
  readonly output: number;
  readonly predicted: 0 | 1;
  readonly correct: boolean;
}

export interface MlpEpochSnapshot {
  readonly epoch: number;
  readonly wHidden: readonly (readonly [number, number])[];
  readonly bHidden: readonly number[];
  readonly wOut: readonly number[];
  readonly bOut: number;
  readonly rows: readonly MlpPredictionRow[];
  readonly mse: number;
  readonly correctCount: number;
  readonly accuracy: number;
  readonly deadHiddenCount: number;
}

export interface MlpLossPoint {
  readonly epoch: number;
  readonly mse: number;
}

export interface MlpTrainingResult {
  readonly gate: LogicGateId;
  readonly hiddenUnits: number;
  readonly activation: ActivationId;
  readonly learningRate: number;
  readonly seed: number;
  readonly snapshots: readonly MlpEpochSnapshot[];
  readonly lossCurve: readonly MlpLossPoint[];
  readonly finalSnapshot: MlpEpochSnapshot;
}

export function forwardMlpPoint(
  snapshot: Pick<MlpEpochSnapshot, 'wHidden' | 'bHidden' | 'wOut' | 'bOut'>,
  activation: ActivationId,
  x1: number,
  x2: number,
): {
  hiddenPre: number[];
  hiddenAct: number[];
  outPre: number;
  output: number;
  predicted: 0 | 1;
} {
  const hCount = snapshot.wHidden.length;
  const hiddenPre: number[] = new Array(hCount);
  const hiddenAct: number[] = new Array(hCount);
  let outPre = snapshot.bOut;

  for (let h = 0; h < hCount; h += 1) {
    const z = snapshot.wHidden[h][0] * x1 + snapshot.wHidden[h][1] * x2 + snapshot.bHidden[h];
    const a = applyActivation(activation, z);
    hiddenPre[h] = z;
    hiddenAct[h] = a;
    outPre += snapshot.wOut[h] * a;
  }

  const output = sigmoid(outPre);
  return {
    hiddenPre,
    hiddenAct,
    outPre,
    output,
    predicted: output >= 0.5 ? 1 : 0,
  };
}

function buildSnapshot(
  epoch: number,
  samples: readonly GateSample[],
  activation: ActivationId,
  wHidden: readonly [number, number][],
  bHidden: readonly number[],
  wOut: readonly number[],
  bOut: number,
): MlpEpochSnapshot {
  const hCount = wHidden.length;
  const copiedWHidden: readonly (readonly [number, number])[] = wHidden.map(
    (pair) => [pair[0], pair[1]] as const,
  );
  const copiedBHidden = [...bHidden];
  const copiedWOut = [...wOut];

  const activeHits = new Array<number>(hCount).fill(0);
  let correctCount = 0;
  let sqSum = 0;

  const rows: MlpPredictionRow[] = samples.map((sample) => {
    const fwd = forwardMlpPoint(
      {
        wHidden: copiedWHidden,
        bHidden: copiedBHidden,
        wOut: copiedWOut,
        bOut,
      },
      activation,
      sample.x1,
      sample.x2,
    );
    for (let h = 0; h < hCount; h += 1) {
      if (fwd.hiddenAct[h] > 0) {
        activeHits[h] += 1;
      }
    }
    const correct = fwd.predicted === sample.target;
    if (correct) {
      correctCount += 1;
    }
    const diff = fwd.output - sample.target;
    sqSum += diff * diff;
    return {
      x1: sample.x1,
      x2: sample.x2,
      target: sample.target,
      label: sample.label,
      hiddenPre: fwd.hiddenPre,
      hiddenAct: fwd.hiddenAct,
      outPre: fwd.outPre,
      output: fwd.output,
      predicted: fwd.predicted,
      correct,
    };
  });

  const deadHiddenCount =
    activation === 'relu'
      ? activeHits.filter((hits) => hits === 0).length
      : 0;

  return {
    epoch,
    wHidden: copiedWHidden,
    bHidden: copiedBHidden,
    wOut: copiedWOut,
    bOut,
    rows,
    mse: sqSum / samples.length,
    correctCount,
    accuracy: correctCount / samples.length,
    deadHiddenCount,
  };
}

/**
 * Deterministic seeded full-batch backpropagation with momentum (β = 0.9) on a 2 -> H -> 1 MLP.
 * Uses binary cross-entropy output gradient (ŷ - y) with sigmoid output to avoid flat output
 * saturation, while recording exact MSE loss across epochs for clear student visualization.
 */
export function trainMlpGate(
  gate: LogicGateId,
  hiddenUnits: number,
  activation: ActivationId,
  seed: number,
  learningRate = DEFAULT_PERCEPTRON_MLP_PARAMS.learningRate,
): MlpTrainingResult {
  const safeHidden = clampInt(hiddenUnits, HIDDEN_UNITS_MIN, HIDDEN_UNITS_MAX);
  const safeLr = clampNumber(learningRate, LEARNING_RATE_MIN, LEARNING_RATE_MAX);
  const safeSeed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 1;
  const samples = LOGIC_GATES[gate].samples;
  const sampleCount = samples.length;

  const rng = createSeededRng(safeSeed);

  const wHidden: [number, number][] = [];
  const bHidden: number[] = [];
  const wOut: number[] = [];

  // Gate-agnostic seeded initialization:
  // - Smooth bounded activations (sigmoid/tanh): Nguyen-Widrow active-region spacing across [0,1]^2
  // - ReLU: angularly spread He-scale hyperplanes with positive centering bias to avoid initial dead units
  const baseAngle = rng() * Math.PI * 2;
  if (activation === 'relu') {
    const reluScale = 1.15;
    for (let h = 0; h < safeHidden; h += 1) {
      const angle =
        baseAngle +
        (h * Math.PI) / safeHidden +
        (rng() - 0.5) * 0.55;
      const radius = reluScale * (0.75 + rng() * 0.55);
      const wx = Math.cos(angle) * radius;
      const wy = Math.sin(angle) * radius;
      wHidden.push([wx, wy]);
      bHidden.push(-0.5 * (wx + wy) + 0.25 + (rng() - 0.5) * 0.35);
      const outSign = h % 2 === 0 ? 1 : -1;
      wOut.push(outSign * (0.65 + rng() * 0.85));
    }
  } else {
    const beta = 0.85 * Math.sqrt(safeHidden);
    for (let h = 0; h < safeHidden; h += 1) {
      const angle = baseAngle + (rng() - 0.5) * 0.7;
      const radius = beta * (0.75 + rng() * 0.5);
      const wx = Math.cos(angle) * radius;
      const wy = Math.sin(angle) * radius;
      wHidden.push([wx, wy]);
      const offset =
        safeHidden === 1
          ? 0
          : (-0.5 + h / (safeHidden - 1)) * 0.9 * beta;
      bHidden.push(-0.5 * (wx + wy) + offset + (rng() - 0.5) * 0.25);
      const outSign = h % 2 === 0 ? 1 : -1;
      wOut.push(outSign * (0.45 + rng() * 0.45));
    }
  }
  let bOut = (rng() * 2 - 1) * 0.2;

  // Momentum velocity buffers
  const vWHidden: [number, number][] = wHidden.map(() => [0, 0]);
  const vBHidden: number[] = new Array(safeHidden).fill(0);
  const vWOut: number[] = new Array(safeHidden).fill(0);
  let vBOut = 0;

  // Step-size scaling tuned per activation so student-facing learningRate slider (0.1..1.5)
  // stays numerically stable without exploding ReLU weights.
  const effectiveLr =
    activation === 'relu'
      ? safeLr * 0.16
      : activation === 'tanh'
        ? safeLr * 0.37
        : safeLr * 0.92;

  const snapshotSet = new Set<number>(MLP_SNAPSHOT_EPOCHS);
  const snapshots: MlpEpochSnapshot[] = [];
  const lossCurve: MlpLossPoint[] = [];

  const initialSnap = buildSnapshot(
    0,
    samples,
    activation,
    wHidden,
    bHidden,
    wOut,
    bOut,
  );
  snapshots.push(initialSnap);
  lossCurve.push({ epoch: 0, mse: initialSnap.mse });

  const gWH0 = new Float64Array(safeHidden);
  const gWH1 = new Float64Array(safeHidden);
  const gBH = new Float64Array(safeHidden);
  const gWO = new Float64Array(safeHidden);
  const zH = new Float64Array(safeHidden);
  const aH = new Float64Array(safeHidden);

  const gradClip = 8;

  for (let epoch = 1; epoch <= MLP_TOTAL_EPOCHS; epoch += 1) {
    gWH0.fill(0);
    gWH1.fill(0);
    gBH.fill(0);
    gWO.fill(0);
    let gBO = 0;
    let sqSum = 0;

    for (let s = 0; s < sampleCount; s += 1) {
      const sample = samples[s];
      let zOut = bOut;

      for (let h = 0; h < safeHidden; h += 1) {
        const z = wHidden[h][0] * sample.x1 + wHidden[h][1] * sample.x2 + bHidden[h];
        const a = applyActivation(activation, z);
        zH[h] = z;
        aH[h] = a;
        zOut += wOut[h] * a;
      }

      const yHat = sigmoid(zOut);
      const err = yHat - sample.target;
      sqSum += err * err;

      // Cross-entropy gradient w.r.t. output logit: (ŷ - y) / N
      const dOut = err / sampleCount;
      gBO += dOut;

      for (let h = 0; h < safeHidden; h += 1) {
        gWO[h] += dOut * aH[h];
        const dAct = applyActivationDerivative(activation, zH[h]);
        const dHidden = dOut * wOut[h] * dAct;
        gWH0[h] += dHidden * sample.x1;
        gWH1[h] += dHidden * sample.x2;
        gBH[h] += dHidden;
      }
    }

    // Apply clipped gradient update with momentum
    const cgBO = clampNumber(gBO, -gradClip, gradClip);
    vBOut = MLP_MOMENTUM * vBOut - effectiveLr * cgBO;
    bOut = clampNumber(bOut + vBOut, -18, 18);

    for (let h = 0; h < safeHidden; h += 1) {
      const cgWO = clampNumber(gWO[h], -gradClip, gradClip);
      const cgW0 = clampNumber(gWH0[h], -gradClip, gradClip);
      const cgW1 = clampNumber(gWH1[h], -gradClip, gradClip);
      const cgBH = clampNumber(gBH[h], -gradClip, gradClip);

      vWOut[h] = MLP_MOMENTUM * vWOut[h] - effectiveLr * cgWO;
      wOut[h] = clampNumber(wOut[h] + vWOut[h], -18, 18);

      vWHidden[h][0] = MLP_MOMENTUM * vWHidden[h][0] - effectiveLr * cgW0;
      vWHidden[h][1] = MLP_MOMENTUM * vWHidden[h][1] - effectiveLr * cgW1;
      vBHidden[h] = MLP_MOMENTUM * vBHidden[h] - effectiveLr * cgBH;

      wHidden[h][0] = clampNumber(wHidden[h][0] + vWHidden[h][0], -18, 18);
      wHidden[h][1] = clampNumber(wHidden[h][1] + vWHidden[h][1], -18, 18);
      bHidden[h] = clampNumber(bHidden[h] + vBHidden[h], -18, 18);
    }

    const isSnap = snapshotSet.has(epoch);
    if (isSnap) {
      const snap = buildSnapshot(
        epoch,
        samples,
        activation,
        wHidden,
        bHidden,
        wOut,
        bOut,
      );
      snapshots.push(snap);
      lossCurve.push({ epoch, mse: snap.mse });
    } else if (epoch % 40 === 0) {
      lossCurve.push({ epoch, mse: sqSum / sampleCount });
    }
  }

  return {
    gate,
    hiddenUnits: safeHidden,
    activation,
    learningRate: safeLr,
    seed: safeSeed,
    snapshots,
    lossCurve,
    finalSnapshot: snapshots[snapshots.length - 1],
  };
}

export function computeMlpBoundaryGrid(
  snapshot: Pick<MlpEpochSnapshot, 'wHidden' | 'bHidden' | 'wOut' | 'bOut'>,
  activation: ActivationId,
  gridRes = BOUNDARY_GRID_RES,
): Float32Array {
  const safeRes = Math.max(4, Math.floor(gridRes));
  const grid = new Float32Array(safeRes * safeRes);
  const span = DOMAIN_MAX - DOMAIN_MIN;
  const hCount = snapshot.wHidden.length;

  for (let row = 0; row < safeRes; row += 1) {
    const x2 = DOMAIN_MAX - ((row + 0.5) / safeRes) * span;
    const offset = row * safeRes;
    for (let col = 0; col < safeRes; col += 1) {
      const x1 = DOMAIN_MIN + ((col + 0.5) / safeRes) * span;
      let zOut = snapshot.bOut;
      for (let h = 0; h < hCount; h += 1) {
        const z =
          snapshot.wHidden[h][0] * x1 +
          snapshot.wHidden[h][1] * x2 +
          snapshot.bHidden[h];
        zOut += snapshot.wOut[h] * applyActivation(activation, z);
      }
      grid[offset + col] = sigmoid(zOut);
    }
  }
  return grid;
}

// =============================================================================
// Preset 2: 3x3 CNN Convolution Filter & 2x2 Max Pooling (6x6 input -> 4x4 -> 2x2)
// =============================================================================

export const CNN_GRID_SIZE = 6;
export const CNN_KERNEL_SIZE = 3;
export const CNN_OUT_SIZE = CNN_GRID_SIZE - CNN_KERNEL_SIZE + 1; // 4
export const CNN_TOTAL_STEPS = CNN_OUT_SIZE * CNN_OUT_SIZE; // 16
export const CNN_POOL_SIZE = 2; // 2x2 over 4x4 feature map
export const CUSTOM_WEIGHT_MIN = -2;
export const CUSTOM_WEIGHT_MAX = 2;

export type CnnKernelId =
  | 'edge'
  | 'vertical'
  | 'horizontal'
  | 'blur'
  | 'sharpen'
  | 'custom';

export type CnnImageId = 'cross' | 'box' | 'diagonal';

export interface CnnKernelPreset {
  readonly id: CnnKernelId;
  readonly label: string;
  readonly shortLabel: string;
  readonly weights: readonly number[]; // length 9, row-major 3x3
  readonly divisor: number;
  readonly description: string;
}

export const CNN_KERNEL_IDS: readonly CnnKernelId[] = [
  'edge',
  'vertical',
  'horizontal',
  'blur',
  'sharpen',
  'custom',
];

export const DEFAULT_CUSTOM_KERNEL: readonly number[] = [
  -1, 0, 1,
  -2, 0, 2,
  -1, 0, 1,
];

export const CNN_KERNELS: Record<CnnKernelId, CnnKernelPreset> = {
  edge: {
    id: 'edge',
    label: '가장자리 검출 (라플라시안)',
    shortLabel: '가장자리',
    weights: [0, -1, 0, -1, 4, -1, 0, -1, 0],
    divisor: 1,
    description: '중심 픽셀과 상하좌우 이웃의 차이를 강조해 윤곽선을 추출합니다.',
  },
  vertical: {
    id: 'vertical',
    label: '세로선 검출',
    shortLabel: '세로선',
    weights: [-1, 0, 1, -1, 0, 1, -1, 0, 1],
    divisor: 1,
    description: '왼쪽과 오른쪽 열의 밝기 차이를 계산해 세로 경계를 강하게 반응시킵니다.',
  },
  horizontal: {
    id: 'horizontal',
    label: '가로선 검출',
    shortLabel: '가로선',
    weights: [-1, -1, -1, 0, 0, 0, 1, 1, 1],
    divisor: 1,
    description: '위쪽과 아래쪽 행의 밝기 차이를 계산해 가로 경계를 강하게 반응시킵니다.',
  },
  blur: {
    id: 'blur',
    label: '흐림 (평균 필터 ÷9)',
    shortLabel: '흐림 (÷9)',
    weights: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    divisor: 9,
    description: '3×3 영역 9칸의 합을 9로 나누어 평균을 취함으로써 경계를 부드럽게 만듭니다.',
  },
  sharpen: {
    id: 'sharpen',
    label: '선명화',
    shortLabel: '선명화',
    weights: [0, -1, 0, -1, 5, -1, 0, -1, 0],
    divisor: 1,
    description: '원본 중심 값(1)에 가장자리 차이(라플라시안)를 더해 대비를 높입니다.',
  },
  custom: {
    id: 'custom',
    label: '사용자 정의',
    shortLabel: '사용자 정의',
    weights: DEFAULT_CUSTOM_KERNEL,
    divisor: 1,
    description: '−2부터 +2까지 9개 가중치를 직접 조정해 원하는 특징 추출기를 설계합니다.',
  },
};

export interface CnnImagePreset {
  readonly id: CnnImageId;
  readonly label: string;
  readonly pixels: readonly number[]; // length 36, row-major 6x6
}

export const CNN_IMAGE_IDS: readonly CnnImageId[] = [
  'cross',
  'box',
  'diagonal',
];

export const CNN_IMAGES: Record<CnnImageId, CnnImagePreset> = {
  cross: {
    id: 'cross',
    label: '십자(+)',
    pixels: [
      0, 0, 1, 1, 0, 0,
      0, 0, 1, 1, 0, 0,
      1, 1, 1, 1, 1, 1,
      1, 1, 1, 1, 1, 1,
      0, 0, 1, 1, 0, 0,
      0, 0, 1, 1, 0, 0,
    ],
  },
  box: {
    id: 'box',
    label: '사각 테두리',
    pixels: [
      0, 0, 0, 0, 0, 0,
      0, 1, 1, 1, 1, 0,
      0, 1, 0, 0, 1, 0,
      0, 1, 0, 0, 1, 0,
      0, 1, 1, 1, 1, 0,
      0, 0, 0, 0, 0, 0,
    ],
  },
  diagonal: {
    id: 'diagonal',
    label: '대각선',
    pixels: [
      1, 0, 0, 0, 0, 0,
      0, 1, 0, 0, 0, 0,
      0, 0, 1, 0, 0, 0,
      0, 0, 0, 1, 0, 0,
      0, 0, 0, 0, 1, 0,
      0, 0, 0, 0, 0, 1,
    ],
  },
};

export function createCnnImagePixels(imageId: CnnImageId): number[] {
  return [...CNN_IMAGES[imageId].pixels];
}

export interface CnnFilterParams {
  readonly kernel: CnnKernelId;
  readonly imageId: CnnImageId;
  readonly applyRelu: boolean;
  readonly customKernel: readonly number[];
}

export const DEFAULT_CNN_FILTER_PARAMS: CnnFilterParams = {
  kernel: 'edge',
  imageId: 'cross',
  applyRelu: true,
  customKernel: [...DEFAULT_CUSTOM_KERNEL],
};

function isCnnKernelId(value: unknown): value is CnnKernelId {
  return (
    value === 'edge' ||
    value === 'vertical' ||
    value === 'horizontal' ||
    value === 'blur' ||
    value === 'sharpen' ||
    value === 'custom'
  );
}

function isCnnImageId(value: unknown): value is CnnImageId {
  return value === 'cross' || value === 'box' || value === 'diagonal';
}

function parseCustomKernel(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== 9) {
    return [...DEFAULT_CUSTOM_KERNEL];
  }
  const result: number[] = [];
  for (let i = 0; i < 9; i += 1) {
    const val = raw[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return [...DEFAULT_CUSTOM_KERNEL];
    }
    result.push(clampInt(val, CUSTOM_WEIGHT_MIN, CUSTOM_WEIGHT_MAX));
  }
  return result;
}

export function parseCnnFilterParams(raw: unknown): CnnFilterParams {
  if (!isPlainRecord(raw)) {
    return {
      ...DEFAULT_CNN_FILTER_PARAMS,
      customKernel: [...DEFAULT_CUSTOM_KERNEL],
    };
  }

  const rawKernel = getOwn(raw, 'kernel');
  const rawImage = getOwn(raw, 'imageId');
  const rawRelu = getOwn(raw, 'applyRelu');
  const rawCustom = getOwn(raw, 'customKernel');

  return {
    kernel: isCnnKernelId(rawKernel)
      ? rawKernel
      : DEFAULT_CNN_FILTER_PARAMS.kernel,
    imageId: isCnnImageId(rawImage)
      ? rawImage
      : DEFAULT_CNN_FILTER_PARAMS.imageId,
    applyRelu:
      typeof rawRelu === 'boolean'
        ? rawRelu
        : DEFAULT_CNN_FILTER_PARAMS.applyRelu,
    customKernel: parseCustomKernel(rawCustom),
  };
}

export function getActiveKernelSpec(params: CnnFilterParams): {
  weights: readonly number[];
  divisor: number;
  meta: CnnKernelPreset;
} {
  const meta = CNN_KERNELS[params.kernel];
  if (params.kernel === 'custom') {
    return {
      weights: params.customKernel,
      divisor: 1,
      meta,
    };
  }
  return {
    weights: meta.weights,
    divisor: meta.divisor,
    meta,
  };
}

export interface CnnMacTerm {
  readonly kRow: number;
  readonly kCol: number;
  readonly imgRow: number;
  readonly imgCol: number;
  readonly pixel: number;
  readonly weight: number;
  readonly product: number;
}

export interface CnnConvStep {
  readonly stepIndex: number;
  readonly outRow: number;
  readonly outCol: number;
  readonly terms: readonly CnnMacTerm[];
  readonly rawSum: number;
  readonly divisor: number;
  readonly normalized: number;
  readonly activated: number;
  readonly clampedByRelu: boolean;
}

export interface CnnFeatureMapResult {
  readonly steps: readonly CnnConvStep[];
  readonly rawMap: readonly number[];
  readonly featureMap: readonly number[];
  readonly minVal: number;
  readonly maxVal: number;
  readonly maxAbsVal: number;
  readonly zeroedByReluCount: number;
}

export interface CnnPoolCell {
  readonly poolRow: 0 | 1;
  readonly poolCol: 0 | 1;
  readonly sourceIndices: readonly [number, number, number, number];
  readonly sourceValues: readonly [number, number, number, number];
  readonly maxValue: number;
  readonly winnerIndex: number;
  readonly winnerRow: number;
  readonly winnerCol: number;
}

export function computeConvolutionStep(
  pixels: readonly number[],
  weights: readonly number[],
  divisor: number,
  outRow: number,
  outCol: number,
  applyRelu: boolean,
): CnnConvStep {
  const safeRow = clampInt(outRow, 0, CNN_OUT_SIZE - 1);
  const safeCol = clampInt(outCol, 0, CNN_OUT_SIZE - 1);
  const safeDivisor = Number.isFinite(divisor) && divisor > 0 ? divisor : 1;

  const terms: CnnMacTerm[] = [];
  let rawSum = 0;

  for (let kr = 0; kr < CNN_KERNEL_SIZE; kr += 1) {
    for (let kc = 0; kc < CNN_KERNEL_SIZE; kc += 1) {
      const imgRow = safeRow + kr;
      const imgCol = safeCol + kc;
      const pixel = pixels[imgRow * CNN_GRID_SIZE + imgCol] ?? 0;
      const weight = weights[kr * CNN_KERNEL_SIZE + kc] ?? 0;
      const product = pixel * weight;
      rawSum += product;
      terms.push({
        kRow: kr,
        kCol: kc,
        imgRow,
        imgCol,
        pixel,
        weight,
        product,
      });
    }
  }

  const normalized = rawSum / safeDivisor;
  const clampedByRelu = applyRelu && normalized < 0;
  const activated = clampedByRelu ? 0 : normalized;

  return {
    stepIndex: safeRow * CNN_OUT_SIZE + safeCol,
    outRow: safeRow,
    outCol: safeCol,
    terms,
    rawSum,
    divisor: safeDivisor,
    normalized,
    activated,
    clampedByRelu,
  };
}

export function computeFeatureMap(
  pixels: readonly number[],
  weights: readonly number[],
  divisor: number,
  applyRelu: boolean,
): CnnFeatureMapResult {
  const steps: CnnConvStep[] = [];
  const rawMap: number[] = [];
  const featureMap: number[] = [];

  let minVal = Infinity;
  let maxVal = -Infinity;
  let maxAbsVal = 0;
  let zeroedByReluCount = 0;

  for (let r = 0; r < CNN_OUT_SIZE; r += 1) {
    for (let c = 0; c < CNN_OUT_SIZE; c += 1) {
      const step = computeConvolutionStep(
        pixels,
        weights,
        divisor,
        r,
        c,
        applyRelu,
      );
      steps.push(step);
      rawMap.push(step.normalized);
      featureMap.push(step.activated);

      if (step.activated < minVal) minVal = step.activated;
      if (step.activated > maxVal) maxVal = step.activated;
      const absVal = Math.abs(step.activated);
      if (absVal > maxAbsVal) maxAbsVal = absVal;
      if (step.clampedByRelu) zeroedByReluCount += 1;
    }
  }

  return {
    steps,
    rawMap,
    featureMap,
    minVal: Number.isFinite(minVal) ? minVal : 0,
    maxVal: Number.isFinite(maxVal) ? maxVal : 0,
    maxAbsVal,
    zeroedByReluCount,
  };
}

export function computeMaxPooling2x2(
  featureMap: readonly number[],
): readonly CnnPoolCell[] {
  const cells: CnnPoolCell[] = [];

  for (let pr = 0; pr < CNN_POOL_SIZE; pr += 1) {
    for (let pc = 0; pc < CNN_POOL_SIZE; pc += 1) {
      const r0 = pr * 2;
      const c0 = pc * 2;
      const i0 = r0 * CNN_OUT_SIZE + c0;
      const i1 = r0 * CNN_OUT_SIZE + (c0 + 1);
      const i2 = (r0 + 1) * CNN_OUT_SIZE + c0;
      const i3 = (r0 + 1) * CNN_OUT_SIZE + (c0 + 1);

      const v0 = featureMap[i0] ?? 0;
      const v1 = featureMap[i1] ?? 0;
      const v2 = featureMap[i2] ?? 0;
      const v3 = featureMap[i3] ?? 0;

      const indices: readonly [number, number, number, number] = [
        i0,
        i1,
        i2,
        i3,
      ];
      const values: readonly [number, number, number, number] = [
        v0,
        v1,
        v2,
        v3,
      ];

      let bestIdx = indices[0];
      let bestVal = values[0];
      for (let k = 1; k < 4; k += 1) {
        if (values[k] > bestVal) {
          bestVal = values[k];
          bestIdx = indices[k];
        }
      }

      cells.push({
        poolRow: pr as 0 | 1,
        poolCol: pc as 0 | 1,
        sourceIndices: indices,
        sourceValues: values,
        maxValue: bestVal,
        winnerIndex: bestIdx,
        winnerRow: Math.floor(bestIdx / CNN_OUT_SIZE),
        winnerCol: bestIdx % CNN_OUT_SIZE,
      });
    }
  }

  return cells;
}

export function formatCnnValue(value: number, divisor: number): string {
  const clean = roundTo(value, 2);
  if (divisor === 1 && Math.abs(clean - Math.round(clean)) < 1e-9) {
    const intVal = Math.round(clean);
    if (intVal === 0) return '0';
    return intVal < 0 ? `−${Math.abs(intVal)}` : `${intVal}`;
  }
  const absStr = Math.abs(clean).toFixed(2);
  if (clean === 0) return '0.00';
  return clean < 0 ? `−${absStr}` : absStr;
}
