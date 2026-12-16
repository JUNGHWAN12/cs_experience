import { useState } from 'react';
import { computeDescriptiveStats, joinTables, type JoinType } from '../data-prep-viz-lab/engine';
import { Activity, Options } from './Activity';

const nights = [5, 6, 7, 7, 8, 9, 21];
const original = computeDescriptiveStats(nights);

export function SleepStats() {
  const [includeLast, setIncludeLast] = useState(true);
  const stats = includeLast ? original : computeDescriptiveStats(nights.slice(0, -1));
  return (
    <Activity
      controls={<button className="primary" type="button" onClick={() => setIncludeLast(!includeLast)}>
        {includeLast ? '21시간 빼기' : '21시간 넣기'}
      </button>}
      result={<>{stats.count}일간 평균 {stats.mean}시간 · 중앙값 {stats.median}시간</>}
    >
      <strong className="text-sm">하루 수면 시간 · 짧은 날부터</strong>
      <div className="flex h-32 items-end gap-1.5 border-b border-slate-400">
        {nights.map((hours, i) => {
          const last = i === nights.length - 1;
          const omitted = last && !includeLast;
          const style = omitted ? 'border border-dashed border-slate-500 bg-transparent'
            : last ? 'bg-amber-500' : 'bg-emerald-700';
          return (
            <div key={i} className="flex h-full flex-1 flex-col justify-end text-center">
              <span className={omitted ? 'text-slate-600 line-through' : 'font-semibold'}>{hours}</span>
              <div className={`rounded-t-md ${style}`} style={{ height: (hours / 26) * 100 + '%' }} />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        {[['평균', original.mean, stats.mean], ['중앙값', original.median, stats.median]].map(([label, before, after]) => (
          <div className="rounded-lg bg-white p-2" key={label}>
            <div>{label}</div>
            <strong className="text-lg">
              {!includeLast && <span className="text-slate-500">{before} → </span>}{after}시간
            </strong>
          </div>
        ))}
      </div>
    </Activity>
  );
}

const marks = [
  { label: '1반', score: 80 },
  { label: '2반', score: 85 },
];

export function ScoreChart() {
  const [floor, setFloor] = useState(0);
  const [low, high] = marks.map(mark => mark.score);
  const ratio = (high - floor) / (low - floor);
  const rounded = Number(ratio.toFixed(2));
  const ceiling = 100;
  const height = (value: number) => ((value - floor) / (ceiling - floor)) * 100 + '%';
  return (
    <Activity
      controls={<Options label="세로축 시작점" value={floor} onChange={setFloor}
        choices={[75, 0].map(value => ({ value, label: value + '부터 보기' }))} />}
      result={<>2반 막대는 1반 높이의 {rounded === ratio ? '' : '약 '}{rounded}배예요. 실제 점수 차이는 {high - low}점이에요.</>}
    >
      <table aria-label="반별 점수" className="rounded-lg bg-white text-center text-sm">
        <tbody><tr>{marks.map(({ label, score }) => (
          <td key={label} className="py-2">{label} <strong>{score}점</strong></td>
        ))}</tr></tbody>
      </table>
      <div className="relative mt-2 mb-7 ml-10 flex h-40 items-end justify-around border-b-2 border-l-2 border-slate-600"
        role="img" aria-label={`세로축 ${floor}부터 ${ceiling}까지. 1반 ${low}점, 2반 ${high}점`}>
        {Array.from({ length: 6 }, (_, i) => floor + (ceiling - floor) * i / 5).map(tick => (
          <div key={tick} style={{ bottom: height(tick) }}
            className="absolute right-0 left-0 border-t border-dashed border-slate-400">
            <span className="absolute -left-10 w-8 -translate-y-1/2 text-right text-sm">{tick}</span>
          </div>
        ))}
        {marks.map(({ label, score }, i) => (
          <div key={label} className={`relative w-1/4 rounded-t-md ${i ? 'bg-blue-700' : 'bg-emerald-700'}`}
            style={{ height: height(score) }}>
            <span className="absolute inset-x-0 top-1 text-center text-sm font-bold text-white">{score}점</span>
            <strong className="absolute inset-x-0 top-full mt-1 text-center text-sm">{label}</strong>
          </div>
        ))}
      </div>
    </Activity>
  );
}

const students = [
  { id: 1, name: '민지' },
  { id: 2, name: '하준' },
  { id: 3, name: '유나' },
];
const clubs = [
  { id: 1, club: '방송' },
  { id: 2, club: '미술' },
  { id: 3, club: '과학' },
];

export function JoinLists() {
  const [missing, setMissing] = useState(0);
  const [rule, setRule] = useState<JoinType>();
  const student = students.find(item => item.id === missing);
  const entries = clubs.filter(item => item.id !== missing);
  const joined = rule && joinTables(students, entries, 'id', rule);
  const unmatched = joined?.find(item => item.id === missing);
  return (
    <Activity
      controls={<>
        <div className="text-sm font-semibold">동아리 기록을 뺄 학생</div>
        <Options label="동아리 기록을 뺄 학생" value={missing} onChange={setMissing}
          choices={students.map(({ id, name }) => ({ label: name, value: id }))} />
        <button type="button" disabled={!student} aria-pressed={rule === 'inner'}
          onClick={() => setRule('inner')}>두 명단에 있는 학생만</button>
        <button type="button" disabled={!student} aria-pressed={rule === 'left'}
          onClick={() => setRule('left')}>학생 전원 남기기</button>
      </>}
      result={!student ? '지금은 세 사람 모두 동아리 기록이 있어요.'
        : !joined ? <>{student.name} 학생의 동아리 기록을 뺐어요.</>
        : <>{joined.length}명 · {student.name} 학생은 {unmatched ? '동아리 칸이 비어 있어요.' : '명단에서 빠졌어요.'}</>}
    >
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        <div className="rounded-xl bg-white p-2">
          <strong>번호 · 학생</strong>
          {students.map(({ id, name }) => (
            <div key={id} className={id === missing ? 'rounded bg-amber-100 font-bold' : ''}>
              {id}번 · {name}
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-white p-2">
          <strong>번호 · 동아리</strong>
          {entries.map(({ id, club }) => <div key={id}>{id}번 · {club}</div>)}
        </div>
      </div>
      <table className="w-full table-fixed rounded-xl bg-white text-center text-sm" aria-label="합친 명단">
        <thead className="bg-emerald-900 text-white">
          <tr><th>번호</th><th>학생</th><th>동아리</th></tr>
        </thead>
        <tbody>
          {joined ? joined.map(({ id, name, club }) => (
            <tr key={id} className={id === missing ? 'bg-amber-100' : ''}>
              <td>{id}번</td><td>{name}</td>
              <td>{club ?? <span className="font-semibold text-amber-950">빈칸</span>}</td>
            </tr>
          )) : <tr><td className="py-5 text-slate-600" colSpan={3}>합친 명단</td></tr>}
        </tbody>
      </table>
    </Activity>
  );
}
