import { useState } from 'react';
import { Circle, Crown, X } from 'lucide-react';
import {
  COIN_SETS,
  findQueenConflicts,
  solveCoinChangeDp,
  solveCoinChangeGreedy,
} from '../paradigm-algo-lab/engine';
import { Activity } from './Activity';

const columns = [0, 1, 2, 3];

export function Queens() {
  const [queens, setQueens] = useState<number[]>([]);
  const row = queens.length;
  const complete = row === columns.length;
  const legal = columns.filter(col => !complete && findQueenConflicts(queens, row, col).length === 0);
  const placed = queens.map((col, r) => `${r + 1}행 ${col + 1}열`);
  return (
    <Activity
      controls={
        <>
          <strong>{complete ? '모든 줄에 퀸을 놓았어요.' : `${row + 1}번째 줄에 놓을 자리`}</strong>
          <div className="grid grid-cols-4 gap-1.5">
            {columns.map(col => (
              <button key={col} type="button" disabled={!legal.includes(col)} onClick={() => setQueens([...queens, col])}>
                {col + 1}열
              </button>
            ))}
          </div>
          <button type="button" disabled={!row} onClick={() => setQueens(queens.slice(0, -1))}>한 줄 되돌리기</button>
        </>
      }
      result={complete ? `퀸 ${row}개 배치 성공!` : !legal.length
        ? '놓을 수 있는 칸이 없어요. 한 줄 되돌려 보세요.'
        : `${row + 1}번째 줄에서 ${legal.length}칸에 놓을 수 있어요.`}
    >
      <div className="mx-auto grid w-full max-w-56 grid-cols-4 text-center" role="img"
        aria-label={`퀸 위치 ${placed.join(', ') || '없음'}. 다음에 가능한 열 ${legal.map(col => col + 1).join(', ') || '없음'}`}>
        {columns.map(col => <span key={col} className="py-0.5 text-sm">{col + 1}열</span>)}
        {columns.map(r => columns.map(c => {
          const QueenIcon = queens[r] === c ? Crown : r !== row ? null : legal.includes(c) ? Circle : X;
          const color = queens[r] === c ? 'bg-emerald-800 text-white'
            : r === row ? legal.includes(c) ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-50 text-rose-800'
            : (r + c) % 2 ? 'bg-slate-200' : 'bg-white';
          return (
            <div key={r * columns.length + c} className={`grid h-11 place-items-center border border-white ${color}`}>
              {QueenIcon && <QueenIcon size={24} />}
            </div>
          );
        }))}
      </div>
      <div className="text-center text-sm">○ 놓을 수 있음 · × 같은 열이나 대각선</div>
    </Activity>
  );
}

const target = 8;
const coins = COIN_SETS.counterexample.coins;
const greedy = solveCoinChangeGreedy(target, coins);
const fewest = solveCoinChangeDp(target, coins).solution.count;

function CoinRow({ label, values }: { label: string; values: readonly number[] }) {
  return (
    <div className="grid gap-2 rounded-xl bg-white p-3">
      <div className="flex items-center justify-between text-sm">
        <strong>{label}</strong>
        <span>{values.reduce((sum, n) => sum + n, 0)}원 · {values.length}개</span>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5">
        {values.length === 0 && <span className="text-sm text-slate-500">빈 지갑</span>}
        {values.map((n, i) => (
          <span key={i} className={`grid place-items-center rounded-full border-4 border-double font-mono font-bold ${
            n === 6 ? 'size-11 border-amber-600 bg-amber-100 text-amber-950'
              : n === 4 ? 'size-10 border-emerald-600 bg-emerald-50 text-emerald-950'
              : 'size-8 border-slate-500 bg-slate-100'
          }`}>{n}</span>
        ))}
      </div>
    </div>
  );
}

export function Change() {
  const [showGreedy, setShowGreedy] = useState(false);
  const [chosen, setChosen] = useState<number[]>([]);
  const remaining = target - chosen.reduce((sum, n) => sum + n, 0);
  const comparison = showGreedy ? `${greedy.coins.join(' + ')} = ${target}원 · ${greedy.count}개` : '';
  return (
    <Activity
      controls={
        <>
          <button className="primary" type="button" disabled={showGreedy} onClick={() => setShowGreedy(true)}>
            큰 동전부터 고르기
          </button>
          <div className="grid grid-cols-3 gap-2">
            {coins.map(coin => (
              <button key={coin} type="button" disabled={coin > remaining} onClick={() => setChosen([...chosen, coin])}>
                {coin}원
              </button>
            ))}
          </div>
          <button type="button" disabled={!chosen.length} onClick={() => setChosen(chosen.slice(0, -1))}>
            동전 하나 빼기
          </button>
        </>
      }
      result={
        <>
          {comparison && <div>{comparison}</div>}
          {remaining ? `내 지갑에 ${remaining}원이 더 필요해요.`
            : `${chosen.join(' + ')} = ${target}원 · ${chosen.length}개. ${chosen.length === fewest ? '가장 적게 썼어요!' : '더 줄일 수 있어요.'}`}
        </>
      }
    >
      <CoinRow label="큰 동전부터" values={showGreedy ? greedy.coins : []} />
      <CoinRow label="내가 고른 동전" values={chosen} />
    </Activity>
  );
}
