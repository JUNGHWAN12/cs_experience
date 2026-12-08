import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CNN_GRID_SIZE,
  CNN_IMAGES,
  CNN_IMAGE_IDS,
  CNN_KERNELS,
  CNN_KERNEL_IDS,
  CNN_TOTAL_STEPS,
  LAB_ID,
  LAB_TITLE,
  PRESET_LABELS,
  computeFeatureMap,
  computeMaxPooling2x2,
  createCnnImagePixels,
  formatCnnValue,
  getActiveKernelSpec,
  parseCnnFilterParams,
  type CnnFilterParams,
  type CnnImageId,
  type CnnKernelId,
} from '../engine';

interface ScopedCnnState {
  readonly scopeKey: string;
  readonly params: CnnFilterParams;
  readonly pixels: readonly number[];
  readonly edited: boolean;
}

const CUSTOM_WEIGHT_CHOICES: readonly number[] = [-2, -1, 0, 1, 2];

const QUADRANT_LABELS: readonly string[] = [
  '좌상 (Q1)',
  '우상 (Q2)',
  '좌하 (Q3)',
  '우하 (Q4)',
];

function createScopedState(
  scopeKey: string,
  rawInitial: unknown,
): ScopedCnnState {
  const params = parseCnnFilterParams(rawInitial);
  return {
    scopeKey,
    params,
    pixels: createCnnImagePixels(params.imageId),
    edited: false,
  };
}

function toParamsRecord(params: CnnFilterParams): Record<string, unknown> {
  return {
    kernel: params.kernel,
    imageId: params.imageId,
    applyRelu: params.applyRelu,
    customKernel: [...params.customKernel],
  };
}

function formatSignedInt(value: number): string {
  if (value === 0) return '0';
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

function getFeatureCellColors(
  value: number,
  maxAbs: number,
): { bg: string; text: string; isNegative: boolean } {
  if (Math.abs(value) < 1e-9 || maxAbs <= 0) {
    return { bg: 'bg-[#f4f4f4]', text: 'text-[#595959]', isNegative: false };
  }
  const ratio = Math.abs(value) / maxAbs;
  if (value > 0) {
    if (ratio >= 0.65) {
      return { bg: 'bg-[#1a4be0]', text: 'text-[#ffffff]', isNegative: false };
    }
    return { bg: 'bg-[#dbe5ff]', text: 'text-[#111111]', isNegative: false };
  }
  return { bg: 'bg-[#e9edf7]', text: 'text-[#111111]', isNegative: true };
}

export default function CnnFilterPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedCnnState>(() =>
    createScopedState(scopeKey, initialParams),
  );

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Effect 1: Post-render ref sync ONLY
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Effect 2: Re-hydrate cleanly on resetSignal / preset scope changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) =>
      prev.scopeKey === scopeKey
        ? prev
        : createScopedState(scopeKey, nextInitial),
    );
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;
  const { params, pixels, edited } = state;

  const activeKernel = useMemo(() => getActiveKernelSpec(params), [params]);

  const featureResult = useMemo(
    () =>
      computeFeatureMap(
        pixels,
        activeKernel.weights,
        activeKernel.divisor,
        params.applyRelu,
      ),
    [pixels, activeKernel.weights, activeKernel.divisor, params.applyRelu],
  );

  const poolCells = useMemo(
    () => computeMaxPooling2x2(featureResult.featureMap),
    [featureResult.featureMap],
  );

  const player = useStepPlayer(CNN_TOTAL_STEPS, 480);
  const resetPlayer = player.reset;

  useEffect(() => {
    resetPlayer();
  }, [scopeKey, params.kernel, params.imageId, resetPlayer]);

  const activeStep =
    featureResult.steps[
      Math.min(player.currentStep, featureResult.steps.length - 1)
    ];

  const activePoolIndex =
    Math.floor(activeStep.outRow / 2) * 2 + Math.floor(activeStep.outCol / 2);

  const globalPoolMax = useMemo(() => {
    let best = -Infinity;
    for (const cell of poolCells) {
      if (cell.maxValue > best) {
        best = cell.maxValue;
      }
    }
    return Number.isFinite(best) ? best : 0;
  }, [poolCells]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `(${activeStep.outRow}, ${activeStep.outCol}) · ${player.currentStep + 1} / ${player.totalSteps}`,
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
      activeStep.outRow,
      activeStep.outCol,
    ],
  );

  // Effect 3: Emit playback state (always re-emits on resetSignal / scopeKey even at step 0)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [isSynced, scopeKey, resetSignal, stepPlayback]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Effect 4: Emit URL params (STRICTLY decoupled from player.currentStep!)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), seed);
  }, [isSynced, scopeKey, params, seed]);

  const summary = useMemo<LabExperimentSummary>(() => {
    const imgLabel = CNN_IMAGES[params.imageId].label;
    const rawDisplay =
      activeKernel.divisor > 1
        ? `${activeStep.rawSum} ÷ ${activeKernel.divisor} = ${formatCnnValue(activeStep.normalized, activeKernel.divisor)}`
        : formatCnnValue(activeStep.normalized, 1);

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['cnn-filter'],
      seed,
      params: [
        { label: '합성곱 커널', value: activeKernel.meta.label },
        {
          label: '입력 패턴 (6×6)',
          value: edited ? `${imgLabel} (사용자 편집)` : imgLabel,
        },
        {
          label: 'ReLU 활성화',
          value: params.applyRelu ? '적용 (max(0, z))' : '미적용 (원본)',
        },
      ],
      metrics: [
        {
          label: '현재 출력 위치',
          value: `행 ${activeStep.outRow}, 열 ${activeStep.outCol} (${player.currentStep + 1} / ${CNN_TOTAL_STEPS})`,
        },
        { label: '현재 가중합', value: rawDisplay },
        {
          label: '현재 특징 맵 출력',
          value: formatCnnValue(activeStep.activated, activeKernel.divisor),
        },
        {
          label: 'ReLU 0 억제 칸 수',
          value: params.applyRelu
            ? `${featureResult.zeroedByReluCount} / ${CNN_TOTAL_STEPS}칸`
            : '미적용',
        },
        {
          label: '2×2 최대 풀링 최댓값',
          value: formatCnnValue(globalPoolMax, activeKernel.divisor),
        },
      ],
      observationNote: `6×6 ${imgLabel} 패턴에 ${activeKernel.meta.label} 3×3 커널을 적용해 4×4 특징 맵과 2×2 최대 풀링을 계산했습니다. 현재 (${activeStep.outRow}, ${activeStep.outCol}) 출력값은 ${formatCnnValue(activeStep.activated, activeKernel.divisor)}입니다.`,
      reproduceUrl: '',
    };
  }, [
    params.imageId,
    params.applyRelu,
    edited,
    seed,
    activeKernel.meta.label,
    activeKernel.divisor,
    activeStep,
    player.currentStep,
    featureResult.zeroedByReluCount,
    globalPoolMax,
  ]);

  // Effect 5: Emit summary (re-emits on resetSignal / scopeKey)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const handleSelectImage = useCallback((imageId: CnnImageId) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, imageId },
      pixels: createCnnImagePixels(imageId),
      edited: false,
    }));
  }, []);

  const handleClearPixels = useCallback(() => {
    setState((prev) => ({
      ...prev,
      pixels: new Array<number>(CNN_GRID_SIZE * CNN_GRID_SIZE).fill(0),
      edited: true,
    }));
  }, []);

  const handleTogglePixel = useCallback((index: number) => {
    setState((prev) => {
      const next = [...prev.pixels];
      next[index] = next[index] > 0 ? 0 : 1;
      return {
        ...prev,
        pixels: next,
        edited: true,
      };
    });
  }, []);

  const handleSelectKernel = useCallback((kernel: CnnKernelId) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, kernel },
    }));
  }, []);

  const handleToggleRelu = useCallback(() => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, applyRelu: !prev.params.applyRelu },
    }));
  }, []);

  const handleCustomWeightChange = useCallback(
    (weightIndex: number, nextWeight: number) => {
      setState((prev) => {
        const nextKernel = [...prev.params.customKernel];
        nextKernel[weightIndex] = nextWeight;
        return {
          ...prev,
          params: {
            ...prev.params,
            kernel: 'custom',
            customKernel: nextKernel,
          },
        };
      });
    },
    [],
  );

  const activePixelCount = useMemo(
    () => pixels.reduce((sum, v) => sum + (v > 0 ? 1 : 0), 0),
    [pixels],
  );

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      className={presentationMode ? 'space-y-6' : 'space-y-5'}
    >
      {/* Controls Card */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Input pattern selector */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-[var(--p-muted)]">
              6×6 입력 패턴
            </span>
            <div
              role="group"
              aria-label="입력 픽셀 패턴 선택"
              className="flex flex-wrap gap-2"
            >
              {CNN_IMAGE_IDS.map((imgId) => {
                const selected = params.imageId === imgId && !edited;
                return (
                  <button
                    key={imgId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectImage(imgId)}
                    className={`min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-sm font-medium ${
                      selected
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {CNN_IMAGES[imgId].label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleClearPixels}
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#595959] hover:border-[#111111] hover:text-[#111111]"
              >
                모두 비우기
              </button>
            </div>
          </div>

          {/* ReLU Toggle */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-[var(--p-muted)]">
              비선형 활성화
            </span>
            <button
              type="button"
              aria-pressed={params.applyRelu}
              onClick={handleToggleRelu}
              className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium ${
                params.applyRelu
                  ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                  : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
              }`}
            >
              ReLU max(0, z): {params.applyRelu ? '켜짐' : '꺼짐'}
            </button>
          </div>
        </div>

        {/* Kernel selector */}
        <div className="space-y-1.5 border-t border-[var(--p-line)] pt-3">
          <span className="block text-[13px] font-medium text-[var(--p-muted)]">
            3×3 합성곱 커널 (필터)
          </span>
          <div
            role="group"
            aria-label="합성곱 커널 선택"
            className="flex flex-wrap gap-2"
          >
            {CNN_KERNEL_IDS.map((kId) => {
              const selected = params.kernel === kId;
              return (
                <button
                  key={kId}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectKernel(kId)}
                  className={`min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-sm font-medium ${
                    selected
                      ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                  }`}
                >
                  {CNN_KERNELS[kId].shortLabel}
                </button>
              );
            })}
          </div>
          <p className="m-0 pt-1 text-base text-[#111111]">
            {activeKernel.meta.description}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
          <div className="text-[13px] text-[var(--p-muted)]">합성곱 단계</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
            {player.currentStep + 1} / {CNN_TOTAL_STEPS}{' '}
            <span className="text-[13px] font-normal text-[#595959]">
              ({activeStep.outRow},{activeStep.outCol})
            </span>
          </div>
        </div>
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
          <div className="text-[13px] text-[var(--p-muted)]">
            가중합 {activeKernel.divisor > 1 ? `(÷${activeKernel.divisor})` : ''}
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
            {activeKernel.divisor > 1
              ? `${activeStep.rawSum}/9 = ${formatCnnValue(activeStep.normalized, activeKernel.divisor)}`
              : formatCnnValue(activeStep.normalized, 1)}
          </div>
        </div>
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
          <div className="text-[13px] text-[var(--p-muted)]">
            특징 맵 출력 {activeStep.clampedByRelu ? '(ReLU→0)' : ''}
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1a4be0]">
            {formatCnnValue(activeStep.activated, activeKernel.divisor)}
          </div>
        </div>
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
          <div className="text-[13px] text-[var(--p-muted)]">
            2×2 최대 풀링 최댓값
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
            {formatCnnValue(globalPoolMax, activeKernel.divisor)}
          </div>
        </div>
      </div>

      {/* Main Pipeline Grid: Input 6x6 + Kernel 3x3 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 6x6 Input Pixel Grid */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              1. 입력 이미지 (6×6 픽셀)
            </h2>
            <span className="font-mono text-[13px] tabular-nums text-[#595959]">
              활성 픽셀 {activePixelCount} / 36
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div
              role="group"
              aria-label="6곱하기6 입력 픽셀 격자. 각 칸을 클릭해 0과 1을 전환합니다."
              className="mx-auto grid w-fit grid-cols-6 gap-1"
            >
              {pixels.map((val, idx) => {
                const r = Math.floor(idx / CNN_GRID_SIZE);
                const c = idx % CNN_GRID_SIZE;
                const inPatch =
                  r >= activeStep.outRow &&
                  r < activeStep.outRow + 3 &&
                  c >= activeStep.outCol &&
                  c < activeStep.outCol + 3;
                const isCenter =
                  r === activeStep.outRow + 1 && c === activeStep.outCol + 1;
                const isOn = val > 0;

                // Use ring-* exclusively (no conflicting border-* utility classes)
                const ringClass = isCenter
                  ? 'ring-2 ring-inset ring-[#1a4be0]'
                  : inPatch
                    ? 'ring-2 ring-inset ring-[#1a4be0]'
                    : 'ring-1 ring-inset ring-[rgba(17,17,17,0.12)]';

                const fillClass = isOn
                  ? 'bg-[#111111] text-[#ffffff]'
                  : inPatch
                    ? 'bg-[#e9edf7] text-[#111111]'
                    : 'bg-[#f4f4f4] text-[#595959]';

                return (
                  <button
                    key={`px-${r}-${c}`}
                    type="button"
                    aria-pressed={isOn}
                    aria-label={`입력 픽셀 행 ${r} 열 ${c}, 값 ${val}${inPatch ? ', 현재 3곱하기3 수용 영역' : ''}`}
                    onClick={() => handleTogglePixel(idx)}
                    className={`relative flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-[4px] border-0 font-mono text-sm font-semibold tabular-nums transition-colors ${fillClass} ${ringClass}`}
                  >
                    <span>{val}</span>
                    {isCenter && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#1a4be0]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="m-0 text-[13px] text-[#595959]">
            칸을 클릭해 <strong className="text-[#111111]">0(배경)</strong> ↔{' '}
            <strong className="text-[#111111]">1(선)</strong>을 전환하세요. 파란
            테두리 3×3 영역이 현재 수용 영역(중심 행 {activeStep.outRow + 1}, 열{' '}
            {activeStep.outCol + 1})입니다.
          </p>
        </div>

        {/* 3x3 Convolution Kernel */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              2. 합성곱 커널 (3×3)
            </h2>
            {activeKernel.divisor > 1 && (
              <span className="rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#dbe5ff] px-2.5 py-0.5 font-mono text-[13px] font-semibold text-[#111111]">
                ÷ {activeKernel.divisor} 정규화
              </span>
            )}
          </div>

          {params.kernel === 'custom' ? (
            <div
              role="group"
              aria-label="사용자 정의 3곱하기3 커널 가중치 설정"
              className="mx-auto grid w-fit grid-cols-3 gap-2"
            >
              {params.customKernel.map((w, idx) => {
                const kr = Math.floor(idx / 3);
                const kc = idx % 3;
                return (
                  <select
                    key={`ck-${kr}-${kc}`}
                    aria-label={`커널 행 ${kr} 열 ${kc} 가중치`}
                    value={w}
                    onChange={(e) =>
                      handleCustomWeightChange(idx, Number(e.target.value))
                    }
                    className={`min-h-[44px] w-[76px] rounded-[var(--r-sm)] border px-2 text-center font-mono text-sm font-semibold tabular-nums ${
                      w > 0
                        ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                        : w < 0
                          ? 'border-dashed border-[#595959] bg-[#e9edf7] text-[#111111]'
                          : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]'
                    }`}
                  >
                    {CUSTOM_WEIGHT_CHOICES.map((choice) => (
                      <option key={choice} value={choice}>
                        {formatSignedInt(choice)}
                      </option>
                    ))}
                  </select>
                );
              })}
            </div>
          ) : (
            <div
              role="group"
              aria-label={`${activeKernel.meta.label} 3곱하기3 가중치 행렬`}
              className="mx-auto grid w-fit grid-cols-3 gap-2"
            >
              {activeKernel.weights.map((w, idx) => {
                const kr = Math.floor(idx / 3);
                const kc = idx % 3;
                const cellStyle =
                  w > 0
                    ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                    : w < 0
                      ? 'border-dashed border-[#595959] bg-[#e9edf7] text-[#111111]'
                      : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]';
                return (
                  <div
                    key={`kw-${kr}-${kc}`}
                    className={`flex h-14 w-14 flex-col items-center justify-center rounded-[var(--r-sm)] border font-mono text-base font-semibold tabular-nums ${cellStyle}`}
                  >
                    <span>{formatSignedInt(w)}</span>
                  </div>
                );
              })}
            </div>
          )}

          <p className="m-0 text-[13px] text-[#595959]">
            {activeKernel.divisor > 1
              ? '9개 칸에 모두 1을 곱해 더한 뒤 9로 나누어(×1/9) 평균 밝기를 유지합니다.'
              : '파란 칸은 양(+) 가중치, 점선 칸은 음(−) 가중치입니다. "사용자 정의"를 선택하면 −2~+2 사이에서 직접 편집할 수 있습니다.'}
          </p>
        </div>
      </div>

      {/* Output Grid: 4x4 Feature Map + 2x2 Max Pooling */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 4x4 Feature Map */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              3. 특징 맵 (4×4 Feature Map)
            </h2>
            <span className="text-[13px] tabular-nums text-[#595959]">
              {params.applyRelu
                ? `ReLU 음수 0 억제: ${featureResult.zeroedByReluCount}칸`
                : `범위: ${formatCnnValue(featureResult.minVal, activeKernel.divisor)} ~ ${formatCnnValue(featureResult.maxVal, activeKernel.divisor)}`}
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div
              role="group"
              aria-label="4곱하기4 특징 맵. 칸을 클릭하면 해당 합성곱 단계로 이동합니다."
              className="mx-auto grid w-fit grid-cols-4 gap-1.5"
            >
              {featureResult.steps.map((step) => {
                const isCurrent = step.stepIndex === activeStep.stepIndex;
                const colors = getFeatureCellColors(
                  step.activated,
                  featureResult.maxAbsVal,
                );
                const poolIdx =
                  Math.floor(step.outRow / 2) * 2 + Math.floor(step.outCol / 2);
                const isPoolWinner =
                  poolCells[poolIdx]?.winnerIndex === step.stepIndex;
                const ringClass = isCurrent
                  ? 'ring-2 ring-inset ring-[#1a4be0]'
                  : isPoolWinner
                    ? 'ring-1 ring-inset ring-[#111111]'
                    : 'ring-1 ring-inset ring-[rgba(17,17,17,0.12)]';

                return (
                  <button
                    key={`fm-${step.outRow}-${step.outCol}`}
                    type="button"
                    aria-pressed={isCurrent}
                    aria-label={`특징 맵 행 ${step.outRow} 열 ${step.outCol}, 출력 ${formatCnnValue(step.activated, activeKernel.divisor)}${step.clampedByRelu ? ', ReLU로 0 억제됨' : ''}`}
                    onClick={() => player.onSeek(step.stepIndex)}
                    className={`relative flex h-14 w-16 min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-[6px] border-0 font-mono text-sm font-semibold tabular-nums ${colors.bg} ${colors.text} ${ringClass}`}
                  >
                    <span>
                      {formatCnnValue(step.activated, activeKernel.divisor)}
                    </span>
                    <span
                      className={`text-[13px] font-normal ${
                        colors.text === 'text-[#ffffff]'
                          ? 'text-[#dbe5ff]'
                          : 'text-[#595959]'
                      }`}
                    >
                      Q{poolIdx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="m-0 text-[13px] text-[#595959]">
            유효(valid) 합성곱 크기: <code className="font-mono">6 − 3 + 1 = 4</code>.
            원하는 칸을 클릭하면 해당 수용 영역 단계로 바로 이동합니다.
          </p>
        </div>

        {/* 2x2 Max Pooling */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              4. 최대 풀링 (2×2 Max Pooling)
            </h2>
            <span className="font-mono text-[13px] tabular-nums text-[#595959]">
              16칸 → 4칸 (1/4)
            </span>
          </div>

          <div
            role="group"
            aria-label="2곱하기2 최대 풀링 결과"
            className="mx-auto grid w-fit grid-cols-2 gap-2.5"
          >
            {poolCells.map((cell, idx) => {
              const isRelated = idx === activePoolIndex;
              const colors = getFeatureCellColors(
                cell.maxValue,
                featureResult.maxAbsVal,
              );
              return (
                <button
                  key={`pool-${cell.poolRow}-${cell.poolCol}`}
                  type="button"
                  onClick={() => player.onSeek(cell.winnerIndex)}
                  aria-label={`${QUADRANT_LABELS[idx]} 최대 풀링 값 ${formatCnnValue(cell.maxValue, activeKernel.divisor)}, 최댓값 위치 행 ${cell.winnerRow} 열 ${cell.winnerCol}`}
                  className={`flex min-h-[76px] w-[112px] flex-col items-center justify-center rounded-[var(--r-sm)] border-0 px-2 py-2 tabular-nums ${colors.bg} ${colors.text} ${
                    isRelated
                      ? 'ring-2 ring-inset ring-[#1a4be0]'
                      : 'ring-1 ring-inset ring-[rgba(17,17,17,0.12)]'
                  }`}
                >
                  <span
                    className={`text-[13px] ${
                      colors.text === 'text-[#ffffff]'
                        ? 'text-[#dbe5ff]'
                        : 'text-[#595959]'
                    }`}
                  >
                    {QUADRANT_LABELS[idx]}
                  </span>
                  <span className="font-mono text-lg font-semibold">
                    {formatCnnValue(cell.maxValue, activeKernel.divisor)}
                  </span>
                  <span
                    className={`font-mono text-[13px] ${
                      colors.text === 'text-[#ffffff]'
                        ? 'text-[#dbe5ff]'
                        : 'text-[#595959]'
                    }`}
                  >
                    ({cell.winnerRow},{cell.winnerCol})
                  </span>
                </button>
              );
            })}
          </div>

          <p className="m-0 text-sm text-[#595959]">
            4×4 특징 맵을 4개의 2×2 구역(Q1~Q4)으로 나누어 각 구역의 최댓값만
            남김으로써 공간 크기를 줄이고(다운샘플링) 위치 변화에 덜 민감한 핵심
            특징을 유지합니다.
          </p>
        </div>
      </div>

      {/* Explicit 9-term Multiply-Accumulate (MAC) Formula Breakdown */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-[17px] font-medium text-[#111111]">
            현재 위치 ({activeStep.outRow}, {activeStep.outCol}) 곱셈-누적 9항
            계산 분해
          </h2>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#1a4be0]">
            출력 = {formatCnnValue(activeStep.activated, activeKernel.divisor)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:max-w-[420px]">
          {activeStep.terms.map((term) => {
            const nonZero = term.product !== 0;
            return (
              <div
                key={`mac-${term.kRow}-${term.kCol}`}
                className={`rounded-[var(--r-sm)] border px-2.5 py-2 text-center font-mono text-[13px] tabular-nums ${
                  term.product > 0
                    ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                    : term.product < 0
                      ? 'border-dashed border-[#595959] bg-[#e9edf7] text-[#111111]'
                      : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#595959]'
                }`}
              >
                <div>
                  {term.pixel} × ({formatSignedInt(term.weight)})
                </div>
                <div
                  className={`mt-0.5 font-semibold ${
                    nonZero ? 'text-[#111111]' : 'text-[#8a8a8a]'
                  }`}
                >
                  = {formatSignedInt(term.product)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3 font-mono text-[13px] leading-relaxed tabular-nums text-[#111111]">
          <div>
            <strong>합계 z</strong> ={' '}
            {activeStep.terms
              .map(
                (t) =>
                  `(${t.pixel}×${t.weight < 0 ? `−${Math.abs(t.weight)}` : t.weight})`,
              )
              .join(' + ')}{' '}
            ={' '}
            <strong>
              {activeStep.rawSum < 0
                ? `−${Math.abs(activeStep.rawSum)}`
                : activeStep.rawSum}
            </strong>
            {activeKernel.divisor > 1 && (
              <>
                {' '}
                → ÷ {activeKernel.divisor} ={' '}
                <strong>
                  {formatCnnValue(activeStep.normalized, activeKernel.divisor)}
                </strong>
              </>
            )}
          </div>
          {params.applyRelu && (
            <div className="mt-1 text-[#1a4be0]">
              <strong>ReLU 적용:</strong> max(0,{' '}
              {formatCnnValue(activeStep.normalized, activeKernel.divisor)}) ={' '}
              <strong>
                {formatCnnValue(activeStep.activated, activeKernel.divisor)}
              </strong>
              {activeStep.clampedByRelu ? ' (음수이므로 0으로 억제)' : ''}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
