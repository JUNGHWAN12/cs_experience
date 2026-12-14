import { useEffect, useState } from 'react';
import type { LabRuntimeProps } from '../../types';
import { Choices, NumberField, inRange, tableClass } from '../Controls';
import { CLASSIC_DISK, scheduleDisk, type DiskAlgorithm } from '../engine';

const algorithms: Record<DiskAlgorithm, string> = {
  FCFS: 'FCFS', SSTF: 'SSTF', SCAN: 'SCAN', 'C-SCAN': 'C-SCAN',
};
const descriptions: Record<DiskAlgorithm, string> = {
  FCFS: '요청이 들어온 순서대로 헤드를 이동합니다.',
  SSTF: '현재 위치에서 가장 가까운 요청으로 이동합니다. 거리가 같으면 작은 번호를 먼저 찾습니다.',
  SCAN: '한 방향으로 요청을 처리하다가 디스크 끝에서 방향을 바꿉니다.',
  'C-SCAN': '한쪽 끝에서 반대쪽 끝으로 돌아간 뒤 같은 방향으로 요청을 처리합니다. 돌아가는 거리도 포함합니다.',
};
const directions = { up: '큰 번호 쪽', down: '작은 번호 쪽' };
const { requests, maxCylinder } = CLASSIC_DISK;

function HeadPath({ path }: { path: number[] }) {
  const x = (cylinder: number) => 54 + cylinder / maxCylinder * 286;
  const y = (i: number) => 52 + i * 30;
  const height = y(path.length) - 10;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="실린더별 이동 순서">
      <svg
        role="img" aria-label={`헤드 이동 경로, ${path.join(' → ')}`}
        viewBox={`0 0 360 ${height}`} className="mx-auto w-full min-w-[290px] max-w-[460px] text-base"
      >
        <text x="4" y="22" fill="#595959">순서</text>
        {[0, 50, 100, 150, maxCylinder].map(n => (
          <g key={n}>
            <text x={x(n)} y="22" textAnchor="middle" fill="#595959">{n}</text>
            <line x1={x(n)} x2={x(n)} y1="32" y2={height} stroke="#999" strokeDasharray="3 4" />
          </g>
        ))}
        <polyline
          fill="none" stroke="#1a4be0" strokeWidth="3" strokeLinejoin="round"
          points={path.map((n, i) => `${x(n)},${y(i)}`).join(' ')}
        />
        {path.map((n, i) => (
          <g key={i}>
            <text x="20" y={y(i) + 5} textAnchor="middle" fill="#595959">{i === 0 ? '출발' : i}</text>
            <circle cx={x(n)} cy={y(i)} r="5" stroke="#1a4be0" strokeWidth="2" fill={i === 0 ? '#111' : '#fff'} />
            <text
              x={x(n) + (n < 100 ? 11 : -11)} y={y(i) + 5} textAnchor={n < 100 ? 'start' : 'end'}
              stroke="#fff" strokeWidth="5" paintOrder="stroke" fontWeight="600"
            >
              {n}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function DiskSchedulingPreset({
  initialParams, seed, onParamsChange, onSummaryChange,
}: LabRuntimeProps) {
  const [algorithm, setAlgorithm] = useState<DiskAlgorithm>(() => {
    const a = initialParams?.algorithm;
    return a === 'SSTF' || a === 'SCAN' || a === 'C-SCAN' ? a : 'FCFS';
  });
  const [head, setHead] = useState(() =>
    inRange(initialParams?.head, 0, maxCylinder) ? initialParams.head : CLASSIC_DISK.head,
  );
  const [direction, setDirection] = useState<keyof typeof directions>(
    initialParams?.direction === 'down' ? 'down' : 'up',
  );
  const results = (Object.keys(algorithms) as DiskAlgorithm[]).map(id => ({
    id, ...scheduleDisk([...requests], head, id, { direction, maxCylinder }),
  }));
  const { path, totalMovement } = results.find(row => row.id === algorithm)!;

  useEffect(() => {
    onParamsChange({ algorithm, head, direction, workload: 'classic' }, seed);
    onSummaryChange({
      labTitle: '운영체제 자원 관리 랩', presetLabel: '디스크 스케줄링', seed, reproduceUrl: '',
      params: [
        { label: '알고리즘', value: algorithm },
        { label: '헤드 시작 위치', value: String(head) },
        { label: '탐색 방향 (SCAN·C-SCAN)', value: directions[direction] },
        { label: '요청 순서', value: requests.join(' → ') },
      ],
      metrics: [{ label: '총 이동 거리', value: String(totalMovement) }],
    });
  }, [algorithm, head, direction, seed, totalMovement, onParamsChange, onSummaryChange]);

  return (
    <>
      <div className="space-y-2">
        <Choices label="알고리즘" labels={algorithms} value={algorithm} onChange={setAlgorithm} />
        <p className="text-[#595959]">{descriptions[algorithm]}</p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="space-y-2">
          <span className="block">헤드 시작 위치 (0~{maxCylinder})</span>
          <NumberField label="헤드 시작 위치" value={head} min={0} max={maxCylinder} onChange={setHead} />
        </label>
        <div className="space-y-2">
          <p>탐색 방향 (SCAN·C-SCAN)</p>
          <Choices label="탐색 방향" labels={directions} value={direction} onChange={setDirection} />
        </div>
      </div>

      <div className="space-y-3">
        <p className="rounded-[var(--r-btn)] bg-[var(--p-surface)] p-3">
          <strong className="mr-3">요청 순서</strong>{requests.join(' → ')}
        </p>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{algorithm} 헤드 이동 경로</h2>
          <p aria-live="polite">총 이동 거리 <strong className="text-xl text-[#1a4be0]">{totalMovement}</strong></p>
        </div>
        <p className="text-sm text-[#595959]">가로축은 실린더 번호입니다. 위에서 아래로 이동 순서를 따라가세요.</p>
        <HeadPath path={path} />
      </div>

      <table className={tableClass}>
        <caption className="pb-2 text-left font-semibold">알고리즘 4개 한눈에 비교</caption>
        <thead><tr><th>알고리즘</th><th>총 이동 거리</th></tr></thead>
        <tbody>
          {results.map(row => (
            <tr key={row.id} className={row.id === algorithm ? 'bg-[#e9edf7] text-[#1a4be0]' : ''}>
              <th scope="row">{row.id}{row.id === algorithm && ' (선택)'}</th>
              <td>{row.totalMovement}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
