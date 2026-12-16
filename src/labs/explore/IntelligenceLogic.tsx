import { useState } from 'react';
import {
  getFactLabel,
  getKnowledgeBase,
  getTuringCase,
  runBackwardChaining,
  runForwardChaining,
  type InferenceRule,
} from '../knowledge-logic-lab/engine';
import { Activity, Options } from './Activity';

const rain = getKnowledgeBase('school-rain');
const goal = 'indoor_event';
const fact = (id: string) =>
  rain.facts.find(item => item.id === id)?.shortLabel ?? getFactLabel(rain, id);

function traceRules(forward: boolean) {
  const { rules, defaultInitialFacts } = rain;
  if (forward) {
    const path = runForwardChaining(rules, defaultInitialFacts, goal);
    return path.steps.flatMap(step => step.firedRule ? [step.firedRule] : []);
  }
  const path = runBackwardChaining(rules, defaultInitialFacts, goal);
  // Backward proofs finish lower rules first. Show the order in which they were checked.
  return path.steps.flatMap(step =>
    step.status === 'proving' && step.matchedRule ? [step.matchedRule] : []);
}

function RuleLine({ rule }: { rule: InferenceRule }) {
  return (
    <>
      <span>{rule.conditions.map(fact).join(' + ')}</span>
      <span>→</span>
      <b>{fact(rule.conclusion)}</b>
    </>
  );
}

export function RainRules() {
  const [direction, setDirection] = useState('');
  const [index, setIndex] = useState(0);
  const forward = direction !== 'backward';
  const order = traceRules(forward);
  const active = order[index];

  return (
    <Activity
      controls={<>
        <p>체육대회를 체육관에서 열 수 있을까요?</p>
        <Options label="어디서부터 확인할까요?" value={direction}
          onChange={value => { setDirection(value); setIndex(0); }}
          choices={[{ label: '사실부터', value: 'forward' }, { label: '결론부터', value: 'backward' }]} />
        {direction && <button type="button" onClick={() => setIndex((index + 1) % order.length)}>
          {index === order.length - 1 ? '첫 규칙 다시 짚기' : '다음 규칙 짚기'}
        </button>}
      </>}
      result={direction ? <>
        <p>{order.map(rule => rule.id).join(' → ')}</p>
        <p>{index + 1}번째 {active.id} · {forward
          ? `알게 된 사실은 ‘${fact(active.conclusion)}’`
          : `‘${fact(active.conclusion)}’에 필요한 조건 찾기`}</p>
      </> : '같은 네 가지 규칙을 어느 순서로 확인할까요?'}
    >
      <p className="text-sm font-medium">알고 있는 사실　{rain.defaultInitialFacts.map(fact).join(' · ')}</p>
      <ol aria-label="체육대회 규칙" className="grid gap-1.5 text-sm">
        {order.map((rule, i) => {
          const selected = !!direction && i === index;
          return (
            <li key={rule.id} aria-current={selected ? 'step' : undefined}
              className={`grid grid-cols-[auto_1fr_auto_minmax(5em,auto)] items-center gap-2 rounded-lg border px-2 py-2
                ${selected ? 'border-[#006e61] bg-[#d0eee1] text-[#005a4b]' : 'border-[#cee0dc] bg-white'}`}>
              <b className="rounded bg-[#e6eefb] px-1.5 py-0.5 text-[#254987]">{rule.id}</b>
              <RuleLine rule={rule} />
            </li>
          );
        })}
      </ol>
    </Activity>
  );
}

const dialogue = getTuringCase(2).turns.slice(0, 3);

export function Dialogue() {
  const [count, setCount] = useState(1);
  const [first, setFirst] = useState('');
  const [guess, setGuess] = useState('');
  const [evidence, setEvidence] = useState(0);
  const opened = dialogue.slice(0, count);

  return (
    <Activity
      controls={<>
        <button type="button" className="primary" disabled={count === dialogue.length}
          onClick={() => setCount(count + 1)}>한 줄 더 보기</button>
        <Options label="상대에 대한 내 판단" value={guess}
          onChange={value => { if (!first) setFirst(value); setGuess(value); }}
          choices={[{ label: '사람 같아요', value: '사람' }, { label: '봇 같아요', value: '봇' }]} />
        <p className="text-sm">판단의 근거로 삼은 답변</p>
        <Options label="근거 표시" value={evidence} onChange={setEvidence}
          choices={opened.map(turn => ({ value: turn.turnNumber, label: `${turn.turnNumber}번 답변` }))} />
      </>}
      result={<>
        {guess ? <>첫 판단 {first} · 지금 {guess}</> : '아직 판단을 내리지 않았어요.'}
        {evidence > 0 && <> · 근거 {evidence}번</>}
      </>}
    >
      <ol aria-label="동아리 간식 주문에 관한 가상 대화" className="grid gap-2 text-sm">
        {opened.map(turn => (
          <li key={turn.turnNumber}>
            <p className="mb-1 text-[#32515a]">나　{turn.interrogator}</p>
            <p className={`rounded-xl rounded-tl-none border px-2.5 py-1.5 ${evidence === turn.turnNumber
              ? 'border-[#006e61] bg-[#d0eee1]' : 'border-[#c4d9d0] bg-white'}`}>
              <b>{turn.turnNumber}번 답변{evidence === turn.turnNumber && ' ✓ 근거'}　</b>
              {turn.responseA}
            </p>
          </li>
        ))}
      </ol>
    </Activity>
  );
}
