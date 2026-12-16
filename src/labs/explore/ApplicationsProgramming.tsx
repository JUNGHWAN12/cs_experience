import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  DEFAULT_CONTROL_FLOW_PARAMS,
  buildControlFlowTrace,
  compareFloatAddition,
  createDefaultInstances,
  invokeMethod,
} from '../programming-basics-lab/engine';
import { Activity, Options } from './Activity';

export function ScoreTrace() {
  const [score, setScore] = useState(92);
  const { codeLines, steps } = buildControlFlowTrace({
    ...DEFAULT_CONTROL_FLOW_PARAMS, template: 'selection', score,
  });
  const final = steps[steps.length - 1];
  return (
    <Activity
      controls={
        <Options label="점수로 실행" value={score} onChange={setScore}
          choices={[92, 78, 55].map(value => ({ value, label: `${value}점` }))} />
      }
      result={<>{final.output[0]} · 실행 {steps.length}줄</>}
    >
      <ol className="grid gap-0.5 rounded-xl bg-white p-2 text-sm" aria-label="점수에 따른 실행 기록">
        {codeLines.map((code, i) => {
          const line = i + 1;
          const step = steps.find(s => s.line === line);
          const status = !step ? '건너뜀' : !step.condition ? '실행' : step.condition.result ? '참' : '거짓';
          const colors = !step ? 'text-slate-500'
            : step.changedVars.includes('grade') ? 'bg-emerald-800 font-semibold text-white'
            : 'bg-emerald-50 text-emerald-950';
          return (
            <li key={line} className={`grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-1 rounded px-1 leading-5 ${colors}`}>
              <span className="text-center">{line}</span>
              <code className="whitespace-pre-wrap [overflow-wrap:anywhere]">{code}</code>
              <span>{status}</span>
            </li>
          );
        })}
      </ol>
    </Activity>
  );
}

const additions = [
  compareFloatAddition(0.1, 0.2),
  compareFloatAddition(0.25, 0.5),
];

export function DecimalSums() {
  const [shown, setShown] = useState<number[]>([]);
  const current = shown.at(-1);
  const selected = current === undefined ? null : additions[current];
  return (
    <Activity
      controls={additions.map(({ a, b }, i) => (
        <button type="button" key={i} aria-pressed={i === current}
          onClick={() => setShown([...shown.filter(n => n !== i), i])}>
          {a} + {b} 계산
        </button>
      ))}
      result={selected
        ? `${selected.jsSumDisplay}와 예상값 ${selected.expectedDecimalString} 비교 · ${selected.strictEqual ? '같음' : '다름'}`
        : '컴퓨터가 계산한 값은 어떻게 나올까요?'}
    >
      <ul className="grid gap-3">
        {additions.map((sum, i) => {
          const calculated = shown.includes(i);
          const exact = sum.strictEqual;
          const expected = sum.expectedDecimalString;
          return (
            <li key={i} className={`grid gap-3 rounded-xl bg-white p-3 ${current === i ? 'ring-2 ring-emerald-600' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <strong className="font-mono text-lg">{sum.a} + {sum.b}</strong>
                <span className="text-sm text-slate-600">예상값 {expected}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <code className="text-base font-bold text-emerald-900">
                  {!calculated ? '?' : exact ? sum.jsSumDisplay : (
                    <>
                      {sum.jsSumDisplay.slice(0, expected.length)}
                      <mark className="bg-amber-100 text-amber-950">{sum.jsSumDisplay.slice(expected.length)}</mark>
                    </>
                  )}
                </code>
                <strong className={!calculated || exact ? 'text-emerald-800' : 'text-amber-900'}>
                  {!calculated ? '계산 전' : exact ? '같음' : '다름'}
                </strong>
              </div>
            </li>
          );
        })}
      </ul>
    </Activity>
  );
}

const originalCards = createDefaultInstances('library-card', 2);

export function LibraryCards() {
  const [cards, setCards] = useState(originalCards);
  const [shared, setShared] = useState(false);
  const a = cards[0];
  const b = shared ? a : cards[1];
  const changeLoans = (method: 'borrow' | 'returnBook') => setCards(invokeMethod(cards, a.id, method, false));
  return (
    <Activity
      controls={
        <>
          <button type="button" className="primary" disabled={a.privateValue >= a.limitValue} onClick={() => changeLoans('borrow')}>
            A로 1권 빌리기
          </button>
          <button type="button" onClick={() => setShared(!shared)}>
            {shared ? '서로 다른 카드로 연결' : '같은 카드로 연결'}
          </button>
          <button type="button" disabled={a.privateValue === 0} onClick={() => changeLoans('returnBook')}>
            A로 1권 반납하기
          </button>
        </>
      }
      result={<>A {a.privateValue}권 · B {b.privateValue}권{a.privateValue === a.limitValue && ' · A의 대출 한도에 도달했어요.'}</>}
    >
      <div className="grid grid-cols-2 gap-x-3 text-center">
        {['A', 'B'].map(name => (
          <div key={name} className="justify-self-center rounded-lg bg-emerald-800 px-4 py-1.5 font-semibold text-white">
            이름 {name}
          </div>
        ))}
        <svg className="col-span-2 h-12 w-full" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          {[25, 75].map(x => {
            const end = shared ? 50 : x;
            return (
              <path key={x} d={`M${x} 0 V8 L${end} 28 V38 m-1.8 -7 L${end} 38 l1.8 -7`}
                stroke="#007663" vectorEffect="non-scaling-stroke" strokeWidth="2" fill="none" />
            );
          })}
        </svg>
        {(shared ? [a] : [a, b]).map(card => (
          <div key={card.id} className={`grid gap-2 rounded-xl border border-emerald-200 bg-white p-3 ${shared ? 'col-span-2 mx-auto w-1/2' : ''}`}>
            <span className="text-sm">{card.ownerLabel}의 대출증</span>
            <div aria-hidden="true" className="flex min-h-6 justify-center gap-1 text-emerald-700">
              {Array.from({ length: card.privateValue }, (_, i) => <BookOpen size={23} key={i} />)}
            </div>
            <strong>{card.privateValue}권 대출 중</strong>
          </div>
        ))}
      </div>
    </Activity>
  );
}
