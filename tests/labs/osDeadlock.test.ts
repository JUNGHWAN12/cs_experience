import { describe, expect, it } from 'vitest';
import {
  DEADLOCK_SCENARIOS, detectDeadlock, findCycle, terminate, type Rag,
} from '../../src/labs/os-resource-lab/deadlock';

const S = DEADLOCK_SCENARIOS;

describe('자원 할당 그래프', () => {
  it('자원이 하나씩이면 순환에 속한 두 프로세스가 모두 막힌다', () => {
    expect(findCycle(S['classic-cycle'])).toEqual(['P1', 'R2', 'P2', 'R1']);
    expect(detectDeadlock(S['classic-cycle'])).toEqual({ finishOrder: [], deadlocked: ['P1', 'P2'] });
  });

  it('자원이 두 개씩이면 순환이 있어도 P2가 자원을 돌려줄 수 있다', () => {
    expect(findCycle(S['cycle-no-deadlock'])).toEqual(['P1', 'R1', 'P3', 'R2']);
    expect(detectDeadlock(S['cycle-no-deadlock'])).toEqual({
      finishOrder: ['P2', 'P1', 'P3', 'P4'], deadlocked: [],
    });
  });

  it('빈 R2를 쓸 수 있으면 P1부터 끝난다', () => {
    expect(findCycle(S.safe)).toBeNull();
    expect(detectDeadlock(S.safe)).toEqual({ finishOrder: ['P1', 'P2'], deadlocked: [] });
  });

  it('종료한 프로세스의 요청과 할당만 지우고 모두 종료하거나 다시 종료해도 안전하다', () => {
    const remaining = terminate(S['classic-cycle'], 'P1');
    expect(remaining.processes).toEqual(['P2']);
    expect(remaining.requests).toEqual([['P2', 'R1']]);
    expect(remaining.assignments).toEqual([['R2', 'P2']]);
    expect(detectDeadlock(remaining)).toEqual({ finishOrder: ['P2'], deadlocked: [] });
    const none = terminate(remaining, 'P2');
    expect(findCycle(none)).toBeNull();
    expect(detectDeadlock(none)).toEqual({ finishOrder: [], deadlocked: [] });
    expect(terminate(none, 'P2')).toEqual(none);
    expect(Object.isFrozen(S)).toBe(true);
    expect(S['classic-cycle'].processes).toEqual(['P1', 'P2']);
  });

  it('같은 자원을 두 번 요청하면 두 인스턴스가 모두 반환될 때까지 기다린다', () => {
    const graph: Rag = {
      processes: ['P3', 'P2', 'P1'],
      resources: [{ id: 'R1', instances: 3 }],
      requests: [['P1', 'R1'], ['P1', 'R1']],
      assignments: [['R1', 'P2'], ['R1', 'P2']],
    };
    expect(detectDeadlock(graph)).toEqual({ finishOrder: ['P2', 'P1', 'P3'], deadlocked: [] });
  });

  it('진입 경로를 제외하고 순환에 속한 가장 작은 프로세스부터 표시한다', () => {
    const graph: Rag = {
      processes: ['P3', 'P1', 'P2'],
      resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }],
      requests: [['P1', 'R1'], ['P2', 'R1'], ['P3', 'R2']],
      assignments: [['R1', 'P3'], ['R2', 'P2']],
    };
    expect(findCycle(graph)).toEqual(['P2', 'R1', 'P3', 'R2']);
    expect(detectDeadlock(graph)).toEqual({ finishOrder: [], deadlocked: ['P1', 'P2', 'P3'] });
  });
});
