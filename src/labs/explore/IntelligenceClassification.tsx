import { useMemo, useState } from 'react';
import {
  computeBoundaryGrid,
  computeConfusionMetrics,
  getBoundaryDataset,
  getScoreDataset,
  predictKnn,
  predictTree,
  trainDecisionTree,
  trainLogisticRegression,
  type ClassifierModelId,
} from '../classification-lab/engine';
import { Activity, Options } from './Activity';
import { Chart, ClassKey, ClassPoint, LineRegions, rust, Slider, teal } from './IntelligenceCharts';

const moons = getBoundaryDataset('moons-nonlinear').points;
const methods = [
  { label: '직선', value: 'logistic' },
  { label: '가까운 세 점', value: 'knn' },
  { label: '두 번 나누기', value: 'tree' },
] as const;

function classify(model: ClassifierModelId) {
  if (model === 'logistic') {
    const line = trainLogisticRegression(moons);
    const mistakes = moons.filter(p => line.predictLabel(p.x, p.y) !== p.label);
    return { mistakes, regions: <LineRegions {...line} /> };
  }
  const tree = model === 'tree' ? trainDecisionTree(moons, 2) : undefined;
  const mistakes = moons.filter(({ x, y, label }) => {
    const result = tree ? predictTree(tree, x, y) : predictKnn(moons, x, y, 3);
    return result.label !== label;
  });

  // Pack horizontal runs of blue cells into one path, keeping the point labels exact.
  const n = 120;
  const grid = computeBoundaryGrid(moons, { model, k: 3, maxDepth: 2 }, n, { tree });
  let blueArea = '';
  for (let row = 0; row < n; row++) {
    let start = 0;
    for (let col = 0; col <= n; col++) {
      if (col < n && grid[row * n + col] > 0.5) continue;
      if (start < col) blueArea += `M${start} ${row}H${col}v1H${start}Z`;
      start = col + 1;
    }
  }
  const regions = <>
    <rect width="1" height="1" fill="#d0eee1" />
    <path d={blueArea} transform={`scale(${1 / n})`} fill="#cedfff" shapeRendering="crispEdges" />
  </>;
  return { mistakes, regions };
}

export function Moons() {
  const [choice, setChoice] = useState<ClassifierModelId | ''>('');
  const trial = useMemo(() => choice ? classify(choice) : null, [choice]);
  const wrong = trial?.mistakes.length ?? 0;
  const method = methods.find(option => option.value === choice)?.label;
  return (
    <Activity
      controls={<Options label="점을 나누는 방법" choices={methods} value={choice}
        onChange={setChoice} />}
      result={trial
        ? <>{method} · 같은 자료에서 {moons.length - wrong}/{moons.length}개 정답, 틀린 점 {wrong}개</>
        : <>점 {moons.length}개를 나누면 각 방법이 고른 색이 배경에 나타나요.</>}
    >
      <Chart viewBox="0.05 0.23 0.9 0.53"
        label={trial ? `두 초승달에 적용한 방법은 ${method}. 틀린 점 ${wrong}개를 빨간 고리로 표시` : '두 초승달 모양으로 엇갈린 초록 원과 파란 마름모'}>
        {trial?.regions ?? <rect width="1" height="1" fill="white" />}
        {moons.map(p => (
          <ClassPoint key={`${p.x}-${p.y}`} {...p} size={0.013}
            error={!!trial?.mistakes.includes(p)} />
        ))}
      </Chart>
      <ClassKey />
    </Activity>
  );
}

const { samples } = getScoreDataset('imbalanced-screening');
const faulty = samples.filter(s => s.actual === 1);
const normal = samples.filter(s => s.actual === 0);

export function Screening() {
  const [score, setScore] = useState(50);
  const threshold = score / 100;
  const counts = computeConfusionMetrics(samples, threshold);
  return (
    <Activity
      controls={<>
        <p>점수가 기준 이상이면 불량으로 골라내요.</p>
        <Slider label="판정 기준" min={5} max={95} step={5} display={`${score}점`} value={score} onChange={setScore} />
        <button type="button" onClick={() => setScore(score === 95 ? 50 : 95)}>
          {score === 95 ? '50점으로 되돌리기' : '95점으로 높이기'}
        </button>
      </>}
      result={<>
        <p>전체 정답 {counts.tp + counts.tn}/{counts.total}개</p>
        <p>찾은 불량품 {counts.tp}/{counts.actualPositive}개 · 놓친 불량품 {counts.fn}/{counts.actualPositive}개</p>
      </>}
    >
      <Chart label={`불량품 ${counts.actualPositive}개 중 ${counts.tp}개를 찾고 정상 제품 ${counts.fp}개를 불량으로 잘못 골랐어요.`}>
        <text x="8" y="18" fontSize="16" fontWeight="600">불량품 {faulty.length}개</text>
        {faulty.map(({ id, prob }, i) => {
          const found = prob >= threshold;
          const color = found ? teal : rust;
          return (
            <g key={id} transform={`translate(${i * 70 + 40} 61)`} textAnchor="middle">
              <rect x="-30" y="-32" width="60" height="59" rx="8" stroke={color} fill={found ? '#d2f3e7' : '#fff2e7'} />
              <text fontSize="16" y="-8">{Math.round(prob * 100)}점</text>
              <text fontSize="15" fontWeight="bold" y="15" fill={color}>{found ? '찾음' : '놓침'}</text>
            </g>
          );
        })}
        <text x="8" y="116" fontSize="16" fontWeight="600">정상 제품 {normal.length}개</text>
        <text x="350" y="116" textAnchor="end" fontSize="15" fill={rust}>× 잘못 고른 {counts.fp}개</text>
        {normal.map(({ id, prob }, i) => (
          <g key={id} transform={`translate(${i % 15 * 23.3 + 17} ${Math.floor(i / 15) * 23 + 136})`}>
            <rect x="-9" y="-9" width="18" height="18" rx="4" stroke={prob >= threshold ? rust : '#8faea5'} fill="white" />
            {prob >= threshold && <path d="M-5 -5L5 5M5 -5L-5 5" stroke={rust} strokeWidth="2.4" />}
          </g>
        ))}
      </Chart>
    </Activity>
  );
}
