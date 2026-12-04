export interface DescriptiveStats {
  count: number;
  missingCount: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  lowerFence: number | null;
  upperFence: number | null;
  stdDev: number | null;
  outlierIndices: number[];
}

export type MissingStrategy = 'keep' | 'drop' | 'mean' | 'median';
export type NormalizationMode = 'none' | 'minmax' | 'zscore';
export type JoinType = 'inner' | 'left';

export type SimpsonInputRecord =
  | { group: string; subgroup: string; admitted: number; total: number }
  | { group: string; subgroup: string; admitted: number; applicants: number };

export interface SimpsonGroupSummary {
  group: string;
  admitted: number;
  total: number;
  rate: number;
}

export interface SimpsonSubgroupSummary {
  subgroup: string;
  groups: SimpsonGroupSummary[];
}

export interface SimpsonEvaluation {
  overallByGroup: SimpsonGroupSummary[];
  bySubgroup: SimpsonSubgroupSummary[];
  paradoxDetected: boolean;
}

export interface HistogramBin {
  start: number;
  end: number;
  count: number;
}

export interface LinearFit {
  slope: number;
  intercept: number;
}

function isFiniteNumeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Clamps a finite numeric value into [min, max], returning min if non-finite. */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function interpolateQuantile(sorted: readonly number[], q: number): number {
  const n = sorted.length;
  if (n === 1) {
    return sorted[0];
  }
  const pos = (n - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) {
    return sorted[lo];
  }
  const weight = pos - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

/**
 * Computes descriptive statistics, quartiles, Tukey 1.5*IQR fences,
 * population standard deviation, and original-array outlier indices.
 */
export function computeDescriptiveStats(
  values: readonly (number | null | undefined)[],
): DescriptiveStats {
  const validValues: number[] = [];
  let missingCount = 0;

  for (const value of values) {
    if (isFiniteNumeric(value)) {
      validValues.push(value);
    } else {
      missingCount += 1;
    }
  }

  const count = validValues.length;
  if (count === 0) {
    return {
      count: 0,
      missingCount,
      mean: null,
      median: null,
      min: null,
      max: null,
      q1: null,
      q3: null,
      iqr: null,
      lowerFence: null,
      upperFence: null,
      stdDev: null,
      outlierIndices: [],
    };
  }

  const sorted = [...validValues].sort((a, b) => a - b);
  const sum = validValues.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;

  const q1 = interpolateQuantile(sorted, 0.25);
  const median = interpolateQuantile(sorted, 0.5);
  const q3 = interpolateQuantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  const variance =
    validValues.reduce((acc, v) => {
      const diff = v - mean;
      return acc + diff * diff;
    }, 0) / count;
  const stdDev = Math.sqrt(Math.max(0, variance));

  const outlierIndices: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (isFiniteNumeric(v) && (v < lowerFence || v > upperFence)) {
      outlierIndices.push(i);
    }
  }

  return {
    count,
    missingCount,
    mean,
    median,
    min: sorted[0],
    max: sorted[count - 1],
    q1,
    q3,
    iqr,
    lowerFence,
    upperFence,
    stdDev,
    outlierIndices,
  };
}

/**
 * Applies a missing-value strategy to a target column without mutating input rows.
 */
export function handleMissingValues(
  rows: readonly Record<string, string | number | null>[],
  column: string,
  strategy: MissingStrategy,
): Record<string, string | number | null>[] {
  if (strategy === 'keep') {
    return rows.map((row) => ({ ...row }));
  }

  if (strategy === 'drop') {
    const kept: Record<string, string | number | null>[] = [];
    for (const row of rows) {
      const cell = Object.hasOwn(row, column) ? row[column] : null;
      if (cell !== null && cell !== undefined && !(typeof cell === 'number' && !Number.isFinite(cell))) {
        kept.push({ ...row });
      }
    }
    return kept;
  }

  const numericValues = rows.map((row) => {
    const cell = Object.hasOwn(row, column) ? row[column] : null;
    return isFiniteNumeric(cell) ? cell : null;
  });
  const stats = computeDescriptiveStats(numericValues);
  const replacement = strategy === 'mean' ? stats.mean : stats.median;

  return rows.map((row) => {
    const copy: Record<string, string | number | null> = { ...row };
    const cell = Object.hasOwn(copy, column) ? copy[column] : null;
    const isMissing =
      cell === null ||
      cell === undefined ||
      (typeof cell === 'number' && !Number.isFinite(cell));

    if (isMissing && replacement !== null && Number.isFinite(replacement)) {
      copy[column] = replacement;
    }
    return copy;
  });
}

/**
 * Normalizes a numeric column using 'none', 'minmax' ([0, 1]), or 'zscore'.
 * Degenerate zero-variance arrays map finite entries to 0 without NaN.
 */
export function normalizeColumn(
  values: readonly (number | null | undefined)[],
  mode: NormalizationMode,
): (number | null)[] {
  if (mode === 'none') {
    return values.map((v) => (isFiniteNumeric(v) ? v : null));
  }

  const stats = computeDescriptiveStats(values);
  if (stats.count === 0 || stats.min === null || stats.max === null || stats.mean === null || stats.stdDev === null) {
    return values.map(() => null);
  }

  if (mode === 'minmax') {
    const range = stats.max - stats.min;
    if (range === 0) {
      return values.map((v) => (isFiniteNumeric(v) ? 0 : null));
    }
    return values.map((v) =>
      isFiniteNumeric(v) ? (v - stats.min!) / range : null,
    );
  }

  // Z-score standardization
  if (stats.stdDev === 0) {
    return values.map((v) => (isFiniteNumeric(v) ? 0 : null));
  }
  return values.map((v) =>
    isFiniteNumeric(v) ? (v - stats.mean!) / stats.stdDev! : null,
  );
}

/**
 * Computes pairwise Pearson correlation coefficient r and valid pair count.
 * Returns r: null when fewer than 2 pairs exist or either variable has zero variance.
 */
export function pearsonCorrelation(
  xs: readonly (number | null | undefined)[],
  ys: readonly (number | null | undefined)[],
): { r: number | null; pairCount: number } {
  const len = Math.min(xs.length, ys.length);
  const pairs: [number, number][] = [];

  for (let i = 0; i < len; i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (isFiniteNumeric(x) && isFiniteNumeric(y)) {
      pairs.push([x, y]);
    }
  }

  const pairCount = pairs.length;
  if (pairCount < 2) {
    return { r: null, pairCount };
  }

  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / pairCount;
  const meanY = sumY / pairCount;

  let sumXX = 0;
  let sumYY = 0;
  let sumXY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    sumXX += dx * dx;
    sumYY += dy * dy;
    sumXY += dx * dy;
  }

  if (sumXX <= 0 || sumYY <= 0) {
    return { r: null, pairCount };
  }

  const denom = Math.sqrt(sumXX * sumYY);
  if (denom <= 0 || !Number.isFinite(denom)) {
    return { r: null, pairCount };
  }

  const rawR = sumXY / denom;
  if (!Number.isFinite(rawR)) {
    return { r: null, pairCount };
  }
  return { r: clampNumber(rawR, -1, 1), pairCount };
}

/** Computes ordinary least squares linear fit for valid pairs, or null if degenerate. */
export function computeLinearFit(
  xs: readonly (number | null | undefined)[],
  ys: readonly (number | null | undefined)[],
): LinearFit | null {
  const len = Math.min(xs.length, ys.length);
  const pairs: [number, number][] = [];
  for (let i = 0; i < len; i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (isFiniteNumeric(x) && isFiniteNumeric(y)) {
      pairs.push([x, y]);
    }
  }
  if (pairs.length < 2) {
    return null;
  }

  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / pairs.length;
  const meanY = sumY / pairs.length;

  let sumXX = 0;
  let sumXY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    sumXX += dx * dx;
    sumXY += dx * (y - meanY);
  }
  if (sumXX <= 0) {
    return null;
  }

  const slope = sumXY / sumXX;
  const intercept = meanY - slope * meanX;
  if (!Number.isFinite(slope) || !Number.isFinite(intercept)) {
    return null;
  }
  return { slope, intercept };
}

/** Builds equal-width histogram bins for finite values without NaN bounds. */
export function buildHistogramBins(
  values: readonly (number | null | undefined)[],
  binCount = 6,
): HistogramBin[] {
  const valid = values.filter(isFiniteNumeric);
  if (valid.length === 0) {
    return [];
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  if (min === max) {
    return [{ start: min - 0.5, end: max + 0.5, count: valid.length }];
  }

  const safeBins = Math.max(1, Math.round(binCount));
  const width = (max - min) / safeBins;
  const bins: HistogramBin[] = Array.from({ length: safeBins }, (_, i) => ({
    start: min + i * width,
    end: i === safeBins - 1 ? max : min + (i + 1) * width,
    count: 0,
  }));

  for (const v of valid) {
    const rawIdx = Math.floor((v - min) / width);
    const idx = Math.min(safeBins - 1, Math.max(0, rawIdx));
    bins[idx].count += 1;
  }

  return bins;
}

/**
 * Performs an inner or left outer relational join on `key` without mutating inputs.
 */
export function joinTables(
  left: readonly Record<string, string | number | null>[],
  right: readonly Record<string, string | number | null>[],
  key: string,
  type: JoinType,
): Record<string, string | number | null>[] {
  const rightExtraKeys: string[] = [];
  const seenKeys = new Set<string>();

  for (const rRow of right) {
    for (const col of Object.keys(rRow)) {
      if (col !== key && !seenKeys.has(col)) {
        seenKeys.add(col);
        rightExtraKeys.push(col);
      }
    }
  }

  const rightIndex = new Map<
    string | number,
    Record<string, string | number | null>[]
  >();
  for (const rRow of right) {
    const rKey = Object.hasOwn(rRow, key) ? rRow[key] : null;
    if (rKey === null || rKey === undefined) {
      continue;
    }
    const bucket = rightIndex.get(rKey);
    if (bucket) {
      bucket.push(rRow);
    } else {
      rightIndex.set(rKey, [rRow]);
    }
  }

  const emptyRightExtras: Record<string, string | number | null> = {};
  for (const extraKey of rightExtraKeys) {
    emptyRightExtras[extraKey] = null;
  }

  const result: Record<string, string | number | null>[] = [];
  for (const lRow of left) {
    const lKey = Object.hasOwn(lRow, key) ? lRow[key] : null;
    const matches =
      lKey !== null && lKey !== undefined ? rightIndex.get(lKey) : undefined;

    if (matches && matches.length > 0) {
      for (const match of matches) {
        const merged: Record<string, string | number | null> = { ...lRow };
        for (const extraKey of rightExtraKeys) {
          merged[extraKey] = Object.hasOwn(match, extraKey)
            ? match[extraKey]
            : null;
        }
        result.push(merged);
      }
    } else if (type === 'left') {
      result.push({
        ...lRow,
        ...emptyRightExtras,
      });
    }
  }

  return result;
}

/**
 * Aggregates group admission rates overall and per subgroup, and detects
 * Simpson's Paradox when overall group ordering strictly reverses across every subgroup.
 */
export function evaluateSimpsonsParadox(
  records: readonly SimpsonInputRecord[],
): SimpsonEvaluation {
  const overallMap = new Map<string, { admitted: number; total: number }>();
  const subgroupMap = new Map<
    string,
    Map<string, { admitted: number; total: number }>
  >();
  const groupOrder: string[] = [];
  const subgroupOrder: string[] = [];

  for (const rec of records) {
    const rawTotal = 'total' in rec ? rec.total : rec.applicants;
    const safeTotal =
      isFiniteNumeric(rawTotal) && rawTotal > 0 ? rawTotal : 0;
    const safeAdmitted =
      isFiniteNumeric(rec.admitted) && rec.admitted >= 0
        ? Math.min(rec.admitted, safeTotal)
        : 0;

    if (!overallMap.has(rec.group)) {
      groupOrder.push(rec.group);
      overallMap.set(rec.group, { admitted: 0, total: 0 });
    }
    const overallAcc = overallMap.get(rec.group)!;
    overallAcc.admitted += safeAdmitted;
    overallAcc.total += safeTotal;

    if (!subgroupMap.has(rec.subgroup)) {
      subgroupOrder.push(rec.subgroup);
      subgroupMap.set(rec.subgroup, new Map());
    }
    const subGroupEntries = subgroupMap.get(rec.subgroup)!;
    const existing = subGroupEntries.get(rec.group);
    if (existing) {
      existing.admitted += safeAdmitted;
      existing.total += safeTotal;
    } else {
      subGroupEntries.set(rec.group, {
        admitted: safeAdmitted,
        total: safeTotal,
      });
    }
  }

  const overallByGroup: SimpsonGroupSummary[] = groupOrder.map((group) => {
    const agg = overallMap.get(group)!;
    return {
      group,
      admitted: agg.admitted,
      total: agg.total,
      rate: agg.total > 0 ? agg.admitted / agg.total : 0,
    };
  });

  const bySubgroup: SimpsonSubgroupSummary[] = subgroupOrder.map(
    (subgroup) => {
      const subEntries = subgroupMap.get(subgroup)!;
      const groups: SimpsonGroupSummary[] = [];
      for (const group of groupOrder) {
        const entry = subEntries.get(group);
        if (entry) {
          groups.push({
            group,
            admitted: entry.admitted,
            total: entry.total,
            rate: entry.total > 0 ? entry.admitted / entry.total : 0,
          });
        }
      }
      return { subgroup, groups };
    },
  );

  let paradoxDetected = false;
  if (overallByGroup.length >= 2 && bySubgroup.length >= 2) {
    for (let i = 0; i < overallByGroup.length && !paradoxDetected; i += 1) {
      for (let j = 0; j < overallByGroup.length && !paradoxDetected; j += 1) {
        if (i === j) {
          continue;
        }
        const higherOverall = overallByGroup[i];
        const lowerOverall = overallByGroup[j];
        if (higherOverall.rate <= lowerOverall.rate) {
          continue;
        }

        let comparableSubgroups = 0;
        let reversedInEverySubgroup = true;
        for (const sub of bySubgroup) {
          const gHigh = sub.groups.find((g) => g.group === higherOverall.group);
          const gLow = sub.groups.find((g) => g.group === lowerOverall.group);
          if (!gHigh || !gLow || gHigh.total <= 0 || gLow.total <= 0) {
            continue;
          }
          comparableSubgroups += 1;
          if (gLow.rate <= gHigh.rate) {
            reversedInEverySubgroup = false;
            break;
          }
        }

        if (comparableSubgroups >= 2 && reversedInEverySubgroup) {
          paradoxDetected = true;
        }
      }
    }
  }

  return {
    overallByGroup,
    bySubgroup,
    paradoxDetected,
  };
}
