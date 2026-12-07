import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ParadigmAlgoLab from '../../src/labs/paradigm-algo-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  KNAPSACK_CAP_MAX,
  KNAPSACK_CAP_MIN,
  KNAPSACK_ITEMS,
  N_QUEENS_MAX_STEPS,
  computeFractionalUpperBound,
  isValidNQueensSolution,
  parseBacktrackingBnbParams,
  parseGreedyVsDpParams,
  solveCoinChangeDp,
  solveCoinChangeGreedy,
  traceCoinChangeComparison,
  traceKnapsackBnb,
  traceKnapsackDpComparison,
  traceNQueens,
} from '../../src/labs/paradigm-algo-lab/engine';

function assertUniqueSummary(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

function exactOptimalRemainingValue(
  level: number,
  curWeight: number,
  curValue: number,
  capacity: number,
): number {
  if (curWeight > capacity) {
    return -1;
  }
  if (level >= KNAPSACK_ITEMS.length) {
    return curValue;
  }
  const item = KNAPSACK_ITEMS[level];
  const skip = exactOptimalRemainingValue(
    level + 1,
    curWeight,
    curValue,
    capacity,
  );
  const take =
    curWeight + item.weight <= capacity
      ? exactOptimalRemainingValue(
          level + 1,
          curWeight + item.weight,
          curValue + item.value,
          capacity,
        )
      : -1;
  return Math.max(skip, take);
}

describe('paradigm-algo-lab pure engine', () => {
  it('solves N-Queens for n = 4, 5, 6 with conflict-free solutions, exact total counts (2, 10, 4), and pruning', () => {
    const expectedTotals: Record<number, number> = { 4: 2, 5: 10, 6: 4 };

    for (const n of [4, 5, 6]) {
      const firstTrace = traceNQueens(n, 'first');
      expect(firstTrace.n).toBe(n);
      expect(firstTrace.totalSolutions).toBe(expectedTotals[n]);
      expect(firstTrace.firstSolution).toHaveLength(n);
      expect(isValidNQueensSolution(firstTrace.firstSolution)).toBe(true);
      expect(firstTrace.bruteForceStates).toBe(Math.pow(n, n));
      expect(firstTrace.visitedNodes).toBeLessThan(Math.pow(n, n));
      expect(firstTrace.prunedNodes).toBeGreaterThan(0);
      expect(firstTrace.steps.length).toBeLessThanOrEqual(N_QUEENS_MAX_STEPS);
      expect(firstTrace.steps[firstTrace.steps.length - 1].action).toBe('done');

      const allTrace = traceNQueens(n, 'all');
      expect(allTrace.totalSolutions).toBe(expectedTotals[n]);
      expect(allTrace.solutions).toHaveLength(expectedTotals[n]);
      const serialized = new Set(allTrace.solutions.map((s) => s.join(',')));
      expect(serialized.size).toBe(expectedTotals[n]);
      for (const sol of allTrace.solutions) {
        expect(isValidNQueensSolution(sol)).toBe(true);
      }
      expect(allTrace.visitedNodes).toBeLessThan(Math.pow(n, n));
      expect(allTrace.steps.length).toBeLessThanOrEqual(N_QUEENS_MAX_STEPS);
    }

    // n = 4 trace includes full lifecycle actions
    const actions = new Set(traceNQueens(4, 'first').steps.map((s) => s.action));
    expect(actions.has('try')).toBe(true);
    expect(actions.has('conflict')).toBe(true);
    expect(actions.has('place')).toBe(true);
    expect(actions.has('backtrack')).toBe(true);
    expect(actions.has('solution')).toBe(true);
    expect(actions.has('done')).toBe(true);

    // Out-of-range n clamped safely to 4..6
    expect(traceNQueens(1).n).toBe(4);
    expect(traceNQueens(20).n).toBe(6);
  });

  it('maintains exact optimal parity between Knapsack B&B and 2D DP across capacities 4..12 with pruning and admissible upper bounds', () => {
    const itemByName = new Map(KNAPSACK_ITEMS.map((item) => [item.name, item]));
    const exhaustive = Math.pow(2, KNAPSACK_ITEMS.length + 1) - 1;

    for (let cap = KNAPSACK_CAP_MIN; cap <= KNAPSACK_CAP_MAX; cap += 1) {
      const bnb = traceKnapsackBnb(cap);
      const dp = traceKnapsackDpComparison(cap);

      expect(bnb.capacity).toBe(cap);
      expect(dp.capacity).toBe(cap);
      expect(bnb.exhaustiveStates).toBe(exhaustive);
      expect(bnb.exhaustiveLeaves).toBe(Math.pow(2, KNAPSACK_ITEMS.length));

      // Exact optimality parity
      expect(bnb.bestValue).toBe(dp.dpValue);

      // Weight and value consistency of selected items
      const bnbSumW = bnb.bestItems.reduce(
        (acc, name) => acc + (itemByName.get(name)?.weight ?? 0),
        0,
      );
      const bnbSumV = bnb.bestItems.reduce(
        (acc, name) => acc + (itemByName.get(name)?.value ?? 0),
        0,
      );
      expect(bnbSumW).toBe(bnb.bestWeight);
      expect(bnbSumW).toBeLessThanOrEqual(cap);
      expect(bnbSumV).toBe(bnb.bestValue);

      const dpSumW = dp.dpItems.reduce(
        (acc, name) => acc + (itemByName.get(name)?.weight ?? 0),
        0,
      );
      const dpSumV = dp.dpItems.reduce(
        (acc, name) => acc + (itemByName.get(name)?.value ?? 0),
        0,
      );
      expect(dpSumW).toBe(dp.dpWeight);
      expect(dpSumW).toBeLessThanOrEqual(cap);
      expect(dpSumV).toBe(dp.dpValue);

      // Pruning & node savings
      expect(bnb.prunedByBound + bnb.prunedByWeight).toBeGreaterThan(0);
      expect(bnb.visitedNodes).toBeLessThan(exhaustive);

      // Admissible fractional upper bound & finite layout coordinates for every node
      const finalStep = bnb.steps[bnb.steps.length - 1];
      expect(Number.isFinite(bnb.layout.width)).toBe(true);
      expect(Number.isFinite(bnb.layout.height)).toBe(true);
      for (const node of finalStep.nodes) {
        expect(Number.isFinite(node.x)).toBe(true);
        expect(Number.isFinite(node.y)).toBe(true);
        if (node.weight <= cap) {
          const exactBest = exactOptimalRemainingValue(
            node.depth,
            node.weight,
            node.value,
            cap,
          );
          const recomputedUb = computeFractionalUpperBound(
            node.depth,
            node.weight,
            node.value,
            cap,
          );
          expect(node.upperBound).toBeCloseTo(recomputedUb, 9);
          expect(node.upperBound + 1e-9).toBeGreaterThanOrEqual(exactBest);
        }
      }
    }

    // Verified greedy counterexample at default capacity = 7
    const dp7 = traceKnapsackDpComparison(7);
    expect(dp7.greedyValue).toBe(27);
    expect(dp7.greedyItems).toEqual(['A', 'B']);
    expect(dp7.dpValue).toBe(31);
    expect(dp7.dpItems).toEqual(['B', 'C']);
    expect(dp7.isGreedyOptimal).toBe(false);
  });

  it('captures Coin Change greedy counterexample on [1,4,6] amount=8, optimal parity on [1,5,10] amount=16, and unreachable amounts safely', () => {
    const counter = traceCoinChangeComparison(8, 'counterexample');
    expect(counter.greedy).toEqual({
      possible: true,
      coins: [6, 1, 1],
      count: 3,
    });
    expect(counter.dpOptimal).toEqual({
      possible: true,
      coins: [4, 4],
      count: 2,
    });
    expect(counter.isGreedyOptimal).toBe(false);
    expect(counter.steps[counter.steps.length - 1].action).toBe('done');
    expect(counter.steps[counter.steps.length - 1].backtrackCells).toEqual([
      8, 4, 0,
    ]);

    const canonical = traceCoinChangeComparison(16, 'canonical');
    expect(canonical.greedy).toEqual({
      possible: true,
      coins: [10, 5, 1],
      count: 3,
    });
    expect(canonical.dpOptimal).toEqual({
      possible: true,
      coins: [10, 5, 1],
      count: 3,
    });
    expect(canonical.isGreedyOptimal).toBe(true);

    // Unreachable amount guard (no Infinity leaked)
    const impossibleGreedy = solveCoinChangeGreedy(3, [4, 6]);
    expect(impossibleGreedy).toEqual({
      possible: false,
      coins: [],
      count: null,
    });
    const impossibleDp = solveCoinChangeDp(3, [4, 6]);
    expect(impossibleDp.solution).toEqual({
      possible: false,
      coins: [],
      count: null,
    });
    expect(impossibleDp.dp).toEqual([0, null, null, null]);

    // Clamping
    expect(traceCoinChangeComparison(0, 'canonical').amount).toBe(1);
    expect(traceCoinChangeComparison(99, 'canonical').amount).toBe(18);
  });

  it('ignores prototype-inherited properties and malformed initialParams safely', () => {
    const inheritedBnb = Object.create({
      problem: 'knapsack-bnb',
      n: 6,
      capacity: 12,
      findMode: 'all',
    }) as Record<string, unknown>;
    expect(parseBacktrackingBnbParams(inheritedBnb)).toEqual({
      problem: 'n-queens',
      n: 4,
      capacity: 7,
      findMode: 'first',
    });
    expect(parseBacktrackingBnbParams(null)).toEqual({
      problem: 'n-queens',
      n: 4,
      capacity: 7,
      findMode: 'first',
    });
    expect(parseBacktrackingBnbParams(['knapsack-bnb'])).toEqual({
      problem: 'n-queens',
      n: 4,
      capacity: 7,
      findMode: 'first',
    });

    const inheritedGreedy = Object.create({
      problem: 'knapsack-dp',
      amount: 17,
      coinSet: 'canonical',
      capacity: 11,
    }) as Record<string, unknown>;
    expect(parseGreedyVsDpParams(inheritedGreedy)).toEqual({
      problem: 'coin-change',
      amount: 8,
      coinSet: 'counterexample',
      capacity: 7,
    });
    expect(parseGreedyVsDpParams({ amount: Number.NaN, capacity: 'bad' })).toEqual({
      problem: 'coin-change',
      amount: 8,
      coinSet: 'counterexample',
      capacity: 7,
    });
  });
});

describe('paradigm-algo-lab StrictMode component contracts', () => {
  it('supports backtracking-bnb playback, decouples onParamsChange from step ticks, and re-emits/restores on resetSignal', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'backtracking-bnb',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="paradigm-algo-lab"][data-preset-id="backtracking-bnb"]',
      ),
    ).not.toBeNull();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { problem: 'n-queens', n: 4, capacity: 7 },
      42,
    ]);
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Step ticks must NOT fire onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(3);
    });
    expect(latestPlayback!.currentStep).toBe(3);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Return to step 0 and verify resetSignal forces BOTH playback & summary re-emission
    act(() => {
      latestPlayback!.onSeek(0);
    });
    const prevTotal = latestPlayback!.totalSteps;
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'backtracking-bnb',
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
    expect(latestPlayback!.totalSteps).toBe(prevTotal);
    expect(onSummaryChange).toHaveBeenCalled();
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Re-hydrate non-empty initialParams (Back/Forward to Knapsack B&B)
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'backtracking-bnb',
          presentationMode: false,
          resetSignal: 2,
          seed: 42,
          initialParams: { problem: 'knapsack-bnb', capacity: 7 },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(
      screen.getByRole('button', { name: /0\/1 배낭 분기한정법/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      problem: 'knapsack-bnb',
      n: 4,
      capacity: 7,
    });
    const treeSvg = container.querySelector('svg[role="img"]');
    expect(treeSvg).not.toBeNull();
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Clean reset back to undefined initialParams restores n-queens default
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'backtracking-bnb',
          presentationMode: false,
          resetSignal: 3,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(
      screen.getByRole('button', { name: 'N-퀸 백트래킹' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      problem: 'n-queens',
      n: 4,
      capacity: 7,
    });

    // Toggle '전체 해 탐색' and raise n to 5
    fireEvent.click(screen.getByRole('button', { name: '전체 해 탐색' }));
    fireEvent.change(screen.getByLabelText(/체스판 크기 n/), {
      target: { value: '5' },
    });
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      problem: 'n-queens',
      n: 5,
      capacity: 7,
      findMode: 'all',
    });

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('supports greedy-vs-dp counterexample comparison, 2D knapsack DP, step decoupling, and resetSignal re-emission', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'greedy-vs-dp',
          presentationMode: false,
          resetSignal: 0,
          seed: 9,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="paradigm-algo-lab"][data-preset-id="greedy-vs-dp"]',
      ),
    ).not.toBeNull();
    expect(screen.getByText('탐욕 반례 발생!')).toBeInTheDocument();
    expect(screen.getByText('3개')).toBeInTheDocument();
    expect(screen.getByText('2개')).toBeInTheDocument();
    expect(
      screen.getByText(/메모이제이션\(Top-Down\) vs 타뷸레이션\(Bottom-Up\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/동적계획법\(DP\) vs 분할정복법의 차이/),
    ).toBeInTheDocument();
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Step tick must NOT fire onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(4);
    });
    expect(latestPlayback!.currentStep).toBe(4);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Re-emission check at step 0 with unchanged totalSteps
    act(() => {
      latestPlayback!.onSeek(0);
    });
    const prevTotal = latestPlayback!.totalSteps;
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'greedy-vs-dp',
          presentationMode: false,
          resetSignal: 1,
          seed: 9,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBe(prevTotal);
    expect(onSummaryChange).toHaveBeenCalled();

    // Switch to canonical coin set -> optimal match
    fireEvent.click(screen.getByRole('button', { name: '표준 동전 [1, 5, 10]' }));
    expect(screen.getByText('최적해 일치')).toBeInTheDocument();

    // Switch to 0/1 Knapsack DP -> counterexample at default capacity 7 (27 vs 31)
    fireEvent.click(
      screen.getByRole('button', { name: /0\/1 배낭 \(2D DP 테이블 대 탐욕\)/ }),
    );
    expect(screen.getByText('탐욕 반례 발생!')).toBeInTheDocument();
    expect(screen.getByText('가치 27')).toBeInTheDocument();
    expect(screen.getByText('가치 31')).toBeInTheDocument();
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Back/Forward restoration on resetSignal ignores prototype-inherited keys
    const inherited = Object.create({ amount: 18, coinSet: 'canonical' }) as Record<
      string,
      unknown
    >;
    inherited.problem = 'knapsack-dp';
    inherited.capacity = 10;
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ParadigmAlgoLab, {
          presetId: 'greedy-vs-dp',
          presentationMode: false,
          resetSignal: 2,
          seed: 9,
          initialParams: inherited,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      problem: 'knapsack-dp',
      amount: 8,
      coinSet: 'counterexample',
      capacity: 10,
    });
    expect(screen.getByText('최적해 일치')).toBeInTheDocument();
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
