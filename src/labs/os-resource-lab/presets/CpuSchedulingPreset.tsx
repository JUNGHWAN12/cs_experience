import { useEffect, useMemo, useRef, useState } from 'react';
import { useStepPlayer } from '../../../lib/useStepPlayer';
import type { LabRuntimeProps } from '../../types';
import { Choices, NumberField, controlClass, inRange, tableClass } from '../Controls';
import {
  CLASSIC_PROCS, processStatesAt, scheduleCpu,
  type CpuAlgorithm, type Proc, type ProcState, type Slice,
} from '../engine';

const algorithms: Record<CpuAlgorithm, string> = {
  FCFS: 'FCFS', SJF: 'SJF', PRIORITY: '우선순위', RR: '라운드 로빈 (RR)',
};
const descriptions: Record<CpuAlgorithm, string> = {
  FCFS: '먼저 도착한 작업부터 끝까지 실행합니다.',
  SJF: '준비된 작업 중 실행 시간이 가장 짧은 작업부터 끝까지 실행합니다.',
  PRIORITY: '준비된 작업 중 우선순위 숫자가 가장 작은 작업부터 끝까지 실행합니다.',
  RR: '시간 할당량을 다 쓰고도 작업이 남으면 대기열 맨 뒤로 이동합니다.',
};
const stateLabels: Record<ProcState, string> = {
  new: '도착 전', ready: '준비', running: '실행 중', terminated: '종료',
};
const fields = { arrival: '도착 시각', burst: '실행 시간', priority: '우선순위' };
const fieldKeys = Object.keys(fields) as (keyof typeof fields)[];
const maxProcs = 6;
const maxValue = 99;

function readProcesses(raw: unknown): Proc[] {
  if (!Array.isArray(raw) || !inRange(raw.length, 1, maxProcs)) return [...CLASSIC_PROCS];
  const procs: Proc[] = [];
  for (const p of raw) {
    if (!p || typeof p.id !== 'string' || !/^P[1-6]$/.test(p.id) || procs.some(q => q.id === p.id)
      || !inRange(p.arrival, 0, maxValue) || !inRange(p.burst, 1, maxValue)
      || !inRange(p.priority, 1, maxValue)) return [...CLASSIC_PROCS];
    procs.push({ id: p.id, arrival: p.arrival, burst: p.burst, priority: p.priority });
  }
  return procs;
}

function formatTime(n: number) {
  return String(Number(n.toFixed(2)));
}

function GanttChart({ timeline, time }: { timeline: Slice[]; time: number }) {
  const scroll = useRef<HTMLDivElement>(null);
  const end = timeline[timeline.length - 1].end;
  // 각 구간의 실제 시간 비율을 유지하면서 작업명과 눈금이 겹치지 않게 한다.
  const minWidth = Math.max(...timeline.map(s => {
    const labelWidth = s.procId && end < 100 ? 26 : 42;
    return Math.ceil(labelWidth * end / (s.end - s.start));
  }));
  const x = (t: number) => `${100 * t / end}%`;
  const labels = timeline.map(s => `${s.start}~${s.end} ${s.procId ?? '유휴'}`);

  useEffect(() => {
    const area = scroll.current;
    if (!area) return;
    const cursor = (area.scrollWidth - 40) * time / end + 20;
    if (cursor < area.scrollLeft + 20 || cursor > area.scrollLeft + area.clientWidth - 20) {
      area.scrollLeft = cursor - area.clientWidth / 3;
    }
  }, [time, end]);

  return (
    <div ref={scroll} tabIndex={0} role="region" aria-label="실행 시간축" className="overflow-x-auto px-5">
      <svg
        role="img" aria-label={`간트 차트, ${labels.join(', ')}`}
        width="100%" height="91" className="overflow-visible"
        style={{ minWidth }}
      >
        {timeline.map(({ procId, start, end: stop }, i) => {
          const active = start <= time && time < stop;
          return (
            <g key={start}>
              <title>{labels[i]}</title>
              <rect
                x={x(start)} y="14" width={x(stop - start)} height="42"
                fill={active ? '#1a4be0' : procId ? '#e9edf7' : '#fff'}
                stroke="#595959" strokeDasharray={procId ? undefined : '4 3'}
              />
              <text x={x((start + stop) / 2)} y="41" textAnchor="middle" fill={active ? '#fff' : '#111'}>
                {procId ?? '유휴'}
              </text>
              <text x={x(start)} y="79" textAnchor="middle">{start}</text>
            </g>
          );
        })}
        <text x="100%" y="79" textAnchor="middle">{end}</text>
        <svg x={x(time)} width="1" height="64" overflow="visible">
          <path d="M-7 1 H7 L0 12 Z M0 56 V64" fill="#111" stroke="#111" strokeWidth="2" />
        </svg>
      </svg>
    </div>
  );
}

export default function CpuSchedulingPreset({
  initialParams, seed, onParamsChange, onPlaybackChange, onSummaryChange,
}: LabRuntimeProps) {
  const [algorithm, setAlgorithm] = useState<CpuAlgorithm>(() => {
    const a = initialParams?.algorithm;
    return a === 'SJF' || a === 'PRIORITY' || a === 'RR' ? a : 'FCFS';
  });
  const [quantum, setQuantum] = useState(() =>
    inRange(initialParams?.quantum, 1, maxValue) ? initialParams.quantum : 4,
  );
  const [procs, setProcs] = useState(() => readProcesses(initialParams?.procs));
  const result = useMemo(() => scheduleCpu(procs, algorithm, quantum), [procs, algorithm, quantum]);
  const { timeline, perProcess, avgWaiting, avgTurnaround } = result;
  const end = timeline[timeline.length - 1].end;
  const {
    currentStep: time, totalSteps, isPlaying, speedMs, reset,
    onPlayPause, onStepDelta, onSeek, onSpeedChange,
  } = useStepPlayer(end + 1);
  const states = processStatesAt(procs, result, time);
  const running = timeline.find(s => s.start <= time && time < s.end)?.procId;
  const status = time === end ? '모든 작업 종료' : running ? `${running} 실행 중` : 'CPU 유휴';

  useEffect(() => { reset(); }, [result, reset]);
  useEffect(() => {
    onPlaybackChange?.({
      currentStep: time, totalSteps, isPlaying, speedMs, stepLabel: `시각 ${time} · ${status}`,
      onPlayPause, onStepDelta, onSeek, onSpeedChange,
    });
  }, [onPlaybackChange, time, totalSteps, isPlaying, speedMs, status, onPlayPause, onStepDelta, onSeek, onSpeedChange]);
  useEffect(() => () => onPlaybackChange?.(null), [onPlaybackChange]);

  useEffect(() => {
    const classic = procs.length === CLASSIC_PROCS.length && procs.every((p, i) =>
      p.id === CLASSIC_PROCS[i].id && fieldKeys.every(key => p[key] === CLASSIC_PROCS[i][key]),
    );
    const workload = classic ? { workload: 'classic' } : { workload: 'custom', procs };
    onParamsChange({ algorithm, quantum, ...workload }, seed);
    onSummaryChange({
      labTitle: '운영체제 자원 관리 랩', presetLabel: 'CPU 스케줄링', seed, reproduceUrl: '',
      params: [
        { label: '알고리즘', value: algorithms[algorithm] },
        ...(algorithm === 'RR' ? [{ label: '시간 할당량', value: String(quantum) }] : []),
        { label: '프로세스 (도착·실행·우선순위)', value: procs.map(p => `${p.id}(${p.arrival}·${p.burst}·${p.priority})`).join(', ') },
      ],
      metrics: [
        { label: '평균 대기 시간', value: formatTime(avgWaiting) },
        { label: '평균 반환 시간', value: formatTime(avgTurnaround) },
      ],
    });
  }, [algorithm, quantum, procs, seed, avgWaiting, avgTurnaround, onParamsChange, onSummaryChange]);

  function addProcess() {
    const id = Array.from({ length: maxProcs }, (_, i) => `P${i + 1}`).find(id => !procs.some(p => p.id === id));
    if (id) setProcs([...procs, { id, arrival: 0, burst: 3, priority: 1 }]);
  }

  return (
    <>
      <div className="space-y-2">
        <Choices label="알고리즘" labels={algorithms} value={algorithm} onChange={setAlgorithm} />
        <p className="text-[#595959]">{descriptions[algorithm]}</p>
        {algorithm === 'RR' && (
          <label className="flex flex-wrap items-center gap-2">
            시간 할당량
            <NumberField label="시간 할당량" value={quantum} min={1} max={maxValue} onChange={setQuantum} />
          </label>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">프로세스 설정 · {procs.length}/{maxProcs}</h2>
          <button type="button" className={`${controlClass} disabled:opacity-50`} onClick={addProcess} disabled={procs.length >= maxProcs}>
            프로세스 추가
          </button>
        </div>
        <div className="overflow-x-auto p-1">
          <table
            aria-label="프로세스 설정"
            className={`${tableClass} min-w-[270px] break-keep [&_td]:py-1.5 max-sm:table-fixed max-sm:[&_input]:w-full max-sm:[&_input]:px-1`}
          >
            <thead>
              <tr>
                <th className="max-sm:w-10">작업</th>
                {fieldKeys.map(key => <th key={key}>{fields[key]}</th>)}
                <th className="max-sm:w-[52px]">삭제</th>
              </tr>
            </thead>
            <tbody>
              {procs.map(p => (
                <tr key={p.id}>
                  <th scope="row">{p.id}</th>
                  {fieldKeys.map(key => (
                    <td key={key}>
                      <NumberField
                        label={`${p.id} ${fields[key]}`} value={p[key]}
                        min={key === 'arrival' ? 0 : 1} max={maxValue}
                        onChange={n => setProcs(procs.map(q => q.id === p.id ? { ...q, [key]: n } : q))}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button" aria-label={`${p.id} 삭제`} disabled={procs.length === 1}
                      className={`${controlClass} disabled:opacity-50`}
                      onClick={() => setProcs(procs.filter(q => q.id !== p.id))}
                    >−</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-[#595959]">조건이 같으면 먼저 도착한 작업부터, 도착 시각도 같으면 작업 번호순으로 실행합니다.</p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">간트 차트</h2>
          <span className="font-medium text-[#1a4be0]">시각 {time} · {status}</span>
        </div>
        <GanttChart timeline={timeline} time={time} />
        <table className={`${tableClass} break-keep`} aria-label="프로세스 상태와 실행 결과">
          <thead>
            <tr><th>작업</th><th>현재 상태</th><th>종료 시각</th><th>대기 시간</th><th>반환 시간</th></tr>
          </thead>
          <tbody>
            {perProcess.map(p => (
              <tr key={p.id}>
                <th scope="row">{p.id}</th>
                <td className={states[p.id] === 'running' ? 'font-semibold text-[#1a4be0]' : ''}>{stateLabels[states[p.id]]}</td>
                <td>{p.completion}</td><td>{p.waiting}</td><td>{p.turnaround}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className={tableClass} aria-label="평균 시간">
          <thead><tr><th>평균 대기 시간</th><th>평균 반환 시간</th></tr></thead>
          <tbody className="text-xl font-semibold text-[#1a4be0]">
            <tr><td>{formatTime(avgWaiting)}</td><td>{formatTime(avgTurnaround)}</td></tr>
          </tbody>
        </table>
        <p className="text-sm text-[#595959]">반환 시간 = 종료 시각 − 도착 시각 · 대기 시간 = 반환 시간 − 실행 시간</p>
      </div>
    </>
  );
}
