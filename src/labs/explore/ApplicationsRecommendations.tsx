import { useState } from 'react';
import { Activity, Options } from './Activity';

const videos = [
  { title: '달의 뒷면', topic: '과학', views: 920, hours: 48, newcomer: false },
  { title: '바다의 색', topic: '과학', views: 780, hours: 5, newcomer: false },
  { title: '별의 탄생', topic: '과학', views: 630, hours: 30, newcomer: false },
  { title: '옛 지도', topic: '역사', views: 530, hours: 21, newcomer: false },
  { title: '첫 작곡', topic: '음악', views: 62, hours: 3, newcomer: true },
  { title: '도시의 옛길', topic: '역사', views: 37, hours: 1, newcomer: true },
];
const roles = ['시청자', '신인 제작자'] as const;
const policies = ['인기순', '최신순', '주제별 한 편'] as const;
type Role = typeof roles[number];
type Policy = typeof policies[number];

function rankVideos(policy: Policy) {
  const ranked = [...videos].sort((a, b) =>
    policy === '최신순' ? a.hours - b.hours : b.views - a.views,
  );
  if (policy === '주제별 한 편') {
    return ranked.filter((video, i) => ranked.findIndex(v => v.topic === video.topic) === i);
  }
  return ranked.slice(0, 3);
}

export function Recommendations() {
  const [role, setRole] = useState<Role>('시청자');
  const [choices, setChoices] = useState<Partial<Record<Role, Policy>>>({});
  const otherRole = role === '시청자' ? '신인 제작자' : '시청자';
  const policy = choices[role] ?? choices[otherRole];
  const selected = policy ? rankVideos(policy) : [];
  const interests = [
    { who: '시청자', what: '과학', targets: videos.filter(v => v.topic === '과학') },
    { who: '신인 제작자', what: '신인 영상', targets: videos.filter(v => v.newcomer) },
  ];
  return (
    <Activity
      controls={
        <>
          <span className="text-sm font-semibold">{role} 입장에서 고르는 기준</span>
          <div className="trial-options" role="group" aria-label="추천 기준">
            {policies.map(value => (
              <button key={value} type="button" aria-pressed={value === choices[role]}
                onClick={() => setChoices({ ...choices, [role]: value })}>
                {value}
              </button>
            ))}
          </div>
          <span className="text-sm font-semibold">입장 바꾸기</span>
          <Options<Role> label="추천을 결정할 사람" value={role} onChange={setRole}
            choices={roles.map(value => ({ value, label: value }))} />
        </>
      }
      result={roles.map(person => (
        <div key={person}>{person} · {choices[person] || '선택 전'}</div>
      ))}
    >
      <div className="text-sm font-semibold">과학을 좋아하는 시청자에게 예시 영상 {videos.length}편 중 3편 추천</div>
      {policy && !choices[role] && <p className="text-sm text-emerald-900">{otherRole}가 고른 {policy} 미리 보기</p>}
      <ul className="grid grid-cols-3 gap-1.5 text-center text-sm" aria-label={policy ? '추천 영상' : '가상 영상 후보'}>
        {(policy ? selected : videos).map(video => (
          <li key={video.title} className="grid content-center gap-0.5 rounded-lg bg-white px-1 py-1.5">
            <span className="text-xs font-semibold text-emerald-800">{video.topic}{video.newcomer && ' · 신인'}</span>
            <strong>{video.title}</strong>
            <span className="text-xs text-slate-600">{video.views}회 · {video.hours}시간 전</span>
          </li>
        ))}
      </ul>
      {policy && (
        <table className="w-full table-fixed text-center text-sm" aria-label="추천으로 얻고 놓친 기회">
          <thead>
            <tr><th scope="col">누구</th><th scope="col">추천에 포함</th><th scope="col">추천에서 빠짐</th></tr>
          </thead>
          <tbody>
            {interests.map(({ who, what, targets }) => {
              const seen = targets.filter(video => selected.includes(video)).length;
              return (
                <tr key={who} className="border-t border-emerald-100">
                  <th className={`py-2 ${who === role ? 'underline underline-offset-4' : ''}`} scope="row">{who}</th>
                  <td className="bg-white font-semibold text-emerald-800">{what} {seen}편</td>
                  <td className="bg-amber-50 text-amber-950">{what} {targets.length - seen}편</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Activity>
  );
}
