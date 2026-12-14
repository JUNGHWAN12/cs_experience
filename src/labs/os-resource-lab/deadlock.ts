export interface Rag {
  processes: string[];
  resources: { id: string; instances: number }[];
  requests: [process: string, resource: string][];
  assignments: [resource: string, process: string][];
}

export type DeadlockScenario = 'classic-cycle' | 'cycle-no-deadlock' | 'safe';

export const DEADLOCK_SCENARIOS: Readonly<Record<DeadlockScenario, Rag>> = Object.freeze({
  'classic-cycle': {
    processes: ['P1', 'P2'],
    resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }],
    requests: [['P1', 'R2'], ['P2', 'R1']],
    assignments: [['R1', 'P1'], ['R2', 'P2']],
  },
  'cycle-no-deadlock': {
    processes: ['P1', 'P2', 'P3', 'P4'],
    resources: [{ id: 'R1', instances: 2 }, { id: 'R2', instances: 2 }],
    requests: [['P1', 'R1'], ['P3', 'R2']],
    assignments: [['R1', 'P2'], ['R1', 'P3'], ['R2', 'P1'], ['R2', 'P4']],
  },
  safe: {
    processes: ['P1', 'P2'],
    resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }],
    requests: [['P1', 'R2'], ['P2', 'R1']],
    assignments: [['R1', 'P1']],
  },
} satisfies Record<DeadlockScenario, Rag>);

export function findCycle(g: Rag): string[] | null {
  const edges = [...g.requests, ...g.assignments];
  const visited = new Set<string>();
  const path: string[] = [];

  function visit(node: string): string[] | null {
    const start = path.indexOf(node);
    if (start !== -1) {
      // 순환의 첫 노드가 자원일 수도 있으므로 가장 작은 프로세스부터 읽는다.
      const cycle = path.slice(start);
      const first = cycle.indexOf([...cycle].sort()[0]);
      return [...cycle.slice(first), ...cycle.slice(0, first)];
    }
    if (visited.has(node)) return null;
    visited.add(node);
    path.push(node);
    const next = edges.filter(([from]) => from === node).map(([, to]) => to).sort();
    for (const target of next) {
      const cycle = visit(target);
      if (cycle) return cycle;
    }
    path.pop();
    return null;
  }

  for (const process of [...g.processes].sort()) {
    const cycle = visit(process);
    if (cycle) return cycle;
  }
  return null;
}

export function detectDeadlock(g: Rag): { finishOrder: string[]; deadlocked: string[] } {
  const available = new Map(g.resources.map(({ id, instances }) => [
    id, instances - g.assignments.filter(([resource]) => resource === id).length,
  ]));
  const remaining = [...g.processes].sort();
  const finishOrder: string[] = [];

  function canFinish(process: string) {
    const free = new Map(available);
    for (const [requester, resource] of g.requests) {
      if (requester !== process) continue;
      const count = free.get(resource) ?? 0;
      if (count < 1) return false;
      free.set(resource, count - 1);
    }
    return true;
  }

  while (remaining.length) {
    const index = remaining.findIndex(canFinish);
    if (index === -1) break;
    const [process] = remaining.splice(index, 1);
    finishOrder.push(process);
    // 새로 요청한 자원은 즉시 반납하므로 기존 할당량만 더한다.
    for (const [resource, holder] of g.assignments) {
      if (holder === process) available.set(resource, available.get(resource)! + 1);
    }
  }
  return { finishOrder, deadlocked: remaining };
}

export function terminate(g: Rag, process: string): Rag {
  if (!g.processes.includes(process)) return g;
  return {
    ...g,
    processes: g.processes.filter(id => id !== process),
    requests: g.requests.filter(([requester]) => requester !== process),
    assignments: g.assignments.filter(([, holder]) => holder !== process),
  };
}
