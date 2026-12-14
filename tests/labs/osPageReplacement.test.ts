import { describe, expect, it } from 'vitest';
import {
  BELADY_REFS, CLASSIC_REFS, parseReferenceString, simulatePaging, type ReplacementAlgorithm,
} from '../../src/labs/os-resource-lab/page-replacement';

const f = (r: readonly number[], n: number, a: ReplacementAlgorithm) => simulatePaging([...r], n, a).faults;

describe('페이지 교체', () => {
  it('기본 참조열을 프레임 3개로 처리한다', () => {
    expect([f(CLASSIC_REFS, 3, 'FIFO'), f(CLASSIC_REFS, 3, 'LRU'), f(CLASSIC_REFS, 3, 'OPT')]).toEqual([15, 12, 9]);
  });

  it('벨레이디 예제에서 프레임을 늘리면 FIFO의 부재가 늘고 LRU의 부재는 줄어든다', () => {
    expect([f(BELADY_REFS, 3, 'FIFO'), f(BELADY_REFS, 4, 'FIFO')]).toEqual([9, 10]);
    expect([f(BELADY_REFS, 3, 'LRU'), f(BELADY_REFS, 4, 'LRU')]).toEqual([10, 8]);
  });

  it('첫 빈 프레임부터 채우고 교체할 때도 이전 단계의 기록을 보존한다', () => {
    const { steps } = simulatePaging([...CLASSIC_REFS], 3, 'FIFO');
    expect(steps[0]).toEqual({ page: 7, frames: [7, null, null], fault: true, evicted: null });
    expect(steps[3]).toEqual({ page: 2, frames: [2, 0, 1], fault: true, evicted: 7 });
    expect(steps[4]).toEqual({ page: 0, frames: [2, 0, 1], fault: false, evicted: null });
  });

  it('OPT에서 다시 쓰이지 않는 페이지는 프레임 번호가 아닌 적재 순으로 내보낸다', () => {
    const { steps } = simulatePaging([1, 2, 3, 4, 2, 3, 5], 3, 'OPT');
    expect(steps[6]).toEqual({ page: 5, frames: [4, 5, 3], fault: true, evicted: 2 });
  });

  it('프레임 수의 양 끝값 1과 7을 허용한다', () => {
    expect(simulatePaging([1, 1, 1], 1, 'LRU')).toMatchObject({ faults: 1, hits: 2 });
    expect(f(CLASSIC_REFS, 7, 'FIFO')).toBe(6);
  });

  it('1~7 사이 정수 외의 프레임 수를 거부한다', () => {
    expect(() => simulatePaging([1], 0, 'FIFO')).toThrow();
    for (const n of [8, 1.5, NaN]) expect(() => simulatePaging([1], n, 'FIFO')).toThrow();
  });
});

describe('참조열 입력', () => {
  it('공백으로 구분한 0~9 사이 페이지 번호를 1~30개까지 받는다', () => {
    expect(parseReferenceString(' 0 ')).toEqual({ ok: true, value: [0] });
    const refs = Array(30).fill(9);
    expect(parseReferenceString(refs.join('  '))).toEqual({ ok: true, value: refs });
  });

  it('빈 입력, 잘못된 페이지 번호, 30개 초과 입력에 한국어 오류를 돌려준다', () => {
    for (const bad of ['', 'a', '10', '1 2 -3', Array(31).fill('1').join(' '), '   ', '1.5']) {
      expect(parseReferenceString(bad)).toEqual({ ok: false, error: expect.stringMatching(/[가-힣]/) });
    }
  });
});
