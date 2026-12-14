import {
  addBinary, divideBinary, multiplyBinary, subtractBinary, toTwosComplement,
  type Base, type BitWidth, type EngineResult,
} from '../engine';

export const operations = { add: '덧셈', subtract: '뺄셈', multiply: '곱셈', divide: '나눗셈' };
export const bases = [2, 8, 10, 16] as const;
type Params = {
  value: string;
  fromBase: Base;
  target: Base;
  bits: BitWidth;
  operation: keyof typeof operations;
  operandBase: 2 | 10;
  a: string;
  b: string;
};

export function parseParams(raw: Record<string, unknown> = {}): Params {
  const bits = raw.bits === 4 ? 4 : 8;
  const operandBase = raw.operandBase === 2 ? 2 : 10;
  const { operation } = raw;
  const fromBase = bases.find(base => base === raw.fromBase) ?? 10;
  return {
    value: typeof raw.value === 'string' ? raw.value : '45',
    fromBase,
    target: bases.find(base => base === raw.target) ?? (fromBase === 2 ? 10 : 2),
    bits,
    operation: operation === 'subtract' || operation === 'multiply' || operation === 'divide' ? operation : 'add',
    operandBase,
    a: typeof raw.a === 'string' ? raw.a : (2 ** (bits - 1) - 1).toString(operandBase),
    b: typeof raw.b === 'string' ? raw.b : '1',
  };
}

export function isSigned({ operation }: Params) {
  return operation === 'add' || operation === 'subtract';
}

function decimal(word: string, signed: boolean) {
  return parseInt(word, 2) - (signed && word[0] === '1' ? 2 ** word.length : 0);
}

export function operand(text: string, params: Params): EngineResult<string> {
  const { bits, operandBase } = params;
  if (!text.trim()) return { ok: false, error: '수를 입력하세요.' };
  if (operandBase === 2) {
    if (!/^[01]+$/.test(text)) return { ok: false, error: '이진수에는 0과 1만 쓸 수 있습니다.' };
    if (text.length > bits) return { ok: false, error: `${bits}비트 이내로 입력하세요.` };
    return { ok: true, value: text.padStart(bits, '0') };
  }
  if (!/^-?\d+$/.test(text)) return { ok: false, error: '10진 정수를 입력하세요.' };
  const n = Number(text);
  if (isSigned(params)) return toTwosComplement(n, bits);
  if (n < 0 || n >= 2 ** bits) {
    return { ok: false, error: `부호 없는 ${bits}비트 정수는 0부터 ${2 ** bits - 1}까지입니다.` };
  }
  return { ok: true, value: n.toString(2).padStart(bits, '0') };
}

export function switchBase(params: Params, base: 2 | 10): Params {
  function convert(text: string) {
    const parsed = operand(text, params);
    if (!parsed.ok) return text;
    return base === 2 ? parsed.value : String(decimal(parsed.value, isSigned(params)));
  }
  return { ...params, operandBase: base, a: convert(params.a), b: convert(params.b) };
}

type Calculation = {
  steps: string[];
  metrics: { label: string; value: string }[];
  equation: string;
};

export function calculate(params: Params, a: string, b: string): EngineResult<Calculation> {
  const { bits, operation } = params;
  const left = decimal(a, isSigned(params));
  const right = decimal(b, isSigned(params));
  if (operation === 'multiply') {
    const result = multiplyBinary(left.toString(2), right.toString(2));
    if (!result.ok) return result;
    const { product, partials } = result.value;
    let total = 0;
    const steps = partials.map((part, i) => {
      const previous = total.toString(2);
      total += parseInt(part, 2);
      return `오른쪽 ${i + 1}번째 비트 ${b[bits - i]} · 왼쪽으로 ${i}칸 이동 · 부분곱 ${part} · ${previous} + ${part} = ${total.toString(2)}`;
    });
    return { ok: true, value: {
      steps, metrics: [{ label: '곱', value: product }], equation: `${left} × ${right} = ${left * right}`,
    } };
  }
  if (operation === 'divide') {
    const result = divideBinary(left.toString(2), right.toString(2));
    if (!result.ok) return result;
    const { quotient, remainder, steps } = result.value;
    return { ok: true, value: {
      steps, metrics: [{ label: '몫', value: quotient }, { label: '나머지', value: remainder }],
      equation: `${left} ÷ ${right} = ${Math.floor(left / right)}, 나머지 ${left % right}`,
    } };
  }
  let answer: string;
  let overflow: boolean;
  let steps: string[];
  const metrics = [];
  if (operation === 'add') {
    const result = addBinary(a, b, bits);
    if (!result.ok) return result;
    const { sum, carries, carryOut } = result.value;
    answer = sum;
    overflow = result.value.overflow;
    steps = Array.from({ length: bits }, (_, i) => {
      const k = bits - 1 - i;
      return `오른쪽 ${i + 1}번째 · ${a[k]} + ${b[k]} + 올림 ${carries[k + 1] ?? 0} → 합 ${sum[k]}, 다음 올림 ${carries[k]}`;
    });
    metrics.push({ label: '최상위 자리올림', value: String(carryOut) });
  } else {
    const result = subtractBinary(a, b, bits);
    if (!result.ok) return result;
    answer = result.value.difference;
    overflow = result.value.overflow;
    steps = result.value.steps;
  }
  metrics.unshift({ label: operation === 'add' ? '합' : '차', value: answer });
  metrics.push({ label: '오버플로', value: overflow ? '발생' : '없음' });
  const equation = operation === 'add' ? `${left} + (${right}) = ${left + right}` : `${left} − (${right}) = ${left - right}`;
  return { ok: true, value: {
    steps, metrics,
    equation: `${equation} · ${bits}비트로 읽은 값 ${decimal(answer, true)}`,
  } };
}
