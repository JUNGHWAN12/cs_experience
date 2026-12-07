export const LAB_ID = 'programming-basics-lab';
export const LAB_TITLE = '제어 구조·자료형·객체 랩';
export const MAX_TRACE_STEPS = 200;
export const MAX_CAST_INPUT_LENGTH = 16;

export type ProgrammingBasicsPresetId =
  | 'control-flow-tracer'
  | 'types-and-arrays'
  | 'oop-instances';

export const PRESET_LABELS: Readonly<Record<ProgrammingBasicsPresetId, string>> = {
  'control-flow-tracer': '순차 · 선택 · 반복 실행 흐름 트레이서',
  'types-and-arrays': '자료형 · 실수 오차 · 2차원 배열',
  'oop-instances': '클래스와 인스턴스 객체 모델',
};

export function resolvePresetId(presetId: string): ProgrammingBasicsPresetId {
  if (presetId === 'types-and-arrays' || presetId === 'oop-instances') {
    return presetId;
  }
  return 'control-flow-tracer';
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function getOwn(raw: unknown, key: string): unknown {
  if (!isPlainRecord(raw) || !Object.hasOwn(raw, key)) {
    return undefined;
  }
  return raw[key];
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
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampFloat(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(max, Math.max(min, value));
  return Object.is(clamped, -0) ? 0 : clamped;
}

// ============================================================================
// 1. control-flow-tracer
// ============================================================================

export type ControlFlowTemplate =
  | 'sequential'
  | 'selection'
  | 'loop'
  | 'nested-loop';

export interface ControlFlowParams {
  template: ControlFlowTemplate;
  score: number;
  rows: number;
  cols: number;
  limit: number;
}

export const DEFAULT_CONTROL_FLOW_PARAMS: Readonly<ControlFlowParams> = {
  template: 'nested-loop',
  score: 78,
  rows: 3,
  cols: 4,
  limit: 6,
};

export const CONTROL_FLOW_TEMPLATES: readonly {
  id: ControlFlowTemplate;
  label: string;
  concept: string;
  summary: string;
}[] = [
  {
    id: 'sequential',
    label: '순차 구조',
    concept: '순차 구조',
    summary: '임시 변수 temp로 두 값을 교환하고 합계·평균을 차례로 계산',
  },
  {
    id: 'selection',
    label: '선택 구조',
    concept: '선택 구조',
    summary: 'if / elif / else 조건식에 따라 점수 등급(A·B·C·D) 분기',
  },
  {
    id: 'loop',
    label: '반복 구조',
    concept: '반복 구조',
    summary: '짝수만 누적(continue)하고 합계가 20 이상이면 조기 종료(break)',
  },
  {
    id: 'nested-loop',
    label: '복합·중첩 반복',
    concept: '제어 구조의 복합 활용',
    summary: '이중 for문과 내부 if/else로 행×열 체크무늬(★·) 출력',
  },
];

function isControlFlowTemplate(v: unknown): v is ControlFlowTemplate {
  return (
    v === 'sequential' ||
    v === 'selection' ||
    v === 'loop' ||
    v === 'nested-loop'
  );
}

export function parseControlFlowParams(raw: unknown): ControlFlowParams {
  const tpl = getOwn(raw, 'template');
  return {
    template: isControlFlowTemplate(tpl)
      ? tpl
      : DEFAULT_CONTROL_FLOW_PARAMS.template,
    score: clampInt(getOwn(raw, 'score'), 0, 100, DEFAULT_CONTROL_FLOW_PARAMS.score),
    rows: clampInt(getOwn(raw, 'rows'), 1, 5, DEFAULT_CONTROL_FLOW_PARAMS.rows),
    cols: clampInt(getOwn(raw, 'cols'), 1, 5, DEFAULT_CONTROL_FLOW_PARAMS.cols),
    limit: clampInt(getOwn(raw, 'limit'), 2, 10, DEFAULT_CONTROL_FLOW_PARAMS.limit),
  };
}

export interface FlowNodeDef {
  id: string;
  label: string;
  kind: 'start' | 'process' | 'decision' | 'output' | 'end';
  x: number;
  y: number;
}

export interface FlowEdgeDef {
  from: string;
  to: string;
  label?: string;
  loopSide?: 'left' | 'right';
}

export interface TraceCondition {
  expr: string;
  result: boolean;
}

export interface TraceStep {
  line: number;
  vars: Record<string, string>;
  changedVars: string[];
  condition?: TraceCondition;
  output: string[];
  flowNodeId: string;
  explanation: string;
}

export interface ControlFlowTraceResult {
  template: ControlFlowTemplate;
  title: string;
  conceptTag: string;
  codeLines: readonly string[];
  flowNodes: readonly FlowNodeDef[];
  flowEdges: readonly FlowEdgeDef[];
  steps: readonly TraceStep[];
  truncated: boolean;
}

export function buildControlFlowTrace(
  rawParams: ControlFlowParams,
): ControlFlowTraceResult {
  const params = parseControlFlowParams(rawParams);
  const steps: TraceStep[] = [];
  let truncated = false;
  const vars: Record<string, string> = {};
  const output: string[] = [];

  const pushStep = (
    line: number,
    changedVars: string[],
    flowNodeId: string,
    explanation: string,
    condition?: TraceCondition,
  ): boolean => {
    if (steps.length >= MAX_TRACE_STEPS) {
      truncated = true;
      return false;
    }
    steps.push({
      line,
      vars: { ...vars },
      changedVars: [...changedVars],
      ...(condition ? { condition } : {}),
      output: [...output],
      flowNodeId,
      explanation,
    });
    return true;
  };

  if (params.template === 'sequential') {
    const codeLines = [
      'a = 12',
      'b = 28',
      'temp = a',
      'a = b',
      'b = temp',
      'total = a + b',
      'avg = total / 2',
      'print(f"a={a}, b={b}, avg={avg}")',
    ];
    const flowNodes: FlowNodeDef[] = [
      { id: 'init', label: '초기값 대입 (a, b)', kind: 'start', x: 140, y: 26 },
      { id: 'swap1', label: 'temp ← a 보관', kind: 'process', x: 140, y: 82 },
      { id: 'swap2', label: 'a ← b, b ← temp', kind: 'process', x: 140, y: 138 },
      { id: 'calc', label: '합계 · 평균 계산', kind: 'process', x: 140, y: 194 },
      { id: 'out', label: '결과 출력 · 종료', kind: 'output', x: 140, y: 250 },
    ];
    const flowEdges: FlowEdgeDef[] = [
      { from: 'init', to: 'swap1' },
      { from: 'swap1', to: 'swap2' },
      { from: 'swap2', to: 'calc' },
      { from: 'calc', to: 'out' },
    ];

    vars.a = '12';
    pushStep(1, ['a'], 'init', '변수 a에 정수 12를 저장합니다.');
    vars.b = '28';
    pushStep(2, ['b'], 'init', '변수 b에 정수 28을 저장합니다.');
    vars.temp = '12';
    pushStep(3, ['temp'], 'swap1', 'a의 값이 덮어쓰기 전에 임시 변수 temp에 12를 보관합니다.');
    vars.a = '28';
    pushStep(4, ['a'], 'swap2', 'b의 값 28을 변수 a에 대입합니다.');
    vars.b = '12';
    pushStep(5, ['b'], 'swap2', 'temp에 보관한 12를 변수 b에 대입해 교환을 완료합니다.');
    vars.total = '40';
    pushStep(6, ['total'], 'calc', '교환된 a(28)와 b(12)의 합계 40을 total에 저장합니다.');
    vars.avg = '20.0';
    pushStep(7, ['avg'], 'calc', 'total / 2 실수 나눗셈 결과 20.0을 avg에 저장합니다.');
    output.push('a=28, b=12, avg=20.0');
    pushStep(8, [], 'out', '최종 변수 값을 화면에 출력하고 순차 실행을 마칩니다.');

    return {
      template: 'sequential',
      title: '순차 구조: 두 변수 교환과 평균 계산',
      conceptTag: '순차 구조',
      codeLines,
      flowNodes,
      flowEdges,
      steps,
      truncated,
    };
  }

  if (params.template === 'selection') {
    const s = params.score;
    const codeLines = [
      `score = ${s}`,
      'if score >= 90:',
      '    grade = "A"',
      'elif score >= 80:',
      '    grade = "B"',
      'elif score >= 70:',
      '    grade = "C"',
      'else:',
      '    grade = "D"',
      'print(f"점수 {score} → 등급 {grade}")',
    ];
    const flowNodes: FlowNodeDef[] = [
      { id: 'init', label: `score = ${s}`, kind: 'start', x: 140, y: 24 },
      { id: 'c90', label: 'score >= 90 ?', kind: 'decision', x: 140, y: 78 },
      { id: 'c80', label: 'score >= 80 ?', kind: 'decision', x: 140, y: 132 },
      { id: 'c70', label: 'score >= 70 ?', kind: 'decision', x: 140, y: 186 },
      { id: 'assign', label: 'grade 대입', kind: 'process', x: 140, y: 240 },
      { id: 'out', label: '등급 출력 · 종료', kind: 'output', x: 140, y: 294 },
    ];
    const flowEdges: FlowEdgeDef[] = [
      { from: 'init', to: 'c90' },
      { from: 'c90', to: 'c80', label: 'F' },
      { from: 'c80', to: 'c70', label: 'F' },
      { from: 'c70', to: 'assign', label: 'T/F' },
      { from: 'c90', to: 'assign', label: 'T', loopSide: 'right' },
      { from: 'assign', to: 'out' },
    ];

    vars.score = String(s);
    pushStep(1, ['score'], 'init', `입력 점수 ${s}을(를) 변수 score에 저장합니다.`);

    const isA = s >= 90;
    pushStep(
      2,
      [],
      'c90',
      `첫 번째 조건 score >= 90 (${s} >= 90)을 검사합니다 → ${isA ? 'True' : 'False'}.`,
      { expr: `${s} >= 90`, result: isA },
    );
    let grade = 'D';
    if (isA) {
      grade = 'A';
      vars.grade = '"A"';
      pushStep(3, ['grade'], 'assign', '조건이 참이므로 grade에 "A"를 대입하고 나머지 분기를 건너뜁니다.');
    } else {
      const isB = s >= 80;
      pushStep(
        4,
        [],
        'c80',
        `두 번째 조건 score >= 80 (${s} >= 80)을 검사합니다 → ${isB ? 'True' : 'False'}.`,
        { expr: `${s} >= 80`, result: isB },
      );
      if (isB) {
        grade = 'B';
        vars.grade = '"B"';
        pushStep(5, ['grade'], 'assign', '조건이 참이므로 grade에 "B"를 대입합니다.');
      } else {
        const isC = s >= 70;
        pushStep(
          6,
          [],
          'c70',
          `세 번째 조건 score >= 70 (${s} >= 70)을 검사합니다 → ${isC ? 'True' : 'False'}.`,
          { expr: `${s} >= 70`, result: isC },
        );
        if (isC) {
          grade = 'C';
          vars.grade = '"C"';
          pushStep(7, ['grade'], 'assign', '조건이 참이므로 grade에 "C"를 대입합니다.');
        } else {
          grade = 'D';
          pushStep(8, [], 'assign', '앞선 모든 조건이 거짓이므로 else 블록으로 진입합니다.');
          vars.grade = '"D"';
          pushStep(9, ['grade'], 'assign', '기본 분기에서 grade에 "D"를 대입합니다.');
        }
      }
    }

    output.push(`점수 ${s} → 등급 ${grade}`);
    pushStep(10, [], 'out', `확정된 등급 ${grade}을(를) 출력하고 종료합니다.`);

    return {
      template: 'selection',
      title: '선택 구조: 조건 분기(if/elif/else) 등급 판정',
      conceptTag: '선택 구조',
      codeLines,
      flowNodes,
      flowEdges,
      steps,
      truncated,
    };
  }

  if (params.template === 'loop') {
    const lim = params.limit;
    const codeLines = [
      'total = 0',
      `for i in range(1, ${lim} + 1):`,
      '    if i % 2 != 0:',
      '        continue',
      '    total = total + i',
      '    if total >= 20:',
      '        break',
      'print(f"짝수 합계 = {total}")',
    ];
    const flowNodes: FlowNodeDef[] = [
      { id: 'init', label: 'total = 0 초기화', kind: 'start', x: 140, y: 24 },
      { id: 'for', label: `i ∈ 1..${lim} ?`, kind: 'decision', x: 140, y: 78 },
      { id: 'odd', label: '홀수? (continue)', kind: 'decision', x: 140, y: 134 },
      { id: 'add', label: 'total += i 누적', kind: 'process', x: 140, y: 190 },
      { id: 'brk', label: 'total >= 20? (break)', kind: 'decision', x: 140, y: 244 },
      { id: 'out', label: '합계 출력 · 종료', kind: 'output', x: 140, y: 298 },
    ];
    const flowEdges: FlowEdgeDef[] = [
      { from: 'init', to: 'for' },
      { from: 'for', to: 'odd', label: 'T' },
      { from: 'odd', to: 'for', label: 'T', loopSide: 'left' },
      { from: 'odd', to: 'add', label: 'F' },
      { from: 'add', to: 'brk' },
      { from: 'brk', to: 'for', label: 'F', loopSide: 'right' },
      { from: 'brk', to: 'out', label: 'T' },
    ];

    let total = 0;
    vars.total = '0';
    pushStep(1, ['total'], 'init', '누적 합계 변수 total을 0으로 초기화합니다.');

    let stoppedEarly = false;
    for (let i = 1; i <= lim; i += 1) {
      vars.i = String(i);
      if (
        !pushStep(
          2,
          ['i'],
          'for',
          `반복 변수 i = ${i} (1..${lim} 범위 안) → 본문을 실행합니다.`,
          { expr: `${i} <= ${lim}`, result: true },
        )
      ) {
        break;
      }

      const isOdd = i % 2 !== 0;
      if (
        !pushStep(
          3,
          [],
          'odd',
          `홀수 판별 ${i} % 2 != 0 → ${isOdd ? 'True (건너뜀)' : 'False (짝수 누적)'}.`,
          { expr: `${i} % 2 != 0`, result: isOdd },
        )
      ) {
        break;
      }

      if (isOdd) {
        if (
          !pushStep(
            4,
            [],
            'odd',
            `continue 실행: 홀수 ${i}은(는) 더하지 않고 다음 반복으로 이동합니다.`,
          )
        ) {
          break;
        }
        continue;
      }

      total += i;
      vars.total = String(total);
      if (
        !pushStep(
          5,
          ['total'],
          'add',
          `짝수 ${i}을(를) 더해 total = ${total}이(가) 됩니다.`,
        )
      ) {
        break;
      }

      const hitCap = total >= 20;
      if (
        !pushStep(
          6,
          [],
          'brk',
          `조기 종료 조건 total >= 20 (${total} >= 20) → ${hitCap ? 'True' : 'False'}.`,
          { expr: `${total} >= 20`, result: hitCap },
        )
      ) {
        break;
      }

      if (hitCap) {
        stoppedEarly = true;
        pushStep(
          7,
          [],
          'brk',
          `break 실행: 합계가 20 이상(${total})에 도달해 반복을 즉시 종료합니다.`,
        );
        break;
      }
    }

    if (!stoppedEarly && !truncated) {
      pushStep(
        2,
        [],
        'for',
        `i가 ${lim}을(를) 넘어 range(1, ${lim + 1}) 반복을 마칩니다.`,
        { expr: `${lim + 1} <= ${lim}`, result: false },
      );
    }

    if (!truncated) {
      output.push(`짝수 합계 = ${total}`);
      pushStep(
        8,
        [],
        'out',
        stoppedEarly
          ? `조기 종료된 시점의 짝수 합계 ${total}을(를) 출력합니다.`
          : `1부터 ${lim}까지 짝수 합계 ${total}을(를) 출력합니다.`,
      );
    }

    return {
      template: 'loop',
      title: '반복 구조: 짝수 누적(continue)과 조기 종료(break)',
      conceptTag: '반복 구조',
      codeLines,
      flowNodes,
      flowEdges,
      steps,
      truncated,
    };
  }

  // nested-loop (default)
  const { rows, cols } = params;
  const codeLines = [
    `rows, cols = ${rows}, ${cols}`,
    'for r in range(rows):',
    '    line = ""',
    '    for c in range(cols):',
    '        if (r + c) % 2 == 0:',
    '            line = line + "★"',
    '        else:',
    '            line = line + "·"',
    '    print(line)',
  ];
  const flowNodes: FlowNodeDef[] = [
    { id: 'init', label: `rows=${rows}, cols=${cols}`, kind: 'start', x: 140, y: 24 },
    { id: 'outer', label: '바깥 for r < rows?', kind: 'decision', x: 140, y: 78 },
    { id: 'lineInit', label: 'line = "" 초기화', kind: 'process', x: 140, y: 132 },
    { id: 'inner', label: '안쪽 for c < cols?', kind: 'decision', x: 140, y: 186 },
    { id: 'check', label: '(r+c)%2==0? ★/·', kind: 'decision', x: 140, y: 240 },
    { id: 'out', label: '한 줄 출력 / 종료', kind: 'output', x: 140, y: 294 },
  ];
  const flowEdges: FlowEdgeDef[] = [
    { from: 'init', to: 'outer' },
    { from: 'outer', to: 'lineInit', label: 'T' },
    { from: 'lineInit', to: 'inner' },
    { from: 'inner', to: 'check', label: 'T' },
    { from: 'check', to: 'inner', loopSide: 'left' },
    { from: 'inner', to: 'out', label: 'F' },
    { from: 'out', to: 'outer', loopSide: 'right' },
  ];

  vars.rows = String(rows);
  vars.cols = String(cols);
  pushStep(1, ['rows', 'cols'], 'init', `격자 크기 rows=${rows}, cols=${cols}을(를) 설정합니다.`);

  for (let r = 0; r < rows && !truncated; r += 1) {
    vars.r = String(r);
    if (
      !pushStep(
        2,
        ['r'],
        'outer',
        `바깥 반복: 행 인덱스 r = ${r} (${r} < ${rows}) 시작.`,
        { expr: `${r} < ${rows}`, result: true },
      )
    ) {
      break;
    }

    let line = '';
    vars.line = '""';
    if (!pushStep(3, ['line'], 'lineInit', `${r}번 행을 담을 빈 문자열 line을 준비합니다.`)) {
      break;
    }

    for (let c = 0; c < cols && !truncated; c += 1) {
      vars.c = String(c);
      if (
        !pushStep(
          4,
          ['c'],
          'inner',
          `안쪽 반복: 열 인덱스 c = ${c} (${c} < ${cols}) 진입.`,
          { expr: `${c} < ${cols}`, result: true },
        )
      ) {
        break;
      }

      const isStar = (r + c) % 2 === 0;
      if (
        !pushStep(
          5,
          [],
          'check',
          `(${r} + ${c}) % 2 == 0 검사 → ${isStar ? 'True (★ 선택)' : 'False (· 선택)'}.`,
          { expr: `(${r} + ${c}) % 2 == 0`, result: isStar },
        )
      ) {
        break;
      }

      if (isStar) {
        line += '★';
        vars.line = `"${line}"`;
        pushStep(6, ['line'], 'check', `짝수 합 위치(${r}, ${c})에 ★를 이어 붙입니다.`);
      } else {
        line += '·';
        vars.line = `"${line}"`;
        pushStep(8, ['line'], 'check', `홀수 합 위치(${r}, ${c})에 ·를 이어 붙입니다.`);
      }
    }

    if (truncated) {
      break;
    }

    pushStep(
      4,
      [],
      'inner',
      `안쪽 반복 종료: c가 ${cols}에 도달해 ${r}번 행 조립을 마칩니다.`,
      { expr: `${cols} < ${cols}`, result: false },
    );

    output.push(line);
    pushStep(9, [], 'out', `${r}번 행 문자열 "${line}"을(를) 출력합니다.`);
  }

  if (!truncated) {
    pushStep(
      2,
      [],
      'outer',
      `바깥 반복 종료: 총 ${rows}행 × ${cols}열 체크무늬 출력을 완료했습니다.`,
      { expr: `${rows} < ${rows}`, result: false },
    );
  }

  return {
    template: 'nested-loop',
    title: '제어 구조 복합: 중첩 반복 + 조건 분기 체크무늬',
    conceptTag: '제어 구조의 복합 활용',
    codeLines,
    flowNodes,
    flowEdges,
    steps,
    truncated,
  };
}

// ============================================================================
// 2. types-and-arrays
// ============================================================================

export type TypesArraysMode = 'float-precision' | 'types-and-cast' | 'arrays-2d';
export type TraversalOrder = 'row-major' | 'col-major';
export type CastTarget = 'int' | 'float' | 'str' | 'bool';

export interface TypesArraysParams {
  mode: TypesArraysMode;
  floatA: number;
  floatB: number;
  traversal: TraversalOrder;
  castInput: string;
  castTarget: CastTarget;
}

export const DEFAULT_TYPES_ARRAYS_PARAMS: Readonly<TypesArraysParams> = {
  mode: 'float-precision',
  floatA: 0.1,
  floatB: 0.2,
  traversal: 'row-major',
  castInput: '42',
  castTarget: 'int',
};

export const FLOAT_QUICK_PRESETS: readonly {
  label: string;
  a: number;
  b: number;
  tag: string;
}[] = [
  { label: '0.1 + 0.2', a: 0.1, b: 0.2, tag: '대표 오차' },
  { label: '0.3 + (-0.1)', a: 0.3, b: -0.1, tag: '뺄셈 오차' },
  { label: '0.1 + 0.7', a: 0.1, b: 0.7, tag: '무한소수' },
  { label: '0.25 + 0.5', a: 0.25, b: 0.5, tag: '2의 거듭제곱 · 정확' },
  { label: '1.5 + 2.25', a: 1.5, b: 2.25, tag: '오차 0' },
];

export function parseTypesArraysParams(raw: unknown): TypesArraysParams {
  const modeRaw = getOwn(raw, 'mode');
  const traversalRaw = getOwn(raw, 'traversal');
  const castInputRaw = getOwn(raw, 'castInput');
  const castTargetRaw = getOwn(raw, 'castTarget');

  const mode: TypesArraysMode =
    modeRaw === 'float-precision' ||
    modeRaw === 'types-and-cast' ||
    modeRaw === 'arrays-2d'
      ? modeRaw
      : DEFAULT_TYPES_ARRAYS_PARAMS.mode;

  const traversal: TraversalOrder =
    traversalRaw === 'row-major' || traversalRaw === 'col-major'
      ? traversalRaw
      : DEFAULT_TYPES_ARRAYS_PARAMS.traversal;

  const castInput =
    typeof castInputRaw === 'string'
      ? castInputRaw.slice(0, MAX_CAST_INPUT_LENGTH)
      : DEFAULT_TYPES_ARRAYS_PARAMS.castInput;

  const castTarget: CastTarget =
    castTargetRaw === 'int' ||
    castTargetRaw === 'float' ||
    castTargetRaw === 'str' ||
    castTargetRaw === 'bool'
      ? castTargetRaw
      : DEFAULT_TYPES_ARRAYS_PARAMS.castTarget;

  return {
    mode,
    floatA: clampFloat(getOwn(raw, 'floatA'), -10, 10, DEFAULT_TYPES_ARRAYS_PARAMS.floatA),
    floatB: clampFloat(getOwn(raw, 'floatB'), -10, 10, DEFAULT_TYPES_ARRAYS_PARAMS.floatB),
    traversal,
    castInput,
    castTarget,
  };
}

export interface Float64BitInspection {
  value: number;
  signBit: 0 | 1;
  exponentBits: string;
  mantissaBits: string;
  biasedExponent: number;
  unbiasedExponent: number | null;
  kind: 'zero' | 'negative-zero' | 'subnormal' | 'normal' | 'infinity' | 'nan';
  exactDecimalString: string;
}

function exactBinaryToDecimal(
  signBit: 0 | 1,
  sigInit: bigint,
  exp2Init: number,
): string {
  let sig = sigInit;
  let exp2 = exp2Init;
  while (sig > 0n && (sig & 1n) === 0n && exp2 < 0) {
    sig >>= 1n;
    exp2 += 1;
  }
  const prefix = signBit === 1 ? '-' : '';
  if (exp2 >= 0) {
    return `${prefix}${(sig << BigInt(exp2)).toString()}`;
  }
  const shift = -exp2;
  const scaled = (sig * 5n ** BigInt(shift)).toString();
  const padded = scaled.padStart(shift + 1, '0');
  const intPart = padded.slice(0, padded.length - shift);
  const fracPart = padded.slice(padded.length - shift).replace(/0+$/, '');
  return fracPart.length > 0 ? `${prefix}${intPart}.${fracPart}` : `${prefix}${intPart}`;
}

export function inspectFloat64Bits(value: number): Float64BitInspection {
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setFloat64(0, value, false);
  const hi = view.getUint32(0, false);
  const lo = view.getUint32(4, false);

  const signBit = ((hi >>> 31) & 1) as 0 | 1;
  const biasedExponent = (hi >>> 20) & 0x7ff;
  const exponentBits = biasedExponent.toString(2).padStart(11, '0');
  const mantissaHi = hi & 0xfffff;
  const mantissaBits =
    mantissaHi.toString(2).padStart(20, '0') + lo.toString(2).padStart(32, '0');

  if (biasedExponent === 0x7ff) {
    const isNaNVal = mantissaHi !== 0 || lo !== 0;
    return {
      value,
      signBit,
      exponentBits,
      mantissaBits,
      biasedExponent,
      unbiasedExponent: null,
      kind: isNaNVal ? 'nan' : 'infinity',
      exactDecimalString: isNaNVal
        ? 'NaN'
        : signBit === 1
          ? '-Infinity'
          : 'Infinity',
    };
  }

  if (biasedExponent === 0 && mantissaHi === 0 && lo === 0) {
    const isNegZero = signBit === 1;
    return {
      value,
      signBit,
      exponentBits,
      mantissaBits,
      biasedExponent: 0,
      unbiasedExponent: -1022,
      kind: isNegZero ? 'negative-zero' : 'zero',
      exactDecimalString: isNegZero ? '-0' : '0',
    };
  }

  const isSubnormal = biasedExponent === 0;
  const rawMantissa = (BigInt(mantissaHi) << 32n) | BigInt(lo);
  const significand = isSubnormal ? rawMantissa : (1n << 52n) | rawMantissa;
  const unbiasedExponent = isSubnormal ? -1022 : biasedExponent - 1023;
  const exactDecimalString = exactBinaryToDecimal(
    signBit,
    significand,
    unbiasedExponent - 52,
  );

  return {
    value,
    signBit,
    exponentBits,
    mantissaBits,
    biasedExponent,
    unbiasedExponent,
    kind: isSubnormal ? 'subnormal' : 'normal',
    exactDecimalString,
  };
}

function parseFiniteDecimalToBigInt(value: number): {
  digits: bigint;
  scale: number;
} {
  const normalized = Object.is(value, -0) ? '0' : String(value);
  const match = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(normalized);
  if (!match) {
    return { digits: 0n, scale: 0 };
  }
  const sign = match[1] === '-' ? -1n : 1n;
  const intDigits = match[2];
  const fracDigits = match[3] ?? '';
  const exp = match[4] ? Number.parseInt(match[4], 10) : 0;

  let combined = BigInt(intDigits + fracDigits) * sign;
  let scale = fracDigits.length - exp;
  if (scale < 0) {
    combined *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits: combined, scale };
}

function formatScaledBigInt(value: bigint, scale: number): string {
  if (value === 0n) {
    return '0';
  }
  const isNeg = value < 0n;
  const absStr = (isNeg ? -value : value).toString();
  if (scale === 0) {
    return isNeg ? `-${absStr}` : absStr;
  }
  const padded = absStr.padStart(scale + 1, '0');
  const intPart = padded.slice(0, padded.length - scale);
  const fracPart = padded.slice(padded.length - scale).replace(/0+$/, '');
  const body = fracPart.length > 0 ? `${intPart}.${fracPart}` : intPart;
  return isNeg ? `-${body}` : body;
}

export interface FloatAdditionComparison {
  a: number;
  b: number;
  jsSum: number;
  jsSumDisplay: string;
  expectedDecimalString: string;
  expectedFloat: number;
  absError: number;
  absErrorDisplay: string;
  epsilon: number;
  strictEqual: boolean;
  withinEpsilon: boolean;
}

export function compareFloatAddition(
  a: number,
  b: number,
  epsilon = 1e-9,
): FloatAdditionComparison {
  const safeEps = Number.isFinite(epsilon) && epsilon > 0 ? epsilon : 1e-9;
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    const jsSum = a + b;
    return {
      a,
      b,
      jsSum,
      jsSumDisplay: String(jsSum),
      expectedDecimalString: String(jsSum),
      expectedFloat: jsSum,
      absError: Number.NaN,
      absErrorDisplay: 'NaN',
      epsilon: safeEps,
      strictEqual: false,
      withinEpsilon: false,
    };
  }

  const decA = parseFiniteDecimalToBigInt(a);
  const decB = parseFiniteDecimalToBigInt(b);
  const maxScale = Math.max(decA.scale, decB.scale);
  const sumDigits =
    decA.digits * 10n ** BigInt(maxScale - decA.scale) +
    decB.digits * 10n ** BigInt(maxScale - decB.scale);

  const expectedDecimalString = formatScaledBigInt(sumDigits, maxScale);
  const expectedFloat = Number(expectedDecimalString);
  const jsSum = a + b;
  const absError = Math.abs(jsSum - expectedFloat);
  const strictEqual = jsSum === expectedFloat;
  const withinEpsilon = absError < safeEps;

  return {
    a,
    b,
    jsSum,
    jsSumDisplay: Object.is(jsSum, -0) ? '0' : String(jsSum),
    expectedDecimalString,
    expectedFloat,
    absError,
    absErrorDisplay: absError === 0 ? '0 (오차 없음)' : absError.toExponential(3),
    epsilon: safeEps,
    strictEqual,
    withinEpsilon,
  };
}

export interface BasicTypeCard {
  name: string;
  ko: string;
  example: string;
  desc: string;
}

export const BASIC_TYPE_CARDS: readonly BasicTypeCard[] = [
  { name: 'int', ko: '정수형', example: 'age = 17', desc: '소수점이 없는 양수·0·음수' },
  { name: 'float', ko: '실수형', example: 'pi = 3.14', desc: 'IEEE-754 부동소수점 실수' },
  { name: 'str', ko: '문자열', example: 'name = "정보"', desc: '따옴표로 감싼 문자 나열' },
  { name: 'bool', ko: '불(논리)형', example: 'passed = True', desc: '참(True) 또는 거짓(False)' },
];

export interface CollectionTypeCard {
  name: string;
  ko: string;
  syntax: string;
  ordered: string;
  mutable: string;
  duplicates: string;
  useCase: string;
}

export const COLLECTION_TYPE_CARDS: readonly CollectionTypeCard[] = [
  {
    name: 'list',
    ko: '리스트',
    syntax: '[10, 20, 10]',
    ordered: '유지 (인덱스)',
    mutable: '변경 가능',
    duplicates: '허용',
    useCase: '점수 목록 · 동적 배열',
  },
  {
    name: 'tuple',
    ko: '튜플',
    syntax: '(37.5, 127.0)',
    ordered: '유지 (인덱스)',
    mutable: '변경 불가',
    duplicates: '허용',
    useCase: '좌표 · 고정 RGB 값',
  },
  {
    name: 'dict',
    ko: '딕셔너리',
    syntax: '{"이름": "민수"}',
    ordered: '삽입 순서',
    mutable: '변경 가능',
    duplicates: '키 중복 불가',
    useCase: '학번→이름 조회표',
  },
  {
    name: 'set',
    ko: '집합',
    syntax: '{10, 20, 30}',
    ordered: '순서 없음',
    mutable: '변경 가능',
    duplicates: '중복 제거',
    useCase: '중복 없는 태그 · 교집합',
  },
];

export interface CastAndOpsResult {
  raw: string;
  target: CastTarget;
  ok: boolean;
  outputDisplay: string;
  numericValue: number | null;
  pythonExpr: string;
  errorType?: string;
  errorMessage?: string;
  note: string;
  concatVsAdd: {
    strExpr: string;
    strResult: string;
    numExpr: string;
    numResult: string;
  };
  operatorExamples: readonly {
    category: '산술' | '비교' | '논리';
    expr: string;
    result: string;
    meaning: string;
  }[];
}

export function evaluateCastAndOps(
  rawInput: string,
  target: CastTarget,
): CastAndOpsResult {
  const raw = rawInput.slice(0, MAX_CAST_INPUT_LENGTH);
  const trimmed = raw.trim();
  const escaped = raw.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  const pythonExpr = `${target}("${escaped}")`;

  let ok = true;
  let outputDisplay = '';
  let numericValue: number | null = null;
  let errorType: string | undefined;
  let errorMessage: string | undefined;
  let note = '';

  const isIntLiteral = /^[+-]?\d+$/.test(trimmed);
  const isFloatLiteral = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed);

  if (target === 'int') {
    if (isIntLiteral) {
      const parsedBig = BigInt(trimmed);
      outputDisplay = parsedBig.toString();
      const asNum = Number(trimmed);
      numericValue = Number.isSafeInteger(asNum) ? asNum : null;
      note = '정수 형식 문자열을 산술 연산 가능한 int 값으로 변환했습니다.';
    } else if (isFloatLiteral) {
      const asFloat = Number(trimmed);
      ok = false;
      errorType = 'ValueError';
      errorMessage = `ValueError: "${raw}"에는 소수점/지수가 있어 int()로 직접 변환할 수 없습니다.`;
      note = Number.isFinite(asFloat)
        ? `힌트: int(float("${raw}"))처럼 실수로 먼저 바꾸면 ${Math.trunc(asFloat)}이(가) 됩니다.`
        : '범위를 벗어난 실수 표현입니다.';
    } else {
      ok = false;
      errorType = 'ValueError';
      errorMessage = `ValueError: "${raw}"은(는) 10진수 정수(int)로 변환할 수 없습니다.`;
      note = '숫자가 아닌 문자나 빈 문자열을 int()에 넣으면 실행 오류가 발생합니다.';
    }
  } else if (target === 'float') {
    if (isFloatLiteral) {
      const asFloat = Number(trimmed);
      if (!Number.isFinite(asFloat)) {
        ok = false;
        errorType = 'OverflowError';
        errorMessage = `OverflowError: "${raw}"은(는) 64비트 실수 표현 범위를 초과합니다.`;
        note = '더 작은 지수 범위의 값을 입력해 보세요.';
      } else {
        const clean = Object.is(asFloat, -0) ? 0 : asFloat;
        numericValue = clean;
        outputDisplay = Number.isInteger(clean) ? `${clean}.0` : String(clean);
        note = '소수부가 없는 정수도 float로 변환하면 .0이 붙은 부동소수점이 됩니다.';
      }
    } else {
      ok = false;
      errorType = 'ValueError';
      errorMessage = `ValueError: "${raw}"은(는) 실수(float)로 변환할 수 없습니다.`;
      note = '숫자와 선택적 소수점(예: 3.14, -0.5)만 변환할 수 있습니다.';
    }
  } else if (target === 'str') {
    outputDisplay = `"${escaped}"`;
    note = `문자열 길이 len = ${raw.length}. 숫자를 넣어도 글자로 취급되어 + 연산 시 이어 붙습니다.`;
  } else {
    const isTruthy = raw.length > 0;
    outputDisplay = isTruthy ? 'True' : 'False';
    note =
      trimmed === '0' || trimmed.toLowerCase() === 'false'
        ? `주의! "${raw}"은(는) 비어 있지 않은 문자열이므로 bool() 결과가 True입니다.`
        : isTruthy
          ? '길이가 1 이상인 문자열은 모두 참(True)으로 평가됩니다.'
          : '빈 문자열("")은 거짓(False)으로 평가됩니다.';
  }

  const sampleNum =
    numericValue !== null
      ? numericValue
      : isFloatLiteral && Number.isFinite(Number(trimmed))
        ? Number(trimmed)
        : 42;
  const sampleStr =
    isIntLiteral || (isFloatLiteral && Number.isFinite(Number(trimmed)))
      ? trimmed
      : '42';

  const baseInt = Number.isFinite(sampleNum)
    ? Math.max(-999, Math.min(999, Math.trunc(sampleNum)))
    : 17;
  const rhs = 5;
  const floorDiv = Math.floor(baseInt / rhs);
  const pyMod = baseInt - floorDiv * rhs;

  return {
    raw,
    target,
    ok,
    outputDisplay,
    numericValue,
    pythonExpr,
    ...(errorType ? { errorType } : {}),
    ...(errorMessage ? { errorMessage } : {}),
    note,
    concatVsAdd: {
      strExpr: `"${sampleStr}" + "1"`,
      strResult: `"${sampleStr}1"`,
      numExpr: `${sampleNum} + 1`,
      numResult: String(sampleNum + 1),
    },
    operatorExamples: [
      {
        category: '산술',
        expr: `${baseInt} // ${rhs}`,
        result: String(floorDiv),
        meaning: '정수 몫 나눗셈',
      },
      {
        category: '산술',
        expr: `${baseInt} % ${rhs}`,
        result: String(pyMod),
        meaning: '나머지 연산',
      },
      {
        category: '산술',
        expr: '2 ** 4',
        result: '16',
        meaning: '거듭제곱',
      },
      {
        category: '비교',
        expr: `${baseInt} >= 10`,
        result: baseInt >= 10 ? 'True' : 'False',
        meaning: '크기 비교',
      },
      {
        category: '논리',
        expr: `${baseInt} > 0 and ${baseInt} % 2 == 0`,
        result: baseInt > 0 && baseInt % 2 === 0 ? 'True' : 'False',
        meaning: '논리곱 (둘 다 참)',
      },
      {
        category: '논리',
        expr: `not (${baseInt} == 0)`,
        result: baseInt !== 0 ? 'True' : 'False',
        meaning: '논리 부정',
      },
    ],
  };
}

export interface Array2DTraversalStep {
  stepIndex: number;
  row: number;
  col: number;
  value: number;
  linearIndex: number;
  stride: number | null;
  visitedIndices: readonly number[];
  explanation: string;
}

export interface Array2DTraversalResult {
  rows: number;
  cols: number;
  order: TraversalOrder;
  matrix: readonly (readonly number[])[];
  flatMemory: readonly {
    linearIndex: number;
    row: number;
    col: number;
    value: number;
  }[];
  steps: readonly Array2DTraversalStep[];
  nominalStride: number;
  nonContiguousJumps: number;
}

export function traceArray2DTraversal(
  rawRows: number,
  rawCols: number,
  order: TraversalOrder,
): Array2DTraversalResult {
  const rows = clampInt(rawRows, 1, 6, 3);
  const cols = clampInt(rawCols, 1, 6, 4);

  const matrix: number[][] = [];
  const flatMemory: { linearIndex: number; row: number; col: number; value: number }[] = [];

  for (let r = 0; r < rows; r += 1) {
    const rowArr: number[] = [];
    for (let c = 0; c < cols; c += 1) {
      const value = (r + 1) * 10 + (c + 1);
      rowArr.push(value);
      flatMemory.push({ linearIndex: r * cols + c, row: r, col: c, value });
    }
    matrix.push(rowArr);
  }

  const coords: { row: number; col: number }[] = [];
  if (order === 'row-major') {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        coords.push({ row: r, col: c });
      }
    }
  } else {
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        coords.push({ row: r, col: c });
      }
    }
  }

  const steps: Array2DTraversalStep[] = [];
  const visited: number[] = [];
  let nonContiguousJumps = 0;

  coords.forEach(({ row, col }, idx) => {
    const linearIndex = row * cols + col;
    const prevLinear = idx > 0 ? steps[idx - 1].linearIndex : null;
    const stride = prevLinear === null ? null : linearIndex - prevLinear;
    if (stride !== null && stride !== 1) {
      nonContiguousJumps += 1;
    }
    visited.push(linearIndex);
    const value = matrix[row][col];
    const strideText =
      stride === null
        ? '첫 방문 시작점'
        : stride === 1
          ? '이전 주소 +1 (연속 접근)'
          : `이전 주소 ${stride > 0 ? `+${stride}` : stride} (비연속 점프)`;

    steps.push({
      stepIndex: idx,
      row,
      col,
      value,
      linearIndex,
      stride,
      visitedIndices: [...visited],
      explanation: `arr[${row}][${col}] = ${value} → 1차원 메모리 오프셋 ${row}×${cols}+${col} = [${linearIndex}] (${strideText}).`,
    });
  });

  return {
    rows,
    cols,
    order,
    matrix,
    flatMemory,
    steps,
    nominalStride: order === 'row-major' ? 1 : cols,
    nonContiguousJumps,
  };
}

export type RgbChannel = 'R' | 'G' | 'B';

export interface RgbPixelCell {
  label: string;
  rgb: readonly [number, number, number];
}

// 3차원 배열 shape: [2][3][3] (2행 × 3열 × 3채널 R/G/B)
export const RGB_TENSOR_2X3X3: readonly (readonly RgbPixelCell[])[] = [
  [
    { label: '하늘', rgb: [42, 118, 224] },
    { label: '구름', rgb: [235, 240, 248] },
    { label: '노을', rgb: [240, 110, 68] },
  ],
  [
    { label: '숲', rgb: [38, 152, 84] },
    { label: '모래', rgb: [218, 198, 134] },
    { label: '바다', rgb: [24, 78, 196] },
  ],
];

export const RGB_CHANNEL_INDEX: Readonly<Record<RgbChannel, 0 | 1 | 2>> = {
  R: 0,
  G: 1,
  B: 2,
};

// ============================================================================
// 3. oop-instances
// ============================================================================

export type OopBlueprintId = 'library-card' | 'game-character' | 'bank-account';

export interface OopParams {
  instanceCount: number;
  blueprint: OopBlueprintId;
  aliasMode: boolean;
}

export const DEFAULT_OOP_PARAMS: Readonly<OopParams> = {
  instanceCount: 2,
  blueprint: 'library-card',
  aliasMode: false,
};

function isBlueprintId(v: unknown): v is OopBlueprintId {
  return (
    v === 'library-card' || v === 'game-character' || v === 'bank-account'
  );
}

export function parseOopParams(raw: unknown): OopParams {
  const bp = getOwn(raw, 'blueprint');
  const alias = getOwn(raw, 'aliasMode');
  return {
    instanceCount: clampInt(
      getOwn(raw, 'instanceCount'),
      1,
      4,
      DEFAULT_OOP_PARAMS.instanceCount,
    ),
    blueprint: isBlueprintId(bp) ? bp : DEFAULT_OOP_PARAMS.blueprint,
    aliasMode: typeof alias === 'boolean' ? alias : DEFAULT_OOP_PARAMS.aliasMode,
  };
}

export interface OopMethodDef {
  id: string;
  label: string;
  signature: string;
  kind: 'valid' | 'guard' | 'poly';
}

export interface OopBlueprintSpec {
  id: OopBlueprintId;
  title: string;
  varPrefix: string;
  baseClass: string;
  subClass: string;
  constructorSig: string;
  privateField: string;
  encapsulationRule: string;
  inheritanceNote: string;
  polymorphismNote: string;
  methods: readonly OopMethodDef[];
}

export const OOP_BLUEPRINTS: Readonly<Record<OopBlueprintId, OopBlueprintSpec>> = {
  'library-card': {
    id: 'library-card',
    title: '도서관 대출증',
    varPrefix: 'card',
    baseClass: 'LibraryCard',
    subClass: 'VIPCard(LibraryCard)',
    constructorSig: '__init__(self, owner, loans=1)',
    privateField: '_loans (비공개 대출 권수)',
    encapsulationRule: '0 <= _loans <= 최대 대출 한도(일반 3권 / VIP 5권) 위반 시 거부',
    inheritanceNote: 'VIPCard는 LibraryCard의 속성과 메서드를 상속받고 한도를 5권으로 확장',
    polymorphismNote: '같은 describe() 호출이 일반 카드와 VIP 카드에서 서로 다른 안내를 반환',
    methods: [
      { id: 'borrow', label: '대출 (+1)', signature: 'borrow()', kind: 'valid' },
      { id: 'returnBook', label: '반납 (-1)', signature: 'return_book()', kind: 'valid' },
      { id: 'invalidLoan', label: '잘못된 대입 (-2)', signature: 'set_loans(-2)', kind: 'guard' },
      { id: 'describe', label: '정보 출력 (다형성)', signature: 'describe()', kind: 'poly' },
    ],
  },
  'game-character': {
    id: 'game-character',
    title: '게임 캐릭터',
    varPrefix: 'hero',
    baseClass: 'Character',
    subClass: 'Mage(Character)',
    constructorSig: '__init__(self, name, hp)',
    privateField: '_hp (비공개 체력)',
    encapsulationRule: '0 <= _hp <= 최대 체력(전사 100 / 마법사 90), 음수 직접 설정 거부',
    inheritanceNote: 'Mage는 Character를 상속받아 마나(MP)와 얼음 속성 마법을 추가',
    polymorphismNote: '같은 action() 호출이 기본 공격(12)과 얼음 마법(24)으로 다르게 동작',
    methods: [
      { id: 'heal', label: '회복 (+15)', signature: 'heal(15)', kind: 'valid' },
      { id: 'damage', label: '피해 (-30)', signature: 'take_damage(30)', kind: 'valid' },
      { id: 'invalidHp', label: '잘못된 체력 (-50)', signature: 'set_hp(-50)', kind: 'guard' },
      { id: 'action', label: '행동 (다형성)', signature: 'action()', kind: 'poly' },
    ],
  },
  'bank-account': {
    id: 'bank-account',
    title: '은행 계좌',
    varPrefix: 'acc',
    baseClass: 'Account',
    subClass: 'SavingsAccount(Account)',
    constructorSig: '__init__(self, owner, balance)',
    privateField: '_balance (비공개 잔액)',
    encapsulationRule: '음수 입금 및 잔액 초과 출금 거부 (외부 직접 변경 차단)',
    inheritanceNote: 'SavingsAccount는 Account를 상속받아 우대 이율(3.5%)을 적용',
    polymorphismNote: '같은 describe() 호출이 입출금 계좌와 저축 계좌의 이자 안내를 다르게 계산',
    methods: [
      { id: 'deposit', label: '입금 (+5,000)', signature: 'deposit(5000)', kind: 'valid' },
      { id: 'withdraw', label: '출금 (-8,000)', signature: 'withdraw(8000)', kind: 'valid' },
      { id: 'invalidDeposit', label: '음수 입금 (-3,000)', signature: 'deposit(-3000)', kind: 'guard' },
      { id: 'describe', label: '계좌 요약 (다형성)', signature: 'describe()', kind: 'poly' },
    ],
  },
};

export interface OopInstance {
  id: string;
  slotIndex: number;
  varName: string;
  memoryId: string;
  className: string;
  isSubclass: boolean;
  ownerLabel: string;
  privateAttrName: string;
  privateValue: number;
  limitValue: number;
  secondaryAttrName: string;
  secondaryValue: string;
  lastCall: string;
  lastOutput: string;
  lastRejected: boolean;
  callCount: number;
}

const OWNER_NAMES = ['민수', '서연', '지훈', '하은'] as const;

function makeInstance(blueprint: OopBlueprintId, slotIndex: number): OopInstance {
  const num = slotIndex + 1;
  const owner = OWNER_NAMES[slotIndex % OWNER_NAMES.length];
  const isSubclass = slotIndex % 2 === 1;
  const memoryId = `#0x10${num}`;
  const spec = OOP_BLUEPRINTS[blueprint];

  if (blueprint === 'library-card') {
    const limit = isSubclass ? 5 : 3;
    const initLoans = 1;
    return {
      id: `inst-${num}`,
      slotIndex,
      varName: `${spec.varPrefix}_${num}`,
      memoryId,
      className: isSubclass ? 'VIPCard' : 'LibraryCard',
      isSubclass,
      ownerLabel: owner,
      privateAttrName: '_loans',
      privateValue: initLoans,
      limitValue: limit,
      secondaryAttrName: 'loan_days',
      secondaryValue: isSubclass ? '28일 (예약 우선)' : '14일',
      lastCall: `__init__("${owner}", ${initLoans})`,
      lastOutput: `${isSubclass ? 'VIPCard' : 'LibraryCard'} 인스턴스 생성 완료`,
      lastRejected: false,
      callCount: 0,
    };
  }

  if (blueprint === 'game-character') {
    const maxHp = isSubclass ? 90 : 100;
    const initHp = isSubclass ? 70 : 80;
    return {
      id: `inst-${num}`,
      slotIndex,
      varName: `${spec.varPrefix}_${num}`,
      memoryId,
      className: isSubclass ? 'Mage' : 'Character',
      isSubclass,
      ownerLabel: owner,
      privateAttrName: '_hp',
      privateValue: initHp,
      limitValue: maxHp,
      secondaryAttrName: 'skill',
      secondaryValue: isSubclass ? '얼음 마법 (MP 60)' : '기본 검술',
      lastCall: `__init__("${owner}", ${initHp})`,
      lastOutput: `${isSubclass ? 'Mage' : 'Character'} 인스턴스 생성 완료`,
      lastRejected: false,
      callCount: 0,
    };
  }

  const initBal = isSubclass ? 20000 : 10000;
  return {
    id: `inst-${num}`,
    slotIndex,
    varName: `${spec.varPrefix}_${num}`,
    memoryId,
    className: isSubclass ? 'SavingsAccount' : 'Account',
    isSubclass,
    ownerLabel: owner,
    privateAttrName: '_balance',
    privateValue: initBal,
    limitValue: isSubclass ? 35 : 10, // interest rate * 10
    secondaryAttrName: 'rate',
    secondaryValue: isSubclass ? '3.5% (우대)' : '1.0% (기본)',
    lastCall: `__init__("${owner}", ${initBal})`,
    lastOutput: `${isSubclass ? 'SavingsAccount' : 'Account'} 인스턴스 생성 완료`,
    lastRejected: false,
    callCount: 0,
  };
}

export function syncAliasInstances(
  instances: readonly OopInstance[],
  aliasMode: boolean,
): OopInstance[] {
  if (!aliasMode || instances.length < 2) {
    return instances.map((inst) => ({
      ...inst,
      memoryId: `#0x10${inst.slotIndex + 1}`,
    }));
  }
  const primary = instances[0];
  return instances.map((inst, idx) => {
    if (idx !== 1) {
      return inst;
    }
    return {
      ...inst,
      memoryId: primary.memoryId,
      className: primary.className,
      isSubclass: primary.isSubclass,
      ownerLabel: primary.ownerLabel,
      privateAttrName: primary.privateAttrName,
      privateValue: primary.privateValue,
      limitValue: primary.limitValue,
      secondaryAttrName: primary.secondaryAttrName,
      secondaryValue: primary.secondaryValue,
      lastCall: primary.lastCall,
      lastOutput: primary.lastOutput,
      lastRejected: primary.lastRejected,
      callCount: primary.callCount,
    };
  });
}

export function createDefaultInstances(
  blueprint: OopBlueprintId,
  count: number,
  aliasMode = false,
): OopInstance[] {
  const safeCount = clampInt(count, 1, 4, 2);
  const created: OopInstance[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    created.push(makeInstance(blueprint, i));
  }
  return syncAliasInstances(created, aliasMode);
}

export function addInstance(
  instances: readonly OopInstance[],
  blueprint: OopBlueprintId,
  aliasMode = false,
): OopInstance[] {
  if (instances.length >= 4) {
    return [...instances];
  }
  const usedSlots = new Set(instances.map((i) => i.slotIndex));
  let nextSlot = 0;
  while (usedSlots.has(nextSlot) && nextSlot < 4) {
    nextSlot += 1;
  }
  return syncAliasInstances(
    [...instances, makeInstance(blueprint, nextSlot)],
    aliasMode,
  );
}

export function removeInstance(
  instances: readonly OopInstance[],
  targetId?: string,
  aliasMode = false,
): OopInstance[] {
  if (instances.length <= 1) {
    return [...instances];
  }
  const filtered = targetId
    ? instances.filter((i) => i.id !== targetId)
    : instances.slice(0, -1);
  if (filtered.length === 0) {
    return [...instances];
  }
  return syncAliasInstances(filtered, aliasMode);
}

function applyMethodToSingle(
  inst: OopInstance,
  methodName: string,
): OopInstance {
  const nextCount = inst.callCount + 1;

  // library-card
  if (inst.privateAttrName === '_loans') {
    if (methodName === 'borrow') {
      if (inst.privateValue >= inst.limitValue) {
        return {
          ...inst,
          callCount: nextCount,
          lastCall: 'borrow()',
          lastRejected: true,
          lastOutput: `거부(캡슐화): 최대 대출 한도(${inst.limitValue}권)를 초과할 수 없습니다.`,
        };
      }
      const next = inst.privateValue + 1;
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'borrow()',
        lastRejected: false,
        lastOutput: `대출 성공: _loans = ${next}/${inst.limitValue}권`,
      };
    }
    if (methodName === 'returnBook') {
      if (inst.privateValue <= 0) {
        return {
          ...inst,
          callCount: nextCount,
          lastCall: 'return_book()',
          lastRejected: true,
          lastOutput: '거부(캡슐화): 반납할 도서가 없습니다 (_loans는 0 미만 불가).',
        };
      }
      const next = inst.privateValue - 1;
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'return_book()',
        lastRejected: false,
        lastOutput: `반납 완료: _loans = ${next}/${inst.limitValue}권`,
      };
    }
    if (methodName === 'invalidLoan') {
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'set_loans(-2)',
        lastRejected: true,
        lastOutput: '거부(캡슐화): 비공개 속성 _loans에 음수(-2)를 대입할 수 없습니다.',
      };
    }
    if (methodName === 'describe') {
      const msg = inst.isSubclass
        ? `[VIPCard 다형성] ${inst.ownerLabel}: ${inst.privateValue}/${inst.limitValue}권 · 28일 대여 + 예약 우선`
        : `[LibraryCard 기본] ${inst.ownerLabel}: ${inst.privateValue}/${inst.limitValue}권 · 14일 대여`;
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'describe()',
        lastRejected: false,
        lastOutput: msg,
      };
    }
  }

  // game-character
  if (inst.privateAttrName === '_hp') {
    if (methodName === 'heal') {
      if (inst.privateValue >= inst.limitValue) {
        return {
          ...inst,
          callCount: nextCount,
          lastCall: 'heal(15)',
          lastRejected: true,
          lastOutput: `유지(캡슐화): 이미 최대 체력(${inst.limitValue})입니다.`,
        };
      }
      const next = Math.min(inst.limitValue, inst.privateValue + 15);
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'heal(15)',
        lastRejected: false,
        lastOutput: `체력 회복: _hp = ${next}/${inst.limitValue}`,
      };
    }
    if (methodName === 'damage') {
      if (inst.privateValue <= 0) {
        return {
          ...inst,
          callCount: nextCount,
          lastCall: 'take_damage(30)',
          lastRejected: true,
          lastOutput: '거부(캡슐화): 체력이 이미 0입니다 (음수 불가).',
        };
      }
      const next = Math.max(0, inst.privateValue - 30);
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'take_damage(30)',
        lastRejected: false,
        lastOutput: `피해 적용: _hp = ${next}/${inst.limitValue}`,
      };
    }
    if (methodName === 'invalidHp') {
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'set_hp(-50)',
        lastRejected: true,
        lastOutput: '거부(캡슐화): 비공개 속성 _hp는 0 미만(-50)으로 설정할 수 없습니다.',
      };
    }
    if (methodName === 'action') {
      const msg = inst.isSubclass
        ? `[Mage 다형성] ${inst.ownerLabel} → 얼음 마법 시전! (피해 24 · 원거리)`
        : `[Character 기본] ${inst.ownerLabel} → 기본 검 공격! (피해 12 · 근접)`;
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'action()',
        lastRejected: false,
        lastOutput: msg,
      };
    }
  }

  // bank-account
  if (inst.privateAttrName === '_balance') {
    if (methodName === 'deposit') {
      const next = inst.privateValue + 5000;
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'deposit(5000)',
        lastRejected: false,
        lastOutput: `입금 완료: _balance = ${next.toLocaleString('ko-KR')}원`,
      };
    }
    if (methodName === 'withdraw') {
      if (inst.privateValue < 8000) {
        return {
          ...inst,
          callCount: nextCount,
          lastCall: 'withdraw(8000)',
          lastRejected: true,
          lastOutput: `거부(캡슐화): 잔액(${inst.privateValue.toLocaleString('ko-KR')}원)이 부족해 8,000원을 출금할 수 없습니다.`,
        };
      }
      const next = inst.privateValue - 8000;
      return {
        ...inst,
        privateValue: next,
        callCount: nextCount,
        lastCall: 'withdraw(8000)',
        lastRejected: false,
        lastOutput: `출금 완료: _balance = ${next.toLocaleString('ko-KR')}원`,
      };
    }
    if (methodName === 'invalidDeposit') {
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'deposit(-3000)',
        lastRejected: true,
        lastOutput: '거부(캡슐화): 입금액은 양수여야 합니다 (-3,000원 차단).',
      };
    }
    if (methodName === 'describe') {
      const interest = Math.round((inst.privateValue * inst.limitValue) / 1000);
      const msg = inst.isSubclass
        ? `[SavingsAccount 다형성] ${inst.ownerLabel}: ${inst.privateValue.toLocaleString('ko-KR')}원 · 연 3.5% (예상 이자 ${interest.toLocaleString('ko-KR')}원)`
        : `[Account 기본] ${inst.ownerLabel}: ${inst.privateValue.toLocaleString('ko-KR')}원 · 연 1.0% (예상 이자 ${interest.toLocaleString('ko-KR')}원)`;
      return {
        ...inst,
        callCount: nextCount,
        lastCall: 'describe()',
        lastRejected: false,
        lastOutput: msg,
      };
    }
  }

  return inst;
}

export function invokeMethod(
  instances: readonly OopInstance[],
  id: string,
  methodName: string,
  aliasMode: boolean,
): OopInstance[] {
  const targetIdx = instances.findIndex((inst) => inst.id === id);
  if (targetIdx < 0) {
    return [...instances];
  }

  const isAliasedPair = aliasMode && instances.length >= 2 && (targetIdx === 0 || targetIdx === 1);
  if (isAliasedPair) {
    const updatedPrimary = applyMethodToSingle(instances[0], methodName);
    return instances.map((inst, idx) => {
      if (idx === 0) {
        return updatedPrimary;
      }
      if (idx === 1) {
        return {
          ...inst,
          memoryId: updatedPrimary.memoryId,
          className: updatedPrimary.className,
          isSubclass: updatedPrimary.isSubclass,
          ownerLabel: updatedPrimary.ownerLabel,
          privateAttrName: updatedPrimary.privateAttrName,
          privateValue: updatedPrimary.privateValue,
          limitValue: updatedPrimary.limitValue,
          secondaryAttrName: updatedPrimary.secondaryAttrName,
          secondaryValue: updatedPrimary.secondaryValue,
          lastCall: updatedPrimary.lastCall,
          lastOutput: updatedPrimary.lastOutput,
          lastRejected: updatedPrimary.lastRejected,
          callCount: updatedPrimary.callCount,
        };
      }
      return inst;
    });
  }

  return instances.map((inst, idx) =>
    idx === targetIdx ? applyMethodToSingle(inst, methodName) : inst,
  );
}
