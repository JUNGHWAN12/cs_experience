import { useState } from 'react';
import {
  buildAdjacencyMatrix,
  circularQueueDequeue,
  circularQueueEnqueue,
  createCircularQueue,
  createLinearQueue,
  linearQueueDequeue,
  linearQueueEnqueue,
  toggleOrCycleEdge,
  type GraphEdge,
} from '../data-structures-lab/engine';
import { Activity } from './Activity';

const tickets = [1, 2, 3, 4, 5];
const line = createLinearQueue(tickets.length, tickets);
const circle = createCircularQueue(tickets.length, tickets);

function QueueRow({ label, slots, front, rear }: {
  label: string;
  slots: (number | null)[];
  front: number;
  rear: number;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <strong>{label}</strong>
        <span>{slots.filter(ticket => ticket !== null).length}명 대기</span>
      </div>
      <ol aria-label={label} className="grid grid-cols-5 gap-1.5">
        {slots.map((ticket, i) => (
          <li key={i} className={`grid min-h-14 place-items-center rounded-lg border py-1 ${
            ticket === null ? 'border-dashed border-slate-500 text-sm'
              : i === rear && i === 0 ? 'border-emerald-800 bg-emerald-800 text-white'
              : 'border-emerald-100 bg-white'
          }`}>
            {ticket === null ? '빈칸' : (
              <>
                <strong className="text-lg leading-5">{ticket}</strong>
                <span className="h-5 text-xs">{front === i ? '맨 앞' : rear === i ? '맨 뒤' : ''}</span>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function QueueSlots() {
  const [step, setStep] = useState(0);
  const removed = linearQueueDequeue(line);
  const rotated = circularQueueDequeue(circle);
  const ticket = removed.dequeued!;
  const straight = step === 0 ? line : step === 1 ? removed.state : linearQueueEnqueue(removed.state, ticket);
  const loop = step === 0 ? circle : step === 1 ? rotated.state : circularQueueEnqueue(rotated.state, ticket);
  const loopRear = (loop.rear - 1 + loop.capacity) % loop.capacity;
  return (
    <Activity
      controls={
        <>
          <button type="button" disabled={step !== 0} onClick={() => setStep(1)}>맨 앞에서 빼기</button>
          <button type="button" disabled={step !== 1} onClick={() => setStep(2)}>맨 뒤에 넣기</button>
        </>
      }
      result={step === 0 ? '두 줄 모두 가득 찼어요.' : step === 1 ? `${ticket}번이 빠져 첫 칸이 비었어요.`
        : `일자로 넣기 ${straight.status === 'ok' ? '성공' : '실패'} · 돌아가서 넣기 ${loop.status === 'ok' ? '성공' : '실패'}`}
    >
      <QueueRow label="오른쪽으로만 이동" slots={straight.slots} front={straight.front} rear={straight.rear} />
      <QueueRow label="끝에서 첫 칸으로 돌아가기" slots={loop.slots} front={loop.front} rear={loopRear} />
    </Activity>
  );
}

const points = [
  { name: 'A', x: 80, y: 25 },
  { name: 'B', x: 25, y: 120 },
  { name: 'C', x: 135, y: 120 },
];
const initialEdges = [{ u: 0, v: 1, weight: 1 }, { u: 1, v: 2, weight: 1 }];
const pairs = [[0, 2], [0, 1], [1, 2]];

export function Connections() {
  const [edges, setEdges] = useState<GraphEdge[]>(initialEdges);
  const [changed, setChanged] = useState<number[]>([]);
  const matrix = buildAdjacencyMatrix(points.length, edges, false, false);
  const [from, to] = changed;
  const affected = (i: number, j: number) => i !== j && changed.includes(i) && changed.includes(j);
  function toggle(u: number, v: number) {
    setEdges(toggleOrCycleEdge(edges, u, v, false, false));
    setChanged([u, v]);
  }
  return (
    <Activity
      controls={pairs.map(([u, v]) => (
        <button key={`${u}-${v}`} type="button" onClick={() => toggle(u, v)}>
          {points[u].name}와 {points[v].name} {matrix[u][v] ? '끊기' : '잇기'}
        </button>
      ))}
      result={changed.length
        ? `${points[from].name}행 ${points[to].name}열과 ${points[to].name}행 ${points[from].name}열이 모두 ${matrix[from][to] ? '1로' : '0으로'} 바뀌었어요.`
        : '연결된 두 점은 1, 연결되지 않은 두 점은 0이에요.'}
    >
      <div className="grid grid-cols-[1fr_1.12fr] items-center gap-2">
        <svg viewBox="0 0 160 145" className="mx-auto w-full max-w-52" role="img"
          aria-label={`연결된 점 ${edges.map(({ u, v }) => `${points[u].name}와 ${points[v].name}`).join(', ') || '없음'}`}>
          {edges.map(({ u, v }) => (
            <line key={`${u}-${v}`} x1={points[u].x} y1={points[u].y} x2={points[v].x} y2={points[v].y}
              stroke={affected(u, v) ? '#b45309' : '#207260'} strokeWidth={affected(u, v) ? 7 : 4} />
          ))}
          {points.map(({ x, y, name }) => (
            <g key={name}>
              <circle cx={x} cy={y} r="21" fill="white" stroke="#126451" strokeWidth="3" />
              <text x={x} y={y + 7} textAnchor="middle" fontSize="21" fill="#075746" fontWeight="700">{name}</text>
            </g>
          ))}
        </svg>
        <table aria-label="두 점의 연결 표" className="mx-auto w-full max-w-56 table-fixed border-separate border-spacing-1 text-center">
          <thead>
            <tr><th />{points.map(p => <th key={p.name} scope="col">{p.name}</th>)}</tr>
          </thead>
          <tbody>
            {matrix.map((row, i) => (
              <tr key={i}>
                <th scope="row">{points[i].name}</th>
                {row.map((cell, j) => (
                  <td key={j} className={`h-10 rounded-md font-mono ${affected(i, j)
                    ? 'bg-amber-100 font-bold text-amber-950 ring-2 ring-amber-700'
                    : cell ? 'bg-emerald-800 text-white' : 'bg-white text-slate-600'}`}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Activity>
  );
}
