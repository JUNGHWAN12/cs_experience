import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  LAB_TITLE,
  MAX_CAPACITY,
  MAX_EXPR_LENGTH,
  MIN_CAPACITY,
  PRINT_JOBS,
  STACK_QUEUE_PRESET_LABEL,
  circularQueueDequeue,
  circularQueueEnqueue,
  clampInt,
  createCircularQueue,
  createCircularQueueDemo,
  createDeque,
  createLinearQueue,
  createLinearQueueDemo,
  createMinPriorityQueue,
  createStack,
  dequePopBack,
  dequePopFront,
  dequePushBack,
  dequePushFront,
  formatNumber,
  linearQueueCompact,
  linearQueueDequeue,
  linearQueueEnqueue,
  minPqDequeueMin,
  minPqEnqueue,
  parseStackQueueParams,
  stackPeek,
  stackPop,
  stackPush,
  traceBracketCheck,
  traceInfixToPostfix,
  tracePrintQueue,
  type AppMode,
  type CircularQueueState,
  type DequeState,
  type LinearQueueState,
  type MinPriorityQueueState,
  type StackQueueParams,
  type StackState,
  type StructureKind,
} from '../engine';

interface ManualBundle {
  stack: StackState;
  linearQueue: LinearQueueState;
  circularQueue: CircularQueueState;
  deque: DequeState;
  minPq: MinPriorityQueueState;
  inputValue: string;
  nextAutoVal: number;
}

interface ScopedState {
  scopeKey: string;
  resetSignal: number;
  propSeed: number;
  params: StackQueueParams;
  manual: ManualBundle;
}

const STRUCTURE_OPTIONS: readonly { id: StructureKind; label: string }[] = [
  { id: 'circular-queue', label: '원형 큐' },
  { id: 'linear-queue', label: '선형 큐' },
  { id: 'stack', label: '스택' },
  { id: 'deque-pq', label: '덱 · 우선순위 큐' },
];

const APP_MODE_OPTIONS: readonly { id: AppMode; label: string }[] = [
  { id: 'manual', label: '직접 조작' },
  { id: 'brackets', label: '괄호 검사' },
  { id: 'postfix', label: '후위 표기법' },
  { id: 'print-queue', label: '프린터 대기열' },
];

const BRACKET_SAMPLES: readonly { label: string; expr: string }[] = [
  { label: '올바른 괄호', expr: '([]{})' },
  { label: '짝 불일치', expr: '([)]' },
  { label: '미닫힘', expr: '((()' },
  { label: '수식 괄호', expr: '((3+4)*2)-5' },
];

const POSTFIX_SAMPLES: readonly { label: string; expr: string }[] = [
  { label: '기본 수식', expr: '((3+4)*2)-5' },
  { label: '다자리 정수', expr: '12+34*2' },
  { label: '나눗셈', expr: '(15-3)/4' },
  { label: '0 나눗셈', expr: '4/0' },
];

function createManualBundle(capacity: number): ManualBundle {
  return {
    stack: createStack(capacity, [10, 20, 30]),
    linearQueue: createLinearQueueDemo(capacity),
    circularQueue: createCircularQueueDemo(capacity),
    deque: createDeque(capacity, [20, 35, 50]),
    minPq: createMinPriorityQueue(capacity, [40, 15, 30, 25]),
    inputValue: '70',
    nextAutoVal: 70,
  };
}

function toRecord(params: StackQueueParams): Record<string, unknown> {
  return {
    structure: params.structure,
    capacity: params.capacity,
    appMode: params.appMode,
    expr: params.expr,
  };
}

function getStructureLabel(kind: StructureKind): string {
  return (
    STRUCTURE_OPTIONS.find((item) => item.id === kind)?.label ?? '원형 큐'
  );
}

function getModeLabel(mode: AppMode): string {
  return APP_MODE_OPTIONS.find((item) => item.id === mode)?.label ?? '직접 조작';
}

function parseInputInt(raw: string, fallback: number): number {
  const parsed = Number(raw.trim());
  if (raw.trim() === '' || !Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(999, Math.max(-99, Math.round(parsed)));
}

function pillButtonClass(active: boolean): string {
  return active
    ? 'min-h-[44px] rounded-[8px] border border-[#1a4be0] bg-[#1a4be0] px-3.5 py-2 text-sm font-medium text-[#ffffff] transition-colors'
    : 'min-h-[44px] rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#e9edf7]';
}

function actionButtonClass(primary = false): string {
  return primary
    ? 'min-h-[44px] rounded-[8px] border border-[#111111] bg-[#111111] px-4 py-2 text-sm font-medium text-[#ffffff] transition-colors hover:bg-[#1a4be0] hover:border-[#1a4be0]'
    : 'min-h-[44px] rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#e9edf7]';
}

function CircularRingSvg({ queue }: { queue: CircularQueueState }) {
  const cx = 140;
  const cy = 140;
  const radius = 92;
  const nodeR = 23;
  const cap = queue.capacity;

  const angleFor = (idx: number) =>
    -Math.PI / 2 + (idx * 2 * Math.PI) / cap;

  const lastAngle = angleFor(cap - 1);
  const firstAngle = angleFor(0);
  const arcR = radius + 28;
  const ax1 = cx + arcR * Math.cos(lastAngle + 0.14);
  const ay1 = cy + arcR * Math.sin(lastAngle + 0.14);
  const ax2 = cx + arcR * Math.cos(firstAngle - 0.14);
  const ay2 = cy + arcR * Math.sin(firstAngle - 0.14);

  return (
    <div className="flex justify-center overflow-x-auto">
      <svg
        role="img"
        aria-label={`원형 큐 링 시각화: 용량 ${cap}칸, 현재 ${queue.size}개 저장, front=${queue.front}, rear=${queue.rear}`}
        viewBox="-16 -16 312 312"
        className="h-[268px] w-[268px] shrink-0"
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(17,17,17,0.14)"
          strokeWidth={2}
        />
        <path
          d={`M ${ax1.toFixed(1)} ${ay1.toFixed(1)} A ${arcR} ${arcR} 0 0 1 ${ax2.toFixed(1)} ${ay2.toFixed(1)}`}
          fill="none"
          stroke="#1a4be0"
          strokeWidth={2}
          strokeDasharray="4 3"
        />
        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          fill="#111111"
          fontSize={16}
          fontWeight={600}
        >
          size {queue.size}/{cap}
        </text>
        <text
          x={cx}
          y={cy + 12}
          textAnchor="middle"
          fill="#595959"
          fontSize={13}
        >
          {queue.size === 0
            ? '공백 (EMPTY)'
            : queue.size === cap
              ? '포화 (FULL)'
              : `F=${queue.front} · R=${queue.rear}`}
        </text>
        <text
          x={cx}
          y={cy + 30}
          textAnchor="middle"
          fill="#1a4be0"
          fontSize={13}
        >
          순환 {queue.wrappedCount}회
        </text>

        {queue.slots.map((val, idx) => {
          const theta = angleFor(idx);
          const nx = cx + radius * Math.cos(theta);
          const ny = cy + radius * Math.sin(theta);
          const labelR = radius + 34;
          const lx = cx + labelR * Math.cos(theta);
          const ly = cy + labelR * Math.sin(theta);

          const isFront = queue.front === idx;
          const isRear = queue.rear === idx;
          const isHighlighted = queue.highlightedIndex === idx;
          const occupied = val !== null;

          const fill = isHighlighted
            ? '#1a4be0'
            : occupied
              ? '#dbe5ff'
              : '#ffffff';
          const stroke = isHighlighted
            ? '#111111'
            : isFront || isRear
              ? '#1a4be0'
              : 'rgba(17,17,17,0.28)';
          const textColor = isHighlighted ? '#ffffff' : '#111111';
          const ptrText =
            isFront && isRear
              ? 'F·R'
              : isFront
                ? 'F'
                : isRear
                  ? 'R'
                  : '';

          return (
            <g key={idx}>
              <circle
                cx={nx}
                cy={ny}
                r={nodeR}
                fill={fill}
                stroke={stroke}
                strokeWidth={isFront || isRear || isHighlighted ? 2.5 : 1.5}
              />
              <text
                x={nx}
                y={ny + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                fontSize={13}
                fontWeight={occupied ? 600 : 400}
              >
                {occupied ? val : '–'}
              </text>
              <text
                x={lx}
                y={ly + (ptrText ? -5 : 4)}
                textAnchor="middle"
                fill="#595959"
                fontSize={13}
              >
                [{idx}]
              </text>
              {ptrText !== '' && (
                <text
                  x={lx}
                  y={ly + 11}
                  textAnchor="middle"
                  fill="#1a4be0"
                  fontSize={13}
                  fontWeight={700}
                >
                  {ptrText}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function StackQueuePreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `${resetSignal}:${seed}`;

  const [state, setState] = useState<ScopedState>(() => {
    const parsed = parseStackQueueParams(initialParams);
    return {
      scopeKey: currentScopeKey,
      resetSignal,
      propSeed: seed,
      params: parsed,
      manual: createManualBundle(parsed.capacity),
    };
  });

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.resetSignal !== resetSignal) {
        const parsed = parseStackQueueParams(nextInitial);
        return {
          scopeKey: currentScopeKey,
          resetSignal,
          propSeed: seed,
          params: parsed,
          manual: createManualBundle(parsed.capacity),
        };
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          scopeKey: currentScopeKey,
          propSeed: seed,
        };
      }
      return prev;
    });
  }, [currentScopeKey, resetSignal, seed]);

  const { params, manual } = state;
  const isStateSynced = state.scopeKey === currentScopeKey;

  const bracketSteps = useMemo(
    () => traceBracketCheck(params.expr),
    [params.expr],
  );
  const postfixTrace = useMemo(
    () => traceInfixToPostfix(params.expr),
    [params.expr],
  );
  const printSteps = useMemo(() => tracePrintQueue(), []);

  const isPlaybackMode = params.appMode !== 'manual';
  const totalSteps =
    params.appMode === 'brackets'
      ? bracketSteps.length
      : params.appMode === 'postfix'
        ? postfixTrace.steps.length
        : params.appMode === 'print-queue'
          ? printSteps.length
          : 0;

  const player = useStepPlayer(totalSteps, 600);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.appMode}:${params.expr}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const activeBracketStep =
    bracketSteps[Math.min(player.currentStep, bracketSteps.length - 1)];
  const activePostfixStep =
    postfixTrace.steps[
      Math.min(player.currentStep, postfixTrace.steps.length - 1)
    ];
  const activePrintStep =
    printSteps[Math.min(player.currentStep, printSteps.length - 1)];

  const stepLabelText = useMemo(() => {
    if (params.appMode === 'brackets') {
      return `${player.currentStep + 1}/${bracketSteps.length} · ${activeBracketStep.label}`;
    }
    if (params.appMode === 'postfix') {
      return `${player.currentStep + 1}/${postfixTrace.steps.length} · ${activePostfixStep.label}`;
    }
    if (params.appMode === 'print-queue') {
      return `${player.currentStep + 1}/${printSteps.length} · ${activePrintStep.label}`;
    }
    return undefined;
  }, [
    params.appMode,
    player.currentStep,
    bracketSteps.length,
    activeBracketStep.label,
    postfixTrace.steps.length,
    activePostfixStep.label,
    printSteps.length,
    activePrintStep.label,
  ]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: stepLabelText,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    }),
    [
      player.currentStep,
      player.totalSteps,
      player.isPlaying,
      player.speedMs,
      stepLabelText,
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  // Sync playback bar (re-emit on resetSignal even when at step 0 with same totalSteps)
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(
      isPlaybackMode ? stepPlayback : null,
    );
  }, [isPlaybackMode, stepPlayback, currentScopeKey, resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Decoupled from playback ticks and manual operations
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), seed);
  }, [state.params, state.scopeKey, currentScopeKey, isStateSynced, seed]);

  // Emit experiment summary (unique labels in params and metrics, reproduceUrl: '')
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    const summaryParams: { label: string; value: string }[] = [
      { label: '자료구조', value: getStructureLabel(params.structure) },
      { label: '배열 용량', value: `${params.capacity}칸` },
      { label: '실습 모드', value: getModeLabel(params.appMode) },
    ];
    if (params.appMode === 'brackets' || params.appMode === 'postfix') {
      summaryParams.push({
        label: '입력 수식',
        value: params.expr.length > 0 ? params.expr : '(비어 있음)',
      });
    }

    let metrics: { label: string; value: string }[] = [];
    let observationNote = '';

    if (params.appMode === 'manual') {
      if (params.structure === 'stack') {
        const s = manual.stack;
        metrics = [
          { label: '저장 개수', value: `${s.size} / ${s.capacity}` },
          { label: 'top 포인터', value: `${s.top}` },
          {
            label: '상태',
            value:
              s.status === 'overflow'
                ? '오버플로'
                : s.status === 'underflow'
                  ? '언더플로'
                  : '정상 (LIFO)',
          },
        ];
        observationNote = s.lastOp;
      } else if (params.structure === 'linear-queue') {
        const q = manual.linearQueue;
        metrics = [
          { label: '저장 개수', value: `${q.size} / ${q.capacity}` },
          { label: 'front / rear', value: `${q.front} / ${q.rear}` },
          {
            label: '거짓 포화 여부',
            value: q.falseOverflow
              ? `발생 (앞쪽 ${q.front}칸 미사용)`
              : '미발생',
          },
        ];
        observationNote = q.lastOp;
      } else if (params.structure === 'circular-queue') {
        const q = manual.circularQueue;
        metrics = [
          { label: '저장 개수', value: `${q.size} / ${q.capacity}` },
          { label: 'front / rear', value: `${q.front} / ${q.rear}` },
          { label: '포인터 순환 횟수', value: `${q.wrappedCount}회` },
        ];
        observationNote = q.lastOp;
      } else {
        const minTop =
          manual.minPq.heap.length > 0 ? String(manual.minPq.heap[0]) : '없음';
        metrics = [
          {
            label: '덱 크기',
            value: `${manual.deque.items.length} / ${manual.deque.capacity}`,
          },
          {
            label: '우선순위 큐 크기',
            value: `${manual.minPq.heap.length} / ${manual.minPq.capacity}`,
          },
          { label: '우선순위 큐 최솟값', value: minTop },
        ];
        observationNote = `덱: ${manual.deque.lastOp} / 최소 우선순위 큐: ${manual.minPq.lastOp}`;
      }
    } else if (params.appMode === 'brackets') {
      const finalStep = bracketSteps[bracketSteps.length - 1];
      metrics = [
        {
          label: '진행 단계',
          value: `${player.currentStep + 1} / ${bracketSteps.length}`,
        },
        { label: '현재 스택 깊이', value: `${activeBracketStep.stack.length}` },
        {
          label: '최종 판정',
          value: finalStep.valid ? '올바른 괄호' : '오류 (불일치/미닫힘)',
        },
      ];
      observationNote = activeBracketStep.detail;
    } else if (params.appMode === 'postfix') {
      metrics = [
        {
          label: '진행 단계',
          value: `${player.currentStep + 1} / ${postfixTrace.steps.length}`,
        },
        {
          label: '후위 표기식',
          value: postfixTrace.postfixExpr || '(변환 불가)',
        },
        {
          label: '계산 결과',
          value:
            postfixTrace.error !== null
              ? '오류'
              : postfixTrace.result !== null
                ? formatNumber(postfixTrace.result)
                : '–',
        },
      ];
      observationNote = activePostfixStep.detail;
    } else {
      const finalPrint = printSteps[printSteps.length - 1];
      metrics = [
        {
          label: '진행 단계',
          value: `${player.currentStep + 1} / ${printSteps.length}`,
        },
        { label: '현재 시각', value: `${activePrintStep.timeSec}초` },
        {
          label: '완료 / 평균 대기',
          value: `${activePrintStep.completed.length}/${PRINT_JOBS.length}건 · 최종 평균 ${finalPrint.avgWaitSec}초`,
        },
      ];
      observationNote = activePrintStep.detail;
    }

    const summary: LabExperimentSummary = {
      labTitle: LAB_TITLE,
      presetLabel: STACK_QUEUE_PRESET_LABEL,
      seed,
      params: summaryParams,
      metrics,
      observationNote,
      reproduceUrl: '',
    };
    callbacksRef.current.onSummaryChange(summary);
  }, [
    isStateSynced,
    currentScopeKey,
    resetSignal,
    seed,
    params,
    manual,
    player.currentStep,
    bracketSteps,
    activeBracketStep,
    postfixTrace,
    activePostfixStep,
    printSteps,
    activePrintStep,
  ]);

  const updateParams = useCallback(
    (updater: (prev: StackQueueParams) => StackQueueParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        const capChanged = nextParams.capacity !== prev.params.capacity;
        return {
          ...prev,
          params: nextParams,
          manual: capChanged
            ? createManualBundle(nextParams.capacity)
            : prev.manual,
        };
      });
    },
    [],
  );

  const updateManual = useCallback(
    (updater: (prev: ManualBundle, capacity: number) => ManualBundle) => {
      setState((prev) => ({
        ...prev,
        manual: updater(prev.manual, prev.params.capacity),
      }));
    },
    [],
  );

  const headingSize = presentationMode ? 'text-xl' : 'text-lg';
  const bodySize = presentationMode ? 'text-lg' : 'text-base';

  const statusBannerStyle = (
    kind: 'ok' | 'overflow' | 'false-overflow' | 'underflow' | 'error',
  ) =>
    kind === 'ok'
      ? 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
      : 'border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] text-[#111111]';

  const renderSlotValue = (
    val: number | null,
    idx: number,
    pointerLabels: string[],
    isHighlighted: boolean,
    isWasted = false,
  ) => {
    const tileBorder = isHighlighted
      ? 'border-2 border-[#111111]'
      : pointerLabels.length > 0
        ? 'border-2 border-[#1a4be0]'
        : isWasted
          ? 'border border-dashed border-[rgba(17,17,17,0.35)]'
          : 'border border-[rgba(17,17,17,0.16)]';
    const tileBg = isHighlighted
      ? 'bg-[#1a4be0] text-[#ffffff]'
      : val !== null
        ? 'bg-[#dbe5ff] text-[#111111]'
        : isWasted
          ? 'bg-[#f4f4f4] text-[#595959]'
          : 'bg-[#ffffff] text-[#595959]';

    return (
      <div
        key={idx}
        className="flex min-w-[68px] flex-col items-center gap-1.5"
      >
        <span className="text-[13px] font-medium text-[#595959] tabular-nums">
          [{idx}]
        </span>
        <div
          className={`flex h-14 w-full items-center justify-center rounded-[8px] font-mono text-base font-semibold tabular-nums ${tileBorder} ${tileBg}`}
        >
          {val !== null ? val : isWasted ? '미사용' : '빈 칸'}
        </div>
        <div className="min-h-[22px] text-center text-[13px] font-semibold text-[#1a4be0]">
          {pointerLabels.join(' · ')}
        </div>
      </div>
    );
  };

  return (
    <section
      data-lab-id="data-structures-lab"
      data-preset-id="stack-queue"
      className="flex flex-col gap-5 text-[#111111]"
    >
      {/* Controls bar */}
      <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-[#595959]">
                실습 모드
              </span>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="실습 모드 선택"
              >
                {APP_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={params.appMode === opt.id}
                    className={pillButtonClass(params.appMode === opt.id)}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, appMode: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {params.appMode === 'manual' && (
              <div className="flex min-w-[200px] flex-col gap-1">
                <label
                  htmlFor="ds-capacity-slider"
                  className="text-[13px] font-semibold text-[#595959] tabular-nums"
                >
                  배열 용량: {params.capacity}칸 ({MIN_CAPACITY}–{MAX_CAPACITY})
                </label>
                <input
                  id="ds-capacity-slider"
                  type="range"
                  min={MIN_CAPACITY}
                  max={MAX_CAPACITY}
                  step={1}
                  value={params.capacity}
                  onChange={(e) => {
                    const nextCap = clampInt(
                      Number(e.target.value),
                      MIN_CAPACITY,
                      MAX_CAPACITY,
                      6,
                    );
                    updateParams((prev) => ({ ...prev, capacity: nextCap }));
                  }}
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </div>
            )}
          </div>

          {params.appMode === 'manual' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-[#595959]">
                자료구조 선택
              </span>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="자료구조 선택"
              >
                {STRUCTURE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={params.structure === opt.id}
                    className={pillButtonClass(params.structure === opt.id)}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, structure: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(params.appMode === 'brackets' || params.appMode === 'postfix') && (
            <div className="flex flex-col gap-2">
              <label
                htmlFor="ds-expr-input"
                className="text-[13px] font-semibold text-[#595959]"
              >
                검사할 수식 (최대 {MAX_EXPR_LENGTH}자)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="ds-expr-input"
                  type="text"
                  maxLength={MAX_EXPR_LENGTH}
                  value={params.expr}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      expr: e.target.value.slice(0, MAX_EXPR_LENGTH),
                    }))
                  }
                  placeholder="예: ((3+4)*2)-5"
                  className="min-h-[44px] min-w-[200px] flex-1 rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 font-mono text-base text-[#111111]"
                />
                {(params.appMode === 'brackets'
                  ? BRACKET_SAMPLES
                  : POSTFIX_SAMPLES
                ).map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    className={actionButtonClass(false)}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, expr: sample.expr }))
                    }
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MANUAL MODE */}
      {params.appMode === 'manual' && (
        <div className="flex flex-col gap-4">
          {/* Value input row */}
          <div className="flex flex-wrap items-end gap-2 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="ds-value-input"
                className="text-[13px] font-semibold text-[#595959]"
              >
                삽입 값 (-99 ~ 999)
              </label>
              <input
                id="ds-value-input"
                type="number"
                min={-99}
                max={999}
                value={manual.inputValue}
                onChange={(e) =>
                  updateManual((m) => ({ ...m, inputValue: e.target.value }))
                }
                className="min-h-[44px] w-28 rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 font-mono text-base tabular-nums text-[#111111]"
              />
            </div>

            {params.structure === 'stack' && (
              <>
                <button
                  type="button"
                  className={actionButtonClass(true)}
                  onClick={() =>
                    updateManual((m) => {
                      const val = parseInputInt(m.inputValue, m.nextAutoVal);
                      const next = stackPush(m.stack, val);
                      const bump = next.status === 'ok' ? val + 10 : m.nextAutoVal;
                      return {
                        ...m,
                        stack: next,
                        nextAutoVal: bump,
                        inputValue: String(bump),
                      };
                    })
                  }
                >
                  push
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m) => ({
                      ...m,
                      stack: stackPop(m.stack).state,
                    }))
                  }
                >
                  pop
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m) => ({
                      ...m,
                      stack: stackPeek(m.stack).state,
                    }))
                  }
                >
                  peek
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m, cap) => ({
                      ...m,
                      stack: createStack(cap, []),
                    }))
                  }
                >
                  비우기
                </button>
              </>
            )}

            {params.structure === 'linear-queue' && (
              <>
                <button
                  type="button"
                  className={actionButtonClass(true)}
                  onClick={() =>
                    updateManual((m) => {
                      const val = parseInputInt(m.inputValue, m.nextAutoVal);
                      const next = linearQueueEnqueue(m.linearQueue, val);
                      const bump = next.status === 'ok' ? val + 10 : m.nextAutoVal;
                      return {
                        ...m,
                        linearQueue: next,
                        nextAutoVal: bump,
                        inputValue: String(bump),
                      };
                    })
                  }
                >
                  enqueue
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m) => ({
                      ...m,
                      linearQueue: linearQueueDequeue(m.linearQueue).state,
                    }))
                  }
                >
                  dequeue
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m, cap) => ({
                      ...m,
                      linearQueue: createLinearQueueDemo(cap),
                    }))
                  }
                >
                  거짓 포화 재현
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m) => ({
                      ...m,
                      linearQueue: linearQueueCompact(m.linearQueue),
                    }))
                  }
                >
                  앞으로 당기기 O(n)
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m, cap) => ({
                      ...m,
                      linearQueue: createLinearQueue(cap, []),
                    }))
                  }
                >
                  비우기
                </button>
              </>
            )}

            {params.structure === 'circular-queue' && (
              <>
                <button
                  type="button"
                  className={actionButtonClass(true)}
                  onClick={() =>
                    updateManual((m) => {
                      const val = parseInputInt(m.inputValue, m.nextAutoVal);
                      const next = circularQueueEnqueue(m.circularQueue, val);
                      const bump = next.status === 'ok' ? val + 10 : m.nextAutoVal;
                      return {
                        ...m,
                        circularQueue: next,
                        nextAutoVal: bump,
                        inputValue: String(bump),
                      };
                    })
                  }
                >
                  enqueue
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m) => ({
                      ...m,
                      circularQueue: circularQueueDequeue(m.circularQueue).state,
                    }))
                  }
                >
                  dequeue
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m, cap) => ({
                      ...m,
                      circularQueue: createCircularQueueDemo(cap),
                    }))
                  }
                >
                  순환 예시
                </button>
                <button
                  type="button"
                  className={actionButtonClass(false)}
                  onClick={() =>
                    updateManual((m, cap) => ({
                      ...m,
                      circularQueue: createCircularQueue(cap, []),
                    }))
                  }
                >
                  비우기
                </button>
              </>
            )}
          </div>

          {/* Stack View */}
          {params.structure === 'stack' && (
            <div className="flex flex-col gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  스택 (Stack · LIFO 후입선출)
                </h3>
                <span className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#111111]">
                  top = {manual.stack.top} · size = {manual.stack.size}/
                  {manual.stack.capacity}
                </span>
              </div>
              <div
                className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${statusBannerStyle(manual.stack.status)}`}
                role="status"
              >
                {manual.stack.lastOp}
              </div>
              <div className="overflow-x-auto pb-1">
                <div
                  className="flex min-w-max gap-2"
                  aria-label="스택 배열 슬롯"
                >
                  {manual.stack.slots.map((val, idx) =>
                    renderSlotValue(
                      val,
                      idx,
                      manual.stack.top === idx ? ['top'] : [],
                      manual.stack.highlightedIndex === idx,
                    ),
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Linear Queue View */}
          {params.structure === 'linear-queue' && (
            <div className="flex flex-col gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  선형 큐 (Linear Queue · 거짓 포화 관찰)
                </h3>
                <span className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#111111]">
                  front = {manual.linearQueue.front} · rear ={' '}
                  {manual.linearQueue.rear} · size = {manual.linearQueue.size}/
                  {manual.linearQueue.capacity}
                </span>
              </div>
              <div
                className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${statusBannerStyle(manual.linearQueue.status)}`}
                role="status"
              >
                {manual.linearQueue.lastOp}
              </div>
              <div className="overflow-x-auto pb-1">
                <div
                  className="flex min-w-max gap-2"
                  aria-label="선형 큐 배열 슬롯"
                >
                  {manual.linearQueue.slots.map((val, idx) => {
                    const ptrs: string[] = [];
                    if (manual.linearQueue.front === idx) ptrs.push('front');
                    if (manual.linearQueue.rear === idx) ptrs.push('rear');
                    const wasted = idx < manual.linearQueue.front && val === null;
                    return renderSlotValue(
                      val,
                      idx,
                      ptrs,
                      manual.linearQueue.highlightedIndex === idx,
                      wasted,
                    );
                  })}
                </div>
              </div>
              <p className={`${bodySize} text-[#595959]`}>
                선형 큐는 dequeue할 때마다 <code className="font-mono text-[#111111]">front</code>가
                오른쪽으로 밀려 앞쪽 빈 칸을 재사용하지 못합니다.{' '}
                <code className="font-mono text-[#111111]">rear === capacity - 1</code>에
                도달하면 빈 칸이 남아 있어도{' '}
                <strong className="font-semibold text-[#111111]">거짓 포화(False Overflow)</strong>가
                발생합니다.
              </p>
            </div>
          )}

          {/* Circular Queue View */}
          {params.structure === 'circular-queue' && (
            <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  원형 큐 (Circular Queue · 나머지 연산 순환)
                </h3>
                <span className="rounded-[8px] border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#111111]">
                  front = {manual.circularQueue.front} · rear ={' '}
                  {manual.circularQueue.rear} · size ={' '}
                  {manual.circularQueue.size}/{manual.circularQueue.capacity}
                </span>
              </div>
              <div
                className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${statusBannerStyle(manual.circularQueue.status)}`}
                role="status"
              >
                {manual.circularQueue.lastOp}
              </div>

              <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[280px_1fr]">
                <CircularRingSvg queue={manual.circularQueue} />
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="overflow-x-auto pb-1">
                    <div
                      className="flex min-w-max gap-2"
                      aria-label="원형 큐 배열 슬롯"
                    >
                      {manual.circularQueue.slots.map((val, idx) => {
                        const ptrs: string[] = [];
                        if (manual.circularQueue.front === idx) ptrs.push('front');
                        if (manual.circularQueue.rear === idx) ptrs.push('rear');
                        return renderSlotValue(
                          val,
                          idx,
                          ptrs,
                          manual.circularQueue.highlightedIndex === idx,
                        );
                      })}
                    </div>
                  </div>
                  <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3 text-sm text-[#111111]">
                    <p className="font-mono text-[13px] text-[#1a4be0]">
                      rear = (rear + 1) % {manual.circularQueue.capacity} · front = (front + 1) % {manual.circularQueue.capacity}
                    </p>
                    <p className="mt-1.5 text-sm text-[#595959]">
                      이 시뮬레이터는 <strong className="font-semibold text-[#111111]">size 카운터 방식</strong>을
                      사용해 <code className="font-mono text-[#111111]">front === rear</code>인 두 상태(
                      <code className="font-mono text-[#111111]">size === 0</code> 공백 vs{' '}
                      <code className="font-mono text-[#111111]">size === {manual.circularQueue.capacity}</code> 포화)를
                      구분하므로, 1칸 예약 방식과 달리{' '}
                      <strong className="font-semibold text-[#111111]">전체 {manual.circularQueue.capacity}칸</strong>을
                      모두 활용합니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Deque & Priority Queue Side-by-Side */}
          {params.structure === 'deque-pq' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Deque */}
              <div className="flex min-w-0 flex-col gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={`${headingSize} font-medium text-[#111111]`}>
                    덱 (Deque · 양방향 큐)
                  </h3>
                  <span className="text-[13px] font-semibold tabular-nums text-[#595959]">
                    {manual.deque.items.length} / {manual.deque.capacity}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={actionButtonClass(true)}
                    onClick={() =>
                      updateManual((m) => {
                        const val = parseInputInt(m.inputValue, m.nextAutoVal);
                        const next = dequePushFront(m.deque, val);
                        return { ...m, deque: next };
                      })
                    }
                  >
                    앞 삽입 (pushFront)
                  </button>
                  <button
                    type="button"
                    className={actionButtonClass(true)}
                    onClick={() =>
                      updateManual((m) => {
                        const val = parseInputInt(m.inputValue, m.nextAutoVal);
                        const next = dequePushBack(m.deque, val);
                        return { ...m, deque: next };
                      })
                    }
                  >
                    뒤 삽입 (pushBack)
                  </button>
                  <button
                    type="button"
                    className={actionButtonClass(false)}
                    onClick={() =>
                      updateManual((m) => ({
                        ...m,
                        deque: dequePopFront(m.deque).state,
                      }))
                    }
                  >
                    앞 삭제
                  </button>
                  <button
                    type="button"
                    className={actionButtonClass(false)}
                    onClick={() =>
                      updateManual((m) => ({
                        ...m,
                        deque: dequePopBack(m.deque).state,
                      }))
                    }
                  >
                    뒤 삭제
                  </button>
                </div>
                <div
                  className={`rounded-[8px] px-3 py-2 text-sm ${statusBannerStyle(manual.deque.status)}`}
                  role="status"
                >
                  {manual.deque.lastOp}
                </div>
                <div className="overflow-x-auto pb-1">
                  <div className="flex min-w-max items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#1a4be0]">
                      앞(Front) →
                    </span>
                    {manual.deque.items.length === 0 ? (
                      <span className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.2)] px-4 py-3 text-sm text-[#595959]">
                        비어 있음
                      </span>
                    ) : (
                      manual.deque.items.map((val, i) => (
                        <div
                          key={`${i}-${val}`}
                          className={`flex h-12 min-w-[48px] items-center justify-center rounded-[8px] px-3 font-mono text-base font-semibold tabular-nums ${
                            (i === 0 && manual.deque.highlightedSide === 'front') ||
                            (i === manual.deque.items.length - 1 &&
                              manual.deque.highlightedSide === 'back')
                              ? 'border-2 border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                              : 'border border-[rgba(17,17,17,0.16)] bg-[#dbe5ff] text-[#111111]'
                          }`}
                        >
                          {val}
                        </div>
                      ))
                    )}
                    <span className="text-[13px] font-semibold text-[#1a4be0]">
                      ← 뒤(Back)
                    </span>
                  </div>
                </div>
              </div>

              {/* Min Priority Queue */}
              <div className="flex min-w-0 flex-col gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={`${headingSize} font-medium text-[#111111]`}>
                    최소 우선순위 큐 (Min-PQ)
                  </h3>
                  <span className="text-[13px] font-semibold tabular-nums text-[#595959]">
                    {manual.minPq.heap.length} / {manual.minPq.capacity}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={actionButtonClass(true)}
                    onClick={() =>
                      updateManual((m) => {
                        const val = parseInputInt(m.inputValue, m.nextAutoVal);
                        return { ...m, minPq: minPqEnqueue(m.minPq, val) };
                      })
                    }
                  >
                    enqueue(값)
                  </button>
                  <button
                    type="button"
                    className={actionButtonClass(false)}
                    onClick={() =>
                      updateManual((m) => ({
                        ...m,
                        minPq: minPqDequeueMin(m.minPq).state,
                      }))
                    }
                  >
                    최솟값 꺼내기 (dequeueMin)
                  </button>
                </div>
                <div
                  className={`rounded-[8px] px-3 py-2 text-sm ${statusBannerStyle(manual.minPq.status)}`}
                  role="status"
                >
                  {manual.minPq.lastOp}
                </div>
                <div className="overflow-x-auto pb-1">
                  <div className="flex min-w-max items-center gap-2">
                    {manual.minPq.heap.length === 0 ? (
                      <span className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.2)] px-4 py-3 text-sm text-[#595959]">
                        비어 있음
                      </span>
                    ) : (
                      manual.minPq.heap.map((val, i) => (
                        <div
                          key={`${i}-${val}`}
                          className="flex flex-col items-center gap-1"
                        >
                          <span className="text-[13px] text-[#595959] tabular-nums">
                            [{i}]
                          </span>
                          <div
                            className={`flex h-12 min-w-[48px] items-center justify-center rounded-[8px] px-3 font-mono text-base font-semibold tabular-nums ${
                              i === 0
                                ? 'border-2 border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                                : 'border border-[rgba(17,17,17,0.16)] bg-[#e9edf7] text-[#111111]'
                            }`}
                          >
                            {val}
                          </div>
                          <span className="min-h-[18px] text-[13px] font-semibold text-[#1a4be0]">
                            {i === 0 ? 'MIN' : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#595959]">
                  입력 순서와 무관하게 가장 작은 값(<code className="font-mono text-[#111111]">heap[0]</code>)이
                  먼저 반환됩니다 (최소 힙 기반 삽입·삭제 O(log n)).
                </p>
              </div>
            </div>
          )}

          {/* Array vs Linked List comparison (covers curriculum concept) */}
          <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 md:grid-cols-2">
            <div>
              <h4 className="text-sm font-semibold text-[#111111]">
                배열(Array) 기반 구현
              </h4>
              <p className="mt-1 text-sm text-[#595959]">
                연속 메모리에 인덱스 <code className="font-mono text-[#111111]">[0..capacity-1]</code>로
                접근해 캐시 효율이 높고 포인터 오버헤드가 없지만, 최대 용량이 고정되어 오버플로가 발생할 수 있습니다.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[#111111]">
                연결 리스트(Linked List) 기반 구현
              </h4>
              <p className="mt-1 text-sm text-[#595959]">
                노드마다 다음 주소를 가리키는 링크를 저장해 크기를 동적으로 늘릴 수 있으며(거짓 포화 없음),
                메모리 추가 공간이 필요합니다.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* APPLICATION 1: BRACKET CHECK */}
      {params.appMode === 'brackets' && (
        <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`${headingSize} font-medium text-[#111111]`}>
              스택 활용 · 괄호 짝 검사 (<code>() [] {'{}'}</code>)
            </h3>
            <span
              className={`rounded-[8px] px-3 py-1 text-[13px] font-semibold ${
                activeBracketStep.valid === true
                  ? 'border border-[#111111] bg-[#111111] text-[#ffffff]'
                  : activeBracketStep.valid === false
                    ? 'border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
              }`}
            >
              {activeBracketStep.label}
            </span>
          </div>

          <div
            className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${statusBannerStyle(
              activeBracketStep.valid === false ? 'error' : 'ok',
            )}`}
            role="status"
          >
            {activeBracketStep.detail}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[#595959]">
              문자 토큰 스트립
            </span>
            <div className="overflow-x-auto pb-1">
              <div className="flex min-w-max gap-1.5">
                {params.expr.length === 0 ? (
                  <span className="text-sm text-[#595959]">(빈 수식)</span>
                ) : (
                  Array.from(params.expr).map((ch, idx) => {
                    const isError = activeBracketStep.errorIndices.includes(idx);
                    const isCurrent = activeBracketStep.index === idx;
                    const isMatched = activeBracketStep.matchedPairs.some(
                      ([a, b]) => a === idx || b === idx,
                    );
                    const cls = isError
                      ? 'border-2 border-dashed border-[#111111] bg-[#e9edf7] text-[#111111]'
                      : isCurrent
                        ? 'border-2 border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                        : isMatched
                          ? 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                          : 'border border-[rgba(17,17,17,0.16)] bg-[#ffffff] text-[#111111]';
                    return (
                      <div key={idx} className="flex flex-col items-center gap-1">
                        <span className="text-[13px] text-[#595959] tabular-nums">
                          {idx}
                        </span>
                        <span
                          className={`flex h-11 w-10 items-center justify-center rounded-[8px] font-mono text-base font-semibold ${cls}`}
                        >
                          {ch === ' ' ? '␣' : ch}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[#595959]">
              괄호 스택 (bottom → top, 크기 {activeBracketStep.stack.length})
            </span>
            <div className="flex min-h-[54px] flex-wrap items-center gap-2 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-2.5">
              {activeBracketStep.stack.length === 0 ? (
                <span className="text-sm text-[#595959]">스택 비어 있음</span>
              ) : (
                activeBracketStep.stack.map((item, i) => {
                  const isTop = i === activeBracketStep.stack.length - 1;
                  return (
                    <span
                      key={`${item.index}-${item.char}`}
                      className={`inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 font-mono text-sm font-semibold tabular-nums ${
                        isTop
                          ? 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                          : 'border border-[rgba(17,17,17,0.16)] bg-[#ffffff] text-[#111111]'
                      }`}
                    >
                      {item.char}
                      <span className="text-[13px] opacity-80">
                        [{item.index}]
                      </span>
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* APPLICATION 2: INFIX -> POSTFIX & EVALUATION */}
      {params.appMode === 'postfix' && (
        <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`${headingSize} font-medium text-[#111111]`}>
              스택 활용 · 중위 → 후위 표기 변환 및 계산
            </h3>
            <span
              className={`rounded-[8px] px-3 py-1 text-[13px] font-semibold tabular-nums ${
                activePostfixStep.phase === 'done'
                  ? 'border border-[#111111] bg-[#111111] text-[#ffffff]'
                  : activePostfixStep.phase === 'error'
                    ? 'border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
              }`}
            >
              {activePostfixStep.label}
            </span>
          </div>

          <div
            className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${statusBannerStyle(
              activePostfixStep.error !== null ? 'error' : 'ok',
            )}`}
            role="status"
          >
            {activePostfixStep.detail}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                중위 토큰 (Infix)
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {postfixTrace.tokens.map((tok, i) => {
                  const active =
                    activePostfixStep.phase === 'convert' &&
                    activePostfixStep.tokenIndex === i;
                  return (
                    <span
                      key={`${i}-${tok}`}
                      className={`rounded-[6px] px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
                        active
                          ? 'border border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                          : 'border border-[rgba(17,17,17,0.12)] bg-[#ffffff] text-[#111111]'
                      }`}
                    >
                      {tok}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                후위 출력 누적 (Postfix)
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 break-all">
                {activePostfixStep.output.length === 0 ? (
                  <span className="text-sm text-[#595959]">(출력 대기)</span>
                ) : (
                  activePostfixStep.output.map((tok, i) => {
                    const active =
                      activePostfixStep.phase === 'evaluate' &&
                      activePostfixStep.tokenIndex === i;
                    return (
                      <span
                        key={`${i}-${tok}`}
                        className={`rounded-[6px] px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
                          active
                            ? 'border border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                            : 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                        }`}
                      >
                        {tok}
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                1단계: 연산자 스택 (bottom → top)
              </div>
              <div className="mt-2 flex min-h-[40px] flex-wrap items-center gap-1.5">
                {activePostfixStep.opStack.length === 0 ? (
                  <span className="text-sm text-[#595959]">비어 있음</span>
                ) : (
                  activePostfixStep.opStack.map((op, i) => (
                    <span
                      key={`${i}-${op}`}
                      className="rounded-[6px] border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-1 font-mono text-sm font-semibold text-[#111111]"
                    >
                      {op}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                2단계: 계산 스택 (bottom → top)
              </div>
              <div className="mt-2 flex min-h-[40px] flex-wrap items-center gap-1.5">
                {activePostfixStep.evalStack.length === 0 ? (
                  <span className="text-sm text-[#595959]">대기 중</span>
                ) : (
                  activePostfixStep.evalStack.map((val, i) => (
                    <span
                      key={`${i}-${val}`}
                      className={`rounded-[6px] px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
                        i === activePostfixStep.evalStack.length - 1
                          ? 'border border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                          : 'border border-[rgba(17,17,17,0.16)] bg-[#dbe5ff] text-[#111111]'
                      }`}
                    >
                      {formatNumber(val)}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPLICATION 3: 5-JOB FIFO PRINT QUEUE */}
      {params.appMode === 'print-queue' && (
        <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`${headingSize} font-medium text-[#111111]`}>
              큐 활용 · 프린터 스풀러 대기열 (FIFO · 5건)
            </h3>
            <span className="rounded-[8px] border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#111111]">
              시각 t = {activePrintStep.timeSec}초 · 평균 대기{' '}
              {activePrintStep.avgWaitSec}초
            </span>
          </div>

          <div
            className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3.5 py-2.5 text-sm font-medium text-[#111111]"
            role="status"
          >
            {activePrintStep.detail}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                현재 인쇄 중 (프린터)
              </div>
              <div className="mt-2 min-h-[52px]">
                {activePrintStep.printing ? (
                  <div className="rounded-[8px] border border-[#1a4be0] bg-[#1a4be0] px-3 py-2 text-sm font-medium text-[#ffffff] tabular-nums">
                    {activePrintStep.printing.id} ·{' '}
                    {activePrintStep.printing.name} (
                    {activePrintStep.printing.pages}장, 완료 예정 t=
                    {activePrintStep.printing.finishSec}s)
                  </div>
                ) : (
                  <div className="rounded-[8px] border border-dashed border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 text-sm text-[#595959]">
                    인쇄 중인 문서 없음
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
              <div className="text-[13px] font-semibold text-[#595959]">
                대기열 큐 (front → rear, {activePrintStep.waiting.length}건)
              </div>
              <div className="mt-2 flex min-h-[52px] flex-wrap items-center gap-2">
                {activePrintStep.waiting.length === 0 ? (
                  <span className="text-sm text-[#595959]">대기 문서 없음</span>
                ) : (
                  activePrintStep.waiting.map((job, idx) => (
                    <span
                      key={job.id}
                      className={`rounded-[8px] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums ${
                        idx === 0
                          ? 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                          : 'border border-[rgba(17,17,17,0.16)] bg-[#ffffff] text-[#111111]'
                      }`}
                    >
                      {job.id} ({job.pages}장)
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] text-[#595959]">
                  <th className="px-3 py-2 font-semibold">작업</th>
                  <th className="px-3 py-2 font-semibold">문서명</th>
                  <th className="px-3 py-2 font-semibold">매수</th>
                  <th className="px-3 py-2 font-semibold">도착</th>
                  <th className="px-3 py-2 font-semibold">상태 · 대기시간</th>
                </tr>
              </thead>
              <tbody>
                {PRINT_JOBS.map((job) => {
                  const done = activePrintStep.completed.find(
                    (c) => c.id === job.id,
                  );
                  const isPrinting = activePrintStep.printing?.id === job.id;
                  const waitIdx = activePrintStep.waiting.findIndex(
                    (w) => w.id === job.id,
                  );
                  return (
                    <tr
                      key={job.id}
                      className={`border-b border-[rgba(17,17,17,0.12)] ${
                        activePrintStep.focusJobId === job.id
                          ? 'bg-[#e9edf7]'
                          : 'bg-[#ffffff]'
                      }`}
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-[#111111]">
                        {job.id}
                      </td>
                      <td className="px-3 py-2 text-[#111111]">{job.name}</td>
                      <td className="px-3 py-2 text-[#595959]">{job.pages}장</td>
                      <td className="px-3 py-2 text-[#595959]">
                        t={job.arrivalSec}s
                      </td>
                      <td className="px-3 py-2 font-medium text-[#111111]">
                        {done
                          ? `완료 #${done.order} (t=${done.finishSec}s · 대기 ${done.waitSec}s)`
                          : isPrinting
                            ? '인쇄 중'
                            : waitIdx >= 0
                              ? `대기 #${waitIdx + 1}`
                              : '도착 전'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
