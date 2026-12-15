import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CONTROL_FLOW_TEMPLATES,
  LAB_ID,
  LAB_TITLE,
  PRESET_LABELS,
  buildControlFlowTrace,
  clampInt,
  parseControlFlowParams,
  type ControlFlowParams,
  type ControlFlowTemplate,
  type ControlFlowTraceResult,
  type FlowNodeDef,
  type TraceStep,
} from '../engine';

interface ScopedState {
  resetSignal: number;
  propSeed: number;
  params: ControlFlowParams;
}

function toRecord(p: ControlFlowParams): Record<string, unknown> {
  return {
    template: p.template,
    score: p.score,
    rows: p.rows,
    cols: p.cols,
    limit: p.limit,
  };
}

function getTemplateLabel(id: ControlFlowTemplate): string {
  return CONTROL_FLOW_TEMPLATES.find((t) => t.id === id)?.label ?? id;
}

function buildSummary(
  params: ControlFlowParams,
  seed: number,
  trace: ControlFlowTraceResult,
  step: TraceStep,
  stepIdx: number,
): LabExperimentSummary {
  const paramRows: { label: string; value: string }[] = [
    { label: '실행 템플릿', value: getTemplateLabel(params.template) },
  ];
  if (params.template === 'selection') {
    paramRows.push({ label: '입력 점수(score)', value: `${params.score}점` });
  } else if (params.template === 'loop') {
    paramRows.push({ label: '반복 상한(limit)', value: `${params.limit}` });
  } else if (params.template === 'nested-loop') {
    paramRows.push({ label: '격자 크기(행×열)', value: `${params.rows} × ${params.cols}` });
  } else {
    paramRows.push({ label: '초기 변수', value: 'a=12, b=28' });
  }

  const finalStep = trace.steps[trace.steps.length - 1];
  const varCount = Object.keys(step.vars).length;
  const conditionText = step.condition
    ? `${step.condition.expr} → ${step.condition.result ? 'True' : 'False'}`
    : '해당 없음';

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['control-flow-tracer'],
    seed,
    params: paramRows,
    metrics: [
      { label: '진행 단계', value: `${stepIdx + 1} / ${trace.steps.length}` },
      { label: '현재 실행 줄', value: `${step.line}번 줄` },
      { label: '활성 변수 수', value: `${varCount}개` },
      { label: '조건 판별', value: conditionText },
      {
        label: '출력 줄 수 (현재/최종)',
        value: `${step.output.length} / ${finalStep.output.length}줄`,
      },
    ],
    observationNote: `${trace.conceptTag} 실행 중 ${stepIdx + 1}/${trace.steps.length}단계(${step.line}번 줄): ${step.explanation}`,
    reproduceUrl: '',
  };
}

function renderFlowNodeShape(node: FlowNodeDef, active: boolean) {
  const fill = active ? '#e9edf7' : '#ffffff';
  const stroke = active ? '#1a4be0' : 'rgba(17,17,17,0.28)';
  const strokeWidth = active ? 2.2 : 1.2;

  if (node.kind === 'decision') {
    const hw = 102;
    const hh = 21;
    const pts = `${node.x},${node.y - hh} ${node.x + hw},${node.y} ${node.x},${node.y + hh} ${node.x - hw},${node.y}`;
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  const rx = node.kind === 'start' || node.kind === 'end' ? 18 : 8;
  return (
    <rect
      x={node.x - 96}
      y={node.y - 18}
      width={192}
      height={36}
      rx={rx}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

export default function ControlFlowTracerPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedState>(() => ({
    resetSignal,
    propSeed: seed,
    params: parseControlFlowParams(initialParams),
  }));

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
        return {
          resetSignal,
          propSeed: seed,
          params: parseControlFlowParams(nextInitial),
        };
      }
      if (prev.propSeed !== seed) {
        return { ...prev, propSeed: seed };
      }
      return prev;
    });
  }, [resetSignal, seed]);

  const isStateSynced =
    state.resetSignal === resetSignal && state.propSeed === seed;
  const params = state.params;

  const trace = useMemo(() => buildControlFlowTrace(params), [params]);
  const player = useStepPlayer(trace.steps.length, 550);
  const resetPlayer = player.reset;

  const playbackInputKey = `${resetSignal}:${params.template}:${params.score}:${params.rows}:${params.cols}:${params.limit}`;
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
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, resetSignal, state.resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), state.propSeed);
  }, [state.params, state.resetSignal, state.propSeed, resetSignal, seed, isStateSynced]);

  const stepIdx = Math.min(player.currentStep, trace.steps.length - 1);
  const activeStep = trace.steps[stepIdx];

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(state.params, state.propSeed, trace, activeStep, stepIdx),
    );
  }, [
    state.params,
    state.resetSignal,
    state.propSeed,
    resetSignal,
    seed,
    isStateSynced,
    trace,
    activeStep,
    stepIdx,
  ]);

  const updateParams = useCallback(
    (updater: (prev: ControlFlowParams) => ControlFlowParams) => {
      setState((prev) => ({ ...prev, params: updater(prev.params) }));
    },
    [],
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, FlowNodeDef>();
    trace.flowNodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [trace.flowNodes]);

  const changedSet = useMemo(
    () => new Set(activeStep.changedVars),
    [activeStep.changedVars],
  );
  const varEntries = Object.entries(activeStep.vars);
  const svgHeight =
    trace.flowNodes.length > 0
      ? trace.flowNodes[trace.flowNodes.length - 1].y + 34
      : 280;

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id="control-flow-tracer"
      className="space-y-5 text-[#111111]"
    >
      {/* 템플릿 선택 + 매개변수 제어 */}
      <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-[#111111]">
            제어 구조 템플릿 선택
          </h2>
          <span className="inline-flex items-center rounded-md bg-[#e9edf7] px-2.5 py-1 text-[13px] font-medium text-[#1a4be0]">
            {trace.conceptTag}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CONTROL_FLOW_TEMPLATES.map((item) => {
            const active = params.template === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, template: item.id }))
                }
                className={`min-h-[44px] rounded-lg px-3 py-2 text-left text-[14px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1a4be0] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <p className={presentationMode ? 'text-[17px] text-[#595959]' : 'text-base text-[#595959]'}>
          {CONTROL_FLOW_TEMPLATES.find((t) => t.id === params.template)?.summary}
        </p>

        {/* 템플릿별 매개변수 슬라이더 */}
        {params.template === 'selection' && (
          <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
            <div className="flex items-center justify-between text-[14px]">
              <label htmlFor="cf-score" className="font-medium text-[#111111]">
                점수 (score)
              </label>
              <span className="font-mono text-[14px] font-medium tabular-nums text-[#1a4be0]">
                {params.score}점
              </span>
            </div>
            <input
              id="cf-score"
              type="range"
              min={0}
              max={100}
              step={1}
              value={params.score}
              onChange={(e) =>
                updateParams((prev) => ({
                  ...prev,
                  score: clampInt(Number(e.target.value), 0, 100, prev.score),
                }))
              }
              className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
            />
            <div className="flex flex-wrap gap-2">
              {[95, 82, 75, 50].map((preset) => {
                const active = params.score === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, score: preset }))
                    }
                    className={`min-h-[44px] rounded-lg border px-3 text-[13px] font-medium tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[#dbe5ff] text-[#1a4be0] ring-2 ring-inset ring-[#1a4be0] border-[#1a4be0] underline underline-offset-4'
                        : 'bg-[#f4f4f4] text-[#111111] border-[#737373]'
                    }`}
                  >
                    {preset}점
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {params.template === 'loop' && (
          <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
            <div className="flex items-center justify-between text-[14px]">
              <label htmlFor="cf-limit" className="font-medium text-[#111111]">
                반복 상한 (limit) — 10으로 올리면 합계 20에서 break 조기 종료
              </label>
              <span className="font-mono text-[14px] font-medium tabular-nums text-[#1a4be0]">
                {params.limit}
              </span>
            </div>
            <input
              id="cf-limit"
              type="range"
              min={2}
              max={10}
              step={1}
              value={params.limit}
              onChange={(e) =>
                updateParams((prev) => ({
                  ...prev,
                  limit: clampInt(Number(e.target.value), 2, 10, prev.limit),
                }))
              }
              className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
            />
          </div>
        )}

        {params.template === 'nested-loop' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="flex items-center justify-between text-[14px]">
                <label htmlFor="cf-rows" className="font-medium text-[#111111]">
                  행 수 (rows)
                </label>
                <span className="font-mono text-[14px] font-medium tabular-nums text-[#1a4be0]">
                  {params.rows}행
                </span>
              </div>
              <input
                id="cf-rows"
                type="range"
                min={1}
                max={5}
                step={1}
                value={params.rows}
                onChange={(e) =>
                  updateParams((prev) => ({
                    ...prev,
                    rows: clampInt(Number(e.target.value), 1, 5, prev.rows),
                  }))
                }
                className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
              />
            </div>
            <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="flex items-center justify-between text-[14px]">
                <label htmlFor="cf-cols" className="font-medium text-[#111111]">
                  열 수 (cols)
                </label>
                <span className="font-mono text-[14px] font-medium tabular-nums text-[#1a4be0]">
                  {params.cols}열
                </span>
              </div>
              <input
                id="cf-cols"
                type="range"
                min={1}
                max={5}
                step={1}
                value={params.cols}
                onChange={(e) =>
                  updateParams((prev) => ({
                    ...prev,
                    cols: clampInt(Number(e.target.value), 1, 5, prev.cols),
                  }))
                }
                className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* 현재 단계 해설 배너 + 조건 배지 */}
      <div
        aria-live="polite"
        className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-[13px] font-medium tabular-nums text-[#1a4be0]">
            단계 {stepIdx + 1} / {trace.steps.length} · {activeStep.line}번 줄 실행
          </p>
          <p className={presentationMode ? 'text-[17px] text-[#111111]' : 'text-base text-[#111111]'}>
            {activeStep.explanation}
          </p>
        </div>
        {activeStep.condition && (
          <span
            className={`shrink-0 rounded-lg px-3 py-1.5 font-mono text-[13px] font-medium tabular-nums ${
              activeStep.condition.result
                ? 'bg-[#1a4be0] text-[#ffffff]'
                : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.28)]'
            }`}
          >
            {activeStep.condition.expr} →{' '}
            {activeStep.condition.result ? 'True' : 'False'}
          </span>
        )}
      </div>

      {/* 본문 3패널: 코드 + 변수/출력 + SVG 흐름도 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 코드 트레이서 */}
        <div className="min-w-0 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 lg:col-span-5">
          <h3 className="mb-3 text-[15px] font-medium text-[#111111]">
            {trace.title}
          </h3>
          <div className="overflow-x-auto rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
            <ol className="m-0 list-none p-0 font-mono text-[14px] leading-7">
              {trace.codeLines.map((lineText, idx) => {
                const lineNum = idx + 1;
                const isActive = activeStep.line === lineNum;
                return (
                  <li
                    key={lineNum}
                    className={`flex items-start gap-3 px-3 py-1 whitespace-pre ${
                      isActive
                        ? 'bg-[#e9edf7] text-[#111111] font-medium shadow-[inset_4px_0_0_0_#1a4be0]'
                        : 'text-[#111111]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-6 shrink-0 select-none text-right tabular-nums text-[13px] ${
                        isActive ? 'text-[#1a4be0] font-semibold' : 'text-[#595959]'
                      }`}
                    >
                      {lineNum}
                    </span>
                    <span>{lineText}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* 변수 상태 표 + 표준 출력 */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
            <h3 className="mb-3 text-[15px] font-medium text-[#111111]">
              변수 상태 표
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[rgba(17,17,17,0.12)] text-[13px] text-[#595959]">
                    <th className="py-2 pr-3 font-medium">변수명</th>
                    <th className="py-2 pr-3 font-medium">현재 값</th>
                    <th className="py-2 font-medium">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {varEntries.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-[14px] text-[#595959]">
                        아직 선언된 변수가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    varEntries.map(([name, val]) => {
                      const changed = changedSet.has(name);
                      return (
                        <tr
                          key={name}
                          className={`border-b border-[rgba(17,17,17,0.12)] last:border-b-0 ${
                            changed ? 'bg-[#dbe5ff]' : 'bg-[#ffffff]'
                          }`}
                        >
                          <td className="py-2 pr-3 font-mono font-medium text-[#111111]">
                            {name}
                          </td>
                          <td className="py-2 pr-3 font-mono tabular-nums break-all text-[#111111]">
                            {val}
                          </td>
                          <td className="py-2 text-[13px]">
                            {changed ? (
                              <span className="inline-block rounded bg-[#1a4be0] px-2 py-0.5 text-[13px] text-[#ffffff]">
                                변경됨
                              </span>
                            ) : (
                              <span className="text-[#595959]">유지</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
            <h3 className="mb-2 text-[15px] font-medium text-[#111111]">
              실행 출력 (stdout)
            </h3>
            <div className="min-h-[88px] overflow-x-auto rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3 font-mono text-[15px] leading-7">
              {activeStep.output.length === 0 ? (
                <p className="text-[14px] text-[#595959]">
                  출력 대기 중 (print 실행 시 표시)
                </p>
              ) : (
                activeStep.output.map((line, i) => (
                  <div key={`${i}-${line}`} className="tracking-wider break-all">
                    {line}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* SVG 실행 흐름도 */}
        <div className="min-w-0 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 lg:col-span-3">
          <h3 className="mb-3 text-[15px] font-medium text-[#111111]">
            실행 흐름도
          </h3>
          <svg
            role="img"
            aria-label={`${trace.conceptTag} 실행 흐름도`}
            viewBox={`0 0 280 ${svgHeight}`}
            className="mx-auto block w-full max-w-[280px] h-auto"
          >
            <defs>
              <marker
                id="cf-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#595959" />
              </marker>
            </defs>
            {trace.flowEdges.map((edge, idx) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) {
                return null;
              }
              if (edge.loopSide === 'left') {
                const d = `M ${from.x - 98} ${from.y} L 18 ${from.y} L 18 ${to.y} L ${to.x - 102} ${to.y}`;
                return (
                  <g key={idx}>
                    <path
                      d={d}
                      fill="none"
                      stroke="#595959"
                      strokeWidth={1.3}
                      markerEnd="url(#cf-arrow)"
                    />
                    {edge.label && (
                      <text x={8} y={(from.y + to.y) / 2} fontSize={13} fill="#595959">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              }
              if (edge.loopSide === 'right') {
                const d = `M ${from.x + 98} ${from.y} L 262 ${from.y} L 262 ${to.y} L ${to.x + 102} ${to.y}`;
                return (
                  <g key={idx}>
                    <path
                      d={d}
                      fill="none"
                      stroke="#595959"
                      strokeWidth={1.3}
                      markerEnd="url(#cf-arrow)"
                    />
                    {edge.label && (
                      <text x={265} y={(from.y + to.y) / 2} fontSize={13} fill="#595959">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              }
              const y1 = from.y + (from.kind === 'decision' ? 21 : 18);
              const y2 = to.y - (to.kind === 'decision' ? 21 : 18);
              return (
                <g key={idx}>
                  <line
                    x1={from.x}
                    y1={y1}
                    x2={to.x}
                    y2={y2}
                    stroke="#595959"
                    strokeWidth={1.3}
                    markerEnd="url(#cf-arrow)"
                  />
                  {edge.label && (
                    <text x={from.x + 8} y={(y1 + y2) / 2 + 4} fontSize={13} fill="#595959">
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
            {trace.flowNodes.map((node) => {
              const active = activeStep.flowNodeId === node.id;
              return (
                <g key={node.id}>
                  {renderFlowNodeShape(node, active)}
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={active ? 600 : 400}
                    fill={active ? '#1a4be0' : '#111111'}
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}
