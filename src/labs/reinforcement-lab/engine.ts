import { createSeededRng } from '../../lib/prng';

export const GRID_SIZE = 5;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;
export const MAX_EP_STEPS = 80;
export const MAX_POLICY_STEPS = 30;
export const MAX_EPISODE_HISTORY = 300;
export const MAX_TOTAL_EPISODES = 500;
export const RECENT_SUCCESS_WINDOW = 20;

export const REWARD_GOAL = 10;
export const REWARD_TRAP = -10;
export const REWARD_STEP = -0.2;
export const REWARD_BUMP = -0.5;

export const EPSILON_MIN = 0;
export const EPSILON_MAX = 1;
export const ALPHA_MIN = 0.05;
export const ALPHA_MAX = 1;
export const GAMMA_MIN = 0.1;
export const GAMMA_MAX = 0.99;

export type ReinforcementPresetId = 'gridworld-qlearning';
export type MapId = 'basic-maze' | 'cliff-walk' | 'shortcut-dilemma';
export type CellType = 'empty' | 'wall' | 'start' | 'goal' | 'trap';
export type CellEditTool = 'wall' | 'trap' | 'empty';
export type ActionIndex = 0 | 1 | 2 | 3; // 0: up, 1: right, 2: down, 3: left
export type QRow = [number, number, number, number];
export type QTable = QRow[];
export type TransitionOutcome = 'move' | 'bump' | 'goal' | 'trap';
export type EpisodeOutcome = 'goal' | 'trap' | 'timeout';
export type PolicyStatus =
  | 'goal'
  | 'trap'
  | 'cycle'
  | 'unlearned'
  | 'max-steps';

export interface GridworldParams {
  epsilon: number;
  alpha: number;
  gamma: number;
  mapId: MapId;
}

export interface GridMapPreset {
  id: MapId;
  label: string;
  description: string;
  rows: readonly string[];
}

export interface ActionChoice {
  action: ActionIndex;
  wasExploration: boolean;
}

export interface TransitionResult {
  nextState: number;
  reward: number;
  done: boolean;
  outcome: TransitionOutcome;
}

export interface BellmanValues {
  oldQ: number;
  maxNextQ: number;
  tdTarget: number;
  tdError: number;
  newQ: number;
}

export interface BellmanUpdateResult extends BellmanValues {
  qTable: QTable;
}

export interface BellmanRecord extends BellmanValues {
  episode: number;
  step: number;
  state: number;
  action: ActionIndex;
  reward: number;
  nextState: number;
  done: boolean;
  outcome: TransitionOutcome;
  wasExploration: boolean;
  alpha: number;
  gamma: number;
}

export interface EpisodeRecord {
  episode: number;
  totalReward: number;
  steps: number;
  outcome: EpisodeOutcome;
  exploreMoves: number;
  exploitMoves: number;
}

export interface TrainingState {
  seed: number;
  grid: CellType[];
  qTable: QTable;
  totalEpisodes: number;
  goalCount: number;
  trapCount: number;
  timeoutCount: number;
  exploreMoves: number;
  exploitMoves: number;
  history: EpisodeRecord[];
  lastUpdate: BellmanRecord | null;
  recentSuccessRatePct: number;
}

export interface PolicyStep {
  step: number;
  state: number;
  row: number;
  col: number;
  actionTaken: ActionIndex | null;
  nextAction: ActionIndex | null;
  reward: number;
  cumulativeReward: number;
  qValue: number | null;
  outcome: TransitionOutcome | 'start' | 'cycle' | 'unlearned' | 'max-steps';
  label: string;
}

export interface GreedyPolicyTrace {
  steps: PolicyStep[];
  status: PolicyStatus;
  totalReward: number;
  pathLength: number;
}

export const ACTION_DELTAS: readonly (readonly [number, number])[] = [
  [-1, 0], // up
  [0, 1], // right
  [1, 0], // down
  [0, -1], // left
];

export const ACTION_ARROWS: readonly string[] = ['↑', '→', '↓', '←'];
export const ACTION_NAMES: readonly string[] = ['위', '오른쪽', '아래', '왼쪽'];

export const DEFAULT_GRIDWORLD_PARAMS: GridworldParams = {
  epsilon: 0.2,
  alpha: 0.5,
  gamma: 0.9,
  mapId: 'basic-maze',
};

export const GRID_MAPS: readonly GridMapPreset[] = [
  {
    id: 'basic-maze',
    label: '기본 미로',
    description:
      '벽과 함정 2곳을 피해 출발(S)에서 목표(G)까지 보상을 높이는 경로를 학습합니다.',
    rows: ['S....', '.##.T', '.....', '.T##.', '....G'],
  },
  {
    id: 'cliff-walk',
    label: '절벽 걷기',
    description:
      '아래쪽 절벽(함정 3칸)을 스치는 최단 경로와 탐험(ε)에 따른 추락 위험을 비교합니다.',
    rows: ['.....', '.....', '.....', '.....', 'STTTG'],
  },
  {
    id: 'shortcut-dilemma',
    label: '지름길 딜레마',
    description:
      '함정 사이의 좁은 중앙 지름길(4칸)과 벽 뒤 안전 우회 경로(8칸)의 보상 차이를 관찰합니다.',
    rows: ['.....', '.#T#.', 'S...G', '.#T#.', '.....'],
  },
];

const ZERO_EPS = 1e-12;

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function readOwn(obj: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function isMapId(value: unknown): value is MapId {
  return (
    value === 'basic-maze' ||
    value === 'cliff-walk' ||
    value === 'shortcut-dilemma'
  );
}

export function clampParam(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped * 100) / 100;
}

export function parseGridworldParams(raw: unknown): GridworldParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_GRIDWORLD_PARAMS };
  }
  const rawEpsilon = readOwn(raw, 'epsilon');
  const rawAlpha = readOwn(raw, 'alpha');
  const rawGamma = readOwn(raw, 'gamma');
  const rawMapId = readOwn(raw, 'mapId');

  return {
    epsilon: clampParam(
      rawEpsilon,
      EPSILON_MIN,
      EPSILON_MAX,
      DEFAULT_GRIDWORLD_PARAMS.epsilon,
    ),
    alpha: clampParam(
      rawAlpha,
      ALPHA_MIN,
      ALPHA_MAX,
      DEFAULT_GRIDWORLD_PARAMS.alpha,
    ),
    gamma: clampParam(
      rawGamma,
      GAMMA_MIN,
      GAMMA_MAX,
      DEFAULT_GRIDWORLD_PARAMS.gamma,
    ),
    mapId: isMapId(rawMapId) ? rawMapId : DEFAULT_GRIDWORLD_PARAMS.mapId,
  };
}

export function getMapPreset(mapId: MapId): GridMapPreset {
  return GRID_MAPS.find((m) => m.id === mapId) ?? GRID_MAPS[0];
}

export function createMapGrid(mapId: MapId): CellType[] {
  const preset = getMapPreset(mapId);
  const grid: CellType[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    const line = preset.rows[r] ?? '.....';
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const ch = line[c];
      if (ch === '#') {
        grid.push('wall');
      } else if (ch === 'S') {
        grid.push('start');
      } else if (ch === 'G') {
        grid.push('goal');
      } else if (ch === 'T') {
        grid.push('trap');
      } else {
        grid.push('empty');
      }
    }
  }
  return grid;
}

export function toStateIndex(row: number, col: number): number {
  return row * GRID_SIZE + col;
}

export function fromStateIndex(state: number): { row: number; col: number } {
  const safe = Math.min(CELL_COUNT - 1, Math.max(0, Math.trunc(state)));
  return {
    row: Math.floor(safe / GRID_SIZE),
    col: safe % GRID_SIZE,
  };
}

export function findCellIndex(
  grid: readonly CellType[],
  target: 'start' | 'goal',
): number {
  const idx = grid.indexOf(target);
  return idx >= 0 ? idx : target === 'start' ? 0 : CELL_COUNT - 1;
}

export function toggleCell(
  grid: readonly CellType[],
  row: number,
  col: number,
  tool: CellEditTool,
): CellType[] {
  const next = [...grid];
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) {
    return next;
  }
  const idx = toStateIndex(row, col);
  const current = next[idx];
  if (current === 'start' || current === 'goal') {
    return next;
  }
  if (tool === 'empty') {
    next[idx] = 'empty';
  } else {
    next[idx] = current === tool ? 'empty' : tool;
  }
  return next;
}

export function createEmptyQTable(): QTable {
  const table: QTable = [];
  for (let i = 0; i < CELL_COUNT; i += 1) {
    table.push([0, 0, 0, 0]);
  }
  return table;
}

export function cloneQTable(qTable: readonly QRow[]): QTable {
  return qTable.map((row) => [row[0], row[1], row[2], row[3]]);
}

export function isUnlearnedRow(row: readonly number[]): boolean {
  return (
    Math.abs(row[0]) <= ZERO_EPS &&
    Math.abs(row[1]) <= ZERO_EPS &&
    Math.abs(row[2]) <= ZERO_EPS &&
    Math.abs(row[3]) <= ZERO_EPS
  );
}

export function getMaxQ(row: readonly number[]): number {
  return Math.max(row[0], row[1], row[2], row[3]);
}

export function getBestActions(row: readonly number[]): ActionIndex[] {
  const maxQ = getMaxQ(row);
  const best: ActionIndex[] = [];
  for (let a = 0; a < 4; a += 1) {
    if (Math.abs(row[a] - maxQ) <= ZERO_EPS) {
      best.push(a as ActionIndex);
    }
  }
  return best.length > 0 ? best : [0];
}

export function getCellPolicyPreview(row: QRow): {
  arrow: string;
  action: ActionIndex | null;
  maxQ: number;
  isUnlearned: boolean;
} {
  if (isUnlearnedRow(row)) {
    return { arrow: '·', action: null, maxQ: 0, isUnlearned: true };
  }
  const best = getBestActions(row)[0];
  return {
    arrow: ACTION_ARROWS[best],
    action: best,
    maxQ: row[best],
    isUnlearned: false,
  };
}

function pickRandomIndex(length: number, rng: () => number): number {
  const raw = Math.floor(rng() * length);
  if (!Number.isFinite(raw) || raw < 0) {
    return 0;
  }
  return Math.min(length - 1, raw);
}

export function chooseEpsilonGreedyAction(
  qValues: QRow,
  epsilon: number,
  rng: () => number,
): ActionChoice {
  const safeEps = Number.isFinite(epsilon)
    ? Math.min(1, Math.max(0, epsilon))
    : 0;
  if (safeEps >= 1) {
    return {
      action: pickRandomIndex(4, rng) as ActionIndex,
      wasExploration: true,
    };
  }
  if (safeEps > 0 && rng() < safeEps) {
    return {
      action: pickRandomIndex(4, rng) as ActionIndex,
      wasExploration: true,
    };
  }
  const bestActions = getBestActions(qValues);
  const chosen =
    bestActions.length === 1
      ? bestActions[0]
      : bestActions[pickRandomIndex(bestActions.length, rng)];
  return {
    action: chosen,
    wasExploration: false,
  };
}

export function stepTransition(
  grid: readonly CellType[],
  state: number,
  action: ActionIndex,
): TransitionResult {
  const { row, col } = fromStateIndex(state);
  const [dr, dc] = ACTION_DELTAS[action];
  const nr = row + dr;
  const nc = col + dc;

  if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) {
    return {
      nextState: state,
      reward: REWARD_BUMP,
      done: false,
      outcome: 'bump',
    };
  }

  const nextState = toStateIndex(nr, nc);
  const cell = grid[nextState];
  if (cell === 'wall') {
    return {
      nextState: state,
      reward: REWARD_BUMP,
      done: false,
      outcome: 'bump',
    };
  }
  if (cell === 'goal') {
    return {
      nextState,
      reward: REWARD_GOAL,
      done: true,
      outcome: 'goal',
    };
  }
  if (cell === 'trap') {
    return {
      nextState,
      reward: REWARD_TRAP,
      done: true,
      outcome: 'trap',
    };
  }
  return {
    nextState,
    reward: REWARD_STEP,
    done: false,
    outcome: 'move',
  };
}

function computeBellmanValues(
  qTable: readonly QRow[],
  state: number,
  action: ActionIndex,
  reward: number,
  nextState: number,
  done: boolean,
  alpha: number,
  gamma: number,
): BellmanValues {
  const oldQ = qTable[state][action];
  const maxNextQ = done ? 0 : getMaxQ(qTable[nextState]);
  const tdTarget = reward + (done ? 0 : gamma * maxNextQ);
  const tdError = tdTarget - oldQ;
  const newQ = oldQ + alpha * tdError;
  return { oldQ, maxNextQ, tdTarget, tdError, newQ };
}

export function bellmanUpdate(
  qTable: readonly QRow[],
  state: number,
  action: ActionIndex,
  reward: number,
  nextState: number,
  done: boolean,
  alpha: number,
  gamma: number,
): BellmanUpdateResult {
  const values = computeBellmanValues(
    qTable,
    state,
    action,
    reward,
    nextState,
    done,
    alpha,
    gamma,
  );
  const nextTable = cloneQTable(qTable);
  nextTable[state][action] = values.newQ;
  return {
    qTable: nextTable,
    ...values,
  };
}

function deriveEpisodeSeed(baseSeed: number, episodeIndex: number): number {
  const mixed =
    ((baseSeed >>> 0) ^ Math.imul((episodeIndex + 1) >>> 0, 0x9e3779b1)) >>> 0;
  return mixed;
}

function computeRecentSuccessRate(history: readonly EpisodeRecord[]): number {
  if (history.length === 0) {
    return 0;
  }
  const start = Math.max(0, history.length - RECENT_SUCCESS_WINDOW);
  let goals = 0;
  for (let i = start; i < history.length; i += 1) {
    if (history[i].outcome === 'goal') {
      goals += 1;
    }
  }
  return Math.round((goals / (history.length - start)) * 100);
}

export function createTrainingState(
  seed: number,
  grid: readonly CellType[],
): TrainingState {
  return {
    seed: seed >>> 0,
    grid: [...grid],
    qTable: createEmptyQTable(),
    totalEpisodes: 0,
    goalCount: 0,
    trapCount: 0,
    timeoutCount: 0,
    exploreMoves: 0,
    exploitMoves: 0,
    history: [],
    lastUpdate: null,
    recentSuccessRatePct: 0,
  };
}

export function runEpisodes(
  state: TrainingState,
  count: number,
  params: Pick<GridworldParams, 'epsilon' | 'alpha' | 'gamma'>,
  maxTotalEpisodes = MAX_TOTAL_EPISODES,
): TrainingState {
  if (!Number.isFinite(count) || count <= 0) {
    return state;
  }
  const safeCap = Math.max(0, Math.floor(maxTotalEpisodes));
  const remaining = Math.max(0, safeCap - state.totalEpisodes);
  const toRun = Math.min(Math.floor(count), remaining);
  if (toRun <= 0) {
    return state;
  }

  const epsilon = clampParam(
    params.epsilon,
    EPSILON_MIN,
    EPSILON_MAX,
    DEFAULT_GRIDWORLD_PARAMS.epsilon,
  );
  const alpha = clampParam(
    params.alpha,
    ALPHA_MIN,
    ALPHA_MAX,
    DEFAULT_GRIDWORLD_PARAMS.alpha,
  );
  const gamma = clampParam(
    params.gamma,
    GAMMA_MIN,
    GAMMA_MAX,
    DEFAULT_GRIDWORLD_PARAMS.gamma,
  );

  const qTable = cloneQTable(state.qTable);
  const startIdx = findCellIndex(state.grid, 'start');
  let totalEpisodes = state.totalEpisodes;
  let goalCount = state.goalCount;
  let trapCount = state.trapCount;
  let timeoutCount = state.timeoutCount;
  let exploreMoves = state.exploreMoves;
  let exploitMoves = state.exploitMoves;
  let lastUpdate = state.lastUpdate;
  const appended: EpisodeRecord[] = [];

  for (let i = 0; i < toRun; i += 1) {
    const episodeIndex = totalEpisodes;
    const episodeNumber = episodeIndex + 1;
    const rng = createSeededRng(deriveEpisodeSeed(state.seed, episodeIndex));

    let current = startIdx;
    let totalReward = 0;
    let steps = 0;
    let epExplore = 0;
    let epExploit = 0;
    let outcome: EpisodeOutcome = 'timeout';

    for (let step = 1; step <= MAX_EP_STEPS; step += 1) {
      const choice = chooseEpsilonGreedyAction(qTable[current], epsilon, rng);
      if (choice.wasExploration) {
        epExplore += 1;
      } else {
        epExploit += 1;
      }

      const tr = stepTransition(state.grid, current, choice.action);
      const updated = computeBellmanValues(
        qTable,
        current,
        choice.action,
        tr.reward,
        tr.nextState,
        tr.done,
        alpha,
        gamma,
      );
      qTable[current][choice.action] = updated.newQ;

      lastUpdate = {
        episode: episodeNumber,
        step,
        state: current,
        action: choice.action,
        reward: tr.reward,
        nextState: tr.nextState,
        done: tr.done,
        outcome: tr.outcome,
        wasExploration: choice.wasExploration,
        alpha,
        gamma,
        ...updated,
      };

      totalReward += tr.reward;
      steps = step;
      current = tr.nextState;

      if (tr.done) {
        outcome = tr.outcome === 'goal' ? 'goal' : 'trap';
        break;
      }
    }

    totalEpisodes = episodeNumber;
    exploreMoves += epExplore;
    exploitMoves += epExploit;
    if (outcome === 'goal') {
      goalCount += 1;
    } else if (outcome === 'trap') {
      trapCount += 1;
    } else {
      timeoutCount += 1;
    }

    appended.push({
      episode: episodeNumber,
      totalReward: Math.round(totalReward * 1000) / 1000,
      steps,
      outcome,
      exploreMoves: epExplore,
      exploitMoves: epExploit,
    });
  }

  const combined =
    state.history.length + appended.length <= MAX_EPISODE_HISTORY
      ? [...state.history, ...appended]
      : [...state.history, ...appended].slice(-MAX_EPISODE_HISTORY);

  return {
    seed: state.seed,
    grid: state.grid,
    qTable,
    totalEpisodes,
    goalCount,
    trapCount,
    timeoutCount,
    exploreMoves,
    exploitMoves,
    history: combined,
    lastUpdate,
    recentSuccessRatePct: computeRecentSuccessRate(combined),
  };
}

export function traceGreedyPolicy(
  grid: readonly CellType[],
  qTable: readonly QRow[],
): GreedyPolicyTrace {
  const startIdx = findCellIndex(grid, 'start');
  const startPos = fromStateIndex(startIdx);

  if (isUnlearnedRow(qTable[startIdx])) {
    return {
      steps: [
        {
          step: 0,
          state: startIdx,
          row: startPos.row,
          col: startPos.col,
          actionTaken: null,
          nextAction: null,
          reward: 0,
          cumulativeReward: 0,
          qValue: null,
          outcome: 'unlearned',
          label: `출발 (${startPos.row + 1}, ${startPos.col + 1})의 Q-값이 모두 0입니다. 에피소드를 학습해 보세요.`,
        },
      ],
      status: 'unlearned',
      totalReward: 0,
      pathLength: 0,
    };
  }

  const steps: PolicyStep[] = [
    {
      step: 0,
      state: startIdx,
      row: startPos.row,
      col: startPos.col,
      actionTaken: null,
      nextAction: null,
      reward: 0,
      cumulativeReward: 0,
      qValue: null,
      outcome: 'start',
      label: `출발 칸 (${startPos.row + 1}, ${startPos.col + 1})에서 탐욕 정책(argmax Q)을 시작합니다.`,
    },
  ];

  const visited = new Set<number>([startIdx]);
  let current = startIdx;
  let cumulativeReward = 0;
  let status: PolicyStatus = 'max-steps';

  for (let s = 1; s <= MAX_POLICY_STEPS; s += 1) {
    const rowValues = qTable[current];
    if (isUnlearnedRow(rowValues)) {
      status = 'unlearned';
      const last = steps[steps.length - 1];
      steps[steps.length - 1] = {
        ...last,
        outcome: 'unlearned',
        label: `(${last.row + 1}, ${last.col + 1}) 칸이 아직 미학습(Q=0) 상태라 탐색을 멈췄습니다.`,
      };
      break;
    }

    const action = getBestActions(rowValues)[0];
    steps[steps.length - 1] = {
      ...steps[steps.length - 1],
      nextAction: action,
    };

    const chosenQ = rowValues[action];
    const tr = stepTransition(grid, current, action);
    cumulativeReward = Math.round((cumulativeReward + tr.reward) * 1000) / 1000;
    const nextPos = fromStateIndex(tr.nextState);
    const arrow = ACTION_ARROWS[action];
    const dirName = ACTION_NAMES[action];

    if (tr.outcome === 'goal') {
      steps.push({
        step: s,
        state: tr.nextState,
        row: nextPos.row,
        col: nextPos.col,
        actionTaken: action,
        nextAction: null,
        reward: tr.reward,
        cumulativeReward,
        qValue: chosenQ,
        outcome: 'goal',
        label: `${dirName}(${arrow}) 이동 → 목표 (${nextPos.row + 1}, ${nextPos.col + 1}) 도달! 보상 +${REWARD_GOAL}`,
      });
      status = 'goal';
      break;
    }

    if (tr.outcome === 'trap') {
      steps.push({
        step: s,
        state: tr.nextState,
        row: nextPos.row,
        col: nextPos.col,
        actionTaken: action,
        nextAction: null,
        reward: tr.reward,
        cumulativeReward,
        qValue: chosenQ,
        outcome: 'trap',
        label: `${dirName}(${arrow}) 이동 → 함정 (${nextPos.row + 1}, ${nextPos.col + 1}) 진입. 보상 ${REWARD_TRAP}`,
      });
      status = 'trap';
      break;
    }

    if (visited.has(tr.nextState)) {
      const reason =
        tr.outcome === 'bump'
          ? `${dirName}(${arrow}) 방향 벽/경계 충돌로 제자리 순환이 감지되었습니다.`
          : `${dirName}(${arrow}) 이동 시 이미 방문한 (${nextPos.row + 1}, ${nextPos.col + 1})로 되돌아가 순환이 감지되었습니다.`;
      steps.push({
        step: s,
        state: tr.nextState,
        row: nextPos.row,
        col: nextPos.col,
        actionTaken: action,
        nextAction: null,
        reward: tr.reward,
        cumulativeReward,
        qValue: chosenQ,
        outcome: 'cycle',
        label: reason,
      });
      status = 'cycle';
      break;
    }

    visited.add(tr.nextState);
    steps.push({
      step: s,
      state: tr.nextState,
      row: nextPos.row,
      col: nextPos.col,
      actionTaken: action,
      nextAction: null,
      reward: tr.reward,
      cumulativeReward,
      qValue: chosenQ,
      outcome: 'move',
      label: `${dirName}(${arrow}) 이동 → (${nextPos.row + 1}, ${nextPos.col + 1}), 보상 ${tr.reward.toFixed(1)}`,
    });
    current = tr.nextState;
  }

  return {
    steps,
    status,
    totalReward: cumulativeReward,
    pathLength: Math.max(0, steps.length - 1),
  };
}

export function computeMovingAverage(
  history: readonly EpisodeRecord[],
  windowSize = 10,
): number[] {
  const safeWindow = Math.max(1, Math.floor(windowSize));
  const result: number[] = [];
  let runningSum = 0;
  for (let i = 0; i < history.length; i += 1) {
    runningSum += history[i].totalReward;
    if (i >= safeWindow) {
      runningSum -= history[i - safeWindow].totalReward;
    }
    const denom = Math.min(i + 1, safeWindow);
    result.push(runningSum / denom);
  }
  return result;
}

export function formatSigned(value: number, digits = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.abs(safe) < 0.0005 ? 0 : safe;
  const prefix = rounded > 0 ? '+' : '';
  return `${prefix}${rounded.toFixed(digits)}`;
}
