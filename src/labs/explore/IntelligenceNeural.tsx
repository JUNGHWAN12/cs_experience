import { useState } from 'react';
import {
  CNN_GRID_SIZE,
  CNN_KERNELS,
  LOGIC_GATES,
  computeFeatureMap,
  predictSinglePerceptron,
} from '../neural-net-lab/engine';
import { Activity, Options } from './Activity';
import { Chart, ClassKey, ClassPoint, LineRegions, Slider } from './IntelligenceCharts';

export function FourPoints() {
  const [layout, setLayout] = useState('side');
  const [angle, setAngle] = useState(0);
  const [position, setPosition] = useState(0);
  const radians = angle * Math.PI / 180;
  const w1 = Number(Math.cos(radians).toFixed(8));
  const w2 = Number(Math.sin(radians).toFixed(8));
  const bias = -(w1 + w2) / 2 - position / 100;
  const points = LOGIC_GATES.XOR.samples.map(({ x1, x2, target }) => {
    const label = layout === 'side' ? x1 : target;
    const prediction = predictSinglePerceptron(x1, x2, w1, w2, bias);
    return { x: x1, y: x2, label, error: prediction.stepOut !== label };
  });
  const errors = points.filter(p => p.error).length;
  return (
    <Activity
      controls={<>
        <Options label="네 점의 색 배치" value={layout} onChange={setLayout}
          choices={[{ value: 'side', label: '한쪽에 모으기' }, { value: 'xor', label: '대각선 배치' }]} />
        <Slider label="선의 위치" min={-65} max={65} step={5} value={position}
          display={position === 0 ? '가운데' : String(position)} onChange={setPosition} />
        <Slider label="선의 기울기" min={-180} max={180} step={15} value={angle}
          display={`세로 기준 ${angle}°`} onChange={setAngle} />
      </>}
      result={<>틀린 점 {errors}개 · 점과 배경의 색을 비교해 보세요.</>}
    >
      <Chart viewBox="-0.42 -0.29 1.84 1.58"
        label={`${layout === 'side' ? '한쪽에 모은' : '대각선으로 놓은'} 두 색의 점 네 개. 틀린 점 ${errors}개`}>
        <LineRegions w1={w1} w2={w2} bias={bias} />
        {points.map(p => <ClassPoint key={`${p.x}-${p.y}`} {...p} size={0.085} />)}
      </Chart>
      <ClassKey />
    </Activity>
  );
}

type Direction = 'horizontal' | 'vertical';
const pixels = Array.from({ length: CNN_GRID_SIZE ** 2 }, (_, i) => {
  const row = Math.floor(i / CNN_GRID_SIZE);
  const col = i % CNN_GRID_SIZE;
  const last = CNN_GRID_SIZE - 1;
  return row > 0 && row < last && col > 0 && col < last ? 1 : 0;
});

export function LineFilter() {
  const [direction, setDirection] = useState<Direction>('horizontal');
  const horizontal = direction === 'horizontal';
  const filter = CNN_KERNELS[direction];
  const map = computeFeatureMap(pixels, filter.weights, filter.divisor, false);
  // Each valid 3×3 window contributes to its center pixel on the original 6×6 grid.
  const strongest = map.steps.filter(s => Math.abs(s.normalized) === map.maxAbsVal);
  const hits = new Set(strongest.map(s => (s.outRow + 1) * CNN_GRID_SIZE + s.outCol + 1));
  const positions = new Set(strongest.map(s => horizontal ? s.outRow : s.outCol));
  const where = [...positions].map(i => `${i + 2}${horizontal ? '행' : '열'}`).join('과 ');

  return (
    <Activity
      controls={<>
        <Options<Direction> value={direction} label="찾을 선" onChange={setDirection} choices={[
          { value: 'horizontal', label: '가로선 찾기' }, { value: 'vertical', label: '세로선 찾기' },
        ]} />
        <p>주황색은 {horizontal ? '위아래' : '좌우'}로 밝기가 가장 많이 달라지는 곳이에요.</p>
      </>}
      result={<>{where}에서 {hits.size}칸이 가장 강하게 반응했어요.</>}
    >
      <Chart viewBox="0 0 370 198" label={`정사각형. ${filter.shortLabel}에 강하게 반응한 ${where}의 ${hits.size}칸을 원본에 표시`}>
        {['원본', '반응한 칸'].map((caption, index) => (
          <g key={caption} transform={`translate(${index ? 207 : 7} 4)`}>
            {pixels.map((value, i) => (
              <g key={i} transform={`translate(${(i % CNN_GRID_SIZE) * 26} ${Math.floor(i / CNN_GRID_SIZE) * 26})`}>
                <rect width="25" height="25" rx="3" stroke="#9bb4b3" fill={value ? '#1e445a' : 'white'} />
                {index === 1 && hits.has(i) &&
                  <circle cx="12.5" cy="12.5" r="8.7" fill="#ff963e" stroke="#823407" strokeWidth="1.5" />}
              </g>
            ))}
            <text x="78" y="184" fontSize="16" textAnchor="middle">{caption}</text>
          </g>
        ))}
        <path d="M174 82H196L187 73M196 82L187 91" fill="none" stroke="#52716e" strokeWidth="3" />
      </Chart>
    </Activity>
  );
}
