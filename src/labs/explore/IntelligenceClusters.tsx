import { useState } from 'react';
import {
  distance2D,
  getClusteringDataset,
  runDbscan,
  traceKMeans,
  type Point2D,
} from '../clustering-lab/engine';
import { Activity } from './Activity';
import { blue, Chart, rust, Slider, teal } from './IntelligenceCharts';

const colors = [teal, blue, '#7e3492'];
const symbols = ['●', '◆', '▲'];
const blobs = getClusteringDataset('three-blobs').points;
const moons = getClusteringDataset('two-moons').points;
const x = (p: Point2D) => 340 * p.x;
const y = (p: Point2D) => 340 * (0.9 - p.y);

export function Centers() {
  // Start just after assignment. Each click moves all centers, then checks membership again.
  const [rounds] = useState(() => traceKMeans(blobs, 3, 'euclidean', 23).filter(s => s.phase === 'assign'));
  const [round, setRound] = useState(0);
  const current = rounds[round];
  const previous = rounds[round - 1];
  const changed = current.assignments.map((group, i) => previous && previous.assignments[i] !== group);
  const count = changed.filter(Boolean).length;
  const done = round === rounds.length - 1;

  return (
    <Activity
      controls={<>
        <button type="button" className="primary" disabled={done} onClick={() => setRound(round + 1)}>
          중심 한 번 옮기기
        </button>
        <p className="flex flex-wrap gap-x-4">
          {current.clusterSizes.map((size, i) =>
            <b key={i} style={{ color: colors[i] }}>{symbols[i]} {size}개</b>)}
        </p>
      </>}
      result={previous
        ? <>{round}회 이동 · 소속이 바뀐 점 {count}개{done && ' · 이제 모두 제자리에 있어요.'}</>
        : <>점 {blobs.length}개가 각각 가장 가까운 중심을 따라 모였어요.</>}
    >
      <Chart viewBox="0 0 340 274"
        label={`세 모둠의 점 개수는 ${current.clusterSizes.join(', ')}개. ${round}회 이동 후 소속이 바뀐 점 ${count}개`}>
        {current.centroids.map((p, i) => {
          const from = previous?.centroids[i];
          return from && (
            <g key={i} stroke={colors[i]} strokeWidth="2.5" fill="none">
              <circle cx={x(from)} cy={y(from)} r="10" strokeDasharray="4 3" />
              <line x1={x(from)} y1={y(from)} x2={x(p)} y2={y(p)} strokeDasharray="5 4" />
            </g>
          );
        })}
        {blobs.map((p, i) => {
          const group = current.assignments[i];
          return (
            <g key={p.id} transform={`translate(${x(p)} ${y(p)})`} fill={colors[group]} stroke="white">
              {changed[i] && <circle r="9" fill="white" stroke={rust} strokeWidth="2.5" />}
              {group === 0 && <circle r="5.8" />}
              {group === 1 && <path d="M0 -7 7 0 0 7 -7 0Z" />}
              {group === 2 && <path d="M0 -7 7 6 -7 6Z" />}
            </g>
          );
        })}
        {current.centroids.map((p, i) => (
          <g key={i} transform={`translate(${x(p)} ${y(p)})`} strokeLinecap="round">
            <path d="M-9 0H9M0 -9V9" stroke="white" strokeWidth="9" />
            <path d="M-9 0H9M0 -9V9" stroke={colors[i]} strokeWidth="5" />
          </g>
        ))}
      </Chart>
      <p className="text-center text-sm">✚ 중심　┄ 이동한 길　<span style={{ color: rust }}>◎ 소속이 바뀐 점</span></p>
    </Activity>
  );
}

const focusIndex = moons.findIndex(point => point.id === 'C16');
const focus = moons[focusIndex];
const maxRadius = 26;

export function Neighbors() {
  const [radius, setRadius] = useState(8);
  const eps = radius / 100;
  const { labels, pointTypes, neighborCounts, clusterCount } = runDbscan(moons, eps, 4);
  const membership = { noise: '혼자', border: '무리의 가장자리', core: '무리의 핵심점' }[pointTypes[focusIndex]];
  const neighbors = neighborCounts[focusIndex] - 1;
  const summary = `이웃 ${neighbors}개 · ${membership} · 전체 무리 ${clusterCount}개`;

  return (
    <Activity
      controls={<>
        <button type="button" className="primary" disabled={radius === maxRadius} onClick={() => setRadius(Math.min(radius + 2, maxRadius))}>
          반경 넓히기
        </button>
        <Slider label="원의 반경" value={radius} min={8} max={maxRadius} display={eps.toFixed(2)} onChange={setRadius} />
        <p>자기 자신을 포함해 원 안에 점이 4개 이상이면 핵심점이에요. 가까운 핵심점의 원에 들어가는지도 보세요.</p>
      </>}
      result={summary}
    >
      <Chart viewBox="0 -4 340 277" label={`빨간 점에서 반경 ${eps.toFixed(2)} 안의 ${summary}`}>
        <circle cx={x(focus)} cy={y(focus)} r={340 * eps} fill="#ffe4c5"
          fillOpacity=".65" stroke={rust} strokeDasharray="4 3" strokeWidth="2" />
        {moons.map((point, i) => {
          const close = distance2D(focus, point, 'euclidean') <= eps + 1e-12;
          const isFocus = i === focusIndex;
          return (
            <g key={point.id} transform={`translate(${x(point)} ${y(point)})`}>
              {close && <circle r={isFocus ? 10 : 8} fill="white" stroke={isFocus ? rust : '#263a45'} strokeWidth="2" />}
              <circle r={isFocus ? 6 : 5.5} stroke="white"
                fill={isFocus ? rust : labels[i] < 0 ? '#849494' : colors[labels[i] % colors.length]} />
            </g>
          );
        })}
      </Chart>
      <p className="text-center text-sm">
        <span style={{ color: rust }}>◉ 고른 점</span>　◎ 이웃　회색은 무리 밖
      </p>
    </Activity>
  );
}
