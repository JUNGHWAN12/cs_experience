export const GRID_ROWS = 11;
export const GRID_COLS = 15;
export const WEIGHT_TILE_COST = 5;

export type GridSearchAlgorithm = 'bfs' | 'dfs' | 'ucs' | 'greedy' | 'astar';
export type HeuristicType = 'manhattan' | 'euclidean';
export type GridCellType = 'empty' | 'wall' | 'weight';

export interface GridPos {
  row: number;
  col: number;
}

export interface GridSearchStep {
  current: GridPos;
  visitedKeys: string[];
  frontierKeys: string[];
  gScores: Record<string, number>;
  hScores: Record<string, number>;
  fScores: Record<string, number>;
  message: string;
}

export interface GridSearchResult {
  algorithm: GridSearchAlgorithm;
  found: boolean;
  steps: GridSearchStep[];
  path: GridPos[];
  visitedCount: number;
  pathCost: number;
  guaranteesOptimal: boolean;
}

export interface MazePresetDefinition {
  label: string;
  rows: number;
  cols: number;
  start: GridPos;
  goal: GridPos;
  grid: GridCellType[][];
}

export const GRID_ALGORITHM_META: Record<
  GridSearchAlgorithm,
  { label: string; shortLabel: string; description: string }
> = {
  bfs: {
    label: 'BFS (너비 우선)',
    shortLabel: 'BFS',
    description: '가까운 칸부터 층별로 넓게 탐색합니다. 가중치가 없을 때 최단 칸수를 보장합니다.',
  },
  dfs: {
    label: 'DFS (깊이 우선)',
    shortLabel: 'DFS',
    description: '한 갈래를 끝까지 먼저 탐색한 뒤 막히면 되돌아옵니다. 최단 경로를 보장하지 않습니다.',
  },
  ucs: {
    label: 'UCS (균일 비용)',
    shortLabel: 'UCS',
    description: '누적 이동 비용 g(n)이 가장 작은 칸부터 확장해 가중치 지형에서도 최소 비용을 보장합니다.',
  },
  greedy: {
    label: '탐욕적 탐색 (Greedy)',
    shortLabel: 'Greedy',
    description: '목표까지의 추정 거리 h(n)만 보고 빠르게 직진하지만 장애물이나 가중치에서 우회할 수 있습니다.',
  },
  astar: {
    label: 'A* 탐색',
    shortLabel: 'A*',
    description: '실제 비용 g(n)과 추정 거리 h(n)의 합 f(n)을 사용해 최소 비용 경로를 효율적으로 찾습니다.',
  },
};

export function posKey(pos: GridPos): string {
  return `${pos.row},${pos.col}`;
}

export function cloneGrid(
  grid: readonly (readonly GridCellType[])[],
): GridCellType[][] {
  return grid.map((row) => [...row]);
}

function buildEmptyGrid(rows: number, cols: number): GridCellType[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'empty' as GridCellType),
  );
}

function createUTrapMaze(): MazePresetDefinition {
  const grid = buildEmptyGrid(GRID_ROWS, GRID_COLS);
  // U-shaped barrier facing left between start (5,2) and goal (5,12)
  for (let r = 2; r <= 8; r += 1) {
    grid[r][8] = 'wall';
  }
  for (let c = 5; c <= 8; c += 1) {
    grid[2][c] = 'wall';
    grid[8][c] = 'wall';
  }
  return {
    label: 'ㄷ자 장애물 미로',
    rows: GRID_ROWS,
    cols: GRID_COLS,
    start: { row: 5, col: 2 },
    goal: { row: 5, col: 12 },
    grid,
  };
}

function createWeightedSwampMaze(): MazePresetDefinition {
  const grid = buildEmptyGrid(GRID_ROWS, GRID_COLS);
  // High-cost swamp across the direct middle path; open detour exists above and below
  for (let r = 3; r <= 7; r += 1) {
    for (let c = 4; c <= 10; c += 1) {
      grid[r][c] = 'weight';
    }
  }
  // Small guide walls at top and bottom edges to frame the detour
  grid[1][7] = 'wall';
  grid[9][7] = 'wall';
  return {
    label: '가중치 지형 (비용 5 우회)',
    rows: GRID_ROWS,
    cols: GRID_COLS,
    start: { row: 5, col: 1 },
    goal: { row: 5, col: 13 },
    grid,
  };
}

function createDoubleWallMaze(): MazePresetDefinition {
  const grid = buildEmptyGrid(GRID_ROWS, GRID_COLS);
  for (let r = 0; r <= 7; r += 1) {
    grid[r][5] = 'wall';
  }
  for (let r = 3; r < GRID_ROWS; r += 1) {
    grid[r][10] = 'wall';
  }
  // Weighted shortcut in the center corridor
  for (let c = 6; c <= 9; c += 1) {
    grid[8][c] = 'weight';
  }
  return {
    label: '이중 격벽 · 가중치 지름길',
    rows: GRID_ROWS,
    cols: GRID_COLS,
    start: { row: 2, col: 1 },
    goal: { row: 8, col: 13 },
    grid,
  };
}

export const MAZE_PRESETS: Record<string, MazePresetDefinition> = {
  'u-trap': createUTrapMaze(),
  'weighted-swamp': createWeightedSwampMaze(),
  'double-wall': createDoubleWallMaze(),
};

class MinHeap<T> {
  private items: T[] = [];
  private readonly compare: (a: T, b: T) => number;

  constructor(compare: (a: T, b: T) => number) {
    this.compare = compare;
  }

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) {
      return undefined;
    }
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last !== undefined) {
      this.items[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  values(): readonly T[] {
    return this.items;
  }

  private siftUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(this.items[i], this.items[parent]) < 0) {
        const tmp = this.items[i];
        this.items[i] = this.items[parent];
        this.items[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(idx: number): void {
    let i = idx;
    const len = this.items.length;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < len && this.compare(this.items[left], this.items[smallest]) < 0) {
        smallest = left;
      }
      if (right < len && this.compare(this.items[right], this.items[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === i) {
        break;
      }
      const tmp = this.items[i];
      this.items[i] = this.items[smallest];
      this.items[smallest] = tmp;
      i = smallest;
    }
  }
}

const DIRECTIONS: readonly GridPos[] = [
  { row: -1, col: 0 },
  { row: 0, col: 1 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
];

function isInBounds(pos: GridPos, rows: number, cols: number): boolean {
  return pos.row >= 0 && pos.row < rows && pos.col >= 0 && pos.col < cols;
}

function getCellStepCost(cell: GridCellType): number {
  return cell === 'weight' ? WEIGHT_TILE_COST : 1;
}

function calcHeuristic(
  a: GridPos,
  b: GridPos,
  heuristic: HeuristicType,
): number {
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  if (heuristic === 'euclidean') {
    return Math.hypot(dr, dc);
  }
  return dr + dc;
}

function gridHasWeights(grid: readonly (readonly GridCellType[])[]): boolean {
  for (const row of grid) {
    for (const cell of row) {
      if (cell === 'weight') {
        return true;
      }
    }
  }
  return false;
}

function reconstructPath(
  parentMap: Map<string, string>,
  posMap: Map<string, GridPos>,
  goalKey: string,
): GridPos[] {
  const path: GridPos[] = [];
  let cursor: string | undefined = goalKey;
  while (cursor !== undefined) {
    const pos = posMap.get(cursor);
    if (!pos) {
      break;
    }
    path.push(pos);
    cursor = parentMap.get(cursor);
  }
  path.reverse();
  return path;
}

function computePathCost(
  grid: readonly (readonly GridCellType[])[],
  path: readonly GridPos[],
): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const p = path[i];
    total += getCellStepCost(grid[p.row][p.col]);
  }
  return total;
}

function recordScoresSnapshot(
  gMap: Map<string, number>,
  hMap: Map<string, number>,
  fMap: Map<string, number>,
): {
  gScores: Record<string, number>;
  hScores: Record<string, number>;
  fScores: Record<string, number>;
} {
  const gScores: Record<string, number> = {};
  const hScores: Record<string, number> = {};
  const fScores: Record<string, number> = {};
  for (const [k, v] of gMap) {
    gScores[k] = v;
  }
  for (const [k, v] of hMap) {
    hScores[k] = v;
  }
  for (const [k, v] of fMap) {
    fScores[k] = v;
  }
  return { gScores, hScores, fScores };
}

function isAlgorithmOptimal(
  algorithm: GridSearchAlgorithm,
  hasWeights: boolean,
): boolean {
  if (algorithm === 'ucs' || algorithm === 'astar') {
    return true;
  }
  if (algorithm === 'bfs') {
    return !hasWeights;
  }
  return false;
}

interface PriorityNode {
  pos: GridPos;
  key: string;
  g: number;
  h: number;
  f: number;
  seq: number;
}

function runUnweightedOrderSearch(
  grid: readonly (readonly GridCellType[])[],
  start: GridPos,
  goal: GridPos,
  algorithm: 'bfs' | 'dfs',
  heuristic: HeuristicType,
  guaranteesOptimal: boolean,
): GridSearchResult {
  const rows = grid.length;
  const cols = grid[0].length;
  const startKey = posKey(start);
  const goalKey = posKey(goal);

  const visited = new Set<string>();
  const parentMap = new Map<string, string>();
  const posMap = new Map<string, GridPos>([[startKey, start]]);
  const gMap = new Map<string, number>([[startKey, 0]]);
  const hStart = calcHeuristic(start, goal, heuristic);
  const hMap = new Map<string, number>([[startKey, hStart]]);
  const fMap = new Map<string, number>([[startKey, hStart]]);
  const steps: GridSearchStep[] = [];

  if (algorithm === 'bfs') {
    const discovered = new Set<string>([startKey]);
    const queue: GridPos[] = [start];
    let head = 0;

    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      const currentKey = posKey(current);
      visited.add(currentKey);

      const frontierKeys = queue.slice(head).map(posKey);
      const scores = recordScoresSnapshot(gMap, hMap, fMap);

      if (currentKey === goalKey) {
        const path = reconstructPath(parentMap, posMap, goalKey);
        const pathCost = computePathCost(grid, path);
        steps.push({
          current,
          visitedKeys: [...visited],
          frontierKeys,
          ...scores,
          message: `목표 도달! (방문 ${visited.size}개, 경로 비용 ${pathCost})`,
        });
        return {
          algorithm,
          found: true,
          steps,
          path,
          visitedCount: visited.size,
          pathCost,
          guaranteesOptimal,
        };
      }

      const currentG = gMap.get(currentKey) ?? 0;
      for (const dir of DIRECTIONS) {
        const next: GridPos = { row: current.row + dir.row, col: current.col + dir.col };
        if (!isInBounds(next, rows, cols) || grid[next.row][next.col] === 'wall') {
          continue;
        }
        const nextKey = posKey(next);
        if (discovered.has(nextKey)) {
          continue;
        }
        discovered.add(nextKey);
        posMap.set(nextKey, next);
        parentMap.set(nextKey, currentKey);
        const nextG = currentG + getCellStepCost(grid[next.row][next.col]);
        const nextH = calcHeuristic(next, goal, heuristic);
        gMap.set(nextKey, nextG);
        hMap.set(nextKey, nextH);
        fMap.set(nextKey, nextG + nextH);
        queue.push(next);
      }

      const updatedScores = recordScoresSnapshot(gMap, hMap, fMap);
      steps.push({
        current,
        visitedKeys: [...visited],
        frontierKeys: queue.slice(head).map(posKey),
        ...updatedScores,
        message: `BFS 확장 (${current.row}, ${current.col}) · 누적 방문 ${visited.size}개`,
      });
    }
  } else {
    const stack: { pos: GridPos; key: string; parentKey?: string; g: number }[] = [
      { pos: start, key: startKey, g: 0 },
    ];

    while (stack.length > 0) {
      const entry = stack.pop()!;
      if (visited.has(entry.key)) {
        continue;
      }
      visited.add(entry.key);
      posMap.set(entry.key, entry.pos);
      if (entry.parentKey !== undefined) {
        parentMap.set(entry.key, entry.parentKey);
      }
      gMap.set(entry.key, entry.g);
      const entryH = calcHeuristic(entry.pos, goal, heuristic);
      hMap.set(entry.key, entryH);
      fMap.set(entry.key, entry.g + entryH);

      if (entry.key === goalKey) {
        const path = reconstructPath(parentMap, posMap, goalKey);
        const pathCost = computePathCost(grid, path);
        const frontierKeys = Array.from(
          new Set(stack.filter((s) => !visited.has(s.key)).map((s) => s.key)),
        );
        const scores = recordScoresSnapshot(gMap, hMap, fMap);
        steps.push({
          current: entry.pos,
          visitedKeys: [...visited],
          frontierKeys,
          ...scores,
          message: `목표 도달! (방문 ${visited.size}개, 경로 비용 ${pathCost})`,
        });
        return {
          algorithm,
          found: true,
          steps,
          path,
          visitedCount: visited.size,
          pathCost,
          guaranteesOptimal,
        };
      }

      for (let i = DIRECTIONS.length - 1; i >= 0; i -= 1) {
        const dir = DIRECTIONS[i];
        const next: GridPos = {
          row: entry.pos.row + dir.row,
          col: entry.pos.col + dir.col,
        };
        if (!isInBounds(next, rows, cols) || grid[next.row][next.col] === 'wall') {
          continue;
        }
        const nextKey = posKey(next);
        if (visited.has(nextKey)) {
          continue;
        }
        const nextG = entry.g + getCellStepCost(grid[next.row][next.col]);
        const nextH = calcHeuristic(next, goal, heuristic);
        posMap.set(nextKey, next);
        gMap.set(nextKey, nextG);
        hMap.set(nextKey, nextH);
        fMap.set(nextKey, nextG + nextH);
        stack.push({ pos: next, key: nextKey, parentKey: entry.key, g: nextG });
      }

      const frontierKeys = Array.from(
        new Set(stack.filter((s) => !visited.has(s.key)).map((s) => s.key)),
      );
      const scores = recordScoresSnapshot(gMap, hMap, fMap);
      steps.push({
        current: entry.pos,
        visitedKeys: [...visited],
        frontierKeys,
        ...scores,
        message: `DFS 확장 (${entry.pos.row}, ${entry.pos.col}) · 누적 방문 ${visited.size}개`,
      });
    }
  }

  const finalScores = recordScoresSnapshot(gMap, hMap, fMap);
  steps.push({
    current: start,
    visitedKeys: [...visited],
    frontierKeys: [],
    ...finalScores,
    message: '탐색 종료: 도달할 수 있는 경로가 없습니다.',
  });

  return {
    algorithm,
    found: false,
    steps,
    path: [],
    visitedCount: visited.size,
    pathCost: 0,
    guaranteesOptimal,
  };
}

function runPrioritySearch(
  grid: readonly (readonly GridCellType[])[],
  start: GridPos,
  goal: GridPos,
  algorithm: 'ucs' | 'greedy' | 'astar',
  heuristic: HeuristicType,
  guaranteesOptimal: boolean,
): GridSearchResult {
  const rows = grid.length;
  const cols = grid[0].length;
  const startKey = posKey(start);
  const goalKey = posKey(goal);

  const visited = new Set<string>();
  const parentMap = new Map<string, string>();
  const posMap = new Map<string, GridPos>([[startKey, start]]);
  const gMap = new Map<string, number>([[startKey, 0]]);
  const hStart = calcHeuristic(start, goal, heuristic);
  const hMap = new Map<string, number>([[startKey, hStart]]);
  const fStart = algorithm === 'ucs' ? 0 : algorithm === 'greedy' ? hStart : hStart;
  const fMap = new Map<string, number>([[startKey, fStart]]);
  const steps: GridSearchStep[] = [];

  let seq = 0;
  const heap = new MinHeap<PriorityNode>((a, b) => {
    if (algorithm === 'ucs') {
      return a.g !== b.g ? a.g - b.g : a.seq - b.seq;
    }
    if (algorithm === 'greedy') {
      if (Math.abs(a.h - b.h) > 1e-9) {
        return a.h - b.h;
      }
      return a.seq - b.seq;
    }
    if (Math.abs(a.f - b.f) > 1e-9) {
      return a.f - b.f;
    }
    if (Math.abs(a.h - b.h) > 1e-9) {
      return a.h - b.h;
    }
    return a.seq - b.seq;
  });

  heap.push({ pos: start, key: startKey, g: 0, h: hStart, f: fStart, seq: seq++ });

  while (heap.size > 0) {
    const current = heap.pop()!;
    if (visited.has(current.key)) {
      continue;
    }
    visited.add(current.key);

    if (current.key === goalKey) {
      const path = reconstructPath(parentMap, posMap, goalKey);
      const pathCost = computePathCost(grid, path);
      const frontierKeys = Array.from(
        new Set(
          heap
            .values()
            .filter((n) => !visited.has(n.key))
            .map((n) => n.key),
        ),
      );
      const scores = recordScoresSnapshot(gMap, hMap, fMap);
      steps.push({
        current: current.pos,
        visitedKeys: [...visited],
        frontierKeys,
        ...scores,
        message: `목표 도달! (방문 ${visited.size}개, 경로 비용 ${pathCost})`,
      });
      return {
        algorithm,
        found: true,
        steps,
        path,
        visitedCount: visited.size,
        pathCost,
        guaranteesOptimal,
      };
    }

    for (const dir of DIRECTIONS) {
      const next: GridPos = {
        row: current.pos.row + dir.row,
        col: current.pos.col + dir.col,
      };
      if (!isInBounds(next, rows, cols) || grid[next.row][next.col] === 'wall') {
        continue;
      }
      const nextKey = posKey(next);
      if (visited.has(nextKey)) {
        continue;
      }

      const nextG = current.g + getCellStepCost(grid[next.row][next.col]);
      const prevBestG = gMap.get(nextKey);

      if (algorithm === 'greedy') {
        if (prevBestG !== undefined) {
          continue;
        }
        const nextH = calcHeuristic(next, goal, heuristic);
        posMap.set(nextKey, next);
        parentMap.set(nextKey, current.key);
        gMap.set(nextKey, nextG);
        hMap.set(nextKey, nextH);
        fMap.set(nextKey, nextH);
        heap.push({
          pos: next,
          key: nextKey,
          g: nextG,
          h: nextH,
          f: nextH,
          seq: seq++,
        });
      } else {
        if (prevBestG !== undefined && nextG >= prevBestG) {
          continue;
        }
        const nextH = calcHeuristic(next, goal, heuristic);
        const nextF = algorithm === 'ucs' ? nextG : nextG + nextH;
        posMap.set(nextKey, next);
        parentMap.set(nextKey, current.key);
        gMap.set(nextKey, nextG);
        hMap.set(nextKey, nextH);
        fMap.set(nextKey, nextF);
        heap.push({
          pos: next,
          key: nextKey,
          g: nextG,
          h: nextH,
          f: nextF,
          seq: seq++,
        });
      }
    }

    const frontierKeys = Array.from(
      new Set(
        heap
          .values()
          .filter((n) => !visited.has(n.key))
          .map((n) => n.key),
      ),
    );
    const scores = recordScoresSnapshot(gMap, hMap, fMap);
    const label = GRID_ALGORITHM_META[algorithm].shortLabel;
    steps.push({
      current: current.pos,
      visitedKeys: [...visited],
      frontierKeys,
      ...scores,
      message: `${label} 확장 (${current.pos.row}, ${current.pos.col}) · g=${current.g}, f=${Number.isInteger(current.f) ? current.f : current.f.toFixed(1)}`,
    });
  }

  const finalScores = recordScoresSnapshot(gMap, hMap, fMap);
  steps.push({
    current: start,
    visitedKeys: [...visited],
    frontierKeys: [],
    ...finalScores,
    message: '탐색 종료: 도달할 수 있는 경로가 없습니다.',
  });

  return {
    algorithm,
    found: false,
    steps,
    path: [],
    visitedCount: visited.size,
    pathCost: 0,
    guaranteesOptimal,
  };
}

export function runGridSearch(params: {
  grid: readonly (readonly GridCellType[])[];
  start: GridPos;
  goal: GridPos;
  algorithm: GridSearchAlgorithm;
  heuristic?: HeuristicType;
}): GridSearchResult {
  const { grid, start, goal, algorithm } = params;
  const heuristic: HeuristicType = params.heuristic ?? 'manhattan';
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;
  const hasWeights = gridHasWeights(grid);
  const guaranteesOptimal = isAlgorithmOptimal(algorithm, hasWeights);

  if (
    rows === 0 ||
    cols === 0 ||
    !isInBounds(start, rows, cols) ||
    !isInBounds(goal, rows, cols) ||
    grid[start.row][start.col] === 'wall' ||
    grid[goal.row][goal.col] === 'wall'
  ) {
    return {
      algorithm,
      found: false,
      steps: [
        {
          current: start,
          visitedKeys: [],
          frontierKeys: [],
          gScores: {},
          hScores: {},
          fScores: {},
          message: '시작 또는 목표 칸이 벽이거나 격자 범위를 벗어났습니다.',
        },
      ],
      path: [],
      visitedCount: 0,
      pathCost: 0,
      guaranteesOptimal,
    };
  }

  if (algorithm === 'bfs' || algorithm === 'dfs') {
    return runUnweightedOrderSearch(
      grid,
      start,
      goal,
      algorithm,
      heuristic,
      guaranteesOptimal,
    );
  }

  return runPrioritySearch(
    grid,
    start,
    goal,
    algorithm,
    heuristic,
    guaranteesOptimal,
  );
}

// ============================================================================
// 8-Puzzle Engine
// ============================================================================

export type EightPuzzleBoard = readonly number[];
export type EightPuzzleHeuristic = 'manhattan' | 'misplaced';

export const EIGHT_PUZZLE_GOAL: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 0];

export interface EightPuzzlePreset {
  id: string;
  label: string;
  board: number[];
  note: string;
}

export const EIGHT_PUZZLE_PRESETS: readonly EightPuzzlePreset[] = [
  {
    id: 'easy-2',
    label: '기본 (2수)',
    board: [1, 2, 3, 4, 0, 6, 7, 5, 8],
    note: '2번만 움직이면 목표 상태에 도달하는 기본 배치입니다.',
  },
  {
    id: 'medium-6',
    label: '보통 (6수)',
    board: [1, 3, 6, 4, 0, 2, 7, 5, 8],
    note: 'h1(제자리 아닌 타일 수)과 h2(맨해튼 거리)의 확장 상태 수 차이가 나타납니다.',
  },
  {
    id: 'hard-12',
    label: '도전 (12수)',
    board: [1, 2, 6, 3, 0, 4, 7, 5, 8],
    note: '여러 타일이 어긋나 있어 휴리스틱 정확도에 따라 탐색 효율이 크게 달라집니다.',
  },
  {
    id: 'unsolvable',
    label: '해결 불가 (홀수 반전)',
    board: [1, 2, 3, 4, 5, 6, 8, 7, 0],
    note: '반전 쌍(inversion)이 홀수 개여서 어떤 이동으로도 목표 상태에 도달할 수 없습니다.',
  },
];

export function isValidEightPuzzleBoard(board: unknown): board is number[] {
  if (!Array.isArray(board) || board.length !== 9) {
    return false;
  }
  const seen = new Set<number>();
  for (const val of board) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 8) {
      return false;
    }
    if (seen.has(val)) {
      return false;
    }
    seen.add(val);
  }
  return seen.size === 9;
}

export function evaluateEightPuzzle(board: EightPuzzleBoard): {
  misplaced: number;
  manhattan: number;
  isGoal: boolean;
  solvable: boolean;
} {
  if (!isValidEightPuzzleBoard(board)) {
    return { misplaced: 0, manhattan: 0, isGoal: false, solvable: false };
  }

  let misplaced = 0;
  let manhattan = 0;

  for (let i = 0; i < 9; i += 1) {
    const tile = board[i];
    if (tile === 0) {
      continue;
    }
    const targetIdx = tile - 1;
    if (i !== targetIdx) {
      misplaced += 1;
    }
    const curRow = Math.floor(i / 3);
    const curCol = i % 3;
    const targetRow = Math.floor(targetIdx / 3);
    const targetCol = targetIdx % 3;
    manhattan += Math.abs(curRow - targetRow) + Math.abs(curCol - targetCol);
  }

  let inversions = 0;
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === 0) {
      continue;
    }
    for (let j = i + 1; j < 9; j += 1) {
      if (board[j] !== 0 && board[i] > board[j]) {
        inversions += 1;
      }
    }
  }

  return {
    misplaced,
    manhattan,
    isGoal: misplaced === 0,
    solvable: inversions % 2 === 0,
  };
}

export function getEightPuzzleNeighbors(
  board: EightPuzzleBoard,
): { board: number[]; movedTile: number; direction: string }[] {
  if (!isValidEightPuzzleBoard(board)) {
    return [];
  }
  const blankIdx = board.indexOf(0);
  const blankRow = Math.floor(blankIdx / 3);
  const blankCol = blankIdx % 3;

  const moves: readonly { dr: number; dc: number; direction: string }[] = [
    { dr: -1, dc: 0, direction: '아래' },
    { dr: 0, dc: 1, direction: '왼쪽' },
    { dr: 1, dc: 0, direction: '위' },
    { dr: 0, dc: -1, direction: '오른쪽' },
  ];

  const neighbors: { board: number[]; movedTile: number; direction: string }[] =
    [];
  for (const move of moves) {
    const nr = blankRow + move.dr;
    const nc = blankCol + move.dc;
    if (nr < 0 || nr >= 3 || nc < 0 || nc >= 3) {
      continue;
    }
    const neighborIdx = nr * 3 + nc;
    const nextBoard = [...board];
    const movedTile = nextBoard[neighborIdx];
    nextBoard[blankIdx] = movedTile;
    nextBoard[neighborIdx] = 0;
    neighbors.push({
      board: nextBoard,
      movedTile,
      direction: move.direction,
    });
  }
  return neighbors;
}

interface PuzzleSearchNode {
  board: number[];
  key: string;
  g: number;
  h: number;
  f: number;
  seq: number;
}

export function solveEightPuzzleAStar(
  startBoard: EightPuzzleBoard,
  maxExpansions = 5000,
  heuristic: EightPuzzleHeuristic = 'manhattan',
): { solved: boolean; states: number[][]; moves: number; expanded: number } {
  const initialEval = evaluateEightPuzzle(startBoard);
  const startCopy = [...startBoard];

  if (!initialEval.solvable) {
    return { solved: false, states: [startCopy], moves: 0, expanded: 0 };
  }
  if (initialEval.isGoal) {
    return { solved: true, states: [startCopy], moves: 0, expanded: 0 };
  }

  const startKey = startCopy.join(',');
  const goalKey = EIGHT_PUZZLE_GOAL.join(',');
  const startH =
    heuristic === 'misplaced' ? initialEval.misplaced : initialEval.manhattan;

  const bestG = new Map<string, number>([[startKey, 0]]);
  const parentMap = new Map<string, string>();
  const boardMap = new Map<string, number[]>([[startKey, startCopy]]);
  const closed = new Set<string>();

  let seq = 0;
  const open = new MinHeap<PuzzleSearchNode>((a, b) =>
    a.f !== b.f ? a.f - b.f : a.h !== b.h ? a.h - b.h : a.seq - b.seq,
  );
  open.push({
    board: startCopy,
    key: startKey,
    g: 0,
    h: startH,
    f: startH,
    seq: seq++,
  });

  let expanded = 0;
  const limit = Number.isFinite(maxExpansions)
    ? Math.max(1, Math.floor(maxExpansions))
    : 5000;

  while (open.size > 0 && expanded < limit) {
    const current = open.pop()!;
    if (closed.has(current.key)) {
      continue;
    }
    if (current.key === goalKey) {
      const states: number[][] = [];
      let cursor: string | undefined = goalKey;
      while (cursor !== undefined) {
        const b = boardMap.get(cursor);
        if (b) {
          states.push(b);
        }
        cursor = parentMap.get(cursor);
      }
      states.reverse();
      return {
        solved: true,
        states,
        moves: Math.max(0, states.length - 1),
        expanded,
      };
    }

    closed.add(current.key);
    expanded += 1;

    for (const neighbor of getEightPuzzleNeighbors(current.board)) {
      const nextKey = neighbor.board.join(',');
      if (closed.has(nextKey)) {
        continue;
      }
      const nextG = current.g + 1;
      const prevG = bestG.get(nextKey);
      if (prevG !== undefined && nextG >= prevG) {
        continue;
      }
      const evalNext = evaluateEightPuzzle(neighbor.board);
      const nextH =
        heuristic === 'misplaced' ? evalNext.misplaced : evalNext.manhattan;
      bestG.set(nextKey, nextG);
      parentMap.set(nextKey, current.key);
      boardMap.set(nextKey, neighbor.board);
      open.push({
        board: neighbor.board,
        key: nextKey,
        g: nextG,
        h: nextH,
        f: nextG + nextH,
        seq: seq++,
      });
    }
  }

  return { solved: false, states: [startCopy], moves: 0, expanded };
}
