import { describe, expect, it } from 'vitest';
import {
  CLASSIC_DISK, CLASSIC_PROCS, processStatesAt, scheduleCpu, scheduleDisk,
  type DiskAlgorithm,
} from '../../src/labs/os-resource-lab/engine';

describe('CPU 스케줄링', () => {
  it('기본 작업의 대기 시간과 우선순위 실행 순서를 계산한다', () => {
    expect(scheduleCpu([...CLASSIC_PROCS], 'FCFS').avgWaiting).toBe(17);
    expect(scheduleCpu([...CLASSIC_PROCS], 'SJF').avgWaiting).toBe(3);
    expect(scheduleCpu([...CLASSIC_PROCS], 'RR', 4).perProcess.map(p => p.waiting)).toEqual([6, 4, 7]);
    expect(scheduleCpu([...CLASSIC_PROCS], 'PRIORITY').timeline.map(s => s.procId)).toEqual(['P2', 'P3', 'P1']);
    expect(scheduleCpu([...CLASSIC_PROCS], 'FCFS').avgTurnaround).toBe(27);
  });

  it('도착 사이의 유휴 구간과 도착 전 상태를 보존한다', () => {
    const procs = [
      { id: 'P1', arrival: 0, burst: 2, priority: 1 },
      { id: 'P2', arrival: 5, burst: 1, priority: 1 },
    ];
    const idle = scheduleCpu(procs, 'FCFS');
    expect(idle.timeline).toEqual([
      { procId: 'P1', start: 0, end: 2 },
      { procId: null, start: 2, end: 5 },
      { procId: 'P2', start: 5, end: 6 },
    ]);
    expect(processStatesAt(procs, idle, 2)).toEqual({ P1: 'terminated', P2: 'new' });
    expect(processStatesAt(procs, idle, 5).P2).toBe('running');
  });

  it('실행 시간 동률일 때 입력 순서를 바꿔도 결과가 같다', () => {
    expect(scheduleCpu([...CLASSIC_PROCS].reverse(), 'SJF')).toEqual(scheduleCpu([...CLASSIC_PROCS], 'SJF'));
  });

  it.each(['FCFS', 'SJF', 'PRIORITY', 'RR'] as const)('%s 동률은 도착 시각과 ID 순으로 푼다', algorithm => {
    const procs = [
      { id: 'Z', arrival: 2, burst: 3, priority: 2 },
      { id: 'C', arrival: 4, burst: 1, priority: 1 },
      { id: 'B', arrival: 3, burst: 1, priority: 1 },
      { id: 'A', arrival: 4, burst: 1, priority: 1 },
    ];
    const result = scheduleCpu(procs, algorithm, 4);
    expect(result.timeline.map(s => s.procId)).toEqual([null, 'Z', 'B', 'A', 'C']);
    expect(scheduleCpu([...procs].reverse(), algorithm, 4)).toEqual(result);
  });

  it('시점에 따라 준비, 실행, 종료를 구분한다', () => {
    const r = scheduleCpu([...CLASSIC_PROCS], 'FCFS');
    expect(processStatesAt([...CLASSIC_PROCS], r, 1)).toEqual({ P1: 'running', P2: 'ready', P3: 'ready' });
    expect(processStatesAt([...CLASSIC_PROCS], r, 30)).toEqual({ P1: 'terminated', P2: 'terminated', P3: 'terminated' });
  });

  it('RR은 할당량이 끝나는 시각에 도착한 작업까지 대기열에 넣고 현재 작업을 다시 넣는다', () => {
    const result = scheduleCpu([
      { id: 'A', arrival: 0, burst: 6, priority: 1 },
      { id: 'B', arrival: 4, burst: 1, priority: 1 },
      { id: 'C', arrival: 1, burst: 1, priority: 1 },
    ], 'RR', 4);
    expect(result.timeline.map(s => s.procId)).toEqual(['A', 'C', 'B', 'A']);
  });

  it('진행할 수 없는 할당량을 거부한다', () => {
    expect(() => scheduleCpu([...CLASSIC_PROCS], 'RR', 0)).toThrow();
  });
});

describe('디스크 스케줄링', () => {
  const up = { maxCylinder: 199, direction: 'up' } as const;

  it('기본 요청의 총 이동 거리에 끝점과 복귀 거리를 포함한다', () => {
    const d = (a: DiskAlgorithm, dir: 'up' | 'down') =>
      scheduleDisk([...CLASSIC_DISK.requests], 53, a, { maxCylinder: 199, direction: dir }).totalMovement;
    expect(d('FCFS', 'up')).toBe(640);
    expect(d('SSTF', 'up')).toBe(236);
    expect(d('SCAN', 'down')).toBe(236);
    expect(d('SCAN', 'up')).toBe(331);
    expect(d('C-SCAN', 'up')).toBe(382);
  });

  it('요청이 없으면 이동하지 않는다', () => {
    expect(scheduleDisk([], 53, 'SSTF', { maxCylinder: 199, direction: 'up' })).toEqual({ path: [53], totalMovement: 0 });
  });

  it('SSTF는 같은 거리에서 작은 번호를 택하고 중복 요청도 처리한다', () => {
    expect(scheduleDisk([60, 40, 40], 50, 'SSTF', up).path).toEqual([50, 40, 40, 60]);
  });

  it('C-SCAN 하행은 시작점 요청을 먼저 처리하고 0에서 199로 복귀한다', () => {
    expect(scheduleDisk([90, 10, 50, 75], 50, 'C-SCAN', { ...up, direction: 'down' }).path)
      .toEqual([50, 50, 10, 0, 199, 90, 75]);
  });
});
