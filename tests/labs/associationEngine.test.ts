import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BASKET_DATASETS } from '../../src/content/datasets';
import AssociationLab from '../../src/labs/association-lab';
import {
  DEFAULT_APRIORI_PARAMS,
  MAX_CONFIDENCE_LIMIT,
  MAX_SUPPORT_LIMIT,
  MIN_CONFIDENCE_LIMIT,
  MIN_SUPPORT_LIMIT,
  cloneTransactions,
  formatRuleInterpretation,
  getBasketDataset,
  parseAprioriBasketParams,
  runApriori,
  sortRules,
} from '../../src/labs/association-lab/engine';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';

function findRule(
  rules: ReturnType<typeof runApriori>['allCandidateRules'],
  antecedent: string[],
  consequent: string[],
) {
  return rules.find(
    (rule) =>
      rule.antecedent.join('|') === antecedent.join('|') &&
      rule.consequent.join('|') === consequent.join('|'),
  );
}

describe('association-lab pure Apriori engine', () => {
  it('computes exact support, confidence, lift, and positive relations on school-canteen (12 transactions)', () => {
    const canteen = getBasketDataset('school-canteen');
    expect(canteen.transactions).toHaveLength(12);

    const res = runApriori(canteen.transactions, canteen.catalog, 0.3, 0.6);
    expect(res.totalTransactions).toBe(12);
    expect(res.catalogSize).toBe(6);
    expect(res.maxPossibleItemsets).toBe(63);
    expect(res.minSupportCount).toBe(4);

    // L1 exact counts
    const l1 = res.levels[0];
    expect(l1.k).toBe(1);
    expect(l1.frequent).toHaveLength(6);
    const kimbap = l1.frequent.find((c) => c.items[0] === '삼각김밥');
    const ramen = l1.frequent.find((c) => c.items[0] === '컵라면');
    expect(kimbap?.count).toBe(6);
    expect(kimbap?.support).toBeCloseTo(6 / 12, 12);
    expect(ramen?.count).toBe(5);
    expect(ramen?.support).toBeCloseTo(5 / 12, 12);

    // L2 exact pairs: {삼각김밥, 컵라면} (5/12) and {바나나우유, 초코빵} (4/12)
    const l2 = res.levels[1];
    expect(l2.k).toBe(2);
    expect(l2.candidates).toHaveLength(15);
    expect(l2.frequent).toHaveLength(2);
    const pairKR = l2.frequent.find(
      (c) => c.items.includes('삼각김밥') && c.items.includes('컵라면'),
    );
    expect(pairKR?.count).toBe(5);
    expect(pairKR?.support).toBeCloseTo(5 / 12, 12);

    // Exact rule values
    const ramenToKimbap = findRule(res.passedRules, ['컵라면'], ['삼각김밥']);
    expect(ramenToKimbap).toBeDefined();
    expect(ramenToKimbap!.support).toBeCloseTo(5 / 12, 12);
    expect(ramenToKimbap!.confidence).toBeCloseTo(1.0, 12);
    expect(ramenToKimbap!.lift).toBeCloseTo(2.0, 12);
    expect(ramenToKimbap!.relation).toBe('positive');

    const kimbapToRamen = findRule(res.passedRules, ['삼각김밥'], ['컵라면']);
    expect(kimbapToRamen).toBeDefined();
    expect(kimbapToRamen!.support).toBeCloseTo(5 / 12, 12);
    expect(kimbapToRamen!.confidence).toBeCloseTo(5 / 6, 12);
    expect(kimbapToRamen!.lift).toBeCloseTo(2.0, 12);
    expect(kimbapToRamen!.relation).toBe('positive');

    const chocoToMilk = findRule(res.passedRules, ['초코빵'], ['바나나우유']);
    expect(chocoToMilk).toBeDefined();
    expect(chocoToMilk!.support).toBeCloseTo(4 / 12, 12);
    expect(chocoToMilk!.confidence).toBeCloseTo(4 / 5, 12);
    expect(chocoToMilk!.lift).toBeCloseTo(1.92, 12);
    expect(chocoToMilk!.relation).toBe('positive');
    expect(res.passedRules).toHaveLength(4);
  });

  it('detects negative lift (0.4 < 1) for {삼각김밥, 초코빵} when minSupport <= 0.08 and independent lift (1.0) on convenience-store', () => {
    const canteen = getBasketDataset('school-canteen');
    const lowRes = runApriori(canteen.transactions, canteen.catalog, 0.08, 0.1);

    const kimbapToChoco = findRule(
      lowRes.allCandidateRules,
      ['삼각김밥'],
      ['초코빵'],
    );
    expect(kimbapToChoco).toBeDefined();
    expect(kimbapToChoco!.count).toBe(1);
    expect(kimbapToChoco!.support).toBeCloseTo(1 / 12, 12);
    expect(kimbapToChoco!.supportA).toBeCloseTo(6 / 12, 12);
    expect(kimbapToChoco!.supportB).toBeCloseTo(5 / 12, 12);
    expect(kimbapToChoco!.confidence).toBeCloseTo(1 / 6, 12);
    expect(kimbapToChoco!.lift).toBeCloseTo(0.4, 12);
    expect(kimbapToChoco!.relation).toBe('negative');

    // Also verifies 3-itemset rule splitting: 2^3 - 2 = 6 rules for {삼각김밥, 컵라면, 생수}
    const triRules = lowRes.allCandidateRules.filter(
      (rule) =>
        rule.itemset.length === 3 &&
        rule.itemset.includes('삼각김밥') &&
        rule.itemset.includes('컵라면') &&
        rule.itemset.includes('생수'),
    );
    expect(triRules).toHaveLength(6);

    // Independent relation on convenience-store: {샌드위치, 샐러드} count 2/10, P(샌드위치)=0.5, P(샐러드)=0.4 -> Lift = 1.0
    const store = getBasketDataset('convenience-store');
    const storeRes = runApriori(store.transactions, store.catalog, 0.2, 0.4);
    const saladToSandwich = findRule(
      storeRes.allCandidateRules,
      ['샐러드'],
      ['샌드위치'],
    );
    expect(saladToSandwich).toBeDefined();
    expect(saladToSandwich!.lift).toBeCloseTo(1.0, 12);
    expect(saladToSandwich!.relation).toBe('independent');
  });

  it('handles IEEE-754 decimal boundary precision (3/10 matches minSupport = 0.3, 3/5 matches minConfidence = 0.6)', () => {
    const store = getBasketDataset('convenience-store');
    // 0.1 + 0.2 === 0.30000000000000004 in IEEE-754
    const res = runApriori(store.transactions, store.catalog, 0.1 + 0.2, 0.6);

    const l1Names = res.levels[0].frequent.map((c) => c.items[0]);
    expect(l1Names).toContain('우산');
    expect(l1Names).toContain('핫팩');
    expect(l1Names).toContain('생수');

    const umbrellaHotpack = res.levels[1].frequent.find(
      (c) => c.items.includes('우산') && c.items.includes('핫팩'),
    );
    expect(umbrellaHotpack).toBeDefined();
    expect(umbrellaHotpack!.count).toBe(3);
    expect(umbrellaHotpack!.support).toBeCloseTo(0.3, 12);

    // Exact 3/5 = 0.6 confidence boundary on school-canteen (생수 -> 삼각김밥)
    const canteen = getBasketDataset('school-canteen');
    const res25 = runApriori(canteen.transactions, canteen.catalog, 0.25, 0.6);
    const waterToKimbap = findRule(res25.passedRules, ['생수'], ['삼각김밥']);
    expect(waterToKimbap).toBeDefined();
    expect(waterToKimbap!.confidence).toBeCloseTo(0.6, 12);
    expect(waterToKimbap!.passesConfidence).toBe(true);

    // Opposite direction (삼각김밥 -> 생수) has confidence 3/6 = 0.5 < 0.6
    const kimbapToWater = findRule(
      res25.allCandidateRules,
      ['삼각김밥'],
      ['생수'],
    );
    expect(kimbapToWater).toBeDefined();
    expect(kimbapToWater!.passesConfidence).toBe(false);
    expect(findRule(res25.passedRules, ['삼각김밥'], ['생수'])).toBeUndefined();
  });

  it('eliminates 3-itemsets via Apriori downward-closure pre-pruning (pruned-subset) before counting', () => {
    const canteen = getBasketDataset('school-canteen');
    const res = runApriori(canteen.transactions, canteen.catalog, 0.25, 0.6);

    const level3 = res.levels.find((level) => level.k === 3);
    expect(level3).toBeDefined();
    expect(level3!.prunedBySubset).toHaveLength(1);
    expect(level3!.scanned).toHaveLength(0);
    expect(res.totalPrunedBySubset).toBe(1);

    const pruned = level3!.prunedBySubset[0];
    expect(pruned.items).toEqual(['삼각김밥', '컵라면', '생수']);
    expect(pruned.status).toBe('pruned-subset');
    expect(pruned.count).toBe(0);
    expect(pruned.missingSubset).toEqual(['컵라면', '생수']);

    // Order-independent check: L2 = { {A, C}, {B, C} } with {A, B} infrequent still prunes {A, B, C}
    const customTx = [
      { id: 'X1', items: ['A', 'C'] },
      { id: 'X2', items: ['A', 'C'] },
      { id: 'X3', items: ['B', 'C'] },
      { id: 'X4', items: ['B', 'C'] },
    ];
    const customRes = runApriori(customTx, ['A', 'B', 'C'], 0.5, 0.5);
    const customL3 = customRes.levels.find((level) => level.k === 3);
    expect(customL3).toBeDefined();
    expect(customL3!.prunedBySubset).toHaveLength(1);
    expect(customL3!.prunedBySubset[0].missingSubset).toEqual(['A', 'B']);

    // Steps trace includes C3, L3, and RULES
    expect(customRes.steps.map((s) => s.code)).toEqual([
      'C1',
      'L1',
      'C2',
      'L2',
      'C3',
      'L3',
      'RULES',
    ]);
  });

  it('deduplicates duplicate items inside a single transaction so support never exceeds 1', () => {
    const dupTx = [
      { id: 'D1', items: ['사과', '사과', '사과', '우유', '우유'] },
      { id: 'D2', items: ['사과', '빵'] },
    ];
    const res = runApriori(dupTx, ['사과', '우유', '빵'], 0.5, 0.5);
    const apple = res.levels[0].candidates.find((c) => c.items[0] === '사과');
    const milk = res.levels[0].candidates.find((c) => c.items[0] === '우유');
    expect(apple?.count).toBe(2);
    expect(apple?.support).toBe(1);
    expect(milk?.count).toBe(1);
    expect(milk?.support).toBe(0.5);
    for (const level of res.levels) {
      for (const candidate of level.candidates) {
        expect(candidate.support).toBeLessThanOrEqual(1);
      }
    }
  });

  it('returns empty levels/rules with zero NaN or Infinity for empty transactions', () => {
    const res = runApriori([], ['삼각김밥', '컵라면'], 0.3, 0.6);
    expect(res.totalTransactions).toBe(0);
    expect(res.levels).toEqual([]);
    expect(res.steps).toEqual([]);
    expect(res.allCandidateRules).toEqual([]);
    expect(res.passedRules).toEqual([]);
    expect(res.totalScannedCandidates).toBe(0);
    expect(res.totalPrunedBySubset).toBe(0);
    expect(Number.isFinite(res.minSupportCount)).toBe(true);
    expect(Number.isNaN(res.maxPossibleItemsets)).toBe(false);

    // Also safe when transactions exist but have empty baskets
    const emptyBaskets = runApriori(
      [
        { id: 'E1', items: [] },
        { id: 'E2', items: [] },
      ],
      ['삼각김밥'],
      0.3,
      0.6,
    );
    expect(emptyBaskets.totalTransactions).toBe(2);
    expect(emptyBaskets.passedRules).toEqual([]);
    expect(emptyBaskets.levels[0].candidates[0].support).toBe(0);
  });

  it('sorts rules deterministically without mutating input and formats Korean rule interpretations', () => {
    const canteen = getBasketDataset('school-canteen');
    const res = runApriori(canteen.transactions, canteen.catalog, 0.3, 0.6);
    const snapshot = res.passedRules.map((r) => r.id);

    const byLift = sortRules(res.passedRules, 'lift');
    expect(res.passedRules.map((r) => r.id)).toEqual(snapshot);
    // 컵라면 -> 삼각김밥 (lift 2.0, conf 1.0) comes before 삼각김밥 -> 컵라면 (lift 2.0, conf 5/6)
    expect(byLift[0].antecedent).toEqual(['컵라면']);
    expect(byLift[1].antecedent).toEqual(['삼각김밥']);
    // Tie on lift=1.92, conf=0.8, supp=4/12: lexicographic 바나나우유 < 초코빵
    expect(byLift[2].antecedent).toEqual(['바나나우유']);
    expect(byLift[3].antecedent).toEqual(['초코빵']);

    const text = formatRuleInterpretation(byLift[1], res.totalTransactions);
    expect(text).toContain('전체 12건 중 5건(41.7%)');
    expect(text).toContain('삼각김밥을 산 6건 중 5건(83.3%)');
    expect(text).toContain('우연 대비 Lift 2.00배');

    expect(formatRuleInterpretation(byLift[0], 0)).toContain('거래 데이터가 없어');
  });

  it('never mutates frozen BASKET_DATASETS and ignores prototype-inherited initialParams', () => {
    const before = JSON.stringify(BASKET_DATASETS);
    expect(Object.isFrozen(BASKET_DATASETS)).toBe(true);
    expect(Object.isFrozen(BASKET_DATASETS[0].transactions)).toBe(true);

    const cloned = cloneTransactions(BASKET_DATASETS[0].transactions);
    cloned[0].items.push('테스트품목');
    expect(JSON.stringify(BASKET_DATASETS)).toBe(before);

    runApriori(
      BASKET_DATASETS[0].transactions,
      BASKET_DATASETS[0].catalog,
      0.2,
      0.5,
    );
    expect(JSON.stringify(BASKET_DATASETS)).toBe(before);

    // Prototype-inherited object must be ignored via Object.hasOwn
    const proto = {
      minSupport: 0.75,
      minConfidence: 0.95,
      datasetId: 'convenience-store',
      sortBy: 'support',
    };
    const inherited = Object.create(proto) as Record<string, unknown>;
    expect(parseAprioriBasketParams(inherited)).toEqual(DEFAULT_APRIORI_PARAMS);

    // Arrays, nulls, primitives, NaN/Infinity, out-of-range clamping
    expect(parseAprioriBasketParams(null)).toEqual(DEFAULT_APRIORI_PARAMS);
    expect(parseAprioriBasketParams(['school-canteen'])).toEqual(
      DEFAULT_APRIORI_PARAMS,
    );
    expect(
      parseAprioriBasketParams({
        minSupport: Number.NaN,
        minConfidence: Number.POSITIVE_INFINITY,
        datasetId: 'unknown',
        sortBy: 'invalid',
      }),
    ).toEqual(DEFAULT_APRIORI_PARAMS);
    expect(
      parseAprioriBasketParams({
        minSupport: 0.01,
        minConfidence: 2.5,
        datasetId: 'convenience-store',
        sortBy: 'confidence',
      }),
    ).toEqual({
      minSupport: MIN_SUPPORT_LIMIT,
      minConfidence: MAX_CONFIDENCE_LIMIT,
      datasetId: 'convenience-store',
      sortBy: 'confidence',
    });
    expect(
      parseAprioriBasketParams({ minSupport: 0.99, minConfidence: -1 }),
    ).toEqual({
      ...DEFAULT_APRIORI_PARAMS,
      minSupport: MAX_SUPPORT_LIMIT,
      minConfidence: MIN_CONFIDENCE_LIMIT,
    });
  });
});

describe('association-lab React.StrictMode component integration', () => {
  it('renders sourceLabel badge, supports adding/deleting transactions, wires playback decoupled from onParamsChange, and honors resetSignal at step 0 and Back/Forward initialParams', () => {
    let latestPlayback: StepPlaybackState | null = null;
    let latestSummary: LabExperimentSummary | null = null;

    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn((state: StepPlaybackState | null) => {
      latestPlayback = state;
    });
    const onSummaryChange = vi.fn((summary: LabExperimentSummary) => {
      latestSummary = summary;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(AssociationLab, {
          presetId: 'apriori-basket',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    // Root data attributes & S5 sourceLabel badge
    const root = container.querySelector(
      'section[data-lab-id="association-lab"][data-preset-id="apriori-basket"]',
    );
    expect(root).not.toBeNull();
    expect(
      screen.getByText('가상 교육용 데이터 (수업 체험용)'),
    ).toBeInTheDocument();

    // Summary contract: reproduceUrl === '' and all param + metric labels unique
    expect(latestSummary).not.toBeNull();
    expect(latestSummary!.reproduceUrl).toBe('');
    const allLabels = [
      ...latestSummary!.params.map((p) => p.label),
      ...latestSummary!.metrics.map((m) => m.label),
    ];
    expect(new Set(allLabels).size).toBe(allLabels.length);
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('12건');

    // Playback ticks must NOT emit onParamsChange
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.totalSteps).toBeGreaterThanOrEqual(5);
    expect(latestPlayback!.currentStep).toBe(0);

    onParamsChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    expect(onParamsChange).not.toHaveBeenCalled();

    act(() => {
      latestPlayback!.onSeek(0);
    });
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Re-emission on resetSignal even when ALREADY at step 0 with default params
    latestPlayback = null;
    latestSummary = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(AssociationLab, {
          presetId: 'apriori-basket',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(latestSummary).not.toBeNull();

    // Add a transaction: disabled initially, enabled after picking catalog pills
    const addButton = screen.getByRole('button', { name: '거래 추가' });
    expect(addButton).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '+ 삼각김밥' }));
    fireEvent.click(screen.getByRole('button', { name: '+ 컵라면' }));
    expect(addButton).toBeEnabled();
    fireEvent.click(addButton);

    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('13건 (편집됨)');
    const txList = screen.getByRole('list', { name: '거래 장바구니 목록' });
    expect(within(txList).getAllByRole('listitem')).toHaveLength(13);

    // Delete a transaction updates metrics
    fireEvent.click(screen.getByRole('button', { name: 'T13 거래 삭제' }));
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('12건 (편집됨)');
    fireEvent.click(screen.getByRole('button', { name: 'T12 거래 삭제' }));
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('11건 (편집됨)');

    // resetSignal restores edited transactions back to default 12
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(AssociationLab, {
          presetId: 'apriori-basket',
          presentationMode: false,
          resetSignal: 2,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('12건');

    // Back/Forward initialParams hydration on resetSignal
    onParamsChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(AssociationLab, {
          presetId: 'apriori-basket',
          presentationMode: false,
          resetSignal: 3,
          seed: 99,
          initialParams: {
            datasetId: 'convenience-store',
            minSupport: 0.2,
            minConfidence: 0.5,
            sortBy: 'confidence',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      screen.getByRole('button', { name: '편의점 10거래' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      (screen.getByLabelText('최소 지지도 (minSupport)') as HTMLInputElement)
        .value,
    ).toBe('0.2');
    expect(
      (screen.getByLabelText('최소 신뢰도 (minConfidence)') as HTMLInputElement)
        .value,
    ).toBe('0.5');
    expect((screen.getByLabelText('정렬') as HTMLSelectElement).value).toBe(
      'confidence',
    );
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('10건');
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      {
        datasetId: 'convenience-store',
        minSupport: 0.2,
        minConfidence: 0.5,
        sortBy: 'confidence',
      },
      99,
    ]);

    // Below-confidence toggle exposes filtered-out rules and updates interpretation card
    const belowBtn = screen.getByRole('button', {
      name: /신뢰도 미달 규칙도 보기/,
    });
    expect(belowBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(belowBtn);
    expect(belowBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('선택 규칙 해석 카드')).toBeInTheDocument();

    // Deleting every transaction renders empty state safely with zero NaN/Infinity
    for (let i = 1; i <= 10; i += 1) {
      const id = `C${String(i).padStart(2, '0')}`;
      fireEvent.click(screen.getByRole('button', { name: `${id} 거래 삭제` }));
    }
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('0건 (편집됨)');
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('Infinity');

    // Restore button brings back all 10 convenience-store transactions
    fireEvent.click(
      screen.getAllByRole('button', { name: '기본 거래 복원' })[0],
    );
    expect(
      latestSummary!.metrics.find((m) => m.label === '거래 수')?.value,
    ).toBe('10건');

    // Frozen BASKET_DATASETS untouched after all UI edits
    expect(BASKET_DATASETS[0].transactions).toHaveLength(12);
    expect(BASKET_DATASETS[1].transactions).toHaveLength(10);

    // Unmount clears playback bar
    onPlaybackChange.mockClear();
    unmount();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
  });
});
