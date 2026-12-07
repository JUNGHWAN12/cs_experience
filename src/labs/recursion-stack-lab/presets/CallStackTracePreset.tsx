import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CALL_STACK_EXAMPLES,
  CALL_STACK_EXAMPLE_ORDER,
  MAX_SAFE_DEPTH,
  clampInt,
  parseCallStackParams,
  traceCallStack,
  type CallStackEventType,
  type CallStackExample,
  type CallStackParams,
  type CallStackStep,
  type CallStackTraceResult,
  type FrameStatus,
} from '../engine';

interface ScopedCallStackState {
  scopeKey: string;
  params: CallStackParams;
}

const EVENT_BADGES: Record<
  CallStackEventType,
  { label: string; className: string }
> = {
  call: {
    label: '호출 (push)',
    className: 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  },
  base: {
    label: '기저 / 계산',
    className: 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]',
  },
  return: {
    label: '반환 (pop)',
    className: 'border border-[#111111] bg-[#ffffff] text-[#111111]',
  },
  overflow: {
    label: 'StackOverflowError',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
  done: {
    label: '실행 완료',
    className: 'border border-[#111111] bg-[#111111] text-[#ffffff]',
  },
};

const FRAME_STATUS_LABEL: Record<FrameStatus, string> = {
  active: '실행 중 (Top)',
  waiting: '반환 대기',
  returning: '반환 중',
};

function toParamRecord(params: CallStackParams): Record<string, unknown> {
  return {
    example: params.example,
    n: params.n,
  };
}

function buildSummary(
  params: CallStackParams,
  seed: number,
  trace: CallStackTraceResult,
  step: CallStackStep,
  totalSteps: number,
): LabExperimentSummary {
  const meta = CALL_STACK_EXAMPLES[params.example];
  const resultLabel = trace.overflow
    ? `오버플로 중단 (깊이 ${MAX_SAFE_DEPTH})`
    : (trace.finalResult ?? '—');

  return {
    labTitle: '함수 호출 스택 & 재귀 랩',
    presetLabel: '함수 호출 스택 프레임 추적',
    seed,
    params: [
      { label: '예제 유형', value: meta.label },
      { label: meta.paramLabel, value: `${params.n}${meta.unit}` },
    ],
    metrics: [
      { label: '진행 단계', value: `${step.stepIndex + 1} / ${totalSteps}` },
      { label: '현재 스택 깊이', value: `${step.frames.length}개` },
      { label: '최대 스택 깊이', value: `${trace.maxDepth}개` },
      { label: '총 함수 호출 수', value: `${trace.totalCalls}회` },
      { label: '최종 반환 결과', value: resultLabel },
    ],
    observationNote: trace.overflow
      ? `기저 조건이 없는 broken(${params.n}) 호출은 최대 안전 깊이 ${MAX_SAFE_DEPTH}에 도달해 StackOverflowError로 중단되었습니다.`
      : `${meta.label}(${params.n}${meta.unit}) 실행은 총 ${trace.totalCalls}회 호출, 최대 깊이 ${trace.maxDepth}를 거쳐 최종 결과 ${resultLabel}을 반환했습니다.`,
    reproduceUrl: '',
  };
}

export default function CallStackTracePreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `${presetId}:${resetSignal}`;
  const [state, setState] = useState<ScopedCallStackState>(() => ({
    scopeKey: currentScopeKey,
    params: parseCallStackParams(initialParams),
  }));

  const refs = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    refs.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    const nextInitial = refs.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey === currentScopeKey) {
        return prev;
      }
      return {
        scopeKey: currentScopeKey,
        params: parseCallStackParams(nextInitial),
      };
    });
  }, [currentScopeKey]);

  const isSynced = state.scopeKey === currentScopeKey;
  const params = state.params;
  const meta = CALL_STACK_EXAMPLES[params.example];

  const trace = useMemo(
    () => traceCallStack(params.example, params.n),
    [params.example, params.n],
  );

  const player = useStepPlayer(trace.steps.length, 650);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.example}:${params.n}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `${player.currentStep + 1} / ${player.totalSteps}`,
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
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    refs.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, currentScopeKey, resetSignal, isSynced]);

  useEffect(() => {
    return () => {
      refs.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    refs.current.onParamsChange(toParamRecord(state.params), seed);
  }, [state, seed, currentScopeKey, resetSignal, isSynced]);

  const currentStepIdx = Math.min(player.currentStep, trace.steps.length - 1);
  const activeStep = trace.steps[currentStepIdx];

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    refs.current.onSummaryChange(
      buildSummary(params, seed, trace, activeStep, trace.steps.length),
    );
  }, [params, seed, trace, activeStep, currentScopeKey, resetSignal, isSynced]);

  const handleSelectExample = (nextExample: CallStackExample) => {
    setState((prev) => {
      const nextRange = CALL_STACK_EXAMPLES[nextExample];
      const nextN =
        nextExample === 'scope-chain' || prev.params.example === 'scope-chain'
          ? nextRange.defaultN
          : clampInt(
              prev.params.n,
              nextRange.min,
              nextRange.max,
              nextRange.defaultN,
            );
      return {
        ...prev,
        params: { example: nextExample, n: nextN },
      };
    });
  };

  const handleParamChange = (nextValue: number) => {
    setState((prev) => {
      const range = CALL_STACK_EXAMPLES[prev.params.example];
      return {
        ...prev,
        params: {
          ...prev.params,
          n: clampInt(nextValue, range.min, range.max, range.defaultN),
        },
      };
    });
  };

  const badge = EVENT_BADGES[activeStep.eventType];
  const displayFrames = useMemo(
    () => [...activeStep.frames].reverse(),
    [activeStep.frames],
  );
  const proseSize = presentationMode ? 'text-lg' : 'text-base';

  return (
    <section
      data-lab-id="recursion-stack-lab"
      data-preset-id="call-stack-trace"
      className="space-y-5 text-[#111111]"
    >
      {/* Controls */}
      <div className="rounded-xl border border-[var(--p-line)] bg-[#f4f4f4] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="호출 스택 예제 선택">
          {CALL_STACK_EXAMPLE_ORDER.map((key) => {
            const item = CALL_STACK_EXAMPLES[key];
            const selected = params.example === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => handleSelectExample(key)}
                className={`min-h-[44px] rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:bg-[#e9edf7]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="call-stack-n-slider"
            className="text-sm font-medium text-[#111111]"
          >
            {meta.paramLabel}:{' '}
            <span className="tabular-nums font-semibold text-[#1a4be0]">
              {params.n}
              {meta.unit}
            </span>{' '}
            <span className="text-[13px] text-[#595959]">
              ({meta.min}~{meta.max}
              {meta.unit})
            </span>
          </label>
          <input
            id="call-stack-n-slider"
            type="range"
            min={meta.min}
            max={meta.max}
            step={1}
            value={params.n}
            onChange={(e) => handleParamChange(Number(e.target.value))}
            className="min-h-[44px] w-full sm:w-64 accent-[#1a4be0] cursor-pointer"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3">
          <p className="text-[13px] text-[#595959]">현재 스택 깊이</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[#111111]">
            {activeStep.frames.length}
            <span className="ml-1 text-[13px] font-normal text-[#595959]">
              / 최대 {trace.maxDepth}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3">
          <p className="text-[13px] text-[#595959]">누적 호출 수</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[#111111]">
            {activeStep.callCount}
            <span className="ml-1 text-[13px] font-normal text-[#595959]">
              / 총 {trace.totalCalls}회
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3">
          <p className="text-[13px] text-[#595959]">단계</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[#111111]">
            {activeStep.stepIndex + 1} / {trace.steps.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3">
          <p className="text-[13px] text-[#595959]">최종 반환값</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[#1a4be0] break-words">
            {trace.overflow ? '중단됨' : (trace.finalResult ?? '—')}
          </p>
        </div>
      </div>

      {/* High-contrast red-free Overflow Banner */}
      {activeStep.eventType === 'overflow' && (
        <div
          role="alert"
          className="rounded-xl border border-[#111111] bg-[#111111] p-4 text-[#ffffff] space-y-1.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#dbe5ff] px-2.5 py-0.5 text-[13px] font-semibold text-[#111111]">
              StackOverflowError
            </span>
            <span className="text-sm font-medium tabular-nums">
              최대 깊이 {MAX_SAFE_DEPTH} 도달
            </span>
          </div>
          <p className={`${proseSize} leading-relaxed break-words`}>
            기저 조건이 누락되어{' '}
            <code className="font-mono text-[#dbe5ff]">broken(n)</code>이 0
            이하에서도 계속 새 프레임을 쌓았습니다. 실제 프로그램에서는 호출
            스택 메모리 초과 오류가 발생합니다.
          </p>
        </div>
      )}

      {/* Active step narration */}
      <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 flex flex-wrap items-start gap-3">
        <span
          className={`shrink-0 rounded-md px-2.5 py-1 text-[13px] font-medium ${badge.className}`}
        >
          {badge.label}
        </span>
        <p className={`${proseSize} leading-relaxed text-[#111111] break-words flex-1 min-w-[200px]`}>
          {activeStep.message}
        </p>
      </div>

      {/* Main side-by-side: Pseudocode + Global Memory + Call Stack */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Pseudocode + Global Memory */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4">
            <h3 className="text-sm font-semibold text-[#111111] mb-3">
              실행 의사코드 (활성 줄 {activeStep.activeLine}번)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[var(--p-line)] bg-[#f4f4f4] p-2">
              <ol className="space-y-1 font-mono text-[13px] leading-6">
                {trace.codeLines.map((line, idx) => {
                  const lineNo = idx + 1;
                  const isActive = lineNo === activeStep.activeLine;
                  return (
                    <li
                      key={lineNo}
                      className={`flex gap-3 rounded px-2 py-0.5 whitespace-pre ${
                        isActive
                          ? 'bg-[#dbe5ff] font-semibold text-[#111111] ring-1 ring-[#1a4be0]'
                          : 'text-[#111111]'
                      }`}
                    >
                      <span className="w-5 shrink-0 select-none text-right tabular-nums text-[#595959]">
                        {lineNo}
                      </span>
                      <span>{line}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Global Memory Box */}
          <div className="rounded-xl border border-[var(--p-line)] bg-[#f4f4f4] p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-[#111111]">
                전역 메모리 (Global)
              </h3>
              <span className="text-[13px] text-[#595959]">스택 외부 공유</span>
            </div>
            {activeStep.globals.length === 0 ? (
              <p className="text-sm text-[#595959] break-words">
                이 예제는 전역 변수를 사용하지 않습니다. 모든 매개변수와 지역
                변수는 각 스택 프레임 내부에만 격리됩니다.
              </p>
            ) : (
              <ul className="space-y-2">
                {activeStep.globals.map((item) => (
                  <li
                    key={item.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1a4be0] bg-[#ffffff] px-3 py-2 text-sm"
                  >
                    <span className="font-mono font-semibold text-[#111111]">
                      {item.name} ={' '}
                      <span className="tabular-nums text-[#1a4be0]">
                        {item.value}
                      </span>
                    </span>
                    {item.note && (
                      <span className="text-[13px] text-[#595959]">
                        {item.note}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right: LIFO Call Stack */}
        <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-7 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-[#111111]">
              호출 스택 (Call Stack · LIFO — 위쪽이 Top)
            </h3>
            <span className="text-[13px] tabular-nums text-[#595959]">
              프레임 {activeStep.frames.length}개 활성
            </span>
          </div>

          {displayFrames.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-[rgba(17,17,17,0.28)] bg-[#f4f4f4] p-8 text-center">
              <p className="text-base font-medium text-[#111111]">
                스택이 비어 있습니다 (Empty Stack)
              </p>
              <p className="mt-1 text-sm text-[#595959] break-words">
                모든 함수 호출이 역순(LIFO)으로 반환되어 지역 변수와 매개변수가
                메모리에서 해제되었습니다.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-x-auto p-0.5">
              {displayFrames.map((frame, visualIdx) => {
                const isTop = visualIdx === 0;
                const isReturning = frame.status === 'returning';
                const cardStyle = isTop
                  ? 'border border-[#1a4be0] bg-[#e9edf7] ring-2 ring-inset ring-[#1a4be0]'
                  : 'border border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]';
                return (
                  <article
                    key={frame.id}
                    className={`rounded-xl p-3.5 transition-colors ${cardStyle}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#111111] px-2 py-0.5 text-[13px] font-mono tabular-nums text-[#ffffff]">
                          #{activeStep.frames.length - visualIdx}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#111111]">
                          {frame.callExpr}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[13px] font-medium ${
                            isTop
                              ? 'bg-[#1a4be0] text-[#ffffff]'
                              : 'border border-[var(--p-line)] bg-[#ffffff] text-[#595959]'
                          }`}
                        >
                          {FRAME_STATUS_LABEL[frame.status]}
                        </span>
                        {isReturning && frame.returnValue !== undefined && (
                          <span className="rounded-md border border-[#111111] bg-[#ffffff] px-2 py-0.5 font-mono text-[13px] font-semibold tabular-nums text-[#111111]">
                            ↳ return {frame.returnValue}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 text-[13px]">
                      <div className="rounded-lg border border-[var(--p-line)] bg-[#ffffff] px-3 py-2">
                        <p className="font-semibold text-[#595959]">
                          매개변수 (Parameter)
                        </p>
                        {frame.params.length === 0 ? (
                          <p className="mt-1 font-mono text-[#595959]">(없음)</p>
                        ) : (
                          <ul className="mt-1 space-y-0.5 font-mono text-[#111111]">
                            {frame.params.map((p) => (
                              <li key={p.name} className="break-words">
                                {p.name} ={' '}
                                <span className="font-semibold tabular-nums text-[#1a4be0]">
                                  {p.value}
                                </span>
                                {p.note ? (
                                  <span className="ml-1.5 font-sans text-[#595959]">
                                    ({p.note})
                                  </span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg border border-[var(--p-line)] bg-[#ffffff] px-3 py-2">
                        <p className="font-semibold text-[#595959]">
                          지역 변수 (Local)
                        </p>
                        <ul className="mt-1 space-y-0.5 font-mono text-[#111111]">
                          {frame.locals.map((loc) => (
                            <li key={loc.name} className="break-words">
                              {loc.name} ={' '}
                              <span className="font-semibold tabular-nums">
                                {loc.value}
                              </span>
                              {loc.note ? (
                                <span className="ml-1.5 font-sans text-[#595959]">
                                  ({loc.note})
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <p className="mt-2 text-[13px] text-[#595959] break-words">
                      반환 대상:{' '}
                      <code className="font-mono text-[#111111]">
                        {frame.returnTarget}
                      </code>
                    </p>
                  </article>
                );
              })}
              <p className="pt-1 text-center text-[13px] text-[#595959]">
                ▲ 스택 바닥 (Bottom · 가장 먼저 호출된 프레임)
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Key concept glossary strip */}
      <div className="rounded-xl border border-[var(--p-line)] bg-[#f4f4f4] p-4">
        <h3 className="text-sm font-semibold text-[#111111] mb-2">
          핵심 개념 정리
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm text-[#111111]">
          <div className="break-words">
            <span className="font-semibold">매개변수 vs 인수:</span> 함수 정의에
            선언된 변수가 <span className="font-medium">매개변수</span>, 호출할
            때 넘기는 실제 값이 <span className="font-medium">인수</span>입니다.
          </div>
          <div className="break-words">
            <span className="font-semibold">지역 vs 전역 변수:</span> 지역
            변수는 호출 프레임이 해제(pop)되면 사라지지만, 전역 변수는 스택 밖에
            남아 공유됩니다.
          </div>
          <div className="break-words">
            <span className="font-semibold">호출 스택과 반환값:</span> 가장
            나중에 호출된 함수가 먼저 종료(LIFO)되며{' '}
            <code className="font-mono">return</code> 값을 호출자에게 넘깁니다.
          </div>
        </div>
      </div>
    </section>
  );
}
