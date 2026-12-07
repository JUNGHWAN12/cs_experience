export type ParadigmAlgoPresetId = 'backtracking-bnb' | 'greedy-vs-dp';

export type BacktrackingProblem = 'n-queens' | 'knapsack-bnb';
export type NQueensFindMode = 'first' | 'all';

export interface BacktrackingBnbParams {
  problem: BacktrackingProblem;
  n: number;
  capacity: number;
  findMode: NQueensFindMode;
}

export type GreedyDpProblem = 'coin-change' | 'knapsack-dp';
export type CoinSetId = 'counterexample' | 'canonical';

export interface GreedyVsDpParams {
  problem: GreedyDpProblem;
  amount: number;
  coinSet: CoinSetId;
  capacity: number;
}

export const N_QUEENS_MIN = 4;
export const N_QUEENS_MAX = 6;
export const N_QUEENS_DEFAULT = 4;
export const N_QUEENS_MAX_STEPS = 220;

export const KNAPSACK_CAP_MIN = 4;
export const KNAPSACK_CAP_MAX = 12;
export const KNAPSACK_CAP_DEFAULT = 7;

export const COIN_AMOUNT_MIN = 1;
export const COIN_AMOUNT_MAX = 18;
export const COIN_AMOUNT_DEFAULT = 8;

export interface KnapsackItem {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly weight: number;
  readonly value: number;
  readonly ratio: number;
}

/**
 * 5개 물건 (가치 밀도 v/w 내림차순 정렬).
 * 용량 4, 6, 7에서 0/1 탐욕 선택 반례가 발생하며, 기본 용량 7에서
 * 탐욕(A+B = 27) 대 최적(B+C = 31) 격차가 뚜렷하게 나타난다.
 */
export const KNAPSACK_ITEMS: readonly KnapsackItem[] = [
  { id: 'A', name: 'A', label: '응급 키트', weight: 2, value: 12, ratio: 6 },
  { id: 'B', name: 'B', label: '보조 배터리', weight: 3, value: 15, ratio: 5 },
  { id: 'C', name: 'C', label: '식수 팩', weight: 4, value: 16, ratio: 4 },
  { id: 'D', name: 'D', label: '침낭', weight: 5, value: 15, ratio: 3 },
  { id: 'E', name: 'E', label: '랜턴', weight: 3, value: 6, ratio: 2 },
];

export interface CoinSetMeta {
  readonly id: CoinSetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly coins: readonly number[];
  readonly note: string;
}

export const COIN_SETS: Record<CoinSetId, CoinSetMeta> = {
  counterexample: {
    id: 'counterexample',
    label: '반례 동전 [1, 4, 6]',
    shortLabel: '[1, 4, 6]',
    coins: [1, 4, 6],
    note: '배수 관계가 아니므로 8원·9원 등에서 큰 동전 우선(탐욕) 선택이 최적을 놓칩니다.',
  },
  canonical: {
    id: 'canonical',
    label: '표준 동전 [1, 5, 10]',
    shortLabel: '[1, 5, 10]',
    coins: [1, 5, 10],
    note: '각 큰 동전이 작은 동전의 배수 구조여서 탐욕법과 DP가 항상 같은 개수를 찾습니다.',
  },
};

export interface ParadigmComparisonRow {
  readonly method: string;
  readonly searchGoal: string;
  readonly pruningRule: string;
  readonly order: string;
  readonly example: string;
}

export const SEARCH_COMPARISON_ROWS: readonly ParadigmComparisonRow[] = [
  {
    method: '전체 탐색 (무차별)',
    searchGoal: '모든 해 / 최적해',
    pruningRule: '없음 (상태 공간 전부 검사)',
    order: '순차 / DFS / BFS',
    example: 'nⁿ 배치, 2ᵏ 부분집합',
  },
  {
    method: '백트래킹',
    searchGoal: '제약 충족 해 (가능성)',
    pruningRule: '제약 조건 위반 시 즉시 배제',
    order: '깊이 우선 탐색 (DFS)',
    example: 'N-퀸, 스도쿠, 미로 찾기',
  },
  {
    method: '분기한정법 (B&B)',
    searchGoal: '목적함수 최적해',
    pruningRule: '제약 위반 + 상한/하한(ub ≤ best) 배제',
    order: '최상 우선 (상한 높은 노드 우선)',
    example: '0/1 배낭, 외판원(TSP)',
  },
];

export interface DpConceptComparisonRow {
  readonly aspect: string;
  readonly left: string;
  readonly right: string;
}

export const MEMO_VS_TAB_ROWS: readonly DpConceptComparisonRow[] = [
  {
    aspect: '계산 방향',
    left: '하향식 (Top-Down · 재귀)',
    right: '상향식 (Bottom-Up · 반복문)',
  },
  {
    aspect: '저장 방식',
    left: '필요한 부분 문제만 캐시에 기록',
    right: '작은 문제부터 테이블 전체를 순서대로 채움',
  },
  {
    aspect: '장점 / 유의점',
    left: '점화식 그대로 작성 · 호출 스택 깊이 주의',
    right: '스택 오버플로 없음 · 계산 순서 설계 필요',
  },
];

export const DP_VS_DC_ROWS: readonly DpConceptComparisonRow[] = [
  {
    aspect: '부분 문제 관계',
    left: '중복 부분 문제 (같은 상태를 여러 번 참조)',
    right: '독립 부분 문제 (서로 겹치지 않음)',
  },
  {
    aspect: '결과 재사용',
    left: '메모/테이블에 저장해 중복 계산 제거',
    right: '저장 없이 분할 → 정복 → 결합',
  },
  {
    aspect: '대표 알고리즘',
    left: '거스름돈, 0/1 배낭, 피보나치, 최단 경로',
    right: '병합 정렬, 퀵 정렬, 이진 탐색',
  },
];

// ---------------------------------------------------------------------------
// Prototype-safe parameter parsing
// ---------------------------------------------------------------------------

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOwn(
  raw: Record<string, unknown>,
  key: string,
): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function parseBacktrackingBnbParams(
  raw: unknown,
): BacktrackingBnbParams {
  if (!isPlainRecord(raw)) {
    return {
      problem: 'n-queens',
      n: N_QUEENS_DEFAULT,
      capacity: KNAPSACK_CAP_DEFAULT,
      findMode: 'first',
    };
  }
  const rawProblem = readOwn(raw, 'problem');
  const problem: BacktrackingProblem =
    rawProblem === 'knapsack-bnb' ? 'knapsack-bnb' : 'n-queens';
  const rawMode = readOwn(raw, 'findMode');
  const findMode: NQueensFindMode = rawMode === 'all' ? 'all' : 'first';

  return {
    problem,
    n: clampInt(readOwn(raw, 'n'), N_QUEENS_MIN, N_QUEENS_MAX, N_QUEENS_DEFAULT),
    capacity: clampInt(
      readOwn(raw, 'capacity'),
      KNAPSACK_CAP_MIN,
      KNAPSACK_CAP_MAX,
      KNAPSACK_CAP_DEFAULT,
    ),
    findMode,
  };
}

export function parseGreedyVsDpParams(raw: unknown): GreedyVsDpParams {
  if (!isPlainRecord(raw)) {
    return {
      problem: 'coin-change',
      amount: COIN_AMOUNT_DEFAULT,
      coinSet: 'counterexample',
      capacity: KNAPSACK_CAP_DEFAULT,
    };
  }
  const rawProblem = readOwn(raw, 'problem');
  const problem: GreedyDpProblem =
    rawProblem === 'knapsack-dp' ? 'knapsack-dp' : 'coin-change';
  const rawCoinSet = readOwn(raw, 'coinSet');
  const coinSet: CoinSetId =
    rawCoinSet === 'canonical' ? 'canonical' : 'counterexample';

  return {
    problem,
    amount: clampInt(
      readOwn(raw, 'amount'),
      COIN_AMOUNT_MIN,
      COIN_AMOUNT_MAX,
      COIN_AMOUNT_DEFAULT,
    ),
    coinSet,
    capacity: clampInt(
      readOwn(raw, 'capacity'),
      KNAPSACK_CAP_MIN,
      KNAPSACK_CAP_MAX,
      KNAPSACK_CAP_DEFAULT,
    ),
  };
}

// ---------------------------------------------------------------------------
// 1A. N-Queens Backtracking
// ---------------------------------------------------------------------------

export type NQueensAction =
  | 'try'
  | 'conflict'
  | 'place'
  | 'backtrack'
  | 'solution'
  | 'done';

export interface NQueensStep {
  readonly stepIndex: number;
  readonly board: readonly number[];
  readonly tryRow: number | null;
  readonly tryCol: number | null;
  readonly action: NQueensAction;
  readonly conflictCoords: readonly (readonly [number, number])[];
  readonly visitedNodes: number;
  readonly prunedNodes: number;
  readonly solutionsFound: number;
  readonly message: string;
}

export interface NQueensTraceResult {
  readonly n: number;
  readonly findMode: NQueensFindMode;
  readonly steps: readonly NQueensStep[];
  readonly firstSolution: readonly number[];
  readonly solutions: readonly (readonly number[])[];
  readonly totalSolutions: number;
  readonly visitedNodes: number;
  readonly prunedNodes: number;
  readonly bruteForceStates: number;
  readonly permutationStates: number;
  readonly reductionPercent: number;
  readonly truncated: boolean;
}

function factorial(n: number): number {
  let result = 1;
  for (let i = 2; i <= n; i += 1) {
    result *= i;
  }
  return result;
}

export function findQueenConflicts(
  board: readonly number[],
  row: number,
  col: number,
): [number, number][] {
  const conflicts: [number, number][] = [];
  for (let r = 0; r < row; r += 1) {
    const c = board[r];
    if (c < 0) {
      continue;
    }
    if (c === col || Math.abs(r - row) === Math.abs(c - col)) {
      conflicts.push([r, c]);
    }
  }
  return conflicts;
}

export function isValidNQueensSolution(board: readonly number[]): boolean {
  const n = board.length;
  if (n === 0) {
    return false;
  }
  for (let r = 0; r < n; r += 1) {
    const c = board[r];
    if (!Number.isInteger(c) || c < 0 || c >= n) {
      return false;
    }
    if (findQueenConflicts(board, r, c).length > 0) {
      return false;
    }
  }
  return true;
}

function countAllNQueensSolutions(n: number): number[][] {
  const results: number[][] = [];
  const board = Array.from({ length: n }, () => -1);

  const dfs = (row: number) => {
    if (row === n) {
      results.push([...board]);
      return;
    }
    for (let col = 0; col < n; col += 1) {
      if (findQueenConflicts(board, row, col).length === 0) {
        board[row] = col;
        dfs(row + 1);
        board[row] = -1;
      }
    }
  };

  dfs(0);
  return results;
}

export function traceNQueens(
  rawN: number,
  findMode: NQueensFindMode = 'first',
): NQueensTraceResult {
  const n = clampInt(rawN, N_QUEENS_MIN, N_QUEENS_MAX, N_QUEENS_DEFAULT);
  const allSolutions = countAllNQueensSolutions(n);
  const bruteForceStates = Math.pow(n, n);
  const permutationStates = factorial(n);

  const steps: NQueensStep[] = [];
  const board = Array.from({ length: n }, () => -1);
  const foundSolutions: number[][] = [];

  let visitedNodes = 0;
  let prunedNodes = 0;
  let truncated = false;
  let stopSearch = false;

  // Reserve 1 slot for the final 'done' step (and 1 for 'solution' when truncated).
  const recordLimit = N_QUEENS_MAX_STEPS - 2;

  const pushStep = (entry: Omit<NQueensStep, 'stepIndex'>) => {
    if (steps.length < recordLimit) {
      steps.push({ ...entry, stepIndex: steps.length });
    } else {
      truncated = true;
    }
  };

  pushStep({
    board: [...board],
    tryRow: 0,
    tryCol: 0,
    action: 'try',
    conflictCoords: [],
    visitedNodes: 0,
    prunedNodes: 0,
    solutionsFound: 0,
    message: `${n}×${n} 체스판에서 상태 공간 탐색을 시작합니다. 1행 1열(0, 0)부터 후보를 생성합니다.`,
  });

  const dfs = (row: number) => {
    if (stopSearch) {
      return;
    }
    if (row === n) {
      const snapshot = [...board];
      foundSolutions.push(snapshot);
      pushStep({
        board: snapshot,
        tryRow: null,
        tryCol: null,
        action: 'solution',
        conflictCoords: [],
        visitedNodes,
        prunedNodes,
        solutionsFound: foundSolutions.length,
        message: `해 #${foundSolutions.length} 발견! 열 배치 [${snapshot.map((c) => c + 1).join(', ')}] — 모든 퀸이 서로 공격하지 않습니다.`,
      });
      if (findMode === 'first') {
        stopSearch = true;
      }
      return;
    }

    for (let col = 0; col < n; col += 1) {
      if (stopSearch) {
        return;
      }
      visitedNodes += 1;
      const conflicts = findQueenConflicts(board, row, col);

      if (conflicts.length > 0) {
        prunedNodes += 1;
        const reasons = new Set<string>();
        for (const [cr, cc] of conflicts) {
          reasons.add(cc === col ? '같은 열' : '대각선');
          void cr;
        }
        pushStep({
          board: [...board],
          tryRow: row,
          tryCol: col,
          action: 'conflict',
          conflictCoords: conflicts,
          visitedNodes,
          prunedNodes,
          solutionsFound: foundSolutions.length,
          message: `(${row + 1}행, ${col + 1}열) 충돌 [${Array.from(reasons).join(' · ')}] → 하위 상태 공간을 가지치기합니다.`,
        });
        continue;
      }

      board[row] = col;
      pushStep({
        board: [...board],
        tryRow: row,
        tryCol: col,
        action: 'place',
        conflictCoords: [],
        visitedNodes,
        prunedNodes,
        solutionsFound: foundSolutions.length,
        message: `(${row + 1}행, ${col + 1}열)에 퀸을 배치했습니다. ${row + 1 < n ? `${row + 2}행으로 이동합니다.` : '모든 행 배치를 마쳤습니다.'}`,
      });

      dfs(row + 1);
      if (stopSearch) {
        return;
      }

      board[row] = -1;
      pushStep({
        board: [...board],
        tryRow: row,
        tryCol: col,
        action: 'backtrack',
        conflictCoords: [],
        visitedNodes,
        prunedNodes,
        solutionsFound: foundSolutions.length,
        message: `(${row + 1}행, ${col + 1}열)에서 더 진행할 해가 없어 되돌아갑니다(백트래킹).`,
      });
    }
  };

  dfs(0);

  const firstSolution = foundSolutions[0] ?? allSolutions[0] ?? [];
  const lastRecordedSolution =
    foundSolutions[foundSolutions.length - 1] ?? firstSolution;

  if (truncated && steps[steps.length - 1]?.action !== 'solution') {
    steps.push({
      stepIndex: steps.length,
      board: [...lastRecordedSolution],
      tryRow: null,
      tryCol: null,
      action: 'solution',
      conflictCoords: [],
      visitedNodes,
      prunedNodes,
      solutionsFound: foundSolutions.length,
      message: `재생 상한(${N_QUEENS_MAX_STEPS}단계)으로 중간 과정을 요약했습니다. 해 [${lastRecordedSolution.map((c) => c + 1).join(', ')}]를 포함해 총 ${foundSolutions.length}개를 확인했습니다.`,
    });
  }

  const modeSummary =
    findMode === 'first'
      ? `첫 번째 해 [${firstSolution.map((c) => c + 1).join(', ')}] 탐색 완료 (전체 해 ${allSolutions.length}개 중 1개).`
      : `전체 해 ${allSolutions.length}개 탐색 완료.`;

  steps.push({
    stepIndex: steps.length,
    board: [...firstSolution],
    tryRow: null,
    tryCol: null,
    action: 'done',
    conflictCoords: [],
    visitedNodes,
    prunedNodes,
    solutionsFound: foundSolutions.length,
    message: `${modeSummary} 무차별 전체 탐색(${bruteForceStates.toLocaleString()}개) 대비 ${visitedNodes.toLocaleString()}개 후보만 검사하고 ${prunedNodes.toLocaleString()}개 가지를 배제했습니다.`,
  });

  const reductionPercent =
    bruteForceStates > 0
      ? Math.max(0, Math.round((1 - visitedNodes / bruteForceStates) * 1000) / 10)
      : 0;

  return {
    n,
    findMode,
    steps,
    firstSolution,
    solutions: foundSolutions,
    totalSolutions: allSolutions.length,
    visitedNodes,
    prunedNodes,
    bruteForceStates,
    permutationStates,
    reductionPercent,
    truncated,
  };
}

// ---------------------------------------------------------------------------
// 1B. 0/1 Knapsack Branch and Bound (Best-First with Fractional Upper Bound)
// ---------------------------------------------------------------------------

export type BnbNodeStatus =
  | 'active'
  | 'expanded'
  | 'pruned-weight'
  | 'pruned-bound'
  | 'best'
  | 'queued';

export type BnbDecision = 'root' | 'take' | 'skip';

export interface BnbTreeNode {
  readonly id: number;
  readonly parentId: number | null;
  readonly depth: number;
  readonly decision: BnbDecision;
  readonly itemName: string;
  readonly weight: number;
  readonly value: number;
  readonly upperBound: number;
  readonly status: BnbNodeStatus;
  readonly chosenItems: readonly string[];
  readonly x: number;
  readonly y: number;
}

export interface BnbStep {
  readonly stepIndex: number;
  readonly nodes: readonly BnbTreeNode[];
  readonly activeNodeId: number;
  readonly bestNodeId: number;
  readonly bestValue: number;
  readonly bestWeight: number;
  readonly bestItems: readonly string[];
  readonly visitedNodes: number;
  readonly prunedByWeight: number;
  readonly prunedByBound: number;
  readonly exhaustiveStates: number;
  readonly exhaustiveLeaves: number;
  readonly message: string;
}

export interface BnbTraceResult {
  readonly capacity: number;
  readonly items: readonly KnapsackItem[];
  readonly steps: readonly BnbStep[];
  readonly bestValue: number;
  readonly bestWeight: number;
  readonly bestItems: readonly string[];
  readonly visitedNodes: number;
  readonly prunedByWeight: number;
  readonly prunedByBound: number;
  readonly exhaustiveStates: number;
  readonly exhaustiveLeaves: number;
  readonly reductionPercent: number;
  readonly layout: { readonly width: number; readonly height: number };
}

/**
 * 분할 가능 배낭(Fractional Knapsack) 완화 해로 허용 가능한 상한(Upper Bound)을 계산한다.
 * items는 가치 밀도(v/w) 내림차순으로 정렬되어 있어야 한다.
 */
export function computeFractionalUpperBound(
  level: number,
  curWeight: number,
  curValue: number,
  capacity: number,
  items: readonly KnapsackItem[] = KNAPSACK_ITEMS,
): number {
  if (curWeight > capacity) {
    return 0;
  }
  let bound = curValue;
  let totalWeight = curWeight;

  for (let i = level; i < items.length; i += 1) {
    const item = items[i];
    if (totalWeight + item.weight <= capacity) {
      totalWeight += item.weight;
      bound += item.value;
    } else {
      const remaining = capacity - totalWeight;
      if (remaining > 0) {
        bound += (remaining * item.value) / item.weight;
      }
      break;
    }
  }
  return bound;
}

/**
 * 정수 교차 곱셈으로 fractionalUpperBound > bestValue 여부를 부동소수점 오차 없이 판정한다.
 */
function canBeatBestExact(
  level: number,
  curWeight: number,
  curValue: number,
  capacity: number,
  bestValue: number,
  items: readonly KnapsackItem[],
): boolean {
  if (curWeight > capacity) {
    return false;
  }
  let accValue = curValue;
  let totalWeight = curWeight;

  for (let i = level; i < items.length; i += 1) {
    const item = items[i];
    if (totalWeight + item.weight <= capacity) {
      totalWeight += item.weight;
      accValue += item.value;
    } else {
      const remaining = capacity - totalWeight;
      return (accValue - bestValue) * item.weight + remaining * item.value > 0;
    }
  }
  return accValue > bestValue;
}

interface RawBnbNode {
  id: number;
  parentId: number | null;
  depth: number;
  decision: BnbDecision;
  itemName: string;
  weight: number;
  value: number;
  upperBound: number;
  status: BnbNodeStatus;
  chosenItems: string[];
}

function layoutBnbTree(nodes: readonly RawBnbNode[]): {
  coords: Map<number, { x: number; y: number }>;
  width: number;
  height: number;
} {
  const childrenMap = new Map<number, number[]>();
  for (const node of nodes) {
    if (node.parentId !== null) {
      const list = childrenMap.get(node.parentId);
      if (list) {
        list.push(node.id);
      } else {
        childrenMap.set(node.parentId, [node.id]);
      }
    }
  }

  const nodeMap = new Map<number, RawBnbNode>();
  let maxDepth = 0;
  for (const node of nodes) {
    nodeMap.set(node.id, node);
    if (node.depth > maxDepth) {
      maxDepth = node.depth;
    }
  }

  const colGap = 112;
  const rowGap = 86;
  const padX = 64;
  const padY = 46;

  let leafCounter = 0;
  const xUnits = new Map<number, number>();

  const assignX = (id: number): number => {
    const kids = childrenMap.get(id) ?? [];
    if (kids.length === 0) {
      const unit = leafCounter;
      leafCounter += 1;
      xUnits.set(id, unit);
      return unit;
    }
    const kidXs = kids.map(assignX);
    const center = (kidXs[0] + kidXs[kidXs.length - 1]) / 2;
    xUnits.set(id, center);
    return center;
  };

  if (nodes.length > 0) {
    assignX(nodes[0].id);
  }

  const coords = new Map<number, { x: number; y: number }>();
  for (const node of nodes) {
    const ux = xUnits.get(node.id) ?? 0;
    coords.set(node.id, {
      x: padX + ux * colGap,
      y: padY + node.depth * rowGap,
    });
  }

  const width = Math.max(540, padX * 2 + Math.max(0, leafCounter - 1) * colGap);
  const height = Math.max(240, padY * 2 + maxDepth * rowGap + 24);
  return { coords, width, height };
}

export function formatBound(value: number): string {
  if (Math.abs(value - Math.round(value)) < 1e-9) {
    return String(Math.round(value));
  }
  return value.toFixed(1);
}

export function traceKnapsackBnb(
  rawCapacity: number,
  items: readonly KnapsackItem[] = KNAPSACK_ITEMS,
): BnbTraceResult {
  const capacity = clampInt(
    rawCapacity,
    KNAPSACK_CAP_MIN,
    KNAPSACK_CAP_MAX,
    KNAPSACK_CAP_DEFAULT,
  );
  const k = items.length;
  const exhaustiveStates = Math.pow(2, k + 1) - 1;
  const exhaustiveLeaves = Math.pow(2, k);

  const rawNodes: RawBnbNode[] = [];
  const rawSteps: Array<{
    snapshot: RawBnbNode[];
    activeNodeId: number;
    bestNodeId: number;
    bestValue: number;
    bestWeight: number;
    bestItems: string[];
    visitedNodes: number;
    prunedByWeight: number;
    prunedByBound: number;
    message: string;
  }> = [];

  const rootUb = computeFractionalUpperBound(0, 0, 0, capacity, items);
  const root: RawBnbNode = {
    id: 0,
    parentId: null,
    depth: 0,
    decision: 'root',
    itemName: '시작',
    weight: 0,
    value: 0,
    upperBound: rootUb,
    status: 'queued',
    chosenItems: [],
  };
  rawNodes.push(root);

  let bestNodeId = 0;
  let bestValue = 0;
  let bestWeight = 0;
  let bestItems: string[] = [];
  let visitedNodes = 1;
  let prunedByWeight = 0;
  let prunedByBound = 0;

  const queue: number[] = [0];

  const recordSnapshot = (activeNodeId: number, message: string) => {
    rawSteps.push({
      snapshot: rawNodes.map((n) => ({
        ...n,
        chosenItems: [...n.chosenItems],
      })),
      activeNodeId,
      bestNodeId,
      bestValue,
      bestWeight,
      bestItems: [...bestItems],
      visitedNodes,
      prunedByWeight,
      prunedByBound,
      message,
    });
  };

  recordSnapshot(
    0,
    `루트 노드 시작 (용량 W=${capacity}). 분할 배낭 상한 ub=${formatBound(rootUb)}으로 최상 우선 탐색을 시작합니다.`,
  );

  const popBest = (): RawBnbNode | undefined => {
    if (queue.length === 0) {
      return undefined;
    }
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i += 1) {
      const cand = rawNodes[queue[i]];
      const cur = rawNodes[queue[bestIdx]];
      if (
        cand.upperBound > cur.upperBound + 1e-9 ||
        (Math.abs(cand.upperBound - cur.upperBound) <= 1e-9 &&
          (cand.value > cur.value ||
            (cand.value === cur.value && cand.id < cur.id)))
      ) {
        bestIdx = i;
      }
    }
    const [nodeId] = queue.splice(bestIdx, 1);
    return rawNodes[nodeId];
  };

  while (queue.length > 0) {
    const current = popBest();
    if (!current) {
      break;
    }

    if (
      !canBeatBestExact(
        current.depth,
        current.weight,
        current.value,
        capacity,
        bestValue,
        items,
      )
    ) {
      current.status = current.id === bestNodeId ? 'best' : 'pruned-bound';
      if (current.id !== bestNodeId) {
        prunedByBound += 1;
        recordSnapshot(
          current.id,
          `노드 #${current.id} (ub=${formatBound(current.upperBound)}) ≤ 현재 최적값 best=${bestValue} → 상한 가지치기로 배제합니다.`,
        );
      }
      continue;
    }

    if (current.depth >= k) {
      current.status = current.id === bestNodeId ? 'best' : 'expanded';
      continue;
    }

    current.status = 'active';
    const item = items[current.depth];
    const nextDepth = current.depth + 1;

    // 1) Take branch
    const takeWeight = current.weight + item.weight;
    const takeValue = current.value + item.value;
    const takeChosen = [...current.chosenItems, item.name];
    const takeId = rawNodes.length;
    visitedNodes += 1;

    let takeMsg = '';
    if (takeWeight > capacity) {
      prunedByWeight += 1;
      rawNodes.push({
        id: takeId,
        parentId: current.id,
        depth: nextDepth,
        decision: 'take',
        itemName: item.name,
        weight: takeWeight,
        value: takeValue,
        upperBound: 0,
        status: 'pruned-weight',
        chosenItems: takeChosen,
      });
      takeMsg = `${item.name} 담기 → 무게 ${takeWeight} > ${capacity} (초과 배제)`;
    } else {
      const takeUb = computeFractionalUpperBound(
        nextDepth,
        takeWeight,
        takeValue,
        capacity,
        items,
      );
      let updatedBest = false;
      if (takeValue > bestValue) {
        if (rawNodes[bestNodeId].status === 'best') {
          rawNodes[bestNodeId].status = queue.includes(bestNodeId)
            ? 'queued'
            : 'expanded';
        }
        bestNodeId = takeId;
        bestValue = takeValue;
        bestWeight = takeWeight;
        bestItems = takeChosen;
        updatedBest = true;
      }

      const promising =
        nextDepth < k &&
        canBeatBestExact(
          nextDepth,
          takeWeight,
          takeValue,
          capacity,
          bestValue,
          items,
        );

      const status: BnbNodeStatus = updatedBest
        ? 'best'
        : promising
          ? 'queued'
          : nextDepth < k
            ? 'pruned-bound'
            : 'expanded';

      if (status === 'pruned-bound') {
        prunedByBound += 1;
      } else if (promising) {
        queue.push(takeId);
      }

      rawNodes.push({
        id: takeId,
        parentId: current.id,
        depth: nextDepth,
        decision: 'take',
        itemName: item.name,
        weight: takeWeight,
        value: takeValue,
        upperBound: takeUb,
        status,
        chosenItems: takeChosen,
      });

      takeMsg = updatedBest
        ? `${item.name} 담기 → 새 최적값 best=${bestValue} (${takeChosen.join('+')}, ub=${formatBound(takeUb)})`
        : status === 'pruned-bound'
          ? `${item.name} 담기 → ub=${formatBound(takeUb)} ≤ best(${bestValue}) 배제`
          : `${item.name} 담기 → w=${takeWeight}, v=${takeValue}, ub=${formatBound(takeUb)}`;
    }

    // 2) Skip branch
    const skipId = rawNodes.length;
    visitedNodes += 1;
    const skipUb = computeFractionalUpperBound(
      nextDepth,
      current.weight,
      current.value,
      capacity,
      items,
    );
    const skipPromising =
      nextDepth < k &&
      canBeatBestExact(
        nextDepth,
        current.weight,
        current.value,
        capacity,
        bestValue,
        items,
      );

    const skipStatus: BnbNodeStatus = skipPromising
      ? 'queued'
      : nextDepth < k
        ? 'pruned-bound'
        : 'expanded';

    if (skipStatus === 'pruned-bound') {
      prunedByBound += 1;
    } else if (skipPromising) {
      queue.push(skipId);
    }

    rawNodes.push({
      id: skipId,
      parentId: current.id,
      depth: nextDepth,
      decision: 'skip',
      itemName: item.name,
      weight: current.weight,
      value: current.value,
      upperBound: skipUb,
      status: skipStatus,
      chosenItems: [...current.chosenItems],
    });

    const skipMsg =
      skipStatus === 'pruned-bound'
        ? `${item.name} 제외 → ub=${formatBound(skipUb)} ≤ best(${bestValue}) 배제`
        : `${item.name} 제외 → w=${current.weight}, v=${current.value}, ub=${formatBound(skipUb)}`;

    recordSnapshot(
      current.id,
      `노드 #${current.id} 확장 [물건 ${item.name}(w=${item.weight}, v=${item.value})]: ${takeMsg} / ${skipMsg}.`,
    );

    current.status = current.id === bestNodeId ? 'best' : 'expanded';
  }

  // Ensure the final winning node is clearly highlighted as 'best'
  if (rawNodes[bestNodeId]) {
    rawNodes[bestNodeId].status = 'best';
  }

  recordSnapshot(
    bestNodeId,
    `탐색 완료! 최적 조합 [${bestItems.length > 0 ? bestItems.join(' + ') : '없음'}] (무게 ${bestWeight}/${capacity}, 가치 ${bestValue}). 전체 ${exhaustiveStates}개 노드 중 ${visitedNodes}개만 생성하고 ${prunedByWeight + prunedByBound}개 가지를 배제했습니다.`,
  );

  const layout = layoutBnbTree(rawNodes);
  const steps: BnbStep[] = rawSteps.map((s, stepIndex) => ({
    stepIndex,
    nodes: s.snapshot.map((node) => {
      const pos = layout.coords.get(node.id) ?? { x: 60, y: 46 };
      return {
        ...node,
        x: pos.x,
        y: pos.y,
      };
    }),
    activeNodeId: s.activeNodeId,
    bestNodeId: s.bestNodeId,
    bestValue: s.bestValue,
    bestWeight: s.bestWeight,
    bestItems: s.bestItems,
    visitedNodes: s.visitedNodes,
    prunedByWeight: s.prunedByWeight,
    prunedByBound: s.prunedByBound,
    exhaustiveStates,
    exhaustiveLeaves,
    message: s.message,
  }));

  const reductionPercent =
    exhaustiveStates > 0
      ? Math.max(
          0,
          Math.round((1 - visitedNodes / exhaustiveStates) * 1000) / 10,
        )
      : 0;

  return {
    capacity,
    items,
    steps,
    bestValue,
    bestWeight,
    bestItems,
    visitedNodes,
    prunedByWeight,
    prunedByBound,
    exhaustiveStates,
    exhaustiveLeaves,
    reductionPercent,
    layout: { width: layout.width, height: layout.height },
  };
}

// ---------------------------------------------------------------------------
// 2A. Coin Change: Greedy vs 1D DP Tabulation
// ---------------------------------------------------------------------------

export interface CoinChangeSolution {
  readonly possible: boolean;
  readonly coins: readonly number[];
  readonly count: number | null;
}

export type CoinDpAction = 'init' | 'compare' | 'update' | 'done';

export interface CoinDpStep {
  readonly stepIndex: number;
  readonly action: CoinDpAction;
  readonly dp: readonly (number | null)[];
  readonly choice: readonly (number | null)[];
  readonly activeAmount: number | null;
  readonly candidateCoin: number | null;
  readonly sourceAmount: number | null;
  readonly candidateValue: number | null;
  readonly improved: boolean;
  readonly backtrackCells: readonly number[];
  readonly formula: string;
  readonly message: string;
}

export interface CoinChangeTraceResult {
  readonly amount: number;
  readonly coinSet: CoinSetId;
  readonly coins: readonly number[];
  readonly greedy: CoinChangeSolution;
  readonly dpOptimal: CoinChangeSolution;
  readonly isGreedyOptimal: boolean;
  readonly steps: readonly CoinDpStep[];
}

export function solveCoinChangeGreedy(
  amount: number,
  coins: readonly number[],
): CoinChangeSolution {
  const safeAmount = Math.max(0, Math.floor(amount));
  const desc = [...coins]
    .filter((c) => Number.isInteger(c) && c > 0)
    .sort((a, b) => b - a);
  const picked: number[] = [];
  let remaining = safeAmount;

  for (const coin of desc) {
    while (remaining >= coin) {
      picked.push(coin);
      remaining -= coin;
    }
  }

  if (remaining !== 0) {
    return { possible: false, coins: [], count: null };
  }
  return { possible: true, coins: picked, count: picked.length };
}

export function solveCoinChangeDp(
  amount: number,
  coins: readonly number[],
): {
  solution: CoinChangeSolution;
  dp: (number | null)[];
  choice: (number | null)[];
  backtrackCells: number[];
} {
  const safeAmount = Math.max(0, Math.floor(amount));
  const asc = [...coins]
    .filter((c) => Number.isInteger(c) && c > 0)
    .sort((a, b) => a - b);

  const dpRaw = Array.from({ length: safeAmount + 1 }, () =>
    Number.POSITIVE_INFINITY,
  );
  const choice: (number | null)[] = Array.from(
    { length: safeAmount + 1 },
    () => null,
  );
  dpRaw[0] = 0;

  for (let a = 1; a <= safeAmount; a += 1) {
    for (const coin of asc) {
      if (coin <= a && Number.isFinite(dpRaw[a - coin])) {
        const cand = dpRaw[a - coin] + 1;
        if (cand < dpRaw[a]) {
          dpRaw[a] = cand;
          choice[a] = coin;
        }
      }
    }
  }

  const dp = dpRaw.map((v) => (Number.isFinite(v) ? v : null));
  if (!Number.isFinite(dpRaw[safeAmount])) {
    return {
      solution: { possible: false, coins: [], count: null },
      dp,
      choice,
      backtrackCells: [],
    };
  }

  const picked: number[] = [];
  const backtrackCells: number[] = [safeAmount];
  let cur = safeAmount;
  while (cur > 0) {
    const used = choice[cur];
    if (used === null || used <= 0) {
      break;
    }
    picked.push(used);
    cur -= used;
    backtrackCells.push(cur);
  }
  picked.sort((a, b) => b - a);

  return {
    solution: { possible: true, coins: picked, count: picked.length },
    dp,
    choice,
    backtrackCells,
  };
}

export function traceCoinChangeComparison(
  rawAmount: number,
  coinSet: CoinSetId = 'counterexample',
): CoinChangeTraceResult {
  const amount = clampInt(
    rawAmount,
    COIN_AMOUNT_MIN,
    COIN_AMOUNT_MAX,
    COIN_AMOUNT_DEFAULT,
  );
  const meta = COIN_SETS[coinSet] ?? COIN_SETS.counterexample;
  const coins = [...meta.coins].sort((a, b) => a - b);

  const greedy = solveCoinChangeGreedy(amount, coins);
  const dpFinal = solveCoinChangeDp(amount, coins);

  const dpRaw = Array.from({ length: amount + 1 }, () =>
    Number.POSITIVE_INFINITY,
  );
  const choice: (number | null)[] = Array.from(
    { length: amount + 1 },
    () => null,
  );
  dpRaw[0] = 0;

  const snapshotDp = () => dpRaw.map((v) => (Number.isFinite(v) ? v : null));
  const steps: CoinDpStep[] = [];

  steps.push({
    stepIndex: 0,
    action: 'init',
    dp: snapshotDp(),
    choice: [...choice],
    activeAmount: 0,
    candidateCoin: null,
    sourceAmount: null,
    candidateValue: 0,
    improved: false,
    backtrackCells: [],
    formula: 'dp[0] = 0, 나머지 dp[a] = ∞ (불가)',
    message: `기저 조건 초기화: 0원을 만드는 최소 동전 수는 0개입니다. 1원부터 ${amount}원까지 타뷸레이션으로 채웁니다.`,
  });

  for (let a = 1; a <= amount; a += 1) {
    const applicable = coins.filter((c) => c <= a);
    for (const coin of applicable) {
      const prev = dpRaw[a - coin];
      const cand = Number.isFinite(prev) ? prev + 1 : Number.POSITIVE_INFINITY;
      const before = dpRaw[a];
      const improved = cand < before;
      if (improved) {
        dpRaw[a] = cand;
        choice[a] = coin;
      }

      const beforeText = Number.isFinite(before) ? String(before) : '∞';
      const candText = Number.isFinite(cand) ? String(cand) : '불가';
      const prevText = Number.isFinite(prev) ? String(prev) : '∞';

      steps.push({
        stepIndex: steps.length,
        action: improved ? 'update' : 'compare',
        dp: snapshotDp(),
        choice: [...choice],
        activeAmount: a,
        candidateCoin: coin,
        sourceAmount: a - coin,
        candidateValue: Number.isFinite(cand) ? cand : null,
        improved,
        backtrackCells: [],
        formula: `dp[${a}] = min(${beforeText}, dp[${a - coin}](${prevText}) + 1) → ${Number.isFinite(dpRaw[a]) ? dpRaw[a] : '불가'}`,
        message: improved
          ? `${a}원: ${coin}원 동전 사용 시 dp[${a - coin}]+1 = ${candText}개 (기존 ${beforeText}) → 최솟값 갱신!`
          : `${a}원: ${coin}원 동전 후보는 ${candText}개로 기존 dp[${a}]=${beforeText}보다 좋지 않아 유지합니다.`,
      });
    }
  }

  const isGreedyOptimal =
    greedy.possible === dpFinal.solution.possible &&
    greedy.count === dpFinal.solution.count;

  const doneMsg = !dpFinal.solution.possible
    ? `${amount}원은 주어진 동전 [${coins.join(', ')}]으로 거슬러 줄 수 없습니다(불가).`
    : isGreedyOptimal
      ? `완료! 탐욕(${greedy.coins.join('+')} = ${greedy.count}개)과 DP(${dpFinal.solution.coins.join('+')} = ${dpFinal.solution.count}개)가 동일하게 최적입니다.`
      : `탐욕 반례 확인! 탐욕은 ${greedy.coins.join('+')} (${greedy.count}개)을 선택했지만, DP는 ${dpFinal.solution.coins.join('+')} (${dpFinal.solution.count}개)으로 최적해를 찾았습니다.`;

  steps.push({
    stepIndex: steps.length,
    action: 'done',
    dp: dpFinal.dp,
    choice: dpFinal.choice,
    activeAmount: amount,
    candidateCoin: null,
    sourceAmount: null,
    candidateValue: dpFinal.solution.count,
    improved: false,
    backtrackCells: dpFinal.backtrackCells,
    formula: dpFinal.solution.possible
      ? `역추적 경로: ${dpFinal.backtrackCells.join(' → ')} (총 ${dpFinal.solution.count}개)`
      : `dp[${amount}] = 불가`,
    message: doneMsg,
  });

  return {
    amount,
    coinSet: meta.id,
    coins,
    greedy,
    dpOptimal: dpFinal.solution,
    isGreedyOptimal,
    steps,
  };
}

// ---------------------------------------------------------------------------
// 2B. 0/1 Knapsack: Greedy (by v/w) vs 2D DP Tabulation
// ---------------------------------------------------------------------------

export type KnapsackDpDecision = 'init' | 'skip-heavy' | 'skip' | 'take' | 'done';

export interface KnapsackDpStep {
  readonly stepIndex: number;
  readonly decision: KnapsackDpDecision;
  readonly table: readonly (readonly (number | null)[])[];
  readonly activeCell: readonly [number, number] | null;
  readonly skipSource: readonly [number, number] | null;
  readonly takeSource: readonly [number, number] | null;
  readonly skipValue: number | null;
  readonly takeValue: number | null;
  readonly backtrackPath: readonly (readonly [number, number])[];
  readonly formula: string;
  readonly message: string;
}

export interface KnapsackDpTraceResult {
  readonly capacity: number;
  readonly items: readonly KnapsackItem[];
  readonly greedyItems: readonly string[];
  readonly greedyWeight: number;
  readonly greedyValue: number;
  readonly fractionalValue: number;
  readonly dpItems: readonly string[];
  readonly dpWeight: number;
  readonly dpValue: number;
  readonly isGreedyOptimal: boolean;
  readonly steps: readonly KnapsackDpStep[];
}

export function traceKnapsackDpComparison(
  rawCapacity: number,
  items: readonly KnapsackItem[] = KNAPSACK_ITEMS,
): KnapsackDpTraceResult {
  const capacity = clampInt(
    rawCapacity,
    KNAPSACK_CAP_MIN,
    KNAPSACK_CAP_MAX,
    KNAPSACK_CAP_DEFAULT,
  );
  const k = items.length;

  // Greedy 0/1 by descending v/w ratio
  const sorted = [...items].sort((a, b) => b.value / b.weight - a.value / a.weight);
  const greedyItems: string[] = [];
  let greedyWeight = 0;
  let greedyValue = 0;
  for (const item of sorted) {
    if (greedyWeight + item.weight <= capacity) {
      greedyItems.push(item.name);
      greedyWeight += item.weight;
      greedyValue += item.value;
    }
  }
  const fractionalValue = computeFractionalUpperBound(0, 0, 0, capacity, sorted);

  // 2D DP table (k+1) x (capacity+1)
  const displayTable: (number | null)[][] = Array.from({ length: k + 1 }, (_, i) =>
    Array.from({ length: capacity + 1 }, () => (i === 0 ? 0 : null)),
  );
  const dp: number[][] = Array.from({ length: k + 1 }, () =>
    Array.from({ length: capacity + 1 }, () => 0),
  );

  const cloneTable = () => displayTable.map((row) => [...row]);
  const steps: KnapsackDpStep[] = [];

  steps.push({
    stepIndex: 0,
    decision: 'init',
    table: cloneTable(),
    activeCell: null,
    skipSource: null,
    takeSource: null,
    skipValue: null,
    takeValue: null,
    backtrackPath: [],
    formula: 'dp[0][w] = 0 (물건 0개일 때 모든 용량에서 가치 0)',
    message: `2차원 DP 테이블 초기화 완료 (${k}개 물건, 최대 용량 W=${capacity}). 각 칸에서 '제외'와 '담기' 중 큰 가치를 기록합니다.`,
  });

  for (let i = 1; i <= k; i += 1) {
    const item = items[i - 1];
    for (let w = 0; w <= capacity; w += 1) {
      const skipVal = dp[i - 1][w];
      if (w < item.weight) {
        dp[i][w] = skipVal;
        displayTable[i][w] = skipVal;
        steps.push({
          stepIndex: steps.length,
          decision: 'skip-heavy',
          table: cloneTable(),
          activeCell: [i, w],
          skipSource: [i - 1, w],
          takeSource: null,
          skipValue: skipVal,
          takeValue: null,
          backtrackPath: [],
          formula: `dp[${i}][${w}] = dp[${i - 1}][${w}] = ${skipVal} (w=${w} < ${item.weight})`,
          message: `물건 ${item.name}(w=${item.weight}, v=${item.value}), 용량 ${w}: 배낭에 넣을 수 없어 위 칸 dp[${i - 1}][${w}]=${skipVal}을 그대로 가져옵니다.`,
        });
      } else {
        const takeVal = item.value + dp[i - 1][w - item.weight];
        const pick = takeVal > skipVal;
        dp[i][w] = pick ? takeVal : skipVal;
        displayTable[i][w] = dp[i][w];
        steps.push({
          stepIndex: steps.length,
          decision: pick ? 'take' : 'skip',
          table: cloneTable(),
          activeCell: [i, w],
          skipSource: [i - 1, w],
          takeSource: [i - 1, w - item.weight],
          skipValue: skipVal,
          takeValue: takeVal,
          backtrackPath: [],
          formula: `dp[${i}][${w}] = max(제외 ${skipVal}, 담기 ${item.value}+dp[${i - 1}][${w - item.weight}]=${takeVal}) = ${dp[i][w]}`,
          message: pick
            ? `물건 ${item.name}, 용량 ${w}: 담기(${takeVal}) > 제외(${skipVal}) → ${item.name}을 담아 ${takeVal} 기록!`
            : `물건 ${item.name}, 용량 ${w}: 제외(${skipVal}) ≥ 담기(${takeVal}) → 기존 값 ${skipVal} 유지.`,
        });
      }
    }
  }

  // Backtrack optimal chosen items
  const dpItems: string[] = [];
  const backtrackPath: [number, number][] = [];
  let remW = capacity;
  for (let i = k; i >= 1; i -= 1) {
    backtrackPath.push([i, remW]);
    if (dp[i][remW] !== dp[i - 1][remW]) {
      const item = items[i - 1];
      dpItems.push(item.name);
      remW -= item.weight;
    }
  }
  backtrackPath.push([0, remW]);
  dpItems.reverse();
  backtrackPath.reverse();

  const dpValue = dp[k][capacity];
  const dpWeight = capacity - remW;
  const isGreedyOptimal = greedyValue === dpValue;

  steps.push({
    stepIndex: steps.length,
    decision: 'done',
    table: cloneTable(),
    activeCell: [k, capacity],
    skipSource: null,
    takeSource: null,
    skipValue: null,
    takeValue: null,
    backtrackPath,
    formula: `최적 가치 dp[${k}][${capacity}] = ${dpValue} (${dpItems.join(' + ') || '없음'}, 무게 ${dpWeight}/${capacity})`,
    message: isGreedyOptimal
      ? `완료! 용량 ${capacity}에서 탐욕(${greedyValue})과 2D DP(${dpValue})가 같은 최적 가치를 얻었습니다.`
      : `탐욕 반례 확인! 0/1 탐욕은 [${greedyItems.join('+')}] (가치 ${greedyValue})를 골랐지만, DP는 [${dpItems.join('+')}] (가치 ${dpValue})로 +${dpValue - greedyValue} 더 높습니다.`,
  });

  return {
    capacity,
    items,
    greedyItems,
    greedyWeight,
    greedyValue,
    fractionalValue,
    dpItems,
    dpWeight,
    dpValue,
    isGreedyOptimal,
    steps,
  };
}
