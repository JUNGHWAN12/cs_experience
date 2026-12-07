import { createSeededRng } from '../../lib/prng';

export const MIN_ARRAY_SIZE = 8;
export const MAX_ARRAY_SIZE = 48;
export const MIN_TABLE_SIZE = 7;
export const MAX_TABLE_SIZE = 53;

export const HASH_TABLE_SIZE_OPTIONS: readonly number[] = [
  7, 11, 13, 17, 23, 31, 41, 53,
];

export const MIN_MAX_N = 8;
export const MAX_MAX_N = 128;
export const MAX_OPS = 1e12;
export const EXP_CAP_N = 40;

export type SearchBigoPresetId = 'search-compare' | 'bigo-growth';
export type HashCollisionMode = 'chaining' | 'linear-probing';
export type YScaleMode = 'linear' | 'log';

export type ComplexityClassId =
  | 'O(1)'
  | 'O(log n)'
  | 'O(n)'
  | 'O(n log n)'
  | 'O(n^2)'
  | 'O(2^n)';

export const ALL_COMPLEXITY_CLASSES: readonly ComplexityClassId[] = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n^2)',
  'O(2^n)',
];

export interface SearchCompareParams {
  size: number;
  targetIndex: number;
  hashMode: HashCollisionMode;
  tableSize: number;
  targetMissing: boolean;
}

export const DEFAULT_SEARCH_COMPARE_PARAMS: Readonly<SearchCompareParams> = {
  size: 32,
  targetIndex: 25,
  hashMode: 'chaining',
  tableSize: 11,
  targetMissing: false,
};

export interface BigoGrowthParams {
  maxN: number;
  probeN: number;
  yScale: YScaleMode;
  visibleClasses: ComplexityClassId[];
}

export const DEFAULT_BIGO_GROWTH_PARAMS: Readonly<{
  maxN: number;
  probeN: number;
  yScale: YScaleMode;
  visibleClasses: readonly ComplexityClassId[];
}> = {
  maxN: 64,
  probeN: 16,
  yScale: 'linear',
  visibleClasses: [...ALL_COMPLEXITY_CLASSES],
};

export interface LinearSearchStep {
  index: number | null;
  checkedIndices: number[];
  foundIndex: number | null;
  comparisons: number;
  done: boolean;
  label: string;
}

export interface BinarySearchStep {
  low: number;
  mid: number | null;
  high: number;
  eliminatedRange: [number, number] | null;
  checkedIndices: number[];
  foundIndex: number | null;
  comparisons: number;
  done: boolean;
  label: string;
}

export interface HashEntry {
  key: number;
  sourceIndex: number;
  homeBucket: number;
}

export interface HashTableResult {
  mode: HashCollisionMode;
  tableSize: number;
  itemCount: number;
  placedCount: number;
  unplacedCount: number;
  unplacedKeys: number[];
  collisionCount: number;
  maxChainLength: number;
  maxClusterLength: number;
  loadFactor: number;
  buckets: HashEntry[][];
  slots: (HashEntry | null)[];
}

export interface HashSearchStep {
  homeBucket: number;
  currentBucket: number | null;
  chainPosition: number | null;
  probedBuckets: number[];
  probeCount: number;
  foundIndex: number | null;
  foundBucket: number | null;
  comparisons: number;
  done: boolean;
  label: string;
}

export interface ComplexityMeta {
  id: ComplexityClassId;
  notation: string;
  koreanName: string;
  example: string;
  stroke: string;
  strokeDasharray: string;
  strokeWidth: number;
  doublingHint: string;
}

export const COMPLEXITY_META: Readonly<Record<ComplexityClassId, ComplexityMeta>> =
  {
    'O(1)': {
      id: 'O(1)',
      notation: 'O(1)',
      koreanName: '상수 시간',
      example: '배열 인덱스 접근 · 해시 평균',
      stroke: '#595959',
      strokeDasharray: '2 4',
      strokeWidth: 2,
      doublingHint: '입력 2배 시 변화 없음',
    },
    'O(log n)': {
      id: 'O(log n)',
      notation: 'O(log n)',
      koreanName: '로그 시간',
      example: '이진 탐색',
      stroke: '#1a4be0',
      strokeDasharray: '6 4',
      strokeWidth: 2.5,
      doublingHint: '입력 2배 시 +1회 증가',
    },
    'O(n)': {
      id: 'O(n)',
      notation: 'O(n)',
      koreanName: '선형 시간',
      example: '선형 탐색',
      stroke: '#595959',
      strokeDasharray: 'none',
      strokeWidth: 2.2,
      doublingHint: '입력 2배 시 2배 증가',
    },
    'O(n log n)': {
      id: 'O(n log n)',
      notation: 'O(n log n)',
      koreanName: '선형 로그 시간',
      example: '병합 정렬 · 퀵 정렬 평균',
      stroke: '#111111',
      strokeDasharray: '10 4 2 4',
      strokeWidth: 2.2,
      doublingHint: '입력 2배 시 약 2배 + 2n 증가',
    },
    'O(n^2)': {
      id: 'O(n^2)',
      notation: 'O(n²)',
      koreanName: '이차 시간',
      example: '선택 · 삽입 · 버블 정렬',
      stroke: '#111111',
      strokeDasharray: 'none',
      strokeWidth: 2.6,
      doublingHint: '입력 2배 시 4배 증가',
    },
    'O(2^n)': {
      id: 'O(2^n)',
      notation: 'O(2ⁿ)',
      koreanName: '지수 시간',
      example: '부분집합 탐색 · 중복 재귀 피보나치',
      stroke: '#1a4be0',
      strokeDasharray: 'none',
      strokeWidth: 3,
      doublingHint: '입력 +1마다 2배, 2배 시 제곱 폭증',
    },
  };

export interface ComplexityEvaluation {
  value: number;
  capped: boolean;
  display: string;
}

export interface GrowthPoint {
  n: number;
  value: number;
  capped: boolean;
  display: string;
}

export interface GrowthSeries {
  id: ComplexityClassId;
  points: GrowthPoint[];
}

export interface AlgorithmComplexityRow {
  name: string;
  category: '탐색' | '정렬';
  best: string;
  average: string;
  worst: string;
  space: string;
  note: string;
}

export const ALGORITHM_COMPLEXITY_TABLE: readonly AlgorithmComplexityRow[] = [
  {
    name: '선형 탐색',
    category: '탐색',
    best: 'O(1)',
    average: 'O(n)',
    worst: 'O(n)',
    space: 'O(1)',
    note: '정렬 불필요 · 첫 칸 발견 시 최선, 미존재 시 끝까지 비교',
  },
  {
    name: '이진 탐색',
    category: '탐색',
    best: 'O(1)',
    average: 'O(log n)',
    worst: 'O(log n)',
    space: 'O(1)',
    note: '사전 정렬 필수 · 매 비교마다 남은 구간의 절반 제거',
  },
  {
    name: '해시 탐색 (체이닝)',
    category: '탐색',
    best: 'O(1)',
    average: 'O(1 + α)',
    worst: 'O(n)',
    space: 'O(n + m)',
    note: '적재율 α=n/m 유지가 핵심 · 충돌이 한 버킷에 몰리면 O(n)',
  },
  {
    name: '선택 정렬',
    category: '정렬',
    best: 'O(n²)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    note: '입력 상태와 무관하게 비교 횟수 일정 · 교환은 최대 n-1회',
  },
  {
    name: '삽입 정렬',
    category: '정렬',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    note: '이미·거의 정렬된 데이터에서 즉시 중단해 매우 효율적',
  },
  {
    name: '병합 정렬',
    category: '정렬',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(n)',
    note: '모든 경우 안정적 시간 보장 · 병합용 추가 배열 공간 필요',
  },
  {
    name: '퀵 정렬',
    category: '정렬',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n²)',
    space: 'O(log n)',
    note: '평균 매우 빠름 · 피벗 분할이 한쪽에 치우치면 최악 O(n²)',
  },
];

const SUPERSCRIPT_DIGITS: Readonly<Record<string, string>> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
};

function toSuperscript(value: number): string {
  return String(value)
    .split('')
    .map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch)
    .join('');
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

export function isHashCollisionMode(value: unknown): value is HashCollisionMode {
  return value === 'chaining' || value === 'linear-probing';
}

export function isYScaleMode(value: unknown): value is YScaleMode {
  return value === 'linear' || value === 'log';
}

export function isComplexityClassId(value: unknown): value is ComplexityClassId {
  return (
    value === 'O(1)' ||
    value === 'O(log n)' ||
    value === 'O(n)' ||
    value === 'O(n log n)' ||
    value === 'O(n^2)' ||
    value === 'O(2^n)'
  );
}

export function normalizeVisibleClasses(raw: unknown): ComplexityClassId[] {
  if (!Array.isArray(raw)) {
    return [...ALL_COMPLEXITY_CLASSES];
  }
  const picked = new Set<ComplexityClassId>();
  for (const item of raw) {
    if (isComplexityClassId(item)) {
      picked.add(item);
    }
  }
  if (picked.size === 0) {
    return [...ALL_COMPLEXITY_CLASSES];
  }
  return ALL_COMPLEXITY_CLASSES.filter((id) => picked.has(id));
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function getOwnProp(
  record: Record<string, unknown>,
  key: string,
): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export function cloneDefaultSearchCompareParams(): SearchCompareParams {
  return { ...DEFAULT_SEARCH_COMPARE_PARAMS };
}

export function parseSearchCompareParams(
  raw: Record<string, unknown> | undefined,
): SearchCompareParams {
  const defaults = DEFAULT_SEARCH_COMPARE_PARAMS;
  if (!isPlainRecord(raw)) {
    return cloneDefaultSearchCompareParams();
  }
  const rawSize = getOwnProp(raw, 'size');
  const rawTargetIndex = getOwnProp(raw, 'targetIndex');
  const rawHashMode = getOwnProp(raw, 'hashMode');
  const rawTableSize = getOwnProp(raw, 'tableSize');
  const rawTargetMissing = getOwnProp(raw, 'targetMissing');

  const size = clampInt(rawSize, MIN_ARRAY_SIZE, MAX_ARRAY_SIZE, defaults.size);
  const fallbackTargetIndex = Math.min(defaults.targetIndex, size - 1);
  const targetIndex = clampInt(
    rawTargetIndex,
    0,
    size - 1,
    fallbackTargetIndex,
  );
  const hashMode = isHashCollisionMode(rawHashMode)
    ? rawHashMode
    : defaults.hashMode;
  const tableSize = clampInt(
    rawTableSize,
    MIN_TABLE_SIZE,
    MAX_TABLE_SIZE,
    defaults.tableSize,
  );
  const targetMissing =
    typeof rawTargetMissing === 'boolean'
      ? rawTargetMissing
      : defaults.targetMissing;

  return {
    size,
    targetIndex,
    hashMode,
    tableSize,
    targetMissing,
  };
}

export function cloneDefaultBigoGrowthParams(): BigoGrowthParams {
  return {
    maxN: DEFAULT_BIGO_GROWTH_PARAMS.maxN,
    probeN: DEFAULT_BIGO_GROWTH_PARAMS.probeN,
    yScale: DEFAULT_BIGO_GROWTH_PARAMS.yScale,
    visibleClasses: [...DEFAULT_BIGO_GROWTH_PARAMS.visibleClasses],
  };
}

export function parseBigoGrowthParams(
  raw: Record<string, unknown> | undefined,
): BigoGrowthParams {
  const defaults = DEFAULT_BIGO_GROWTH_PARAMS;
  if (!isPlainRecord(raw)) {
    return cloneDefaultBigoGrowthParams();
  }
  const rawMaxN = getOwnProp(raw, 'maxN');
  const rawProbeN = getOwnProp(raw, 'probeN');
  const rawYScale = getOwnProp(raw, 'yScale');
  const rawVisibleClasses = getOwnProp(raw, 'visibleClasses');

  const maxN = clampInt(rawMaxN, MIN_MAX_N, MAX_MAX_N, defaults.maxN);
  const fallbackProbeN = Math.min(defaults.probeN, maxN);
  const probeN = clampInt(rawProbeN, 1, maxN, fallbackProbeN);
  const yScale = isYScaleMode(rawYScale) ? rawYScale : defaults.yScale;
  const visibleClasses = normalizeVisibleClasses(rawVisibleClasses);

  return {
    maxN,
    probeN,
    yScale,
    visibleClasses,
  };
}

export function computeNextSeed(currentSeed: number): number {
  const normalized = currentSeed >>> 0;
  const candidate = (normalized * 1664525 + 1013904223) >>> 0;
  if (candidate === normalized) {
    return ((candidate + 1) >>> 0) || 1;
  }
  return candidate || 1;
}

export function getNextValidTableSize(minSize: number): number {
  const target = Number.isFinite(minSize) ? Math.ceil(minSize) : MIN_TABLE_SIZE;
  for (const prime of HASH_TABLE_SIZE_OPTIONS) {
    if (prime >= target) {
      return prime;
    }
  }
  return MAX_TABLE_SIZE;
}

export function computeHash(key: number, tableSize: number): number {
  const safeMod = Number.isFinite(tableSize)
    ? Math.max(1, Math.floor(tableSize))
    : 1;
  const safeKey = Number.isFinite(key) ? Math.trunc(key) : 0;
  return ((safeKey % safeMod) + safeMod) % safeMod;
}

export function getMissingTarget(arr: readonly number[]): number {
  if (arr.length === 0) {
    return 7;
  }
  let maxVal = arr[0];
  for (let i = 1; i < arr.length; i += 1) {
    if (arr[i] > maxVal) {
      maxVal = arr[i];
    }
  }
  return maxVal + 7;
}

/**
 * Generates a strictly increasing deterministic array of positive integers.
 */
export function generateSortedDataset(size: number, seed: number): number[] {
  const safeSize = clampInt(
    size,
    MIN_ARRAY_SIZE,
    MAX_ARRAY_SIZE,
    DEFAULT_SEARCH_COMPARE_PARAMS.size,
  );
  const rng = createSeededRng(seed);
  const result: number[] = [];
  let current = 2 + Math.floor(rng() * 6);
  for (let i = 0; i < safeSize; i += 1) {
    result.push(current);
    const step = 1 + Math.floor(rng() * 7);
    current += step;
  }
  return result;
}

/**
 * Produces step-by-step snapshots of linear search from index 0 to arr.length - 1.
 */
export function traceLinearSearch(
  arr: readonly number[],
  target: number,
): LinearSearchStep[] {
  if (arr.length === 0) {
    return [
      {
        index: null,
        checkedIndices: [],
        foundIndex: null,
        comparisons: 0,
        done: true,
        label: '배열이 비어 있어 탐색을 종료합니다.',
      },
    ];
  }

  const steps: LinearSearchStep[] = [
    {
      index: null,
      checkedIndices: [],
      foundIndex: null,
      comparisons: 0,
      done: false,
      label: `탐색 준비: [0]번 칸부터 목표값 ${target}을(를) 순서대로 비교합니다.`,
    },
  ];

  const checked: number[] = [];
  for (let i = 0; i < arr.length; i += 1) {
    checked.push(i);
    const comparisons = i + 1;
    if (arr[i] === target) {
      steps.push({
        index: i,
        checkedIndices: [...checked],
        foundIndex: i,
        comparisons,
        done: true,
        label: `[${i}] = ${arr[i]} == ${target} → 발견! (총 비교 ${comparisons}회)`,
      });
      return steps;
    }
    steps.push({
      index: i,
      checkedIndices: [...checked],
      foundIndex: null,
      comparisons,
      done: false,
      label: `[${i}] = ${arr[i]} ≠ ${target} → 다음 칸으로 이동 (비교 ${comparisons}회)`,
    });
  }

  steps.push({
    index: null,
    checkedIndices: [...checked],
    foundIndex: null,
    comparisons: arr.length,
    done: true,
    label: `마지막 칸까지 확인했으나 ${target}을(를) 찾지 못했습니다. (총 비교 ${arr.length}회)`,
  });

  return steps;
}

/**
 * Produces step-by-step snapshots of binary search on a sorted array.
 */
export function traceBinarySearch(
  arr: readonly number[],
  target: number,
): BinarySearchStep[] {
  if (arr.length === 0) {
    return [
      {
        low: 0,
        mid: null,
        high: -1,
        eliminatedRange: null,
        checkedIndices: [],
        foundIndex: null,
        comparisons: 0,
        done: true,
        label: '배열이 비어 있어 탐색을 종료합니다.',
      },
    ];
  }

  const steps: BinarySearchStep[] = [
    {
      low: 0,
      mid: null,
      high: arr.length - 1,
      eliminatedRange: null,
      checkedIndices: [],
      foundIndex: null,
      comparisons: 0,
      done: false,
      label: `탐색 준비: 구간 [0..${arr.length - 1}]의 가운데(mid)와 목표값 ${target}을(를) 비교합니다.`,
    },
  ];

  let low = 0;
  let high = arr.length - 1;
  let comparisons = 0;
  const checked: number[] = [];

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    comparisons += 1;
    checked.push(mid);
    const val = arr[mid];

    if (val === target) {
      steps.push({
        low,
        mid,
        high,
        eliminatedRange: null,
        checkedIndices: [...checked],
        foundIndex: mid,
        comparisons,
        done: true,
        label: `mid=[${mid}] 값 ${val} == ${target} → 발견! (총 비교 ${comparisons}회)`,
      });
      return steps;
    }

    if (val < target) {
      const eliminated: [number, number] = [low, mid];
      steps.push({
        low,
        mid,
        high,
        eliminatedRange: eliminated,
        checkedIndices: [...checked],
        foundIndex: null,
        comparisons,
        done: false,
        label: `mid=[${mid}] 값 ${val} < ${target} → 왼쪽 절반 [${low}..${mid}] 제외, low = ${mid + 1}`,
      });
      low = mid + 1;
    } else {
      const eliminated: [number, number] = [mid, high];
      steps.push({
        low,
        mid,
        high,
        eliminatedRange: eliminated,
        checkedIndices: [...checked],
        foundIndex: null,
        comparisons,
        done: false,
        label: `mid=[${mid}] 값 ${val} > ${target} → 오른쪽 절반 [${mid}..${high}] 제외, high = ${mid - 1}`,
      });
      high = mid - 1;
    }
  }

  steps.push({
    low,
    mid: null,
    high,
    eliminatedRange: null,
    checkedIndices: [...checked],
    foundIndex: null,
    comparisons,
    done: true,
    label: `low(${low}) > high(${high})로 구간이 비어 ${target}을(를) 찾지 못했습니다. (총 비교 ${comparisons}회)`,
  });

  return steps;
}

function computeMaxCircularCluster(slots: readonly (HashEntry | null)[]): number {
  const n = slots.length;
  if (n === 0) {
    return 0;
  }
  const hasEmpty = slots.some((slot) => slot === null);
  if (!hasEmpty) {
    return n;
  }
  let best = 0;
  let run = 0;
  for (let i = 0; i < n * 2; i += 1) {
    if (slots[i % n] !== null) {
      run += 1;
      if (run > best) {
        best = run;
      }
    } else {
      run = 0;
    }
  }
  return Math.min(best, n);
}

/**
 * Builds a deterministic hash table using h(k) = ((k % tableSize) + tableSize) % tableSize.
 * Guards against infinite loops when linear-probing receives more keys than tableSize.
 */
export function buildHashTable(
  arr: readonly number[],
  tableSize: number,
  mode: HashCollisionMode,
): HashTableResult {
  const safeTableSize = Number.isFinite(tableSize)
    ? Math.max(1, Math.floor(tableSize))
    : DEFAULT_SEARCH_COMPARE_PARAMS.tableSize;

  const buckets: HashEntry[][] = Array.from(
    { length: safeTableSize },
    () => [],
  );
  const slots: (HashEntry | null)[] = Array.from(
    { length: safeTableSize },
    () => null,
  );

  let placedCount = 0;
  let collisionCount = 0;
  let maxChainLength = 0;
  const unplacedKeys: number[] = [];

  if (mode === 'chaining') {
    for (let i = 0; i < arr.length; i += 1) {
      const key = arr[i];
      const home = computeHash(key, safeTableSize);
      if (buckets[home].length > 0) {
        collisionCount += 1;
      }
      buckets[home].push({ key, sourceIndex: i, homeBucket: home });
      placedCount += 1;
      if (buckets[home].length > maxChainLength) {
        maxChainLength = buckets[home].length;
      }
    }
    return {
      mode,
      tableSize: safeTableSize,
      itemCount: arr.length,
      placedCount,
      unplacedCount: 0,
      unplacedKeys,
      collisionCount,
      maxChainLength,
      maxClusterLength: 0,
      loadFactor: arr.length / safeTableSize,
      buckets,
      slots,
    };
  }

  // linear-probing with strict overflow guard
  for (let i = 0; i < arr.length; i += 1) {
    const key = arr[i];
    if (placedCount >= safeTableSize) {
      unplacedKeys.push(key);
      continue;
    }
    const home = computeHash(key, safeTableSize);
    let inserted = false;
    for (let offset = 0; offset < safeTableSize; offset += 1) {
      const slotIdx = (home + offset) % safeTableSize;
      if (slots[slotIdx] === null) {
        if (offset > 0) {
          collisionCount += 1;
        }
        slots[slotIdx] = { key, sourceIndex: i, homeBucket: home };
        placedCount += 1;
        inserted = true;
        break;
      }
    }
    if (!inserted) {
      unplacedKeys.push(key);
    }
  }

  return {
    mode,
    tableSize: safeTableSize,
    itemCount: arr.length,
    placedCount,
    unplacedCount: unplacedKeys.length,
    unplacedKeys,
    collisionCount,
    maxChainLength: 0,
    maxClusterLength: computeMaxCircularCluster(slots),
    loadFactor: arr.length / safeTableSize,
    buckets,
    slots,
  };
}

/**
 * Produces step-by-step snapshots of hash table lookup.
 * In linear-probing, probeCount is strictly bounded by table.tableSize even on a full table.
 */
export function traceHashSearch(
  table: HashTableResult,
  target: number,
): HashSearchStep[] {
  const home = computeHash(target, table.tableSize);
  const steps: HashSearchStep[] = [
    {
      homeBucket: home,
      currentBucket: null,
      chainPosition: null,
      probedBuckets: [],
      probeCount: 0,
      foundIndex: null,
      foundBucket: null,
      comparisons: 0,
      done: false,
      label: `해시 계산: h(${target}) = ${target} mod ${table.tableSize} = ${home}번 ${
        table.mode === 'chaining' ? '버킷' : '슬롯'
      }`,
    },
  ];

  if (table.mode === 'chaining') {
    const bucket = table.buckets[home];
    if (bucket.length === 0) {
      steps.push({
        homeBucket: home,
        currentBucket: home,
        chainPosition: null,
        probedBuckets: [home],
        probeCount: 1,
        foundIndex: null,
        foundBucket: null,
        comparisons: 0,
        done: true,
        label: `[${home}]번 버킷이 비어 있어 ${target}을(를) 찾지 못했습니다. (버킷 확인 1회, 키 비교 0회)`,
      });
      return steps;
    }

    for (let pos = 0; pos < bucket.length; pos += 1) {
      const entry = bucket[pos];
      const comparisons = pos + 1;
      if (entry.key === target) {
        steps.push({
          homeBucket: home,
          currentBucket: home,
          chainPosition: pos,
          probedBuckets: [home],
          probeCount: comparisons,
          foundIndex: entry.sourceIndex,
          foundBucket: home,
          comparisons,
          done: true,
          label: `[${home}]번 버킷 ${pos + 1}번째 노드 ${entry.key} == ${target} → 발견! (키 비교 ${comparisons}회)`,
        });
        return steps;
      }
      steps.push({
        homeBucket: home,
        currentBucket: home,
        chainPosition: pos,
        probedBuckets: [home],
        probeCount: comparisons,
        foundIndex: null,
        foundBucket: null,
        comparisons,
        done: false,
        label: `[${home}]번 버킷 ${pos + 1}번째 노드 ${entry.key} ≠ ${target} → 충돌 체인 다음 노드 확인`,
      });
    }

    steps.push({
      homeBucket: home,
      currentBucket: home,
      chainPosition: null,
      probedBuckets: [home],
      probeCount: bucket.length,
      foundIndex: null,
      foundBucket: null,
      comparisons: bucket.length,
      done: true,
      label: `[${home}]번 버킷 체인(${bucket.length}개)을 끝까지 확인했으나 ${target}이(가) 없습니다. (총 비교 ${bucket.length}회)`,
    });
    return steps;
  }

  // linear-probing: guaranteed probeCount <= table.tableSize
  const probed: number[] = [];
  let comparisons = 0;
  for (let offset = 0; offset < table.tableSize; offset += 1) {
    const slotIdx = (home + offset) % table.tableSize;
    const entry = table.slots[slotIdx];
    const probeCount = offset + 1;
    probed.push(slotIdx);

    if (entry === null) {
      steps.push({
        homeBucket: home,
        currentBucket: slotIdx,
        chainPosition: null,
        probedBuckets: [...probed],
        probeCount,
        foundIndex: null,
        foundBucket: null,
        comparisons,
        done: true,
        label: `[${slotIdx}]번 슬롯이 비어 있어 탐색 종료 — ${target}이(가) 없습니다. (탐사 ${probeCount}회, 키 비교 ${comparisons}회)`,
      });
      return steps;
    }

    comparisons += 1;
    if (entry.key === target) {
      steps.push({
        homeBucket: home,
        currentBucket: slotIdx,
        chainPosition: null,
        probedBuckets: [...probed],
        probeCount,
        foundIndex: entry.sourceIndex,
        foundBucket: slotIdx,
        comparisons,
        done: true,
        label: `[${slotIdx}]번 슬롯 값 ${entry.key} == ${target} → 발견! (탐사 ${probeCount}회, 키 비교 ${comparisons}회)`,
      });
      return steps;
    }

    const nextSlot = (slotIdx + 1) % table.tableSize;
    steps.push({
      homeBucket: home,
      currentBucket: slotIdx,
      chainPosition: null,
      probedBuckets: [...probed],
      probeCount,
      foundIndex: null,
      foundBucket: null,
      comparisons,
      done: false,
      label:
        offset < table.tableSize - 1
          ? `[${slotIdx}]번 슬롯 값 ${entry.key} ≠ ${target} → 충돌! [${nextSlot}]번 슬롯으로 선형 조사`
          : `[${slotIdx}]번 슬롯 값 ${entry.key} ≠ ${target} → 전체 ${table.tableSize}칸 조사 완료`,
    });
  }

  const wasUnplaced = table.unplacedKeys.includes(target);
  steps.push({
    homeBucket: home,
    currentBucket: null,
    chainPosition: null,
    probedBuckets: [...probed],
    probeCount: table.tableSize,
    foundIndex: null,
    foundBucket: null,
    comparisons,
    done: true,
    label: wasUnplaced
      ? `테이블 전체(${table.tableSize}칸)를 순회했으나, 용량 부족으로 ${target}이(가) 배치되지 못해 미발견 종료했습니다.`
      : `테이블 전체(${table.tableSize}칸)를 순회했으나 ${target}이(가) 없어 무한 루프 없이 종료했습니다. (총 비교 ${comparisons}회)`,
  });
  return steps;
}

function formatInteger(n: number): string {
  return Math.round(n).toLocaleString('ko-KR');
}

function formatDecimal(value: number): string {
  if (Math.abs(value - Math.round(value)) < 1e-9) {
    return Math.round(value).toLocaleString('ko-KR');
  }
  return value.toLocaleString('ko-KR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatScientificFromLog10(log10Val: number): string {
  let exponent = Math.floor(log10Val);
  let mantissa = Math.pow(10, log10Val - exponent);
  let mantissaStr = mantissa.toFixed(2);
  if (mantissaStr === '10.00') {
    exponent += 1;
    mantissa = 1;
    mantissaStr = mantissa.toFixed(2);
  }
  return `${mantissaStr}×10${toSuperscript(exponent)}`;
}

function formatScientificPowerOfTwo(n: number): string {
  const nLabel = Number.isInteger(n) ? String(n) : n.toFixed(1);
  const log10Val = n * Math.LOG10E * Math.LN2;
  return `2^${nLabel} ≈ ${formatScientificFromLog10(log10Val)}`;
}

/**
 * Evaluates a complexity function at input size n, safely capping huge values at MAX_OPS
 * so SVG coordinates never contain NaN or Infinity.
 */
export function evaluateComplexity(
  kind: ComplexityClassId,
  n: number,
): ComplexityEvaluation {
  const safeN = Number.isFinite(n) ? Math.max(1, n) : 1;

  switch (kind) {
    case 'O(1)':
      return { value: 1, capped: false, display: '1' };
    case 'O(log n)': {
      const value = Math.log2(safeN);
      return { value, capped: false, display: formatDecimal(value) };
    }
    case 'O(n)': {
      const capped = safeN > MAX_OPS;
      return {
        value: capped ? MAX_OPS : safeN,
        capped,
        display: Number.isInteger(safeN)
          ? formatInteger(safeN)
          : formatDecimal(safeN),
      };
    }
    case 'O(n log n)': {
      const raw = safeN * Math.log2(safeN);
      if (!Number.isFinite(raw) || raw > MAX_OPS) {
        return {
          value: MAX_OPS,
          capped: true,
          display: `> 10${toSuperscript(12)}`,
        };
      }
      return { value: raw, capped: false, display: formatDecimal(raw) };
    }
    case 'O(n^2)': {
      const raw = safeN * safeN;
      if (!Number.isFinite(raw) || raw > MAX_OPS) {
        const log10Val = 2 * Math.log10(safeN);
        return {
          value: MAX_OPS,
          capped: true,
          display: `≈ ${formatScientificFromLog10(log10Val)}`,
        };
      }
      return {
        value: raw,
        capped: false,
        display: Number.isInteger(raw)
          ? formatInteger(raw)
          : formatDecimal(raw),
      };
    }
    case 'O(2^n)': {
      if (safeN > EXP_CAP_N) {
        return {
          value: MAX_OPS,
          capped: true,
          display: formatScientificPowerOfTwo(safeN),
        };
      }
      const raw = Math.pow(2, safeN);
      if (!Number.isFinite(raw) || raw > MAX_OPS) {
        return {
          value: MAX_OPS,
          capped: true,
          display: formatScientificPowerOfTwo(safeN),
        };
      }
      return {
        value: raw,
        capped: false,
        display: Number.isInteger(raw)
          ? formatInteger(raw)
          : formatDecimal(raw),
      };
    }
  }
}

/**
 * Builds deterministic sampled point series for each visible complexity class over [1..maxN].
 */
export function buildGrowthSeries(
  maxN: number,
  visibleClasses: readonly ComplexityClassId[],
): GrowthSeries[] {
  const safeMaxN = clampInt(
    maxN,
    MIN_MAX_N,
    MAX_MAX_N,
    DEFAULT_BIGO_GROWTH_PARAMS.maxN,
  );
  const activeClasses = normalizeVisibleClasses(visibleClasses);

  return activeClasses.map((id) => {
    const points: GrowthPoint[] = [];
    for (let n = 1; n <= safeMaxN; n += 1) {
      const evaluated = evaluateComplexity(id, n);
      points.push({
        n,
        value: evaluated.value,
        capped: evaluated.capped,
        display: evaluated.display,
      });
    }
    return { id, points };
  });
}
