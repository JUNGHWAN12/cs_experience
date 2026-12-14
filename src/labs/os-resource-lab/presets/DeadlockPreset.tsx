import { useEffect, useId, useState } from 'react';
import type { LabRuntimeProps } from '../../types';
import { Choices, controlClass, tableClass } from '../Controls';
import {
  DEADLOCK_SCENARIOS, detectDeadlock, findCycle, terminate, type DeadlockScenario, type Rag,
} from '../deadlock';

const scenarios: Record<DeadlockScenario, string> = {
  'classic-cycle': '기본 · 자원 1개씩',
  'cycle-no-deadlock': '자원 2개씩',
  safe: 'R2가 비어 있음',
};

function readParams(params: LabRuntimeProps['initialParams']) {
  const scenario: DeadlockScenario = params?.scenario === 'cycle-no-deadlock' || params?.scenario === 'safe'
    ? params.scenario : 'classic-cycle';
  const processes = DEADLOCK_SCENARIOS[scenario].processes;
  const terminated = Array.isArray(params?.terminated)
    ? [...new Set(params.terminated.filter((id): id is string => processes.includes(id)))] : [];
  return { scenario, terminated };
}

function describeEdges(edges: [string, string][]) {
  return edges.map(([from, to]) => `${from} → ${to}`).join(', ') || '없음';
}

function AllocationGraph({ graph, counts }: { graph: Rag; counts: string }) {
  const id = useId();
  const multiple = graph.resources[0].instances === 2;
  // 종료 후에도 자리를 유지한다. 순환 밖의 P2와 P4는 자원 옆에 둔다.
  const positions: Record<string, [number, number]> = {
    P1: [80, 120], P2: multiple ? [40, 46] : [280, 120], P3: [280, 120], P4: [320, 194],
    R1: [180, 46], R2: [180, 194],
  };
  const requests = describeEdges(graph.requests);
  const assignments = describeEdges(graph.assignments);

  return (
    <figure className="space-y-2">
      <svg
        role="img" aria-label={`자원 할당 그래프, ${counts}, 요청 ${requests}, 할당 ${assignments}`}
        viewBox="0 0 360 240" className="mx-auto w-full max-w-[480px] font-semibold" textAnchor="middle"
      >
        <defs>
          <marker id={`${id}-request`} markerWidth="7" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M1 1 L6 4 L1 7" fill="none" stroke="#1a4be0" strokeWidth="1.2" />
          </marker>
          <marker id={`${id}-assignment`} markerWidth="7" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0 1 L7 4 L0 7 Z" fill="#111" />
          </marker>
        </defs>
        {graph.requests.map(([process, resource]) => {
          const [x, y] = positions[process];
          const [rx, ry] = positions[resource];
          // 화살촉을 자원 사각형의 위 또는 아래 테두리 바로 앞에 둔다.
          const t = 21 / Math.abs(y - ry);
          return (
            <line
              key={process} x1={x} y1={y} x2={rx + t * (x - rx)} y2={ry + t * (y - ry)}
              stroke="#1a4be0" strokeWidth="2.5" strokeDasharray="6 4" markerEnd={`url(#${id}-request)`}
            />
          );
        })}
        {graph.resources.map(({ id: resource, instances }) => {
          const [x, y] = positions[resource];
          const holders = graph.assignments.filter(([r]) => r === resource).map(([, p]) => p);
          return (
            <g key={resource}>
              <rect x={x - 32} y={y - 18} width="64" height="36" stroke="#595959" strokeWidth="2" fill="white" />
              <text x={x} y={y < 120 ? y - 26 : y + 41}>{resource}</text>
              {Array.from({ length: instances }, (_, i) => {
                const dot = multiple ? x + (i === 0 ? -13 : 13) : x;
                const holder = holders.find(p => !multiple || (positions[p][0] < x) === (i === 0));
                if (!holder) return <circle key={i} cx={dot} cy={y} r="6" fill="white" stroke="#595959" strokeWidth="2" />;
                const [px, py] = positions[holder];
                const t = 27 / Math.hypot(px - dot, py - y);
                return (
                  <g key={i}>
                    <circle cx={dot} cy={y} r="6" fill="#111" />
                    <line
                      x1={dot} y1={y} x2={px + t * (dot - px)} y2={py + t * (y - py)}
                      stroke="#111" strokeWidth="2" markerEnd={`url(#${id}-assignment)`}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
        {graph.processes.map(process => {
          const [x, y] = positions[process];
          return (
            <g key={process}>
              <circle cx={x} cy={y} r="24" fill="white" stroke="#595959" strokeWidth="2" />
              <text x={x} y={y + 6}>{process}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="space-y-1 break-keep text-[#595959]">
        <p>원은 프로세스, 사각형은 자원입니다. 점 하나가 인스턴스 하나입니다.</p>
        <p>{counts} · ● 사용 중 · ○ 사용 가능</p>
        <p><strong className="text-[#1a4be0]">요청 (점선)</strong> {requests}</p>
        <p><strong className="text-[#111]">할당 (실선)</strong> {assignments}</p>
      </figcaption>
    </figure>
  );
}

function explanation(graph: Rag, cycle: string[] | null, first: string | undefined) {
  if (!graph.processes.length) return '초기화하면 모든 프로세스가 돌아옵니다.';
  if (!first) return 'P1은 P2가 가진 R2를, P2는 P1이 가진 R1을 기다립니다. 한쪽을 종료해 보세요.';
  const request = graph.requests.find(([p]) => p === first);
  if (request) return `${request[1]}에 빈 인스턴스가 있어 ${first}부터 끝날 수 있습니다.`;
  if (cycle) return 'P2는 추가 요청이 없습니다. P2가 끝나서 R1을 돌려주면 P1이 진행할 수 있습니다.';
  return `추가로 요청한 자원이 없는 ${first}부터 끝날 수 있습니다.`;
}

export default function DeadlockPreset({
  initialParams, seed, onParamsChange, onSummaryChange, onPlaybackChange,
}: LabRuntimeProps) {
  const [{ scenario, terminated }, setParams] = useState(() => readParams(initialParams));
  const source = DEADLOCK_SCENARIOS[scenario];
  const counts = source.resources.map(r => `${r.id} ${r.instances}개`).join(', ');
  const graph = terminated.reduce(terminate, source);
  const cycle = findCycle(graph);
  const { deadlocked, finishOrder } = detectDeadlock(graph);
  const hasCycle = cycle !== null;
  const deadlockedCount = deadlocked.length;
  const verdict = deadlockedCount ? `교착 상태: ${deadlocked.join(', ')}`
    : finishOrder.length ? `교착 상태 아님: 종료 순서 ${finishOrder.join(' → ')}`
    : '교착 상태 아님: 모든 프로세스 종료';

  useEffect(() => { onPlaybackChange?.(null); }, [onPlaybackChange]);
  useEffect(() => {
    onParamsChange({ scenario, terminated }, seed);
    onSummaryChange({
      labTitle: '운영체제 자원 관리 랩', presetLabel: '교착 상태와 자원 할당 그래프', seed, reproduceUrl: '',
      params: [{ label: '자원별 인스턴스 수', value: counts }],
      metrics: [
        { label: '시나리오', value: scenarios[scenario] },
        { label: '순환 여부', value: hasCycle ? '있음' : '없음' },
        { label: '교착 프로세스 수', value: String(deadlockedCount) },
        { label: '종료한 프로세스', value: terminated.join(', ') || '없음' },
      ],
    });
  }, [scenario, terminated, counts, seed, hasCycle, deadlockedCount, onParamsChange, onSummaryChange]);

  return (
    <>
      <Choices
        label="시나리오" labels={scenarios} value={scenario}
        onChange={next => setParams({ scenario: next, terminated: [] })}
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-center gap-5">
        <AllocationGraph graph={graph} counts={counts} />
        <div className="space-y-3 break-keep">
          <h2 className="font-semibold">{cycle ? `순환 경로: ${[...cycle, cycle[0]].join(' → ')}` : '순환 없음'}</h2>
          <p role="status" className="text-lg font-semibold text-[#1a4be0]">{verdict}</p>
          <p>{explanation(graph, cycle, finishOrder[0])}</p>
          {cycle && !deadlockedCount && (
            <p>자원이 여러 개씩 있으면 순환이 있어도 모든 프로세스가 끝날 수 있습니다.</p>
          )}
          <p className="text-[#595959]">끝날 수 있는 프로세스가 여럿이면 번호가 작은 것부터 계산합니다.</p>
          <div className="flex flex-wrap gap-2">
            {source.processes.map(process => {
              const ended = terminated.includes(process);
              return (
                <button
                  key={process} type="button" className={`${controlClass} disabled:text-[#595959]`}
                  disabled={ended} onClick={() => setParams({ scenario, terminated: [...terminated, process] })}
                >
                  {process} {ended ? '종료됨' : '종료'}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <table className={`${tableClass} break-keep [&_td]:py-2 [&_td]:text-left [&_th]:whitespace-nowrap`}>
        <caption className="pb-2 text-left font-semibold">교착 상태의 네 가지 필요조건</caption>
        <thead><tr><th>조건</th><th>의미</th></tr></thead>
        <tbody>
          <tr><th scope="row">상호 배제</th><td>한 인스턴스는 한 번에 한 프로세스만 사용합니다.</td></tr>
          <tr><th scope="row">점유와 대기</th><td>자원을 가진 채 다른 자원을 기다립니다.</td></tr>
          <tr><th scope="row">비선점</th><td>프로세스가 자원을 스스로 놓을 때까지 빼앗을 수 없습니다.</td></tr>
          <tr>
            <th scope="row">순환 대기</th>
            <td>서로 다른 프로세스가 가진 자원을 기다리며 고리를 이룹니다. <strong>현재 {cycle ? '성립' : '불성립'}</strong></td>
          </tr>
        </tbody>
      </table>
    </>
  );
}
