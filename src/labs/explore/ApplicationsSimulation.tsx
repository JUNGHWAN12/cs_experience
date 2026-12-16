import { useState } from 'react';
import { CA_GRID_SIZE, countAliveCells, createLifePatternGrid, stepLifeGrid } from '../simulation-lab/engine';
import { formatPctPointGap, formatPercent, simulateBiasExperiment } from '../ethics-security-lab/engine';
import { Activity, Options } from './Activity';

const start = createLifePatternGrid('blinker', 42);
const blank: Uint8Array = new Uint8Array(start.length);
const boardWindow = [5, 6, 7, 8, 9];

export function Blinker() {
  const [frame, setFrame] = useState({
    step: -1, cells: blank, previous: blank, born: 0, died: 0,
  });
  const { step, cells, previous, born, died } = frame;
  const alive = countAliveCells(cells);
  const rows = boardWindow.filter(r => boardWindow.some(c => cells[r * CA_GRID_SIZE + c]));
  const pattern = alive ? `${rows.length === 1 ? '가로' : '세로'} ${alive}칸` : '빈 격자';
  function advance() {
    if (step < 0) {
      setFrame({ step: 0, cells: start, previous: blank, born: countAliveCells(start), died: 0 });
    } else {
      const next = stepLifeGrid(cells);
      setFrame({ step: step + 1, cells: next.cells, previous: cells, born: next.bornCount, died: next.diedCount });
    }
  }
  return (
    <Activity
      controls={<button type="button" className="primary" onClick={advance}>{step < 0 ? '가로 세 칸 켜기' : '한 단계 진행'}</button>}
      result={step < 0 ? '아직 켜진 칸이 없어요.' : step === 0 ? `시작 무늬 · ${pattern}`
        : `${step}단계 · ${pattern}. 새로 켜진 칸 ${born}칸, 꺼진 칸 ${died}칸`}
    >
      <div className="mx-auto grid w-full max-w-52 grid-cols-5 gap-1" role="img" aria-label={pattern}>
        {boardWindow.map(r => boardWindow.map(c => {
          const i = r * CA_GRID_SIZE + c;
          const added = cells[i] && !previous[i];
          const removed = !cells[i] && previous[i];
          const color = cells[i] ? 'bg-emerald-800 text-white'
            : removed ? 'border border-amber-700 bg-amber-50 text-amber-900'
            : step < 0 && start[i] ? 'border-2 border-dashed border-emerald-700' : 'bg-white';
          return (
            <div key={i} className={`grid aspect-square place-items-center rounded-lg text-lg font-bold ${color}`}>
              {added ? '+' : removed ? '×' : ''}
            </div>
          );
        }))}
      </div>
      <div aria-hidden="true" className="flex justify-center gap-4 text-sm font-semibold">
        <span className="text-emerald-900">+ 새로 켜짐</span>
        <span className="text-amber-900">× 꺼짐</span>
      </div>
    </Activity>
  );
}

function Rate({ label, rate, count, total }: { label: string; rate: number | null; count: number; total: number }) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-sm">
        <span>{label} <span className="text-slate-600">({count}/{total}건)</span></span>
        <strong>{formatPercent(rate)}</strong>
      </div>
      <div className="h-3 overflow-hidden rounded bg-slate-200">
        <div className="h-full rounded bg-current transition-[width]" style={{ width: rate === null ? 0 : formatPercent(rate) }} />
      </div>
    </div>
  );
}

export function GroupErrors() {
  const [share, setShare] = useState(50);
  const { overall, majority, minority, disparity } = simulateBiasExperiment({
    minorityRatio: share / 100, threshold: 0.5, labelBias: 0, seed: 42, mitigation: 'none',
  });
  return (
    <Activity
      controls={
        <>
          <span className="text-sm">가상 자료 {overall.count}건 · 정답과 판정 기준 고정</span>
          <Options label="B 집단의 비중" value={share} choices={[10, 30, 50].map(value => ({
            value, label: `B ${value}%`,
          }))} onChange={setShare} />
        </>
      }
      result={`전체 정답률 ${formatPercent(overall.accuracy)} · 두 집단이 놓친 비율의 차이 ${formatPctPointGap(disparity.fnrGap)}`}
    >
      <div className="flex justify-between text-sm font-semibold">
        <span>A {majority.count}건</span>
        <span>B {minority.count}건</span>
      </div>
      <div className="text-emerald-800">
        <Rate label="전체 정답률" rate={overall.accuracy} count={overall.tp + overall.tn} total={overall.count} />
      </div>
      <div className="grid gap-2 rounded-xl bg-white p-3 text-blue-900">
        <span className="text-sm text-slate-700">정답이 ‘예’인데 ‘아니요’로 놓친 비율</span>
        <Rate label="A 집단" rate={majority.fnr} count={majority.fn} total={majority.fn + majority.tp} />
        <Rate label="B 집단" rate={minority.fnr} count={minority.fn} total={minority.fn + minority.tp} />
      </div>
    </Activity>
  );
}
