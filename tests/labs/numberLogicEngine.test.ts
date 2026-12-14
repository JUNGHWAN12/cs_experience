import { describe, expect, it } from 'vitest';
import {
  addBinary, convertBase, divideBinary, gateCount, multiplyBinary, simplifyKMap,
  subtractBinary, toTwosComplement, truthTable, type EngineResult,
} from '../../src/labs/number-logic-lab/engine';

function value<T>(result: EngineResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('진법 변환과 이진 연산', () => {
  it('같은 수를 네 진법으로 바꾸고 나머지를 기록한다', () => {
    expect(convertBase('45', 10, 2)).toEqual({ ok: true, value: expect.objectContaining({ result: '101101' }) });
    expect(value(convertBase('45', 10, 2)).steps[0]).toMatch(/45.*2.*22.*1/);
    expect(value(convertBase('101101', 2, 16)).result).toBe('2D');
    expect(value(convertBase('2D', 16, 8)).result).toBe('55');
    expect(value(convertBase('2d', 16, 10)).result).toBe('45');
    expect(value(convertBase('0', 8, 2)).result).toBe('0');
  });

  it('2의 보수로 음수와 부호 있는 범위의 끝을 표현한다', () => {
    expect(value(toTwosComplement(-5, 8))).toBe('11111011');
    expect(value(toTwosComplement(-128, 8))).toBe('10000000');
    expect(value(toTwosComplement(7, 4))).toBe('0111');
  });

  it('최상위 자리올림과 부호 있는 오버플로를 구별한다', () => {
    expect(value(addBinary('0111', '0001', 4))).toMatchObject({ sum: '1000', carryOut: 0, overflow: true, carries: '0111' });
    expect(value(addBinary('1111', '0001', 4))).toMatchObject({ sum: '0000', carryOut: 1, overflow: false });
  });

  it('빼는 수가 최솟값일 때도 뺄셈의 부호를 정확히 판정한다', () => {
    expect(value(subtractBinary('0101', '0111', 4))).toMatchObject({ difference: '1110', overflow: false });
    expect(value(subtractBinary('0000', '1000', 4)).overflow).toBe(true);
    expect(value(subtractBinary('1000', '1000', 4)).overflow).toBe(false);
  });

  it('낮은 자리부터 부분곱을 더하고 긴 나눗셈의 몫과 나머지를 구한다', () => {
    expect(value(multiplyBinary('101', '11'))).toEqual({ product: '1111', partials: ['101', '1010'] });
    expect(value(multiplyBinary('101', '10')).partials).toEqual(['0', '1010']);
    expect(value(divideBinary('1101', '11'))).toMatchObject({ quotient: '100', remainder: '1' });
    expect(value(divideBinary('10', '11'))).toMatchObject({ quotient: '0', remainder: '10' });
  });

  it('잘못된 입력은 한국어로 설명한다', () => {
    for (const result of [
      convertBase('102', 2, 10), convertBase('', 10, 2), convertBase('8', 8, 16),
      toTwosComplement(200, 8), toTwosComplement(-9, 4), addBinary('11111', '0', 4),
      subtractBinary('10', '2', 8), multiplyBinary('', '1'), divideBinary('1101', '0'),
      divideBinary('1', '000'), divideBinary('12', '1'),
    ]) {
      expect(result).toEqual({ ok: false, error: expect.stringMatching(/[가-힣]/) });
    }
  });
});

describe('논리식과 카르노 맵', () => {
  it('변수 순서, 괄호, 상수와 연산자 우선순위를 지킨다', () => {
    expect(value(truthTable("(A + B)' + A·B", 2))).toEqual({ variables: ['A', 'B'], outputs: [1, 0, 0, 1] });
    expect(value(truthTable("0 + AB'1", 2)).outputs).toEqual([0, 0, 1, 0]);
    expect(gateCount("(A + B)'C")).toBe(3);
    for (const expr of ['', 'A+', '(AB', 'A··B', 'D', 'A|B']) {
      expect(truthTable(expr, 2).ok).toBe(false);
    }
  });

  for (const [m, v, literals] of [
    [[1, 3, 5, 7], 3, 1], [[0, 1, 2, 3], 2, 0],
    [[0, 2, 8, 10], 4, 2], [[0, 1, 2, 5, 6, 7], 3, 6],
  ] as const) {
    it(`최소항 ${m}의 진리표를 리터럴 ${literals}개로 나타낸다`, () => {
      const s = simplifyKMap([...m], v);
      const t = value(truthTable(s.expression, v));
      expect(t.outputs.flatMap((o, i) => (o ? [i] : []))).toEqual([...m]);
      expect((s.expression.match(/[A-D]/g) ?? []).length).toBe(literals);
      expect([...new Set(s.groups.flat())].sort((a, b) => a - b)).toEqual([...m]);
    });
  }

  it('상수와 한 변수로 간략화하고 게이트 수를 비교한다', () => {
    expect(simplifyKMap([], 3).expression).toBe('0');
    expect(simplifyKMap([0, 1, 2, 3], 2).expression).toBe('1');
    expect(gateCount("A'B + AB")).toBeGreaterThan(gateCount(simplifyKMap([1, 3], 2).expression));
  });
});
