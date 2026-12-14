export interface Proc {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
}

export type CpuAlgorithm = 'FCFS' | 'SJF' | 'PRIORITY' | 'RR';
export interface Slice {
  procId: string | null;
  start: number;
  end: number;
}

export interface CpuResult {
  timeline: Slice[];
  perProcess: { id: string; completion: number; turnaround: number; waiting: number }[];
  avgWaiting: number;
  avgTurnaround: number;
}

export const CLASSIC_PROCS: readonly Proc[] = [
  { id: 'P1', arrival: 0, burst: 24, priority: 3 },
  { id: 'P2', arrival: 0, burst: 3, priority: 1 },
  { id: 'P3', arrival: 0, burst: 3, priority: 2 },
];

function byArrival(a: Proc, b: Proc) {
  return a.arrival - b.arrival || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function scheduleCpu(procs: Proc[], algorithm: CpuAlgorithm, quantum = 4): CpuResult {
  if (algorithm === 'RR' && (!Number.isSafeInteger(quantum) || quantum < 1)) {
    throw new RangeError('시간 할당량은 1 이상의 정수여야 합니다.');
  }
  const pending = procs.map(proc => ({ ...proc, remaining: proc.burst, completion: 0 })).sort(byArrival);
  const ready: typeof pending = [];
  const timeline: Slice[] = [];
  let time = 0;
  let next = 0;

  function enqueueArrivals() {
    while (next < pending.length && pending[next].arrival <= time) {
      ready.push(pending[next++]);
    }
  }

  while (next < pending.length || ready.length) {
    if (!ready.length && pending[next].arrival > time) {
      timeline.push({ procId: null, start: time, end: pending[next].arrival });
      time = pending[next].arrival;
    }
    enqueueArrivals();
    if (algorithm === 'SJF' || algorithm === 'PRIORITY') {
      const field = algorithm === 'SJF' ? 'burst' : 'priority';
      ready.sort((a, b) => a[field] - b[field] || byArrival(a, b));
    }
    const proc = ready.shift()!;
    const duration = algorithm === 'RR' ? Math.min(quantum, proc.remaining) : proc.remaining;
    timeline.push({ procId: proc.id, start: time, end: time + duration });
    time += duration;
    proc.remaining -= duration;
    if (proc.remaining > 0) {
      // 할당량 경계에 도착한 작업도 방금 실행한 작업보다 먼저 줄을 선다.
      enqueueArrivals();
      ready.push(proc);
    } else {
      proc.completion = time;
    }
  }

  const perProcess = pending.map(({ id, completion, arrival, burst }) => {
    const turnaround = completion - arrival;
    return { id, completion, turnaround, waiting: turnaround - burst };
  });
  const average = (key: 'waiting' | 'turnaround') =>
    perProcess.length ? perProcess.reduce((sum, p) => sum + p[key], 0) / perProcess.length : 0;
  return { timeline, perProcess, avgWaiting: average('waiting'), avgTurnaround: average('turnaround') };
}

export type ProcState = 'new' | 'ready' | 'running' | 'terminated';

export function processStatesAt(procs: Proc[], result: CpuResult, time: number): Record<string, ProcState> {
  const running = result.timeline.find(s => s.start <= time && time < s.end)?.procId;
  const completed = new Set(result.perProcess.filter(p => p.completion <= time).map(p => p.id));
  return Object.fromEntries(procs.map(({ id, arrival }) => {
    if (arrival > time) return [id, 'new'];
    if (completed.has(id)) return [id, 'terminated'];
    return [id, running === id ? 'running' : 'ready'];
  }));
}

export type DiskAlgorithm = 'FCFS' | 'SSTF' | 'SCAN' | 'C-SCAN';
export interface DiskResult {
  path: number[];
  totalMovement: number;
}

export const CLASSIC_DISK: { requests: readonly number[]; head: 53; maxCylinder: 199 } = {
  requests: [98, 183, 37, 122, 14, 124, 65, 67],
  head: 53,
  maxCylinder: 199,
};

export function scheduleDisk(
  requests: number[],
  head: number,
  algorithm: DiskAlgorithm,
  opts: { maxCylinder: number; direction: 'up' | 'down' },
): DiskResult {
  const path = [head];
  if (algorithm === 'FCFS') {
    path.push(...requests);
  } else if (algorithm === 'SSTF') {
    const pending = [...requests];
    while (pending.length) {
      const current = path[path.length - 1];
      const distance = (n: number) => Math.abs(n - current);
      const closest = pending.reduce((a, b) =>
        distance(a) === distance(b) ? Math.min(a, b) : distance(a) < distance(b) ? a : b,
      );
      path.push(closest);
      pending.splice(pending.indexOf(closest), 1);
    }
  } else {
    const up = opts.direction === 'up';
    const order = (a: number, b: number) => up ? a - b : b - a;
    const ahead = requests.filter(n => order(n, head) >= 0).sort(order);
    const behind = requests.filter(n => order(n, head) < 0).sort(order);
    path.push(...ahead);
    if (behind.length) {
      const end = up ? opts.maxCylinder : 0;
      const restart = up ? 0 : opts.maxCylinder;
      if (path[path.length - 1] !== end) path.push(end);
      if (algorithm === 'SCAN') {
        behind.reverse();
      } else if (behind[0] !== restart) {
        path.push(restart);
      }
      path.push(...behind);
    }
  }
  const totalMovement = path.slice(1).reduce((sum, n, i) => sum + Math.abs(n - path[i]), 0);
  return { path, totalMovement };
}
