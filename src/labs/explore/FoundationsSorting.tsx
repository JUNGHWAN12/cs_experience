import { useState } from 'react';
import { generateSortSteps } from '../sorting-lab/engine';
import { Activity } from './Activity';

interface CardRowProps {
  cards: number[];
  label: string;
  split?: number;
  reference?: number;
  marked?: number[];
}

function CardRow({ cards, label, split, reference, marked }: CardRowProps) {
  return (
    <div className="flex gap-1" role="img" aria-label={label + ' ' + cards.join(' ')}>
      {cards.map((card, index) => {
        let tone = 'bg-white text-slate-800 border-slate-300';
        if (split !== undefined) {
          tone = index < split
            ? 'bg-emerald-100 text-emerald-950 border-emerald-500'
            : 'bg-blue-100 text-blue-950 border-blue-400';
        }
        if (marked?.includes(index) || card === reference) {
          tone = 'bg-amber-200 text-amber-950 border-amber-600';
        }
        const gap = index === split && reference === undefined ? 'ml-3' : '';
        return (
          <span key={card} className={`flex-1 rounded-lg border py-1 text-center text-lg font-bold shadow-sm ${tone} ${gap}`}>
            {card}
          </span>
        );
      })}
    </div>
  );
}

const initialCards = [1, 2, 5, 3, 4, 6, 7, 8];

function trace(algorithm: 'selection' | 'insertion') {
  // Each tick is a single comparison or exchange, skipping narration-only frames.
  return generateSortSteps(initialCards, algorithm).filter((step, i) =>
    i === 0 || step.comparing.length || step.swapping.length,
  );
}

const methods = [
  { name: '가장 작은 카드 찾기', steps: trace('selection') },
  { name: '앞줄에 끼워 넣기', steps: trace('insertion') },
];
const lastTick = Math.max(...methods.map(method => method.steps.length)) - 1;

export function SortCards() {
  const [tick, setTick] = useState(0);
  const done = tick === lastTick;
  const [first, second] = methods.map(({ steps }) => steps[Math.min(tick, steps.length - 1)]);
  return (
    <Activity
      controls={<>
        <button type="button" className="primary" onClick={() => setTick(done ? 0 : lastTick)}>
          {done ? '처음 카드로 돌아가기' : '두 방법으로 정리하기'}
        </button>
        <label>
          한 단계씩 보기 · {tick} / {lastTick}
          <input type="range" min={0} max={lastTick} value={tick}
            onChange={event => setTick(Number(event.target.value))} />
        </label>
      </>}
      result={tick === 0 ? '두 줄 모두 5가 3과 4 앞에 있어요.' :
        <>위아래 줄의 비교 횟수는 {first.comparisons}회와 {second.comparisons}회, 교환 횟수는 {first.swaps}회와 {second.swaps}회예요.</>}
    >
      {methods.map(({ name, steps }) => {
        const current = steps[Math.min(tick, steps.length - 1)];
        const complete = tick >= steps.length - 1;
        const marked = [...current.comparing, ...current.swapping];
        const phase = complete ? '완료' : current.swapping.length ? '교환' : tick > 0 ? '비교' : '시작';
        return (
          <div key={name} className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <strong>{name}</strong>
              <span>비교 {current.comparisons}회 · 교환 {current.swaps}회</span>
            </div>
            <CardRow cards={current.array} label={name + ' · ' + phase} marked={complete ? [] : marked} />
            <div className="text-sm font-semibold text-emerald-800">
              {complete || !tick ? phase : phase + ' · ' + marked.map(i => current.array[i]).join(' ↔ ')}
            </div>
          </div>
        );
      })}
    </Activity>
  );
}

const mixed = [8, 4, 1, 6, 2, 7, 5, 3];
const reference = mixed[mixed.length - 1];
const firstPartition = generateSortSteps(mixed, 'quick').find(step =>
  step.pivotIndex !== undefined && step.sortedIndices.includes(step.pivotIndex),
)!;
const boundary = firstPartition.array.indexOf(reference);
const middle = Math.ceil(mixed.length / 2);

export function SplitCards() {
  const [byValue, setByValue] = useState(false);
  const [byPlace, setByPlace] = useState(false);
  return (
    <Activity
      controls={<>
        <button type="button" aria-pressed={byValue} onClick={() => setByValue(!byValue)}>
          {reference}을 기준으로 나누기
        </button>
        <button type="button" aria-pressed={byPlace} onClick={() => setByPlace(!byPlace)}>
          절반으로 나누기
        </button>
      </>}
      result={byValue && byPlace ? '노란 3을 빼고 나눈 줄과 3까지 포함해 자른 줄을 비교해 보세요.' :
        byValue ? <>기준 카드 {reference}보다 작은 카드는 {boundary}장이에요.</> :
        byPlace ? <>카드 순서 그대로 {middle}장씩 나눴어요.</> : <>한 줄에 {mixed.length}장씩, 순서도 같아요.</>}
    >
      <div className="flex flex-wrap justify-between text-sm">
        <strong>카드 값으로</strong>
        {byValue && <span>왼쪽 {boundary}장 · 오른쪽 {mixed.length - boundary - 1}장</span>}
      </div>
      <CardRow cards={byValue ? firstPartition.array : mixed} reference={reference}
        split={byValue ? boundary : undefined} label="기준 카드가 있는 줄" />
      <div className="mt-3 flex flex-wrap justify-between text-sm">
        <strong>카드 위치로</strong>
        {byPlace && <span>왼쪽 {middle}장 · 오른쪽 {mixed.length - middle}장</span>}
      </div>
      <CardRow cards={mixed} split={byPlace ? middle : undefined} label="가운데를 자를 줄" />
    </Activity>
  );
}
