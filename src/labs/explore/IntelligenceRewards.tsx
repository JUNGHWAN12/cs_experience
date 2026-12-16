import { useState } from 'react';
import { getBasketDataset } from '../association-lab/engine';
import {
  bellmanUpdate,
  createEmptyQTable,
  createMapGrid,
  fromStateIndex,
  stepTransition,
  type QTable,
} from '../reinforcement-lab/engine';
import { Activity, Options } from './Activity';
import { blue, Chart, rust, teal } from './IntelligenceCharts';

const { transactions } = getBasketDataset('school-canteen');
const noodles = '컵라면';
const rice = '삼각김밥';

export function Receipts() {
  const [item, setItem] = useState('');
  const other = item === noodles ? rice : noodles;
  const selected = transactions.filter(t => t.items.includes(item));
  const pairCount = selected.filter(t => t.items.includes(other)).length;

  return (
    <Activity
      controls={<Options label="어느 영수증을 셀까요?" value={item} onChange={setItem}
        choices={[noodles, rice].map(food => ({ value: food, label: `${food}을 산 거래` }))} />}
      result={selected.length > 0
        ? <>{item}을 산 거래 중 {other}도 산 비율<br />{pairCount}/{selected.length}
          {' '}({Number((pairCount / selected.length * 100).toFixed(1))}%)</>
        : <>전체 영수증 {transactions.length}장 · 셀 거래를 골라 보세요.</>}
    >
      <ul aria-label="매점 영수증" className="grid grid-cols-2 gap-1.5 text-sm">
        {transactions.map(t => {
          const hit = selected.includes(t);
          const both = hit && t.items.includes(other);
          const style = !hit
            ? 'border-[#c3d7d1] text-[#49645e] bg-white'
            : both ? 'border-[#006e61] text-[#005947] bg-[#ceeee1]' : 'border-[#aa5c10] bg-[#fff1c6]';
          return (
            <li key={t.id} className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 ${style}`}>
              <b className="text-xs">{t.id.slice(1)}</b>
              <span className="flex flex-wrap gap-x-1">
                {t.items.map(food => (
                  <span key={food} className={food === item ? 'font-bold underline underline-offset-2' : undefined}>
                    {food}
                  </span>
                ))}
              </span>
              {hit && <b className="ml-auto">
                <span aria-hidden="true">{both ? '✓' : '−'}</span>
                <span className="sr-only">{both ? '둘 다 구매' : '기준 상품만 구매'}</span>
              </b>}
            </li>
          );
        })}
      </ul>
      <p className="text-center text-sm">밑줄은 기준 상품　✓ 두 상품을 함께 산 거래</p>
    </Activity>
  );
}

const maze = createMapGrid('basic-maze');
const right = 1;

function moveRight(q: QTable, from: number) {
  const { nextState, reward, done } = stepTransition(maze, from, right);
  const update = bellmanUpdate(q, from, right, reward, nextState, done, 0.5, 0.9);
  return { ...update, reward, nextState, from };
}

function display(value: number) {
  return String(Number(value.toFixed(2))).replace('-', '−');
}

export function GoalSteps() {
  const [moves, setMoves] = useState<ReturnType<typeof moveRight>[]>([]);
  const last = moves[moves.length - 1];
  const table = last?.qTable ?? createEmptyQTable();
  const atGoal = moves.length === 1;
  const complete = moves.length === 2;
  const location = last?.nextState === 24 ? '목표' : 'A';
  const near = display(table[23][right]);
  const far = display(table[22][right]);

  return (
    <Activity
      controls={<>
        <button type="button" className={!last ? 'primary' : ''} disabled={!!last}
          onClick={() => setMoves([moveRight(table, 23)])}>목표로 한 칸 이동</button>
        <button type="button" className={atGoal ? 'primary' : ''} disabled={!atGoal}
          onClick={() => setMoves([...moves, moveRight(table, 22)])}>앞 칸에서 한 칸 이동</button>
        {last && <p>{atGoal ? '목표에 도착했어요. 받은 점수' : '목표 앞에서 멈췄어요. 이동 점수'} {display(last.reward)}점</p>}
      </>}
      result={<>
        <p>오른쪽으로 갈 때의 값</p>
        <p>A에서 목표로　{moves[0] && `${display(moves[0].oldQ)} → `}{near}</p>
        <p>B에서 A로　{moves[1] && `${display(moves[1].oldQ)} → `}{far}</p>
      </>}
    >
      <Chart viewBox="0 0 356 220" label={`5행 5열 미로. 현재 위치는 ${location}. 맨 아래 줄 B에서 A로 오른쪽 이동값 ${far}, A에서 목표로 오른쪽 이동값 ${near}.`}>
        {maze.map((cell, index) => {
          const { row, col } = fromStateIndex(index);
          const active = index === (last?.nextState ?? 23);
          const visited = moves.some(move => move.from === index);
          const label = index === 22 ? 'B' : index === 23 ? 'A'
            : cell === 'goal' ? '목표' : cell === 'trap' ? '×' : cell === 'start' ? 'S' : '';
          const fill = cell === 'goal' ? '#ffe798' : cell === 'wall' ? '#415863'
            : cell === 'trap' ? '#ffe6de' : index >= 22 ? '#d2e6ff' : '#fff';
          return (
            <g key={index} transform={`translate(${col * 44 + 22} ${row * 44 + 22})`}>
              <rect x="-19" y="-19" width="38" height="38" rx="7" fill={fill}
                stroke={active ? teal : '#a9c2bd'} strokeWidth={active ? 4 : 1} />
              <text fontSize={cell === 'goal' ? 15 : 19} fontWeight="bold" textAnchor="middle"
                y={visited ? 1 : 6} fill={cell === 'trap' ? rust : '#173a42'}>{label}</text>
              {visited && <path d="M-9 10H9L4 5M9 10L4 15" stroke={blue} fill="none" strokeWidth="2" />}
            </g>
          );
        })}
        <g fontSize="16" transform="translate(236 29)">
          <text fontWeight="bold">마지막 세 칸</text>
          <text y="38" fill={teal}>현재 위치</text>
          <text y="65" fontSize="22" fontWeight="bold">{location}</text>
          <path d="M0 84H108" stroke="#95b5ad" />
          <text y="113" fill={teal}>다음 이동</text>
          <text y="143" fontSize="19" fontWeight="bold">{complete ? '이동 완료' : atGoal ? 'B → A' : 'A → 목표'}</text>
        </g>
      </Chart>
      {complete && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">두 값 계산해 보기</summary>
          <p>A에서 목표로　0.5 × {display(moves[0].reward)} = {near}</p>
          <p>B에서 A로　0.5 × ({display(last.reward)} + 0.9 × {display(last.maxNextQ)}) = {far}</p>
        </details>
      )}
    </Activity>
  );
}
