export type Base = 2 | 8 | 10 | 16;
export type BitWidth = 4 | 8;
export type VarCount = 2 | 3 | 4;
export type EngineResult<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false, error } as const);
const digits = '0123456789ABCDEF';

export function convertBase(input: string, from: Base, to: Base): EngineResult<{ result: string; steps: string[] }> {
  const text = input.trim().toUpperCase();
  if (!text) return fail('변환할 수를 입력하세요.');
  const steps: string[] = [];
  let n = 0n;
  for (const char of text) {
    const digit = digits.indexOf(char);
    if (digit < 0 || digit >= from) return fail(`${from}진수에는 ${digits.slice(0, from)}만 쓸 수 있습니다.`);
    const next = n * BigInt(from) + BigInt(digit);
    if (from !== 10) steps.push(`${n} × ${from} + ${digit} = ${next}`);
    n = next;
  }
  if (to === 10) {
    if (!steps.length) steps.push(`10진수 값은 ${n}입니다.`);
    return { ok: true, value: { result: String(n), steps } };
  }
  const base = BigInt(to);
  let result = '';
  do {
    const remainder = digits[Number(n % base)];
    steps.push(`${n} ÷ ${to} = ${n / base}, 나머지 ${remainder}`);
    result = remainder + result;
    n /= base;
  } while (n);
  steps.push(`나머지를 아래에서 위로 읽으면 ${result}입니다.`);
  return { ok: true, value: { result, steps } };
}

function word(n: number, bits: BitWidth) {
  return (n & (2 ** bits - 1)).toString(2).padStart(bits, '0');
}

export function toTwosComplement(n: number, bits: BitWidth): EngineResult<string> {
  const bound = 2 ** (bits - 1);
  if (!Number.isInteger(n) || n < -bound || n >= bound) {
    return fail(`${bits}비트에서는 ${-bound}부터 ${bound - 1}까지의 정수를 입력하세요.`);
  }
  return { ok: true, value: word(n, bits) };
}

function binaryError(a: string, b: string, bits?: BitWidth) {
  if (!a || !b) return '두 이진수를 모두 입력하세요.';
  if (!/^[01]+$/.test(a) || !/^[01]+$/.test(b)) return '이진수에는 0과 1만 쓸 수 있습니다.';
  if (bits && Math.max(a.length, b.length) > bits) return `${bits}비트 이내로 입력하세요.`;
}

export function addBinary(a: string, b: string, bits: BitWidth): EngineResult<{
  sum: string; carryOut: 0 | 1; overflow: boolean; carries: string;
}> {
  const error = binaryError(a, b, bits);
  if (error) return fail(error);
  const left = a.padStart(bits, '0');
  const right = b.padStart(bits, '0');
  let carryOut: 0 | 1 = 0;
  let sum = '';
  let carries = '';
  for (let i = bits - 1; i >= 0; i--) {
    const value: number = Number(left[i]) + Number(right[i]) + carryOut;
    sum = (value % 2) + sum;
    carryOut = value >= 2 ? 1 : 0;
    carries = carryOut + carries;
  }
  const overflow = left[0] === right[0] && left[0] !== sum[0];
  return { ok: true, value: { sum, carryOut, overflow, carries } };
}

export function subtractBinary(a: string, b: string, bits: BitWidth): EngineResult<{
  difference: string; overflow: boolean; steps: string[];
}> {
  const error = binaryError(a, b, bits);
  if (error) return fail(error);
  const left = a.padStart(bits, '0');
  const right = b.padStart(bits, '0');
  const n = parseInt(right, 2);
  const complement = word(-n, bits);
  const addition = addBinary(left, complement, bits);
  if (!addition.ok) return addition;
  const difference = addition.value.sum;
  // Negating the minimum signed word wraps, so use the original operand signs.
  const overflow = left[0] !== right[0] && left[0] !== difference[0];
  const steps = [
    `${right}의 모든 비트를 뒤집으면 ${word(~n, bits)}입니다.`,
    `1을 더해 ${bits}비트만 남기면 ${complement}입니다.`,
    `${left} + ${complement} = ${difference} (하위 ${bits}비트)`,
  ];
  return { ok: true, value: { difference, overflow, steps } };
}

export function multiplyBinary(a: string, b: string): EngineResult<{ product: string; partials: string[] }> {
  const error = binaryError(a, b);
  if (error) return fail(error);
  let product = 0n;
  const partials = [...b].reverse().map((bit, shift) => {
    const partial = bit === '1' ? BigInt('0b' + a) << BigInt(shift) : 0n;
    product += partial;
    return partial.toString(2);
  });
  return { ok: true, value: { product: product.toString(2), partials } };
}

export function divideBinary(dividend: string, divisor: string): EngineResult<{
  quotient: string; remainder: string; steps: string[];
}> {
  const error = binaryError(dividend, divisor);
  if (error) return fail(error);
  const d = BigInt('0b' + divisor);
  if (d === 0n) return fail('0으로 나눌 수 없습니다.');
  const steps: string[] = [];
  let remainder = 0n;
  let quotient = '';
  for (const bit of dividend) {
    const current = remainder * 2n + BigInt(bit);
    const subtract = current >= d;
    remainder = subtract ? current - d : current;
    quotient += subtract ? '1' : '0';
    steps.push(`내린 비트 ${bit} · ${current.toString(2)} ${subtract ? '−' : '<'} ${divisor} → 몫 ${quotient}, 나머지 ${remainder.toString(2)}`);
  }
  return { ok: true, value: { quotient: quotient.replace(/^0+(?=.)/, ''), remainder: remainder.toString(2), steps } };
}

// Bit i of a mask holds the output for truth-table row i.
function parseExpression(expr: string, vars: VarCount) {
  const input = expr.replace(/\s/g, '');
  const variables = [...'ABCD'].slice(0, vars);
  const rows = Array.from({ length: 2 ** vars }, (_, i) => i);
  const ones = (1 << rows.length) - 1;
  const masks = variables.map((_, index) =>
    rows.reduce((mask, row) => mask | (((row >> (vars - index - 1)) & 1) << row), 0),
  );
  let pos = 0;
  let gates = 0;

  function factor(): number {
    const token = input[pos++];
    let mask: number;
    if (token === '(') {
      mask = sum();
      if (input[pos++] !== ')') throw new SyntaxError();
    } else if (token === '0' || token === '1') {
      mask = token === '1' ? ones : 0;
    } else {
      const index = variables.indexOf(token);
      if (index < 0) throw new SyntaxError();
      mask = masks[index];
    }
    while (input[pos] === "'") {
      mask ^= ones;
      gates++;
      pos++;
    }
    return mask;
  }

  function product(): number {
    let mask = factor();
    while (pos < input.length && input[pos] !== '+' && input[pos] !== ')') {
      if (input[pos] === '·') pos++;
      mask &= factor();
      gates++;
    }
    return mask;
  }

  function sum(): number {
    let mask = product();
    while (input[pos] === '+') {
      pos++;
      mask |= product();
      gates++;
    }
    return mask;
  }

  try {
    const result = sum();
    if (pos !== input.length) return null;
    const outputs = rows.map((i): 0 | 1 => result & (1 << i) ? 1 : 0);
    return { variables, outputs, gates };
  } catch {
    return null;
  }
}

export function truthTable(expr: string, vars: VarCount): EngineResult<{ variables: string[]; outputs: (0 | 1)[] }> {
  const parsed = parseExpression(expr, vars);
  if (!parsed) return fail('논리식의 변수, 괄호와 연산자를 확인하세요.');
  const { variables, outputs } = parsed;
  return { ok: true, value: { variables, outputs } };
}

export function gateCount(expr: string): number {
  return parseExpression(expr, 4)?.gates ?? 0;
}

// Quine–McCluskey: merge pairs differing in one fixed position. A dash
// represents a variable eliminated from this product term.
function primeImplicants(terms: number[], vars: VarCount) {
  let level = new Set(terms.map(n => n.toString(2).padStart(vars, '0')));
  const primes: string[] = [];
  while (level.size) {
    const next = new Set<string>();
    for (const pattern of level) {
      let merged = false;
      for (let i = 0; i < vars; i++) {
        if (pattern[i] === '-') continue;
        const replace = (bit: string) => pattern.slice(0, i) + bit + pattern.slice(i + 1);
        if (level.has(replace(pattern[i] === '1' ? '0' : '1'))) {
          next.add(replace('-'));
          merged = true;
        }
      }
      if (!merged) primes.push(pattern);
    }
    level = next;
  }
  return primes.map(pattern => {
    const bits = [...pattern];
    const group = terms.filter(n => bits.every((bit, i) =>
      bit === '-' || Number(bit) === ((n >> (vars - 1 - i)) & 1),
    ));
    const expression = bits.map((bit, i) =>
      bit === '-' ? '' : 'ABCD'[i] + (bit === '0' ? "'" : ''),
    ).join('') || '1';
    return { group, expression, literals: bits.filter(bit => bit !== '-').length };
  });
}

export function simplifyKMap(minterms: number[], vars: VarCount): { expression: string; groups: number[][] } {
  const terms = [...new Set(minterms)].filter(n => Number.isInteger(n) && n >= 0 && n < 2 ** vars).sort((a, b) => a - b);
  if (!terms.length) return { expression: '0', groups: [] };
  const primes = primeImplicants(terms, vars);
  const options = terms.map(n => primes.filter(prime => prime.group.includes(n)));
  const essential = new Set(options.filter(list => list.length === 1).map(list => list[0]));
  let best: typeof primes = [];
  let cost = Infinity;

  function search(chosen: typeof primes, literals: number) {
    if (literals >= cost) return;
    const missing = options.find(list => !list.some(prime => chosen.includes(prime)));
    if (!missing) {
      best = chosen;
      cost = literals;
      return;
    }
    for (const prime of missing) search([...chosen, prime], literals + prime.literals);
  }
  search([...essential], [...essential].reduce((sum, prime) => sum + prime.literals, 0));
  return { expression: best.map(p => p.expression).join(' + '), groups: best.map(p => p.group) };
}
