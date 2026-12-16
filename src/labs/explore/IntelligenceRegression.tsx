import { useState } from 'react';
import {
  evaluateRegressionMetrics,
  fitLinearOls,
  getRegressionDataset,
  splitTrainTest,
  traceGradientDescent,
} from '../regression-lab/engine';
import { Activity, Options } from './Activity';
import { blue, Chart, rust, teal } from './IntelligenceCharts';

const { points } = getRegressionDataset('study-score');
const fullLine = fitLinearOls(points);

export function HeldOutScores() {
  const [{ seed, previous }, setSplit] = useState<{ seed: number; previous?: number }>({ seed: 3 });
  const { train, test } = splitTrainTest(points, 0.25, seed);
  const model = fitLinearOls(train);
  const { rmse } = evaluateRegressionMetrics(test.map(p => p.y), test.map(p => model.predict(p.x)));
  const x = (hours: number) => 39 + hours * 38;
  const y = (score: number) => 166 - (score - 40) * 2.5;
  const path = (predict: (hours: number) => number) =>
    `M${x(0)} ${y(predict(0))}L${x(8)} ${y(predict(8))}`;

  return (
    <Activity
      controls={<>
        <p>주간 학습 시간과 시험 점수<br />전체 {points.length}명의 직선 기울기 <b>시간당 +{fullLine.slope.toFixed(2)}점</b></p>
        <button type="button" className="primary" onClick={() => setSplit({ seed: seed + 1, previous: rmse })}>
          훈련용과 시험용 다시 나누기
        </button>
      </>}
      result={<>시험 오차 {rmse.toFixed(2)}점{previous !== undefined && <> · 직전 {previous.toFixed(2)}점</>}
        <p className="text-sm font-medium">시험용 {test.length}명의 실제 점수와 예측값을 비교했어요.</p></>}
    >
      <Chart label={`주간 학습 시간과 시험 점수. 훈련용 ${train.length}명과 시험용 ${test.length}명. 점선은 전체 자료, 실선은 훈련용 자료에 맞춘 직선`}>
        {[40, 60, 80, 100].map(score => (
          <g key={score}>
            <text x="32" y={y(score) + 5} textAnchor="end" fontSize="14">{score}</text>
            <path d={`M39 ${y(score)}H346`} stroke="#aecac2" />
          </g>
        ))}
        {[0, 2, 4, 6, 8].map(hours => (
          <text key={hours} x={x(hours)} y="187" textAnchor="middle" fontSize="14">{hours}h</text>
        ))}
        <path d={path(model.predict)} stroke={teal} strokeWidth="3" />
        <path d={path(fullLine.predict)} stroke="#333e51" strokeDasharray="6 5" strokeWidth="2" />
        {train.map(p => <circle key={p.id} cx={x(p.x)} cy={y(p.y)} r="4" stroke="white" fill={teal} />)}
        {test.map(p => (
          <g key={p.id} transform={`translate(${x(p.x)} ${y(p.y)})`}>
            <path d={`M0 0V${y(model.predict(p.x)) - y(p.y)}`} stroke={rust} strokeWidth="3" />
            <path d="M0 -6 6 0 0 6 -6 0Z" fill={rust} stroke="white" />
          </g>
        ))}
      </Chart>
      <p className="flex flex-wrap justify-center gap-x-4 text-sm font-medium">
        <span style={{ color: teal }}>●━ 훈련용 {train.length}명</span>
        <span style={{ color: rust }}>◆ 시험용 {test.length}명</span>
        <span>┄ 전체 직선</span>
      </p>
    </Activity>
  );
}

export function Downhill() {
  const [rate, setRate] = useState(0.2);
  const { steps, wStar, minLoss } = traceGradientDescent(points, rate, 4);
  const first = steps[0];
  const last = steps[steps.length - 1];
  // A fixed scale keeps the start, minimum and steepness aligned across all three runs.
  const x = (w: number) => 180 + (w - wStar) * 45;
  const y = (loss: number) => 163 - (loss - minLoss) * 12;
  const overshoot = steps.some(step => step.w > wStar);
  const radius = 3.6;

  return (
    <Activity
      controls={<>
        <Options label="한 걸음의 크기" value={rate} onChange={setRate} choices={[
          { value: 0.2, label: '작게' }, { value: 0.4, label: '보통' }, { value: 1.03, label: '아주 크게' },
        ]} />
        <p>{last.step}걸음 동안의 오차</p>
        <p className="text-sm tabular-nums">{steps.map(step => step.loss.toFixed(2)).join(' → ')}</p>
      </>}
      result={<>오차 {first.loss.toFixed(2)} → {last.loss.toFixed(2)} · {overshoot ? '바닥을 지나쳤어요.' : '바닥에 가까워졌어요.'}</>}
    >
      <Chart label={`같은 출발점에서 ${last.step}걸음 이동. 바닥을 지나친 횟수 ${steps.slice(1).filter((s, i) => (s.w - wStar) * (steps[i].w - wStar) < 0).length}번`}>
        <path d={`M${x(wStar - radius)} ${y(minLoss + radius ** 2)}Q180 ${y(minLoss - radius ** 2)} ${x(wStar + radius)} ${y(minLoss + radius ** 2)}`}
          stroke="#6b9089" strokeWidth="3" fill="white" />
        <path d="M180 18V165" stroke="#7ca59c" strokeDasharray="5 5" />
        <text x="180" y="187" fontSize="15" textAnchor="middle">바닥</text>
        <polyline points={steps.map(s => `${x(s.w)},${y(s.loss)}`).join(' ')}
          fill="none" stroke={overshoot ? rust : teal} strokeWidth="2.5" />
        {steps.map(s => (
          <circle key={s.step} cx={x(s.w)} cy={y(s.loss)} r={s === last ? 7 : 5}
            fill={s === first ? blue : s === last ? rust : teal} stroke="white" strokeWidth="1.5" />
        ))}
        <text x={x(first.w) - 10} y={y(first.loss) + 16} textAnchor="end" fontSize="15" fill={blue}>출발</text>
        <text x={x(last.w) + 12} y={y(last.loss) - 7} fontSize="15" fill={rust}>{last.step}걸음</text>
      </Chart>
    </Activity>
  );
}
