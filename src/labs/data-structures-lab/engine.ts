export const LAB_TITLE = '자료구조(스택·큐·트리·그래프) 랩';
export const STACK_QUEUE_PRESET_LABEL = '스택 · 큐 · 원형 큐 동작';
export const TREE_GRAPH_PRESET_LABEL =
  '인접행렬 · 인접리스트 · 트리 순회 · MST';

export type DataStructuresPresetId = 'stack-queue' | 'tree-graph';

export function resolveDataStructuresPresetId(
  presetId: string,
): DataStructuresPresetId {
  return presetId === 'tree-graph' ? 'tree-graph' : 'stack-queue';
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function getOwn(raw: unknown, key: string): unknown {
  return isPlainRecord(raw) && Object.hasOwn(raw, key) ? raw[key] : undefined;
}

export function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  return Math.min(max, Math.max(min, rounded));
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '오류';
  }
  if (Number.isInteger(value)) {
    return String(value);
  }
  return String(Number(value.toFixed(4)));
}

// ============================================================================
// Preset 1: stack-queue
// ============================================================================

export type StructureKind =
  | 'stack'
  | 'linear-queue'
  | 'circular-queue'
  | 'deque-pq';

export type AppMode = 'manual' | 'brackets' | 'postfix' | 'print-queue';

export interface StackQueueParams {
  structure: StructureKind;
  capacity: number;
  appMode: AppMode;
  expr: string;
}

export const MIN_CAPACITY = 4;
export const MAX_CAPACITY = 8;
export const MAX_EXPR_LENGTH = 32;

const DEFAULT_EXPR = '((3+4)*2)-5';

const VALID_STRUCTURES: readonly StructureKind[] = [
  'stack',
  'linear-queue',
  'circular-queue',
  'deque-pq',
];

const VALID_APP_MODES: readonly AppMode[] = [
  'manual',
  'brackets',
  'postfix',
  'print-queue',
];

export function createDefaultStackQueueParams(): StackQueueParams {
  return {
    structure: 'circular-queue',
    capacity: 6,
    appMode: 'manual',
    expr: DEFAULT_EXPR,
  };
}

export function parseStackQueueParams(raw: unknown): StackQueueParams {
  const defaults = createDefaultStackQueueParams();
  if (!isPlainRecord(raw)) {
    return defaults;
  }
  const rawStructure = getOwn(raw, 'structure');
  const rawCapacity = getOwn(raw, 'capacity');
  const rawAppMode = getOwn(raw, 'appMode');
  const rawExpr = getOwn(raw, 'expr');

  const structure =
    typeof rawStructure === 'string' &&
    (VALID_STRUCTURES as readonly string[]).includes(rawStructure)
      ? (rawStructure as StructureKind)
      : defaults.structure;

  const capacity = clampInt(
    rawCapacity,
    MIN_CAPACITY,
    MAX_CAPACITY,
    defaults.capacity,
  );

  const appMode =
    typeof rawAppMode === 'string' &&
    (VALID_APP_MODES as readonly string[]).includes(rawAppMode)
      ? (rawAppMode as AppMode)
      : defaults.appMode;

  const expr =
    typeof rawExpr === 'string'
      ? rawExpr.slice(0, MAX_EXPR_LENGTH)
      : defaults.expr;

  return { structure, capacity, appMode, expr };
}

// --- Stack ---

export interface StackState {
  capacity: number;
  slots: (number | null)[];
  top: number;
  size: number;
  lastOp: string;
  status: 'ok' | 'overflow' | 'underflow';
  highlightedIndex: number | null;
}

export function createStack(
  capacity: number,
  initialValues: readonly number[] = [],
): StackState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  const slots: (number | null)[] = Array.from({ length: cap }, () => null);
  const items = initialValues.slice(0, cap);
  for (let i = 0; i < items.length; i += 1) {
    slots[i] = items[i];
  }
  const size = items.length;
  return {
    capacity: cap,
    slots,
    top: size - 1,
    size,
    lastOp:
      size > 0
        ? `초기 값 [${items.join(', ')}] 적재 완료 (top = ${size - 1})`
        : '빈 스택 생성 (top = -1)',
    status: 'ok',
    highlightedIndex: size > 0 ? size - 1 : null,
  };
}

export function stackPush(state: StackState, value: number): StackState {
  if (state.size >= state.capacity) {
    return {
      ...state,
      status: 'overflow',
      lastOp: `오버플로(Overflow): 용량 ${state.capacity}칸이 가득 차 ${value}을(를) push할 수 없습니다.`,
      highlightedIndex: state.top,
    };
  }
  const nextTop = state.top + 1;
  const slots = state.slots.slice();
  slots[nextTop] = value;
  return {
    capacity: state.capacity,
    slots,
    top: nextTop,
    size: state.size + 1,
    status: 'ok',
    lastOp: `push(${value}) → 인덱스 [${nextTop}]에 삽입 (top = ${nextTop})`,
    highlightedIndex: nextTop,
  };
}

export function stackPop(state: StackState): {
  state: StackState;
  popped: number | null;
} {
  if (state.size === 0 || state.top < 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로(Underflow): 스택이 비어 있어 pop할 수 없습니다.',
        highlightedIndex: null,
      },
      popped: null,
    };
  }
  const popped = state.slots[state.top];
  const slots = state.slots.slice();
  slots[state.top] = null;
  const nextTop = state.top - 1;
  return {
    state: {
      capacity: state.capacity,
      slots,
      top: nextTop,
      size: state.size - 1,
      status: 'ok',
      lastOp: `pop() → ${popped} 반환 (top: ${state.top} → ${nextTop})`,
      highlightedIndex: nextTop >= 0 ? nextTop : null,
    },
    popped,
  };
}

export function stackPeek(state: StackState): {
  state: StackState;
  value: number | null;
} {
  if (state.size === 0 || state.top < 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로(Underflow): 스택이 비어 있어 peek할 항목이 없습니다.',
        highlightedIndex: null,
      },
      value: null,
    };
  }
  const value = state.slots[state.top];
  return {
    state: {
      ...state,
      status: 'ok',
      lastOp: `peek() → 최상단 [${state.top}] 값은 ${value}입니다 (제거 안 함).`,
      highlightedIndex: state.top,
    },
    value,
  };
}

// --- Linear Queue (demonstrates false overflow) ---

export interface LinearQueueState {
  capacity: number;
  slots: (number | null)[];
  front: number;
  rear: number;
  size: number;
  falseOverflow: boolean;
  lastOp: string;
  status: 'ok' | 'overflow' | 'false-overflow' | 'underflow';
  highlightedIndex: number | null;
}

export function createLinearQueue(
  capacity: number,
  initialValues: readonly number[] = [],
): LinearQueueState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  const slots: (number | null)[] = Array.from({ length: cap }, () => null);
  const items = initialValues.slice(0, cap);
  for (let i = 0; i < items.length; i += 1) {
    slots[i] = items[i];
  }
  return {
    capacity: cap,
    slots,
    front: 0,
    rear: items.length - 1,
    size: items.length,
    falseOverflow: false,
    lastOp:
      items.length > 0
        ? `초기 값 [${items.join(', ')}] 삽입 (front = 0, rear = ${items.length - 1})`
        : '빈 선형 큐 생성 (front = 0, rear = -1)',
    status: 'ok',
    highlightedIndex: items.length > 0 ? items.length - 1 : null,
  };
}

export function createLinearQueueDemo(capacity: number): LinearQueueState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  let q = createLinearQueue(cap);
  for (let i = 0; i < cap; i += 1) {
    q = linearQueueEnqueue(q, (i + 1) * 10);
  }
  q = linearQueueDequeue(q).state;
  q = linearQueueDequeue(q).state;
  return {
    ...q,
    lastOp: `앞쪽 2칸을 dequeue하여 비어 있지만 rear = ${cap - 1}입니다. enqueue를 눌러 거짓 포화를 확인하세요.`,
  };
}

export function linearQueueEnqueue(
  state: LinearQueueState,
  value: number,
): LinearQueueState {
  if (state.rear >= state.capacity - 1) {
    if (state.front > 0) {
      return {
        ...state,
        falseOverflow: true,
        status: 'false-overflow',
        lastOp: `거짓 포화(False Overflow): 앞쪽 [0..${state.front - 1}] ${state.front}칸이 비어 있지만 rear = ${state.rear} 끝에 도달해 ${value}을(를) 넣을 수 없습니다.`,
        highlightedIndex: state.rear,
      };
    }
    return {
      ...state,
      falseOverflow: false,
      status: 'overflow',
      lastOp: `오버플로(Overflow): 선형 큐 ${state.capacity}칸이 모두 가득 찼습니다.`,
      highlightedIndex: state.rear,
    };
  }
  const nextRear = state.rear + 1;
  const slots = state.slots.slice();
  slots[nextRear] = value;
  const falseOverflow = nextRear === state.capacity - 1 && state.front > 0;
  return {
    capacity: state.capacity,
    slots,
    front: state.front,
    rear: nextRear,
    size: state.size + 1,
    falseOverflow,
    status: 'ok',
    lastOp: `enqueue(${value}) → 인덱스 [${nextRear}] 삽입 (front = ${state.front}, rear = ${nextRear})`,
    highlightedIndex: nextRear,
  };
}

export function linearQueueDequeue(state: LinearQueueState): {
  state: LinearQueueState;
  dequeued: number | null;
} {
  if (state.size === 0 || state.front > state.rear) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로(Underflow): 선형 큐가 비어 있어 dequeue할 수 없습니다.',
        highlightedIndex: null,
      },
      dequeued: null,
    };
  }
  const dequeued = state.slots[state.front];
  const slots = state.slots.slice();
  slots[state.front] = null;
  const nextFront = state.front + 1;
  const nextSize = state.size - 1;
  const falseOverflow = state.rear === state.capacity - 1 && nextFront > 0;
  return {
    state: {
      capacity: state.capacity,
      slots,
      front: nextFront,
      rear: state.rear,
      size: nextSize,
      falseOverflow,
      status: 'ok',
      lastOp: `dequeue() → ${dequeued} 제거 (front: ${state.front} → ${nextFront}, 앞쪽 ${nextFront}칸 미사용)`,
      highlightedIndex: state.front,
    },
    dequeued,
  };
}

export function linearQueueCompact(state: LinearQueueState): LinearQueueState {
  if (state.front === 0) {
    return {
      ...state,
      status: 'ok',
      lastOp: '이미 인덱스 [0]부터 정렬되어 있습니다.',
    };
  }
  const active: number[] = [];
  for (let i = state.front; i <= state.rear; i += 1) {
    const item = state.slots[i];
    if (item !== null) {
      active.push(item);
    }
  }
  const slots: (number | null)[] = Array.from(
    { length: state.capacity },
    (_, idx) => (idx < active.length ? active[idx] : null),
  );
  return {
    capacity: state.capacity,
    slots,
    front: 0,
    rear: active.length - 1,
    size: active.length,
    falseOverflow: false,
    status: 'ok',
    lastOp: `원소 ${active.length}개를 앞으로 당김(O(n) 이동) → front = 0, rear = ${active.length - 1}`,
    highlightedIndex: active.length > 0 ? 0 : null,
  };
}

// --- Circular Queue (explicit size-counter full/empty tracking) ---

export interface CircularQueueState {
  capacity: number;
  slots: (number | null)[];
  front: number;
  rear: number;
  size: number;
  wrappedCount: number;
  lastOp: string;
  status: 'ok' | 'overflow' | 'underflow';
  highlightedIndex: number | null;
}

export function createCircularQueue(
  capacity: number,
  initialValues: readonly number[] = [],
): CircularQueueState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  let state: CircularQueueState = {
    capacity: cap,
    slots: Array.from({ length: cap }, () => null),
    front: 0,
    rear: 0,
    size: 0,
    wrappedCount: 0,
    lastOp: '빈 원형 큐 생성 (front = 0, rear = 0, size = 0)',
    status: 'ok',
    highlightedIndex: null,
  };
  for (const val of initialValues.slice(0, cap)) {
    state = circularQueueEnqueue(state, val);
  }
  return state;
}

export function createCircularQueueDemo(capacity: number): CircularQueueState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  let q = createCircularQueue(cap);
  for (let i = 0; i < cap; i += 1) {
    q = circularQueueEnqueue(q, (i + 1) * 10);
  }
  q = circularQueueDequeue(q).state;
  q = circularQueueDequeue(q).state;
  return {
    ...q,
    lastOp: `초기 예시: dequeue 2회 후 rear = ${q.rear}(순환 완료). enqueue를 누르면 인덱스 [0]부터 재사용합니다.`,
    highlightedIndex: null,
  };
}

export function circularQueueEnqueue(
  state: CircularQueueState,
  value: number,
): CircularQueueState {
  if (state.size >= state.capacity) {
    return {
      ...state,
      status: 'overflow',
      lastOp: `오버플로(Overflow): size(${state.size}) === capacity(${state.capacity})로 모든 칸이 사용 중입니다.`,
      highlightedIndex: state.rear,
    };
  }
  const writeIdx = state.rear;
  const nextRear = (state.rear + 1) % state.capacity;
  const wrapped = writeIdx === state.capacity - 1 && nextRear === 0;
  const slots = state.slots.slice();
  slots[writeIdx] = value;
  const nextSize = state.size + 1;
  return {
    capacity: state.capacity,
    slots,
    front: state.front,
    rear: nextRear,
    size: nextSize,
    wrappedCount: state.wrappedCount + (wrapped ? 1 : 0),
    status: 'ok',
    lastOp: `enqueue(${value}) → [${writeIdx}] 삽입, rear = (${writeIdx} + 1) % ${state.capacity} = ${nextRear}${wrapped ? ' (순환!)' : ''}`,
    highlightedIndex: writeIdx,
  };
}

export function circularQueueDequeue(state: CircularQueueState): {
  state: CircularQueueState;
  dequeued: number | null;
} {
  if (state.size === 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로(Underflow): size === 0으로 원형 큐가 비어 있습니다.',
        highlightedIndex: null,
      },
      dequeued: null,
    };
  }
  const readIdx = state.front;
  const dequeued = state.slots[readIdx];
  const nextFront = (state.front + 1) % state.capacity;
  const wrapped = readIdx === state.capacity - 1 && nextFront === 0;
  const slots = state.slots.slice();
  slots[readIdx] = null;
  return {
    state: {
      capacity: state.capacity,
      slots,
      front: nextFront,
      rear: state.rear,
      size: state.size - 1,
      wrappedCount: state.wrappedCount + (wrapped ? 1 : 0),
      status: 'ok',
      lastOp: `dequeue() → [${readIdx}]의 ${dequeued} 제거, front = (${readIdx} + 1) % ${state.capacity} = ${nextFront}${wrapped ? ' (순환!)' : ''}`,
      highlightedIndex: readIdx,
    },
    dequeued,
  };
}

// --- Deque & Min-Priority Queue ---

export interface DequeState {
  capacity: number;
  items: number[];
  lastOp: string;
  status: 'ok' | 'overflow' | 'underflow';
  highlightedSide: 'front' | 'back' | null;
}

export function createDeque(
  capacity: number,
  initialValues: readonly number[] = [],
): DequeState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  const items = initialValues.slice(0, cap);
  return {
    capacity: cap,
    items,
    lastOp:
      items.length > 0
        ? `초기 덱 [${items.join(', ')}] (양쪽 끝 삽입·삭제 가능)`
        : '빈 덱 생성',
    status: 'ok',
    highlightedSide: null,
  };
}

export function dequePushFront(state: DequeState, value: number): DequeState {
  if (state.items.length >= state.capacity) {
    return {
      ...state,
      status: 'overflow',
      lastOp: `오버플로: 덱 용량(${state.capacity})이 가득 찼습니다.`,
      highlightedSide: 'front',
    };
  }
  return {
    capacity: state.capacity,
    items: [value, ...state.items],
    status: 'ok',
    lastOp: `pushFront(${value}) → 앞쪽에 삽입`,
    highlightedSide: 'front',
  };
}

export function dequePushBack(state: DequeState, value: number): DequeState {
  if (state.items.length >= state.capacity) {
    return {
      ...state,
      status: 'overflow',
      lastOp: `오버플로: 덱 용량(${state.capacity})이 가득 찼습니다.`,
      highlightedSide: 'back',
    };
  }
  return {
    capacity: state.capacity,
    items: [...state.items, value],
    status: 'ok',
    lastOp: `pushBack(${value}) → 뒤쪽에 삽입`,
    highlightedSide: 'back',
  };
}

export function dequePopFront(state: DequeState): {
  state: DequeState;
  popped: number | null;
} {
  if (state.items.length === 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로: 덱이 비어 있습니다.',
        highlightedSide: null,
      },
      popped: null,
    };
  }
  const [popped, ...rest] = state.items;
  return {
    state: {
      capacity: state.capacity,
      items: rest,
      status: 'ok',
      lastOp: `popFront() → 앞쪽 값 ${popped} 제거`,
      highlightedSide: 'front',
    },
    popped,
  };
}

export function dequePopBack(state: DequeState): {
  state: DequeState;
  popped: number | null;
} {
  if (state.items.length === 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로: 덱이 비어 있습니다.',
        highlightedSide: null,
      },
      popped: null,
    };
  }
  const popped = state.items[state.items.length - 1];
  return {
    state: {
      capacity: state.capacity,
      items: state.items.slice(0, -1),
      status: 'ok',
      lastOp: `popBack() → 뒤쪽 값 ${popped} 제거`,
      highlightedSide: 'back',
    },
    popped,
  };
}

export interface MinPriorityQueueState {
  capacity: number;
  heap: number[];
  lastOp: string;
  status: 'ok' | 'overflow' | 'underflow';
  lastDequeued: number | null;
}

function siftUpMin(heap: number[], startIdx: number): void {
  let i = startIdx;
  while (i > 0) {
    const parent = Math.floor((i - 1) / 2);
    if (heap[parent] <= heap[i]) {
      break;
    }
    const tmp = heap[parent];
    heap[parent] = heap[i];
    heap[i] = tmp;
    i = parent;
  }
}

function siftDownMin(heap: number[], startIdx: number): void {
  let i = startIdx;
  const n = heap.length;
  while (true) {
    const left = 2 * i + 1;
    const right = 2 * i + 2;
    let smallest = i;
    if (left < n && heap[left] < heap[smallest]) {
      smallest = left;
    }
    if (right < n && heap[right] < heap[smallest]) {
      smallest = right;
    }
    if (smallest === i) {
      break;
    }
    const tmp = heap[i];
    heap[i] = heap[smallest];
    heap[smallest] = tmp;
    i = smallest;
  }
}

export function createMinPriorityQueue(
  capacity: number,
  initialValues: readonly number[] = [],
): MinPriorityQueueState {
  const cap = clampInt(capacity, MIN_CAPACITY, MAX_CAPACITY, 6);
  const heap: number[] = [];
  for (const val of initialValues.slice(0, cap)) {
    heap.push(val);
    siftUpMin(heap, heap.length - 1);
  }
  return {
    capacity: cap,
    heap,
    lastOp:
      heap.length > 0
        ? `최소 우선순위 큐 생성 (최솟값 = ${heap[0]})`
        : '빈 최소 우선순위 큐 생성',
    status: 'ok',
    lastDequeued: null,
  };
}

export function minPqEnqueue(
  state: MinPriorityQueueState,
  value: number,
): MinPriorityQueueState {
  if (state.heap.length >= state.capacity) {
    return {
      ...state,
      status: 'overflow',
      lastOp: `오버플로: 우선순위 큐 용량(${state.capacity})이 가득 찼습니다.`,
    };
  }
  const heap = state.heap.slice();
  heap.push(value);
  siftUpMin(heap, heap.length - 1);
  return {
    capacity: state.capacity,
    heap,
    status: 'ok',
    lastOp: `enqueue(${value}) → 힙 정렬 후 최솟값(루트) = ${heap[0]}`,
    lastDequeued: state.lastDequeued,
  };
}

export function minPqDequeueMin(state: MinPriorityQueueState): {
  state: MinPriorityQueueState;
  dequeued: number | null;
} {
  if (state.heap.length === 0) {
    return {
      state: {
        ...state,
        status: 'underflow',
        lastOp: '언더플로: 꺼낼 항목이 없습니다.',
      },
      dequeued: null,
    };
  }
  const heap = state.heap.slice();
  const minVal = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    siftDownMin(heap, 0);
  }
  return {
    state: {
      capacity: state.capacity,
      heap,
      status: 'ok',
      lastOp: `dequeueMin() → 가장 작은 값 ${minVal} 우선 반환`,
      lastDequeued: minVal,
    },
    dequeued: minVal,
  };
}

// --- Application Tracer 1: Bracket Check ---

export interface BracketStackItem {
  char: string;
  index: number;
}

export interface BracketStep {
  index: number;
  char: string;
  stack: BracketStackItem[];
  action:
    | 'init'
    | 'push'
    | 'match'
    | 'skip'
    | 'mismatch'
    | 'done-valid'
    | 'done-unclosed';
  label: string;
  detail: string;
  valid: boolean | null;
  errorIndices: number[];
  matchedPairs: [number, number][];
  done: boolean;
}

const OPEN_BRACKETS = new Set(['(', '[', '{']);
const MATCHING_OPEN: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

export function traceBracketCheck(rawExpr: string): BracketStep[] {
  const chars = Array.from(rawExpr).slice(0, MAX_EXPR_LENGTH);
  const steps: BracketStep[] = [
    {
      index: -1,
      char: '',
      stack: [],
      action: 'init',
      label: '검사 시작',
      detail:
        chars.length === 0
          ? '입력 수식이 비어 있습니다.'
          : `총 ${chars.length}개 문자를 왼쪽부터 스캔하며 여는 괄호를 스택에 push합니다.`,
      valid: null,
      errorIndices: [],
      matchedPairs: [],
      done: false,
    },
  ];

  const stack: BracketStackItem[] = [];
  const matchedPairs: [number, number][] = [];

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (OPEN_BRACKETS.has(ch)) {
      stack.push({ char: ch, index: i });
      steps.push({
        index: i,
        char: ch,
        stack: stack.slice(),
        action: 'push',
        label: `[${i}] '${ch}' push`,
        detail: `여는 괄호 '${ch}'를 스택에 push했습니다 (스택 크기 ${stack.length}).`,
        valid: null,
        errorIndices: [],
        matchedPairs: matchedPairs.slice(),
        done: false,
      });
    } else if (Object.hasOwn(MATCHING_OPEN, ch)) {
      const expected = MATCHING_OPEN[ch];
      if (stack.length === 0) {
        steps.push({
          index: i,
          char: ch,
          stack: [],
          action: 'mismatch',
          label: `[${i}] '${ch}' 불일치`,
          detail: `닫는 괄호 '${ch}'에 대응하는 여는 괄호 '${expected}'가 스택에 없습니다 (빈 스택).`,
          valid: false,
          errorIndices: [i],
          matchedPairs: matchedPairs.slice(),
          done: true,
        });
        return steps;
      }
      const top = stack[stack.length - 1];
      if (top.char !== expected) {
        steps.push({
          index: i,
          char: ch,
          stack: stack.slice(),
          action: 'mismatch',
          label: `[${i}] '${top.char}' ≠ '${ch}'`,
          detail: `스택 최상단 [${top.index}] '${top.char}'와 닫는 괄호 [${i}] '${ch}'의 짝이 맞지 않습니다.`,
          valid: false,
          errorIndices: [top.index, i],
          matchedPairs: matchedPairs.slice(),
          done: true,
        });
        return steps;
      }
      stack.pop();
      matchedPairs.push([top.index, i]);
      steps.push({
        index: i,
        char: ch,
        stack: stack.slice(),
        action: 'match',
        label: `[${i}] '${top.char}${ch}' 짝 일치`,
        detail: `스택에서 [${top.index}] '${top.char}'를 pop하여 [${i}] '${ch}'와 매칭했습니다.`,
        valid: null,
        errorIndices: [],
        matchedPairs: matchedPairs.slice(),
        done: false,
      });
    } else {
      steps.push({
        index: i,
        char: ch,
        stack: stack.slice(),
        action: 'skip',
        label: `[${i}] '${ch === ' ' ? '공백' : ch}' 건너뜀`,
        detail: `괄호가 아닌 문자 '${ch === ' ' ? '공백' : ch}'는 스택 변화 없이 통과합니다.`,
        valid: null,
        errorIndices: [],
        matchedPairs: matchedPairs.slice(),
        done: false,
      });
    }
  }

  if (stack.length === 0) {
    steps.push({
      index: chars.length,
      char: '',
      stack: [],
      action: 'done-valid',
      label: '검사 통과 (올바른 괄호)',
      detail: `스캔 종료 시 스택이 비어 있어 올바른 괄호 수식입니다 (일치 쌍 ${matchedPairs.length}개).`,
      valid: true,
      errorIndices: [],
      matchedPairs: matchedPairs.slice(),
      done: true,
    });
  } else {
    const unclosedChars = stack.map((s) => `'${s.char}'([${s.index}])`).join(', ');
    steps.push({
      index: chars.length,
      char: '',
      stack: stack.slice(),
      action: 'done-unclosed',
      label: `미닫힘 괄호 ${stack.length}개`,
      detail: `스캔 종료 후 닫히지 않은 괄호가 스택에 남아 있습니다: ${unclosedChars}.`,
      valid: false,
      errorIndices: stack.map((s) => s.index),
      matchedPairs: matchedPairs.slice(),
      done: true,
    });
  }

  return steps;
}

// --- Application Tracer 2: Infix -> Postfix (Shunting-Yard) & Evaluation ---

export interface PostfixStep {
  phase: 'init' | 'convert' | 'flush' | 'evaluate' | 'done' | 'error';
  tokenIndex: number;
  token: string;
  opStack: string[];
  output: string[];
  evalStack: number[];
  label: string;
  detail: string;
  error: string | null;
  result: number | null;
  done: boolean;
}

export interface PostfixTraceResult {
  tokens: string[];
  postfixTokens: string[];
  postfixExpr: string;
  result: number | null;
  error: string | null;
  steps: PostfixStep[];
}

const PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
};

function isOperator(token: string): boolean {
  return Object.hasOwn(PRECEDENCE, token);
}

function isIntegerToken(token: string): boolean {
  return /^\d+$/.test(token);
}

function tokenizeInfix(rawExpr: string): {
  tokens: string[];
  error: string | null;
} {
  const expr = rawExpr.slice(0, MAX_EXPR_LENGTH);
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      let end = i + 1;
      while (end < expr.length && expr[end] >= '0' && expr[end] <= '9') {
        end += 1;
      }
      tokens.push(expr.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '(' || ch === ')') {
      tokens.push(ch);
      i += 1;
      continue;
    }
    return {
      tokens,
      error: `허용되지 않는 문자 '${ch}'가 있습니다. 정수, +, -, *, /, (, )만 입력하세요.`,
    };
  }
  if (tokens.length === 0) {
    return { tokens: [], error: '수식이 비어 있습니다.' };
  }
  return { tokens, error: null };
}

export function traceInfixToPostfix(rawExpr: string): PostfixTraceResult {
  const { tokens, error: tokenError } = tokenizeInfix(rawExpr);

  if (tokenError !== null) {
    return {
      tokens,
      postfixTokens: [],
      postfixExpr: '',
      result: null,
      error: tokenError,
      steps: [
        {
          phase: 'error',
          tokenIndex: -1,
          token: '',
          opStack: [],
          output: [],
          evalStack: [],
          label: '수식 오류',
          detail: tokenError,
          error: tokenError,
          result: null,
          done: true,
        },
      ],
    };
  }

  const steps: PostfixStep[] = [
    {
      phase: 'init',
      tokenIndex: -1,
      token: '',
      opStack: [],
      output: [],
      evalStack: [],
      label: '중위 → 후위 변환 시작',
      detail: `토큰 ${tokens.length}개를 션팅 야드(Shunting-yard) 알고리즘으로 후위 표기법으로 바꾼 뒤 스택으로 계산합니다.`,
      error: null,
      result: null,
      done: false,
    },
  ];

  const opStack: string[] = [];
  const output: string[] = [];

  const fail = (
    tokenIndex: number,
    token: string,
    message: string,
    evalStack: number[] = [],
  ): PostfixTraceResult => {
    steps.push({
      phase: 'error',
      tokenIndex,
      token,
      opStack: opStack.slice(),
      output: output.slice(),
      evalStack: evalStack.slice(),
      label: '수식 오류',
      detail: message,
      error: message,
      result: null,
      done: true,
    });
    return {
      tokens,
      postfixTokens: output.slice(),
      postfixExpr: output.join(' '),
      result: null,
      error: message,
      steps,
    };
  };

  let expectOperand = true;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (isIntegerToken(tok)) {
      if (!expectOperand) {
        return fail(
          i,
          tok,
          `연산자 없이 숫자 '${tok}'가 연속으로 등장했습니다.`,
        );
      }
      output.push(tok);
      expectOperand = false;
      steps.push({
        phase: 'convert',
        tokenIndex: i,
        token: tok,
        opStack: opStack.slice(),
        output: output.slice(),
        evalStack: [],
        label: `숫자 ${tok} 출력`,
        detail: `피연산자 ${tok}은(는) 바로 후위 출력열에 추가합니다.`,
        error: null,
        result: null,
        done: false,
      });
    } else if (tok === '(') {
      if (!expectOperand) {
        return fail(
          i,
          tok,
          `여는 괄호 '(' 앞에 연산자가 필요합니다 (암묵적 곱셈 미지원).`,
        );
      }
      opStack.push(tok);
      steps.push({
        phase: 'convert',
        tokenIndex: i,
        token: tok,
        opStack: opStack.slice(),
        output: output.slice(),
        evalStack: [],
        label: `'(' 스택 push`,
        detail: `여는 괄호 '('를 연산자 스택에 push합니다.`,
        error: null,
        result: null,
        done: false,
      });
    } else if (tok === ')') {
      if (expectOperand) {
        return fail(i, tok, `빈 괄호이거나 ')' 앞에 피연산자가 없습니다.`);
      }
      const popped: string[] = [];
      let foundOpen = false;
      while (opStack.length > 0) {
        const top = opStack.pop()!;
        if (top === '(') {
          foundOpen = true;
          break;
        }
        output.push(top);
        popped.push(top);
      }
      if (!foundOpen) {
        return fail(i, tok, `닫는 괄호 ')'에 맞는 여는 괄호 '('가 없습니다.`);
      }
      expectOperand = false;
      steps.push({
        phase: 'convert',
        tokenIndex: i,
        token: tok,
        opStack: opStack.slice(),
        output: output.slice(),
        evalStack: [],
        label: `')' → '('까지 pop`,
        detail:
          popped.length > 0
            ? `연산자 [${popped.join(', ')}]를 출력열로 꺼내고 '('를 버립니다.`
            : `짝이 맞는 '('를 스택에서 제거합니다.`,
        error: null,
        result: null,
        done: false,
      });
    } else if (isOperator(tok)) {
      if (expectOperand) {
        return fail(
          i,
          tok,
          `연산자 '${tok}' 앞에 피연산자가 부족합니다 (단항 부호 미지원).`,
        );
      }
      const popped: string[] = [];
      while (opStack.length > 0) {
        const top = opStack[opStack.length - 1];
        if (isOperator(top) && PRECEDENCE[top] >= PRECEDENCE[tok]) {
          output.push(opStack.pop()!);
          popped.push(top);
        } else {
          break;
        }
      }
      opStack.push(tok);
      expectOperand = true;
      steps.push({
        phase: 'convert',
        tokenIndex: i,
        token: tok,
        opStack: opStack.slice(),
        output: output.slice(),
        evalStack: [],
        label: `연산자 '${tok}' 처리`,
        detail:
          popped.length > 0
            ? `우선순위가 높거나 같은 [${popped.join(', ')}]를 출력 후 '${tok}'를 push합니다.`
            : `연산자 '${tok}' (우선순위 ${PRECEDENCE[tok]})를 스택에 push합니다.`,
        error: null,
        result: null,
        done: false,
      });
    }
  }

  if (expectOperand) {
    return fail(
      tokens.length - 1,
      tokens[tokens.length - 1],
      '수식이 연산자로 끝났습니다.',
    );
  }

  const flushed: string[] = [];
  while (opStack.length > 0) {
    const top = opStack.pop()!;
    if (top === '(') {
      return fail(tokens.length, '(', `닫히지 않은 여는 괄호 '('가 있습니다.`);
    }
    output.push(top);
    flushed.push(top);
  }

  if (flushed.length > 0) {
    steps.push({
      phase: 'flush',
      tokenIndex: tokens.length,
      token: '',
      opStack: [],
      output: output.slice(),
      evalStack: [],
      label: '남은 연산자 비우기',
      detail: `스택에 남은 [${flushed.join(', ')}]를 출력해 후위식 '${output.join(' ')}' 완성.`,
      error: null,
      result: null,
      done: false,
    });
  }

  // Phase 2: Postfix evaluation
  const evalStack: number[] = [];
  for (let i = 0; i < output.length; i += 1) {
    const tok = output[i];
    if (isIntegerToken(tok)) {
      const num = Number(tok);
      evalStack.push(num);
      steps.push({
        phase: 'evaluate',
        tokenIndex: i,
        token: tok,
        opStack: [],
        output: output.slice(),
        evalStack: evalStack.slice(),
        label: `계산: ${tok} push`,
        detail: `피연산자 ${tok}을(를) 계산 스택에 push합니다.`,
        error: null,
        result: null,
        done: false,
      });
    } else if (isOperator(tok)) {
      if (evalStack.length < 2) {
        return fail(i, tok, `연산자 '${tok}' 계산에 필요한 피연산자가 부족합니다.`, evalStack);
      }
      const right = evalStack.pop()!;
      const left = evalStack.pop()!;
      if (tok === '/' && right === 0) {
        return fail(i, tok, '0으로 나눌 수 없습니다.', evalStack);
      }
      let value = 0;
      if (tok === '+') value = left + right;
      else if (tok === '-') value = left - right;
      else if (tok === '*') value = left * right;
      else value = left / right;

      if (!Number.isFinite(value)) {
        return fail(i, tok, '계산 결과가 허용 범위를 벗어났습니다.', evalStack);
      }
      evalStack.push(value);
      steps.push({
        phase: 'evaluate',
        tokenIndex: i,
        token: tok,
        opStack: [],
        output: output.slice(),
        evalStack: evalStack.slice(),
        label: `계산: ${formatNumber(left)} ${tok} ${formatNumber(right)} = ${formatNumber(value)}`,
        detail: `두 값을 pop하여 ${formatNumber(left)} ${tok} ${formatNumber(right)} = ${formatNumber(value)} 계산 후 push합니다.`,
        error: null,
        result: null,
        done: false,
      });
    }
  }

  if (evalStack.length !== 1) {
    return fail(
      output.length,
      '',
      '잘못된 수식입니다. 최종 계산 스택에 값이 하나만 남아야 합니다.',
      evalStack,
    );
  }

  const finalResult = evalStack[0];
  const postfixExpr = output.join(' ');
  steps.push({
    phase: 'done',
    tokenIndex: output.length,
    token: '',
    opStack: [],
    output: output.slice(),
    evalStack: [finalResult],
    label: `완료 · 결과 ${formatNumber(finalResult)}`,
    detail: `후위 표기식 '${postfixExpr}'의 최종 계산 결과는 ${formatNumber(finalResult)}입니다.`,
    error: null,
    result: finalResult,
    done: true,
  });

  return {
    tokens,
    postfixTokens: output,
    postfixExpr,
    result: finalResult,
    error: null,
    steps,
  };
}

// --- Application Tracer 3: 5-Job FIFO Print Queue ---

export interface PrintJob {
  id: string;
  name: string;
  pages: number;
  arrivalSec: number;
}

export interface CompletedPrintJob extends PrintJob {
  startSec: number;
  finishSec: number;
  waitSec: number;
  order: number;
}

export interface PrintQueueStep {
  timeSec: number;
  event: 'init' | 'enqueue' | 'start' | 'complete' | 'done';
  focusJobId: string | null;
  waiting: PrintJob[];
  printing: (PrintJob & { startSec: number; finishSec: number }) | null;
  completed: CompletedPrintJob[];
  label: string;
  detail: string;
  avgWaitSec: number;
  done: boolean;
}

export const PRINT_JOBS: readonly PrintJob[] = [
  { id: 'J1', name: '실험보고서.pdf', pages: 3, arrivalSec: 0 },
  { id: 'J2', name: '알고리즘과제.hwp', pages: 2, arrivalSec: 1 },
  { id: 'J3', name: '동아리포스터.png', pages: 4, arrivalSec: 2 },
  { id: 'J4', name: '발표자료.pptx', pages: 1, arrivalSec: 4 },
  { id: 'J5', name: '요약노트.pdf', pages: 2, arrivalSec: 6 },
];

function computeAvgWait(completed: readonly CompletedPrintJob[]): number {
  if (completed.length === 0) {
    return 0;
  }
  const total = completed.reduce((acc, item) => acc + item.waitSec, 0);
  return Number((total / completed.length).toFixed(2));
}

export function tracePrintQueue(): PrintQueueStep[] {
  const steps: PrintQueueStep[] = [
    {
      timeSec: 0,
      event: 'init',
      focusJobId: null,
      waiting: [],
      printing: null,
      completed: [],
      label: '스풀러 준비 (1장 = 1초)',
      detail:
        '문서 5건이 순서대로 도착할 때 FIFO(선입선출) 프린터 대기열이 처리되는 과정을 추적합니다.',
      avgWaitSec: 0,
      done: false,
    },
  ];

  const pending = PRINT_JOBS.map((job) => ({ ...job }));
  const waiting: PrintJob[] = [];
  const completed: CompletedPrintJob[] = [];
  let printing: (PrintJob & { startSec: number; finishSec: number }) | null =
    null;

  let guard = 0;
  while ((pending.length > 0 || waiting.length > 0 || printing !== null) && guard < 40) {
    guard += 1;
    const nextArrival =
      pending.length > 0 ? pending[0].arrivalSec : Number.POSITIVE_INFINITY;
    const nextFinish =
      printing !== null ? printing.finishSec : Number.POSITIVE_INFINITY;

    if (nextArrival <= nextFinish) {
      const job = pending.shift()!;
      waiting.push(job);
      steps.push({
        timeSec: job.arrivalSec,
        event: 'enqueue',
        focusJobId: job.id,
        waiting: waiting.slice(),
        printing: printing ? { ...printing } : null,
        completed: completed.slice(),
        label: `t=${job.arrivalSec}s · ${job.id} enqueue`,
        detail: `${job.name} (${job.pages}장)이 대기열 뒤(rear)에 추가되었습니다.`,
        avgWaitSec: computeAvgWait(completed),
        done: false,
      });

      if (printing === null && waiting.length > 0) {
        const nextJob = waiting.shift()!;
        printing = {
          ...nextJob,
          startSec: job.arrivalSec,
          finishSec: job.arrivalSec + nextJob.pages,
        };
        steps.push({
          timeSec: job.arrivalSec,
          event: 'start',
          focusJobId: nextJob.id,
          waiting: waiting.slice(),
          printing: { ...printing },
          completed: completed.slice(),
          label: `t=${job.arrivalSec}s · ${nextJob.id} 인쇄 시작`,
          detail: `대기열 맨 앞(front) ${nextJob.name}을 dequeue해 인쇄를 시작합니다 (대기 ${job.arrivalSec - nextJob.arrivalSec}초).`,
          avgWaitSec: computeAvgWait(completed),
          done: false,
        });
      }
    } else if (printing !== null) {
      const now: number = printing.finishSec;
      const doneJob: CompletedPrintJob = {
        id: printing.id,
        name: printing.name,
        pages: printing.pages,
        arrivalSec: printing.arrivalSec,
        startSec: printing.startSec,
        finishSec: now,
        waitSec: printing.startSec - printing.arrivalSec,
        order: completed.length + 1,
      };
      completed.push(doneJob);
      printing = null;
      steps.push({
        timeSec: now,
        event: 'complete',
        focusJobId: doneJob.id,
        waiting: waiting.slice(),
        printing: null,
        completed: completed.slice(),
        label: `t=${now}s · ${doneJob.id} 인쇄 완료`,
        detail: `${doneJob.name} 완료 (${doneJob.order}번째 · 대기 ${doneJob.waitSec}초).`,
        avgWaitSec: computeAvgWait(completed),
        done: false,
      });

      if (waiting.length > 0) {
        const nextJob = waiting.shift()!;
        printing = {
          ...nextJob,
          startSec: now,
          finishSec: now + nextJob.pages,
        };
        steps.push({
          timeSec: now,
          event: 'start',
          focusJobId: nextJob.id,
          waiting: waiting.slice(),
          printing: { ...printing },
          completed: completed.slice(),
          label: `t=${now}s · ${nextJob.id} 인쇄 시작`,
          detail: `대기열 맨 앞(front) ${nextJob.name}을 dequeue해 인쇄합니다 (대기 ${now - nextJob.arrivalSec}초).`,
          avgWaitSec: computeAvgWait(completed),
          done: false,
        });
      }
    }
  }

  const totalTime =
    completed.length > 0 ? completed[completed.length - 1].finishSec : 0;
  const avgWait = computeAvgWait(completed);
  steps.push({
    timeSec: totalTime,
    event: 'done',
    focusJobId: null,
    waiting: [],
    printing: null,
    completed: completed.slice(),
    label: `모든 작업 완료 (총 ${totalTime}초)`,
    detail: `도착 순서 그대로 ${completed.map((j) => j.id).join(' → ')} 순으로 출력 완료. 평균 대기 시간 ${avgWait}초.`,
    avgWaitSec: avgWait,
    done: true,
  });

  return steps;
}

// ============================================================================
// Preset 2: tree-graph
// ============================================================================

export type TreeGraphView = 'adjacency-sync' | 'tree-traversal' | 'mst';
export type TraversalOrder = 'preorder' | 'inorder' | 'postorder' | 'levelorder';
export type MstAlgorithm = 'kruskal' | 'prim';
export type GraphSampleId = 'connected' | 'sparse-tree' | 'disconnected';

export interface TreeGraphParams {
  view: TreeGraphView;
  directed: boolean;
  weighted: boolean;
  traversal: TraversalOrder;
  mstAlgo: MstAlgorithm;
}

const VALID_VIEWS: readonly TreeGraphView[] = [
  'adjacency-sync',
  'tree-traversal',
  'mst',
];
const VALID_TRAVERSALS: readonly TraversalOrder[] = [
  'preorder',
  'inorder',
  'postorder',
  'levelorder',
];
const VALID_MST_ALGOS: readonly MstAlgorithm[] = ['kruskal', 'prim'];

export function createDefaultTreeGraphParams(): TreeGraphParams {
  return {
    view: 'adjacency-sync',
    directed: false,
    weighted: true,
    traversal: 'inorder',
    mstAlgo: 'kruskal',
  };
}

export function parseTreeGraphParams(raw: unknown): TreeGraphParams {
  const defaults = createDefaultTreeGraphParams();
  if (!isPlainRecord(raw)) {
    return defaults;
  }
  const rawView = getOwn(raw, 'view');
  const rawDirected = getOwn(raw, 'directed');
  const rawWeighted = getOwn(raw, 'weighted');
  const rawTraversal = getOwn(raw, 'traversal');
  const rawMstAlgo = getOwn(raw, 'mstAlgo');

  const view =
    typeof rawView === 'string' &&
    (VALID_VIEWS as readonly string[]).includes(rawView)
      ? (rawView as TreeGraphView)
      : defaults.view;

  const directed =
    typeof rawDirected === 'boolean' ? rawDirected : defaults.directed;

  const weighted =
    typeof rawWeighted === 'boolean' ? rawWeighted : defaults.weighted;

  const traversal =
    typeof rawTraversal === 'string' &&
    (VALID_TRAVERSALS as readonly string[]).includes(rawTraversal)
      ? (rawTraversal as TraversalOrder)
      : defaults.traversal;

  const mstAlgo =
    typeof rawMstAlgo === 'string' &&
    (VALID_MST_ALGOS as readonly string[]).includes(rawMstAlgo)
      ? (rawMstAlgo as MstAlgorithm)
      : defaults.mstAlgo;

  return { view, directed, weighted, traversal, mstAlgo };
}

// --- Editable 6-Node Graph ---

export interface GraphNode {
  index: number;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  u: number;
  v: number;
  weight: number;
}

export const GRAPH_NODES: readonly GraphNode[] = [
  { index: 0, label: 'A', x: 74, y: 136 },
  { index: 1, label: 'B', x: 170, y: 54 },
  { index: 2, label: 'C', x: 296, y: 54 },
  { index: 3, label: 'D', x: 388, y: 136 },
  { index: 4, label: 'E', x: 296, y: 218 },
  { index: 5, label: 'F', x: 170, y: 218 },
];

export const GRAPH_NODE_COUNT = GRAPH_NODES.length;

const SAMPLE_GRAPHS: Record<GraphSampleId, readonly GraphEdge[]> = {
  connected: [
    { u: 0, v: 1, weight: 4 },
    { u: 0, v: 5, weight: 2 },
    { u: 1, v: 2, weight: 6 },
    { u: 1, v: 5, weight: 1 },
    { u: 1, v: 4, weight: 5 },
    { u: 2, v: 3, weight: 3 },
    { u: 2, v: 4, weight: 4 },
    { u: 3, v: 4, weight: 7 },
    { u: 4, v: 5, weight: 8 },
  ],
  'sparse-tree': [
    { u: 0, v: 1, weight: 3 },
    { u: 0, v: 5, weight: 5 },
    { u: 1, v: 2, weight: 2 },
    { u: 2, v: 3, weight: 4 },
    { u: 1, v: 4, weight: 6 },
  ],
  disconnected: [
    { u: 0, v: 1, weight: 4 },
    { u: 0, v: 5, weight: 2 },
    { u: 1, v: 5, weight: 5 },
    { u: 2, v: 3, weight: 3 },
    { u: 2, v: 4, weight: 6 },
    { u: 3, v: 4, weight: 1 },
  ],
};

export function getSampleGraphEdges(sampleId: GraphSampleId): GraphEdge[] {
  return SAMPLE_GRAPHS[sampleId].map((edge) => ({ ...edge }));
}

export function normalizeEdges(
  edges: readonly GraphEdge[],
  nodeCount: number,
  directed: boolean,
): GraphEdge[] {
  const map = new Map<string, GraphEdge>();
  for (const edge of edges) {
    if (
      !Number.isInteger(edge.u) ||
      !Number.isInteger(edge.v) ||
      edge.u < 0 ||
      edge.v < 0 ||
      edge.u >= nodeCount ||
      edge.v >= nodeCount ||
      edge.u === edge.v
    ) {
      continue;
    }
    const u = directed ? edge.u : Math.min(edge.u, edge.v);
    const v = directed ? edge.v : Math.max(edge.u, edge.v);
    const weight = clampInt(edge.weight, 1, 9, 3);
    const key = `${u}:${v}`;
    const existing = map.get(key);
    if (!existing || weight < existing.weight) {
      map.set(key, { u, v, weight });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.u - b.u || a.v - b.v);
}

const DEFAULT_EDGE_WEIGHT = 3;

export function toggleOrCycleEdge(
  edges: readonly GraphEdge[],
  u: number,
  v: number,
  directed: boolean,
  weighted: boolean,
  toggleOnly = false,
): GraphEdge[] {
  if (
    u === v ||
    u < 0 ||
    v < 0 ||
    u >= GRAPH_NODE_COUNT ||
    v >= GRAPH_NODE_COUNT
  ) {
    return edges.map((e) => ({ ...e }));
  }
  const cu = directed ? u : Math.min(u, v);
  const cv = directed ? v : Math.max(u, v);
  const normalized = normalizeEdges(edges, GRAPH_NODE_COUNT, directed);
  const idx = normalized.findIndex((e) => e.u === cu && e.v === cv);

  if (idx === -1) {
    normalized.push({ u: cu, v: cv, weight: DEFAULT_EDGE_WEIGHT });
    return normalized.sort((a, b) => a.u - b.u || a.v - b.v);
  }

  if (!weighted || toggleOnly) {
    normalized.splice(idx, 1);
    return normalized;
  }

  const currentWeight = normalized[idx].weight;
  // Cycle: 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> 9 -> 1 -> 2 -> remove
  if (currentWeight === 2) {
    normalized.splice(idx, 1);
  } else {
    const nextWeight = currentWeight >= 9 ? 1 : currentWeight + 1;
    normalized[idx] = { u: cu, v: cv, weight: nextWeight };
  }
  return normalized;
}

export function buildAdjacencyMatrix(
  nodeCount: number,
  edges: readonly GraphEdge[],
  directed: boolean,
  weighted: boolean,
): number[][] {
  const matrix: number[][] = Array.from({ length: nodeCount }, () =>
    Array.from({ length: nodeCount }, () => 0),
  );
  const clean = normalizeEdges(edges, nodeCount, directed);
  for (const edge of clean) {
    const val = weighted ? edge.weight : 1;
    matrix[edge.u][edge.v] = val;
    if (!directed) {
      matrix[edge.v][edge.u] = val;
    }
  }
  return matrix;
}

export interface AdjacencyListEntry {
  to: number;
  weight: number;
}

export function buildAdjacencyList(
  nodeCount: number,
  edges: readonly GraphEdge[],
  directed: boolean,
): AdjacencyListEntry[][] {
  const list: AdjacencyListEntry[][] = Array.from(
    { length: nodeCount },
    () => [],
  );
  const clean = normalizeEdges(edges, nodeCount, directed);
  for (const edge of clean) {
    list[edge.u].push({ to: edge.v, weight: edge.weight });
    if (!directed) {
      list[edge.v].push({ to: edge.u, weight: edge.weight });
    }
  }
  for (const entries of list) {
    entries.sort((a, b) => a.to - b.to);
  }
  return list;
}

export interface VertexDegreeInfo {
  index: number;
  inDegree: number;
  outDegree: number;
  degree: number;
}

export interface GraphStats {
  vertexCount: number;
  edgeCount: number;
  matrixCells: number;
  listEntries: number;
  degrees: VertexDegreeInfo[];
  componentCount: number;
  isConnected: boolean;
  isTree: boolean;
}

export function countConnectedComponents(
  nodeCount: number,
  edges: readonly GraphEdge[],
): number {
  if (nodeCount <= 0) {
    return 0;
  }
  const parent = Array.from({ length: nodeCount }, (_, i) => i);
  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };
  const clean = normalizeEdges(edges, nodeCount, false);
  for (const edge of clean) {
    const ra = find(edge.u);
    const rb = find(edge.v);
    if (ra !== rb) {
      parent[rb] = ra;
    }
  }
  const roots = new Set<number>();
  for (let i = 0; i < nodeCount; i += 1) {
    roots.add(find(i));
  }
  return roots.size;
}

export function computeGraphStats(
  nodeCount: number,
  edges: readonly GraphEdge[],
  directed: boolean,
): GraphStats {
  const clean = normalizeEdges(edges, nodeCount, directed);
  const inDeg = Array.from({ length: nodeCount }, () => 0);
  const outDeg = Array.from({ length: nodeCount }, () => 0);

  for (const edge of clean) {
    outDeg[edge.u] += 1;
    inDeg[edge.v] += 1;
    if (!directed) {
      outDeg[edge.v] += 1;
      inDeg[edge.u] += 1;
    }
  }

  const degrees: VertexDegreeInfo[] = Array.from(
    { length: nodeCount },
    (_, index) => ({
      index,
      inDegree: inDeg[index],
      outDegree: outDeg[index],
      degree: directed ? inDeg[index] + outDeg[index] : outDeg[index],
    }),
  );

  const componentCount = countConnectedComponents(nodeCount, clean);
  const isConnected = componentCount <= 1;
  const isTree = !directed && isConnected && clean.length === nodeCount - 1;

  return {
    vertexCount: nodeCount,
    edgeCount: clean.length,
    matrixCells: nodeCount * nodeCount,
    listEntries: directed
      ? nodeCount + clean.length
      : nodeCount + clean.length * 2,
    degrees,
    componentCount,
    isConnected,
    isTree,
  };
}

// --- Tree, BST & Min-Heap ---

export const MAX_BST_NODES = 11;
export const DEFAULT_BST_VALUES: readonly number[] = [
  50, 30, 70, 20, 40, 60, 80,
];
export const DEFAULT_HEAP_VALUES: readonly number[] = [
  32, 18, 40, 12, 22, 25, 28,
];

export interface BinaryTreeNode {
  id: string;
  value: number;
  index?: number;
  left: BinaryTreeNode | null;
  right: BinaryTreeNode | null;
}

export function buildBst(values: readonly number[]): BinaryTreeNode | null {
  let root: BinaryTreeNode | null = null;
  const seen = new Set<number>();
  let count = 0;

  for (const raw of values) {
    if (count >= MAX_BST_NODES) {
      break;
    }
    if (!Number.isFinite(raw)) {
      continue;
    }
    const val = Math.round(raw);
    if (seen.has(val)) {
      continue;
    }
    seen.add(val);
    count += 1;

    const newNode: BinaryTreeNode = {
      id: `bst-${val}`,
      value: val,
      left: null,
      right: null,
    };

    if (root === null) {
      root = newNode;
      continue;
    }

    let cur = root;
    while (true) {
      if (val < cur.value) {
        if (cur.left === null) {
          cur.left = newNode;
          break;
        }
        cur = cur.left;
      } else {
        if (cur.right === null) {
          cur.right = newNode;
          break;
        }
        cur = cur.right;
      }
    }
  }
  return root;
}

export function insertBstValue(
  values: readonly number[],
  rawValue: number,
): {
  values: number[];
  status: 'inserted' | 'duplicate' | 'full' | 'invalid';
  message: string;
} {
  if (!Number.isFinite(rawValue)) {
    return {
      values: values.slice(),
      status: 'invalid',
      message: '유효한 정수를 입력하세요 (-999 ~ 999).',
    };
  }
  const val = Math.min(999, Math.max(-999, Math.round(rawValue)));
  if (values.includes(val)) {
    return {
      values: values.slice(),
      status: 'duplicate',
      message: `중복 값 거부: ${val}은(는) 이미 BST에 존재합니다.`,
    };
  }
  if (values.length >= MAX_BST_NODES) {
    return {
      values: values.slice(),
      status: 'full',
      message: `최대 노드 수(${MAX_BST_NODES}개)에 도달했습니다. 초기화 후 다시 삽입하세요.`,
    };
  }
  return {
    values: [...values, val],
    status: 'inserted',
    message: `BST에 ${val}을(를) 삽입했습니다 (총 ${values.length + 1}개 노드).`,
  };
}

export interface PositionedTreeNode {
  id: string;
  value: number;
  index?: number;
  depth: number;
  x: number;
  y: number;
}

export interface PositionedTreeEdge {
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  side: 'left' | 'right';
}

export interface BinaryTreeLayout {
  nodes: PositionedTreeNode[];
  edges: PositionedTreeEdge[];
  width: number;
  height: number;
}

export function layoutBinaryTree(root: BinaryTreeNode | null): BinaryTreeLayout {
  if (root === null) {
    return { nodes: [], edges: [], width: 420, height: 180 };
  }
  const padX = 44;
  const padY = 40;
  const rowGap = 62;
  const slots = new Map<string, { col: number; depth: number }>();
  let colCounter = 0;
  let maxDepth = 0;

  const assign = (node: BinaryTreeNode | null, depth: number): void => {
    if (node === null) {
      return;
    }
    assign(node.left, depth + 1);
    slots.set(node.id, { col: colCounter, depth });
    colCounter += 1;
    if (depth > maxDepth) {
      maxDepth = depth;
    }
    assign(node.right, depth + 1);
  };
  assign(root, 0);

  const count = colCounter;
  const minWidth = 420;
  const colGap = count <= 1 ? 0 : Math.max(48, Math.floor((minWidth - padX * 2) / (count - 1)));
  const contentWidth = count <= 1 ? 0 : (count - 1) * colGap;
  const width = Math.max(minWidth, contentWidth + padX * 2);
  const startX = (width - contentWidth) / 2;
  const height = Math.max(190, padY * 2 + maxDepth * rowGap);

  const posMap = new Map<string, PositionedTreeNode>();
  const nodes: PositionedTreeNode[] = [];
  const edges: PositionedTreeEdge[] = [];

  const collect = (node: BinaryTreeNode | null): void => {
    if (node === null) {
      return;
    }
    const slot = slots.get(node.id)!;
    const positioned: PositionedTreeNode = {
      id: node.id,
      value: node.value,
      index: node.index,
      depth: slot.depth,
      x: Math.round(startX + slot.col * colGap),
      y: padY + slot.depth * rowGap,
    };
    posMap.set(node.id, positioned);
    nodes.push(positioned);
    collect(node.left);
    collect(node.right);
  };
  collect(root);

  const collectEdges = (node: BinaryTreeNode | null): void => {
    if (node === null) {
      return;
    }
    const parentPos = posMap.get(node.id)!;
    if (node.left !== null) {
      const childPos = posMap.get(node.left.id)!;
      edges.push({
        fromId: node.id,
        toId: node.left.id,
        x1: parentPos.x,
        y1: parentPos.y,
        x2: childPos.x,
        y2: childPos.y,
        side: 'left',
      });
      collectEdges(node.left);
    }
    if (node.right !== null) {
      const childPos = posMap.get(node.right.id)!;
      edges.push({
        fromId: node.id,
        toId: node.right.id,
        x1: parentPos.x,
        y1: parentPos.y,
        x2: childPos.x,
        y2: childPos.y,
        side: 'right',
      });
      collectEdges(node.right);
    }
  };
  collectEdges(root);

  return { nodes, edges, width, height };
}

export interface TraversalStep {
  order: TraversalOrder;
  activeId: string | null;
  activeValue: number | null;
  visited: number[];
  frontier: number[];
  frontierLabel: string;
  label: string;
  detail: string;
  done: boolean;
}

const ORDER_NAMES: Record<TraversalOrder, string> = {
  preorder: '전위 순회 (Root → L → R)',
  inorder: '중위 순회 (L → Root → R)',
  postorder: '후위 순회 (L → R → Root)',
  levelorder: '레벨 순회 (BFS · 큐)',
};

export function traceTreeTraversal(
  root: BinaryTreeNode | null,
  order: TraversalOrder,
): TraversalStep[] {
  const frontierLabel = order === 'levelorder' ? '대기 큐' : '호출 스택';
  if (root === null) {
    return [
      {
        order,
        activeId: null,
        activeValue: null,
        visited: [],
        frontier: [],
        frontierLabel,
        label: '빈 트리',
        detail: '순회할 노드가 없습니다.',
        done: true,
      },
    ];
  }

  const steps: TraversalStep[] = [
    {
      order,
      activeId: null,
      activeValue: null,
      visited: [],
      frontier: [root.value],
      frontierLabel,
      label: `${ORDER_NAMES[order]} 시작`,
      detail: `루트 노드 ${root.value}부터 ${ORDER_NAMES[order]} 규칙으로 방문합니다.`,
      done: false,
    },
  ];

  const visited: number[] = [];

  if (order === 'levelorder') {
    const queue: BinaryTreeNode[] = [root];
    while (queue.length > 0) {
      const node = queue.shift()!;
      visited.push(node.value);
      if (node.left) queue.push(node.left);
      if (node.right) queue.push(node.right);
      steps.push({
        order,
        activeId: node.id,
        activeValue: node.value,
        visited: visited.slice(),
        frontier: queue.map((q) => q.value),
        frontierLabel,
        label: `방문: ${node.value}`,
        detail: `큐에서 ${node.value}을(를) dequeue해 방문하고 자식 노드를 큐에 enqueue했습니다.`,
        done: false,
      });
    }
  } else {
    const callStack: number[] = [];
    const dfs = (node: BinaryTreeNode | null): void => {
      if (node === null) {
        return;
      }
      callStack.push(node.value);
      if (order === 'preorder') {
        visited.push(node.value);
        steps.push({
          order,
          activeId: node.id,
          activeValue: node.value,
          visited: visited.slice(),
          frontier: callStack.slice(),
          frontierLabel,
          label: `방문: ${node.value}`,
          detail: `현재 루트 ${node.value}을(를) 먼저 방문한 뒤 왼쪽·오른쪽 서브트리로 이동합니다.`,
          done: false,
        });
      }
      dfs(node.left);
      if (order === 'inorder') {
        visited.push(node.value);
        steps.push({
          order,
          activeId: node.id,
          activeValue: node.value,
          visited: visited.slice(),
          frontier: callStack.slice(),
          frontierLabel,
          label: `방문: ${node.value}`,
          detail: `왼쪽 서브트리 방문 후 ${node.value}을(를) 방문합니다 (BST에서는 오름차순!).`,
          done: false,
        });
      }
      dfs(node.right);
      if (order === 'postorder') {
        visited.push(node.value);
        steps.push({
          order,
          activeId: node.id,
          activeValue: node.value,
          visited: visited.slice(),
          frontier: callStack.slice(),
          frontierLabel,
          label: `방문: ${node.value}`,
          detail: `양쪽 자식을 모두 방문한 뒤 ${node.value}을(를) 방문합니다.`,
          done: false,
        });
      }
      callStack.pop();
    };
    dfs(root);
  }

  steps.push({
    order,
    activeId: null,
    activeValue: null,
    visited: visited.slice(),
    frontier: [],
    frontierLabel,
    label: `순회 완료 (${visited.length}개)`,
    detail: `최종 순서: ${visited.join(' → ')}`,
    done: true,
  });

  return steps;
}

export interface BstSearchStep {
  target: number;
  activeId: string | null;
  activeValue: number | null;
  path: number[];
  direction: 'init' | 'left' | 'right' | 'found' | 'miss';
  comparisons: number;
  found: boolean | null;
  label: string;
  detail: string;
  done: boolean;
}

export function traceBstSearch(
  root: BinaryTreeNode | null,
  rawTarget: number,
): BstSearchStep[] {
  const target = Number.isFinite(rawTarget) ? Math.round(rawTarget) : 0;
  if (root === null) {
    return [
      {
        target,
        activeId: null,
        activeValue: null,
        path: [],
        direction: 'miss',
        comparisons: 0,
        found: false,
        label: '미발견 (빈 트리)',
        detail: `트리가 비어 있어 ${target}을(를) 찾을 수 없습니다.`,
        done: true,
      },
    ];
  }

  const steps: BstSearchStep[] = [
    {
      target,
      activeId: null,
      activeValue: null,
      path: [],
      direction: 'init',
      comparisons: 0,
      found: null,
      label: `BST 탐색 시작 (목표 ${target})`,
      detail: `루트 ${root.value}부터 크기 비교(< 왼쪽, > 오른쪽)로 탐색합니다.`,
      done: false,
    },
  ];

  let cur: BinaryTreeNode | null = root;
  const path: number[] = [];
  let comparisons = 0;

  while (cur !== null) {
    comparisons += 1;
    path.push(cur.value);
    if (target === cur.value) {
      steps.push({
        target,
        activeId: cur.id,
        activeValue: cur.value,
        path: path.slice(),
        direction: 'found',
        comparisons,
        found: true,
        label: `발견! ${target} (${comparisons}회 비교)`,
        detail: `목표값 ${target} === 노드 ${cur.value}. 탐색에 성공했습니다.`,
        done: true,
      });
      return steps;
    }
    if (target < cur.value) {
      steps.push({
        target,
        activeId: cur.id,
        activeValue: cur.value,
        path: path.slice(),
        direction: 'left',
        comparisons,
        found: null,
        label: `${target} < ${cur.value} → 왼쪽`,
        detail: `${target}이(가) ${cur.value}보다 작으므로 왼쪽 자식으로 이동합니다.`,
        done: false,
      });
      cur = cur.left;
    } else {
      steps.push({
        target,
        activeId: cur.id,
        activeValue: cur.value,
        path: path.slice(),
        direction: 'right',
        comparisons,
        found: null,
        label: `${target} > ${cur.value} → 오른쪽`,
        detail: `${target}이(가) ${cur.value}보다 크므로 오른쪽 자식으로 이동합니다.`,
        done: false,
      });
      cur = cur.right;
    }
  }

  steps.push({
    target,
    activeId: null,
    activeValue: null,
    path: path.slice(),
    direction: 'miss',
    comparisons,
    found: false,
    label: `미발견 (${comparisons}회 비교)`,
    detail: `자식 노드가 null에 도달해 목표값 ${target}은(는) 트리에 없습니다.`,
    done: true,
  });

  return steps;
}

export interface HeapNodeMeta {
  index: number;
  value: number;
  parentIndex: number | null;
  leftIndex: number | null;
  rightIndex: number | null;
}

export interface MinHeapResult {
  heap: number[];
  nodes: HeapNodeMeta[];
  layout: BinaryTreeLayout;
}

export function buildMinHeap(values: readonly number[]): MinHeapResult {
  const heap: number[] = [];
  for (const raw of values) {
    if (heap.length >= MAX_BST_NODES) {
      break;
    }
    if (!Number.isFinite(raw)) {
      continue;
    }
    heap.push(Math.round(raw));
  }
  // Bottom-up Floyd heapify: guarantees heap[parent] <= heap[child]
  for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i -= 1) {
    siftDownMin(heap, i);
  }

  const nodes: HeapNodeMeta[] = heap.map((value, i) => ({
    index: i,
    value,
    parentIndex: i === 0 ? null : Math.floor((i - 1) / 2),
    leftIndex: 2 * i + 1 < heap.length ? 2 * i + 1 : null,
    rightIndex: 2 * i + 2 < heap.length ? 2 * i + 2 : null,
  }));

  const buildTree = (i: number): BinaryTreeNode | null => {
    if (i >= heap.length) {
      return null;
    }
    return {
      id: `heap-${i}`,
      value: heap[i],
      index: i,
      left: buildTree(2 * i + 1),
      right: buildTree(2 * i + 2),
    };
  };

  const layout = layoutBinaryTree(buildTree(0));
  return { heap, nodes, layout };
}

export function extractMinFromHeap(heap: readonly number[]): {
  nextHeap: number[];
  extracted: number | null;
} {
  if (heap.length === 0) {
    return { nextHeap: [], extracted: null };
  }
  const copy = heap.slice();
  const extracted = copy[0];
  const last = copy.pop()!;
  if (copy.length > 0) {
    copy[0] = last;
    siftDownMin(copy, 0);
  }
  return { nextHeap: copy, extracted };
}

// --- Minimum Spanning Tree (Kruskal & Prim with Disconnected Forest Guard) ---

export interface MstStep {
  algo: MstAlgorithm;
  candidateEdge: GraphEdge | null;
  decision: 'init' | 'accept' | 'reject-cycle' | 'next-component' | 'done';
  acceptedEdges: GraphEdge[];
  rejectedEdges: GraphEdge[];
  visitedNodes: number[];
  totalWeight: number;
  componentCount: number;
  isConnected: boolean;
  label: string;
  detail: string;
  done: boolean;
}

export interface MstTraceResult {
  algo: MstAlgorithm;
  sortedEdges: GraphEdge[];
  steps: MstStep[];
  acceptedEdges: GraphEdge[];
  rejectedEdges: GraphEdge[];
  totalWeight: number;
  isConnected: boolean;
  componentCount: number;
}

function edgeName(edge: GraphEdge): string {
  const a = GRAPH_NODES[edge.u]?.label ?? String(edge.u);
  const b = GRAPH_NODES[edge.v]?.label ?? String(edge.v);
  return `${a}–${b}(${edge.weight})`;
}

export function edgeKeyUndirected(u: number, v: number): string {
  return u < v ? `${u}:${v}` : `${v}:${u}`;
}

export function traceKruskal(
  nodeCount: number,
  edges: readonly GraphEdge[],
): MstTraceResult {
  const safeCount = Math.max(0, Math.floor(nodeCount));
  const undirected = normalizeEdges(edges, safeCount, false);
  const sortedEdges = undirected
    .slice()
    .sort((a, b) => a.weight - b.weight || a.u - b.u || a.v - b.v);

  const componentCount = countConnectedComponents(safeCount, sortedEdges);
  const isConnected = componentCount <= 1;

  const parent = Array.from({ length: safeCount }, (_, i) => i);
  const rank = Array.from({ length: safeCount }, () => 0);

  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };

  const union = (a: number, b: number): boolean => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) {
      return false;
    }
    if (rank[ra] < rank[rb]) {
      parent[ra] = rb;
    } else if (rank[ra] > rank[rb]) {
      parent[rb] = ra;
    } else {
      parent[rb] = ra;
      rank[ra] += 1;
    }
    return true;
  };

  const acceptedEdges: GraphEdge[] = [];
  const rejectedEdges: GraphEdge[] = [];
  const visitedSet = new Set<number>();
  let totalWeight = 0;

  const steps: MstStep[] = [
    {
      algo: 'kruskal',
      candidateEdge: null,
      decision: 'init',
      acceptedEdges: [],
      rejectedEdges: [],
      visitedNodes: [],
      totalWeight: 0,
      componentCount,
      isConnected,
      label: 'Kruskal 시작 (간선 오름차순 정렬)',
      detail: `무방향 간선 ${sortedEdges.length}개를 가중치 오름차순으로 정렬했습니다. Union-Find로 사이클을 검사합니다.`,
      done: false,
    },
  ];

  for (const edge of sortedEdges) {
    if (union(edge.u, edge.v)) {
      acceptedEdges.push(edge);
      visitedSet.add(edge.u);
      visitedSet.add(edge.v);
      totalWeight += edge.weight;
      steps.push({
        algo: 'kruskal',
        candidateEdge: edge,
        decision: 'accept',
        acceptedEdges: acceptedEdges.slice(),
        rejectedEdges: rejectedEdges.slice(),
        visitedNodes: Array.from(visitedSet).sort((a, b) => a - b),
        totalWeight,
        componentCount,
        isConnected,
        label: `채택: ${edgeName(edge)}`,
        detail: `서로 다른 집합을 연결하므로 ${edgeName(edge)}를 채택합니다 (누적 가중치 ${totalWeight}).`,
        done: false,
      });
    } else {
      rejectedEdges.push(edge);
      steps.push({
        algo: 'kruskal',
        candidateEdge: edge,
        decision: 'reject-cycle',
        acceptedEdges: acceptedEdges.slice(),
        rejectedEdges: rejectedEdges.slice(),
        visitedNodes: Array.from(visitedSet).sort((a, b) => a - b),
        totalWeight,
        componentCount,
        isConnected,
        label: `제외(사이클): ${edgeName(edge)}`,
        detail: `이미 같은 집합에 속해 사이클이 생기므로 ${edgeName(edge)}를 제외합니다.`,
        done: false,
      });
    }
  }

  steps.push({
    algo: 'kruskal',
    candidateEdge: null,
    decision: 'done',
    acceptedEdges: acceptedEdges.slice(),
    rejectedEdges: rejectedEdges.slice(),
    visitedNodes: Array.from({ length: safeCount }, (_, i) => i),
    totalWeight,
    componentCount,
    isConnected,
    label: isConnected
      ? `MST 완성 · 총 가중치 ${totalWeight}`
      : `최소 신장 숲 완성 (${componentCount}개 요소 · 가중치 ${totalWeight})`,
    detail: isConnected
      ? `간선 ${acceptedEdges.length}개(V-1) 선택, 총 가중치 ${totalWeight}.`
      : `비연결 그래프(연결 요소 ${componentCount}개)이므로 단일 신장 트리 대신 간선 ${acceptedEdges.length}개의 최소 신장 숲(Forest)을 구성했습니다.`,
    done: true,
  });

  return {
    algo: 'kruskal',
    sortedEdges,
    steps,
    acceptedEdges,
    rejectedEdges,
    totalWeight,
    isConnected,
    componentCount,
  };
}

export function tracePrim(
  nodeCount: number,
  edges: readonly GraphEdge[],
  startIndex = 0,
): MstTraceResult {
  const safeCount = Math.max(0, Math.floor(nodeCount));
  const undirected = normalizeEdges(edges, safeCount, false);
  const sortedEdges = undirected
    .slice()
    .sort((a, b) => a.weight - b.weight || a.u - b.u || a.v - b.v);

  const componentCount = countConnectedComponents(safeCount, sortedEdges);
  const isConnected = componentCount <= 1;

  if (safeCount === 0) {
    return {
      algo: 'prim',
      sortedEdges: [],
      steps: [
        {
          algo: 'prim',
          candidateEdge: null,
          decision: 'done',
          acceptedEdges: [],
          rejectedEdges: [],
          visitedNodes: [],
          totalWeight: 0,
          componentCount: 0,
          isConnected: true,
          label: '정점 없음',
          detail: '그래프에 정점이 없습니다.',
          done: true,
        },
      ],
      acceptedEdges: [],
      rejectedEdges: [],
      totalWeight: 0,
      isConnected: true,
      componentCount: 0,
    };
  }

  const start = clampInt(startIndex, 0, safeCount - 1, 0);
  const visited = new Set<number>([start]);
  const acceptedKeys = new Set<string>();
  const acceptedEdges: GraphEdge[] = [];
  const rejectedEdges: GraphEdge[] = [];
  const rejectedKeys = new Set<string>();
  let totalWeight = 0;

  const startLabel = GRAPH_NODES[start]?.label ?? String(start);
  const steps: MstStep[] = [
    {
      algo: 'prim',
      candidateEdge: null,
      decision: 'init',
      acceptedEdges: [],
      rejectedEdges: [],
      visitedNodes: [start],
      totalWeight: 0,
      componentCount,
      isConnected,
      label: `Prim 시작 (정점 ${startLabel})`,
      detail: `방문 집합 {${startLabel}}에서 미방문 정점으로 향하는 최소 가중치 간선을 반복 선택합니다.`,
      done: false,
    },
  ];

  // Bounded strictly by safeCount vertex additions (prevents infinite loops on disconnected graphs)
  while (visited.size < safeCount) {
    let bestEdge: GraphEdge | null = null;
    for (const edge of sortedEdges) {
      const uIn = visited.has(edge.u);
      const vIn = visited.has(edge.v);
      if (uIn !== vIn) {
        bestEdge = edge; // sortedEdges is already sorted by (weight, u, v)
        break;
      }
    }

    if (bestEdge === null) {
      // No crossing edge: jump to next unvisited connected component
      let nextStart = -1;
      for (let i = 0; i < safeCount; i += 1) {
        if (!visited.has(i)) {
          nextStart = i;
          break;
        }
      }
      if (nextStart === -1) {
        break;
      }
      visited.add(nextStart);
      const nextLabel = GRAPH_NODES[nextStart]?.label ?? String(nextStart);
      steps.push({
        algo: 'prim',
        candidateEdge: null,
        decision: 'next-component',
        acceptedEdges: acceptedEdges.slice(),
        rejectedEdges: rejectedEdges.slice(),
        visitedNodes: Array.from(visited).sort((a, b) => a - b),
        totalWeight,
        componentCount,
        isConnected,
        label: `비연결 요소 이동 → ${nextLabel}`,
        detail: `연결된 교차 간선이 없어 분리된 연결 요소의 정점 ${nextLabel}에서 최소 신장 숲 탐색을 이어갑니다.`,
        done: false,
      });
      continue;
    }

    const newlyAdded = visited.has(bestEdge.u) ? bestEdge.v : bestEdge.u;
    visited.add(newlyAdded);
    acceptedEdges.push(bestEdge);
    acceptedKeys.add(edgeKeyUndirected(bestEdge.u, bestEdge.v));
    totalWeight += bestEdge.weight;

    // Track non-accepted edges that now close cycles inside visited set
    for (const edge of sortedEdges) {
      const key = edgeKeyUndirected(edge.u, edge.v);
      if (
        !acceptedKeys.has(key) &&
        !rejectedKeys.has(key) &&
        visited.has(edge.u) &&
        visited.has(edge.v)
      ) {
        rejectedKeys.add(key);
        rejectedEdges.push(edge);
      }
    }

    const addedLabel = GRAPH_NODES[newlyAdded]?.label ?? String(newlyAdded);
    steps.push({
      algo: 'prim',
      candidateEdge: bestEdge,
      decision: 'accept',
      acceptedEdges: acceptedEdges.slice(),
      rejectedEdges: rejectedEdges.slice(),
      visitedNodes: Array.from(visited).sort((a, b) => a - b),
      totalWeight,
      componentCount,
      isConnected,
      label: `채택: ${edgeName(bestEdge)} → ${addedLabel}`,
      detail: `최소 교차 간선 ${edgeName(bestEdge)}를 선택해 정점 ${addedLabel}을(를) 포함합니다 (누적 ${totalWeight}).`,
      done: false,
    });
  }

  steps.push({
    algo: 'prim',
    candidateEdge: null,
    decision: 'done',
    acceptedEdges: acceptedEdges.slice(),
    rejectedEdges: rejectedEdges.slice(),
    visitedNodes: Array.from(visited).sort((a, b) => a - b),
    totalWeight,
    componentCount,
    isConnected,
    label: isConnected
      ? `MST 완성 · 총 가중치 ${totalWeight}`
      : `최소 신장 숲 완성 (${componentCount}개 요소 · 가중치 ${totalWeight})`,
    detail: isConnected
      ? `간선 ${acceptedEdges.length}개(V-1) 선택, 총 가중치 ${totalWeight}.`
      : `비연결 그래프(연결 요소 ${componentCount}개)이므로 단일 신장 트리 대신 간선 ${acceptedEdges.length}개의 최소 신장 숲(Forest)을 구성했습니다.`,
    done: true,
  });

  return {
    algo: 'prim',
    sortedEdges,
    steps,
    acceptedEdges,
    rejectedEdges,
    totalWeight,
    isConnected,
    componentCount,
  };
}
