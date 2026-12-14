import { useEffect, useId, useMemo, useState } from 'react';
import { useStepPlayer } from '../../../lib/useStepPlayer';
import type { LabRuntimeProps } from '../../types';
import { Choices, controlClass, inRange, tableClass } from '../Controls';
import {
  CLASSIC_MEMORY, parseSizes, place, type FitStrategy, type PartitionMode, type PlacementStep,
} from '../memory-placement';

const strategies: Record<FitStrategy, string> = { first: '최초 적합', best: '최적 적합', worst: '최악 적합' };
const modes: Record<PartitionMode, string> = { variable: '가변 분할', fixed: '고정 분할' };
const descriptions = {
  first: '요청이 들어가는 첫 번째 빈 공간을 고릅니다.',
  best: '요청이 들어가는 빈 공간 중 가장 작은 곳을 고릅니다.',
  worst: '요청이 들어가는 빈 공간 중 가장 큰 곳을 고릅니다.',
};

function validSizes(raw: unknown): raw is number[] {
  return Array.isArray(raw) && inRange(raw.length, 1, 8) && raw.every(n => inRange(n, 1, 9999));
}

function readWorkload(params: LabRuntimeProps['initialParams']) {
  if (validSizes(params?.partitions) && validSizes(params?.requests)) {
    return { partitions: params.partitions, requests: params.requests };
  }
  return { partitions: [...CLASSIC_MEMORY.partitions], requests: [...CLASSIC_MEMORY.requests] };
}

function SizeField({ label, sizes, onChange }: {
  label: string; sizes: number[]; onChange: (sizes: number[]) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => sizes.join(', '));
  const parsed = parseSizes(draft);
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block font-medium">{label} (KB)</label>
      <input
        id={id} className={`${controlClass} w-full`} value={draft}
        aria-invalid={!parsed.ok} aria-describedby={parsed.ok ? undefined : `${id}-error`}
        onChange={event => {
          const raw = event.currentTarget.value;
          setDraft(raw);
          const next = parseSizes(raw);
          if (next.ok) onChange(next.value);
        }}
      />
      {!parsed.ok && <p role="alert" id={`${id}-error`}>{parsed.error} 이전 값을 사용합니다.</p>}
    </div>
  );
}

function MemoryBars({ partitions, steps, mode }: {
  partitions: number[]; steps: PlacementStep[]; mode: PartitionMode;
}) {
  const largest = Math.max(...partitions);
  const rows = partitions.map((size, index) => {
    const segments = steps.filter(s => s.partition === index)
      .map(s => ({ size: s.request, label: `요청 ${s.request}`, used: true }));
    const rest = size - segments.reduce((sum, s) => sum + s.size, 0);
    if (rest > 0) {
      const label = mode === 'fixed' && segments.length ? '내부 단편화' : '빈 공간';
      segments.push({ size: rest, label: `${label} ${rest}`, used: false });
    }
    return { size, segments };
  });
  const labels = rows.map(({ size, segments }, i) =>
    `${i + 1}번 분할 ${size}KB, ${segments.map(s => s.label).join(', ')}`,
  );
  // 작은 조각도 읽을 수 있도록 막대 위에 배치 순서대로 두 칸씩 표기한다.
  let height = 0;
  const bars = rows.map(({ size, segments }, i) => {
    const top = height;
    const barY = top + Math.ceil(segments.length / 2) * 25 + 4;
    height = barY + 34;
    let offset = 0;
    return (
      <g key={i}>
        <text x="0" y={top + 19} fontWeight="600">{i + 1}번 · {size}KB</text>
        {segments.map((segment, j) => {
          const start = offset;
          offset += segment.size;
          return (
            <g key={j}>
              <text x={j % 2 === 0 ? '7.5em' : '14em'} y={top + 19 + Math.floor(j / 2) * 25}
                fill={segment.used ? '#1a4be0' : '#595959'}>
                {segment.label}
              </text>
              <rect
                x={`${100 * start / largest}%`} y={barY} width={`${100 * segment.size / largest}%`} height="18"
                fill={segment.used ? '#1a4be0' : mode === 'fixed' && j > 0 ? '#ccc' : '#fff'}
                stroke={segment.used ? '#fff' : '#595959'} strokeDasharray={segment.used ? undefined : '4 2'}
              />
            </g>
          );
        })}
      </g>
    );
  });
  return (
    <div role="region" aria-label="분할별 메모리 사용량" tabIndex={0} className="overflow-x-auto">
      <svg role="img" aria-label={`메모리 배치 (KB), ${labels.join('. ')}`}
        width="100%" height={height} className="min-w-[23em]">
        {bars}
      </svg>
    </div>
  );
}

export default function MemoryPlacementPreset({
  initialParams, seed, onParamsChange, onSummaryChange, onPlaybackChange,
}: LabRuntimeProps) {
  const [strategy, setStrategy] = useState<FitStrategy>(
    initialParams?.strategy === 'best' || initialParams?.strategy === 'worst' ? initialParams.strategy : 'first',
  );
  const [mode, setMode] = useState<PartitionMode>(initialParams?.mode === 'fixed' ? 'fixed' : 'variable');
  const [{ partitions, requests }, setWorkload] = useState(() => readWorkload(initialParams));
  const results = useMemo(() => (Object.keys(strategies) as FitStrategy[]).map(id => ({
    id, ...place(partitions, requests, id, mode),
  })), [partitions, requests, mode]);
  const result = results.find(row => row.id === strategy)!;
  const {
    currentStep, totalSteps, isPlaying, speedMs, reset,
    onPlayPause, onStepDelta, onSeek, onSpeedChange,
  } = useStepPlayer(requests.length + 1);
  const step = result.steps[currentStep - 1];
  const stepLabel = step
    ? `요청 ${step.request}KB · ${step.partition === null ? '배치 실패' : `${step.partition + 1}번 분할에 배치`}`
    : '배치 전';
  const holes = step?.holesAfter ?? partitions;
  const free = holes.reduce((sum, size) => sum + size, 0);
  const largest = Math.max(0, ...holes);

  useEffect(() => { reset(); }, [result, reset]);
  useEffect(() => {
    onPlaybackChange?.({
      currentStep, totalSteps, isPlaying, speedMs, stepLabel,
      onPlayPause, onStepDelta, onSeek, onSpeedChange,
    });
  }, [onPlaybackChange, currentStep, totalSteps, isPlaying, speedMs, stepLabel,
    onPlayPause, onStepDelta, onSeek, onSpeedChange]);
  useEffect(() => () => onPlaybackChange?.(null), [onPlaybackChange]);

  useEffect(() => {
    const classic = partitions.join() === CLASSIC_MEMORY.partitions.join()
      && requests.join() === CLASSIC_MEMORY.requests.join();
    const workload = classic ? { workload: 'classic' } : { workload: 'custom', partitions, requests };
    onParamsChange({ strategy, mode, ...workload }, seed);
    onSummaryChange({
      labTitle: '운영체제 자원 관리 랩', presetLabel: '메모리 배치 전략과 단편화', seed, reproduceUrl: '',
      params: [
        { label: '배치 전략', value: strategies[strategy] },
        { label: '분할 방식', value: modes[mode] },
        { label: '분할 크기 (KB)', value: partitions.join(', ') },
        { label: '요청 크기 (KB)', value: requests.join(' → ') },
      ],
      metrics: [
        { label: '실패 요청 수', value: String(result.failed.length) },
        { label: '외부 단편화', value: result.externalFragmentation ? '있음' : '없음' },
        { label: '내부 단편화', value: `${result.internalFragmentation}KB` },
      ],
    });
  }, [strategy, mode, partitions, requests, result, seed, onParamsChange, onSummaryChange]);

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-4">
          <Choices label="배치 전략" labels={strategies} value={strategy} onChange={setStrategy} />
          <Choices label="분할 방식" labels={modes} value={mode} onChange={setMode} />
        </div>
        <p className="text-[#595959]">
          {descriptions[strategy]} {mode === 'variable'
            ? '남은 공간은 다음 요청에 쓸 수 있습니다.'
            : '한 분할에는 요청 하나만 들어갑니다. 그 안에 남는 공간이 내부 단편화입니다.'}
        </p>
      </div>

      <div className="space-y-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <SizeField label="분할 크기" sizes={partitions} onChange={next => setWorkload({ partitions: next, requests })} />
          <SizeField label="요청 크기" sizes={requests} onChange={next => setWorkload({ partitions, requests: next })} />
        </div>
        <p className="text-sm text-[#595959]">1~9999 사이의 정수를 쉼표나 공백으로 구분해 1~8개 입력하세요.</p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">메모리 배치 (KB) · {currentStep}/{requests.length}</h2>
          <strong aria-live="polite" className="text-[#1a4be0]">{stepLabel}</strong>
        </div>
        <MemoryBars partitions={partitions} steps={result.steps.slice(0, currentStep)} mode={mode} />
        <p className="rounded-[var(--r-btn)] bg-[var(--p-surface)] p-3">
          {step?.partition === null
            ? free >= step.request
              ? `빈 공간은 총 ${free}KB지만 가장 큰 곳이 ${largest}KB라서 ${step.request}KB를 넣을 수 없습니다. 외부 단편화가 생겼습니다.`
              : `남은 공간이 총 ${free}KB여서 ${step.request}KB를 배치하기에 부족합니다.`
            : `남은 공간 합계 ${free}KB · 가장 큰 빈 공간 ${largest}KB`}
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-[#595959]">{modes[mode]}에서 모든 요청을 처리한 결과입니다. 단위는 KB입니다.</p>
        <div tabIndex={0} role="region" aria-label="전체 요청 처리 결과" className="overflow-x-auto">
          <table className={`${tableClass} min-w-[26em] break-keep`}>
            <caption className="pb-2 text-left font-semibold">전략 3개 비교</caption>
            <thead>
              <tr>
                <th>배치 전략</th><th>실패한 요청</th><th>남은 공간 합계</th>
                <th>가장 큰 빈 공간</th><th>내부 단편화</th>
              </tr>
            </thead>
            <tbody>
              {results.map(row => (
                <tr key={row.id} className={row.id === strategy ? 'bg-[#e9edf7] text-[#1a4be0]' : ''}>
                  <th scope="row">{strategies[row.id]}{row.id === strategy && ' (선택)'}</th>
                  <td>{row.failed.join(', ') || '없음'}</td>
                  <td>{row.holes.reduce((sum, size) => sum + size, 0)}</td>
                  <td>{Math.max(0, ...row.holes)}</td>
                  <td>{row.internalFragmentation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>{strategies[strategy]} · 외부 단편화 {result.externalFragmentation ? '있음' : '없음'}</p>
      </div>
    </>
  );
}
