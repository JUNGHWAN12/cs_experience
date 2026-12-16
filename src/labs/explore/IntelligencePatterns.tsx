import { useMemo, useState } from 'react';
import { createSeededRng } from '../../lib/prng';
import { simulateMonteCarlo, type MonteCarloResult } from '../simulation-lab/engine';
import { Activity, Options } from './Activity';
import { blue, Chart, rust, teal } from './IntelligenceCharts';

export function Petals() {
  const [copies, setCopies] = useState(4);
  const angle = 360 / copies;
  return (
    <Activity
      controls={<>
        <p>맨 위 주황색 점은 그대로 두고 같은 무늬를 한 바퀴 돌려요.</p>
        <Options label="한 바퀴에 반복할 횟수" value={copies} onChange={setCopies}
          choices={[4, 6, 8, 12].map(value => ({ value, label: `${value}번` }))} />
      </>}
      result={<>한 바퀴에 {copies}조각 · 이웃한 두 점 사이의 각도 {angle}°</>}
    >
      <Chart viewBox="-119 -119 238 238" label={`가운데를 기준으로 꽃잎 ${copies}장이 ${angle}도씩 돌아간 무늬`}>
        <circle r="101" fill="white" stroke="#9ec7bc" strokeDasharray="3 4" />
        <circle r="69" fill="#e8f5ef" stroke="#afcec9" />
        {Array.from({ length: copies }, (_, i) => (
          <g key={i} transform={`rotate(${i * angle})`}>
            <path d="M0 -14 C-2 -39 -27 -61 0 -100 C27 -61 2 -39 0 -14Z"
              fill="#bce7dd" fillOpacity=".76" stroke={teal} strokeWidth="1.7" />
            <path d="M0 -24 C-4 -42 -17 -63 0 -87 C17 -63 4 -42 0 -24Z" fill="#3374ab" />
            <path d="M0 -35 Q-9 -61 0 -78 Q9 -61 0 -35Z" fill="#c9e8fc" />
            <circle cy="-101" r="6" fill={i === 0 ? '#ec7429' : teal} stroke="white" strokeWidth="2" />
          </g>
        ))}
        <circle r="15" fill={teal} stroke="white" strokeWidth="2" />
        <circle r="7" fill="#ffd690" />
      </Chart>
    </Activity>
  );
}

type SampleSize = 100 | 5000;
const sizes: SampleSize[] = [100, 5000];
// The paired fifth trial has a larger error at 5,000 points despite a smaller five-trial spread.
const exampleSeeds = [1, 3, 4, 5, 21];
const firstRepeatSeed = 71;

function drawTrial(trial: MonteCarloResult) {
  // The lab samples a quarter circle. Independent signs place the same hits across all four quadrants.
  const sign = createSeededRng(trial.seed ^ 0x1d872b41);
  const position = (v: number) => (84 + (sign() < 0.5 ? -1 : 1) * 83 * v).toFixed(1);
  const paths = ['', ''];
  for (let i = 0; i < trial.totalSamples; i++) {
    paths[trial.inside[i]] += `M${position(trial.xs[i])} ${position(trial.ys[i])}h.01`;
  }
  return (
    <g strokeWidth={trial.totalSamples === 100 ? 3 : 1.45} strokeLinecap="round">
      <path d={paths[0]} stroke={rust} />
      <path d={paths[1]} stroke={teal} />
    </g>
  );
}

function batch(size: SampleSize, round: number) {
  if (round === 0) return null;
  const trials = exampleSeeds.map((seed, i) => simulateMonteCarlo(size,
    round === 1 ? seed : firstRepeatSeed + (round - 2) * exampleSeeds.length + i,
  ));
  const values = trials.map(t => t.finalPiEstimate);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const last = trials[trials.length - 1];
  return {
    values, min, max, span: (max - min).toFixed(4),
    estimate: last.finalPiEstimate.toFixed(4), error: last.finalAbsError.toFixed(4),
    inside: last.finalInsideCount, drawing: drawTrial(last),
  };
}

export function CircleSamples() {
  const [rounds, setRounds] = useState({ 100: 0, 5000: 0 });
  const [size, setSize] = useState<SampleSize>(100);
  const small = useMemo(() => batch(100, rounds[100]), [rounds[100]]);
  const large = useMemo(() => batch(5000, rounds[5000]), [rounds[5000]]);
  const current = size === 100 ? small : large;
  const groups = [small, large];
  const values = groups.flatMap(group => group?.values ?? []);
  const low = Math.min(2.7, ...values);
  const high = Math.max(3.6, ...values);
  const x = (area: number) => 199 + (area - low) * 151 / (high - low);

  return (
    <Activity
      controls={<>
        <div className="trial-options">
          {sizes.map(n => (
            <button type="button" key={n} onClick={() => {
              setSize(n);
              setRounds(prev => ({ ...prev, [n]: prev[n] + 1 }));
            }}>{n.toLocaleString('ko-KR')}개씩 5회</button>
          ))}
        </div>
        <p>두 버튼의 첫 5회는 미리 고른 예시예요. 매회 처음 100개는 두 실험에서 같아요. 다시 누르면 새 점으로 바뀌어요.</p>
      </>}
      result={current ? (
        <table className="w-full text-center text-sm leading-6">
          <caption className="pb-1">원주율 π ≈ {Math.PI.toFixed(4)}</caption>
          <thead>
            <tr><th scope="col">점의 수</th><th scope="col">100개</th><th scope="col">5,000개</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">최댓값 − 최솟값</th><td>{small?.span ?? '—'}</td><td>{large?.span ?? '—'}</td></tr>
            <tr><th scope="row">마지막 추정값</th><td>{small?.estimate ?? '—'}</td><td>{large?.estimate ?? '—'}</td></tr>
            <tr><th scope="row">마지막 절대 오차</th><td>{small?.error ?? '—'}</td><td>{large?.error ?? '—'}</td></tr>
          </tbody>
        </table>
      ) : '반지름이 1인 원이에요. 정사각형의 넓이 4에 원 안에 찍힌 점의 비율을 곱해요.'}
    >
      <Chart viewBox="0 0 365 190"
        label={`정사각형 안에 그린 원. ${sizes.map((n, i) => `${n}개씩 찍은 넓이 추정값 ${groups[i]?.values.map(v => v.toFixed(4)).join(', ') ?? '아직 없음'}`).join('. ')}`}>
        <g transform="translate(5 10)">
          <rect x="1" y="1" width="166" height="166" fill="white" stroke="#577e77" />
          <circle cx="84" cy="84" r="83" fill="#d4f1e8" stroke={teal} strokeWidth="1.5" />
          {current?.drawing ?? <>
            <path d="M84 84H167" stroke={teal} strokeWidth="2" />
            <text x="120" y="72" fontSize="16" textAnchor="middle">반지름 1</text>
          </>}
        </g>
        {groups.map((group, i) => (
          <g key={sizes[i]} transform={`translate(0 ${i * 90 + 2})`}>
            <text x="194" y="20" fontWeight="bold" fontSize="15">{sizes[i].toLocaleString('ko-KR')}개씩</text>
            <path d="M194 47H355" stroke="#98afa8" />
            {group ? <>
              {group.values.map((value, j) => (
                <circle key={j} cx={x(value)} cy={35 + j * 6} r="4.6" fill={i ? blue : teal} stroke="white" />
              ))}
              <text x="194" y="82" fontSize="15">{group.min.toFixed(4)} ~ {group.max.toFixed(4)}</text>
            </> : <text x="194" y="82" fontSize="14">아직 찍지 않았어요.</text>}
          </g>
        ))}
      </Chart>
      <p className="text-center text-sm">{current
        ? `마지막 실험　4 × ${current.inside} / ${size} = ${current.estimate}`
        : '오른쪽의 점 하나가 한 번의 실험 결과예요.'}</p>
    </Activity>
  );
}
