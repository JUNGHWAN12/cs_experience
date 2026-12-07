import {
  BASKET_DATASETS,
  type BasketDataset,
  type BasketTransaction,
} from '../../content/datasets';

export type AssociationPresetId = 'apriori-basket';
export type BasketDatasetId = 'school-canteen' | 'convenience-store';
export type RuleSortBy = 'lift' | 'confidence' | 'support';
export type CandidateStatus = 'frequent' | 'pruned-support' | 'pruned-subset';
export type LiftRelation = 'positive' | 'independent' | 'negative';
export type AprioriStepPhase = 'candidates' | 'frequent' | 'rules';

export interface AprioriBasketParams {
  minSupport: number;
  minConfidence: number;
  datasetId: BasketDatasetId;
  sortBy: RuleSortBy;
}

export interface AprioriCandidate {
  key: string;
  items: string[];
  size: number;
  count: number;
  support: number;
  status: CandidateStatus;
  missingSubset?: string[];
}

export interface AprioriLevel {
  k: number;
  candidates: AprioriCandidate[];
  scanned: AprioriCandidate[];
  prunedBySubset: AprioriCandidate[];
  prunedBySupport: AprioriCandidate[];
  frequent: AprioriCandidate[];
}

export interface AssociationRule {
  id: string;
  antecedent: string[];
  consequent: string[];
  itemset: string[];
  count: number;
  countA: number;
  countB: number;
  support: number;
  supportA: number;
  supportB: number;
  confidence: number;
  lift: number;
  passesConfidence: boolean;
  relation: LiftRelation;
}

export interface AprioriStep {
  index: number;
  k: number;
  phase: AprioriStepPhase;
  code: string;
  title: string;
  description: string;
  candidates: AprioriCandidate[];
  scannedCount: number;
  prunedBySubsetCount: number;
  prunedBySupportCount: number;
  frequentCount: number;
}

export interface AprioriResult {
  totalTransactions: number;
  catalogSize: number;
  catalog: string[];
  minSupport: number;
  minConfidence: number;
  minSupportCount: number;
  maxPossibleItemsets: number;
  totalGeneratedCandidates: number;
  totalScannedCandidates: number;
  totalPrunedBySubset: number;
  totalPrunedBySupport: number;
  totalFrequentItemsets: number;
  levels: AprioriLevel[];
  steps: AprioriStep[];
  allCandidateRules: AssociationRule[];
  passedRules: AssociationRule[];
}

export const FLOAT_EPS = 1e-12;
export const LIFT_INDEPENDENT_EPS = 0.02;
export const MIN_SUPPORT_LIMIT = 0.1;
export const MAX_SUPPORT_LIMIT = 0.9;
export const MIN_CONFIDENCE_LIMIT = 0.1;
export const MAX_CONFIDENCE_LIMIT = 1.0;
export const MAX_TRANSACTIONS = 20;

export const DEFAULT_APRIORI_PARAMS: Readonly<AprioriBasketParams> =
  Object.freeze({
    minSupport: 0.3,
    minConfidence: 0.6,
    datasetId: 'school-canteen',
    sortBy: 'lift',
  });

const KEY_SEP = '\u001f';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getOwn(raw: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function compareCodepoints(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function compareIndexTuples(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return a.length - b.length;
}

function itemsetKey(items: readonly string[]): string {
  return items.join(KEY_SEP);
}

function hasBatchim(text: string): boolean {
  if (text.length === 0) {
    return false;
  }
  const code = text.charCodeAt(text.length - 1);
  if (code < 0xac00 || code > 0xd7a3) {
    return false;
  }
  return (code - 0xac00) % 28 !== 0;
}

function withParticle(text: string, withFinal: string, withoutFinal: string): string {
  return `${text}${hasBatchim(text) ? withFinal : withoutFinal}`;
}

export function isBasketDatasetId(value: unknown): value is BasketDatasetId {
  return value === 'school-canteen' || value === 'convenience-store';
}

export function isRuleSortBy(value: unknown): value is RuleSortBy {
  return value === 'lift' || value === 'confidence' || value === 'support';
}

export function resolveAssociationPresetId(presetId: string): AssociationPresetId {
  return presetId === 'apriori-basket' ? 'apriori-basket' : 'apriori-basket';
}

export function parseAprioriBasketParams(raw: unknown): AprioriBasketParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_APRIORI_PARAMS };
  }

  const rawSupport = getOwn(raw, 'minSupport');
  const minSupport =
    typeof rawSupport === 'number' && Number.isFinite(rawSupport)
      ? roundTwo(clamp(rawSupport, MIN_SUPPORT_LIMIT, MAX_SUPPORT_LIMIT))
      : DEFAULT_APRIORI_PARAMS.minSupport;

  const rawConfidence = getOwn(raw, 'minConfidence');
  const minConfidence =
    typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
      ? roundTwo(clamp(rawConfidence, MIN_CONFIDENCE_LIMIT, MAX_CONFIDENCE_LIMIT))
      : DEFAULT_APRIORI_PARAMS.minConfidence;

  const rawDatasetId = getOwn(raw, 'datasetId');
  const datasetId: BasketDatasetId = isBasketDatasetId(rawDatasetId)
    ? rawDatasetId
    : DEFAULT_APRIORI_PARAMS.datasetId;

  const rawSortBy = getOwn(raw, 'sortBy');
  const sortBy: RuleSortBy = isRuleSortBy(rawSortBy)
    ? rawSortBy
    : DEFAULT_APRIORI_PARAMS.sortBy;

  return {
    minSupport,
    minConfidence,
    datasetId,
    sortBy,
  };
}

export function getBasketDataset(datasetId: BasketDatasetId): BasketDataset {
  const found = BASKET_DATASETS.find((dataset) => dataset.id === datasetId);
  return found ?? BASKET_DATASETS[0];
}

export function cloneTransactions(
  transactions: readonly BasketTransaction[],
): BasketTransaction[] {
  return transactions.map((tx) => ({
    id: tx.id,
    items: [...new Set(tx.items)],
  }));
}

export function formatItemset(items: readonly string[]): string {
  return `{${items.join(', ')}}`;
}

export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) {
    return '0.0%';
  }
  return `${(ratio * 100).toFixed(digits)}%`;
}

function buildEffectiveCatalog(
  catalog: readonly string[],
  txSets: readonly Set<string>[],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const item of catalog) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      ordered.push(item);
    }
  }

  const extras: string[] = [];
  for (const txSet of txSets) {
    for (const item of txSet) {
      if (item.length > 0 && !seen.has(item)) {
        seen.add(item);
        extras.push(item);
      }
    }
  }

  extras.sort(compareCodepoints);
  return [...ordered, ...extras];
}

function classifyLift(lift: number): LiftRelation {
  if (Math.abs(lift - 1) <= LIFT_INDEPENDENT_EPS) {
    return 'independent';
  }
  return lift > 1 + LIFT_INDEPENDENT_EPS ? 'positive' : 'negative';
}

function countItemset(
  items: readonly string[],
  txSets: readonly Set<string>[],
): number {
  let count = 0;
  for (const txSet of txSets) {
    let containsAll = true;
    for (const item of items) {
      if (!txSet.has(item)) {
        containsAll = false;
        break;
      }
    }
    if (containsAll) {
      count += 1;
    }
  }
  return count;
}

function generateJoinedCandidates(
  prevFrequentIndices: readonly (readonly number[])[],
  k: number,
  effectiveCatalog: readonly string[],
): { indices: number[]; items: string[]; key: string }[] {
  const dedup = new Map<string, number[]>();
  const count = prevFrequentIndices.length;

  for (let i = 0; i < count; i += 1) {
    const left = prevFrequentIndices[i];
    for (let j = i + 1; j < count; j += 1) {
      const right = prevFrequentIndices[j];
      const merged = new Set<number>(left);
      for (const idx of right) {
        merged.add(idx);
      }
      if (merged.size !== k) {
        continue;
      }
      const sortedIndices = [...merged].sort((a, b) => a - b);
      const tupleKey = sortedIndices.join(',');
      if (!dedup.has(tupleKey)) {
        dedup.set(tupleKey, sortedIndices);
      }
    }
  }

  const tuples = [...dedup.values()].sort(compareIndexTuples);
  return tuples.map((indices) => {
    const items = indices.map((idx) => effectiveCatalog[idx]);
    return {
      indices,
      items,
      key: itemsetKey(items),
    };
  });
}

function findMissingSubset(
  items: readonly string[],
  prevFrequentKeys: ReadonlySet<string>,
): string[] | undefined {
  for (let omit = 0; omit < items.length; omit += 1) {
    const subset = items.filter((_, idx) => idx !== omit);
    if (!prevFrequentKeys.has(itemsetKey(subset))) {
      return subset;
    }
  }
  return undefined;
}

function buildRulesForItemset(
  candidate: AprioriCandidate,
  totalTransactions: number,
  minConfidence: number,
  supportCountMap: ReadonlyMap<string, number>,
): AssociationRule[] {
  const { items, count, support } = candidate;
  const k = items.length;
  if (k < 2 || totalTransactions <= 0) {
    return [];
  }

  const rules: AssociationRule[] = [];
  const fullMask = (1 << k) - 1;

  for (let mask = 1; mask < fullMask; mask += 1) {
    const antecedent: string[] = [];
    const consequent: string[] = [];
    for (let bit = 0; bit < k; bit += 1) {
      if ((mask & (1 << bit)) !== 0) {
        antecedent.push(items[bit]);
      } else {
        consequent.push(items[bit]);
      }
    }

    const countA = supportCountMap.get(itemsetKey(antecedent)) ?? 0;
    const countB = supportCountMap.get(itemsetKey(consequent)) ?? 0;
    const supportA = countA / totalTransactions;
    const supportB = countB / totalTransactions;
    const confidence = countA > 0 ? count / countA : 0;
    const lift =
      countA > 0 && countB > 0
        ? (count * totalTransactions) / (countA * countB)
        : 0;

    rules.push({
      id: `${antecedent.join('+')}=>${consequent.join('+')}`,
      antecedent,
      consequent,
      itemset: [...items],
      count,
      countA,
      countB,
      support,
      supportA,
      supportB,
      confidence,
      lift,
      passesConfidence: confidence + FLOAT_EPS >= minConfidence,
      relation: classifyLift(lift),
    });
  }

  return rules;
}

export function runApriori(
  transactions: readonly BasketTransaction[],
  catalog: readonly string[],
  minSupport: number,
  minConfidence: number,
  maxK = 3,
): AprioriResult {
  const safeMinSupport = Number.isFinite(minSupport)
    ? clamp(minSupport, 0, 1)
    : DEFAULT_APRIORI_PARAMS.minSupport;
  const safeMinConfidence = Number.isFinite(minConfidence)
    ? clamp(minConfidence, 0, 1)
    : DEFAULT_APRIORI_PARAMS.minConfidence;
  const safeMaxK = Number.isFinite(maxK)
    ? Math.max(1, Math.min(6, Math.floor(maxK)))
    : 3;

  // Deduplicate items inside each transaction so duplicate entries never inflate support > 1.
  const txSets = transactions.map((tx) => {
    const unique = new Set<string>();
    for (const item of tx.items) {
      if (typeof item === 'string' && item.length > 0) {
        unique.add(item);
      }
    }
    return unique;
  });

  const effectiveCatalog = buildEffectiveCatalog(catalog, txSets);
  const catalogSize = effectiveCatalog.length;
  const maxPossibleItemsets =
    catalogSize > 0 ? Math.pow(2, catalogSize) - 1 : 0;
  const totalTransactions = txSets.length;

  if (totalTransactions === 0) {
    return {
      totalTransactions: 0,
      catalogSize,
      catalog: effectiveCatalog,
      minSupport: safeMinSupport,
      minConfidence: safeMinConfidence,
      minSupportCount: 0,
      maxPossibleItemsets,
      totalGeneratedCandidates: 0,
      totalScannedCandidates: 0,
      totalPrunedBySubset: 0,
      totalPrunedBySupport: 0,
      totalFrequentItemsets: 0,
      levels: [],
      steps: [],
      allCandidateRules: [],
      passedRules: [],
    };
  }

  const minSupportCount =
    safeMinSupport <= 0
      ? 1
      : Math.max(1, Math.ceil(safeMinSupport * totalTransactions - FLOAT_EPS));

  const itemIndexMap = new Map<string, number>();
  effectiveCatalog.forEach((item, idx) => {
    itemIndexMap.set(item, idx);
  });

  const supportCountMap = new Map<string, number>();
  const levels: AprioriLevel[] = [];
  const steps: AprioriStep[] = [];

  let totalGeneratedCandidates = 0;
  let totalScannedCandidates = 0;
  let totalPrunedBySubset = 0;
  let totalPrunedBySupport = 0;
  let totalFrequentItemsets = 0;

  let prevFrequentIndices: number[][] = [];
  let prevFrequentKeys = new Set<string>();
  let stoppedEarlyReason = '';

  const effectiveMaxK = Math.min(safeMaxK, catalogSize);

  for (let k = 1; k <= effectiveMaxK; k += 1) {
    const candidates: AprioriCandidate[] = [];

    if (k === 1) {
      for (const item of effectiveCatalog) {
        const items = [item];
        const count = countItemset(items, txSets);
        const support = count / totalTransactions;
        const isFrequent = count > 0 && support + FLOAT_EPS >= safeMinSupport;
        const key = itemsetKey(items);
        if (isFrequent) {
          supportCountMap.set(key, count);
        }
        candidates.push({
          key,
          items,
          size: 1,
          count,
          support,
          status: isFrequent ? 'frequent' : 'pruned-support',
        });
      }
    } else {
      if (prevFrequentIndices.length < 2) {
        stoppedEarlyReason = `L${k - 1}의 빈발 항목 집합이 ${prevFrequentIndices.length}개뿐이라 C${k} 후보를 만들 수 없어 탐색을 조기 종료했습니다.`;
        break;
      }

      const joined = generateJoinedCandidates(
        prevFrequentIndices,
        k,
        effectiveCatalog,
      );

      if (joined.length === 0) {
        stoppedEarlyReason = `L${k - 1}에서 ${k - 2}개 항목을 공유하며 결합할 수 있는 쌍이 없어 C${k} 생성을 생략하고 조기 종료했습니다.`;
        break;
      }

      for (const entry of joined) {
        const missingSubset =
          k >= 3 ? findMissingSubset(entry.items, prevFrequentKeys) : undefined;
        if (missingSubset) {
          candidates.push({
            key: entry.key,
            items: entry.items,
            size: k,
            count: 0,
            support: 0,
            status: 'pruned-subset',
            missingSubset,
          });
          continue;
        }

        const count = countItemset(entry.items, txSets);
        const support = count / totalTransactions;
        const isFrequent = count > 0 && support + FLOAT_EPS >= safeMinSupport;
        if (isFrequent) {
          supportCountMap.set(entry.key, count);
        }
        candidates.push({
          key: entry.key,
          items: entry.items,
          size: k,
          count,
          support,
          status: isFrequent ? 'frequent' : 'pruned-support',
        });
      }
    }

    const prunedBySubset = candidates.filter(
      (candidate) => candidate.status === 'pruned-subset',
    );
    const scanned = candidates.filter(
      (candidate) => candidate.status !== 'pruned-subset',
    );
    const prunedBySupport = candidates.filter(
      (candidate) => candidate.status === 'pruned-support',
    );
    const frequent = candidates.filter(
      (candidate) => candidate.status === 'frequent',
    );

    totalGeneratedCandidates += candidates.length;
    totalScannedCandidates += scanned.length;
    totalPrunedBySubset += prunedBySubset.length;
    totalPrunedBySupport += prunedBySupport.length;
    totalFrequentItemsets += frequent.length;

    levels.push({
      k,
      candidates,
      scanned,
      prunedBySubset,
      prunedBySupport,
      frequent,
    });

    const candidateDesc =
      k === 1
        ? `전체 품목 ${candidates.length}개를 1-항목 후보(C1)로 만들고 ${totalTransactions}건의 거래를 스캔해 지지도를 계산했습니다.`
        : prunedBySubset.length > 0
          ? `L${k - 1} 자가 결합으로 후보 ${candidates.length}개를 만든 뒤, 하향 폐쇄성으로 미빈발 (${k - 1})-부분집합을 포함한 ${prunedBySubset.length}개를 스캔 전에 제거하고 ${scanned.length}개만 거래에서 집계했습니다.`
          : `L${k - 1} 자가 결합으로 ${k}-항목 후보(C${k}) ${candidates.length}개를 생성했습니다. 사전 가지치기 대상은 0개이며 ${scanned.length}개를 스캔했습니다.`;

    steps.push({
      index: steps.length,
      k,
      phase: 'candidates',
      code: `C${k}`,
      title: `C${k} 후보 생성 · 스캔`,
      description: candidateDesc,
      candidates,
      scannedCount: scanned.length,
      prunedBySubsetCount: prunedBySubset.length,
      prunedBySupportCount: prunedBySupport.length,
      frequentCount: frequent.length,
    });

    const frequentDesc =
      frequent.length > 0
        ? `최소 지지도 ${formatPercent(safeMinSupport)} (${minSupportCount}건 이상)를 만족한 ${frequent.length}개를 L${k}로 유지하고, 지지도 미달 ${prunedBySupport.length}개${prunedBySubset.length > 0 ? ` · 사전 가지치기 ${prunedBySubset.length}개` : ''}를 제외했습니다.`
        : `최소 지지도 ${formatPercent(safeMinSupport)} (${minSupportCount}건 이상)를 만족한 ${k}-항목 집합이 없어 L${k}가 비었습니다(지지도 미달 ${prunedBySupport.length}개${prunedBySubset.length > 0 ? ` · 사전 가지치기 ${prunedBySubset.length}개` : ''}).`;

    steps.push({
      index: steps.length,
      k,
      phase: 'frequent',
      code: `L${k}`,
      title: `L${k} 빈발 집합 확정`,
      description: frequentDesc,
      candidates: frequent,
      scannedCount: scanned.length,
      prunedBySubsetCount: prunedBySubset.length,
      prunedBySupportCount: prunedBySupport.length,
      frequentCount: frequent.length,
    });

    prevFrequentIndices = frequent.map((entry) =>
      entry.items.map((item) => itemIndexMap.get(item) ?? 0),
    );
    prevFrequentKeys = new Set(frequent.map((entry) => entry.key));

    if (frequent.length === 0) {
      if (k < effectiveMaxK) {
        stoppedEarlyReason = `L${k}가 비어 있으므로 하향 폐쇄성에 따라 더 큰 집합을 확인하지 않고 종료했습니다.`;
      }
      break;
    }
  }

  const allCandidateRules: AssociationRule[] = [];
  for (const level of levels) {
    if (level.k < 2) {
      continue;
    }
    for (const candidate of level.frequent) {
      const generated = buildRulesForItemset(
        candidate,
        totalTransactions,
        safeMinConfidence,
        supportCountMap,
      );
      allCandidateRules.push(...generated);
    }
  }

  const passedRules = allCandidateRules.filter((rule) => rule.passesConfidence);
  const multiItemFrequent = levels
    .filter((level) => level.k >= 2)
    .flatMap((level) => level.frequent);

  const rulesSummaryBase = `크기 2 이상 빈발 집합 ${multiItemFrequent.length}개에서 후보 규칙 ${allCandidateRules.length}개를 만들고, 최소 신뢰도 ${formatPercent(safeMinConfidence)} 이상인 규칙 ${passedRules.length}개를 채택했습니다.`;
  const rulesDescription = stoppedEarlyReason
    ? `${stoppedEarlyReason} ${rulesSummaryBase}`
    : `${rulesSummaryBase} 총 ${totalPrunedBySubset}개 후보를 사전 가지치기했습니다.`;

  steps.push({
    index: steps.length,
    k: levels.length > 0 ? levels[levels.length - 1].k : 0,
    phase: 'rules',
    code: 'RULES',
    title: '규칙 생성 완료',
    description: rulesDescription,
    candidates: multiItemFrequent,
    scannedCount: totalScannedCandidates,
    prunedBySubsetCount: totalPrunedBySubset,
    prunedBySupportCount: totalPrunedBySupport,
    frequentCount: multiItemFrequent.length,
  });

  return {
    totalTransactions,
    catalogSize,
    catalog: effectiveCatalog,
    minSupport: safeMinSupport,
    minConfidence: safeMinConfidence,
    minSupportCount,
    maxPossibleItemsets,
    totalGeneratedCandidates,
    totalScannedCandidates,
    totalPrunedBySubset,
    totalPrunedBySupport,
    totalFrequentItemsets,
    levels,
    steps,
    allCandidateRules,
    passedRules,
  };
}

function compareMetricDesc(a: number, b: number): number {
  if (Math.abs(a - b) <= FLOAT_EPS) {
    return 0;
  }
  return b - a;
}

export function sortRules(
  rules: readonly AssociationRule[],
  sortBy: RuleSortBy,
): AssociationRule[] {
  return [...rules].sort((a, b) => {
    const primary =
      sortBy === 'lift'
        ? compareMetricDesc(a.lift, b.lift)
        : sortBy === 'confidence'
          ? compareMetricDesc(a.confidence, b.confidence)
          : compareMetricDesc(a.support, b.support);
    if (primary !== 0) {
      return primary;
    }

    const tieLift = compareMetricDesc(a.lift, b.lift);
    if (tieLift !== 0) {
      return tieLift;
    }
    const tieConf = compareMetricDesc(a.confidence, b.confidence);
    if (tieConf !== 0) {
      return tieConf;
    }
    const tieSupp = compareMetricDesc(a.support, b.support);
    if (tieSupp !== 0) {
      return tieSupp;
    }
    if (a.count !== b.count) {
      return b.count - a.count;
    }

    const antCmp = compareCodepoints(
      itemsetKey(a.antecedent),
      itemsetKey(b.antecedent),
    );
    if (antCmp !== 0) {
      return antCmp;
    }
    return compareCodepoints(
      itemsetKey(a.consequent),
      itemsetKey(b.consequent),
    );
  });
}

export function formatRuleInterpretation(
  rule: AssociationRule,
  totalTransactions: number,
): string {
  if (totalTransactions <= 0) {
    return '거래 데이터가 없어 연관 규칙을 해석할 수 없습니다.';
  }

  const antText = rule.antecedent.join('·');
  const consText = rule.consequent.join('·');
  const supportPct = formatPercent(rule.support);
  const confPct = formatPercent(rule.confidence);
  const liftText = rule.lift.toFixed(2);

  const relationClause =
    rule.relation === 'positive'
      ? `우연 대비 Lift ${liftText}배로 함께 구매되는 경향(양의 상관)이 나타납니다.`
      : rule.relation === 'independent'
        ? `우연 대비 Lift ${liftText}배(≈ 1)로 서로 거의 독립적인 구매 관계입니다.`
        : `우연 대비 Lift ${liftText}배(< 1)로 함께 사기보다 따로 사는 경향(음의 상관)이 나타납니다.`;

  return `전체 ${totalTransactions}건 중 ${rule.count}건(${supportPct})에서 ${withParticle(antText, '과', '와')} ${withParticle(consText, '이', '가')} 함께 구매되었고, ${withParticle(antText, '을', '를')} 산 ${rule.countA}건 중 ${rule.count}건(${confPct})이 ${withParticle(consText, '을', '를')} 함께 샀습니다. ${relationClause}`;
}
