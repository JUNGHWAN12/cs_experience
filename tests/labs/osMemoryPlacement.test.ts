import { describe, expect, it } from 'vitest';
import {
  CLASSIC_MEMORY, parseSizes, place, type FitStrategy, type PartitionMode,
} from '../../src/labs/os-resource-lab/memory-placement';

const run = (s: FitStrategy, m: PartitionMode) =>
  place([...CLASSIC_MEMORY.partitions], [...CLASSIC_MEMORY.requests], s, m);

describe('메모리 배치', () => {
  it('가변 분할에서 남은 공간을 같은 자리에서 다시 쓴다', () => {
    const first = run('first', 'variable');
    expect(first).toMatchObject({ failed: [426], holes: [100, 176, 200, 300, 183], externalFragmentation: true });
    expect(first.steps.map(s => s.partition)).toEqual([1, 4, 1, null]);
    expect(first.steps[0]).toEqual({ request: 212, partition: 1, holesAfter: [100, 288, 200, 300, 600] });
    expect(first.internalFragmentation).toBe(0);
    const best = run('best', 'variable');
    expect(best).toMatchObject({ failed: [], holes: [100, 83, 88, 88, 174], externalFragmentation: false });
    expect(best.steps.map(s => s.partition)).toEqual([3, 1, 2, 4]);
    expect(run('worst', 'variable')).toMatchObject({
      failed: [426], holes: [100, 83, 200, 300, 276], externalFragmentation: true,
    });
  });

  it('고정 분할은 배정한 분할을 제외하고 남은 차이를 내부 단편화로 센다', () => {
    expect(run('best', 'fixed')).toMatchObject({ failed: [], holes: [100], internalFragmentation: 433 });
    const first = run('first', 'fixed');
    expect(first).toMatchObject({
      failed: [426], holes: [100, 300], internalFragmentation: 559, externalFragmentation: false,
    });
    expect(first.steps[0].holesAfter).toEqual([100, 200, 300, 600]);
    expect(first.steps.map(s => s.partition)).toEqual([1, 4, 2, null]);
  });

  it('같은 크기라면 앞 분할을 고르고 실패 후에도 다음 요청을 처리한다', () => {
    for (const strategy of ['first', 'best', 'worst'] as const) {
      const result = place([100, 100], [150, 100, 100], strategy, 'fixed');
      expect(result.steps.map(s => s.partition)).toEqual([null, 0, 1]);
      expect(result.holes).toEqual([]);
      expect(result.externalFragmentation).toBe(true);
    }
  });

  it('전체 공간보다 큰 요청은 외부 단편화와 구분한다', () => {
    expect(place([100], [1000], 'first', 'variable')).toMatchObject({
      failed: [1000], externalFragmentation: false,
    });
  });

  it('두 번째 미션에서는 최초 적합만 세 요청을 모두 배치한다', () => {
    const partitions = [500, 300];
    const requests = [200, 300, 300];
    expect(place(partitions, requests, 'first', 'variable').holes).toEqual([0, 0]);
    expect(place(partitions, requests, 'best', 'variable').failed).toEqual([300]);
    expect(partitions).toEqual([500, 300]);
  });
});

describe('분할과 요청 크기 입력', () => {
  it('쉼표와 공백을 섞거나 범위 양 끝을 입력할 수 있다', () => {
    expect(parseSizes('212, 417 112').ok).toBe(true);
    expect(parseSizes(' 1, 2 3 4 5 6 7 9999 ')).toEqual({ ok: true, value: [1, 2, 3, 4, 5, 6, 7, 9999] });
  });

  it('빈 목록, 범위를 벗어난 크기와 개수, 정수가 아닌 입력을 거부한다', () => {
    for (const bad of ['', '0', '-5', 'abc', '1,2,3,4,5,6,7,8,9', '10000', '1.5', '1e3', '1,,2']) {
      expect(parseSizes(bad).ok).toBe(false);
    }
  });
});
