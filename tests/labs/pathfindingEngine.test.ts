import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PathfindingLab from '../../src/labs/pathfinding-lab';
import type { StepPlaybackState } from '../../src/labs/types';
import {
  EIGHT_PUZZLE_PRESETS,
  MAZE_PRESETS,
  evaluateEightPuzzle,
  getEightPuzzleNeighbors,
  runGridSearch,
  solveEightPuzzleAStar,
  type GridCellType,
  type GridSearchAlgorithm,
} from '../../src/labs/pathfinding-lab/engine';

const ALL_GRID_ALGORITHMS: readonly GridSearchAlgorithm[] = [
  'bfs',
  'dfs',
  'ucs',
  'greedy',
  'astar',
];

function createEmptyGrid(rows: number, cols: number): GridCellType[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'empty' as GridCellType),
  );
}

describe('pathfinding-lab pure engine', () => {
  it('provides 3 built-in 15x11 classroom mazes including u-trap', () => {
    const presetKeys = Object.keys(MAZE_PRESETS);
    expect(presetKeys.length).toBeGreaterThanOrEqual(3);
    expect(MAZE_PRESETS['u-trap']).toBeDefined();

    for (const key of presetKeys) {
      const preset = MAZE_PRESETS[key];
      expect(preset.rows).toBe(11);
      expect(preset.cols).toBe(15);
      expect(preset.grid).toHaveLength(11);
      for (const row of preset.grid) {
        expect(row).toHaveLength(15);
      }
      expect(preset.grid[preset.start.row][preset.start.col]).not.toBe('wall');
      expect(preset.grid[preset.goal.row][preset.goal.col]).not.toBe('wall');
    }
  });

  it('finds optimal shortest pathCost for bfs, ucs, and astar on an unweighted barrier maze with astar visiting strictly fewer nodes than bfs', () => {
    const grid = createEmptyGrid(11, 15);
    // Vertical barrier with gap at row 1 & row 9
    for (let r = 2; r <= 8; r += 1) {
      grid[r][7] = 'wall';
    }
    const start = { row: 5, col: 2 };
    const goal = { row: 5, col: 12 };

    const bfs = runGridSearch({ grid, start, goal, algorithm: 'bfs' });
    const ucs = runGridSearch({ grid, start, goal, algorithm: 'ucs' });
    const astarManhattan = runGridSearch({
      grid,
      start,
      goal,
      algorithm: 'astar',
      heuristic: 'manhattan',
    });
    const astarEuclidean = runGridSearch({
      grid,
      start,
      goal,
      algorithm: 'astar',
      heuristic: 'euclidean',
    });

    expect(bfs.found).toBe(true);
    expect(ucs.found).toBe(true);
    expect(astarManhattan.found).toBe(true);
    expect(astarEuclidean.found).toBe(true);

    expect(astarManhattan.pathCost).toBe(bfs.pathCost);
    expect(ucs.pathCost).toBe(bfs.pathCost);
    expect(astarEuclidean.pathCost).toBe(bfs.pathCost);
    expect(astarManhattan.visitedCount).toBeLessThan(bfs.visitedCount);
    expect(astarManhattan.visitedCount).toBeLessThanOrEqual(
      astarEuclidean.visitedCount,
    );
  });

  it('achieves strictly lower pathCost with ucs and astar than bfs on a weighted grid (weight cost = 5)', () => {
    const grid = createEmptyGrid(7, 9);
    // Direct middle corridor filled with cost-5 weight tiles
    for (let c = 2; c <= 6; c += 1) {
      grid[3][c] = 'weight';
    }
    const start = { row: 3, col: 1 };
    const goal = { row: 3, col: 7 };

    const bfs = runGridSearch({ grid, start, goal, algorithm: 'bfs' });
    const ucs = runGridSearch({ grid, start, goal, algorithm: 'ucs' });
    const astar = runGridSearch({
      grid,
      start,
      goal,
      algorithm: 'astar',
      heuristic: 'manhattan',
    });

    expect(bfs.found).toBe(true);
    expect(ucs.found).toBe(true);
    expect(astar.found).toBe(true);

    // BFS walks straight through 5 weight tiles: 5*5 + 1 = 26
    expect(bfs.pathCost).toBe(26);
    // UCS & A* detour around row 2 or row 4: cost = 8
    expect(ucs.pathCost).toBe(8);
    expect(astar.pathCost).toBe(8);
    expect(ucs.pathCost).toBeLessThan(bfs.pathCost);
    expect(astar.pathCost).toBeLessThan(bfs.pathCost);

    expect(bfs.guaranteesOptimal).toBe(false);
    expect(ucs.guaranteesOptimal).toBe(true);
    expect(astar.guaranteesOptimal).toBe(true);
  });

  it('terminates cleanly with found: false, path: [], pathCost: 0 across ALL 5 algorithms when goal is enclosed by walls', () => {
    const grid = createEmptyGrid(11, 15);
    const start = { row: 5, col: 2 };
    const goal = { row: 5, col: 12 };

    // Completely enclose goal (5, 12)
    for (let r = 4; r <= 6; r += 1) {
      for (let c = 11; c <= 13; c += 1) {
        if (r !== goal.row || c !== goal.col) {
          grid[r][c] = 'wall';
        }
      }
    }

    for (const algorithm of ALL_GRID_ALGORITHMS) {
      const result = runGridSearch({
        grid,
        start,
        goal,
        algorithm,
        heuristic: 'manhattan',
      });
      expect(result.found).toBe(false);
      expect(result.path).toEqual([]);
      expect(result.pathCost).toBe(0);
      expect(result.steps.length).toBeGreaterThanOrEqual(1);
    }
  });

  it.each([
    { id: 'medium-6', moves: 6, misplaced: 12, manhattan: 6 },
    { id: 'hard-12', moves: 12, misplaced: 132, manhattan: 37 },
  ])('solves $id in the advertised number of moves with both clues', ({ id, moves, misplaced, manhattan }) => {
    const { board } = EIGHT_PUZZLE_PRESETS.find(preset => preset.id === id)!;
    expect(solveEightPuzzleAStar(board, 5000, 'misplaced')).toMatchObject({
      solved: true, moves, expanded: misplaced,
    });
    expect(solveEightPuzzleAStar(board, 5000, 'manhattan')).toMatchObject({
      solved: true, moves, expanded: manhattan,
    });
  });

  it('evaluates 8-puzzle heuristics, neighbors, and solves or rejects boards with A*', () => {
    expect(evaluateEightPuzzle([1, 2, 3, 4, 5, 6, 7, 0, 8])).toEqual({
      misplaced: 1,
      manhattan: 1,
      isGoal: false,
      solvable: true,
    });

    expect(evaluateEightPuzzle([1, 2, 3, 4, 5, 6, 7, 8, 0])).toEqual({
      misplaced: 0,
      manhattan: 0,
      isGoal: true,
      solvable: true,
    });

    expect(evaluateEightPuzzle([1, 2, 3, 4, 5, 6, 8, 7, 0])).toEqual({
      misplaced: 2,
      manhattan: 2,
      isGoal: false,
      solvable: false,
    });

    const neighbors = getEightPuzzleNeighbors([1, 2, 3, 4, 0, 6, 7, 5, 8]);
    expect(neighbors).toHaveLength(4);
    const movedTiles = neighbors.map((n) => n.movedTile).sort((a, b) => a - b);
    expect(movedTiles).toEqual([2, 4, 5, 6]);

    const oneMoveSolution = solveEightPuzzleAStar([1, 2, 3, 4, 5, 6, 7, 0, 8]);
    expect(oneMoveSolution.solved).toBe(true);
    expect(oneMoveSolution.moves).toBe(1);
    expect(oneMoveSolution.states).toEqual([
      [1, 2, 3, 4, 5, 6, 7, 0, 8],
      [1, 2, 3, 4, 5, 6, 7, 8, 0],
    ]);

    const twoMoveSolution = solveEightPuzzleAStar([1, 2, 3, 4, 0, 6, 7, 5, 8]);
    expect(twoMoveSolution.solved).toBe(true);
    expect(twoMoveSolution.moves).toBe(2);
    expect(twoMoveSolution.states[twoMoveSolution.states.length - 1]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 0,
    ]);

    const unsolvable = solveEightPuzzleAStar([1, 2, 3, 4, 5, 6, 8, 7, 0]);
    expect(unsolvable.solved).toBe(false);
    expect(unsolvable.expanded).toBe(0);
  });
});

describe('PathfindingLab component (StrictMode, touch-canvas pointer drawing, PlaybackBar, 3 presets, reset)', () => {
  it('renders maze-compare, runs 5-algorithm comparison ledger, draws walls via pointer events, detects unreachable goal, and resets cleanly', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'maze-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.totalSteps).toBeGreaterThan(1);

    const summary = onSummaryChange.mock.calls.slice(-1)[0][0];
    expect(summary.reproduceUrl).toBe('');
    const metricLabels = summary.metrics.map((m: { label: string }) => m.label);
    expect(new Set(metricLabels).size).toBe(metricLabels.length);

    // Check touch-canvas class on interactive grid and min-h-[44px] on controls
    const gridContainer = screen.getByTestId('pathfinding-grid');
    expect(gridContainer.className).toContain('touch-canvas');

    const algoSelect = screen.getByLabelText('탐색 알고리즘 선택') as HTMLSelectElement;
    expect(algoSelect.className).toContain('min-h-[44px]');

    // Comparison ledger table displays all 5 algorithms
    const compareTable = screen.getByRole('table', {
      name: '5개 알고리즘 비교 표',
    });
    expect(within(compareTable).getByText('BFS (너비 우선)')).toBeInTheDocument();
    expect(within(compareTable).getByText('DFS (깊이 우선)')).toBeInTheDocument();
    expect(within(compareTable).getByText('UCS (균일 비용)')).toBeInTheDocument();
    expect(
      within(compareTable).getByText('탐욕적 탐색 (Greedy)'),
    ).toBeInTheDocument();
    expect(within(compareTable).getByText('A* 탐색')).toBeInTheDocument();

    // Keyboard / click activation on a grid cell works (weight brush)
    const weightBrushBtn = screen.getByRole('button', {
      name: /가중치 \(비용 5\)/,
    });
    fireEvent.click(weightBrushBtn);
    const sampleCell = screen.getByTestId('grid-cell-0-0');
    fireEvent.click(sampleCell);
    expect(sampleCell).toHaveAttribute('aria-label', '1행 1열, 가중치 5');

    // Advance playback step
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);

    // Enclose goal cell completely using pointer drag with wall brush
    const goalPos = MAZE_PRESETS['u-trap'].goal;
    const wallBrushBtn = screen.getByRole('button', { name: /벽 그리기/ });
    expect(wallBrushBtn.className).toContain('min-h-[44px]');
    fireEvent.click(wallBrushBtn);

    const neighbors = [
      [goalPos.row - 1, goalPos.col],
      [goalPos.row + 1, goalPos.col],
      [goalPos.row, goalPos.col - 1],
      [goalPos.row, goalPos.col + 1],
    ];
    const firstCell = screen.getByTestId(
      `grid-cell-${neighbors[0][0]}-${neighbors[0][1]}`,
    );
    fireEvent.pointerDown(firstCell);
    for (let i = 1; i < neighbors.length; i += 1) {
      const nextCell = screen.getByTestId(
        `grid-cell-${neighbors[i][0]}-${neighbors[i][1]}`,
      );
      fireEvent.pointerEnter(nextCell);
    }
    fireEvent.pointerUp(gridContainer);

    expect(
      screen.getByText(/도달할 수 있는 경로가 없습니다/),
    ).toBeInTheDocument();

    // Increment resetSignal resets grid & playback
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'maze-compare',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback!.currentStep).toBe(0);
    expect(
      screen.queryByText(/도달할 수 있는 경로가 없습니다/),
    ).not.toBeInTheDocument();

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders astar-heuristic inspector with g/h/f scores and heuristic toggle, and eight-puzzle with tile sliding & A* playback', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'astar-heuristic',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback).not.toBeNull();
    // Advance a couple steps so visited/frontier cells display g/h/f
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(screen.getAllByText(/f=/).length).toBeGreaterThanOrEqual(1);

    const euclideanBtn = screen.getByRole('button', { name: /유클리드 거리/ });
    fireEvent.click(euclideanBtn);
    expect(euclideanBtn).toHaveAttribute('aria-pressed', 'true');
    const lastHeuristicCall = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(lastHeuristicCall.heuristic).toBe('euclidean');

    // Switch to eight-puzzle preset
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'eight-puzzle',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.totalSteps).toBe(3); // 2 moves + initial state = 3 states

    // Default board [1,2,3,4,0,6,7,5,8] -> tile 5 is adjacent to blank (index 4)
    const tile5Btn = screen.getByRole('button', { name: /타일 5/ });
    expect(tile5Btn.className).toContain('min-h-[44px]');
    fireEvent.click(tile5Btn);

    // After sliding tile 5 up, board becomes [1,2,3,4,5,6,7,0,8] (1 move from goal)
    expect(latestPlayback!.totalSteps).toBe(2);
    expect(screen.getByTestId('puzzle-h1-value').textContent).toBe('1');
    expect(screen.getByTestId('puzzle-h2-value').textContent).toBe('1');

    // Step forward via PlaybackBar to reach goal state
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    expect(screen.getByText(/목표 상태 도달/)).toBeInTheDocument();

    // Selecting unsolvable board displays unsolvable message cleanly
    fireEvent.click(screen.getByRole('button', { name: /해결 불가/ }));
    expect(
      screen.getByText(/해결할 수 없는 배치입니다 — 반전 쌍/),
    ).toBeInTheDocument();

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('handles malformed initialParams cleanly across presets', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'maze-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          initialParams: {
            algorithm: 'not-real',
            heuristic: 999,
            mazeTemplate: 'missing-maze',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      (screen.getByLabelText('탐색 알고리즘 선택') as HTMLSelectElement).value,
    ).toBe('astar');

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'eight-puzzle',
          presentationMode: false,
          resetSignal: 1,
          seed: 1,
          initialParams: {
            board: [99, 1, 2],
            heuristic: 'bad',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    // Falls back to default board [1,2,3,4,0,6,7,5,8] (h1=2, h2=2)
    expect(screen.getByTestId('puzzle-h1-value').textContent).toBe('2');
    expect(screen.getByTestId('puzzle-h2-value').textContent).toBe('2');

    // Solvable hard board under h1 (misplaced) exceeding 5000 expansions shows expansion-limit message
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(PathfindingLab, {
          presetId: 'eight-puzzle',
          presentationMode: false,
          resetSignal: 2,
          seed: 1,
          initialParams: {
            board: [8, 6, 7, 2, 5, 4, 3, 0, 1],
            heuristic: 'misplaced',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      screen.getByText(/탐색 상한\(5000개 확장\) 내에 풀이를 찾지 못했습니다/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/A\* 최단 풀이\(0수\)/)).not.toBeInTheDocument();

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
