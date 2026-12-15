import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useRovingFocus } from '../../lib/rovingFocus';
import { useStepPlayer, type StepPlaybackState } from '../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../types';
import {
  EIGHT_PUZZLE_PRESETS,
  GRID_ALGORITHM_META,
  GRID_COLS,
  GRID_ROWS,
  MAZE_PRESETS,
  cloneGrid,
  evaluateEightPuzzle,
  getEightPuzzleNeighbors,
  isValidEightPuzzleBoard,
  posKey,
  runGridSearch,
  solveEightPuzzleAStar,
  type EightPuzzleHeuristic,
  type GridCellType,
  type GridPos,
  type GridSearchAlgorithm,
  type GridSearchResult,
  type HeuristicType,
} from './engine';

type ActivePresetId = 'maze-compare' | 'astar-heuristic' | 'eight-puzzle';
type BrushMode = 'scroll' | 'wall' | 'weight' | 'empty' | 'start' | 'goal';

function defaultBrushMode(): BrushMode {
  return window.matchMedia?.('(any-pointer: coarse)').matches ? 'scroll' : 'wall';
}

interface MazeState {
  mazeTemplate: string;
  grid: GridCellType[][];
  start: GridPos;
  goal: GridPos;
  algorithm: GridSearchAlgorithm;
  heuristic: HeuristicType;
  showScores: boolean;
}

interface PuzzleState {
  board: number[];
  heuristic: EightPuzzleHeuristic;
}

interface ScopedState<T> {
  scopeKey: string;
  data: T;
}

const ALL_GRID_ALGORITHMS: readonly GridSearchAlgorithm[] = [
  'bfs',
  'dfs',
  'ucs',
  'greedy',
  'astar',
];

const BRUSH_OPTIONS: readonly { id: BrushMode; label: string }[] = [
  { id: 'scroll', label: '화면 이동 (스크롤)' },
  { id: 'wall', label: '벽 그리기' },
  { id: 'weight', label: '가중치 (비용 5)' },
  { id: 'empty', label: '지우개' },
  { id: 'start', label: '시작점(S) 이동' },
  { id: 'goal', label: '목표점(G) 이동' },
];

function resolvePresetId(presetId: string): ActivePresetId {
  if (presetId === 'astar-heuristic') {
    return 'astar-heuristic';
  }
  if (presetId === 'eight-puzzle') {
    return 'eight-puzzle';
  }
  return 'maze-compare';
}

function isGridSearchAlgorithm(value: unknown): value is GridSearchAlgorithm {
  return (
    value === 'bfs' ||
    value === 'dfs' ||
    value === 'ucs' ||
    value === 'greedy' ||
    value === 'astar'
  );
}

function isHeuristicType(value: unknown): value is HeuristicType {
  return value === 'manhattan' || value === 'euclidean';
}

function isMazeTemplateKey(value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(MAZE_PRESETS, value);
}

function createMazeState(
  presetId: ActivePresetId,
  raw: Record<string, unknown> | undefined,
): MazeState {
  const templateKey = isMazeTemplateKey(raw?.mazeTemplate)
    ? raw.mazeTemplate
    : 'u-trap';
  const preset = MAZE_PRESETS[templateKey];

  const algorithm: GridSearchAlgorithm =
    presetId === 'astar-heuristic'
      ? 'astar'
      : isGridSearchAlgorithm(raw?.algorithm)
        ? raw.algorithm
        : 'astar';

  const heuristic: HeuristicType = isHeuristicType(raw?.heuristic)
    ? raw.heuristic
    : 'manhattan';

  const showScores =
    typeof raw?.showScores === 'boolean' ? raw.showScores : true;

  return {
    mazeTemplate: templateKey,
    grid: cloneGrid(preset.grid),
    start: { ...preset.start },
    goal: { ...preset.goal },
    algorithm,
    heuristic,
    showScores,
  };
}

function createPuzzleState(
  raw: Record<string, unknown> | undefined,
): PuzzleState {
  const defaultBoard = EIGHT_PUZZLE_PRESETS[0].board;
  const board = isValidEightPuzzleBoard(raw?.board)
    ? [...raw.board]
    : [...defaultBoard];
  const heuristic: EightPuzzleHeuristic =
    raw?.heuristic === 'misplaced' || raw?.heuristic === 'manhattan'
      ? raw.heuristic
      : 'manhattan';

  return { board, heuristic };
}

function formatCellPosition(row: number, col: number) {
  return `${row + 1}행 ${col + 1}열`;
}

function formatScore(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) {
    return '-';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function createSolvableScramble(seedValue: number, movesCount = 10): number[] {
  let state = (seedValue >>> 0) || 1;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  let current = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let prevKey = '';
  for (let i = 0; i < movesCount; i += 1) {
    const neighbors = getEightPuzzleNeighbors(current).filter(
      (n) => n.board.join(',') !== prevKey,
    );
    if (neighbors.length === 0) {
      break;
    }
    const chosen = neighbors[Math.floor(nextRand() * neighbors.length)];
    prevKey = current.join(',');
    current = chosen.board;
  }
  return current;
}

function buildPresetLabel(presetId: ActivePresetId): string {
  if (presetId === 'astar-heuristic') {
    return 'A* 휴리스틱 (g · h · f 분석)';
  }
  if (presetId === 'eight-puzzle') {
    return '8-퍼즐 휴리스틱 탐색';
  }
  return '격자 미로 탐색 비교 (BFS·DFS·UCS·Greedy·A*)';
}

export default function PathfindingLab({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const activePreset = resolvePresetId(presetId);
  const currentScopeKey = `${activePreset}:${resetSignal}`;

  const [mazeState, setMazeState] = useState<ScopedState<MazeState>>(() => ({
    scopeKey: currentScopeKey,
    data: createMazeState(activePreset, initialParams),
  }));

  const [puzzleState, setPuzzleState] = useState<ScopedState<PuzzleState>>(
    () => ({
      scopeKey: currentScopeKey,
      data: createPuzzleState(initialParams),
    }),
  );

  const [brushMode, setBrushMode] = useState<BrushMode>(defaultBrushMode);
  const [scrambleNonce, setScrambleNonce] = useState(0);

  const callbacksRef = useRef({
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });
  const initialParamsRef = useRef(initialParams);

  useEffect(() => {
    callbacksRef.current = {
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
    initialParamsRef.current = initialParams;
  });

  useEffect(() => {
    if (activePreset === 'eight-puzzle') {
      setPuzzleState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              data: createPuzzleState(initialParamsRef.current),
            },
      );
    } else {
      setMazeState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              data: createMazeState(activePreset, initialParamsRef.current),
            },
      );
      setBrushMode(defaultBrushMode());
    }
  }, [activePreset, currentScopeKey]);

  const maze = mazeState.data;
  const puzzle = puzzleState.data;

  // Run primary search + 5-algorithm comparison ledger on grid presets
  const comparisonResults = useMemo<
    Record<GridSearchAlgorithm, GridSearchResult>
  >(() => {
    const entries = ALL_GRID_ALGORITHMS.map((algo) => [
      algo,
      runGridSearch({
        grid: maze.grid,
        start: maze.start,
        goal: maze.goal,
        algorithm: algo,
        heuristic: maze.heuristic,
      }),
    ]);
    return Object.fromEntries(entries) as Record<
      GridSearchAlgorithm,
      GridSearchResult
    >;
  }, [maze.grid, maze.start, maze.goal, maze.heuristic]);

  const activeGridAlgorithm: GridSearchAlgorithm =
    activePreset === 'astar-heuristic' ? 'astar' : maze.algorithm;
  const activeGridResult = comparisonResults[activeGridAlgorithm];

  const astarManhattanCompare = useMemo(
    () =>
      runGridSearch({
        grid: maze.grid,
        start: maze.start,
        goal: maze.goal,
        algorithm: 'astar',
        heuristic: 'manhattan',
      }),
    [maze.grid, maze.start, maze.goal],
  );

  const astarEuclideanCompare = useMemo(
    () =>
      runGridSearch({
        grid: maze.grid,
        start: maze.start,
        goal: maze.goal,
        algorithm: 'astar',
        heuristic: 'euclidean',
      }),
    [maze.grid, maze.start, maze.goal],
  );

  // Run 8-puzzle A* solver for playback & h1 vs h2 comparison
  const puzzleSolution = useMemo(
    () => solveEightPuzzleAStar(puzzle.board, 5000, puzzle.heuristic),
    [puzzle.board, puzzle.heuristic],
  );
  const puzzleH1Compare = useMemo(
    () => solveEightPuzzleAStar(puzzle.board, 5000, 'misplaced'),
    [puzzle.board],
  );
  const puzzleH2Compare = useMemo(
    () => solveEightPuzzleAStar(puzzle.board, 5000, 'manhattan'),
    [puzzle.board],
  );

  const totalSteps =
    activePreset === 'eight-puzzle'
      ? Math.max(1, puzzleSolution.states.length)
      : Math.max(1, activeGridResult.steps.length);

  const player = useStepPlayer(totalSteps, 320);
  const resetPlayer = player.reset;

  const gridSignature = useMemo(
    () =>
      maze.grid
        .map((row) => row.map((c) => (c === 'wall' ? '1' : c === 'weight' ? '5' : '0')).join(''))
        .join('|'),
    [maze.grid],
  );
  const puzzleSignature = puzzle.board.join(',');

  const playbackInputKey =
    activePreset === 'eight-puzzle'
      ? `${currentScopeKey}:puzzle:${puzzleSignature}:${puzzle.heuristic}`
      : `${currentScopeKey}:grid:${activeGridAlgorithm}:${maze.heuristic}:${maze.start.row},${maze.start.col}:${maze.goal.row},${maze.goal.col}:${gridSignature}`;

  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const currentStepMessage = useMemo(() => {
    if (activePreset === 'eight-puzzle') {
      const idx = Math.min(player.currentStep, puzzleSolution.states.length - 1);
      const evalStep = evaluateEightPuzzle(puzzleSolution.states[idx]);
      if (!evalStep.solvable) {
        return '해결할 수 없는 배치입니다 (홀수 반전 쌍)';
      }
      if (!puzzleSolution.solved) {
        return `탐색 상한(${puzzleSolution.expanded}개 확장) 내에 풀이를 찾지 못했습니다.`;
      }
      return idx === puzzleSolution.states.length - 1
        ? `목표 상태 도달! (${puzzleSolution.moves}수, 확장 ${puzzleSolution.expanded}개)`
        : `단계 ${idx + 1}/${puzzleSolution.states.length} · h1=${evalStep.misplaced}, h2=${evalStep.manhattan}`;
    }
    const idx = Math.min(player.currentStep, activeGridResult.steps.length - 1);
    const step = activeGridResult.steps[idx];
    if (!step) return '';
    // Only expansion messages include the engine's zero-based position.
    const { row, col } = step.current;
    return step.message.replace(`(${row}, ${col})`, `(${formatCellPosition(row, col)})`);
  }, [activePreset, player.currentStep, puzzleSolution, activeGridResult]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: currentStepMessage,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    }),
    [
      player.currentStep,
      player.totalSteps,
      player.isPlaying,
      player.speedMs,
      currentStepMessage,
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  useEffect(() => {
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Emit params & summary cleanly outside setState updaters
  useEffect(() => {
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;

    if (activePreset === 'eight-puzzle') {
      if (puzzleState.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams(
        {
          board: [...puzzle.board],
          heuristic: puzzle.heuristic,
        },
        seed,
      );
      const evalBoard = evaluateEightPuzzle(puzzle.board);
      const summary: LabExperimentSummary = {
        labTitle: '지능적 탐색(길찾기) 랩',
        presetLabel: buildPresetLabel(activePreset),
        seed,
        params: [
          {
            label: '선택 휴리스틱',
            value:
              puzzle.heuristic === 'manhattan'
                ? 'h2 · 맨해튼 거리'
                : 'h1 · 제자리 아닌 타일 수',
          },
          {
            label: '초기 퍼즐 배열',
            value: `[${puzzle.board.join(', ')}]`,
          },
        ],
        metrics: [
          {
            label: '현재 h1 (제자리 아닌 타일 수)',
            value: `${evalBoard.misplaced}`,
          },
          {
            label: '현재 h2 (맨해튼 거리 합)',
            value: `${evalBoard.manhattan}`,
          },
          {
            label: 'h1 확장 상태 수',
            value: evalBoard.solvable ? `${puzzleH1Compare.expanded}개` : '해결 불가',
          },
          {
            label: 'h2 확장 상태 수',
            value: evalBoard.solvable ? `${puzzleH2Compare.expanded}개` : '해결 불가',
          },
          {
            label: '최단 이동 수',
            value: puzzleSolution.solved
              ? `${puzzleSolution.moves}수`
              : evalBoard.solvable
                ? '상한 초과'
                : '해결 불가',
          },
        ],
        observationNote: evalBoard.solvable
          ? `h2(맨해튼 거리)는 ${puzzleH2Compare.expanded}개, h1(제자리 아닌 타일 수)는 ${puzzleH1Compare.expanded}개 상태를 확장했습니다.`
          : '반전 쌍이 홀수 개여서 해결할 수 없는 8-퍼즐 배치입니다.',
        reproduceUrl: '',
      };
      emitSummary(summary);
      return;
    }

    if (mazeState.scopeKey !== currentScopeKey) {
      return;
    }

    if (activePreset === 'astar-heuristic') {
      emitParams(
        {
          algorithm: 'astar',
          heuristic: maze.heuristic,
          showScores: maze.showScores,
          mazeTemplate: maze.mazeTemplate,
        },
        seed,
      );
    } else {
      emitParams(
        {
          algorithm: maze.algorithm,
          heuristic: maze.heuristic,
          mazeTemplate: maze.mazeTemplate,
        },
        seed,
      );
    }

    const activeMeta = GRID_ALGORITHM_META[activeGridAlgorithm];
    const summary: LabExperimentSummary = {
      labTitle: '지능적 탐색(길찾기) 랩',
      presetLabel: buildPresetLabel(activePreset),
      seed,
      params: [
        {
          label: '선택 알고리즘',
          value: activeMeta.label,
        },
        {
          label: '휴리스틱 거리',
          value: maze.heuristic === 'manhattan' ? '맨해튼 거리' : '유클리드 거리',
        },
        {
          label: '미로 템플릿',
          value:
            MAZE_PRESETS[maze.mazeTemplate]?.label ?? '사용자 지정 격자',
        },
      ],
      metrics: [
        {
          label: '현재 알고리즘 결과',
          value: activeGridResult.found
            ? `방문 ${activeGridResult.visitedCount}개 · 비용 ${activeGridResult.pathCost}`
            : `경로 없음 (방문 ${activeGridResult.visitedCount}개)`,
        },
        ...ALL_GRID_ALGORITHMS.map((algo) => {
          const res = comparisonResults[algo];
          return {
            label: `${GRID_ALGORITHM_META[algo].shortLabel} 비교`,
            value: res.found
              ? `방문 ${res.visitedCount} · 비용 ${res.pathCost} · ${res.guaranteesOptimal ? '최적 보장' : '비보장'}`
              : `경로 없음 (방문 ${res.visitedCount})`,
          };
        }),
      ],
      observationNote: activeGridResult.found
        ? `${activeMeta.label}은(는) ${activeGridResult.visitedCount}개 노드를 방문해 비용 ${activeGridResult.pathCost} 경로를 찾았습니다.`
        : '목표 지점까지 도달할 수 있는 경로가 없습니다.',
      reproduceUrl: '',
    };
    emitSummary(summary);
  }, [
    activePreset,
    currentScopeKey,
    mazeState.scopeKey,
    puzzleState.scopeKey,
    maze,
    puzzle,
    seed,
    activeGridAlgorithm,
    activeGridResult,
    comparisonResults,
    puzzleH1Compare.expanded,
    puzzleH2Compare.expanded,
    puzzleSolution,
  ]);

  const updateMaze = useCallback((updater: (prev: MazeState) => MazeState) => {
    setMazeState((prev) => ({
      scopeKey: prev.scopeKey,
      data: updater(prev.data),
    }));
  }, []);

  const updatePuzzle = useCallback(
    (updater: (prev: PuzzleState) => PuzzleState) => {
      setPuzzleState((prev) => ({
        scopeKey: prev.scopeKey,
        data: updater(prev.data),
      }));
    },
    [],
  );

  const applyBrushAt = useCallback(
    (row: number, col: number) => {
      if (brushMode === 'scroll') return;
      if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) {
        return;
      }
      updateMaze((prev) => {
        if (brushMode === 'start') {
          if (row === prev.goal.row && col === prev.goal.col) {
            return prev;
          }
          const nextGrid = cloneGrid(prev.grid);
          if (nextGrid[row][col] === 'wall') {
            nextGrid[row][col] = 'empty';
          }
          return {
            ...prev,
            grid: nextGrid,
            start: { row, col },
          };
        }
        if (brushMode === 'goal') {
          if (row === prev.start.row && col === prev.start.col) {
            return prev;
          }
          const nextGrid = cloneGrid(prev.grid);
          if (nextGrid[row][col] === 'wall') {
            nextGrid[row][col] = 'empty';
          }
          return {
            ...prev,
            grid: nextGrid,
            goal: { row, col },
          };
        }
        // Do not paint walls or weights onto start or goal
        if (
          (row === prev.start.row && col === prev.start.col) ||
          (row === prev.goal.row && col === prev.goal.col)
        ) {
          return prev;
        }
        if (prev.grid[row][col] === brushMode) {
          return prev;
        }
        const nextGrid = cloneGrid(prev.grid);
        nextGrid[row][col] = brushMode;
        return {
          ...prev,
          grid: nextGrid,
        };
      });
    },
    [brushMode, updateMaze],
  );

  const handleSelectMazeTemplate = useCallback(
    (templateKey: string) => {
      const preset = MAZE_PRESETS[templateKey];
      if (!preset) {
        return;
      }
      updateMaze((prev) => ({
        ...prev,
        mazeTemplate: templateKey,
        grid: cloneGrid(preset.grid),
        start: { ...preset.start },
        goal: { ...preset.goal },
      }));
    },
    [updateMaze],
  );

  const handleClearGrid = useCallback(() => {
    updateMaze((prev) => ({
      ...prev,
      grid: Array.from({ length: GRID_ROWS }, () =>
        Array.from({ length: GRID_COLS }, () => 'empty' as GridCellType),
      ),
    }));
  }, [updateMaze]);

  if (activePreset === 'eight-puzzle') {
    const stepIdx = Math.min(
      player.currentStep,
      Math.max(0, puzzleSolution.states.length - 1),
    );
    const displayedBoard =
      puzzleSolution.states[stepIdx] ?? puzzle.board;
    const displayedEval = evaluateEightPuzzle(displayedBoard);
    const blankIdx = displayedBoard.indexOf(0);
    const blankRow = Math.floor(blankIdx / 3);
    const blankCol = blankIdx % 3;

    const handleSlideTile = (tileIdx: number) => {
      const row = Math.floor(tileIdx / 3);
      const col = tileIdx % 3;
      const manhattanToBlank =
        Math.abs(row - blankRow) + Math.abs(col - blankCol);
      if (manhattanToBlank !== 1) {
        return;
      }
      const nextBoard = [...displayedBoard];
      nextBoard[blankIdx] = nextBoard[tileIdx];
      nextBoard[tileIdx] = 0;
      updatePuzzle((prev) => ({ ...prev, board: nextBoard }));
    };

    const handleRandomScramble = () => {
      const nextNonce = scrambleNonce + 1;
      setScrambleNonce(nextNonce);
      const scrambled = createSolvableScramble(seed + nextNonce * 31, 12);
      updatePuzzle((prev) => ({ ...prev, board: scrambled }));
    };

    return (
      <section
        data-lab-id="pathfinding-lab"
        data-preset-id="eight-puzzle"
        data-seed={seed}
        aria-label="8-퍼즐 휴리스틱 탐색"
        className="space-y-5"
      >
        {/* Controls */}
        <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                A* 휴리스틱 함수 선택
              </span>
              <div
                role="group"
                aria-label="8-퍼즐 휴리스틱 선택"
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  aria-pressed={puzzle.heuristic === 'manhattan'}
                  onClick={() =>
                    updatePuzzle((prev) => ({ ...prev, heuristic: 'manhattan' }))
                  }
                  className={[
                    'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                    puzzle.heuristic === 'manhattan'
                      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                  ].join(' ')}
                >
                  h2 · 맨해튼 거리 합
                </button>
                <button
                  type="button"
                  aria-pressed={puzzle.heuristic === 'misplaced'}
                  onClick={() =>
                    updatePuzzle((prev) => ({ ...prev, heuristic: 'misplaced' }))
                  }
                  className={[
                    'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                    puzzle.heuristic === 'misplaced'
                      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                  ].join(' ')}
                >
                  h1 · 제자리 아닌 타일 수
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRandomScramble}
              className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
            >
              무작위 섞기 (해결 가능)
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              교과서 예제 배치
            </span>
            <div
              role="group"
              aria-label="8-퍼즐 예제 배치"
              className="flex flex-wrap gap-2"
            >
              {EIGHT_PUZZLE_PRESETS.map((preset) => {
                const active =
                  preset.board.join(',') === puzzle.board.join(',');
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updatePuzzle((prev) => ({
                        ...prev,
                        board: [...preset.board],
                      }))
                    }
                    className={[
                      'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                    ].join(' ')}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Interactive Board + Live Heuristics */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div className="space-y-2">
            <p className="text-[14px] font-medium text-[var(--p-ink)]">
              3×3 퍼즐판 (빈칸 옆 타일을 눌러 이동)
            </p>
            <div
              role="group"
              aria-label="8-퍼즐 보드"
              className="touch-canvas grid aspect-square w-full max-w-[280px] grid-cols-3 gap-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3"
            >
              {displayedBoard.map((tile, idx) => {
                if (tile === 0) {
                  return (
                    <div
                      key={`blank-${idx}`}
                      aria-label="빈 칸"
                      className="flex min-h-[44px] items-center justify-center rounded-[var(--r-sm)] border border-dashed border-[var(--p-line)] bg-[var(--p-bg)] text-[13px] text-[var(--p-muted)]"
                    >
                      빈 칸
                    </div>
                  );
                }

                const row = Math.floor(idx / 3);
                const col = idx % 3;
                const isAdjacent =
                  Math.abs(row - blankRow) + Math.abs(col - blankCol) === 1;
                const isCorrectSpot = tile === idx + 1;

                return (
                  <button
                    key={`tile-${tile}`}
                    type="button"
                    onClick={() => handleSlideTile(idx)}
                    disabled={!isAdjacent}
                    aria-label={`타일 ${tile}${isAdjacent ? ' (이동 가능)' : ''}`}
                    className={[
                      'tabular-nums flex min-h-[44px] flex-col items-center justify-center rounded-[var(--r-sm)] border font-mono transition-colors',
                      presentationMode ? 'text-2xl font-semibold' : 'text-xl font-semibold',
                      isCorrectSpot
                        ? 'border-[var(--p-accent)] bg-[#e9edf7] text-[var(--p-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                      isAdjacent
                        ? 'cursor-pointer hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]'
                        : 'cursor-default opacity-90',
                    ].join(' ')}
                  >
                    <span>{tile}</span>
                    {!isCorrectSpot && (
                      <span className="text-[11px] font-normal text-[var(--p-muted)]">
                        목표 {tile}번
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                <div className="text-[13px] text-[var(--p-muted)]">
                  h1 · 제자리 아닌 타일 수
                </div>
                <div
                  data-testid="puzzle-h1-value"
                  className="tabular-nums mt-1 font-mono text-2xl font-medium text-[var(--p-ink)]"
                >
                  {displayedEval.misplaced}
                </div>
                <div className="tabular-nums mt-1 text-[13px] text-[var(--p-muted)]">
                  A* 확장 상태: {displayedEval.solvable ? `${puzzleH1Compare.expanded}개` : '불가'}
                </div>
              </div>

              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                <div className="text-[13px] text-[var(--p-muted)]">
                  h2 · 맨해튼 거리 합
                </div>
                <div
                  data-testid="puzzle-h2-value"
                  className="tabular-nums mt-1 font-mono text-2xl font-medium text-[var(--p-accent)]"
                >
                  {displayedEval.manhattan}
                </div>
                <div className="tabular-nums mt-1 text-[13px] text-[var(--p-muted)]">
                  A* 확장 상태: {displayedEval.solvable ? `${puzzleH2Compare.expanded}개` : '불가'}
                </div>
              </div>
            </div>

            <div
              role="status"
              aria-live="polite"
              className={[
                'rounded-[var(--r-md)] border px-4 py-3 text-base',
                !displayedEval.solvable
                  ? 'border-[#111111] bg-[var(--p-surface)] text-[#111111]'
                  : displayedEval.isGoal
                    ? 'border-[var(--p-accent)] bg-[#e9edf7] text-[#111111]'
                    : !puzzleSolution.solved
                      ? 'border-[#111111] bg-[var(--p-surface)] text-[#111111]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
              ].join(' ')}
            >
              {!displayedEval.solvable ? (
                <p className="m-0 font-medium">
                  해결할 수 없는 배치입니다 — 반전 쌍(inversion)이 홀수 개여서
                  목표 상태 [1,2,3,4,5,6,7,8,0]에 도달할 수 없습니다.
                </p>
              ) : displayedEval.isGoal ? (
                <p className="m-0 font-medium text-[var(--p-accent)]">
                  목표 상태 도달! 아래 재생 막대로 초기 배치에서 목표까지의 최단 이동({puzzleSolution.moves}수)을 다시 확인할 수 있습니다.
                </p>
              ) : !puzzleSolution.solved ? (
                <p className="m-0 font-medium text-[#111111]">
                  탐색 상한({puzzleSolution.expanded}개 확장) 내에 풀이를 찾지 못했습니다 —{' '}
                  {puzzle.heuristic === 'misplaced'
                    ? 'h2(맨해튼 거리)로 바꾸거나 '
                    : ''}
                  타일을 움직여 목표 상태에 더 가까운 배치로 시도해 보세요.
                </p>
              ) : (
                <p className="m-0 text-[var(--p-ink)]">
                  아래 재생 막대의 <strong>재생</strong> 또는 <strong>다음 단계</strong>를 눌러{' '}
                  {puzzle.heuristic === 'manhattan' ? 'h2(맨해튼 거리)' : 'h1(제자리 아닌 타일 수)'} 기준{' '}
                  A* 최단 풀이({puzzleSolution.moves}수)를 단계별로 재생해 보세요.
                </p>
              )}
            </div>

            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
              <div className="text-[13px] font-medium text-[var(--p-ink)]">
                목표 상태 기준표
              </div>
              <div className="tabular-nums mt-1 font-mono text-[14px] text-[var(--p-muted)]">
                [1, 2, 3] / [4, 5, 6] / [7, 8, 빈칸]
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Grid Search Stage ('maze-compare' & 'astar-heuristic')
  const stepIdx = Math.min(
    player.currentStep,
    Math.max(0, activeGridResult.steps.length - 1),
  );
  const currentStep = activeGridResult.steps[stepIdx];
  const visitedSet = new Set(currentStep?.visitedKeys ?? []);
  const frontierSet = new Set(currentStep?.frontierKeys ?? []);
  const isFinalStep = stepIdx >= activeGridResult.steps.length - 1;
  const pathSet = new Set(
    isFinalStep && activeGridResult.found
      ? activeGridResult.path.map(posKey)
      : [],
  );
  const currentKey = currentStep ? posKey(currentStep.current) : '';
  const showCellScores = activePreset === 'astar-heuristic' && maze.showScores;

  return (
    <section
      data-lab-id="pathfinding-lab"
      data-preset-id={activePreset}
      data-seed={seed}
      aria-label={buildPresetLabel(activePreset)}
      className="space-y-5"
    >
      {/* Controls */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {activePreset === 'maze-compare' ? (
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
              <span>탐색 알고리즘</span>
              <select
                aria-label="탐색 알고리즘 선택"
                value={maze.algorithm}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isGridSearchAlgorithm(val)) {
                    updateMaze((prev) => ({ ...prev, algorithm: val }));
                  }
                }}
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
              >
                {ALL_GRID_ALGORITHMS.map((algo) => (
                  <option key={algo} value={algo}>
                    {GRID_ALGORITHM_META[algo].label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="flex flex-col justify-center rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2">
              <span className="text-[13px] font-medium text-[var(--p-accent)]">
                A* 휴리스틱 검사기
              </span>
              <span className="tabular-nums text-[14px] text-[var(--p-ink)]">
                f(n) = g(n) + h(n) · 현재 단계 (
                {formatCellPosition(currentStep?.current.row ?? 0, currentStep?.current.col ?? 0)})
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              휴리스틱 거리 함수 (A* · Greedy)
            </span>
            <div
              role="group"
              aria-label="휴리스틱 거리 함수 선택"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={maze.heuristic === 'manhattan'}
                onClick={() =>
                  updateMaze((prev) => ({ ...prev, heuristic: 'manhattan' }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                  maze.heuristic === 'manhattan'
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                맨해튼 거리
              </button>
              <button
                type="button"
                aria-pressed={maze.heuristic === 'euclidean'}
                onClick={() =>
                  updateMaze((prev) => ({ ...prev, heuristic: 'euclidean' }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                  maze.heuristic === 'euclidean'
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                유클리드 거리
              </button>

              {activePreset === 'astar-heuristic' && (
                <button
                  type="button"
                  aria-pressed={maze.showScores}
                  onClick={() =>
                    updateMaze((prev) => ({
                      ...prev,
                      showScores: !prev.showScores,
                    }))
                  }
                  className={[
                    'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                    maze.showScores
                      ? 'border-[var(--p-accent)] bg-[#e9edf7] text-[var(--p-accent)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                  ].join(' ')}
                >
                  g·h·f 수치 {maze.showScores ? '표시 중' : '숨김'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Classroom Maze Templates + Brush Tools */}
        <div className="flex flex-col gap-3 border-t border-[var(--p-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[13px] font-medium text-[var(--p-muted)]">
              미로 프리셋:
            </span>
            {Object.entries(MAZE_PRESETS).map(([key, item]) => {
              const active = maze.mazeTemplate === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectMazeTemplate(key)}
                  className={[
                    'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                    active
                      ? 'border-[var(--p-accent)] bg-[#e9edf7] text-[var(--p-accent)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                  ].join(' ')}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleClearGrid}
              className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] hover:border-[var(--p-accent)]"
            >
              빈 격자 만들기
            </button>
          </div>

          <div
            role="group"
            aria-label="격자 그리기 도구"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="mr-1 text-[13px] font-medium text-[var(--p-muted)]">
              그리기 도구:
            </span>
            {BRUSH_OPTIONS.map((tool) => {
              const active = brushMode === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBrushMode(tool.id)}
                  className={[
                    'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                    active
                      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                  ].join(' ')}
                >
                  {tool.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div
        aria-label="격자 상태 범례"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--p-muted)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[3px] border border-[var(--p-accent)] bg-[#e9edf7]" />
          <span>시작(S) / 방문됨</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[3px] border-2 border-[var(--p-accent)] bg-[#ffffff]" />
          <span>후보(Frontier)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]" />
          <span>최종 경로</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#111111]" />
          <span>벽 (통과 불가)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[3px] border border-[var(--p-line)] bg-[#e0e0e0]" />
          <span>가중치 타일 (비용 5)</span>
        </span>
        <span className="break-keep">그리기 도구 선택 후 방향키로 이동 · Space 또는 Enter로 적용</span>
      </div>

      {/* Interactive 15x11 Pointer-Drawable Grid */}
      <InteractiveSearchGrid
        scrolling={brushMode === 'scroll'}
        hasPath={activeGridResult.found}
        grid={maze.grid}
        start={maze.start}
        goal={maze.goal}
        currentKey={currentKey}
        visitedSet={visitedSet}
        frontierSet={frontierSet}
        pathSet={pathSet}
        gScores={currentStep?.gScores ?? {}}
        hScores={currentStep?.hScores ?? {}}
        fScores={currentStep?.fScores ?? {}}
        showCellScores={showCellScores}
        onPaintCell={applyBrushAt}
      />

      {!activeGridResult.found && (
        <div className="rounded-[var(--r-md)] border border-[#111111] bg-[var(--p-surface)] px-4 py-3 text-base font-medium break-keep text-[#111111]">
          도달할 수 있는 경로가 없습니다 — 시작점(S) 또는 목표점(G) 주변의 벽을
          지워 경로를 열어 보세요.
        </div>
      )}

      {/* A* Heuristic Inspector Summary (astar-heuristic preset) */}
      {activePreset === 'astar-heuristic' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <div className="text-[13px] text-[var(--p-muted)]">
              맨해튼 거리 (4방향 격자)
            </div>
            <div className="tabular-nums mt-1 font-mono text-[15px] font-medium text-[var(--p-ink)]">
              {astarManhattanCompare.found
                ? `방문 ${astarManhattanCompare.visitedCount}개 · 비용 ${astarManhattanCompare.pathCost}`
                : `경로 없음 (방문 ${astarManhattanCompare.visitedCount}개)`}
            </div>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <div className="text-[13px] text-[var(--p-muted)]">
              유클리드 거리 (직선 거리)
            </div>
            <div className="tabular-nums mt-1 font-mono text-[15px] font-medium text-[var(--p-ink)]">
              {astarEuclideanCompare.found
                ? `방문 ${astarEuclideanCompare.visitedCount}개 · 비용 ${astarEuclideanCompare.pathCost}`
                : `경로 없음 (방문 ${astarEuclideanCompare.visitedCount}개)`}
            </div>
          </div>
        </div>
      )}

      {/* 5-Algorithm Live Comparison Ledger (maze-compare preset) */}
      {activePreset === 'maze-compare' && (
        <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)]">
          <table
            aria-label="5개 알고리즘 비교 표"
            className="w-full border-collapse text-left text-[14px]"
          >
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] font-medium text-[var(--p-muted)]">
                <th className="px-3 py-2.5">알고리즘</th>
                <th className="px-3 py-2.5">방문 노드 수</th>
                <th className="px-3 py-2.5">경로 비용</th>
                <th className="px-3 py-2.5">최단 보장 여부</th>
                <th className="px-3 py-2.5">탐색 결과</th>
              </tr>
            </thead>
            <tbody>
              {ALL_GRID_ALGORITHMS.map((algo) => {
                const res = comparisonResults[algo];
                const isSelected = maze.algorithm === algo;
                return (
                  <tr
                    key={algo}
                    className={[
                      'border-b border-[var(--p-line)] last:border-b-0',
                      isSelected ? 'bg-[#f4f6fc]' : 'bg-[var(--p-bg)]',
                    ].join(' ')}
                  >
                    <td className="px-3 py-2 font-medium text-[var(--p-ink)]">
                      {GRID_ALGORITHM_META[algo].label}
                    </td>
                    <td className="tabular-nums px-3 py-2 font-mono text-[var(--p-ink)]">
                      {res.visitedCount}개
                    </td>
                    <td className="tabular-nums px-3 py-2 font-mono text-[var(--p-ink)]">
                      {res.found ? res.pathCost : '-'}
                    </td>
                    <td className="px-3 py-2 text-[var(--p-muted)]">
                      {res.guaranteesOptimal ? '보장' : '미보장'}
                    </td>
                    <td className="px-3 py-2 text-[var(--p-ink)]">
                      {res.found ? '경로 발견' : '경로 없음'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Algorithm Explanation */}
      <p className="m-0 text-base leading-relaxed text-[var(--p-muted)]">
        {GRID_ALGORITHM_META[activeGridAlgorithm].description}
      </p>
    </section>
  );
}

interface InteractiveSearchGridProps {
  scrolling: boolean;
  hasPath: boolean;
  grid: GridCellType[][];
  start: GridPos;
  goal: GridPos;
  currentKey: string;
  visitedSet: Set<string>;
  frontierSet: Set<string>;
  pathSet: Set<string>;
  gScores: Record<string, number>;
  hScores: Record<string, number>;
  fScores: Record<string, number>;
  showCellScores: boolean;
  onPaintCell: (row: number, col: number) => void;
}

function InteractiveSearchGrid({
  scrolling,
  hasPath,
  grid,
  start,
  goal,
  currentKey,
  visitedSet,
  frontierSet,
  pathSet,
  gScores,
  hScores,
  fScores,
  showCellScores,
  onPaintCell,
}: InteractiveSearchGridProps) {
  const { buttonProps: cellProps, activateFromPointer } = useRovingFocus(GRID_COLS, GRID_ROWS);
  const [announcement, setAnnouncement] = useState('');
  const pendingEdit = useRef<(GridPos & { before: string }) | 'pointer' | null>(null);
  const previousHasPath = useRef(hasPath);
  const isDrawingRef = useRef(false);
  const lastKeyRef = useRef<string | null>(null);

  function cellLabel(row: number, col: number) {
    const type = grid[row][col];
    const state = row === start.row && col === start.col
      ? '시작점'
      : row === goal.row && col === goal.col
        ? '목표점'
        : type === 'wall'
          ? '벽'
          : type === 'weight'
            ? '가중치 5'
            : '빈 칸';
    return `${formatCellPosition(row, col)}, ${state}`;
  }

  // Read the committed cell and path together so a blocking edit is one message.
  useEffect(() => {
    const edit = pendingEdit.current;
    pendingEdit.current = null;
    const pathChanged = previousHasPath.current !== hasPath;
    previousHasPath.current = hasPath;
    if (edit === 'pointer' || (!edit && !pathChanged)) return;

    const messages = [];
    if (edit) {
      const after = cellLabel(edit.row, edit.col);
      if (after !== edit.before) messages.push(after);
    }
    if (pathChanged) {
      messages.push(hasPath ? '경로가 다시 열렸습니다' : '경로가 막혔습니다');
    }
    if (messages.length) setAnnouncement(messages.join('. '));
  });

  useEffect(() => {
    const handleWindowPointerUp = () => {
      isDrawingRef.current = false;
      lastKeyRef.current = null;
    };
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, []);

  const paintCellOnce = useCallback(
    (row: number, col: number) => {
      const key = `${row},${col}`;
      if (lastKeyRef.current === key) {
        return;
      }
      lastKeyRef.current = key;
      pendingEdit.current = 'pointer';
      activateFromPointer(row * GRID_COLS + col);
      onPaintCell(row, col);
    },
    [activateFromPointer, onPaintCell],
  );

  const handleContainerPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!isDrawingRef.current) {
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const relX = (event.clientX - rect.left) / rect.width;
        const relY = (event.clientY - rect.top) / rect.height;
        const col = Math.min(GRID_COLS - 1, Math.max(0, Math.floor(relX * GRID_COLS)));
        const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(relY * GRID_ROWS)));
        paintCellOnce(row, col);
      }
    },
    [paintCellOnce],
  );

  const stopDrawing = useCallback(() => {
    isDrawingRef.current = false;
    lastKeyRef.current = null;
  }, []);

  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2">
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </span>
      <div
        data-testid="pathfinding-grid"
        role="grid"
        aria-label="미로 격자 15×11, 방향키로 이동하고 Space 또는 Enter로 칸을 바꿉니다"
        className={`grid select-none gap-[2px] ${scrolling ? 'touch-auto' : 'touch-canvas'}`}
        style={{
          minWidth: GRID_COLS * 44 + (GRID_COLS - 1) * 2,
          gridTemplateColumns: `repeat(${GRID_COLS}, minmax(44px, 1fr))`,
        }}
        onPointerMove={handleContainerPointerMove}
        onPointerUp={stopDrawing}
        onPointerCancel={stopDrawing}
        onPointerLeave={stopDrawing}
      >
        {grid.map((rowCells, r) => (
          <div role="row" key={r} className="col-span-full grid grid-cols-subgrid gap-[2px]">
            {rowCells.map((cellType, c) => {
              const key = `${r},${c}`;
              const isStart = r === start.row && c === start.col;
              const isGoal = r === goal.row && c === goal.col;
              const isPath = pathSet.has(key);
              const isCurrent = key === currentKey;
              const isVisited = visitedSet.has(key);
              const isFrontier = frontierSet.has(key);

              let cellStyle =
                'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]';
              if (cellType === 'wall') {
                cellStyle = 'border-[#111111] bg-[#111111] text-[#ffffff]';
              } else if (isPath) {
                cellStyle = 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]';
              } else if (isCurrent) {
                cellStyle =
                  'border-2 border-[#1a4be0] bg-[#dbe5ff] text-[#111111]';
              } else if (isVisited) {
                cellStyle =
                  'border-[rgba(26,75,224,0.28)] bg-[#e9edf7] text-[#111111]';
              } else if (isFrontier) {
                cellStyle =
                  'border-2 border-[#1a4be0] bg-[#ffffff] text-[#1a4be0]';
              } else if (cellType === 'weight') {
                cellStyle =
                  'border-[var(--p-line)] bg-[#e0e0e0] text-[#111111]';
              }

              const hasScores =
                showCellScores &&
                cellType !== 'wall' &&
                (isVisited || isFrontier || isPath || isCurrent) &&
                fScores[key] !== undefined;

              return (
                <div role="gridcell" key={key} className="grid">
                  <button
                    type="button"
                    {...cellProps(r * GRID_COLS + c)}
                    data-testid={`grid-cell-${r}-${c}`}
                    data-grid-row={r}
                    data-grid-col={c}
                    aria-label={cellLabel(r, c)}
                    disabled={scrolling}
                    onPointerDown={(e) => {
                      if (scrolling) return;
                      e.preventDefault();
                      setAnnouncement('');
                      isDrawingRef.current = true;
                      lastKeyRef.current = null;
                      paintCellOnce(r, c);
                    }}
                    onPointerEnter={() => {
                      if (isDrawingRef.current) {
                        paintCellOnce(r, c);
                      }
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) {
                        pendingEdit.current = { row: r, col: c, before: cellLabel(r, c) };
                        onPaintCell(r, c);
                      }
                    }}
                    className={[
                      'tabular-nums flex min-h-[44px] flex-col items-center justify-center rounded-[4px] border p-0.5 font-mono text-[11px] leading-tight transition-colors focus-visible:outline-offset-0',
                      cellStyle,
                    ].join(' ')}
                  >
                    {isStart ? (
                      <span className="text-[13px] font-bold">S</span>
                    ) : isGoal ? (
                      <span className="text-[13px] font-bold">G</span>
                    ) : hasScores ? (
                      <span className="flex flex-col items-center leading-[1.05]">
                        <span className="text-[9px]">
                          {formatScore(gScores[key])}+{formatScore(hScores[key])}
                        </span>
                        <span className="text-[10px] font-semibold">
                          f={formatScore(fScores[key])}
                        </span>
                      </span>
                    ) : cellType === 'weight' ? (
                      <span className="text-[11px] font-semibold">5</span>
                    ) : (
                      <span aria-hidden="true" className="text-[10px]">
                        {isPath ? '•' : ''}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
