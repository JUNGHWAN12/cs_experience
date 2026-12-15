import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLabTabs } from '../../../components/useLabTabs';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  BASIC_TYPE_CARDS,
  COLLECTION_TYPE_CARDS,
  FLOAT_QUICK_PRESETS,
  LAB_ID,
  LAB_TITLE,
  MAX_CAST_INPUT_LENGTH,
  PRESET_LABELS,
  RGB_CHANNEL_INDEX,
  RGB_TENSOR_2X3X3,
  clampFloat,
  compareFloatAddition,
  evaluateCastAndOps,
  inspectFloat64Bits,
  parseTypesArraysParams,
  traceArray2DTraversal,
  type Array2DTraversalResult,
  type CastAndOpsResult,
  type CastTarget,
  type FloatAdditionComparison,
  type RgbChannel,
  type TypesArraysMode,
  type TypesArraysParams,
} from '../engine';

interface ScopedState {
  resetSignal: number;
  propSeed: number;
  params: TypesArraysParams;
  rgbChannel: RgbChannel;
}

const MODE_TABS: readonly { id: TypesArraysMode; label: string }[] = [
  { id: 'float-precision', label: '실수 표현 오차 (IEEE-754)' },
  { id: 'types-and-cast', label: '자료형 · 변환 · 연산자' },
  { id: 'arrays-2d', label: '1D · 2D · 3D 배열 순회' },
];

const CAST_TARGETS: readonly CastTarget[] = ['int', 'float', 'str', 'bool'];
const RGB_CHANNELS: readonly RgbChannel[] = ['R', 'G', 'B'];

function toRecord(p: TypesArraysParams): Record<string, unknown> {
  return {
    mode: p.mode,
    floatA: p.floatA,
    floatB: p.floatB,
    traversal: p.traversal,
    castInput: p.castInput,
    castTarget: p.castTarget,
  };
}

function getIntensityCellStyle(val: number): string {
  if (val >= 200) {
    return 'bg-[#1a4be0] text-[#ffffff]';
  }
  if (val >= 140) {
    return 'bg-[#111111] text-[#ffffff]';
  }
  if (val >= 90) {
    return 'bg-[#dbe5ff] text-[#111111]';
  }
  if (val >= 45) {
    return 'bg-[#e9edf7] text-[#111111]';
  }
  return 'bg-[#f4f4f4] text-[#111111]';
}

function buildSummary(
  params: TypesArraysParams,
  seed: number,
  floatCmp: FloatAdditionComparison,
  castRes: CastAndOpsResult,
  arrayTrace: Array2DTraversalResult,
  stepIdx: number,
  channel: RgbChannel,
): LabExperimentSummary {
  const modeLabel =
    MODE_TABS.find((t) => t.id === params.mode)?.label ?? params.mode;

  if (params.mode === 'float-precision') {
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['types-and-arrays'],
      seed,
      params: [
        { label: '탐구 모드', value: modeLabel },
        { label: '실수 A', value: String(params.floatA) },
        { label: '실수 B', value: String(params.floatB) },
      ],
      metrics: [
        { label: 'IEEE-754 합계 (A+B)', value: floatCmp.jsSumDisplay },
        { label: '10진수 기대값', value: floatCmp.expectedDecimalString },
        { label: '절대 오차', value: floatCmp.absErrorDisplay },
        { label: '단순 일치 (===)', value: floatCmp.strictEqual ? 'True' : 'False' },
        { label: '허용 오차(ε=1e-9) 이내', value: floatCmp.withinEpsilon ? 'True' : 'False' },
      ],
      observationNote: floatCmp.strictEqual
        ? `${params.floatA} + ${params.floatB}는 이진 부동소수점으로 정확히 합산되어 오차가 0입니다.`
        : `${params.floatA} + ${params.floatB}의 이진 근사 결과(${floatCmp.jsSumDisplay})는 10진 기대값(${floatCmp.expectedDecimalString})과 ${floatCmp.absErrorDisplay}만큼 차이납니다.`,
      reproduceUrl: '',
    };
  }

  if (params.mode === 'types-and-cast') {
    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['types-and-arrays'],
      seed,
      params: [
        { label: '탐구 모드', value: modeLabel },
        { label: '원본 문자열', value: `"${castRes.raw}"` },
        { label: '목표 자료형', value: castRes.target },
      ],
      metrics: [
        { label: '변환식', value: castRes.pythonExpr },
        { label: '변환 상태', value: castRes.ok ? '성공' : `오류 (${castRes.errorType})` },
        { label: '변환 결과', value: castRes.ok ? castRes.outputDisplay : '변환 불가' },
        {
          label: '문자 연결 대 숫자 덧셈',
          value: `${castRes.concatVsAdd.strResult} vs ${castRes.concatVsAdd.numResult}`,
        },
      ],
      observationNote: castRes.ok
        ? `${castRes.pythonExpr} → ${castRes.outputDisplay}. ${castRes.note}`
        : castRes.errorMessage ?? castRes.note,
      reproduceUrl: '',
    };
  }

  const cur = arrayTrace.steps[Math.min(stepIdx, arrayTrace.steps.length - 1)];
  const orderLabel =
    params.traversal === 'row-major' ? '행 우선 (row-major)' : '열 우선 (col-major)';

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['types-and-arrays'],
    seed,
    params: [
      { label: '탐구 모드', value: modeLabel },
      { label: '순회 방식', value: orderLabel },
      { label: '2D 배열 크기', value: `${arrayTrace.rows} × ${arrayTrace.cols}` },
      { label: '3D 텐서 채널', value: `${channel} 채널 (shape 2×3×3)` },
    ],
    metrics: [
      { label: '진행 단계', value: `${stepIdx + 1} / ${arrayTrace.steps.length}` },
      { label: '현재 2D 좌표', value: `arr[${cur.row}][${cur.col}] = ${cur.value}` },
      { label: '1D 메모리 오프셋', value: `[${cur.linearIndex}]` },
      { label: '기준 이동 간격(stride)', value: `+${arrayTrace.nominalStride}` },
      { label: '비연속 점프 횟수', value: `${arrayTrace.nonContiguousJumps}회` },
    ],
    observationNote: cur.explanation,
    reproduceUrl: '',
  };
}

export default function TypesAndArraysPreset({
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
    params: parseTypesArraysParams(initialParams),
    rgbChannel: 'R',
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
          params: parseTypesArraysParams(nextInitial),
          rgbChannel: 'R',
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
  const rgbChannel = state.rgbChannel;

  const floatCmp = useMemo(
    () => compareFloatAddition(params.floatA, params.floatB),
    [params.floatA, params.floatB],
  );
  const bitsA = useMemo(() => inspectFloat64Bits(params.floatA), [params.floatA]);
  const bitsB = useMemo(() => inspectFloat64Bits(params.floatB), [params.floatB]);
  const bitsSum = useMemo(() => inspectFloat64Bits(floatCmp.jsSum), [floatCmp.jsSum]);

  const castRes = useMemo(
    () => evaluateCastAndOps(params.castInput, params.castTarget),
    [params.castInput, params.castTarget],
  );

  const arrayTrace = useMemo(
    () => traceArray2DTraversal(3, 4, params.traversal),
    [params.traversal],
  );

  const player = useStepPlayer(arrayTrace.steps.length, 480);
  const resetPlayer = player.reset;

  const playbackInputKey = `${resetSignal}:${params.mode}:${params.traversal}`;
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
    if (params.mode === 'arrays-2d') {
      callbacksRef.current.onPlaybackChange?.(stepPlayback);
    } else {
      callbacksRef.current.onPlaybackChange?.(null);
    }
  }, [params.mode, stepPlayback, resetSignal, state.resetSignal, isStateSynced]);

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

  const stepIdx = Math.min(player.currentStep, arrayTrace.steps.length - 1);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary(
        state.params,
        state.propSeed,
        floatCmp,
        castRes,
        arrayTrace,
        stepIdx,
        rgbChannel,
      ),
    );
  }, [
    state.params,
    state.resetSignal,
    state.propSeed,
    resetSignal,
    seed,
    isStateSynced,
    floatCmp,
    castRes,
    arrayTrace,
    stepIdx,
    rgbChannel,
  ]);

  const updateParams = useCallback(
    (updater: (prev: TypesArraysParams) => TypesArraysParams) => {
      setState((prev) => ({ ...prev, params: updater(prev.params) }));
    },
    [],
  );

  const curArrayStep = arrayTrace.steps[stepIdx];
  const visitedSet = useMemo(
    () => new Set(curArrayStep.visitedIndices),
    [curArrayStep.visitedIndices],
  );
  const chIdx = RGB_CHANNEL_INDEX[rgbChannel];
  const { tabProps, panelProps } = useLabTabs(MODE_TABS, params.mode, (mode) =>
    updateParams((prev) => ({ ...prev, mode })),
  );

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id="types-and-arrays"
      className="space-y-5 text-[#111111]"
    >
      {/* 3개 하위 모드 탭 */}
      <div
        role="tablist"
        aria-label="자료형과 배열 탐구 모드"
        className="grid grid-cols-1 gap-2 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-2 sm:grid-cols-3"
      >
        {MODE_TABS.map((tab, index) => {
          const active = params.mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              {...tabProps(index)}
              className={`min-h-[44px] rounded-lg px-3 py-2 text-[14px] font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[#1a4be0] text-[#ffffff]'
                  : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 모드 1: 실수 표현의 오차 */}
      <div {...panelProps('float-precision')} className="space-y-4">
        {params.mode === 'float-precision' && <>
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 space-y-3">
            <p className={presentationMode ? 'text-[17px] text-[#595959]' : 'text-base text-[#595959]'}>
              컴퓨터는 실수를 2진 부동소수점(IEEE-754 64비트)으로 저장합니다. 0.1처럼 분모가 2의 거듭제곱이 아닌 소수는 무한소수로 반올림되어 미세한 오차가 생깁니다.
            </p>
            <div className="flex flex-wrap gap-2">
              {FLOAT_QUICK_PRESETS.map((p) => {
                const active = params.floatA === p.a && params.floatB === p.b;
                return (
                  <button
                    key={p.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, floatA: p.a, floatB: p.b }))
                    }
                    className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-[13px] font-medium tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[#1a4be0] text-[#ffffff] border-[#1a4be0] underline underline-offset-4'
                        : 'bg-[#ffffff] text-[#111111] border-[#737373] hover:bg-[#e9edf7]'
                    }`}
                  >
                    {p.label} ({p.tag})
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
                <div className="flex justify-between text-[14px]">
                  <label htmlFor="ta-float-a" className="font-medium">
                    실수 A
                  </label>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {params.floatA}
                  </span>
                </div>
                <input
                  id="ta-float-a"
                  type="range"
                  min={-5}
                  max={5}
                  step={0.05}
                  value={params.floatA}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      floatA: clampFloat(
                        Number(Number(e.target.value).toFixed(2)),
                        -10,
                        10,
                        prev.floatA,
                      ),
                    }))
                  }
                  className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
                />
              </div>
              <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
                <div className="flex justify-between text-[14px]">
                  <label htmlFor="ta-float-b" className="font-medium">
                    실수 B
                  </label>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {params.floatB}
                  </span>
                </div>
                <input
                  id="ta-float-b"
                  type="range"
                  min={-5}
                  max={5}
                  step={0.05}
                  value={params.floatB}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      floatB: clampFloat(
                        Number(Number(e.target.value).toFixed(2)),
                        -10,
                        10,
                        prev.floatB,
                      ),
                    }))
                  }
                  className="mt-1 w-full min-h-[44px] accent-[#1a4be0] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* 비교 결과 카드 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <p className="text-[13px] text-[#595959]">실제 계산 결과 (A + B)</p>
              <p className="mt-1 font-mono text-[16px] font-medium tabular-nums break-all text-[#111111]">
                {floatCmp.jsSumDisplay}
              </p>
            </div>
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <p className="text-[13px] text-[#595959]">10진수 기대값</p>
              <p className="mt-1 font-mono text-[16px] font-medium tabular-nums break-all text-[#1a4be0]">
                {floatCmp.expectedDecimalString}
              </p>
            </div>
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <p className="text-[13px] text-[#595959]">단순 비교 (===)</p>
              <p className="mt-1">
                <span
                  className={`inline-block rounded px-2.5 py-0.5 font-mono text-[14px] font-medium ${
                    floatCmp.strictEqual
                      ? 'bg-[#e9edf7] text-[#1a4be0]'
                      : 'bg-[#111111] text-[#ffffff]'
                  }`}
                >
                  {floatCmp.strictEqual ? 'True (정확)' : 'False (오차 발생)'}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <p className="text-[13px] text-[#595959]">허용 오차 비교 (ε=1e-9)</p>
              <p className="mt-1 font-mono text-[14px] tabular-nums text-[#111111]">
                <span className="inline-block rounded bg-[#e9edf7] px-2 py-0.5 font-medium text-[#1a4be0]">
                  {floatCmp.withinEpsilon ? 'True' : 'False'}
                </span>{' '}
                <span className="text-[13px] text-[#595959]">
                  (|차이|={floatCmp.absErrorDisplay})
                </span>
              </p>
            </div>
          </div>

          {/* 64비트 IEEE-754 분해 */}
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-medium text-[#111111]">
                IEEE-754 64비트 구조 (부호 1 + 지수 11 + 가수 52)
              </h3>
              <div className="flex flex-wrap gap-2 text-[13px]">
                <span className="rounded bg-[#111111] px-2 py-0.5 text-[#ffffff]">
                  부호(1)
                </span>
                <span className="rounded bg-[#1a4be0] px-2 py-0.5 text-[#ffffff]">
                  지수(11)
                </span>
                <span className="rounded bg-[#e9edf7] px-2 py-0.5 text-[#111111]">
                  가수(52)
                </span>
              </div>
            </div>
            {[
              { label: `A = ${params.floatA}`, info: bitsA },
              { label: `B = ${params.floatB}`, info: bitsB },
              { label: `A + B = ${floatCmp.jsSumDisplay}`, info: bitsSum },
            ].map(({ label, info }) => (
              <div
                key={label}
                className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-mono font-medium text-[#111111]">{label}</span>
                  <span className="tabular-nums text-[#595959]">
                    지수 {info.biasedExponent} - 1023 ={' '}
                    {info.unbiasedExponent ?? '특수값'}
                  </span>
                </div>
                <div className="overflow-x-auto font-mono text-[13px] leading-6">
                  <div className="flex min-w-0 flex-wrap gap-1 break-all">
                    <span className="rounded bg-[#111111] px-1.5 py-0.5 text-[#ffffff]">
                      {info.signBit}
                    </span>
                    <span className="rounded bg-[#1a4be0] px-1.5 py-0.5 text-[#ffffff]">
                      {info.exponentBits}
                    </span>
                    <span className="rounded bg-[#e9edf7] px-1.5 py-0.5 text-[#111111]">
                      {info.mantissaBits}
                    </span>
                  </div>
                </div>
                <p className="font-mono text-[13px] break-all text-[#595959]">
                  정확한 저장값: {info.exactDecimalString}
                </p>
              </div>
            ))}
          </div>
        </>}
      </div>

      {/* 모드 2: 변수·기본 자료형·변환·연산자·컬렉션 */}
      <div {...panelProps('types-and-cast')} className="space-y-4">
        {params.mode === 'types-and-cast' && <>
          {/* 기본 자료형 4종 */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {BASIC_TYPE_CARDS.map((card) => (
              <div
                key={card.name}
                className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[15px] font-semibold text-[#1a4be0]">
                    {card.name}
                  </span>
                  <span className="text-[13px] text-[#595959]">{card.ko}</span>
                </div>
                <p className="font-mono text-[13px] text-[#111111]">{card.example}</p>
                <p className="text-[13px] text-[#595959]">{card.desc}</p>
              </div>
            ))}
          </div>

          {/* 자료형 변환 실험기 */}
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 space-y-4">
            <h3 className="text-[16px] font-medium text-[#111111]">
              자료형 변환(Casting) 실험
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="ta-cast-input" className="block text-[14px] font-medium">
                  입력 문자열 (최대 {MAX_CAST_INPUT_LENGTH}자)
                </label>
                <input
                  id="ta-cast-input"
                  type="text"
                  maxLength={MAX_CAST_INPUT_LENGTH}
                  value={params.castInput}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      castInput: e.target.value.slice(0, MAX_CAST_INPUT_LENGTH),
                    }))
                  }
                  placeholder='예: 42, 3.14, hello, 0'
                  className="min-h-[44px] w-full rounded-lg border border-[rgba(17,17,17,0.28)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['42', '3.14', 'hello', '0', ''].map((sample) => (
                    <button
                      key={sample === '' ? 'empty' : sample}
                      type="button"
                      onClick={() =>
                        updateParams((prev) => ({ ...prev, castInput: sample }))
                      }
                      className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-2.5 font-mono text-[13px] text-[#111111] cursor-pointer hover:bg-[#e9edf7]"
                    >
                      {sample === '' ? '"" (빈값)' : `"${sample}"`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[14px] font-medium">목표 자료형</span>
                <div className="grid grid-cols-2 gap-2">
                  {CAST_TARGETS.map((t) => {
                    const active = params.castTarget === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateParams((prev) => ({ ...prev, castTarget: t }))
                        }
                        className={`min-h-[44px] rounded-lg font-mono text-[14px] font-medium cursor-pointer ${
                          active
                            ? 'bg-[#1a4be0] text-[#ffffff]'
                            : 'bg-[#f4f4f4] text-[#111111] border border-[rgba(17,17,17,0.12)]'
                        }`}
                      >
                        {t}()
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div
              aria-live="polite"
              className={`rounded-lg p-3 space-y-1 ${
                castRes.ok
                  ? 'bg-[#e9edf7] text-[#111111]'
                  : 'border border-[#111111] bg-[#f4f4f4] text-[#111111]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 font-mono text-[15px]">
                <span>{castRes.pythonExpr}</span>
                <span aria-hidden="true">→</span>
                {castRes.ok ? (
                  <span className="font-semibold text-[#1a4be0] break-all">
                    {castRes.outputDisplay}
                  </span>
                ) : (
                  <span className="rounded bg-[#111111] px-2 py-0.5 text-[13px] text-[#ffffff]">
                    {castRes.errorType}
                  </span>
                )}
              </div>
              {!castRes.ok && castRes.errorMessage && (
                <p className="text-[14px] font-medium text-[#111111]">
                  {castRes.errorMessage}
                </p>
              )}
              <p className="text-[14px] text-[#595959]">{castRes.note}</p>
            </div>

            {/* 문자열 연결 vs 숫자 덧셈 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                <p className="text-[13px] text-[#595959]">문자열 연결 (str + str)</p>
                <p className="mt-1 font-mono text-[15px] font-medium break-all">
                  {castRes.concatVsAdd.strExpr} = {castRes.concatVsAdd.strResult}
                </p>
              </div>
              <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-3">
                <p className="text-[13px] text-[#1a4be0]">숫자 덧셈 (변환 후)</p>
                <p className="mt-1 font-mono text-[15px] font-medium tabular-nums break-all">
                  {castRes.concatVsAdd.numExpr} = {castRes.concatVsAdd.numResult}
                </p>
              </div>
            </div>
          </div>

          {/* 연산자 예시 + 컬렉션 4종 비교 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <h3 className="mb-3 text-[15px] font-medium text-[#111111]">
                산술 · 비교 · 논리 연산자
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[rgba(17,17,17,0.12)] text-[13px] text-[#595959]">
                      <th className="py-2 pr-2 font-medium">분류</th>
                      <th className="py-2 pr-2 font-medium">연산식</th>
                      <th className="py-2 pr-2 font-medium">결과</th>
                      <th className="py-2 font-medium">의미</th>
                    </tr>
                  </thead>
                  <tbody>
                    {castRes.operatorExamples.map((op) => (
                      <tr
                        key={op.expr}
                        className="border-b border-[rgba(17,17,17,0.12)] last:border-b-0"
                      >
                        <td className="py-2 pr-2 text-[13px] text-[#595959]">
                          {op.category}
                        </td>
                        <td className="py-2 pr-2 font-mono whitespace-nowrap">
                          {op.expr}
                        </td>
                        <td className="py-2 pr-2 font-mono font-medium tabular-nums text-[#1a4be0]">
                          {op.result}
                        </td>
                        <td className="py-2 text-[13px] text-[#595959]">
                          {op.meaning}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <h3 className="mb-3 text-[15px] font-medium text-[#111111]">
                여러 값을 담는 자료형 비교 (컬렉션 4종)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[rgba(17,17,17,0.12)] text-[#595959]">
                      <th className="py-2 pr-2 font-medium">자료형</th>
                      <th className="py-2 pr-2 font-medium">표기 예</th>
                      <th className="py-2 pr-2 font-medium">순서</th>
                      <th className="py-2 pr-2 font-medium">수정</th>
                      <th className="py-2 font-medium">중복</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COLLECTION_TYPE_CARDS.map((c) => (
                      <tr
                        key={c.name}
                        className="border-b border-[rgba(17,17,17,0.12)] last:border-b-0"
                      >
                        <td className="py-2 pr-2 font-mono font-semibold text-[#1a4be0] whitespace-nowrap">
                          {c.name} ({c.ko})
                        </td>
                        <td className="py-2 pr-2 font-mono whitespace-nowrap">
                          {c.syntax}
                        </td>
                        <td className="py-2 pr-2 whitespace-nowrap">{c.ordered}</td>
                        <td className="py-2 pr-2 whitespace-nowrap">{c.mutable}</td>
                        <td className="py-2 whitespace-nowrap">{c.duplicates}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>}
      </div>

      {/* 모드 3: 1D 선형 메모리 + 2D 순회 + 3D RGB 텐서 */}
      <div {...panelProps('arrays-2d')} className="space-y-4">
        {params.mode === 'arrays-2d' && <>
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-medium text-[#111111]">
                2차원 배열 순회 순서 (하단 재생 바로 단계 실행)
              </h3>
              <div className="flex gap-2">
                {(['row-major', 'col-major'] as const).map((ord) => {
                  const active = params.traversal === ord;
                  return (
                    <button
                      key={ord}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateParams((prev) => ({ ...prev, traversal: ord }))
                      }
                      className={`min-h-[44px] rounded-lg px-3 text-[14px] font-medium cursor-pointer ${
                        active
                          ? 'bg-[#1a4be0] text-[#ffffff]'
                          : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)]'
                      }`}
                    >
                      {ord === 'row-major'
                        ? '행 우선 (stride +1)'
                        : `열 우선 (stride +${arrayTrace.cols})`}
                    </button>
                  );
                })}
              </div>
            </div>
            <p aria-live="polite" className="text-base text-[#111111]">
              {curArrayStep.explanation}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* 2D 격자 */}
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <h4 className="mb-3 text-[15px] font-medium text-[#111111]">
                2차원 배열 arr[{arrayTrace.rows}][{arrayTrace.cols}] (좌석표·성적표 구조)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1.5 text-center font-mono text-[14px] tabular-nums">
                  <thead>
                    <tr className="text-[13px] text-[#595959]">
                      <th className="py-1 font-normal">r \ c</th>
                      {Array.from({ length: arrayTrace.cols }, (_, c) => (
                        <th key={c} className="py-1 font-medium">
                          [{c}]
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {arrayTrace.matrix.map((rowVals, r) => (
                      <tr key={r}>
                        <th className="pr-1 text-[13px] font-medium text-[#595959]">
                          [{r}]
                        </th>
                        {rowVals.map((val, c) => {
                          const lin = r * arrayTrace.cols + c;
                          const isCurrent = lin === curArrayStep.linearIndex;
                          const isVisited = visitedSet.has(lin);
                          return (
                            <td
                              key={c}
                              className={`rounded-lg px-2 py-3 transition-colors ${
                                isCurrent
                                  ? 'bg-[#1a4be0] text-[#ffffff] font-semibold'
                                  : isVisited
                                    ? 'bg-[#dbe5ff] text-[#111111]'
                                    : 'bg-[#f4f4f4] text-[#595959]'
                              }`}
                            >
                              <div>{val}</div>
                              <div className="text-[13px]">#{lin}</div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 1D 실제 메모리 매핑 */}
            <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 space-y-3">
              <h4 className="text-[15px] font-medium text-[#111111]">
                1차원 선형 메모리 배치 (오프셋 = r × {arrayTrace.cols} + c)
              </h4>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 font-mono text-[13px] tabular-nums">
                {arrayTrace.flatMemory.map((cell) => {
                  const isCurrent = cell.linearIndex === curArrayStep.linearIndex;
                  const isVisited = visitedSet.has(cell.linearIndex);
                  return (
                    <div
                      key={cell.linearIndex}
                      className={`rounded-lg p-2 text-center ${
                        isCurrent
                          ? 'bg-[#1a4be0] text-[#ffffff] font-semibold'
                          : isVisited
                            ? 'bg-[#dbe5ff] text-[#111111]'
                            : 'bg-[#f4f4f4] text-[#595959]'
                      }`}
                    >
                      <div>[{cell.linearIndex}]</div>
                      <div className="text-[14px] font-medium">{cell.value}</div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[14px] text-[#595959]">
                비연속 점프: <strong className="tabular-nums text-[#111111]">{arrayTrace.nonContiguousJumps}회</strong> — 행 우선 순회는 인접 메모리를 연속(+1)으로 읽어 캐시 효율이 높습니다.
              </p>
            </div>
          </div>

          {/* 3차원 RGB 이미지 텐서 [2][3][3] */}
          <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[15px] font-medium text-[#111111]">
                  3차원 이상 구조: 컬러 이미지 텐서 img[2][3][3]
                </h4>
                <p className="text-[14px] text-[#595959]">
                  다차원 활용 예: 2D(흑백 영상·좌석표) → 3D(행×열×RGB 채널) → 4D(동영상 프레임 묶음)
                </p>
              </div>
              <div className="flex gap-2">
                {RGB_CHANNELS.map((ch) => {
                  const active = rgbChannel === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setState((prev) => ({ ...prev, rgbChannel: ch }))
                      }
                      className={`min-h-[44px] rounded-lg px-3.5 font-mono text-[14px] font-medium cursor-pointer ${
                        active
                          ? 'bg-[#1a4be0] text-[#ffffff]'
                          : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)]'
                      }`}
                    >
                      {ch} [{RGB_CHANNEL_INDEX[ch]}]
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[420px] grid-cols-3 gap-2 font-mono text-[13px] tabular-nums">
                {RGB_TENSOR_2X3X3.map((row, r) =>
                  row.map((cell, c) => {
                    const v = cell.rgb[chIdx];
                    return (
                      <div
                        key={`${r}-${c}`}
                        className={`min-w-0 rounded-lg border border-[rgba(17,17,17,0.12)] p-3 ${getIntensityCellStyle(v)}`}
                      >
                        <div className="text-[13px]">
                          {cell.label} · img[{r}][{c}][{chIdx}]
                        </div>
                        <div className="mt-1 text-[16px] font-semibold">
                          {rgbChannel} = {v}
                        </div>
                        <div className="mt-0.5 text-[13px]">
                          ({cell.rgb[0]}, {cell.rgb[1]}, {cell.rgb[2]})
                        </div>
                      </div>
                    );
                  }),
                )}
              </div>
            </div>
          </div>
        </>}
      </div>
    </section>
  );
}
