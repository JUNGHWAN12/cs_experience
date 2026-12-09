import {
  ETHICS_DEID_DATASET,
  type EthicsDeidRecord,
} from '../../content/datasets';
import { createSeededRng } from '../../lib/prng';

export const LAB_ID = 'ethics-security-lab' as const;
export const LAB_TITLE = '데이터 편향 · 디지털 윤리 · 보안 시나리오 랩';

export type EthicsSecurityPresetId = 'bias-deid-sim' | 'ethics-security-cases';

export const PRESET_LABELS: Readonly<Record<EthicsSecurityPresetId, string>> = {
  'bias-deid-sim': '표본 편향 분류 실험 · 개인정보 비식별 처리',
  'ethics-security-cases': 'AI 윤리 딜레마 · 보안 위협 진단 시나리오',
};

export const BIAS_SYNTHETIC_SOURCE_LABEL =
  '가상 교육용 시뮬레이션 데이터 (수업 체험용)';

export const SIMULATION_SAMPLE_SIZE = 400;
export const MIN_MINORITY_RATIO = 0.05;
export const MAX_MINORITY_RATIO = 0.5;
export const MINORITY_RATIO_STEP = 0.05;

export const MIN_LABEL_BIAS = 0;
export const MAX_LABEL_BIAS = 0.4;
export const LABEL_BIAS_STEP = 0.05;

export const MIN_THRESHOLD = 0.2;
export const MAX_THRESHOLD = 0.8;
export const THRESHOLD_STEP = 0.05;

export type BiasDeidSubMode = 'bias' | 'deid';
export type BiasMitigation = 'none' | 'reweight' | 'group-threshold';
export type MaskingLevel = 0 | 1 | 2 | 3;

export interface BiasDeidParams {
  minorityRatio: number;
  maskingLevel: MaskingLevel;
  subMode: BiasDeidSubMode;
  labelBias: number;
  threshold: number;
  mitigation: BiasMitigation;
}

export const DEFAULT_BIAS_DEID_PARAMS: Readonly<BiasDeidParams> = {
  minorityRatio: 0.15,
  maskingLevel: 2,
  subMode: 'bias',
  labelBias: 0.2,
  threshold: 0.5,
  mitigation: 'none',
};

export type EthicsScenarioId =
  | 'autonomous-dilemma'
  | 'recommender-bias'
  | 'phishing-triage'
  | 'ransomware-response';

export interface EthicsCasesParams {
  scenarioId: EthicsScenarioId;
}

export const DEFAULT_ETHICS_CASES_PARAMS: Readonly<EthicsCasesParams> = {
  scenarioId: 'autonomous-dilemma',
};

// =========================================================================
// Safe numeric & prototype-safe parsing utilities
// =========================================================================

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function snapStep(
  raw: unknown,
  min: number,
  max: number,
  step: number,
  fallback: number,
): number {
  const num = typeof raw === 'number' ? raw : Number.NaN;
  if (!Number.isFinite(num)) {
    return fallback;
  }
  const clamped = clamp(num, min, max);
  const steps = Math.round((clamped - min) / step);
  return Number((min + steps * step).toFixed(2));
}

export function normalizeMinorityRatio(
  raw: unknown,
  fallback = DEFAULT_BIAS_DEID_PARAMS.minorityRatio,
): number {
  return snapStep(
    raw,
    MIN_MINORITY_RATIO,
    MAX_MINORITY_RATIO,
    MINORITY_RATIO_STEP,
    fallback,
  );
}

export function normalizeLabelBias(
  raw: unknown,
  fallback = DEFAULT_BIAS_DEID_PARAMS.labelBias,
): number {
  return snapStep(raw, MIN_LABEL_BIAS, MAX_LABEL_BIAS, LABEL_BIAS_STEP, fallback);
}

export function normalizeThreshold(
  raw: unknown,
  fallback = DEFAULT_BIAS_DEID_PARAMS.threshold,
): number {
  return snapStep(raw, MIN_THRESHOLD, MAX_THRESHOLD, THRESHOLD_STEP, fallback);
}

export function normalizeMaskingLevel(
  raw: unknown,
  fallback: MaskingLevel = DEFAULT_BIAS_DEID_PARAMS.maskingLevel,
): MaskingLevel {
  const num = typeof raw === 'number' ? raw : Number.NaN;
  if (!Number.isFinite(num)) {
    return fallback;
  }
  const rounded = Math.round(clamp(num, 0, 3));
  if (rounded === 0 || rounded === 1 || rounded === 2 || rounded === 3) {
    return rounded;
  }
  return fallback;
}

export function parseBiasDeidParams(raw: unknown): BiasDeidParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_BIAS_DEID_PARAMS };
  }

  const minorityRatio = Object.hasOwn(raw, 'minorityRatio')
    ? normalizeMinorityRatio(raw.minorityRatio)
    : DEFAULT_BIAS_DEID_PARAMS.minorityRatio;

  const maskingLevel = Object.hasOwn(raw, 'maskingLevel')
    ? normalizeMaskingLevel(raw.maskingLevel)
    : DEFAULT_BIAS_DEID_PARAMS.maskingLevel;

  const rawSubMode = Object.hasOwn(raw, 'subMode') ? raw.subMode : undefined;
  const subMode: BiasDeidSubMode =
    rawSubMode === 'bias' || rawSubMode === 'deid'
      ? rawSubMode
      : DEFAULT_BIAS_DEID_PARAMS.subMode;

  const labelBias = Object.hasOwn(raw, 'labelBias')
    ? normalizeLabelBias(raw.labelBias)
    : DEFAULT_BIAS_DEID_PARAMS.labelBias;

  const threshold = Object.hasOwn(raw, 'threshold')
    ? normalizeThreshold(raw.threshold)
    : DEFAULT_BIAS_DEID_PARAMS.threshold;

  const rawMitigation = Object.hasOwn(raw, 'mitigation')
    ? raw.mitigation
    : undefined;
  const mitigation: BiasMitigation =
    rawMitigation === 'none' ||
    rawMitigation === 'reweight' ||
    rawMitigation === 'group-threshold'
      ? rawMitigation
      : DEFAULT_BIAS_DEID_PARAMS.mitigation;

  return {
    minorityRatio,
    maskingLevel,
    subMode,
    labelBias,
    threshold,
    mitigation,
  };
}

const VALID_SCENARIO_IDS: readonly EthicsScenarioId[] = [
  'autonomous-dilemma',
  'recommender-bias',
  'phishing-triage',
  'ransomware-response',
];

export function parseEthicsCasesParams(raw: unknown): EthicsCasesParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_ETHICS_CASES_PARAMS };
  }
  const rawId = Object.hasOwn(raw, 'scenarioId') ? raw.scenarioId : undefined;
  if (
    typeof rawId === 'string' &&
    VALID_SCENARIO_IDS.includes(rawId as EthicsScenarioId)
  ) {
    return { scenarioId: rawId as EthicsScenarioId };
  }
  return { ...DEFAULT_ETHICS_CASES_PARAMS };
}

export function safeRate(
  numerator: number,
  denominator: number,
): number | null {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0
  ) {
    return null;
  }
  const ratio = numerator / denominator;
  return Number.isFinite(ratio) ? ratio : null;
}

export function safeAbsDiff(
  a: number | null,
  b: number | null,
): number | null {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) {
    return null;
  }
  return Math.abs(a - b);
}

export function formatPercent(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return '정의 불가';
  }
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatPctPointGap(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return '정의 불가';
  }
  return `${(value * 100).toFixed(digits)}%p`;
}

export function computeNextSeed(currentSeed: number): number {
  const safeCurrent = Number.isFinite(currentSeed) ? currentSeed >>> 0 : 1;
  const candidate = (((safeCurrent * 1664525 + 1013904223) >>> 0) % 9999) + 1;
  return candidate === safeCurrent ? (candidate % 9999) + 1 : candidate;
}

// =========================================================================
// Sub-mode 1: Sampling & Algorithmic Bias Simulation Engine
// =========================================================================

export interface BinaryOutcomeSample {
  actual: 0 | 1;
  predicted: 0 | 1;
}

export interface GroupBiasMetrics {
  groupId: 'majority' | 'minority';
  groupLabel: string;
  count: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  accuracy: number | null;
  fpr: number | null;
  fnr: number | null;
  positiveRate: number | null;
}

export interface BiasDisparityMetrics {
  accuracyGap: number | null;
  fprGap: number | null;
  fnrGap: number | null;
  positiveRateGap: number | null;
  maxErrorGap: number | null;
}

export interface BiasSimulationInput {
  minorityRatio: number;
  labelBias: number;
  threshold: number;
  mitigation: BiasMitigation;
  seed: number;
  sampleSize?: number;
}

export interface BiasSimulationResult {
  totalCount: number;
  majority: GroupBiasMetrics;
  minority: GroupBiasMetrics;
  overall: GroupBiasMetrics;
  disparity: BiasDisparityMetrics;
  majorityThreshold: number;
  minorityThreshold: number;
  mitigation: BiasMitigation;
  seed: number;
}

export function computeGroupMetrics(
  samples: readonly BinaryOutcomeSample[],
  groupId: 'majority' | 'minority',
  groupLabel: string,
): GroupBiasMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const sample of samples) {
    if (sample.actual === 1 && sample.predicted === 1) {
      tp += 1;
    } else if (sample.actual === 0 && sample.predicted === 1) {
      fp += 1;
    } else if (sample.actual === 1 && sample.predicted === 0) {
      fn += 1;
    } else {
      tn += 1;
    }
  }

  const count = samples.length;
  return {
    groupId,
    groupLabel,
    count,
    tp,
    fp,
    fn,
    tn,
    accuracy: safeRate(tp + tn, count),
    fpr: safeRate(fp, fp + tn),
    fnr: safeRate(fn, fn + tp),
    positiveRate: safeRate(tp + fp, count),
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

interface ScoredCandidate {
  actual: 0 | 1;
  score: number;
}

function evaluateWithThreshold(
  candidates: readonly ScoredCandidate[],
  threshold: number,
  groupId: 'majority' | 'minority',
  groupLabel: string,
): GroupBiasMetrics {
  const outcomes: BinaryOutcomeSample[] = candidates.map((item) => ({
    actual: item.actual,
    predicted: item.score >= threshold ? 1 : 0,
  }));
  return computeGroupMetrics(outcomes, groupId, groupLabel);
}

function calibrateMinorityThreshold(
  minorityCandidates: readonly ScoredCandidate[],
  majorityMetrics: GroupBiasMetrics,
  baseThreshold: number,
): number {
  if (minorityCandidates.length === 0) {
    return baseThreshold;
  }

  let bestThreshold = baseThreshold;
  let bestObjective = Number.POSITIVE_INFINITY;

  for (let step = 5; step <= 95; step += 1) {
    const candidateT = Number((step / 100).toFixed(2));
    const m = evaluateWithThreshold(
      minorityCandidates,
      candidateT,
      'minority',
      '소수 집단 (B)',
    );
    const prGap = safeAbsDiff(majorityMetrics.positiveRate, m.positiveRate) ?? 0;
    const fnrGap = safeAbsDiff(majorityMetrics.fnr, m.fnr) ?? 0;
    const fprGap = safeAbsDiff(majorityMetrics.fpr, m.fpr) ?? 0;
    const accPenalty = m.accuracy !== null ? (1 - m.accuracy) * 0.15 : 0;
    const objective = prGap + 0.9 * fnrGap + 0.6 * fprGap + accPenalty;

    if (objective < bestObjective - 1e-12) {
      bestObjective = objective;
      bestThreshold = candidateT;
    }
  }

  return bestThreshold;
}

export function simulateBiasExperiment(
  input: BiasSimulationInput,
): BiasSimulationResult {
  const totalCount = Math.max(
    20,
    Math.round(input.sampleSize ?? SIMULATION_SAMPLE_SIZE),
  );
  const minorityRatio = normalizeMinorityRatio(input.minorityRatio);
  const labelBias = normalizeLabelBias(input.labelBias);
  const threshold = normalizeThreshold(input.threshold);
  const mitigation = input.mitigation;
  const rng = createSeededRng(input.seed >>> 0);

  const minorityCount = clamp(
    Math.round(totalCount * minorityRatio),
    1,
    totalCount - 1,
  );
  const scarcity = clamp((0.5 - minorityRatio) / 0.45, 0, 1);

  const majorityCandidates: ScoredCandidate[] = [];
  const minorityCandidates: ScoredCandidate[] = [];

  for (let i = 0; i < totalCount; i += 1) {
    const zSignal = sampleStandardNormal(rng);
    const zOutcomeNoise = sampleStandardNormal(rng);
    const zModelNoise = sampleStandardNormal(rng);

    // Identical underlying capability distribution across Group A and Group B
    const trueSignal = clamp(0.5 + 0.22 * zSignal, 0.02, 0.98);
    const actual: 0 | 1 = trueSignal + 0.07 * zOutcomeNoise >= 0.5 ? 1 : 0;
    const isMinority = i < minorityCount;

    if (!isMinority) {
      const majBiasBoost =
        mitigation === 'reweight' ? 0.02 * labelBias : 0.08 * labelBias;
      const score = clamp(
        0.5 + 0.88 * (trueSignal - 0.5) + majBiasBoost + 0.1 * zModelNoise,
        0,
        1,
      );
      majorityCandidates.push({ actual, score });
    } else if (mitigation === 'reweight') {
      // Reweighting/resampling reduces scarcity degradation & historical label drift
      const signalSlope = 0.88 - 0.05 * scarcity;
      const scoreShift = -0.025 * scarcity - 0.14 * labelBias;
      const noiseScale = 0.1 + 0.04 * scarcity;
      const score = clamp(
        0.5 + signalSlope * (trueSignal - 0.5) + scoreShift + noiseScale * zModelNoise,
        0,
        1,
      );
      minorityCandidates.push({ actual, score });
    } else {
      // Both 'none' and 'group-threshold' share the same biased model scores;
      // 'group-threshold' adjusts the decision threshold for Group B afterward.
      const signalSlope = 0.88 - 0.26 * scarcity;
      const scoreShift = -0.15 * scarcity - 0.68 * labelBias;
      const noiseScale = 0.1 + 0.17 * scarcity;
      const score = clamp(
        0.5 + signalSlope * (trueSignal - 0.5) + scoreShift + noiseScale * zModelNoise,
        0,
        1,
      );
      minorityCandidates.push({ actual, score });
    }
  }

  const majorityThreshold = threshold;
  const majority = evaluateWithThreshold(
    majorityCandidates,
    majorityThreshold,
    'majority',
    '다수 집단 (A)',
  );

  const minorityThreshold =
    mitigation === 'group-threshold'
      ? calibrateMinorityThreshold(minorityCandidates, majority, threshold)
      : threshold;

  const minority = evaluateWithThreshold(
    minorityCandidates,
    minorityThreshold,
    'minority',
    '소수 집단 (B)',
  );

  const allOutcomes: BinaryOutcomeSample[] = [
    ...majorityCandidates.map((item) => ({
      actual: item.actual,
      predicted: (item.score >= majorityThreshold ? 1 : 0) as 0 | 1,
    })),
    ...minorityCandidates.map((item) => ({
      actual: item.actual,
      predicted: (item.score >= minorityThreshold ? 1 : 0) as 0 | 1,
    })),
  ];

  const overall = computeGroupMetrics(allOutcomes, 'majority', '전체 집단');

  const accuracyGap = safeAbsDiff(majority.accuracy, minority.accuracy);
  const fprGap = safeAbsDiff(majority.fpr, minority.fpr);
  const fnrGap = safeAbsDiff(majority.fnr, minority.fnr);
  const positiveRateGap = safeAbsDiff(
    majority.positiveRate,
    minority.positiveRate,
  );
  const nonNullErrorGaps = [fprGap, fnrGap].filter(
    (v): v is number => v !== null,
  );
  const maxErrorGap =
    nonNullErrorGaps.length > 0 ? Math.max(...nonNullErrorGaps) : null;

  return {
    totalCount,
    majority,
    minority,
    overall,
    disparity: {
      accuracyGap,
      fprGap,
      fnrGap,
      positiveRateGap,
      maxErrorGap,
    },
    majorityThreshold,
    minorityThreshold,
    mitigation,
    seed: input.seed >>> 0,
  };
}

export const MITIGATION_LABELS: Readonly<Record<BiasMitigation, string>> = {
  none: '완화 없음',
  reweight: '소수 집단 가중치 보정 · 리샘플링',
  'group-threshold': '집단별 공정 임계값 점검',
};

// =========================================================================
// Sub-mode 2: Personal Data De-identification & k-Anonymity Engine
// =========================================================================

export interface DeidTechniqueFlags {
  removeDirectId: boolean;
  pseudonymize: boolean;
  maskName: boolean;
  generalizeAge: boolean;
  generalizeRegion: boolean;
  suppressGender: boolean;
}

export const MASKING_LEVEL_META: Readonly<
  Record<
    MaskingLevel,
    {
      label: string;
      shortLabel: string;
      description: string;
      flags: DeidTechniqueFlags;
    }
  >
> = {
  0: {
    label: '0단계 · 원본 데이터',
    shortLabel: '0단계 원본',
    description: '이름·회원번호(직접 식별자)와 세부 준식별자가 모두 노출된 상태입니다.',
    flags: {
      removeDirectId: false,
      pseudonymize: false,
      maskName: false,
      generalizeAge: false,
      generalizeRegion: false,
      suppressGender: false,
    },
  },
  1: {
    label: '1단계 · 가명처리',
    shortLabel: '1단계 가명처리',
    description:
      '이름·회원번호를 가명(참여자-01, PID-01)으로 바꾸지만, 나이·행정동·성별 조합으로 여전히 8명이 유일(k=1)하게 식별됩니다.',
    flags: {
      removeDirectId: false,
      pseudonymize: true,
      maskName: false,
      generalizeAge: false,
      generalizeRegion: false,
      suppressGender: false,
    },
  },
  2: {
    label: '2단계 · 마스킹 + 범주화',
    shortLabel: '2단계 마스킹+범주화',
    description:
      '회원번호 삭제·이름 마스킹과 함께 나이를 10대 후반으로, 행정동을 북부/남부 권역으로 범주화해 k=2 익명성을 확보합니다.',
    flags: {
      removeDirectId: true,
      pseudonymize: false,
      maskName: true,
      generalizeAge: true,
      generalizeRegion: true,
      suppressGender: false,
    },
  },
  3: {
    label: '3단계 · 강화 범주화 · 억제',
    shortLabel: '3단계 강화 범주화·억제',
    description:
      '직접 식별자 완전 삭제와 나이·지역 범주화에 성별 억제(*)까지 더해 k=6 익명성을 달성하지만 성별 분석 유용성은 줄어듭니다.',
    flags: {
      removeDirectId: true,
      pseudonymize: false,
      maskName: false,
      generalizeAge: true,
      generalizeRegion: true,
      suppressGender: true,
    },
  },
};

export function getFlagsForMaskingLevel(
  level: MaskingLevel,
): DeidTechniqueFlags {
  return { ...MASKING_LEVEL_META[level].flags };
}

export function detectMatchingMaskingLevel(
  flags: DeidTechniqueFlags,
): MaskingLevel | null {
  const levels: readonly MaskingLevel[] = [0, 1, 2, 3];
  for (const level of levels) {
    const preset = MASKING_LEVEL_META[level].flags;
    if (
      preset.removeDirectId === flags.removeDirectId &&
      preset.pseudonymize === flags.pseudonymize &&
      preset.maskName === flags.maskName &&
      preset.generalizeAge === flags.generalizeAge &&
      preset.generalizeRegion === flags.generalizeRegion &&
      preset.suppressGender === flags.suppressGender
    ) {
      return level;
    }
  }
  return null;
}

export interface TransformedDeidRow {
  id: string;
  nameDisplay: string;
  memberCodeDisplay: string;
  ageDisplay: string;
  regionDisplay: string;
  genderDisplay: string;
  bookCategory: string;
  visitsPerMonth: number;
  equivalenceKey: string;
  kSize: number;
  reidRisk: boolean;
}

export interface DeidentificationResult {
  rows: readonly TransformedDeidRow[];
  totalRows: number;
  minK: number;
  maxK: number;
  uniqueRiskCount: number;
  equivalenceClassCount: number;
  directIdentifierExposed: boolean;
  nameExposed: boolean;
  memberCodeExposed: boolean;
  utilityPercent: number;
  privacyGradeLabel: string;
  pitfallWarning: string | null;
  matchedLevel: MaskingLevel | null;
}

function generalizeAgeLabel(age: number): string {
  if (age >= 15 && age <= 19) {
    return '10대 후반';
  }
  const decade = Math.floor(age / 10) * 10;
  return `${decade}대`;
}

export function evaluateDeidentification(
  flags: DeidTechniqueFlags,
  records: readonly EthicsDeidRecord[] = ETHICS_DEID_DATASET.records,
): DeidentificationResult {
  const nameExposed =
    !flags.maskName && !flags.pseudonymize && !flags.removeDirectId;
  const memberCodeExposed = !flags.removeDirectId && !flags.pseudonymize;
  const directIdentifierExposed = nameExposed || memberCodeExposed;

  const staged = records.map((record, index) => {
    const seq = String(index + 1).padStart(2, '0');
    const nameDisplay = flags.maskName
      ? `${record.name.slice(0, 1)}**`
      : flags.pseudonymize
        ? `참여자-${seq}`
        : flags.removeDirectId
          ? '삭제됨'
          : record.name;

    const memberCodeDisplay = flags.removeDirectId
      ? '삭제됨'
      : flags.pseudonymize
        ? `PID-${seq}`
        : record.memberCode;

    const ageDisplay = flags.generalizeAge
      ? generalizeAgeLabel(record.age)
      : `${record.age}세`;

    const regionDisplay = flags.generalizeRegion
      ? record.regionDistrict
      : record.regionNeighborhood;

    const genderDisplay = flags.suppressGender ? '*' : record.gender;

    const equivalenceKey = directIdentifierExposed
      ? `DIRECT:${record.id}`
      : `${ageDisplay}|${regionDisplay}|${genderDisplay}`;

    return {
      id: record.id,
      nameDisplay,
      memberCodeDisplay,
      ageDisplay,
      regionDisplay,
      genderDisplay,
      bookCategory: record.bookCategory,
      visitsPerMonth: record.visitsPerMonth,
      equivalenceKey,
    };
  });

  const groupCounts = new Map<string, number>();
  for (const item of staged) {
    groupCounts.set(
      item.equivalenceKey,
      (groupCounts.get(item.equivalenceKey) ?? 0) + 1,
    );
  }

  const rows: TransformedDeidRow[] = staged.map((item) => {
    const kSize = groupCounts.get(item.equivalenceKey) ?? 1;
    return {
      ...item,
      kSize,
      reidRisk: directIdentifierExposed || kSize <= 1,
    };
  });

  const totalRows = rows.length;
  const kValues = rows.map((row) => row.kSize);
  const minK = totalRows > 0 ? Math.min(...kValues) : 0;
  const maxK = totalRows > 0 ? Math.max(...kValues) : 0;
  const uniqueRiskCount = rows.filter((row) => row.reidRisk).length;
  const equivalenceClassCount = groupCounts.size;

  // Information utility score (0..100): balances analytical usefulness vs privacy generalization
  let idUtility = 0;
  if (nameExposed && memberCodeExposed) {
    idUtility = 14;
  } else if (flags.pseudonymize) {
    idUtility = 12;
  } else if (nameExposed || memberCodeExposed) {
    idUtility = 8;
  } else if (flags.maskName) {
    idUtility = 4;
  }

  const ageUtility = flags.generalizeAge ? 6 : 16;
  const regionUtility = flags.generalizeRegion ? 10 : 20;
  const genderUtility = flags.suppressGender ? 0 : 14;
  const utilityPercent = 36 + idUtility + ageUtility + regionUtility + genderUtility;

  let privacyGradeLabel = '직접 식별 위험 (비식별 미흡)';
  if (!directIdentifierExposed) {
    if (minK >= 5) {
      privacyGradeLabel = `강화 익명성 확보 (k = ${minK})`;
    } else if (minK >= 2) {
      privacyGradeLabel = `기본 k-익명성 충족 (k = ${minK})`;
    } else {
      privacyGradeLabel = `준식별자 재식별 위험 (${uniqueRiskCount}건 유일)`;
    }
  }

  let pitfallWarning: string | null = null;
  if (directIdentifierExposed) {
    if (!nameExposed && memberCodeExposed) {
      pitfallWarning =
        '이름을 가렸더라도 회원번호(직접 식별자)가 그대로 남아 있어 모든 행(12건)이 즉시 식별됩니다.';
    } else if (nameExposed && !memberCodeExposed) {
      pitfallWarning =
        '회원번호를 처리했더라도 실명(직접 식별자)이 노출되어 모든 행(12건)이 즉시 식별됩니다.';
    } else {
      pitfallWarning =
        '직접 식별자(이름·회원번호)가 그대로 포함되어 있어 개인정보 공개·공유가 불가능한 상태입니다.';
    }
  } else if (uniqueRiskCount > 0) {
    pitfallWarning = `직접 식별자는 제거·가명화했지만, 준식별자(나이·지역·성별) 조합이 유일한 ${uniqueRiskCount}건(k=1)은 외부 정보와 결합 시 재식별될 위험이 큽니다.`;
  } else if (flags.maskName) {
    pitfallWarning =
      '참고: 본 실습은 준식별자 3항목 기준 k-익명성을 계산합니다. 실제 공개 데이터에 희귀 성씨가 있다면 "성+**" 마스킹도 준식별자로 악용될 수 있어 완전 삭제·가명화가 더 안전합니다.';
  }

  return {
    rows,
    totalRows,
    minK,
    maxK,
    uniqueRiskCount,
    equivalenceClassCount,
    directIdentifierExposed,
    nameExposed,
    memberCodeExposed,
    utilityPercent,
    privacyGradeLabel,
    pitfallWarning,
    matchedLevel: detectMatchingMaskingLevel(flags),
  };
}

// =========================================================================
// Preset 2: Ethics & Security Decision Scenarios + Threat-Defense Matching
// =========================================================================

export type ChoiceStance = 'balanced' | 'tradeoff' | 'risky';

export interface StakeholderImpacts {
  user: string;
  developer: string;
  society: string;
  vulnerable: string;
}

export interface ScenarioChoice {
  id: 'a' | 'b' | 'c';
  label: string;
  detail: string;
  tags: readonly string[];
  stance: ChoiceStance;
  consequence: string;
  tradeoff: string;
  impacts: StakeholderImpacts;
}

export interface ScenarioStage {
  id: string;
  stepNumber: number;
  title: string;
  prompt: string;
  choices: readonly ScenarioChoice[];
}

export interface EthicsSecurityScenario {
  id: EthicsScenarioId;
  category: 'ethics' | 'security';
  categoryLabel: string;
  title: string;
  shortTitle: string;
  summary: string;
  context: string;
  baselineImpacts: StakeholderImpacts;
  stages: readonly ScenarioStage[];
}

export const ETHICS_SECURITY_SCENARIOS: readonly EthicsSecurityScenario[] = [
  {
    id: 'autonomous-dilemma',
    category: 'ethics',
    categoryLabel: 'AI 윤리 딜레마',
    title: '자율주행 AI 판단 딜레마',
    shortTitle: '자율주행 딜레마',
    summary:
      '빗길 야간 횡단보도에서 제동 거리가 부족한 자율주행 셔틀의 주행 정책, 투명성 공개, 사고 책임 배분을 설계합니다.',
    context:
      '학교 인근을 운행하는 가상 자율주행 셔틀이 폭우 속에서 급작스럽게 진입한 보행자를 감지했습니다. 완벽한 회피가 어려운 극한 상황에 대비해, 개발팀과 학교 운영위원회는 사전 안전 설계·투명성·책임 기준을 정해야 합니다.',
    baselineImpacts: {
      user: '탑승 학생은 신속하고 안전한 등하교를 기대합니다.',
      developer: '안전 기준 충족과 기술 신뢰도 확보 사이의 의사결정이 필요합니다.',
      society: '도로 보행자와 지역 주민의 공공 안전 신뢰가 걸려 있습니다.',
      vulnerable: '어린이·고령자·휠체어 이용자처럼 회피 속도가 느린 보행자가 가장 큰 위험에 노출됩니다.',
    },
    stages: [
      {
        id: 'auto-1',
        stepNumber: 1,
        title: '1단계 · 위험 상황 주행 정책 설계',
        prompt:
          '예측하기 어려운 횡단보도 돌발 상황에 대비해 자율주행 제어 정책의 최우선 기준을 어떻게 설정할까요?',
        choices: [
          {
            id: 'a',
            label: '스쿨존 감속·안전거리 확장으로 딜레마 자체 예방',
            detail:
              '비·야간·스쿨존에서는 속도를 크게 낮춰 항상 정지 가능 거리를 확보하도록 보수적 제어 정책을 적용한다.',
            tags: ['안전성', '예방', '책임성'],
            stance: 'balanced',
            consequence:
              '충돌 선택을 강요받는 극한 상황 자체를 대폭 줄여 보행자와 탑승자 모두의 생명을 지킬 가능성이 가장 높습니다.',
            tradeoff:
              '운행 시간이 소폭 늘어나고 배차 효율이 다소 떨어질 수 있습니다.',
            impacts: {
              user: '등하교 시간이 몇 분 늘지만 급정거·사고 위험이 크게 줄어듭니다.',
              developer: '운행 효율 지표는 소폭 낮아지지만 안전 검증 통과율이 높아집니다.',
              society: '스쿨존 보행자 사고 예방에 기여해 사회적 수용성이 높아집니다.',
              vulnerable: '돌발 상황에서도 제동 여유가 커져 어린이·고령자 보호 효과가 큽니다.',
            },
          },
          {
            id: 'b',
            label: '탑승자 보호 최우선 고정 규칙 적용',
            detail:
              '차량 구매·탑승 계약자를 보호하기 위해 어떤 경우에도 급선회하지 않고 탑승자 충격 최소화를 우선한다.',
            tags: ['안전성'],
            stance: 'risky',
            consequence:
              '차량 외부 보행자에게 피해가 전가될 위험이 커져 공공 도로 운행 허가와 사회적 신뢰를 잃을 수 있습니다.',
            tradeoff:
              '탑승자 보호는 강조되지만 취약 도로 이용자의 생명권과 공정성이 심각하게 훼손됩니다.',
            impacts: {
              user: '탑승자는 단기적 안도감을 느낄 수 있으나 사회적 비판에 직면합니다.',
              developer: '외부 피해 발생 시 막대한 법적·윤리적 책임 분쟁이 발생할 수 있습니다.',
              society: '도로 위 보행자의 불신이 커져 자율주행 도입 자체가 저지될 수 있습니다.',
              vulnerable: '방어 수단이 없는 보행자·어린이에게 일방적 위험이 전가됩니다.',
            },
          },
          {
            id: 'c',
            label: '보행자·취약 이용자 보호 우선 + 긴급 제동 병행',
            detail:
              '충돌 불가피 시 차체 보호장치가 없는 외부 보행자 피해 최소화를 우선하되, 탑승자 안전벨트·에어백 연동을 강화한다.',
            tags: ['공정성', '안전성'],
            stance: 'tradeoff',
            consequence:
              '무방비 보행자에 대한 공정한 보호 원칙을 세우지만, 탑승자의 심리적 저항과 사전 동의 절차가 필수적입니다.',
            tradeoff:
              '윤리적 정당성은 높으나 이용자가 정책을 충분히 이해하고 동의하도록 투명한 안내가 동반되어야 합니다.',
            impacts: {
              user: '안전장치 연동으로 보호받지만 정책에 대한 충분한 설명과 동의가 필요합니다.',
              developer: '보행자 감지 정확도와 충돌 회피 알고리즘의 고도화 부담이 커집니다.',
              society: '공공 안전을 존중하는 윤리 기준으로 사회적 합의 형성에 유리합니다.',
              vulnerable: '보호 장구가 없는 어린이·보행자의 생존 가능성이 크게 높아집니다.',
            },
          },
        ],
      },
      {
        id: 'auto-2',
        stepNumber: 2,
        title: '2단계 · 판단 기준 투명성과 설명 가능성',
        prompt:
          '자율주행 시스템의 위험 감지 한계와 의사결정 원칙을 이용자·시민에게 어느 수준까지 공개할까요?',
        choices: [
          {
            id: 'a',
            label: '알고리즘 원칙·작동 한계 사전 공개 및 제3자 감사',
            detail:
              '폭우·역광 등 센서 한계와 주행 판단 원칙을 이해하기 쉽게 공개하고 독립 안전 기관의 검증 보고서를 게시한다.',
            tags: ['투명성', '책임성', '안전성'],
            stance: 'balanced',
            consequence:
              '이용자가 시스템의 한계를 정확히 알고 과신을 피할 수 있으며, 외부 검증으로 잠재 결함을 조기에 보완할 수 있습니다.',
            tradeoff:
              '외부 감사 비용과 문서화 작업이 늘어나고 초기 출시 일정이 지연될 수 있습니다.',
            impacts: {
              user: '언제 수동 개입이 필요한지 명확히 알아 안전하게 이용할 수 있습니다.',
              developer: '검증 비용은 들지만 장기적 브랜드 신뢰와 법적 방어력을 확보합니다.',
              society: '공공 교통 수단의 투명한 검증 문화가 정착됩니다.',
              vulnerable: '센서가 약한 환경(휠체어·소형 보행자 등)을 우선 점검받을 수 있습니다.',
            },
          },
          {
            id: 'b',
            label: '핵심 기술 보호를 이유로 판단 기준 전면 비공개',
            detail:
              '경쟁사 유출을 막기 위해 판단 기준과 센서 한계를 비공개로 유지하고 "안전 인증 완료" 문구만 안내한다.',
            tags: ['프라이버시'],
            stance: 'risky',
            consequence:
              '이용자가 자율주행 기능을 과신해 사고 위험이 커지고, 사고 시 원인을 검증할 수 없는 블랙박스 문제가 생깁니다.',
            tradeoff:
              '단기 영업비밀 보호에는 유리하나 투명성과 책임성이 크게 훼손됩니다.',
            impacts: {
              user: '시스템 한계를 몰라 악천후에도 과도하게 의존할 위험이 큽니다.',
              developer: '사고 발생 시 은폐 의혹으로 더 큰 신뢰 추락을 겪을 수 있습니다.',
              society: '공공 도로의 안전 기준을 시민이 검증할 방법이 사라집니다.',
              vulnerable: '특정 집단에 대한 인식 오류를 사전에 발견하고 시정하기 어렵습니다.',
            },
          },
          {
            id: 'c',
            label: '핵심 요약 안내만 제공하고 상세 검증은 내부 보관',
            detail:
              '일반 안내문으로 기본 수칙만 설명하고, 상세한 위험 상황 시뮬레이션 결과는 내부 위원회만 열람한다.',
            tags: ['투명성'],
            stance: 'tradeoff',
            consequence:
              '기본 정보는 전달되지만 외부 전문가의 독립 점검이 빠져 사각지대가 남을 수 있습니다.',
            tradeoff:
              '공개 부담은 줄지만 이해관계자의 신뢰를 완전히 얻기에는 한계가 있습니다.',
            impacts: {
              user: '기초 주의사항은 파악하지만 구체적 오류 조건은 알기 어렵습니다.',
              developer: '내부 관리 효율은 높으나 사고 시 독립 검증 부재가 지적됩니다.',
              society: '부분적 투명성에 머물러 공공 정책 합의 속도가 느려집니다.',
              vulnerable: '드문 보행자 유형의 인식 누락이 뒤늦게 드러날 수 있습니다.',
            },
          },
        ],
      },
      {
        id: 'auto-3',
        stepNumber: 3,
        title: '3단계 · 사고 발생 시 책임 배분과 재발 방지',
        prompt:
          '경미한 접촉 사고가 실제로 발생했을 때, 주행 기록 활용과 책임 규명 절차를 어떻게 운영할까요?',
        choices: [
          {
            id: 'a',
            label: '주행 로그 분석 기반 역할별 책임 분담 및 개선 의무화',
            detail:
              '개인식별정보를 비식별 처리한 센서·판단 로그를 검증해 제조사·운영자·감독자 책임을 명확히 하고 취약 구간을 개선한다.',
            tags: ['책임성', '프라이버시', '안전성'],
            stance: 'balanced',
            consequence:
              '객관적 데이터로 공정하게 책임을 가리고, 보행자 프라이버시를 지키면서 재발 방지 업데이트까지 연결할 수 있습니다.',
            tradeoff:
              '로그 비식별 처리와 다기관 협의 절차가 필요해 초기 처리 시간이 걸립니다.',
            impacts: {
              user: '명확한 보상·개선 절차가 보장되어 신뢰가 유지됩니다.',
              developer: '결함 원인을 정확히 파악해 알고리즘 안전성을 높일 수 있습니다.',
              society: 'AI 사고 책임 기준의 선례가 마련되어 제도 정비가 촉진됩니다.',
              vulnerable: '유사 취약 구간에서 반복 사고가 일어나는 것을 방지할 수 있습니다.',
            },
          },
          {
            id: 'b',
            label: '알고리즘 자율 판단을 이유로 인간 책임 면제',
            detail:
              'AI가 스스로 결정한 결과이므로 개발사와 운영 기관에는 법적 책임이 없다고 약관에 명시한다.',
            tags: ['책임성'],
            stance: 'risky',
            consequence:
              'AI는 법적·도덕적 책임을 질 수 없으므로 피해자가 구제받지 못하고 안전 개선 동기도 사라집니다.',
            tradeoff:
              '기업의 단기 손실은 피하려 하지만 사회적 책임 공백을 초래합니다.',
            impacts: {
              user: '피해 구제 경로가 막혀 큰 불이익을 겪게 됩니다.',
              developer: '안전 투자 유인이 약화되고 강한 규제 제재를 받게 됩니다.',
              society: '기술 전반에 대한 불신과 갈등이 증폭됩니다.',
              vulnerable: '법적 대응력이 약한 피해자가 가장 큰 고통을 겪습니다.',
            },
          },
          {
            id: 'c',
            label: '사고 주변 모든 원본 영상을 무제한 공개해 자체 검증',
            detail:
              '투명성을 극대화한다며 차량 주변 보행자 얼굴과 번호판이 담긴 원본 블랙박스 영상을 온라인에 그대로 공개한다.',
            tags: ['투명성', '프라이버시'],
            stance: 'tradeoff',
            consequence:
              '사고 경위는 알려지지만 무관한 행인의 얼굴과 동선 등 민감한 개인정보가 침해되는 2차 피해가 발생합니다.',
            tradeoff:
              '투명성을 추구할 때도 개인정보 비식별 처리(모자이크·가명화)가 반드시 병행되어야 합니다.',
            impacts: {
              user: '사고 상황은 투명해지지만 본인 영상 유출 우려가 생깁니다.',
              developer: '개인정보 보호법 위반 소송 위험에 노출됩니다.',
              society: '투명성과 프라이버시 간 균형 붕괴 논란이 발생합니다.',
              vulnerable: '사고 현장 인근 아동·행인의 신원이 노출될 위험이 큽니다.',
            },
          },
        ],
      },
    ],
  },
  {
    id: 'recommender-bias',
    category: 'ethics',
    categoryLabel: '데이터 편향 · AI 윤리',
    title: '추천 알고리즘 필터버블 · 확증편향',
    shortTitle: '추천 알고리즘 편향',
    summary:
      '청소년 이용률이 높은 콘텐츠 플랫폼에서 클릭률 중심 추천이 만든 필터버블·확증편향을 점검하고 개선합니다.',
    context:
      '가상 학습·영상 플랫폼의 추천 모델이 체류 시간을 늘리기 위해 점점 더 자극적이고 한쪽 시각에 치우친 영상만 노출하고 있습니다. 학부모와 학생회에서 확증편향과 개인정보 과다 수집 우려를 제기했습니다.',
    baselineImpacts: {
      user: '학생은 흥미로운 콘텐츠를 쉽게 찾고 싶지만 편향된 정보에 갇힐 위험이 있습니다.',
      developer: '서비스 활성도(체류 시간)와 건강한 정보 생태계 사이의 균형이 과제입니다.',
      society: '균형 잡힌 공론장과 건강한 디지털 시민 문화 유지가 중요합니다.',
      vulnerable: '비판적 미디어 판별 경험이 적은 청소년이 자극적 추천에 더 쉽게 영향을 받습니다.',
    },
    stages: [
      {
        id: 'rec-1',
        stepNumber: 1,
        title: '1단계 · 추천 모델 최적화 목표 재설계',
        prompt:
          '체류 시간만 극대화하던 기존 추천 목적 함수를 어떻게 개편할까요?',
        choices: [
          {
            id: 'a',
            label: '관련성 + 관점 다양성 + 출처 신뢰도 다중 목표 반영',
            detail:
              '사용자 관심사와 함께 서로 다른 관점·검증된 교육 자료를 일정 비율 섞어 추천하고 자극적 낚시성 콘텐츠에 감점을 준다.',
            tags: ['공정성', '안전성', '책임성'],
            stance: 'balanced',
            consequence:
              '관심사를 존중하면서도 필터버블을 완화해 균형 잡힌 정보 탐색을 돕습니다.',
            tradeoff:
              '단기 클릭률과 체류 시간이 다소 감소할 수 있지만 장기 이용 만족도가 높아집니다.',
            impacts: {
              user: '흥미로운 주제와 함께 폭넓은 시각을 접하며 확증편향을 줄일 수 있습니다.',
              developer: '단기 광고 수익은 소폭 줄 수 있으나 장기 신뢰도와 유지율이 상승합니다.',
              society: '극단화와 가짜뉴스 확산 속도가 눈에 띄게 완화됩니다.',
              vulnerable: '청소년이 자극적 알고리즘 고리에 빠지는 위험이 크게 줄어듭니다.',
            },
          },
          {
            id: 'b',
            label: '체류 시간·클릭률 단독 최적화 유지',
            detail:
              '사용자가 많이 누르는 콘텐츠가 곧 원하는 콘텐츠이므로 기존 클릭률 극대화 알고리즘을 그대로 유지한다.',
            tags: ['공정성'],
            stance: 'risky',
            consequence:
              '과거 클릭 편향이 다시 학습 데이터로 피드백되어 필터버블과 확증편향이 갈수록 심화됩니다.',
            tradeoff:
              '단기 조회수는 높지만 허위정보 확산과 청소년 정서 피해가 커집니다.',
            impacts: {
              user: '비슷한 주장만 반복 시청하며 다른 관점을 접할 기회를 잃습니다.',
              developer: '단기 지표는 높지만 사회적 비판과 규제 위험이 누적됩니다.',
              society: '집단 간 인식 격차와 정보 양극화가 심화됩니다.',
              vulnerable: '미디어 리터러시가 형성 중인 학생에게 편향된 인식이 고착됩니다.',
            },
          },
          {
            id: 'c',
            label: '개인화 추천 전면 폐지 및 최신순 일괄 나열',
            detail:
              '편향 가능성을 없애기 위해 모든 개인화 추천을 중단하고 업로드 시각 순서로만 콘텐츠를 보여 준다.',
            tags: ['공정성', '프라이버시'],
            stance: 'tradeoff',
            consequence:
              '알고리즘 확증편향은 줄어들지만, 방대한 정보 속에서 유용한 학습 자료를 찾기 어려워지고 도배성 게시물이 상위 노출됩니다.',
            tradeoff:
              '단순하고 투명하지만 정보 탐색 효율성과 품질 선별 기능이 크게 떨어집니다.',
            impacts: {
              user: '원하는 학습 영상을 직접 검색해야 하는 수고가 크게 늘어납니다.',
              developer: '서비스 편의성이 하락해 이용자 이탈이 발생할 수 있습니다.',
              society: '필터버블은 줄지만 스팸·도배 게시물 관리가 새로운 과제가 됩니다.',
              vulnerable: '검색 키워드를 잘 모르는 초보 이용자가 양질의 자료를 놓치기 쉽습니다.',
            },
          },
        ],
      },
      {
        id: 'rec-2',
        stepNumber: 2,
        title: '2단계 · 추천 근거 설명과 사용자 통제권',
        prompt:
          '이용자가 추천 결과를 이해하고 스스로 조절할 수 있도록 어떤 기능을 제공할까요?',
        choices: [
          {
            id: 'a',
            label: '추천 사유 배지 + 관심사 초기화 + 다양성 조절 제공',
            detail:
              '각 카드에 "최근 시청한 주제 기반" 등 추천 근거를 표시하고, 원클릭 이력 초기화와 다양한 주제 탐색 모드를 제공한다.',
            tags: ['투명성', '프라이버시', '공정성'],
            stance: 'balanced',
            consequence:
              '이용자가 알고리즘의 작동 원리를 인지하고 스스로 정보 편식을 교정할 주도권을 갖게 됩니다.',
            tradeoff:
              '인터페이스 설계와 설명 문구 생성에 추가 개발 비용이 들어갑니다.',
            impacts: {
              user: '추천 이유를 이해하고 원치 않는 편향 흐름을 직접 끊을 수 있습니다.',
              developer: '투명한 UX로 플랫폼의 윤리적 경쟁력을 높일 수 있습니다.',
              society: '시민의 알고리즘 리터러시가 자연스럽게 향상됩니다.',
              vulnerable: '청소년·보호자가 함께 안전한 탐색 강도를 쉽게 설정할 수 있습니다.',
            },
          },
          {
            id: 'b',
            label: '추천 원리 비공개 및 자동 재생 기본 고정',
            detail:
              '복잡한 설정을 숨기고 다음 영상을 끊임없이 자동 재생해 이용자가 화면을 떠나지 않도록 유도한다.',
            tags: ['투명성'],
            stance: 'risky',
            consequence:
              '다크 패턴으로 인해 비자발적 과몰입과 수동적 정보 소비가 심해집니다.',
            tradeoff:
              '체류 시간은 늘어나지만 이용자 자율성과 디지털 웰빙이 심각하게 훼손됩니다.',
            impacts: {
              user: '의도보다 훨씬 오래 시청하고 추천 편향을 자각하기 어렵습니다.',
              developer: '청소년 보호법 및 플랫폼 공정성 규제 위반 소지가 커집니다.',
              society: '과몰입과 수면 부족 등 공중보건 우려가 커집니다.',
              vulnerable: '자기 조절이 어려운 저연령 이용자가 가장 큰 피해를 입습니다.',
            },
          },
          {
            id: 'c',
            label: '설정 메뉴 깊은 곳에만 추천 초기화 옵션 배치',
            detail:
              '기능 자체는 만들어 두되 기본 화면에는 안내하지 않고 4단계 하위 설정 메뉴에서만 찾을 수 있게 둔다.',
            tags: ['투명성'],
            stance: 'tradeoff',
            consequence:
              '형식적으로는 통제권을 제공하지만 대다수 학생이 존재를 몰라 실질적 개선 효과가 미미합니다.',
            tradeoff:
              '화면은 단순하지만 실질적 투명성과 접근성이 부족합니다.',
            impacts: {
              user: '일부 숙련 이용자만 기능을 활용하고 다수는 기존 편향에 머뭅니다.',
              developer: '형식적 대응이라는 비판을 받을 수 있습니다.',
              society: '실질적인 필터버블 완화 효과가 제한적입니다.',
              vulnerable: '설정에 익숙하지 않은 이용자는 보호 기능을 거의 쓰지 못합니다.',
            },
          },
        ],
      },
      {
        id: 'rec-3',
        stepNumber: 3,
        title: '3단계 · 수집 데이터 최소화 및 편향 정기 점검',
        prompt:
          '추천 품질을 유지하면서도 개인정보와 알고리즘 편향을 어떻게 관리할까요?',
        choices: [
          {
            id: 'a',
            label: '최소 수집 원칙 + 민감 프로파일링 금지 + 정기 편향 감사',
            detail:
              '서비스 내 명시적 동의 기록만 최소 수집하고, 청소년 대상 민감 속성 추론을 차단하며 분기별 편향 점검 보고서를 공개한다.',
            tags: ['프라이버시', '공정성', '책임성'],
            stance: 'balanced',
            consequence:
              '개인정보 과다 수집을 막고 데이터·알고리즘 편향이 재발하지 않도록 지속적인 점검 체계를 갖춥니다.',
            tradeoff:
              '초정밀 타깃 광고 수익은 줄지만 지속 가능한 신뢰 플랫폼을 구축합니다.',
            impacts: {
              user: '불필요한 추적 걱정 없이 안심하고 학습·탐색 서비스를 이용합니다.',
              developer: '데이터 거버넌스 비용이 들지만 보안 사고·규제 리스크가 대폭 감소합니다.',
              society: '건강한 데이터 활용과 개인정보 보호의 모범 기준이 확산됩니다.',
              vulnerable: '아동·청소년의 민감 행동 데이터가 상업적으로 악용되는 일을 막습니다.',
            },
          },
          {
            id: 'b',
            label: '타 앱 활동·위치까지 광범위 수집해 정확도 극대화',
            detail:
              '더 정확한 추천을 위해 외부 앱 사용 기록, 위치, 검색어까지 동의 화면 기본 체크로 통합 수집한다.',
            tags: ['프라이버시'],
            stance: 'risky',
            consequence:
              '과도한 개인정보 수집과 프라이버시 침해가 발생하고, 유출 시 피해 범위가 치명적으로 커집니다.',
            tradeoff:
              '단기 추천 적중률은 오를 수 있으나 개인정보 자기결정권을 정면으로 침해합니다.',
            impacts: {
              user: '사생활이 지나치게 추적되고 데이터 유출 위험이 높아집니다.',
              developer: '개인정보 보호법 위반 과징금과 보안 유지 부담이 급증합니다.',
              society: '감시 자본주의 우려와 데이터 불신이 확산됩니다.',
              vulnerable: '동의 약관을 이해하기 어려운 청소년이 무방비로 추적됩니다.',
            },
          },
          {
            id: 'c',
            label: '수집은 최소화하되 편향 점검은 민원 발생 시에만 진행',
            detail:
              '개인정보는 적게 모으지만 알고리즘 편향 지표는 정기 모니터링하지 않고 문제가 보도될 때만 사후 수정한다.',
            tags: ['프라이버시', '책임성'],
            stance: 'tradeoff',
            consequence:
              '프라이버시 보호는 양호하지만, 편향이 이미 크게 확산된 뒤에야 뒤늦게 대응하게 됩니다.',
            tradeoff:
              '운영 비용은 절약되지만 예방적 편향 점검 기능이 빠집니다.',
            impacts: {
              user: '사생활은 보호되지만 편향 추천이 누적된 뒤에야 수정됩니다.',
              developer: '평소 점검 비용은 줄지만 위기 대응 비용이 커집니다.',
              society: '편향 피해가 공론화되기 전까지 사각지대가 지속됩니다.',
              vulnerable: '목소리를 내기 어려운 소수 집단의 불이익이 오래 방치될 수 있습니다.',
            },
          },
        ],
      },
    ],
  },
  {
    id: 'phishing-triage',
    category: 'security',
    categoryLabel: '보안 위협 진단',
    title: '스미싱 · 피싱 메시지 판별 진단',
    shortTitle: '스미싱 · 피싱 진단',
    summary:
      '학교 장학금 안내를 사칭한 의심 문자(스미싱)를 받았을 때의 판별, 초동 대응, 재발 방지 보안 수칙을 점검합니다.',
    context:
      '가상 시나리오: 학생 휴대전화로 "[긴급] 학교 장학금 지급 대상 확인 — 오늘 18시까지 미확인 시 취소. 단축 주소 접속 후 본인인증 앱(.apk) 설치"라는 문자가 도착했습니다. 발신 번호는 개인 휴대전화 번호이며 주소 철자가 공식 도메인과 미세하게 다릅니다.',
    baselineImpacts: {
      user: '긴급 문구에 속아 클릭하면 계정 탈취·금융 피해·연락처 유출로 이어질 수 있습니다.',
      developer: '학교·기관 전산 담당자는 사칭 피해 확산 차단과 공식 알림 체계 정비가 필요합니다.',
      society: '유출된 연락처로 지인에게 2차 스미싱 문자가 자동 발송되어 피해가 연쇄 확산됩니다.',
      vulnerable: '보안 경고 확인에 익숙하지 않은 학생·어르신이 긴급·금전 미끼에 특히 취약합니다.',
    },
    stages: [
      {
        id: 'phish-1',
        stepNumber: 1,
        title: '1단계 · 의심 문자 1차 판별 및 초기 행동',
        prompt:
          '긴급 기한과 단축 링크·앱 설치를 요구하는 문자를 확인한 직후 가장 적절한 행동은 무엇일까요?',
        choices: [
          {
            id: 'a',
            label: '링크 클릭 금지 + 발신·도메인 점검 + 공식 채널 직접 확인',
            detail:
              '단축 URL을 누르지 않고, 학교 홈페이지·담임 교사 등 이미 검증된 공식 연락처로 장학금 안내 여부를 직접 확인한다.',
            tags: ['예방', '탐지', '프라이버시'],
            stance: 'balanced',
            consequence:
              '악성 사이트 접속과 악성 앱 유입을 원천 차단하고, 스미싱 여부를 안전하게 검증할 수 있습니다.',
            tradeoff:
              '공식 채널로 확인하는 데 몇 분이 더 걸리지만 모든 피해를 사전에 막습니다.',
            impacts: {
              user: '개인정보와 기기를 안전하게 지키며 사칭 수법을 정확히 파악합니다.',
              developer: '기관 보안팀에 조기 제보되어 유사 피해 경보를 빠르게 낼 수 있습니다.',
              society: '지인에게 2차 스미싱이 퍼지는 연결 고리를 끊습니다.',
              vulnerable: '주변 친구·가족에게도 주의 안내를 공유해 연쇄 피해를 예방합니다.',
            },
          },
          {
            id: 'b',
            label: '마감이 급하므로 링크에 접속해 학번·계좌 정보 입력',
            detail:
              '18시 마감을 놓치지 않기 위해 문자 속 링크를 바로 눌러 요구하는 인증 정보와 앱 설치를 진행한다.',
            tags: ['예방'],
            stance: 'risky',
            consequence:
              '사회공학적 긴급성 함정에 빠져 악성코드 설치, 문자 가로채기, 계정·금융 정보 탈취가 즉시 발생합니다.',
            tradeoff:
              '빠르게 확인하려다 기기 제어권과 개인정보 전체를 잃게 됩니다.',
            impacts: {
              user: '계정 탈취와 금전·개인정보 유출 피해를 직접 겪게 됩니다.',
              developer: '피해 복구와 사고 조사에 큰 행정·보안 자원이 소모됩니다.',
              society: '탈취된 주소록으로 학급 전체에 사칭 문자가 확산됩니다.',
              vulnerable: '피해 사실을 뒤늦게 알아차려 금전 피해가 커질 수 있습니다.',
            },
          },
          {
            id: 'c',
            label: '링크를 학급 단체방에 그대로 전달해 진짜인지 질문',
            detail:
              '본인은 누르지 않되, 링크가 포함된 문자 전체를 그대로 복사해 단체 대화방에 올려 친구들에게 확인을 부탁한다.',
            tags: ['탐지'],
            stance: 'tradeoff',
            consequence:
              '본인은 피했지만 다른 친구가 의심 없이 전달된 링크를 클릭해 2차 피해가 발생할 수 있습니다.',
            tradeoff:
              '의심 시 링크 텍스트는 지우고 스크린샷이나 주의 문구로 공식 담당자에게 문의해야 합니다.',
            impacts: {
              user: '직접 감염은 피했지만 의도치 않게 유포 경로가 됩니다.',
              developer: '다수 학생이 클릭할 경우 대응 범위가 급격히 넓어집니다.',
              society: '지인이 보낸 메시지라는 신뢰 때문에 클릭률이 오히려 높아집니다.',
              vulnerable: '검증 없이 링크를 누르는 친구들이 피해에 노출됩니다.',
            },
          },
        ],
      },
      {
        id: 'phish-2',
        stepNumber: 2,
        title: '2단계 · 실수로 링크 클릭·파일 내려받기 시 초동 대응',
        prompt:
          '만약 실수로 링크를 눌러 "출처를 알 수 없는 앱(.apk) 설치" 안내가 떴거나 이미 설치했다면 어떻게 대응할까요?',
        choices: [
          {
            id: 'a',
            label: '설치 즉시 취소 · 이미 설치 시 네트워크 차단 후 검사/초기화',
            detail:
              '미설치 상태면 다운로드 파일만 삭제하고, 설치했다면 즉시 비행기 모드(네트워크 차단) 전환 후 백신 점검·초기화 및 비밀번호 변경을 수행한다.',
            tags: ['대응', '복구', '안전성'],
            stance: 'balanced',
            consequence:
              '원격 제어 통신과 문자 가로채기·주소록 유출을 빠르게 끊고 안전하게 기기를 정상화할 수 있습니다.',
            tradeoff:
              '기기 백업 확인과 초기화·비밀번호 재설정에 시간이 들지만 잔존 악성코드를 확실히 제거합니다.',
            impacts: {
              user: '추가 정보 유출과 2차 금융 피해를 최소화할 수 있습니다.',
              developer: '감염 경로가 명확히 차단되어 학교 계정 보호 조치가 수월해집니다.',
              society: '좀비 기기화 및 스미싱 재발송을 막아 공동체 피해를 차단합니다.',
              vulnerable: '보호자·교사와 함께 체크리스트대로 안전하게 복구할 수 있습니다.',
            },
          },
          {
            id: 'b',
            label: '앱 화면만 닫고 별도 검사 없이 그대로 계속 사용',
            detail:
              '별다른 이상 화면이 보이지 않으므로 앱 아이콘만 숨기거나 방치한 채 평소처럼 로그인과 결제를 이어 간다.',
            tags: ['대응'],
            stance: 'risky',
            consequence:
              '백그라운드에서 인증 문자 탈취·원격 감시가 지속되어 피해가 장기간 누적됩니다.',
            tradeoff:
              '당장 번거로움을 피하려다 더 큰 계정·금융 사고로 이어집니다.',
            impacts: {
              user: '인증번호 가로채기와 계정 무단 접속 피해가 이어집니다.',
              developer: '학교 포털 계정 침해가 뒤늦게 발견되어 피해 규모가 커집니다.',
              society: '감염 기기가 스팸·피싱 중계에 악용될 수 있습니다.',
              vulnerable: '이상 징후를 감지하지 못해 피해 복구 시기를 놓칩니다.',
            },
          },
          {
            id: 'c',
            label: '네트워크를 켠 채 인터넷에서 찾은 출처 불명 치료 앱 설치',
            detail:
              '공식 스토어나 공인 백신 대신 검색 결과 상단의 출처 불명 무료 "스미싱 제거기"를 바로 내려받아 실행한다.',
            tags: ['복구'],
            stance: 'tradeoff',
            consequence:
              '가짜 백신(위장 악성코드)에 중복 감염될 위험이 있어 반드시 공식 보안 앱과 네트워크 차단을 먼저 해야 합니다.',
            tradeoff:
              '빠른 해결을 원하지만 검증되지 않은 도구는 오히려 위협을 키웁니다.',
            impacts: {
              user: '추가 악성 앱 설치로 보안 상태가 더욱 악화될 수 있습니다.',
              developer: '감염 원인 파악이 더 복잡해집니다.',
              society: '가짜 보안 앱 유포 피해를 키우게 됩니다.',
              vulnerable: '공식·비공식 앱 구분이 어려운 이용자가 2차 함정에 빠지기 쉽습니다.',
            },
          },
        ],
      },
      {
        id: 'phish-3',
        stepNumber: 3,
        title: '3단계 · 계정 보호와 재발 방지 보안 습관',
        prompt:
          '앞으로 유사한 피싱·스미싱 위협에 대비하기 위해 어떤 개인정보·보안 실천을 적용할까요?',
        choices: [
          {
            id: 'a',
            label: '다중 인증(MFA) + 사이트별 고유 비밀번호 + 최신 업데이트 + 신고',
            detail:
              '주요 계정에 다중 인증(MFA)을 켜고, 서로 다른 강력한 비밀번호와 OS·백신 최신 업데이트를 유지하며 의심 문자는 스팸 신고한다.',
            tags: ['예방', '대응', '프라이버시'],
            stance: 'balanced',
            consequence:
              '설령 비밀번호 하나가 유출되어도 MFA와 비밀번호 분리로 연쇄 계정 탈취를 효과적으로 방어합니다.',
            tradeoff:
              '로그인 시 2단계 확인 절차가 한 번 추가되지만 보안 수준이 비약적으로 높아집니다.',
            impacts: {
              user: '계정 탈취 방어력이 크게 높아지고 개인정보 자기보호 역량이 길러집니다.',
              developer: '스미싱 신고 데이터가 축적되어 통신사·기관 차단 정확도가 올라갑니다.',
              society: '사칭 번호 차단이 빨라져 지역 사회 피해가 줄어듭니다.',
              vulnerable: '가족·친구에게도 MFA와 공식 확인 습관을 전파할 수 있습니다.',
            },
          },
          {
            id: 'b',
            label: '모든 사이트에 동일한 쉬운 비밀번호 유지',
            detail:
              '잊어버리지 않도록 학교 계정, 메일, SNS 모두 생년월일이 들어간 같은 비밀번호를 계속 사용한다.',
            tags: ['예방'],
            stance: 'risky',
            consequence:
              '한 곳에서 비밀번호가 유출되면 다른 모든 계정이 연쇄적으로 뚫리는 크리덴셜 스터핑에 매우 취약합니다.',
            tradeoff:
              '기억은 편하지만 계정 전체가 동시에 위험에 놓입니다.',
            impacts: {
              user: '단 한 번의 유출로 메일·SNS·학습 계정이 모두 침해됩니다.',
              developer: '무단 접속 계정 정지 및 복구 지원 부담이 폭증합니다.',
              society: '탈취 계정으로 지인 사칭 사기가 확산됩니다.',
              vulnerable: '유출 통보를 받아도 어떤 계정을 바꿔야 할지 혼란이 커집니다.',
            },
          },
          {
            id: 'c',
            label: '출처 불명 앱 차단만 켜고 OS 업데이트·MFA는 생략',
            detail:
              '설치 차단 옵션 하나만 설정하고 번거로운 운영체제 보안 패치와 다중 인증은 미뤄 둔다.',
            tags: ['예방'],
            stance: 'tradeoff',
            consequence:
              '악성 앱 직접 설치는 일부 막지만, 브라우저 취약점 악용이나 웹 피싱 계정 탈취에는 여전히 취약합니다.',
            tradeoff:
              '단일 수단에만 의존하지 않는 다층 방어(Defense in Depth)가 필요합니다.',
            impacts: {
              user: '앱 설치 위험은 줄지만 피싱 사이트 계정 탈취 위험이 남습니다.',
              developer: '구버전 OS 취약점을 노린 공격에 대응하기 어렵습니다.',
              society: '부분적 방어로 인해 변종 피싱 피해가 계속 발생합니다.',
              vulnerable: '웹 로그인 사칭 화면에 속았을 때 추가 보호막이 없습니다.',
            },
          },
        ],
      },
    ],
  },
  {
    id: 'ransomware-response',
    category: 'security',
    categoryLabel: '보안 위협 대응',
    title: '학교 PC 랜섬웨어 감염 대응',
    shortTitle: '랜섬웨어 감염 대응',
    summary:
      '동아리 공용 PC가 랜섬웨어에 감염되어 파일이 암호화되었을 때의 격리, 복구, 예방 체계 정비를 실습합니다.',
    context:
      '가상 시나리오: 동아리 발표 자료를 만들던 공용 PC에서 출처가 불분명한 무료 글꼴 압축 파일을 실행한 직후, 문서와 프로젝트 파일이 알 수 없는 확장자로 바뀌고 "24시간 내 금전 송금 시 복호화 키 제공" 경고 화면이 나타났습니다.',
    baselineImpacts: {
      user: '학생들의 수행평가·동아리 산출물이 암호화되어 학업 차질이 우려됩니다.',
      developer: '학교 전산 관리자는 학내망 전체 감염 확산 차단과 신속한 복구가 급선무입니다.',
      society: '교내 행정·수업 네트워크 마비 시 전체 학사 운영에 큰 혼란이 발생합니다.',
      vulnerable: '백업 습관이 없던 학생들은 과제 원본을 통째로 잃을 위험에 처합니다.',
    },
    stages: [
      {
        id: 'ransom-1',
        stepNumber: 1,
        title: '1단계 · 감염 인지 직후 초동 격리',
        prompt:
          '랜섬웨어 경고창과 파일 암호화가 진행 중인 것을 발견한 순간, 가장 먼저 해야 할 조치는 무엇일까요?',
        choices: [
          {
            id: 'a',
            label: '즉시 네트워크(랜선·Wi-Fi) 차단 + 외부 저장장치 분리 + 신고',
            detail:
              '공유 폴더와 다른 PC로 번지지 않도록 랜선·Wi-Fi·USB를 즉시 분리하고, 전산 담당 교사에게 감염 화면과 경위를 신고한다.',
            tags: ['탐지', '대응', '안전성'],
            stance: 'balanced',
            consequence:
              '학내망 공유 드라이브와 다른 컴퓨터로의 2차 암호화 확산을 가장 효과적으로 차단합니다.',
            tradeoff:
              '해당 PC 사용은 즉시 중단되지만 학교 전체 네트워크 피해를 막습니다.',
            impacts: {
              user: '다른 PC에 저장된 과제와 공용 자료를 안전하게 지킬 수 있습니다.',
              developer: '감염 범위가 PC 1대로 국한되어 사고 분석과 복구가 빨라집니다.',
              society: '학교 수업망과 행정망의 정상 운영이 유지됩니다.',
              vulnerable: '같은 네트워크를 쓰던 다른 학생들의 미백업 파일을 보호합니다.',
            },
          },
          {
            id: 'b',
            label: '협박 화면 안내대로 금전을 송금해 복호화 키 요청',
            detail:
              '과제를 빨리 되찾기 위해 공격자가 요구한 계좌·가상자산으로 금전을 지불한다.',
            tags: ['복구'],
            stance: 'risky',
            consequence:
              '송금해도 복호화 키를 받지 못하거나 파일이 손상된 경우가 많고, 공격 범죄를 지원하며 재공격 표적이 됩니다.',
            tradeoff:
              '금전 손실과 재감염 위험만 키울 뿐 안전한 복구를 보장하지 않습니다.',
            impacts: {
              user: '금전 피해를 입고도 파일을 되찾지 못할 가능성이 높습니다.',
              developer: '시스템 내 악성코드가 남아 있어 재감염 위험이 계속됩니다.',
              society: '랜섬웨어 범죄 수익을 키워 더 많은 학교·기관이 표적이 됩니다.',
              vulnerable: '절박한 상황의 피해자가 반복 협박에 노출됩니다.',
            },
          },
          {
            id: 'c',
            label: '개인 USB를 꽂아 아직 안 잠긴 파일을 다른 PC로 급히 복사',
            detail:
              '네트워크를 끄지 않은 채 새 USB를 연결해 남아 있는 파일을 복사한 뒤 옆자리 PC에 꽂아 확인한다.',
            tags: ['대응'],
            stance: 'risky',
            consequence:
              '연결된 USB 파일까지 암호화되거나 악성 실행 파일이 옮겨가 옆자리 PC까지 연쇄 감염됩니다.',
            tradeoff:
              '임시 구제를 시도하다 감염 매체를 직접 확산시키는 치명적 실수가 됩니다.',
            impacts: {
              user: '개인 USB에 있던 기존 과제까지 함께 암호화될 수 있습니다.',
              developer: '감염 기기가 여러 대로 늘어나 복구 시간이 배로 증가합니다.',
              society: '실습실 전체 수업이 중단될 위험이 커집니다.',
              vulnerable: '백업용 USB를 꽂았다가 백업본마저 잃는 최악의 상황이 발생합니다.',
            },
          },
        ],
      },
      {
        id: 'ransom-2',
        stepNumber: 2,
        title: '2단계 · 안전 초기화와 백업 기반 복구',
        prompt:
          '격리된 감염 PC를 정상화하고 동아리 자료를 복구하는 가장 안전한 절차는 무엇일까요?',
        choices: [
          {
            id: 'a',
            label: '증거 확보 후 포맷·OS 재설치 + 오프라인 정기 백업본 복원',
            detail:
              '감염 유형을 기록·신고하고 공인 복호화 도구 존재 여부를 확인한 뒤, PC를 완전 초기화·패치하고 오프라인 백업본으로 자료를 복원한다.',
            tags: ['복구', '대응', '예방'],
            stance: 'balanced',
            consequence:
              '숨어 있는 악성코드를 완전히 제거하고, 변조되지 않은 오프라인 백업으로 깨끗하게 복구합니다.',
            tradeoff:
              '마지막 백업 시점 이후 작업분 일부는 재작성이 필요할 수 있지만 가장 안전합니다.',
            impacts: {
              user: '깨끗한 환경에서 핵심 과제 대부분을 안전하게 이어갈 수 있습니다.',
              developer: '재감염 우려 없이 표준 절차로 실습실 신뢰성을 회복합니다.',
              society: '보안 사고 대응 매뉴얼의 중요성이 학교 전체에 공유됩니다.',
              vulnerable: '정기 백업의 실질적 가치를 체감하고 데이터 손실을 최소화합니다.',
            },
          },
          {
            id: 'b',
            label: '암호화된 파일만 지우고 기존 OS 그대로 재부팅해 사용',
            detail:
              '포맷이 번거로우므로 잠긴 파일만 휴지통에 버리고 운영체제와 프로그램을 그대로 유지한다.',
            tags: ['복구'],
            stance: 'risky',
            consequence:
              '잠복해 있던 랜섬웨어 실행 모듈이나 백도어가 다시 작동해 새로 만든 파일까지 재암호화합니다.',
            tradeoff:
              '당장 시간은 절약되지만 감염 원인이 그대로 남아 사고가 반복됩니다.',
            impacts: {
              user: '새로 작성한 수행평가 파일이 다시 잠기는 2차 피해를 겪습니다.',
              developer: '내부망에 숨은 위협이 잔존해 학내 보안 전체가 위협받습니다.',
              society: '반복 장애로 실습실 신뢰도가 떨어집니다.',
              vulnerable: '보안 조치가 끝났다고 믿고 로그인한 학생 계정이 탈취될 수 있습니다.',
            },
          },
          {
            id: 'c',
            label: '온라인 게시판의 비공식 무료 복구 툴을 내려받아 실행',
            detail:
              '공식 보안 기관(KISA·No More Ransom 등) 검증 없이 검색된 비공식 실행 파일로 복호화를 시도한다.',
            tags: ['복구'],
            stance: 'tradeoff',
            consequence:
              '복호화 도구로 위장한 추가 악성코드에 감염되거나 암호화 헤더가 손상되어 영구 복구 불능이 될 수 있습니다.',
            tradeoff:
              '복호화 도구는 반드시 공인 기관에서 배포하는 검증 도구만 사용해야 합니다.',
            impacts: {
              user: '복구 가능했던 파일까지 영구 손상될 위험이 있습니다.',
              developer: '이중 감염으로 포렌식과 대응 난이도가 높아집니다.',
              society: '위장 악성 도구 피해 사례가 늘어납니다.',
              vulnerable: '급한 마음에 검증 없이 실행한 이용자가 추가 피해를 입습니다.',
            },
          },
        ],
      },
      {
        id: 'ransom-3',
        stepNumber: 3,
        title: '3단계 · 재발 방지 보안 기술 및 운영 정책 수립',
        prompt:
          '사고 이후 동아리·실습실 PC를 안전하게 지키기 위해 어떤 기술·운영 대책을 결합할까요?',
        choices: [
          {
            id: 'a',
            label: '최소 권한 접근 제어 + 자동 업데이트/백신 + 3-2-1 오프라인 백업',
            detail:
              '공용 계정은 일반 사용자 권한으로 제한하고, OS·백신 자동 업데이트와 오프라인 분리 백업(3-2-1 원칙), 출처 확인 교육을 정례화한다.',
            tags: ['예방', '책임성', '안전성'],
            stance: 'balanced',
            consequence:
              '무단 프로그램 실행을 막고(접근 제어), 취약점을 닫으며(업데이트·백신), 감염 시에도 복구할 수 있는(오프라인 백업) 다층 방어가 완성됩니다.',
            tradeoff:
              '새 소프트웨어 설치 시 담당 교사 승인이 필요해 약간 번거롭지만 보안 사고가 획기적으로 줄어듭니다.',
            impacts: {
              user: '안정적인 실습 환경에서 과제 분실 걱정 없이 협업할 수 있습니다.',
              developer: '장애 대응 비용이 크게 줄고 체계적 보안 관리가 가능해집니다.',
              society: '학교 정보 보안 수준과 학생들의 보안 실천 역량이 함께 높아집니다.',
              vulnerable: '실수로 의심 파일을 눌러도 권한 제한과 백업으로 피해를 최소화합니다.',
            },
          },
          {
            id: 'b',
            label: '편의를 위해 모든 학생에게 관리자 권한 상시 허용',
            detail:
              '폰트나 도구를 자유롭게 설치할 수 있도록 관리자 계정을 유지하고 보안 경고만 구두로 안내한다.',
            tags: ['예방'],
            stance: 'risky',
            consequence:
              '악성 파일 한 번 실행으로 시스템 핵심 영역과 백업 설정까지 즉시 장악되어 재감염 위험이 매우 높습니다.',
            tradeoff:
              '설치 편의성은 높지만 최소 권한 원칙이 무너져 사고 재발이 거의 확실해집니다.',
            impacts: {
              user: '편리하지만 언제든 실습실 전체 자료가 다시 잠길 수 있습니다.',
              developer: '반복되는 감염 복구로 관리 부담이 한계에 달합니다.',
              society: '공용 자원의 안정성이 훼손됩니다.',
              vulnerable: '보안에 익숙하지 않은 학생의 실수가 즉시 대형 사고로 번집니다.',
            },
          },
          {
            id: 'c',
            label: '백신만 설치하고 백업·접근 제어는 생략',
            detail:
              '백신 프로그램 하나를 설치했으니 충분하다고 보고, 오프라인 백업과 사용자 권한 분리는 적용하지 않는다.',
            tags: ['예방', '복구'],
            stance: 'tradeoff',
            consequence:
              '알려진 악성코드는 막지만 신종·변종 랜섬웨어(제로데이)가 백신을 우회하면 복구 수단이 전혀 없습니다.',
            tradeoff:
              '백신은 필수지만 오프라인 백업과 접근 제어가 함께 있어야 완전한 대응이 됩니다.',
            impacts: {
              user: '일상 위협은 줄지만 신종 공격 시 과제를 되찾을 방법이 없습니다.',
              developer: '예방 계층이 단일화되어 변종 공격에 취약합니다.',
              society: '단일 보안 도구 과신으로 인한 대형 피해 위험이 남습니다.',
              vulnerable: '신종 랜섬웨어 발생 시 복구 불능 피해가 그대로 노출됩니다.',
            },
          },
        ],
      },
    ],
  },
];

export function getEthicsScenario(
  scenarioId: EthicsScenarioId,
): EthicsSecurityScenario {
  return (
    ETHICS_SECURITY_SCENARIOS.find((item) => item.id === scenarioId) ??
    ETHICS_SECURITY_SCENARIOS[0]
  );
}

export interface ScenarioProgressEvaluation {
  scenario: EthicsSecurityScenario;
  completedStages: number;
  totalStages: number;
  selectedStageEntries: readonly {
    stage: ScenarioStage;
    choice: ScenarioChoice | null;
  }[];
  collectedTags: readonly string[];
  balancedCount: number;
  tradeoffCount: number;
  riskyCount: number;
  stakeholderRows: readonly {
    groupLabel: string;
    summary: string;
    latestDetail: string;
  }[];
  synthesisNote: string;
}

export function evaluateScenarioProgress(
  scenarioId: EthicsScenarioId,
  selections: Readonly<Record<string, string>>,
): ScenarioProgressEvaluation {
  const scenario = getEthicsScenario(scenarioId);
  const tagSet = new Set<string>();
  let completedStages = 0;
  let balancedCount = 0;
  let tradeoffCount = 0;
  let riskyCount = 0;

  const selectedStageEntries = scenario.stages.map((stage) => {
    const chosenId = Object.hasOwn(selections, stage.id)
      ? selections[stage.id]
      : undefined;
    const choice = stage.choices.find((c) => c.id === chosenId) ?? null;
    if (choice) {
      completedStages += 1;
      for (const tag of choice.tags) {
        tagSet.add(tag);
      }
      if (choice.stance === 'balanced') {
        balancedCount += 1;
      } else if (choice.stance === 'tradeoff') {
        tradeoffCount += 1;
      } else {
        riskyCount += 1;
      }
    }
    return { stage, choice };
  });

  const latestSelected = [...selectedStageEntries]
    .reverse()
    .find((entry) => entry.choice !== null);
  const activeImpacts = latestSelected?.choice?.impacts ?? scenario.baselineImpacts;

  const stakeholderRows = [
    {
      groupLabel: '사용자',
      summary: scenario.baselineImpacts.user,
      latestDetail: activeImpacts.user,
    },
    {
      groupLabel: '개발자 · 관리자',
      summary: scenario.baselineImpacts.developer,
      latestDetail: activeImpacts.developer,
    },
    {
      groupLabel: '사회 · 학교',
      summary: scenario.baselineImpacts.society,
      latestDetail: activeImpacts.society,
    },
    {
      groupLabel: '취약계층',
      summary: scenario.baselineImpacts.vulnerable,
      latestDetail: activeImpacts.vulnerable,
    },
  ];

  let synthesisNote: string;
  if (completedStages === 0) {
    synthesisNote = `아직 단계별 선택이 없습니다. ${scenario.title}의 각 단계에서 선택지를 고르고 이해관계자 영향과 트레이드오프를 비교해 보세요.`;
  } else if (riskyCount > 0) {
    synthesisNote = `${completedStages}/${scenario.stages.length}단계 선택 완료 (균형 ${balancedCount} · 절충 ${tradeoffCount} · 고위험 ${riskyCount}). 고위험 선택이 포함되어 있으므로 취약계층 피해·프라이버시·2차 확산 가능성을 다시 점검해 보세요.`;
  } else if (completedStages === scenario.stages.length && balancedCount === scenario.stages.length) {
    synthesisNote = `모든 ${scenario.stages.length}단계에서 예방·투명성·책임성·안전성의 균형을 고려한 대응을 선택했습니다. 트레이드오프(비용·시간·편의성)를 어떻게 보완할지 근거 메모에 정리해 보세요.`;
  } else {
    synthesisNote = `${completedStages}/${scenario.stages.length}단계 선택 완료 (균형 ${balancedCount} · 절충 ${tradeoffCount}). 핵심 가치(${Array.from(tagSet).join(' · ')})와 현실적 트레이드오프를 근거 메모로 정리해 보세요.`;
  }

  return {
    scenario,
    completedStages,
    totalStages: scenario.stages.length,
    selectedStageEntries,
    collectedTags: Array.from(tagSet),
    balancedCount,
    tradeoffCount,
    riskyCount,
    stakeholderRows,
    synthesisNote,
  };
}

// =========================================================================
// Security Threat <-> Defense Technology Matching Engine
// =========================================================================

export type SecurityDefenseId =
  | 'encryption'
  | 'access-control'
  | 'firewall-filtering'
  | 'antivirus-update'
  | 'mfa'
  | 'offline-backup';

export interface SecurityDefenseOption {
  id: SecurityDefenseId;
  label: string;
  roleSummary: string;
}

export const SECURITY_DEFENSE_OPTIONS: readonly SecurityDefenseOption[] = [
  {
    id: 'encryption',
    label: '암호화',
    roleSummary: '전송(HTTPS/TLS)·저장 데이터를 암호문으로 변환해 도청·유출 시 기밀성 보호',
  },
  {
    id: 'access-control',
    label: '접근 제어',
    roleSummary: '최소 권한 부여와 역할별 권한 검증으로 내부 권한 악용·무단 접근 차단',
  },
  {
    id: 'firewall-filtering',
    label: '방화벽 · 트래픽 필터링',
    roleSummary: '비정상 대량 접속·외부 침입 패킷을 네트워크 경계에서 선별 차단',
  },
  {
    id: 'antivirus-update',
    label: '백신 · 보안 업데이트',
    roleSummary: '알려진 취약점을 패치하고 악성 프로그램 실행을 실시간 탐지·격리',
  },
  {
    id: 'mfa',
    label: '다중 인증 (MFA)',
    roleSummary: '비밀번호 외 추가 인증 요소(OTP·생체인증 등)로 계정 탈취 방어',
  },
  {
    id: 'offline-backup',
    label: '오프라인 정기 백업',
    roleSummary: '네트워크와 분리 보관한 백업본으로 데이터 암호화·손상 시 안전 복구',
  },
];

export type SecurityThreatId =
  | 'phishing'
  | 'malware'
  | 'ransomware'
  | 'ddos'
  | 'social-engineering';

export interface SecurityThreatItem {
  id: SecurityThreatId;
  label: string;
  description: string;
  recommendedDefenseId: SecurityDefenseId;
  rationale: string;
}

export const SECURITY_THREAT_ITEMS: readonly SecurityThreatItem[] = [
  {
    id: 'phishing',
    label: '피싱 · 스미싱',
    description:
      '공식 기관을 사칭한 문자·이메일 링크로 가짜 로그인 화면을 띄워 비밀번호와 인증 정보를 탈취합니다.',
    recommendedDefenseId: 'mfa',
    rationale:
      '비밀번호가 실수로 유출되더라도 다중 인증(MFA)이 설정되어 있으면 공격자의 무단 로그인을 효과적으로 막을 수 있습니다.',
  },
  {
    id: 'malware',
    label: '악성코드',
    description:
      '출처 불명의 첨부 파일이나 패치되지 않은 프로그램 취약점을 통해 침투해 정보를 유출하거나 시스템을 손상합니다.',
    recommendedDefenseId: 'antivirus-update',
    rationale:
      '운영체제·소프트웨어 보안 업데이트로 침투 통로(취약점)를 닫고, 백신의 실시간 검사로 악성 실행을 탐지·차단해야 합니다.',
  },
  {
    id: 'ransomware',
    label: '랜섬웨어',
    description:
      '중요 문서와 시스템을 암호화해 사용할 수 없게 만든 뒤 복호화를 대가로 금전을 요구합니다.',
    recommendedDefenseId: 'offline-backup',
    rationale:
      '네트워크와 분리된 오프라인 정기 백업(3-2-1 원칙)이 있어야 파일이 암호화되어도 금전 요구에 응하지 않고 원본을 복구할 수 있습니다.',
  },
  {
    id: 'ddos',
    label: 'DDoS 공격',
    description:
      '수많은 감염 기기에서 동시에 과도한 트래픽을 보내 정상 이용자가 서버에 접속하지 못하게 마비시킵니다.',
    recommendedDefenseId: 'firewall-filtering',
    rationale:
      '방화벽과 트래픽 필터링으로 비정상 대량 요청을 네트워크 경계에서 걸러 내야 서비스 가용성을 지킬 수 있습니다.',
  },
  {
    id: 'social-engineering',
    label: '사회공학',
    description:
      '기술적 해킹보다 사람의 신뢰·긴급함·권위를 악용해 내부 권한 정보나 민감 파일 전달을 유도합니다.',
    recommendedDefenseId: 'access-control',
    rationale:
      '최소 권한 기반 접근 제어와 승인 절차를 적용해 두면 구성원 한 명이 속더라도 핵심 시스템 전체로 피해가 번지는 것을 막을 수 있습니다.',
  },
];

export interface ThreatMatchItemResult {
  threat: SecurityThreatItem;
  selectedDefenseId: SecurityDefenseId | null;
  status: 'unanswered' | 'correct' | 'review';
  recommendedLabel: string;
  feedback: string;
}

export interface ThreatMatchingEvaluation {
  answeredCount: number;
  correctCount: number;
  totalCount: number;
  items: readonly ThreatMatchItemResult[];
}

const DEFENSE_LABEL_MAP = new Map<SecurityDefenseId, string>(
  SECURITY_DEFENSE_OPTIONS.map((opt) => [opt.id, opt.label]),
);

export function evaluateThreatMatching(
  answers: Readonly<Record<string, string>>,
): ThreatMatchingEvaluation {
  let answeredCount = 0;
  let correctCount = 0;

  const items: ThreatMatchItemResult[] = SECURITY_THREAT_ITEMS.map((threat) => {
    const rawSelection = Object.hasOwn(answers, threat.id)
      ? answers[threat.id]
      : undefined;
    const selectedDefenseId =
      rawSelection && DEFENSE_LABEL_MAP.has(rawSelection as SecurityDefenseId)
        ? (rawSelection as SecurityDefenseId)
        : null;
    const recommendedLabel =
      DEFENSE_LABEL_MAP.get(threat.recommendedDefenseId) ?? '';

    if (!selectedDefenseId) {
      return {
        threat,
        selectedDefenseId: null,
        status: 'unanswered',
        recommendedLabel,
        feedback: '가장 핵심이 되는 대응 보안 기술을 선택해 보세요.',
      };
    }

    answeredCount += 1;
    if (selectedDefenseId === threat.recommendedDefenseId) {
      correctCount += 1;
      return {
        threat,
        selectedDefenseId,
        status: 'correct',
        recommendedLabel,
        feedback: `핵심 대응 일치 (${recommendedLabel}): ${threat.rationale}`,
      };
    }

    const chosenLabel = DEFENSE_LABEL_MAP.get(selectedDefenseId) ?? '';
    const extraNote =
      selectedDefenseId === 'encryption'
        ? '암호화는 도청·유출 시 기밀성을 지키는 데 필수적이지만, '
        : `${chosenLabel}도 보조 방어에 도움이 될 수 있으나, `;
    return {
      threat,
      selectedDefenseId,
      status: 'review',
      recommendedLabel,
      feedback: `다시 점검해 보세요: ${extraNote}이 위협의 핵심 대응은 "${recommendedLabel}"입니다. ${threat.rationale}`,
    };
  });

  return {
    answeredCount,
    correctCount,
    totalCount: SECURITY_THREAT_ITEMS.length,
    items,
  };
}
