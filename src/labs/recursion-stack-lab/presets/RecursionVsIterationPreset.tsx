import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  EXPRESSION_COMPARISON,
  INDUCTION_PAIRS,
  buildFibonacciComparison,
  clampInt,
  parseRecursionCompareParams,
  traceHanoi,
  type FibTraceStep,
  type FibonacciComparisonResult,
  type HanoiStep,
  type HanoiTraceResult,
  type PegId,
  type RecursionCompareExample,
  type RecursionCompareParams,
} from '../engine';

interface ScopedRecursionState {
  scopeKey: string;
  params: RecursionCompareParams;
}

const PEG_ORDER: readonly PegId[] = ['A', 'B', 'C'];
const PEG_X: Record<PegId, number> = { A: 95, B: 270, C: 445 };
const PEG_SUB: Record<PegId, string> = {
  A: '출발 (A)',
  B: '보조 (B)',
  C: '목표 (C)',
};
const HANOI_PHASE_LABEL: Record<'left' | 'move' | 'right', string> = {
  left: '1단계: 위 n-1개 보조 이동',
  move: '2단계: 현재 원판 이동',
  right: '3단계: n-1개 목표 이동',
};

function toParamRecord(
  params: RecursionCompareParams,
): Record<string, unknown> {
  return {
    example: params.example,
    n: params.n,
    memoized: params.memoized,
    hanoiDisks: params.hanoiDisks,
  };
}

function buildFibSummary(
  params: RecursionCompareParams,
  seed: number,
  fib: FibonacciComparisonResult,
  step: FibTraceStep,
): LabExperimentSummary {
  return {
    labTitle: '함수 호출 스택 & 재귀 랩',
    presetLabel: '반복 대 재귀 · 중복 호출 비교',
    seed,
    params: [
      { label: '비교 예제', value: '피보나치 수열' },
      { label: '항 번호 n', value: `${fib.n}` },
      { label: '메모이제이션', value: params.memoized ? '적용' : '미적용' },
    ],
    metrics: [
      { label: '진행 단계', value: `${step.stepIndex + 1} / ${fib.steps.length}` },
      { label: '계산 결과 fib(n)', value: `${fib.value}` },
      { label: '단순 재귀 호출', value: `${fib.naiveCalls}회` },
      {
        label: '메모이제이션 호출',
        value: `총 호출 ${fib.memoTotalCalls}회 (신규 계산 ${fib.memoCalls} + 캐시 적중 ${fib.memoCacheHits})`,
      },
      { label: '반복문 횟수', value: `${fib.iterSteps}회 (O(1) 공간)` },
    ],
    observationNote: params.memoized
      ? `fib(${fib.n}) = ${fib.value}: 메모이제이션은 총 호출 ${fib.memoTotalCalls}회 (신규 계산 ${fib.memoCalls} + 캐시 적중 ${fib.memoCacheHits})로, 단순 재귀 총 ${fib.naiveCalls}회 대비 호출 진입 ${fib.naiveCalls - fib.memoTotalCalls}회·신규 계산 ${fib.naiveCalls - fib.memoCalls}회를 절감했습니다.`
      : `fib(${fib.n}) = ${fib.value}: 단순 재귀는 중복 호출로 총 ${fib.naiveCalls}회 실행되며, 메모이제이션은 총 호출 ${fib.memoTotalCalls}회 (신규 계산 ${fib.memoCalls} + 캐시 적중 ${fib.memoCacheHits}), 반복문은 ${fib.iterSteps}회로 완료됩니다.`,
    reproduceUrl: '',
  };
}

function buildHanoiSummary(
  seed: number,
  hanoi: HanoiTraceResult,
  step: HanoiStep,
): LabExperimentSummary {
  return {
    labTitle: '함수 호출 스택 & 재귀 랩',
    presetLabel: '반복 대 재귀 · 중복 호출 비교',
    seed,
    params: [
      { label: '비교 예제', value: '하노이 탑' },
      { label: '원판 수', value: `${hanoi.disks}개` },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${step.stepIndex + 1} / ${hanoi.steps.length}`,
      },
      { label: '현재 이동 횟수', value: `${step.moveNumber}회` },
      {
        label: '최소 총 이동 횟수',
        value: `${hanoi.totalMoves}회 (2^${hanoi.disks} - 1)`,
      },
      { label: '활성 호출 깊이', value: `${step.callStack.length}단계` },
      {
        label: '목표 기둥 C 원판',
        value: `${step.pegs.C.length} / ${hanoi.disks}개`,
      },
    ],
    observationNote: `원판 ${hanoi.disks}개 하노이 탑은 점화식 H(n) = 2·H(n-1) + 1에 따라 총 ${hanoi.totalMoves}회 이동합니다.`,
    reproduceUrl: '',
  };
}

export default function RecursionVsIterationPreset({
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
  const [state, setState] = useState<ScopedRecursionState>(() => ({
    scopeKey: currentScopeKey,
    params: parseRecursionCompareParams(initialParams),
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
        params: parseRecursionCompareParams(nextInitial),
      };
    });
  }, [currentScopeKey]);

  const isSynced = state.scopeKey === currentScopeKey;
  const params = state.params;

  const fib = useMemo(
    () => buildFibonacciComparison(params.n, params.memoized),
    [params.n, params.memoized],
  );
  const hanoi = useMemo(
    () => traceHanoi(params.hanoiDisks),
    [params.hanoiDisks],
  );

  const totalSteps =
    params.example === 'fibonacci' ? fib.steps.length : hanoi.steps.length;
  const player = useStepPlayer(totalSteps, 520);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.example}:${params.n}:${params.memoized}:${params.hanoiDisks}`;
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

  const fibStep = fib.steps[Math.min(player.currentStep, fib.steps.length - 1)];
  const hanoiStep =
    hanoi.steps[Math.min(player.currentStep, hanoi.steps.length - 1)];

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    const summary =
      params.example === 'fibonacci'
        ? buildFibSummary(params, seed, fib, fibStep)
        : buildHanoiSummary(seed, hanoi, hanoiStep);
    refs.current.onSummaryChange(summary);
  }, [
    params,
    seed,
    fib,
    fibStep,
    hanoi,
    hanoiStep,
    currentScopeKey,
    resetSignal,
    isSynced,
  ]);

  const handleExampleChange = (nextExample: RecursionCompareExample) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, example: nextExample },
    }));
  };

  const handleToggleMemo = () => {
    setState((prev) => {
      const nextMemo = !prev.params.memoized;
      const nextMaxN = nextMemo ? 10 : 8;
      return {
        ...prev,
        params: {
          ...prev.params,
          memoized: nextMemo,
          n: clampInt(prev.params.n, 0, nextMaxN, 6),
        },
      };
    });
  };

  const handleFibNChange = (val: number) => {
    setState((prev) => {
      const maxN = prev.params.memoized ? 10 : 8;
      return {
        ...prev,
        params: { ...prev.params, n: clampInt(val, 0, maxN, 6) },
      };
    });
  };

  const handleHanoiDisksChange = (val: number) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, hanoiDisks: clampInt(val, 1, 5, 3) },
    }));
  };

  const visitedSet = useMemo(
    () => new Set(fibStep.visitedIds),
    [fibStep.visitedIds],
  );
  const completedSet = useMemo(
    () => new Set(fibStep.completedIds),
    [fibStep.completedIds],
  );
  const nodeById = useMemo(
    () => new Map(fib.nodes.map((node) => [node.id, node])),
    [fib.nodes],
  );

  const maxFibN = params.memoized ? 10 : 8;
  const proseSize = presentationMode ? 'text-lg' : 'text-base';

  return (
    <section
      data-lab-id="recursion-stack-lab"
      data-preset-id="recursion-vs-iteration"
      className="space-y-5 text-[#111111]"
    >
      {/* Controls */}
      <div className="rounded-xl border border-[var(--p-line)] bg-[#f4f4f4] p-4 space-y-4">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="재귀 비교 예제 선택"
        >
          <button
            type="button"
            aria-pressed={params.example === 'fibonacci'}
            onClick={() => handleExampleChange('fibonacci')}
            className={`min-h-[44px] rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              params.example === 'fibonacci'
                ? 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                : 'border border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:bg-[#e9edf7]'
            }`}
          >
            피보나치 (중복 호출 · 메모이제이션)
          </button>
          <button
            type="button"
            aria-pressed={params.example === 'hanoi'}
            onClick={() => handleExampleChange('hanoi')}
            className={`min-h-[44px] rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              params.example === 'hanoi'
                ? 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                : 'border border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:bg-[#e9edf7]'
            }`}
          >
            하노이 탑
          </button>
        </div>

        {params.example === 'fibonacci' ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4 flex-1">
              <label
                htmlFor="fib-n-slider"
                className="text-sm font-medium text-[#111111] whitespace-nowrap"
              >
                피보나치 항 n:{' '}
                <span className="tabular-nums font-semibold text-[#1a4be0]">
                  {params.n}
                </span>{' '}
                <span className="text-[13px] text-[#595959]">
                  (0~{maxFibN})
                </span>
              </label>
              <input
                id="fib-n-slider"
                type="range"
                min={0}
                max={maxFibN}
                step={1}
                value={params.n}
                onChange={(e) => handleFibNChange(Number(e.target.value))}
                className="min-h-[44px] w-full sm:max-w-xs accent-[#1a4be0] cursor-pointer"
              />
            </div>
            <button
              type="button"
              aria-pressed={params.memoized}
              onClick={handleToggleMemo}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                params.memoized
                  ? 'border border-[#111111] bg-[#111111] text-[#ffffff]'
                  : 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111] hover:bg-[#dbe5ff]'
              }`}
            >
              메모이제이션 적용: {params.memoized ? '켜짐' : '꺼짐'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor="hanoi-disks-slider"
              className="text-sm font-medium text-[#111111]"
            >
              원판 수 (1~5):{' '}
              <span className="tabular-nums font-semibold text-[#1a4be0]">
                {params.hanoiDisks}개
              </span>{' '}
              <span className="text-[13px] text-[#595959] tabular-nums">
                (최소 {hanoi.totalMoves}회 이동)
              </span>
            </label>
            <input
              id="hanoi-disks-slider"
              type="range"
              min={1}
              max={5}
              step={1}
              value={params.hanoiDisks}
              onChange={(e) => handleHanoiDisksChange(Number(e.target.value))}
              className="min-h-[44px] w-full sm:w-64 accent-[#1a4be0] cursor-pointer"
            />
          </div>
        )}
      </div>

      {params.example === 'fibonacci' ? (
        <>
          {/* 3-metric KPI comparison */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              className={`rounded-xl p-3.5 ${
                !params.memoized
                  ? 'border border-[#1a4be0] bg-[#e9edf7]'
                  : 'border border-[var(--p-line)] bg-[#ffffff]'
              }`}
            >
              <p className="text-[13px] text-[#595959]">단순 재귀 호출</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#111111]">
                총 {fib.naiveCalls}회
              </p>
              <p className="mt-0.5 text-[13px] text-[#595959]">
                시간 O(2ⁿ) · 함수 진입 기준 (중복 포함)
              </p>
            </div>
            <div
              className={`rounded-xl p-3.5 ${
                params.memoized
                  ? 'border border-[#1a4be0] bg-[#e9edf7]'
                  : 'border border-[var(--p-line)] bg-[#ffffff]'
              }`}
            >
              <p className="text-[13px] text-[#595959]">메모이제이션 호출</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#1a4be0]">
                총 호출 {fib.memoTotalCalls}회
              </p>
              <p className="mt-0.5 text-[13px] tabular-nums text-[#595959]">
                신규 계산 {fib.memoCalls} + 캐시 적중 {fib.memoCacheHits} · O(n)
              </p>
            </div>
            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <p className="text-[13px] text-[#595959]">반복문 횟수</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#111111]">
                {fib.iterSteps}회
              </p>
              <p className="mt-0.5 text-[13px] tabular-nums text-[#595959]">
                fib({fib.n}) = {fib.value} · 공간 O(1)
              </p>
            </div>
          </div>

          {/* Narration */}
          <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 flex flex-wrap items-center justify-between gap-3">
            <p className={`${proseSize} leading-relaxed text-[#111111] break-words flex-1 min-w-[200px]`}>
              {fibStep.message}
            </p>
            <span className="shrink-0 rounded-md border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-1 text-[13px] tabular-nums text-[#111111]">
              {params.memoized
                ? `총 호출 ${fibStep.callsSoFar + fibStep.cacheHitsSoFar}회 (신규 계산 ${fibStep.callsSoFar} + 캐시 적중 ${fibStep.cacheHitsSoFar})`
                : `총 호출 ${fibStep.callsSoFar}회`}
            </span>
          </div>

          {/* Scrollable SVG Call Tree */}
          <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111111]">
                호출 트리 —{' '}
                {params.memoized
                  ? '메모이제이션 재귀 (캐시 가지치기)'
                  : '단순 재귀 (중복 호출 확인)'}
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]" />
                  실행 중
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-full border border-[#1a4be0] bg-[#e9edf7]" />
                  최초 계산
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-full bg-[#111111]" />
                  중복 재계산
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-full border border-dashed border-[#1a4be0] bg-[#dbe5ff]" />
                  캐시 적중 (C:값)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--p-line)] bg-[#f4f4f4] p-2">
              <svg
                role="img"
                aria-label={`fib(${fib.n}) ${
                  params.memoized ? '메모이제이션' : '단순 재귀'
                } 호출 트리, 노드 ${fib.nodes.length}개`}
                viewBox={`0 0 ${fib.layout.width} ${fib.layout.height}`}
                style={{ minWidth: `${Math.max(360, fib.layout.width)}px` }}
                className="block w-full h-auto"
              >
                {fib.edges.map((edge) => {
                  const from = nodeById.get(edge.fromId);
                  const to = nodeById.get(edge.toId);
                  if (!from || !to) {
                    return null;
                  }
                  const reached = visitedSet.has(to.id);
                  return (
                    <line
                      key={`${edge.fromId}-${edge.toId}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={reached ? '#1a4be0' : 'rgba(17,17,17,0.18)'}
                      strokeWidth={reached ? 2 : 1.25}
                      strokeDasharray={to.cacheHit ? '4 3' : undefined}
                    />
                  );
                })}

                {fib.nodes.map((node) => {
                  const isActive = fibStep.activeNodeId === node.id;
                  const isVisited = visitedSet.has(node.id);
                  const isDone = completedSet.has(node.id);
                  const isRecomputed =
                    !node.cacheHit && node.occurrenceIndex >= 2;

                  let fill = '#ffffff';
                  let stroke = 'rgba(17,17,17,0.28)';
                  let textColor = '#595959';

                  if (isActive) {
                    fill = '#1a4be0';
                    stroke = '#111111';
                    textColor = '#ffffff';
                  } else if (isVisited && node.cacheHit) {
                    fill = '#dbe5ff';
                    stroke = '#1a4be0';
                    textColor = '#111111';
                  } else if (isVisited && isRecomputed) {
                    fill = '#111111';
                    stroke = '#111111';
                    textColor = '#ffffff';
                  } else if (isVisited) {
                    fill = isDone ? '#e9edf7' : '#ffffff';
                    stroke = '#1a4be0';
                    textColor = '#111111';
                  }

                  const showSubLabel = isVisited && (node.cacheHit || isDone);

                  return (
                    <g key={node.id}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={22}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isActive ? 2.5 : 1.5}
                        strokeDasharray={node.cacheHit ? '4 2' : undefined}
                      />
                      <text
                        x={node.x}
                        y={node.y + (showSubLabel ? -1 : 4)}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={isActive || isRecomputed ? 700 : 600}
                        fill={textColor}
                      >
                        f({node.arg})
                      </text>
                      {showSubLabel && (
                        <text
                          x={node.x}
                          y={node.y + 12}
                          textAnchor="middle"
                          fontSize={11}
                          fill={textColor}
                        >
                          {node.cacheHit ? `C:${node.value}` : `=${node.value}`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Live Memo Cache & Duplicate Count + Iterative Trace */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-[#111111]">
                부분 문제 중복 호출 &amp; 메모 캐시 테이블
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-left text-[#595959]">
                      <th className="px-2.5 py-2 font-semibold">항 f(k)</th>
                      <th className="px-2.5 py-2 font-semibold">단순 재귀</th>
                      <th className="px-2.5 py-2 font-semibold">캐시 상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fib.duplicateCounts.map((row) => {
                      const cached = fibStep.memoSnapshot.find(
                        (entry) => entry.arg === row.arg,
                      );
                      return (
                        <tr
                          key={row.arg}
                          className="border-b border-[var(--p-line)]"
                        >
                          <td className="px-2.5 py-1.5 font-mono font-medium text-[#111111]">
                            f({row.arg})
                          </td>
                          <td className="px-2.5 py-1.5 text-[#111111]">
                            {row.naiveCount}회
                            {row.naiveCount >= 2 ? (
                              <span className="ml-1.5 rounded bg-[#f4f4f4] px-1.5 py-0.5 text-[13px] text-[#595959]">
                                중복
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono">
                            {!params.memoized ? (
                              <span className="text-[#595959]">미사용</span>
                            ) : cached ? (
                              <span className="font-semibold text-[#1a4be0]">
                                memo[{row.arg}] = {cached.value}
                              </span>
                            ) : (
                              <span className="text-[#595959]">대기</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-[#111111]">
                반복문 (Bottom-Up) 실행 과정 비교
              </h3>
              <p className="text-sm text-[#595959] break-words">
                스택 프레임 없이 변수 <code className="font-mono">prev2</code>,{' '}
                <code className="font-mono">prev1</code>,{' '}
                <code className="font-mono">curr</code>만으로 {fib.iterSteps}회
                반복해 <code className="font-mono">fib({fib.n}) = {fib.value}</code>
                을 구합니다.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-left text-[#595959]">
                      <th className="px-2.5 py-2 font-semibold">반복</th>
                      <th className="px-2.5 py-2 font-semibold">prev2</th>
                      <th className="px-2.5 py-2 font-semibold">prev1</th>
                      <th className="px-2.5 py-2 font-semibold">curr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fib.iterRows.map((row) => (
                      <tr
                        key={row.pass}
                        className="border-b border-[var(--p-line)]"
                      >
                        <td className="px-2.5 py-1.5 text-[#595959]">
                          #{row.pass}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono">{row.prev2}</td>
                        <td className="px-2.5 py-1.5 font-mono">{row.prev1}</td>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-[#1a4be0]">
                          {row.curr}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Hanoi KPI strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#1a4be0] bg-[#e9edf7] p-3.5">
              <p className="text-[13px] text-[#595959]">현재 이동</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#111111]">
                {hanoiStep.moveNumber} / {hanoi.totalMoves}회
              </p>
            </div>
            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <p className="text-[13px] text-[#595959]">점화식 공식</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#1a4be0]">
                2^{hanoi.disks} - 1 = {hanoi.totalMoves}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <p className="text-[13px] text-[#595959]">활성 재귀 깊이</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#111111]">
                {hanoiStep.callStack.length} / {hanoi.disks}
              </p>
            </div>
          </div>

          {/* Narration */}
          <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4">
            <p className={`${proseSize} leading-relaxed text-[#111111] break-words`}>
              {hanoiStep.message}
            </p>
          </div>

          {/* 3-peg SVG + Active recursive call stack */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-7">
              <h3 className="text-sm font-semibold text-[#111111] mb-3">
                하노이 탑 기둥 시각화 (큰 원판은 작은 원판 위에 불가)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--p-line)] bg-[#f4f4f4] p-2">
                <svg
                  role="img"
                  aria-label={`하노이 탑 원판 ${hanoi.disks}개, 이동 ${hanoiStep.moveNumber}/${hanoi.totalMoves}`}
                  viewBox="0 0 540 240"
                  className="block w-full min-w-[340px] h-auto"
                >
                  {/* Base platform */}
                  <rect
                    x={20}
                    y={196}
                    width={500}
                    height={10}
                    rx={4}
                    fill="#111111"
                  />

                  {/* Peg rods & labels */}
                  {PEG_ORDER.map((peg) => (
                    <g key={peg}>
                      <rect
                        x={PEG_X[peg] - 4}
                        y={68}
                        width={8}
                        height={128}
                        rx={3}
                        fill="rgba(17,17,17,0.28)"
                      />
                      <text
                        x={PEG_X[peg]}
                        y={226}
                        textAnchor="middle"
                        fontSize={14}
                        fontWeight={600}
                        fill="#111111"
                      >
                        {PEG_SUB[peg]}
                      </text>
                    </g>
                  ))}

                  {/* Active move arc */}
                  {hanoiStep.fromPeg && hanoiStep.toPeg && (
                    <g>
                      <path
                        d={`M ${PEG_X[hanoiStep.fromPeg]} 62 Q ${(PEG_X[hanoiStep.fromPeg] + PEG_X[hanoiStep.toPeg]) / 2} 14 ${PEG_X[hanoiStep.toPeg]} 62`}
                        fill="none"
                        stroke="#1a4be0"
                        strokeWidth={2.5}
                        strokeDasharray="5 3"
                      />
                      <circle
                        cx={PEG_X[hanoiStep.toPeg]}
                        cy={62}
                        r={4.5}
                        fill="#1a4be0"
                      />
                      <text
                        x={
                          (PEG_X[hanoiStep.fromPeg] + PEG_X[hanoiStep.toPeg]) /
                          2
                        }
                        y={26}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={700}
                        fill="#1a4be0"
                      >
                        원판 {hanoiStep.movedDisk}: {hanoiStep.fromPeg} →{' '}
                        {hanoiStep.toPeg}
                      </text>
                    </g>
                  )}

                  {/* Disks on each peg (index 0 = bottom largest) */}
                  {PEG_ORDER.map((peg) =>
                    hanoiStep.pegs[peg].map((disk, stackIdx) => {
                      const ratio = disk / Math.max(1, hanoi.disks);
                      const diskWidth = 42 + ratio * 96;
                      const diskHeight = 20;
                      const x = PEG_X[peg] - diskWidth / 2;
                      const y = 196 - (stackIdx + 1) * (diskHeight + 2);
                      const isMoved =
                        hanoiStep.movedDisk === disk &&
                        hanoiStep.toPeg === peg;
                      return (
                        <g key={`${peg}-${disk}`}>
                          <rect
                            x={x}
                            y={y}
                            width={diskWidth}
                            height={diskHeight}
                            rx={6}
                            fill={isMoved ? '#1a4be0' : '#ffffff'}
                            stroke="#111111"
                            strokeWidth={isMoved ? 2 : 1.5}
                          />
                          <text
                            x={PEG_X[peg]}
                            y={y + 14.5}
                            textAnchor="middle"
                            fontSize={13}
                            fontWeight={600}
                            fill={isMoved ? '#ffffff' : '#111111'}
                          >
                            {disk}
                          </text>
                        </g>
                      );
                    }),
                  )}
                </svg>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-5">
              <h3 className="text-sm font-semibold text-[#111111] mb-3">
                활성 재귀 호출 스택 (Top 위쪽)
              </h3>
              <ul className="space-y-2">
                {[...hanoiStep.callStack].reverse().map((frame, idx) => {
                  const isTop = idx === 0;
                  return (
                    <li
                      key={`${frame.n}-${frame.from}-${frame.via}-${frame.to}-${idx}`}
                      className={`rounded-lg p-3 ${
                        isTop
                          ? 'border border-[#1a4be0] bg-[#e9edf7] ring-1 ring-[#1a4be0]'
                          : 'border border-[var(--p-line)] bg-[#f4f4f4]'
                      }`}
                    >
                      <p className="font-mono text-sm font-semibold text-[#111111]">
                        hanoi({frame.n}, {frame.from}, {frame.via}, {frame.to})
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#595959]">
                        {HANOI_PHASE_LABEL[frame.phase]}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </>
      )}

      {/* Recurrence <-> Mathematical Induction & Expression Comparison */}
      <details className="group rounded-xl border border-[var(--p-line)] bg-[#f4f4f4] p-4" open>
        <summary className="min-h-[44px] flex items-center gap-2 cursor-pointer text-sm font-semibold text-[#111111] select-none py-1">
          <span
            aria-hidden="true"
            className="inline-block text-[#1a4be0] transition-transform group-open:rotate-90"
          >
            ▸
          </span>
          재귀 관계 ↔ 수학적 귀납법 대응 &amp; 표현 방식 비교
        </summary>
        <div className="mt-3 space-y-4">
          <div className="overflow-x-auto rounded-lg border border-[var(--p-line)] bg-[#ffffff]">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-left text-[#595959]">
                  <th className="px-3 py-2 font-semibold">대표 예제</th>
                  <th className="px-3 py-2 font-semibold">
                    기저 조건 ↔ 귀납 기저 사례
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    재귀 관계 ↔ 귀납 단계
                  </th>
                </tr>
              </thead>
              <tbody>
                {INDUCTION_PAIRS.map((pair) => (
                  <tr
                    key={pair.topic}
                    className="border-b border-[var(--p-line)] align-top"
                  >
                    <td className="px-3 py-2 font-semibold text-[#111111] whitespace-nowrap">
                      {pair.topic}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#111111]">
                      {pair.baseCase}
                    </td>
                    <td className="px-3 py-2 text-[#111111] break-words">
                      <span className="font-mono font-medium text-[#1a4be0]">
                        {pair.recurrence}
                      </span>
                      <span className="block mt-0.5 text-[#595959]">
                        {pair.inductionNote}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[var(--p-line)] bg-[#ffffff]">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-left text-[#595959]">
                  <th className="px-3 py-2 font-semibold">구현 방식</th>
                  <th className="px-3 py-2 font-semibold">표현 방식</th>
                  <th className="px-3 py-2 font-semibold">실행 과정</th>
                  <th className="px-3 py-2 font-semibold">시간 / 공간</th>
                </tr>
              </thead>
              <tbody>
                {EXPRESSION_COMPARISON.map((row) => (
                  <tr
                    key={row.method}
                    className="border-b border-[var(--p-line)] align-top"
                  >
                    <td className="px-3 py-2 font-semibold text-[#111111] whitespace-nowrap">
                      {row.method}
                    </td>
                    <td className="px-3 py-2 text-[#111111] break-words">
                      {row.expression}
                    </td>
                    <td className="px-3 py-2 text-[#595959] break-words">
                      {row.execution}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-[#1a4be0] whitespace-nowrap">
                      {row.timeComplexity} / {row.spaceComplexity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  );
}
