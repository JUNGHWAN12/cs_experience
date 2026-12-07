export type RecursionStackPresetId =
  | 'call-stack-trace'
  | 'recursion-vs-iteration';

export type CallStackExample =
  | 'factorial'
  | 'sum-to'
  | 'scope-chain'
  | 'missing-base';

export type RecursionCompareExample = 'fibonacci' | 'hanoi';

export type PegId = 'A' | 'B' | 'C';

export const MAX_SAFE_DEPTH = 12;
export const GLOBAL_BONUS_VALUE = 5;

export interface CallStackParams {
  example: CallStackExample;
  n: number;
}

export interface RecursionCompareParams {
  example: RecursionCompareExample;
  n: number;
  memoized: boolean;
  hanoiDisks: number;
}

export interface CallStackRangeMeta {
  min: number;
  max: number;
  defaultN: number;
  label: string;
  paramLabel: string;
  unit: string;
}

export const CALL_STACK_EXAMPLES: Record<CallStackExample, CallStackRangeMeta> =
  {
    factorial: {
      min: 0,
      max: 8,
      defaultN: 5,
      label: '팩토리얼',
      paramLabel: '입력값 n',
      unit: '',
    },
    'sum-to': {
      min: 1,
      max: 10,
      defaultN: 5,
      label: '1..n 합계',
      paramLabel: '입력값 n',
      unit: '',
    },
    'scope-chain': {
      min: 1,
      max: 100,
      defaultN: 82,
      label: '지역·전역·매개변수',
      paramLabel: '원점수 base',
      unit: '점',
    },
    'missing-base': {
      min: 3,
      max: 8,
      defaultN: 5,
      label: '기저 조건 누락(오버플로)',
      paramLabel: '시작 인수 n',
      unit: '',
    },
  };

export const CALL_STACK_EXAMPLE_ORDER: readonly CallStackExample[] = [
  'factorial',
  'sum-to',
  'scope-chain',
  'missing-base',
];

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function getOwn(raw: unknown, key: string): unknown {
  if (!isPlainRecord(raw)) {
    return undefined;
  }
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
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
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function isCallStackExample(value: unknown): value is CallStackExample {
  return (
    value === 'factorial' ||
    value === 'sum-to' ||
    value === 'scope-chain' ||
    value === 'missing-base'
  );
}

function isRecursionCompareExample(
  value: unknown,
): value is RecursionCompareExample {
  return value === 'fibonacci' || value === 'hanoi';
}

export function parseCallStackParams(raw: unknown): CallStackParams {
  const rawExample = getOwn(raw, 'example');
  const example: CallStackExample = isCallStackExample(rawExample)
    ? rawExample
    : 'factorial';
  const range = CALL_STACK_EXAMPLES[example];
  const n = clampInt(getOwn(raw, 'n'), range.min, range.max, range.defaultN);
  return { example, n };
}

export function parseRecursionCompareParams(
  raw: unknown,
): RecursionCompareParams {
  const rawExample = getOwn(raw, 'example');
  const example: RecursionCompareExample = isRecursionCompareExample(rawExample)
    ? rawExample
    : 'fibonacci';
  const rawMemo = getOwn(raw, 'memoized');
  const memoized = typeof rawMemo === 'boolean' ? rawMemo : false;
  const maxN = memoized ? 10 : 8;
  const n = clampInt(getOwn(raw, 'n'), 0, maxN, 6);
  const hanoiDisks = clampInt(getOwn(raw, 'hanoiDisks'), 1, 5, 3);
  return { example, n, memoized, hanoiDisks };
}

// ---------------------------------------------------------------------------
// Preset 1: Call Stack Trace Engine
// ---------------------------------------------------------------------------

export interface VarBinding {
  name: string;
  value: string;
  note?: string;
}

export type FrameStatus = 'active' | 'waiting' | 'returning';

export interface StackFrame {
  id: number;
  fnName: string;
  callExpr: string;
  params: VarBinding[];
  locals: VarBinding[];
  status: FrameStatus;
  returnValue?: string;
  returnTarget: string;
}

export type CallStackEventType =
  | 'call'
  | 'base'
  | 'return'
  | 'overflow'
  | 'done';

export interface CallStackStep {
  stepIndex: number;
  frames: StackFrame[];
  globals: VarBinding[];
  activeLine: number;
  eventType: CallStackEventType;
  callCount: number;
  maxDepth: number;
  message: string;
}

export interface CallStackTraceResult {
  example: CallStackExample;
  n: number;
  codeLines: readonly string[];
  steps: CallStackStep[];
  finalResult: string | null;
  overflow: boolean;
  totalCalls: number;
  maxDepth: number;
}

export interface ScopeChainOutcome {
  bonus: number;
  adjusted: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export function computeScopeChainGrade(score: number): ScopeChainOutcome {
  const safeScore = clampInt(score, 1, 100, 82);
  const adjusted = Math.min(100, safeScore + GLOBAL_BONUS_VALUE);
  let grade: 'A' | 'B' | 'C' | 'D' | 'F' = 'F';
  if (adjusted >= 90) {
    grade = 'A';
  } else if (adjusted >= 80) {
    grade = 'B';
  } else if (adjusted >= 70) {
    grade = 'C';
  } else if (adjusted >= 60) {
    grade = 'D';
  }
  return { bonus: GLOBAL_BONUS_VALUE, adjusted, grade };
}

function cloneFrames(frames: readonly StackFrame[]): StackFrame[] {
  return frames.map((frame) => ({
    ...frame,
    params: frame.params.map((item) => ({ ...item })),
    locals: frame.locals.map((item) => ({ ...item })),
  }));
}

function cloneGlobals(globals: readonly VarBinding[]): VarBinding[] {
  return globals.map((item) => ({ ...item }));
}

const FACTORIAL_CODE: readonly string[] = [
  'function fact(n):              // 매개변수 n 정의',
  '  if n <= 0:                   // 기저 조건 검사',
  '    return 1                   // 반환값 1',
  '  sub = fact(n - 1)            // 재귀 호출 (인수 n - 1)',
  '  res = n * sub                // 지역 변수 res 계산',
  '  return res                   // 호출자로 반환',
];

const SUM_TO_CODE: readonly string[] = [
  'function sumTo(n):             // 매개변수 n 정의',
  '  if n <= 1:                   // 기저 조건 검사',
  '    return 1                   // 반환값 1',
  '  rest = sumTo(n - 1)          // 재귀 호출 (인수 n - 1)',
  '  total = n + rest             // 지역 변수 total 누적',
  '  return total                 // 호출자로 반환',
];

const MISSING_BASE_CODE: readonly string[] = [
  'function broken(n):            // 매개변수 n 정의',
  '  // 기저 조건 (if n <= 0) 누락!',
  '  return n * broken(n - 1)     // 종료 없는 재귀 호출',
];

function buildScopeChainCode(baseScore: number): readonly string[] {
  return [
    `global BONUS = ${GLOBAL_BONUS_VALUE}               // 전역 변수 (스택 외부 공유)`,
    'function applyBonus(raw):      // 매개변수 raw',
    '  capped = min(100, raw + BONUS) // 전역 BONUS 읽기',
    '  return capped                // 반환값 전달',
    'function calcGrade(score):     // 매개변수 score',
    '  adjusted = applyBonus(score) // 인수 score 전달',
    '  grade = toLetter(adjusted)   // 지역 변수 grade',
    '  return grade                 // 반환값 전달',
    'function main():               // 진입 함수 호출',
    `  base = ${baseScore}                    // 지역 변수 base`,
    '  final = calcGrade(base)      // 인수 base 전달',
    '  return final                 // 최종 반환',
  ];
}

function traceFactorial(n: number): CallStackTraceResult {
  const safeN = clampInt(n, 0, 8, 5);
  const stack: StackFrame[] = [];
  const steps: CallStackStep[] = [];
  let nextId = 1;
  let callCount = 0;
  let maxDepth = 0;

  const pushStep = (
    activeLine: number,
    eventType: CallStackEventType,
    message: string,
  ) => {
    steps.push({
      stepIndex: steps.length,
      frames: cloneFrames(stack),
      globals: [],
      activeLine,
      eventType,
      callCount,
      maxDepth,
      message,
    });
  };

  for (let k = safeN; k >= 0; k -= 1) {
    if (stack.length > 0) {
      stack[stack.length - 1].status = 'waiting';
    }
    const isRoot = k === safeN;
    callCount += 1;
    stack.push({
      id: nextId++,
      fnName: 'fact',
      callExpr: `fact(${k})`,
      params: [
        {
          name: 'n',
          value: String(k),
          note: isRoot ? `최초 인수 ${k}` : `인수 ${k + 1} - 1`,
        },
      ],
      locals: [
        { name: 'sub', value: k === 0 ? '미사용' : '대기 중' },
        { name: 'res', value: '—' },
      ],
      status: 'active',
      returnTarget: isRoot ? '호출자(전역)' : `fact(${k + 1}).sub`,
    });
    maxDepth = Math.max(maxDepth, stack.length);
    pushStep(
      isRoot ? 1 : 4,
      'call',
      isRoot
        ? `fact(${k}) 호출: 새 스택 프레임 push (매개변수 n = ${k}).`
        : `fact(${k + 1})가 인수 ${k}를 전달해 fact(${k})를 호출했습니다 (깊이 ${stack.length}).`,
    );
  }

  let acc = 1;
  const baseFrame = stack[stack.length - 1];
  baseFrame.status = 'returning';
  baseFrame.returnValue = '1';
  pushStep(
    3,
    'base',
    '기저 조건 n <= 0 충족: fact(0)가 더 이상 호출하지 않고 1을 반환합니다.',
  );

  for (let k = 1; k <= safeN; k += 1) {
    stack.pop();
    const prevVal = acc;
    acc = k * prevVal;
    const top = stack[stack.length - 1];
    top.locals = [
      { name: 'sub', value: String(prevVal) },
      { name: 'res', value: `${acc}` },
    ];
    top.status = 'returning';
    top.returnValue = String(acc);
    pushStep(
      6,
      'return',
      `fact(${k - 1}) pop → fact(${k})가 sub = ${prevVal}을 받아 res = ${k} × ${prevVal} = ${acc}을 반환합니다.`,
    );
  }

  stack.pop();
  pushStep(
    safeN === 0 ? 3 : 6,
    'done',
    `fact(${safeN}) 프레임까지 모두 해제되어 호출 스택이 비었습니다. 최종 반환값은 ${acc}입니다.`,
  );

  return {
    example: 'factorial',
    n: safeN,
    codeLines: FACTORIAL_CODE,
    steps,
    finalResult: String(acc),
    overflow: false,
    totalCalls: callCount,
    maxDepth,
  };
}

function traceSumTo(n: number): CallStackTraceResult {
  const safeN = clampInt(n, 1, 10, 5);
  const stack: StackFrame[] = [];
  const steps: CallStackStep[] = [];
  let nextId = 1;
  let callCount = 0;
  let maxDepth = 0;

  const pushStep = (
    activeLine: number,
    eventType: CallStackEventType,
    message: string,
  ) => {
    steps.push({
      stepIndex: steps.length,
      frames: cloneFrames(stack),
      globals: [],
      activeLine,
      eventType,
      callCount,
      maxDepth,
      message,
    });
  };

  for (let k = safeN; k >= 1; k -= 1) {
    if (stack.length > 0) {
      stack[stack.length - 1].status = 'waiting';
    }
    const isRoot = k === safeN;
    callCount += 1;
    stack.push({
      id: nextId++,
      fnName: 'sumTo',
      callExpr: `sumTo(${k})`,
      params: [
        {
          name: 'n',
          value: String(k),
          note: isRoot ? `최초 인수 ${k}` : `인수 ${k + 1} - 1`,
        },
      ],
      locals: [
        { name: 'rest', value: k === 1 ? '미사용' : '대기 중' },
        { name: 'total', value: '—' },
      ],
      status: 'active',
      returnTarget: isRoot ? '호출자(전역)' : `sumTo(${k + 1}).rest`,
    });
    maxDepth = Math.max(maxDepth, stack.length);
    pushStep(
      isRoot ? 1 : 4,
      'call',
      isRoot
        ? `sumTo(${k}) 호출: 새 스택 프레임 push (매개변수 n = ${k}).`
        : `sumTo(${k + 1})가 인수 ${k}로 sumTo(${k})를 호출했습니다 (깊이 ${stack.length}).`,
    );
  }

  let acc = 1;
  const baseFrame = stack[stack.length - 1];
  baseFrame.status = 'returning';
  baseFrame.returnValue = '1';
  pushStep(
    3,
    'base',
    '기저 조건 n <= 1 충족: sumTo(1)이 1을 반환하며 역순 해제를 시작합니다.',
  );

  for (let k = 2; k <= safeN; k += 1) {
    stack.pop();
    const prevVal = acc;
    acc = k + prevVal;
    const top = stack[stack.length - 1];
    top.locals = [
      { name: 'rest', value: String(prevVal) },
      { name: 'total', value: String(acc) },
    ];
    top.status = 'returning';
    top.returnValue = String(acc);
    pushStep(
      6,
      'return',
      `sumTo(${k - 1}) pop → sumTo(${k})가 rest = ${prevVal}을 받아 total = ${k} + ${prevVal} = ${acc}을 반환합니다.`,
    );
  }

  stack.pop();
  pushStep(
    safeN === 1 ? 3 : 6,
    'done',
    `모든 프레임이 해제되었습니다. 1부터 ${safeN}까지의 합은 ${acc}입니다.`,
  );

  return {
    example: 'sum-to',
    n: safeN,
    codeLines: SUM_TO_CODE,
    steps,
    finalResult: String(acc),
    overflow: false,
    totalCalls: callCount,
    maxDepth,
  };
}

function traceScopeChain(baseScore: number): CallStackTraceResult {
  const safeScore = clampInt(baseScore, 1, 100, 82);
  const outcome = computeScopeChainGrade(safeScore);
  const globals: VarBinding[] = [
    {
      name: 'BONUS',
      value: String(outcome.bonus),
      note: '모든 함수에서 참조 가능',
    },
  ];
  const stack: StackFrame[] = [];
  const steps: CallStackStep[] = [];
  let callCount = 0;
  let maxDepth = 0;

  const pushStep = (
    activeLine: number,
    eventType: CallStackEventType,
    message: string,
  ) => {
    steps.push({
      stepIndex: steps.length,
      frames: cloneFrames(stack),
      globals: cloneGlobals(globals),
      activeLine,
      eventType,
      callCount,
      maxDepth,
      message,
    });
  };

  callCount += 1;
  stack.push({
    id: 1,
    fnName: 'main',
    callExpr: 'main()',
    params: [],
    locals: [
      { name: 'base', value: String(safeScore), note: 'main 전용 지역 변수' },
      { name: 'final', value: '대기 중' },
    ],
    status: 'active',
    returnTarget: '프로그램 종료',
  });
  maxDepth = 1;
  pushStep(
    10,
    'call',
    `전역 변수 BONUS = ${outcome.bonus}는 스택 밖에 저장됩니다. main() 프레임에 지역 변수 base = ${safeScore}를 생성했습니다.`,
  );

  stack[0].status = 'waiting';
  callCount += 1;
  stack.push({
    id: 2,
    fnName: 'calcGrade',
    callExpr: `calcGrade(${safeScore})`,
    params: [
      {
        name: 'score',
        value: String(safeScore),
        note: `인수 base(${safeScore}) 복사`,
      },
    ],
    locals: [
      { name: 'adjusted', value: '대기 중' },
      { name: 'grade', value: '—' },
    ],
    status: 'active',
    returnTarget: 'main.final',
  });
  maxDepth = 2;
  pushStep(
    11,
    'call',
    `main()이 인수 base(${safeScore})를 넘겨 calcGrade(score)를 호출했습니다. 매개변수 score는 calcGrade의 독립된 지역 저장소입니다.`,
  );

  stack[1].status = 'waiting';
  callCount += 1;
  stack.push({
    id: 3,
    fnName: 'applyBonus',
    callExpr: `applyBonus(${safeScore})`,
    params: [
      {
        name: 'raw',
        value: String(safeScore),
        note: `인수 score(${safeScore}) 복사`,
      },
    ],
    locals: [{ name: 'capped', value: '대기 중' }],
    status: 'active',
    returnTarget: 'calcGrade.adjusted',
  });
  maxDepth = 3;
  pushStep(
    6,
    'call',
    `calcGrade()가 인수 score(${safeScore})로 applyBonus(raw)를 호출했습니다 (깊이 3).`,
  );

  stack[2].locals = [
    {
      name: 'capped',
      value: String(outcome.adjusted),
      note: `min(100, ${safeScore} + BONUS)`,
    },
  ];
  pushStep(
    3,
    'base',
    `applyBonus()가 스택 외부의 전역 변수 BONUS(${outcome.bonus})를 읽어 지역 변수 capped = ${outcome.adjusted}을 계산했습니다. main.base(${safeScore})는 변하지 않습니다.`,
  );

  stack[2].status = 'returning';
  stack[2].returnValue = String(outcome.adjusted);
  pushStep(
    4,
    'return',
    `applyBonus()가 반환값 ${outcome.adjusted}을 calcGrade.adjusted로 전달합니다.`,
  );

  stack.pop();
  stack[1].status = 'returning';
  stack[1].locals = [
    { name: 'adjusted', value: String(outcome.adjusted) },
    { name: 'grade', value: `'${outcome.grade}'` },
  ];
  stack[1].returnValue = `'${outcome.grade}'`;
  pushStep(
    8,
    'return',
    `applyBonus() 프레임이 해제(pop)되고, calcGrade()가 adjusted = ${outcome.adjusted} → grade = '${outcome.grade}'를 계산해 반환합니다.`,
  );

  stack.pop();
  stack[0].status = 'returning';
  stack[0].locals = [
    { name: 'base', value: String(safeScore), note: '원본 유지' },
    { name: 'final', value: `'${outcome.grade}'` },
  ];
  stack[0].returnValue = `'${outcome.grade}'`;
  pushStep(
    12,
    'return',
    `calcGrade() pop → main()이 final = '${outcome.grade}'를 받았습니다. 지역 변수 base는 여전히 ${safeScore}입니다.`,
  );

  stack.pop();
  pushStep(
    12,
    'done',
    `모든 스택 프레임(지역 변수·매개변수)이 해제되었지만, 전역 변수 BONUS = ${outcome.bonus}는 전역 메모리에 유지됩니다. 최종 등급은 ${outcome.grade} (${outcome.adjusted}점)입니다.`,
  );

  return {
    example: 'scope-chain',
    n: safeScore,
    codeLines: buildScopeChainCode(safeScore),
    steps,
    finalResult: `${outcome.grade} (${outcome.adjusted}점)`,
    overflow: false,
    totalCalls: callCount,
    maxDepth,
  };
}

function traceMissingBase(n: number): CallStackTraceResult {
  const safeN = clampInt(n, 3, 8, 5);
  const stack: StackFrame[] = [];
  const steps: CallStackStep[] = [];
  let callCount = 0;

  for (let depth = 0; depth < MAX_SAFE_DEPTH; depth += 1) {
    if (stack.length > 0) {
      stack[stack.length - 1].status = 'waiting';
    }
    const arg = safeN - depth;
    callCount += 1;
    stack.push({
      id: depth + 1,
      fnName: 'broken',
      callExpr: `broken(${arg})`,
      params: [{ name: 'n', value: String(arg) }],
      locals: [{ name: '대기 연산', value: `${arg} × broken(${arg - 1})` }],
      status: 'active',
      returnTarget: depth === 0 ? '호출자(전역)' : `broken(${arg + 1})`,
    });
    steps.push({
      stepIndex: steps.length,
      frames: cloneFrames(stack),
      globals: [],
      activeLine: depth === 0 ? 1 : 3,
      eventType: 'call',
      callCount,
      maxDepth: stack.length,
      message:
        arg <= 0
          ? `기저 조건이 없어 n = ${arg}에서도 멈추지 않고 broken(${arg}) 프레임이 계속 쌓입니다 (깊이 ${stack.length}/${MAX_SAFE_DEPTH}).`
          : `broken(${arg}) 호출: 반환 없이 스택 프레임이 쌓입니다 (깊이 ${stack.length}/${MAX_SAFE_DEPTH}).`,
    });
  }

  steps.push({
    stepIndex: steps.length,
    frames: cloneFrames(stack),
    globals: [],
    activeLine: 2,
    eventType: 'overflow',
    callCount,
    maxDepth: MAX_SAFE_DEPTH,
    message: `StackOverflowError (최대 깊이 ${MAX_SAFE_DEPTH} 도달): 기저 조건(예: if n <= 0: return 1)이 누락되어 스택 메모리가 고갈되었습니다. 안전을 위해 시뮬레이션을 중단했습니다.`,
  });

  return {
    example: 'missing-base',
    n: safeN,
    codeLines: MISSING_BASE_CODE,
    steps,
    finalResult: null,
    overflow: true,
    totalCalls: callCount,
    maxDepth: MAX_SAFE_DEPTH,
  };
}

export function traceCallStack(
  example: CallStackExample,
  n: number,
): CallStackTraceResult {
  switch (example) {
    case 'factorial':
      return traceFactorial(n);
    case 'sum-to':
      return traceSumTo(n);
    case 'scope-chain':
      return traceScopeChain(n);
    case 'missing-base':
      return traceMissingBase(n);
  }
}

// ---------------------------------------------------------------------------
// Preset 2: Recursion vs Iteration Engine (Fibonacci + Hanoi)
// ---------------------------------------------------------------------------

export interface FibTreeNode {
  id: number;
  arg: number;
  parentId: number | null;
  depth: number;
  x: number;
  y: number;
  value: number;
  isBase: boolean;
  cacheHit: boolean;
  isDuplicateArg: boolean;
  occurrenceIndex: number;
}

export interface FibTreeEdge {
  fromId: number;
  toId: number;
}

export interface FibTraceStep {
  stepIndex: number;
  activeNodeId: number | null;
  eventType: 'call' | 'base' | 'cache-hit' | 'return' | 'done';
  visitedIds: number[];
  completedIds: number[];
  memoSnapshot: { arg: number; value: number }[];
  callsSoFar: number;
  cacheHitsSoFar: number;
  message: string;
}

export interface FibIterRow {
  pass: number;
  prev2: number;
  prev1: number;
  curr: number;
}

export interface InductionPair {
  topic: string;
  baseCase: string;
  recurrence: string;
  inductionNote: string;
}

export interface ComparisonRow {
  method: string;
  expression: string;
  execution: string;
  timeComplexity: string;
  spaceComplexity: string;
}

export interface FibonacciComparisonResult {
  n: number;
  memoized: boolean;
  value: number;
  naiveCalls: number;
  memoCalls: number;
  memoCacheHits: number;
  memoTotalCalls: number;
  iterSteps: number;
  nodes: FibTreeNode[];
  edges: FibTreeEdge[];
  layout: { width: number; height: number; leafCount: number; maxDepth: number };
  duplicateCounts: { arg: number; naiveCount: number; activeCount: number }[];
  iterRows: FibIterRow[];
  steps: FibTraceStep[];
}

export const INDUCTION_PAIRS: readonly InductionPair[] = [
  {
    topic: '팩토리얼',
    baseCase: 'fact(0) = 1 (기저 사례 n = 0)',
    recurrence: 'fact(n) = n × fact(n - 1)',
    inductionNote: 'fact(k)가 참이라 가정하면 (k+1) × fact(k) = (k+1)!이 성립합니다.',
  },
  {
    topic: '피보나치',
    baseCase: 'fib(0) = 0, fib(1) = 1 (강한 귀납 기저)',
    recurrence: 'fib(n) = fib(n - 1) + fib(n - 2)',
    inductionNote: 'k 미만 항이 모두 참이면 fib(k-1) + fib(k-2)로 fib(k)가 성립합니다.',
  },
  {
    topic: '하노이 탑',
    baseCase: 'H(1) = 1회 이동',
    recurrence: 'H(n) = 2 × H(n - 1) + 1 = 2ⁿ - 1',
    inductionNote: 'n-1개를 보조 기둥에 옮기고 가장 큰 원판을 옮긴 뒤 다시 올립니다.',
  },
];

export const EXPRESSION_COMPARISON: readonly ComparisonRow[] = [
  {
    method: '단순 재귀',
    expression: '점화식을 그대로 옮겨 코드가 간결함',
    execution: '동일 부분 문제를 거듭 재호출(중복 호출)',
    timeComplexity: 'O(2ⁿ)',
    spaceComplexity: 'O(n) 스택',
  },
  {
    method: '메모이제이션 재귀',
    expression: '재귀 구조 유지 + 캐시 조회 분기 추가',
    execution: '계산한 fib(k)를 저장해 재호출을 생략',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) 스택+캐시',
  },
  {
    method: '반복문 (Iteration)',
    expression: '누적 변수 2개와 for 루프로 절차적 표현',
    execution: '함수 호출 오버헤드 없이 아래→위로 누적',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
];

function computeFibExact(n: number): number {
  if (n <= 0) {
    return 0;
  }
  if (n === 1) {
    return 1;
  }
  let a = 0;
  let b = 1;
  for (let i = 2; i <= n; i += 1) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}

function computeNaiveCallCount(n: number): number {
  if (n <= 1) {
    return 1;
  }
  let a = 1;
  let b = 1;
  for (let i = 2; i <= n; i += 1) {
    const next = 1 + a + b;
    a = b;
    b = next;
  }
  return b;
}

function computeNaiveArgHistogram(n: number): number[] {
  const counts = new Array<number>(n + 1).fill(0);
  counts[n] = 1;
  for (let k = n; k >= 2; k -= 1) {
    counts[k - 1] += counts[k];
    counts[k - 2] += counts[k];
  }
  return counts;
}

interface RawNode {
  id: number;
  arg: number;
  parentId: number | null;
  depth: number;
  value: number;
  isBase: boolean;
  cacheHit: boolean;
  children: number[];
  occurrenceIndex: number;
}

export function buildFibonacciComparison(
  n: number,
  memoized: boolean,
): FibonacciComparisonResult {
  const safeN = clampInt(n, 0, memoized ? 10 : 8, 6);
  const value = computeFibExact(safeN);
  const naiveCalls = computeNaiveCallCount(safeN);
  const memoCalls = safeN <= 1 ? 1 : safeN + 1;
  const memoCacheHits = Math.max(0, safeN - 2);
  const memoTotalCalls = memoCalls + memoCacheHits;
  const iterSteps = Math.max(1, safeN - 1);

  const rawNodes: RawNode[] = [];
  const edges: FibTreeEdge[] = [];
  const steps: FibTraceStep[] = [];
  const visited: number[] = [];
  const completed: number[] = [];
  const memoMap = new Map<number, number>();
  const seenArgCounts = new Array<number>(safeN + 1).fill(0);
  let callsSoFar = 0;
  let cacheHitsSoFar = 0;

  const snapshotMemo = () =>
    Array.from(memoMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([arg, val]) => ({ arg, value: val }));

  const recordStep = (
    activeNodeId: number | null,
    eventType: FibTraceStep['eventType'],
    message: string,
  ) => {
    steps.push({
      stepIndex: steps.length,
      activeNodeId,
      eventType,
      visitedIds: [...visited],
      completedIds: [...completed],
      memoSnapshot: snapshotMemo(),
      callsSoFar,
      cacheHitsSoFar,
      message,
    });
  };

  const visit = (arg: number, parentId: number | null, depth: number): number => {
    const id = rawNodes.length;
    seenArgCounts[arg] += 1;
    const occurrenceIndex = seenArgCounts[arg];
    const isHit = memoized && memoMap.has(arg);
    const isBase = !isHit && arg <= 1;

    const node: RawNode = {
      id,
      arg,
      parentId,
      depth,
      value: computeFibExact(arg),
      isBase,
      cacheHit: isHit,
      children: [],
      occurrenceIndex,
    };
    rawNodes.push(node);
    if (parentId !== null) {
      rawNodes[parentId].children.push(id);
      edges.push({ fromId: parentId, toId: id });
    }

    visited.push(id);

    if (isHit) {
      const cached = memoMap.get(arg) ?? node.value;
      cacheHitsSoFar += 1;
      completed.push(id);
      recordStep(
        id,
        'cache-hit',
        `캐시 적중: memo[${arg}] = ${cached}을 즉시 재사용해 하위 재귀 호출을 생략합니다.`,
      );
      return cached;
    }

    callsSoFar += 1;

    if (isBase) {
      if (memoized) {
        memoMap.set(arg, arg);
      }
      completed.push(id);
      recordStep(
        id,
        'base',
        `기저 조건 f(${arg}) = ${arg} 반환${
          memoized
            ? ` (memo[${arg}] 저장)`
            : occurrenceIndex >= 2
              ? ` — ${occurrenceIndex}번째 중복 계산`
              : ''
        }.`,
      );
      return arg;
    }

    recordStep(
      id,
      'call',
      `f(${arg}) 호출${
        !memoized && occurrenceIndex >= 2
          ? ` (${occurrenceIndex}번째 중복 호출!)`
          : ''
      }: f(${arg - 1})과 f(${arg - 2})로 분할합니다.`,
    );

    const leftVal = visit(arg - 1, id, depth + 1);
    const rightVal = visit(arg - 2, id, depth + 1);
    const sum = leftVal + rightVal;
    node.value = sum;
    if (memoized) {
      memoMap.set(arg, sum);
    }
    completed.push(id);
    recordStep(
      id,
      'return',
      `f(${arg}) = ${leftVal} + ${rightVal} = ${sum} 반환${memoized ? ` (memo[${arg}] 저장)` : ''}.`,
    );
    return sum;
  };

  visit(safeN, null, 0);
  recordStep(
    null,
    'done',
    memoized
      ? `완료: fib(${safeN}) = ${value}. 총 호출 ${memoTotalCalls}회 (신규 계산 ${memoCalls} + 캐시 적중 ${memoCacheHits}) — 단순 재귀 총 ${naiveCalls}회 대비 호출 진입 ${naiveCalls - memoTotalCalls}회, 신규 계산 ${naiveCalls - memoCalls}회 절감.`
      : `완료: fib(${safeN}) = ${value}. 단순 재귀는 총 ${naiveCalls}회 호출했습니다 (메모이제이션 총 호출 ${memoTotalCalls}회 · 신규 계산 ${memoCalls} + 캐시 적중 ${memoCacheHits}, 반복문 ${iterSteps}회).`,
  );

  // Leaf-slot SVG layout
  const leafSpacing = 54;
  const padY = 34;
  const rowGap = 58;
  let leafIndex = 0;
  let maxDepth = 0;
  const rawX = new Array<number>(rawNodes.length).fill(0);

  const assignX = (nodeId: number): number => {
    const node = rawNodes[nodeId];
    maxDepth = Math.max(maxDepth, node.depth);
    if (node.children.length === 0) {
      const pos = leafIndex * leafSpacing;
      leafIndex += 1;
      rawX[nodeId] = pos;
      return pos;
    }
    const leftX = assignX(node.children[0]);
    const rightX =
      node.children.length > 1 ? assignX(node.children[1]) : leftX;
    const mid = (leftX + rightX) / 2;
    rawX[nodeId] = mid;
    return mid;
  };
  assignX(0);

  const leafCount = Math.max(1, leafIndex);
  const width = Math.max(480, leafCount * leafSpacing);
  const span = (leafCount - 1) * leafSpacing;
  const offsetX = (width - span) / 2;
  const height = Math.max(170, padY * 2 + maxDepth * rowGap + 18);

  const nodes: FibTreeNode[] = rawNodes.map((node) => ({
    id: node.id,
    arg: node.arg,
    parentId: node.parentId,
    depth: node.depth,
    x: Number((offsetX + rawX[node.id]).toFixed(1)),
    y: padY + node.depth * rowGap,
    value: node.value,
    isBase: node.isBase,
    cacheHit: node.cacheHit,
    isDuplicateArg: seenArgCounts[node.arg] >= 2,
    occurrenceIndex: node.occurrenceIndex,
  }));

  const naiveHist = computeNaiveArgHistogram(safeN);
  const duplicateCounts: {
    arg: number;
    naiveCount: number;
    activeCount: number;
  }[] = [];
  for (let k = safeN; k >= 0; k -= 1) {
    duplicateCounts.push({
      arg: k,
      naiveCount: naiveHist[k],
      activeCount: seenArgCounts[k],
    });
  }

  const iterRows: FibIterRow[] = [];
  if (safeN <= 1) {
    iterRows.push({ pass: 1, prev2: 0, prev1: safeN, curr: safeN });
  } else {
    let prev2 = 0;
    let prev1 = 1;
    for (let i = 2; i <= safeN; i += 1) {
      const curr = prev2 + prev1;
      iterRows.push({ pass: i - 1, prev2, prev1, curr });
      prev2 = prev1;
      prev1 = curr;
    }
  }

  return {
    n: safeN,
    memoized,
    value,
    naiveCalls,
    memoCalls,
    memoCacheHits,
    memoTotalCalls,
    iterSteps,
    nodes,
    edges,
    layout: { width, height, leafCount, maxDepth },
    duplicateCounts,
    iterRows,
    steps,
  };
}

// ---------------------------------------------------------------------------
// Tower of Hanoi Engine
// ---------------------------------------------------------------------------

export interface HanoiCallFrame {
  n: number;
  from: PegId;
  via: PegId;
  to: PegId;
  phase: 'left' | 'move' | 'right';
}

export interface HanoiStep {
  stepIndex: number;
  moveNumber: number;
  totalMoves: number;
  pegs: Record<PegId, number[]>;
  movedDisk: number | null;
  fromPeg: PegId | null;
  toPeg: PegId | null;
  callStack: HanoiCallFrame[];
  message: string;
}

export interface HanoiTraceResult {
  disks: number;
  totalMoves: number;
  steps: HanoiStep[];
}

function clonePegs(pegs: Record<PegId, number[]>): Record<PegId, number[]> {
  return {
    A: [...pegs.A],
    B: [...pegs.B],
    C: [...pegs.C],
  };
}

export function traceHanoi(disks: number): HanoiTraceResult {
  const safeDisks = clampInt(disks, 1, 5, 3);
  const totalMoves = (1 << safeDisks) - 1;
  const pegs: Record<PegId, number[]> = {
    A: Array.from({ length: safeDisks }, (_, idx) => safeDisks - idx),
    B: [],
    C: [],
  };
  const activeStack: HanoiCallFrame[] = [];
  const steps: HanoiStep[] = [
    {
      stepIndex: 0,
      moveNumber: 0,
      totalMoves,
      pegs: clonePegs(pegs),
      movedDisk: null,
      fromPeg: null,
      toPeg: null,
      callStack: [
        {
          n: safeDisks,
          from: 'A',
          via: 'B',
          to: 'C',
          phase: safeDisks === 1 ? 'move' : 'left',
        },
      ],
      message: `초기 상태: 원판 ${safeDisks}개가 기둥 A에 놓여 있습니다. 최소 이동 횟수는 2^${safeDisks} - 1 = ${totalMoves}회입니다.`,
    },
  ];
  let moveNumber = 0;

  const solve = (k: number, from: PegId, via: PegId, to: PegId) => {
    const frame: HanoiCallFrame = { n: k, from, via, to, phase: 'left' };
    activeStack.push(frame);

    if (k > 1) {
      solve(k - 1, from, to, via);
    }

    frame.phase = 'move';
    const disk = pegs[from].pop();
    if (disk !== undefined) {
      pegs[to].push(disk);
      moveNumber += 1;
      steps.push({
        stepIndex: steps.length,
        moveNumber,
        totalMoves,
        pegs: clonePegs(pegs),
        movedDisk: disk,
        fromPeg: from,
        toPeg: to,
        callStack: activeStack.map((item) => ({ ...item })),
        message: `이동 ${moveNumber}/${totalMoves}: 원판 ${disk}을 기둥 ${from} → 기둥 ${to}로 옮깁니다 (${k === 1 ? '기저 조건' : `hanoi(${k}, ${from}, ${via}, ${to}) 중심 이동`}).`,
      });
    }

    if (k > 1) {
      frame.phase = 'right';
      solve(k - 1, via, from, to);
    }

    activeStack.pop();
  };

  solve(safeDisks, 'A', 'B', 'C');

  return {
    disks: safeDisks,
    totalMoves,
    steps,
  };
}
