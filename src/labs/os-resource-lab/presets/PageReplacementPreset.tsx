import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useStepPlayer } from '../../../lib/useStepPlayer';
import type { LabRuntimeProps } from '../../types';
import { Choices, controlClass, inRange, tableClass } from '../Controls';
import {
  BELADY_REFS, CLASSIC_REFS, parseReferenceString, simulatePaging, type PageStep, type ReplacementAlgorithm,
} from '../page-replacement';

const algorithms: Record<ReplacementAlgorithm, string> = { FIFO: 'FIFO', LRU: 'LRU', OPT: 'OPT' };
const algorithmIds = Object.keys(algorithms) as ReplacementAlgorithm[];
const descriptions: Record<ReplacementAlgorithm, string> = {
  FIFO: '가장 먼저 들어온 페이지를 내보냅니다.',
  LRU: '마지막으로 사용한 지 가장 오래된 페이지를 내보냅니다.',
  OPT: '앞으로 가장 늦게 다시 쓸 페이지를 내보냅니다. 다시 쓰지 않을 페이지가 여럿이면 먼저 들어온 것부터 내보냅니다.',
};
const workloads = { classic: '기본', belady: '벨레이디 예제', custom: '직접 입력' };
type Workload = keyof typeof workloads;
const frameCounts = [1, 2, 3, 4, 5, 6, 7];
const selected = 'bg-[#e9edf7] font-semibold text-[#1a4be0]';

function readReferences(params: LabRuntimeProps['initialParams']): {
  workload: Workload; refs: readonly number[]; error?: string;
} {
  if (params?.workload === 'belady') return { workload: 'belady', refs: BELADY_REFS };
  if (params?.workload === 'custom') {
    const refs = params.refs;
    if (Array.isArray(refs) && inRange(refs.length, 1, 30) && refs.every(page => inRange(page, 0, 9))) {
      return { workload: 'custom', refs };
    }
    return { workload: 'classic', refs: CLASSIC_REFS, error: '링크의 참조열이 올바르지 않아 기본 참조열을 불러왔습니다.' };
  }
  return { workload: 'classic', refs: CLASSIC_REFS };
}

function FrameStrip({ step }: { step: PageStep }) {
  const labels = step.frames.map(page => page ?? '빈칸');
  return (
    <div role="img" aria-label={`현재 프레임, ${labels.join(', ')}`} className="flex flex-wrap gap-y-1">
      {labels.map((page, i) => {
        const active = page === step.page;
        return (
          <svg key={i} viewBox="0 0 76 74" width="4.75em" textAnchor="middle">
            <text x="38" y="18" fontSize="15" fill="#595959">프레임 {i + 1}</text>
            <rect x="3" y="26" width="70" height="44" rx="6" stroke={active ? '#1a4be0' : '#767676'}
              strokeDasharray={page === '빈칸' ? '4 3' : undefined} fill={active ? '#1a4be0' : '#fff'} />
            <text x="38" y="55" fontSize="19" fill={active ? '#fff' : '#111'}>{active && '▶ '}{page}</text>
          </svg>
        );
      })}
    </div>
  );
}

function StepTable({ steps, current }: { steps: PageStep[]; current: number }) {
  const scroll = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLTableCellElement>(null);
  const firstColumn = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    const area = scroll.current;
    const cell = cursor.current;
    if (!area || !cell) return;
    const left = cell.offsetLeft - area.scrollLeft;
    if (left < (firstColumn.current?.offsetWidth ?? 0) || left + cell.offsetWidth > area.clientWidth) {
      area.scrollLeft = cell.offsetLeft - area.clientWidth / 2;
    }
  }, [current, steps]);

  const heading = 'sticky left-0 bg-[var(--p-surface)]';
  return (
    <div ref={scroll} role="region" aria-label="단계 표 가로 스크롤" tabIndex={0}
      className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-[#1a4be0]">
      <table aria-label="참조 순서별 프레임 상태" className={`${tableClass} whitespace-nowrap`}>
        <thead>
          <tr>
            <th scope="col" ref={firstColumn} className={heading}>순서</th>
            {steps.map((_, i) => (
              <th key={i} scope="col" ref={i === current ? cursor : null}
                aria-current={i === current ? 'step' : undefined}
                className={`min-w-[3em] ${i === current ? 'bg-[#1a4be0] text-white' : ''}`}>
                {i === current && '▼ '}{i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={heading}>참조</th>
            {steps.map((step, i) => <td key={i} className={i === current ? selected : ''}>{step.page}</td>)}
          </tr>
          {steps[0].frames.map((_, row) => (
            <tr key={row}>
              <th scope="row" className={heading}>프레임 {row + 1}</th>
              {steps.map((step, i) => (
                <td key={i} className={i === current ? selected : ''}>{step.frames[row] ?? '–'}</td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className={heading}>결과</th>
            {steps.map((step, i) => (
              <td key={i} className={i === current ? selected : ''}>
                <span className={step.fault ? 'font-semibold' : ''}>{step.fault ? '부재' : '적중'}</span>
                {step.evicted !== null && <span className="block text-sm">교체: {step.evicted}</span>}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function FaultComparison({ refs, frames, algorithm }: {
  refs: readonly number[]; frames: number; algorithm: ReplacementAlgorithm;
}) {
  const counts = useMemo(() => frameCounts.map(n =>
    algorithmIds.map(id => simulatePaging([...refs], n, id).faults),
  ), [refs]);

  return (
    <table className={`${tableClass} table-fixed break-keep`}>
      <caption className="pb-2 text-left font-semibold">프레임 수 1~7별 부재 횟수</caption>
      <thead>
        <tr>
          <th scope="col">프레임 수</th>
          {algorithmIds.map(id => <th key={id} scope="col">{id}</th>)}
        </tr>
      </thead>
      <tbody>
        {counts.map((row, i) => (
          <tr key={i}>
            <th scope="row">{i + 1}</th>
            {row.map((count, j) => {
              const active = frames === i + 1 && algorithm === algorithmIds[j];
              const anomaly = i > 0 && count > counts[i - 1][j];
              return (
                <td key={j} className={active ? selected : ''}>
                  {active && <><span aria-hidden="true">✓ </span><span className="sr-only">선택한 조건 </span></>}{count}
                  {anomaly && <strong className="block [word-break:normal] text-sm text-[#1a4be0]">벨레이디의 모순</strong>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function PageReplacementPreset({
  initialParams, seed, onParamsChange, onSummaryChange, onPlaybackChange,
}: LabRuntimeProps) {
  const [algorithm, setAlgorithm] = useState<ReplacementAlgorithm>(() => {
    const a = initialParams?.algorithm;
    return a === 'LRU' || a === 'OPT' ? a : 'FIFO';
  });
  const [frames, setFrames] = useState(() => inRange(initialParams?.frames, 1, 7) ? initialParams.frames : 3);
  const [{ workload, refs, error }, setReferences] = useState(() => readReferences(initialParams));
  const [draft, setDraft] = useState(() => refs.join(' '));
  const errorId = useId();
  const { steps, faults, hits } = useMemo(() => simulatePaging([...refs], frames, algorithm), [refs, frames, algorithm]);
  const rate = `${Number((100 * faults / steps.length).toFixed(2))}%`;
  const {
    currentStep, totalSteps, isPlaying, speedMs, reset, onPlayPause, onStepDelta, onSeek, onSpeedChange,
  } = useStepPlayer(steps.length);
  const step = steps[currentStep];
  const stepLabel = `${currentStep + 1}번째 참조 · 페이지 ${step.page} · ${step.fault ? '부재' : '적중'}`
    + (step.evicted !== null ? ` · 교체: ${step.evicted}` : '');

  useEffect(() => { reset(); }, [steps, reset]);
  useEffect(() => {
    onPlaybackChange?.({
      currentStep, totalSteps, isPlaying, speedMs, stepLabel, onPlayPause, onStepDelta, onSeek, onSpeedChange,
    });
  }, [onPlaybackChange, currentStep, totalSteps, isPlaying, speedMs, stepLabel, onPlayPause, onStepDelta, onSeek, onSpeedChange]);
  useEffect(() => () => onPlaybackChange?.(null), [onPlaybackChange]);

  useEffect(() => {
    onParamsChange({ algorithm, frames, workload, ...(workload === 'custom' ? { refs } : {}) }, seed);
    onSummaryChange({
      labTitle: '운영체제 자원 관리 랩', presetLabel: '페이지 교체 알고리즘', seed, reproduceUrl: '',
      params: [
        { label: '알고리즘', value: algorithm },
        { label: '프레임 수', value: String(frames) },
        { label: '참조열', value: refs.join(' ') },
      ],
      metrics: [
        { label: '페이지 부재 수', value: String(faults) },
        { label: '적중 수', value: String(hits) },
        { label: '부재율', value: rate },
      ],
    });
  }, [algorithm, frames, workload, refs, seed, faults, hits, rate, onParamsChange, onSummaryChange]);

  function changeWorkload(next: Workload) {
    if (next === 'custom') {
      setDraft(refs.join(' '));
      setReferences({ workload: next, refs });
    } else {
      setReferences(readReferences({ workload: next }));
    }
  }

  function editReferences(value: string) {
    setDraft(value);
    const parsed = parseReferenceString(value);
    setReferences(parsed.ok
      ? { workload, refs: parsed.value }
      : { workload, refs, error: `${parsed.error} 마지막으로 입력한 올바른 참조열의 결과를 표시합니다.` });
  }

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <Choices label="알고리즘" labels={algorithms} value={algorithm} onChange={setAlgorithm} />
          <label className="flex items-center gap-2">
            프레임 수
            <select className={controlClass} value={frames} onChange={event => {
              const n = Number(event.currentTarget.value);
              if (inRange(n, 1, 7)) setFrames(n);
            }}>
              {frameCounts.map(n => <option key={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <p className="text-[#595959]">{descriptions[algorithm]}</p>
      </div>

      <div className="space-y-2">
        <h2 className="font-semibold">참조열</h2>
        <Choices label="참조열" labels={workloads} value={workload} onChange={changeWorkload} />
        {workload === 'custom' ? (
          <label className="block space-y-1">
            <span className="block text-[#595959]">0~9 사이의 페이지 번호를 공백으로 구분해 1~30개 입력하세요.</span>
            <input aria-label="참조열 직접 입력" className={`${controlClass} w-full`} value={draft}
              aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
              onChange={event => editReferences(event.currentTarget.value)} />
          </label>
        ) : (
          <p className="rounded-[var(--r-btn)] bg-[var(--p-surface)] p-3">{refs.join(' → ')}</p>
        )}
        {error && <p id={errorId} role="alert" className="font-medium">{error}</p>}
      </div>

      <div className="space-y-3">
        <h2 className="font-semibold">{algorithm} 페이지 교체 과정</h2>
        <p className="text-[#595959]">요구 페이징에서는 페이지가 처음 참조될 때 적재되어 빈 프레임에서도 부재가 생깁니다.</p>
        <p aria-live="polite" className="font-semibold text-[#1a4be0]">{stepLabel}</p>
        <FrameStrip step={step} />
        <StepTable steps={steps} current={currentStep} />
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <strong>전체 {steps.length}회 참조</strong>
          <span>페이지 부재 {faults}회</span><span>적중 {hits}회</span><span>부재율 {rate}</span>
        </p>
      </div>

      <div className="space-y-2">
        <FaultComparison refs={refs} frames={frames} algorithm={algorithm} />
        <p className="text-sm text-[#595959]">✓는 선택한 조건입니다. 프레임을 하나 늘렸을 때 부재 횟수가 늘어나는지 비교해 보세요.</p>
      </div>
    </>
  );
}
