import { useState } from 'react';
import { CheckCircle2, CircleMinus } from 'lucide-react';
import {
  RUBRIC_CRITERIA,
  RUBRIC_PERSPECTIVE_IDS,
  createExampleRubricDraft,
  evaluateRubric,
  type RubricFocusId,
} from '../project-canvas-lab/engine';
import { Activity, Options } from './Activity';

const features = ['메뉴 입력', '집계표', '배지'] as const;
type Feature = typeof features[number];
const meals = [
  { menu: '두부조림', amounts: ['많음', '적음', '보통', '많음'] },
  { menu: '당근볶음', amounts: ['많음', '많음', '많음', '적음'] },
  { menu: '달걀찜', amounts: ['적음', '보통', '적음', '많음'] },
];

export function MealProject() {
  const [removed, setRemoved] = useState<Feature | null>(null);
  const menuEntry = removed !== '메뉴 입력';
  const summary = menuEntry && removed !== '집계표';
  const tasks = [
    { label: '잔반량 기록', enabled: true },
    { label: '메뉴 이름 입력', enabled: menuEntry },
    { label: '메뉴별 집계표 확인', enabled: summary },
    { label: '참여 배지 받기', enabled: removed !== '배지' },
  ];
  const counts = summary ? meals.map(({ menu, amounts }) => ({
    menu, count: amounts.filter(value => value === '많음').length,
  })).sort((a, b) => b.count - a.count) : [];
  const top = counts[0];
  return (
    <Activity
      controls={
        <>
          <span className="text-sm">한 번에 기능 하나만 빼요. 다시 누르면 돌아와요.</span>
          {features.map(feature => (
            <button key={feature} type="button" aria-pressed={removed === feature}
              onClick={() => setRemoved(removed === feature ? null : feature)}>
              {feature} 빼기
            </button>
          ))}
        </>
      }
      result={top ? (
        <>
          <div>{removed === '배지' ? '배지가 없어도 영양 교사는 집계표를 볼 수 있어요.' : '영양 교사가 집계표에서 찾은 메뉴'}</div>
          {top.menu} · 잔반 ‘많음’ {top.count}건
        </>
      )
        : menuEntry ? '메뉴는 기록했지만 집계표가 없어 직접 세어야 해요.'
        : '잔반량만 남아 어떤 메뉴를 많이 남겼는지 알 수 없어요.'}
    >
      <strong className="text-sm">급식 도우미 예시 · 잔반 ‘많음’이 가장 많은 메뉴 찾기</strong>
      <ol className="grid gap-1.5 text-sm">
        {tasks.map(({ label, enabled }, index) => {
          const Icon = enabled ? CheckCircle2 : CircleMinus;
          return (
            <li key={label} className={`flex items-center gap-2 rounded-lg px-3 py-2 ${
              enabled ? 'bg-white text-emerald-900' : 'bg-amber-100 text-amber-950'
            }`}>
              <span>{index + 1}</span>
              <span>{label}</span>
              <Icon className="ml-auto" size={17} aria-hidden="true" />
              <b>{enabled ? '가능' : '막힘'}</b>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap justify-between gap-1 text-sm">
        {summary ? counts.map(({ menu, count }) => <span key={menu}>{menu} {count}건</span>) : '메뉴별 집계표를 볼 수 없어요.'}
      </div>
    </Activity>
  );
}

const { scores } = createExampleRubricDraft();
const topics = { functional: '기능', social: '사회', ethical: '윤리' };

export function Rubric() {
  const [focus, setFocus] = useState<RubricFocusId>('balanced');
  const { perspectives, weightedScore, suggestions } = evaluateRubric(scores, focus);
  return (
    <Activity
      controls={
        <Options<RubricFocusId> label="평가에서 강조할 관점" value={focus} onChange={setFocus}
          choices={[
            ...RUBRIC_PERSPECTIVE_IDS.map(value => ({ value, label: `${topics[value]} 중심` })),
            { value: 'balanced', label: '균형 평가' },
          ]} />
      }
      result={
        <>
          <div>종합 {weightedScore.toFixed(2)}점 / 4점</div>
          <div>개선 1순위 · {suggestions[0].title}</div>
          <div>개선 2순위 · {suggestions[1].title}</div>
        </>
      }
    >
      <strong className="text-sm">급식 도우미 평가 예시 · 각 항목 4점 만점</strong>
      <table className="w-full bg-white text-center text-sm">
        <thead>
          <tr className="text-slate-600">
            <th scope="col" className="py-2">관점</th>
            <th scope="col">항목별 점수</th>
            <th scope="col">평균</th>
            <th scope="col">비중</th>
          </tr>
        </thead>
        <tbody>
          {RUBRIC_PERSPECTIVE_IDS.map(id => {
            const { average, weightPercent } = perspectives[id];
            return (
              <tr key={id} className="border-t border-emerald-100">
                <th scope="row" className="py-2.5">{topics[id]}</th>
                <td>
                  <div className="flex justify-center gap-0.5">
                    {RUBRIC_CRITERIA.filter(c => c.perspective === id).map(item => {
                      const first = item.id === suggestions[0].criterionId;
                      return (
                        <span key={item.id} role={first ? 'group' : undefined} aria-label={first ? '개선 1순위' : undefined}
                          className={`w-5 rounded py-0.5 ${first ? 'bg-amber-100 font-bold text-amber-950 ring-1 ring-amber-700' : 'bg-slate-100'}`}>
                          <span className="sr-only">{item.title} </span>{scores[item.id]}
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td>{average.toFixed(2)}</td>
                <td className={id === focus ? 'bg-emerald-800 font-bold text-white' : 'bg-emerald-50'}>
                  {weightPercent}%
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="text-sm text-slate-600">낮은 점수부터 고쳐요. 동점이면 비중이 큰 항목을 먼저 봐요.</div>
    </Activity>
  );
}
