import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ReinforcementLab from '../../src/labs/reinforcement-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  CELL_COUNT,
  DEFAULT_GRIDWORLD_PARAMS,
  MAX_EPISODE_HISTORY,
  MAX_EP_STEPS,
  MAX_TOTAL_EPISODES,
  REWARD_BUMP,
  REWARD_GOAL,
  REWARD_STEP,
  REWARD_TRAP,
  bellmanUpdate,
  chooseEpsilonGreedyAction,
  computeMovingAverage,
  createEmptyQTable,
  createMapGrid,
  createTrainingState,
  findCellIndex,
  parseGridworldParams,
  runEpisodes,
  stepTransition,
  toStateIndex,
  toggleCell,
  traceGreedyPolicy,
  type CellType,
} from '../../src/labs/reinforcement-lab/engine';
import { createSeededRng } from '../../src/lib/prng';

describe('reinforcement-lab pure engine', () => {
  it('computes exact Bellman update for non-terminal (done=false) and terminal (done=true, maxNextQ=0) transitions without mutating input table', () => {
    const table = createEmptyQTable();
    table[0] = [1.0, 2.0, -0.5, 0.0];
    table[1] = [0.5, 4.0, 1.5, -1.0]; // maxNextQ = 4.0

    // Non-terminal: oldQ=2.0, r=-0.2, gamma=0.9, alpha=0.5, maxNextQ=4.0
    // tdTarget = -0.2 + 0.9 * 4.0 = 3.4
    // tdError = 3.4 - 2.0 = 1.4
    // newQ = 2.0 + 0.5 * 1.4 = 2.7
    const nonTerm = bellmanUpdate(table, 0, 1, -0.2, 1, false, 0.5, 0.9);
    expect(nonTerm.oldQ).toBeCloseTo(2.0, 10);
    expect(nonTerm.maxNextQ).toBeCloseTo(4.0, 10);
    expect(nonTerm.tdTarget).toBeCloseTo(3.4, 10);
    expect(nonTerm.tdError).toBeCloseTo(1.4, 10);
    expect(nonTerm.newQ).toBeCloseTo(2.7, 10);
    expect(nonTerm.qTable[0][1]).toBeCloseTo(2.7, 10);
    // Original table remains untouched
    expect(table[0][1]).toBe(2.0);

    // Terminal: done=true MUST force maxNextQ = 0 even if qTable[nextState] is non-zero
    // oldQ=2.0, r=10, gamma=0.9, alpha=0.5 -> tdTarget = 10, tdError = 8, newQ = 6.0
    const term = bellmanUpdate(table, 0, 1, REWARD_GOAL, 1, true, 0.5, 0.9);
    expect(term.maxNextQ).toBe(0);
    expect(term.tdTarget).toBeCloseTo(10.0, 10);
    expect(term.tdError).toBeCloseTo(8.0, 10);
    expect(term.newQ).toBeCloseTo(6.0, 10);
    expect(term.qTable[0][1]).toBeCloseTo(6.0, 10);
    expect(table[0][1]).toBe(2.0);
  });

  it('enforces epsilon = 0 (0% exploration) and epsilon = 1 (100% exploration), breaking ties deterministically', () => {
    const rngZero = createSeededRng(101);
    const rngOne = createSeededRng(101);
    const skewedRow: [number, number, number, number] = [0.2, 3.5, 1.1, -0.4];

    let exploreAtZero = 0;
    for (let i = 0; i < 200; i += 1) {
      const choice = chooseEpsilonGreedyAction(skewedRow, 0, rngZero);
      if (choice.wasExploration) exploreAtZero += 1;
      expect(choice.action).toBe(1);
    }
    expect(exploreAtZero).toBe(0);

    let exploreAtOne = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const choice = chooseEpsilonGreedyAction(skewedRow, 1, rngOne);
      if (choice.wasExploration) exploreAtOne += 1;
      seen.add(choice.action);
    }
    expect(exploreAtOne).toBe(200);
    expect(seen.size).toBe(4);

    // Ties broken via rng (not rigidly upward action 0)
    const tiedRngA = createSeededRng(55);
    const tiedRngB = createSeededRng(55);
    const picksA: number[] = [];
    const picksB: number[] = [];
    for (let i = 0; i < 40; i += 1) {
      const a = chooseEpsilonGreedyAction([0, 0, 0, 0], 0, tiedRngA);
      const b = chooseEpsilonGreedyAction([0, 0, 0, 0], 0, tiedRngB);
      expect(a.wasExploration).toBe(false);
      picksA.push(a.action);
      picksB.push(b.action);
    }
    expect(picksA).toEqual(picksB);
    expect(new Set(picksA).size).toBeGreaterThan(1);

    // End-to-end episode check for epsilon=0 and epsilon=1
    const grid = createMapGrid('basic-maze');
    const trainedZero = runEpisodes(createTrainingState(42, grid), 20, {
      epsilon: 0,
      alpha: 0.5,
      gamma: 0.9,
    });
    expect(trainedZero.exploreMoves).toBe(0);
    expect(trainedZero.exploitMoves).toBeGreaterThan(0);

    const trainedOne = runEpisodes(createTrainingState(42, grid), 20, {
      epsilon: 1,
      alpha: 0.5,
      gamma: 0.9,
    });
    expect(trainedOne.exploitMoves).toBe(0);
    expect(trainedOne.exploreMoves).toBeGreaterThan(0);
  });

  it('produces bit-identical Q-tables and episode rewards for identical (seed, params, mapId), including +1 x 10 vs +10', () => {
    const params = { epsilon: 0.2, alpha: 0.5, gamma: 0.9 };
    const gridA = createMapGrid('cliff-walk');
    const gridB = createMapGrid('cliff-walk');

    const batch = runEpisodes(createTrainingState(2026, gridA), 10, params);
    let stepByStep = createTrainingState(2026, gridB);
    for (let i = 0; i < 10; i += 1) {
      stepByStep = runEpisodes(stepByStep, 1, params);
    }

    expect(stepByStep.qTable).toEqual(batch.qTable);
    expect(stepByStep.history).toEqual(batch.history);
    expect(stepByStep.lastUpdate).toEqual(batch.lastUpdate);
    expect(stepByStep.exploreMoves).toBe(batch.exploreMoves);
    expect(stepByStep.exploitMoves).toBe(batch.exploitMoves);

    // Different seed diverges
    const otherSeed = runEpisodes(createTrainingState(9999, gridA), 10, params);
    expect(otherSeed.qTable).not.toEqual(batch.qTable);
  });

  it('converges on basic-maze after 150 episodes so traceGreedyPolicy reaches goal with positive cumulative reward', () => {
    const grid = createMapGrid('basic-maze');
    const params = { alpha: 0.5, gamma: 0.9, epsilon: 0.2 };
    const trained = runEpisodes(createTrainingState(42, grid), 150, params);

    expect(trained.totalEpisodes).toBe(150);
    expect(trained.goalCount).toBeGreaterThan(50);
    expect(trained.lastUpdate).not.toBeNull();

    const trace = traceGreedyPolicy(grid, trained.qTable);
    expect(trace.status).toBe('goal');
    expect(trace.totalReward).toBeGreaterThan(0);
    expect(trace.pathLength).toBeGreaterThanOrEqual(8);
    expect(trace.steps[trace.steps.length - 1].state).toBe(
      findCellIndex(grid, 'goal'),
    );

    const ma = computeMovingAverage(trained.history, 10);
    expect(ma).toHaveLength(150);
    for (const val of ma) {
      expect(Number.isFinite(val)).toBe(true);
    }
  });

  it('terminates cleanly at MAX_EP_STEPS = 80 on a completely wall-blocked isolated grid without infinite loop or NaN', () => {
    const blocked: CellType[] = Array.from({ length: CELL_COUNT }, () => 'wall');
    blocked[toStateIndex(0, 0)] = 'start';
    blocked[toStateIndex(4, 4)] = 'goal';

    // All 4 actions from start bump with -0.5 and stay in place
    for (const a of [0, 1, 2, 3] as const) {
      const tr = stepTransition(blocked, 0, a);
      expect(tr.nextState).toBe(0);
      expect(tr.reward).toBe(REWARD_BUMP);
      expect(tr.done).toBe(false);
      expect(tr.outcome).toBe('bump');
    }

    const trained = runEpisodes(createTrainingState(7, blocked), 5, {
      epsilon: 0.2,
      alpha: 0.5,
      gamma: 0.9,
    });
    expect(trained.totalEpisodes).toBe(5);
    expect(trained.timeoutCount).toBe(5);
    expect(trained.goalCount).toBe(0);
    expect(trained.trapCount).toBe(0);
    for (const ep of trained.history) {
      expect(ep.steps).toBe(MAX_EP_STEPS);
      expect(ep.outcome).toBe('timeout');
      expect(ep.totalReward).toBeCloseTo(MAX_EP_STEPS * REWARD_BUMP, 6);
    }
    for (const row of trained.qTable) {
      for (const q of row) {
        expect(Number.isFinite(q)).toBe(true);
        expect(Number.isNaN(q)).toBe(false);
      }
    }

    // Greedy policy detects self-loop bump cycle cleanly
    const trace = traceGreedyPolicy(blocked, trained.qTable);
    expect(trace.status).toBe('cycle');
  });

  it('caps stored episode history to 300 and total episodes to 500, and verifies step/goal/trap transition rewards', () => {
    const grid = createMapGrid('shortcut-dilemma');
    expect(stepTransition(grid, toStateIndex(2, 0), 1)).toEqual({
      nextState: toStateIndex(2, 1),
      reward: REWARD_STEP,
      done: false,
      outcome: 'move',
    });
    expect(stepTransition(grid, toStateIndex(2, 2), 0)).toEqual({
      nextState: toStateIndex(1, 2),
      reward: REWARD_TRAP,
      done: true,
      outcome: 'trap',
    });
    expect(stepTransition(grid, toStateIndex(2, 3), 1)).toEqual({
      nextState: toStateIndex(2, 4),
      reward: REWARD_GOAL,
      done: true,
      outcome: 'goal',
    });

    const trained = runEpisodes(createTrainingState(11, grid), 350, {
      epsilon: 0.2,
      alpha: 0.5,
      gamma: 0.9,
    });
    expect(trained.totalEpisodes).toBe(350);
    expect(trained.history).toHaveLength(MAX_EPISODE_HISTORY);
    expect(trained.history[0].episode).toBe(51);
    expect(trained.history[trained.history.length - 1].episode).toBe(350);

    const capped = runEpisodes(trained, 400, {
      epsilon: 0.2,
      alpha: 0.5,
      gamma: 0.9,
    });
    expect(capped.totalEpisodes).toBe(MAX_TOTAL_EPISODES);
    expect(capped.history).toHaveLength(MAX_EPISODE_HISTORY);
  });

  it('protects start and goal cells in toggleCell and toggles empty/wall/trap on editable cells', () => {
    const grid = createMapGrid('basic-maze');
    const startIdx = findCellIndex(grid, 'start'); // (0, 0)
    const goalIdx = findCellIndex(grid, 'goal'); // (4, 4)

    for (const tool of ['wall', 'trap', 'empty'] as const) {
      const afterStart = toggleCell(grid, 0, 0, tool);
      expect(afterStart[startIdx]).toBe('start');
      const afterGoal = toggleCell(grid, 4, 4, tool);
      expect(afterGoal[goalIdx]).toBe('goal');
    }

    const withWall = toggleCell(grid, 0, 2, 'wall');
    expect(withWall[toStateIndex(0, 2)]).toBe('wall');
    expect(grid[toStateIndex(0, 2)]).toBe('empty'); // immutable

    const toggledOff = toggleCell(withWall, 0, 2, 'wall');
    expect(toggledOff[toStateIndex(0, 2)]).toBe('empty');

    const withTrap = toggleCell(grid, 0, 2, 'trap');
    expect(withTrap[toStateIndex(0, 2)]).toBe('trap');
    const cleared = toggleCell(withTrap, 0, 2, 'empty');
    expect(cleared[toStateIndex(0, 2)]).toBe('empty');
  });

  it('detects 2-cell cycles and unlearned states in traceGreedyPolicy without infinite loop', () => {
    const grid = createMapGrid('basic-maze');
    const emptyQ = createEmptyQTable();
    const unlearnedTrace = traceGreedyPolicy(grid, emptyQ);
    expect(unlearnedTrace.status).toBe('unlearned');
    expect(unlearnedTrace.steps).toHaveLength(1);

    // Force (0,0) -> right -> (0,1) -> left -> (0,0)
    const cyclicQ = createEmptyQTable();
    cyclicQ[toStateIndex(0, 0)] = [-1, 5, -1, -1]; // right
    cyclicQ[toStateIndex(0, 1)] = [-1, -1, -1, 5]; // left
    const cycleTrace = traceGreedyPolicy(grid, cyclicQ);
    expect(cycleTrace.status).toBe('cycle');
    expect(cycleTrace.steps.length).toBe(3);
    expect(cycleTrace.steps[2].outcome).toBe('cycle');
    expect(cycleTrace.steps[2].state).toBe(toStateIndex(0, 0));
  });

  it('ignores prototype-inherited keys, non-plain inputs, and clamps parameter bounds cleanly (allowing gamma=0.99)', () => {
    const inherited = Object.create({
      epsilon: 0.9,
      alpha: 0.95,
      gamma: 0.5,
      mapId: 'cliff-walk',
    }) as Record<string, unknown>;
    expect(parseGridworldParams(inherited)).toEqual(DEFAULT_GRIDWORLD_PARAMS);
    expect(parseGridworldParams(null)).toEqual(DEFAULT_GRIDWORLD_PARAMS);
    expect(parseGridworldParams([])).toEqual(DEFAULT_GRIDWORLD_PARAMS);

    expect(
      parseGridworldParams({
        epsilon: -5,
        alpha: 2,
        gamma: 0.99,
        mapId: 'shortcut-dilemma',
      }),
    ).toEqual({
      epsilon: 0,
      alpha: 1,
      gamma: 0.99,
      mapId: 'shortcut-dilemma',
    });

    expect(
      parseGridworldParams({
        epsilon: Number.NaN,
        alpha: 0.001,
        gamma: 1.5,
        mapId: 'unknown-map',
      }),
    ).toEqual({
      epsilon: 0.2,
      alpha: 0.05,
      gamma: 0.99,
      mapId: 'basic-maze',
    });
  });
});

describe('ReinforcementLab component (StrictMode)', () => {
  it('trains episodes, resets Q-table, updates Q-inspector on cell click, decouples onParamsChange from episode clicks & step ticks, handles resetSignal Back/Forward & step-0 re-emission, and upholds summary invariants', () => {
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
        createElement(ReinforcementLab, {
          presetId: 'gridworld-qlearning',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="reinforcement-lab"][data-preset-id="gridworld-qlearning"]',
    );
    expect(root).not.toBeNull();
    // Never use role="grid" directly wrapping <button>
    expect(container.querySelector('[role="grid"]')).toBeNull();

    // Initial summary invariants: unique labels, reproduceUrl === ''
    const initSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(initSummary.reproduceUrl).toBe('');
    expect(new Set(initSummary.params.map((p) => p.label)).size).toBe(
      initSummary.params.length,
    );
    expect(new Set(initSummary.metrics.map((m) => m.label)).size).toBe(
      initSummary.metrics.length,
    );

    // Initial playback emitted at step 0
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // Click +10 에피소드 -> updates episode counter & learning curve polyline, does NOT churn onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '+10 에피소드' }));
    expect(screen.getByTestId('episode-count').textContent).toContain('10');
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    const polylines = container.querySelectorAll('svg[role="img"] polyline');
    expect(polylines.length).toBe(2);
    for (const line of polylines) {
      const pts = line.getAttribute('points') ?? '';
      expect(pts.length).toBeGreaterThan(0);
      expect(pts).not.toContain('NaN');
      expect(pts).not.toContain('Infinity');
    }

    // Train more so greedy policy has multiple replay steps, then step playback -> must NOT fire onParamsChange
    fireEvent.click(screen.getByRole('button', { name: '+50 에피소드' }));
    fireEvent.click(screen.getByRole('button', { name: '+50 에피소드' }));
    fireEvent.click(screen.getByRole('button', { name: '+50 에피소드' }));
    expect(screen.getByTestId('episode-count').textContent).toContain('160');
    expect(latestPlayback!.totalSteps).toBeGreaterThan(2);

    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Cell click updates Q-inspector heading without calling onParamsChange
    const cellBtn = container.querySelector(
      'button[data-cell-index="7"]', // row 2, col 3
    ) as HTMLButtonElement;
    expect(cellBtn).not.toBeNull();
    fireEvent.click(cellBtn);
    expect(screen.getByText('선택 셀 Q-값 (2행 3열)')).toBeInTheDocument();
    expect(onParamsChange).not.toHaveBeenCalled();

    // Q-테이블 초기화 resets episode counter back to 0 without calling onParamsChange
    fireEvent.click(screen.getByRole('button', { name: 'Q-테이블 초기화' }));
    expect(screen.getByTestId('episode-count').textContent).toContain('0');
    expect(container.querySelectorAll('svg[role="img"] polyline').length).toBe(
      0,
    );
    expect(onParamsChange).not.toHaveBeenCalled();

    // Re-emit BOTH playback and summary on resetSignal even when already at step 0 with default params
    expect(latestPlayback!.currentStep).toBe(0);
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ReinforcementLab, {
          presetId: 'gridworld-qlearning',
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

    // Back/Forward restoration via resetSignal + non-empty initialParams (also resets edited grid & Q-table)
    fireEvent.click(screen.getByRole('button', { name: '벽 토글' }));
    fireEvent.click(
      container.querySelector('button[data-cell-index="2"]') as HTMLButtonElement,
    );
    fireEvent.click(screen.getByRole('button', { name: '+10 에피소드' }));
    expect(screen.getByTestId('episode-count').textContent).toContain('10');

    onParamsChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ReinforcementLab, {
          presetId: 'gridworld-qlearning',
          presentationMode: true,
          resetSignal: 2,
          seed: 303,
          initialParams: {
            epsilon: 0.35,
            alpha: 0.75,
            gamma: 0.99,
            mapId: 'cliff-walk',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(screen.getByTestId('episode-count').textContent).toContain('0');
    expect(screen.getByRole('button', { name: '절벽 걷기' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      (screen.getByLabelText('할인율 γ') as HTMLInputElement).value,
    ).toBe('0.99');
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { epsilon: 0.35, alpha: 0.75, gamma: 0.99, mapId: 'cliff-walk' },
      303,
    ]);

    const postResetSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(postResetSummary.reproduceUrl).toBe('');
    expect(new Set(postResetSummary.params.map((p) => p.label)).size).toBe(
      postResetSummary.params.length,
    );
    expect(new Set(postResetSummary.metrics.map((m) => m.label)).size).toBe(
      postResetSummary.metrics.length,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
