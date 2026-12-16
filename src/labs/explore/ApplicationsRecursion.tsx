import { useState } from 'react';
import { buildFibonacciComparison, traceCallStack, type StackFrame } from '../recursion-stack-lab/engine';
import { Activity } from './Activity';

const factorial = traceCallStack('factorial', 5);

function expression(frame: StackFrame) {
  const n = Number(frame.params[0].value);
  if (!n) return frame.returnValue ? '0! = 1' : '0!';
  const factor = frame.returnValue ? frame.locals[0].value : `${n - 1}!`;
  return `${n}! = ${n} × ${factor}${frame.returnValue ? ` = ${frame.returnValue}` : ''}`;
}

export function Factorial() {
  const [index, setIndex] = useState(0);
  const { frames } = factorial.steps[index];
  const active = frames.at(-1);
  return (
    <Activity
      controls={
        <>
          <button className="primary" type="button" disabled={!active} onClick={() => setIndex(index + 1)}>
            한 단계 진행
          </button>
          <button type="button" disabled={!index} onClick={() => setIndex(index - 1)}>한 단계 뒤로</button>
        </>
      }
      result={active
        ? `${expression(active)} · ${active.returnValue ? '값을 돌려줘요.' : '계산을 시작해요.'}`
        : `첫 호출이 마지막으로 끝났어요. 5! = ${factorial.finalResult}`}
    >
      <div className="flex items-center justify-between text-sm font-medium">
        <span>5! = 5 × 4 × 3 × 2 × 1</span>
        <span>{index + 1} / {factorial.steps.length} 단계</span>
      </div>
      <ol className="flex min-h-50 flex-col-reverse gap-1 text-sm" aria-label="아래에서 위로 쌓은 계산">
        {frames.map((frame, i) => (
          <li key={frame.id} className={`flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 ${
            frame === active ? 'bg-emerald-800 text-white' : 'bg-white text-slate-700'
          }`}>
            {i === 0 && <b className="rounded bg-amber-100 px-1 text-amber-950">첫 호출</b>}
            <span className="font-mono font-semibold">{expression(frame)}</span>
            <span className="ml-auto">
              {frame.status === 'waiting' ? '대기' : frame.returnValue ? '완료' : '시작'}
            </span>
          </li>
        ))}
        {!active && (
          <li className="m-auto text-center">
            <div className="text-sm">남은 계산 0개</div>
            <strong className="text-3xl text-emerald-800">5! = {factorial.finalResult}</strong>
          </li>
        )}
      </ol>
    </Activity>
  );
}

export function Fibonacci() {
  const [save, setSave] = useState(false);
  const trace = buildFibonacciComparison(6, save);
  const fresh = trace.nodes.filter(node => !node.cacheHit).length;
  const reads = trace.nodes.length - fresh;
  const repeats = trace.nodes.filter(node => node.arg === 4);
  const sequence = [0, 1, ...trace.iterRows.map(row => row.curr)];
  const operations = [
    { label: '새로 계산', value: fresh, color: 'bg-emerald-700' },
    { label: '저장한 값 읽기', value: reads, color: 'bg-blue-700' },
  ];
  return (
    <Activity
      controls={
        <button type="button" className="primary" onClick={() => setSave(!save)}>
          {save ? '매번 다시 계산' : '결과 저장하기'}
        </button>
      }
      result={<>
        <p>6번째 수는 {trace.value} · 전체 호출 {trace.nodes.length}회</p>
        <p>새로 계산 {fresh}회 + 저장한 값 읽기 {reads}회</p>
      </>}
    >
      <div className="grid grid-cols-7 gap-1 text-center" aria-label="앞의 두 수를 더한 수열">
        {sequence.map((value, i) => (
          <div key={i}>
            <small className="text-slate-600">{i}번째</small>
            <div className={`rounded-lg py-1 font-mono text-lg font-bold ${
              i === 4 ? 'bg-amber-100 text-amber-950' : i === trace.n ? 'bg-emerald-800 text-white' : 'bg-white'
            }`}>{value}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-white p-2 text-center text-sm">
        {repeats.map(({ id, occurrenceIndex, cacheHit, arg, value }) => (
          <div key={id} className="grid gap-1">
            <span>{arg}번째 수 · {occurrenceIndex === 1 ? '처음' : '두 번째'}</span>
            <strong className="text-emerald-900">
              {cacheHit ? `저장한 ${value}을 읽음` : `${sequence[arg - 1]} + ${sequence[arg - 2]} = ${value}`}
            </strong>
          </div>
        ))}
      </div>
      <dl className="grid gap-2 text-sm">
        {operations.map(({ label, value, color }) => (
          <div key={label} className="flex items-center gap-2">
            <dt className="w-24">{label}</dt>
            <dd className="flex flex-1 items-center gap-2">
              <div className="h-4 flex-1 rounded bg-slate-200" role="meter" aria-label={label}
                aria-valuemin={0} aria-valuemax={trace.naiveCalls} aria-valuenow={value} aria-valuetext={`${value}회`}>
                <div className={`h-full rounded transition-[width] ${color}`} style={{ width: `${value / trace.naiveCalls * 100}%` }} />
              </div>
              <b className="w-10 text-right">{value}회</b>
            </dd>
          </div>
        ))}
      </dl>
    </Activity>
  );
}
