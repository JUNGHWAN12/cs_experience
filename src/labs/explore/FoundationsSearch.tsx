import { useState } from 'react';
import { buildGrowthSeries, traceBinarySearch, traceLinearSearch } from '../search-bigo-lab/engine';
import { Activity, Options } from './Activity';

const target = 15;
const examples = [16, 32].map(size => {
  const cards = Array.from({ length: size }, (_, i) => 2 * (i + 1));
  return {
    cards,
    linear: traceLinearSearch(cards, target).at(-1)!,
    binary: traceBinarySearch(cards, target).at(-1)!,
  };
});

export function MissingCard() {
  const [tried, setTried] = useState<number[]>([]);
  const selected = tried.at(-1) ?? -1;
  const { cards, linear, binary } = examples[Math.max(selected, 0)];
  const ran = selected !== -1;
  const checked = ran ? binary.checkedIndices : [];
  const path = checked.map(index => cards[index]).join(' → ');

  return (
    <Activity
      controls={<>
        <Options label="카드 수" value={selected}
          onChange={value => setTried([...tried.filter(i => i !== value), value])}
          choices={examples.map((item, value) => ({ value, label: item.cards.length + '장에서 찾기' }))} />
        <table aria-label="확인한 카드 수 비교" className="w-full table-fixed text-center text-sm">
          <thead><tr><th>카드 수</th><th>앞부터</th><th>가운데부터</th></tr></thead>
          <tbody>
            {examples.map((item, i) => (
              <tr className="border-t border-slate-200" key={i}>
                <th scope="row" className="py-1">{item.cards.length}장</th>
                <td>{tried.includes(i) ? item.linear.comparisons + '장' : '—'}</td>
                <td>{tried.includes(i) ? item.binary.comparisons + '장' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>}
      result={ran
        ? <>{target} 없음 · 앞부터 {linear.comparisons}장, 가운데부터 {binary.comparisons}장 확인</>
        : <>작은 수부터 늘어놓은 카드에서 {target}를 찾아요.</>}
    >
      <div className="flex flex-wrap justify-between gap-x-2 text-sm">
        <strong>카드 {cards.length}장 · 목표 {target}</strong>
        {ran && <span>짙은 초록은 가운데부터 본 카드</span>}
      </div>
      <div role="img" aria-label={`짝수 카드 ${cards.join(' ')}. 가운데부터 확인한 순서 ${path || '없음'}`}
        className="grid grid-cols-8 gap-1">
        {cards.map((card, index) => (
          <span key={card} className={`rounded-lg border py-1 text-center font-bold ${
            checked.includes(index)
              ? 'border-emerald-800 bg-emerald-800 text-white'
              : 'border-emerald-900/20 bg-white'
          }`}>{card}</span>
        ))}
      </div>
      {ran && <dl className="grid gap-1 rounded-lg bg-white p-2 text-sm">
        <div className="flex flex-wrap justify-between gap-x-1">
          <dt>앞부터 차례로</dt>
          <dd>{cards[0]}부터 {cards.at(-1)}까지 모두</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-1">
          <dt>가운데부터</dt><dd className="font-bold text-emerald-800">{path}</dd>
        </div>
      </dl>}
    </Activity>
  );
}

const initialSize = 8;
const maxSize = 16;
const models = {
  'O(1)': { label: '항상 100번', factor: 100, color: '#684392', dash: '4 4' },
  'O(n)': { label: '하나당 10번', factor: 10, color: '#215bb3', dash: '10 4' },
  'O(n^2)': { label: '하나씩 전체와 비교', factor: 1, color: '#007258', dash: '' },
};
const growth = buildGrowthSeries(maxSize, ['O(1)', 'O(n)', 'O(n^2)']).map(series => {
  const model = models[series.id as keyof typeof models];
  return { ...model, values: series.points.map(point => point.value * model.factor) };
});

const x = (n: number) => 36 + (n / maxSize) * 262;
const y = (value: number) => 132 - (value / 256) * 120;

export function GrowthCurves() {
  const [size, setSize] = useState(initialSize);
  const ratios = growth.map(({ values }) => values[size - 1] / values[initialSize - 1]);
  return (
    <Activity
      controls={<button type="button" className="primary"
        onClick={() => setSize(size === initialSize ? maxSize : initialSize)}>
        {size === initialSize ? '16개로 늘리기' : '8개로 줄이기'}
      </button>}
      result={size === initialSize
        ? '자료 8개일 때 세 방법의 작업 횟수예요.'
        : <>자료 8개일 때와 비교하면 왼쪽부터 {ratios.join('배, ')}배예요.</>}
    >
      <svg viewBox="0 0 320 158" className="mx-auto w-full max-w-[380px]" role="img"
        aria-label={`자료 ${size}개일 때 세 방법의 작업 횟수. ${growth.map(line => line.values[size - 1]).join(', ')}회`}>
        <g fontSize="13" fill="#16352e">
          {[0, 100, 200, 256].map(value => (
            <g key={value}>
              <line x1={x(0)} y1={y(value)} x2={x(maxSize)} y2={y(value)} stroke="#b6cfc8" />
              <text x={x(0) - 6} y={y(value) + 4} textAnchor="end">{value}</text>
            </g>
          ))}
          {[1, 4, 8, 12, 16].map(n => (
            <text key={n} textAnchor="middle" x={x(n)} y={152} fontWeight={size === n ? 800 : 400}>{n}개</text>
          ))}
        </g>
        <line x1={x(size)} y1={y(0)} x2={x(size)} y2={y(256)} stroke="#536963" strokeDasharray="3 3" />
        {growth.map(({ color, dash, values }) => (
          <g key={color}>
            <polyline points={values.slice(0, size).map((v, i) => `${x(i + 1)},${y(v)}`).join(' ')}
              fill="none" stroke={color} strokeDasharray={dash} strokeWidth={2.5} />
            <circle cx={x(size)} cy={y(values[size - 1])} r={3.5} fill={color} />
          </g>
        ))}
      </svg>
      <div className="grid grid-cols-3 gap-1 text-center text-sm">
        {growth.map(({ label, values, color }) => (
          <div key={label} className="grid content-between rounded-lg border-t-[3px] bg-white py-1 break-keep" style={{ borderColor: color }}>
            <div>{label}</div>
            <strong style={{ color }}>{values[size - 1]}회</strong>
          </div>
        ))}
      </div>
    </Activity>
  );
}
