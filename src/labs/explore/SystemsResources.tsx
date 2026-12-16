import { useState } from 'react';
import { Activity, Options } from './Activity';
import { CLASSIC_DISK, CLASSIC_PROCS, scheduleCpu, scheduleDisk } from '../os-resource-lab/engine';
import { DEADLOCK_SCENARIOS, detectDeadlock, findCycle, terminate } from '../os-resource-lab/deadlock';
import { CLASSIC_MEMORY, place } from '../os-resource-lab/memory-placement';
import { CLASSIC_REFS, simulatePaging } from '../os-resource-lab/page-replacement';

const colors = ['#006552', '#244ea3', '#85401c'];

export function CpuQueue() {
  const [policy, setPolicy] = useState<'FCFS' | 'SJF'>('FCFS');
  const result = scheduleCpu([...CLASSIC_PROCS], policy);
  return (
    <Activity controls={
      <Options label="실행 순서" value={policy} onChange={setPolicy}
        choices={[{ value: 'FCFS', label: '접수 순서대로' }, { value: 'SJF', label: '짧은 작업 먼저' }]} />
    } result={<>평균 대기 {result.avgWaiting}초 · 세 작업을 모두 마칠 때까지 {result.timeline.at(-1)?.end}초</>}>
      <p className="text-sm font-semibold">0초에 작업 세 개가 한꺼번에 들어왔어요.</p>
      <div className="flex overflow-hidden rounded-lg text-sm font-semibold text-white">
        {result.timeline.map(({ procId, start, end }) => (
          <div key={start} className="py-4 text-center"
            style={{ flex: end - start, backgroundColor: colors[CLASSIC_PROCS.findIndex(p => p.id === procId)] }}>
            {procId}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-sm"><span>0초</span><span>30초</span></div>
      <div className="grid grid-cols-3 gap-2">
        {result.perProcess.map(({ id, waiting }) => (
          <div className="rounded-lg bg-white p-2 text-center text-sm" key={id}>
            <b>{id}</b> · {CLASSIC_PROCS.find(p => p.id === id)?.burst}초
            <div className="font-semibold text-[#14524b]">{waiting}초 대기</div>
          </div>
        ))}
      </div>
    </Activity>
  );
}

const disk = CLASSIC_DISK;

export function DiskPath() {
  const [policy, setPolicy] = useState<'FCFS' | 'SSTF'>('FCFS');
  const { path, totalMovement } = scheduleDisk([...disk.requests], disk.head, policy,
    { direction: 'up', maxCylinder: disk.maxCylinder });
  const x = (n: number) => 18 + n / disk.maxCylinder * 384;
  const y = (i: number) => 29 + i * 19;
  const lengths = path.map((v, i) => i ? Math.abs(v - path[i - 1]) : 0);
  const longest = lengths.indexOf(Math.max(...lengths));
  return (
    <Activity controls={
      <Options label="읽을 위치 선택" value={policy} onChange={setPolicy}
        choices={[{value: 'FCFS', label: '요청 순서대로'}, {value: 'SSTF', label: '가까운 곳 먼저'}]} />
    } result={<>총 {totalMovement}칸 이동 · 가장 멀리 간 구간은 {path[longest - 1]} → {path[longest]} ({lengths[longest]}칸)</>}>
      <p className="text-sm">53번에서 출발해 위에서 아래로 따라가 보세요.</p>
      <svg className="w-full" viewBox="0 0 420 196" role="img" aria-label={`위치 순서 ${path.join(' → ')}`}>
        {[0, 50, 100, 150, 199].map(n => <g key={n}>
          <text x={x(n)} y="13" fontSize="14" textAnchor="middle" fill="#425965">{n}</text>
          <path d={`M${x(n)} 19V190`} stroke="#b5cbc3" strokeDasharray="3 3" />
        </g>)}
        {path.slice(1).map((v, i) => (
          <line key={i} x1={x(path[i])} y1={y(i)} x2={x(v)} y2={y(i + 1)}
            stroke={i + 1 === longest ? '#99481c' : '#006552'} strokeWidth={i + 1 === longest ? 5 : 2.5} />
        ))}
        {path.map((v, i) => (
          <g key={i}>
            <circle cx={x(v)} cy={y(i)} r={4.5} fill="#173d49" />
            <text x={x(v) + (v > 173 ? -10 : 10)} y={y(i) + 5} fontSize="14" textAnchor={v > 173 ? 'end' : 'start'}
              fill="#142d39" stroke="#eef7f3" strokeWidth="4" paintOrder="stroke">{v}</text>
          </g>
        ))}
      </svg>
    </Activity>
  );
}

export function LockedJobs() {
  const [ended, setEnded] = useState('');
  const initial = DEADLOCK_SCENARIOS['classic-cycle'];
  const graph = ended ? terminate(initial, ended) : initial;
  const { finishOrder, deadlocked } = detectDeadlock(graph);
  const cycle = findCycle(graph);
  return (
    <Activity controls={
      <>
        <div className="trial-options">
          {initial.processes.map(id => (
            <button key={id} type="button" disabled={!!ended} onClick={() => setEnded(id)}>{id} 종료하기</button>
          ))}
        </div>
        <button type="button" disabled={!ended} onClick={() => setEnded('')}>두 작업 다시 시작</button>
      </>
    } result={deadlocked.length
      ? `${deadlocked.join('과 ')}가 서로 가진 자원을 기다리고 있어요.`
      : `${ended}이 놓은 자원을 ${finishOrder.join(', ')}에서 쓸 수 있어요. 남은 작업은 완료할 수 있어요.`}>
      <div className="flex gap-3">
        {initial.processes.map(id => {
          const held = graph.assignments.find(([, owner]) => owner === id)?.[0];
          const requested = graph.requests.find(([owner]) => owner === id)?.[1];
          return (
            <div key={id} className="flex-1 rounded-xl border border-[#aacbc0] bg-white p-3 text-center">
              <strong className="text-lg">{id}</strong>
              <div className="my-2 rounded-lg bg-[#dceeea] p-2 font-semibold">{held ? `${held} 보유` : '반납 완료'}</div>
              <div className="text-sm">{requested ? `${requested} ${cycle ? '대기 중' : '사용 가능'}` : '종료됨'}</div>
            </div>
          );
        })}
      </div>
      <p className="text-center font-semibold">{cycle ? cycle.join(' → ') : '기다리던 자리가 비었어요.'}</p>
    </Activity>
  );
}

const { partitions, requests } = CLASSIC_MEMORY;
const prior = place([...partitions], requests.slice(0, 3), 'first', 'variable').holes;
const largest = Math.max(...prior);

export function MemoryHoles() {
  const [request, setRequest] = useState(0);
  const { holes, failed } = place(prior, request ? [request] : [], 'first', 'variable');
  const remaining = holes.reduce((a, b) => a + b, 0);
  return (
    <Activity controls={
      <Options label="한 번에 넣을 크기" value={request} onChange={setRequest}
        choices={[{ value: 426, label: '426KB 요청' }, { value: 300, label: '300KB 요청' }, { value: 0, label: '요청 전' }]} />
    } result={failed.length
      ? `배치 실패 · 가장 큰 한 칸은 ${largest}KB예요. 남은 공간의 합은 ${remaining}KB예요.`
      : `${request ? '배치 성공 · ' : ''}남은 공간의 합은 ${remaining}KB예요.`}>
      <div className="flex flex-wrap gap-x-4 text-sm"><span>■ 사용 중</span><b className="text-[#006552]">□ 빈 공간</b><b className="text-[#244ea3]">▧ 이번 요청</b></div>
      {partitions.map((size, i) => {
        const width = (n: number) => 100 * n / Math.max(...partitions) + '%';
        return (
          <div key={i} className="flex items-center gap-2">
            <div className="flex flex-1">
              <div className="h-5 bg-[#425665]" style={{width: width(size - prior[i])}} />
              <div className="h-5 bg-[#244ea3]" style={{width: width(prior[i] - holes[i])}} />
              {holes[i] > 0 && <div className="h-5 border-2 border-[#006552] bg-white" style={{width: width(holes[i])}} />}
            </div>
            <b className="w-20 text-right text-sm">{holes[i]}KB</b>
          </div>
        );
      })}
      <p className="text-sm">한 줄이 한 구역이에요. 각 요청은 같은 초기 상태에서 비교해요.</p>
    </Activity>
  );
}

export function PageSlots() {
  const [loaded, setLoaded] = useState(false);
  const refs = CLASSIC_REFS.slice(0, 6);
  const policies = (['FIFO', 'LRU'] as const).map(policy => simulatePaging(refs, 3, policy).steps);
  const step = loaded ? 5 : 4;
  return (
    <Activity controls={
      <button type="button" className="primary" onClick={() => setLoaded(!loaded)}>
        {loaded ? '이전 상태 보기' : '3번 불러오기'}
      </button>
    } result={loaded
      ? `먼저 들어온 ${policies[0][step].evicted}번 대신 3번을 넣었어요. 오래 안 쓴 쪽에서는 ${policies[1][step].evicted}번을 뺐어요.`
      : '세 자리가 모두 찼어요. 마지막으로 읽은 번호는 0번이에요.'}>
      <p className="text-sm">읽은 순서 &nbsp; {refs.slice(0, step + 1).join(' → ')}</p>
      {policies.map((steps, i) => (
        <div key={i}>
          <div className="mb-1 text-sm font-semibold">{i === 0 ? '먼저 들어온 것 빼기' : '가장 오래 안 쓴 것 빼기'}</div>
          <div className="grid grid-cols-3 gap-2">
            {steps[step].frames.map((v, j) => (
              <b key={j} className={`rounded-lg border p-2 text-center ${v === 3 ? 'bg-[#006552] text-white underline' : 'border-[#a7beba] bg-white'}`}>{v}</b>
            ))}
          </div>
        </div>
      ))}
    </Activity>
  );
}
