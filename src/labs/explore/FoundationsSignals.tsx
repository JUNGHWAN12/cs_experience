import { useState } from 'react';
import { Laptop, Router } from 'lucide-react';
import { DEFAULT_WIRED_WIRELESS_PARAMS, simulateMedium } from '../network-lab/engine';
import { Activity } from './Activity';

const media = [
  { id: 'wifi', label: '와이파이' },
  { id: 'ethernet-utp', label: '유선' },
] as const;
type Medium = typeof media[number]['id'];
type Walls = 0 | 3;

const distance = 15;
const { interference, payloadMb } = DEFAULT_WIRED_WIRELESS_PARAMS;

function measure(medium: Medium, walls: Walls) {
  const simulation = simulateMedium(medium, distance, walls, interference, payloadMb, 42);
  return {
    medium,
    walls,
    loss: simulation.lossRatePct + '%',
    strength: simulation.signalStrengthPct,
  };
}

export function WallExperiment() {
  const [trials, setTrials] = useState(() => [measure('wifi', 0)]);
  const { medium, walls, loss, strength } = trials[trials.length - 1];
  const wireless = medium === 'wifi';

  function record(nextMedium: Medium, nextWalls: Walls) {
    const others = trials.filter(run => run.medium !== nextMedium || run.walls !== nextWalls);
    setTrials([...others, measure(nextMedium, nextWalls)]);
  }

  return (
    <Activity
      controls={<>
        <button type="button" className="primary" onClick={() => record(medium, walls ? 0 : 3)}>
          {walls ? '벽 치우기' : '벽 3개 세우기'}
        </button>
        <button type="button" onClick={() => record(wireless ? 'ethernet-utp' : 'wifi', walls)}>
          {wireless ? '유선으로 바꾸기' : '와이파이로 바꾸기'}
        </button>
      </>}
      result={<>{wireless ? '와이파이' : '유선'} · 벽 {walls}개 · 모의 손실률 {loss}</>}
    >
      <div className="text-center text-sm font-semibold">{distance}m 고정 · {wireless ? '와이파이' : '유선'}</div>
      <div className="flex items-center gap-2 px-2 text-emerald-900" role="img"
        aria-label={`공유기와 노트북 사이 ${distance}m, 벽 ${walls}개`}>
        <Router aria-hidden="true" size={36} />
        <div className="relative flex h-20 flex-1 items-center justify-evenly">
          {Array.from({ length: walls }, (_, i) => (
            <div key={i} className="h-full w-3 rounded-sm border border-slate-500 bg-slate-400 shadow-sm" />
          ))}
          <div className={`absolute w-full border-t-4 border-emerald-900 ${wireless ? 'border-dashed' : ''}`}
            style={{ opacity: strength / 100 }} />
        </div>
        <Laptop aria-hidden="true" size={36} />
      </div>
      <table aria-label="모의 손실률 기록" className="w-full table-fixed rounded-lg bg-white text-center text-sm">
        <thead>
          <tr><th className="py-1">손실률</th><th>벽 0개</th><th>벽 3개</th></tr>
        </thead>
        <tbody>
          {media.map(({ id, label }) => (
            <tr key={id} className="border-t border-slate-200">
              <th scope="row">{label}</th>
              {[0, 3].map(count => (
                <td key={count} className={`py-1 ${
                  id === medium && walls === count ? 'bg-emerald-800 font-bold text-white' : ''
                }`}>
                  {trials.find(run => run.medium === id && run.walls === count)?.loss ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Activity>
  );
}
