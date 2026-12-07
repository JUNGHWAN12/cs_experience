import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ML_REGRESSION_DATASETS } from '../../../content/datasets';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  DEFAULT_GD_MAX_STEPS,
  MAX_LEARNING_RATE,
  MAX_POLY_DEGREE,
  MAX_TEST_RATIO,
  MIN_LEARNING_RATE,
  MIN_POLY_DEGREE,
  MIN_TEST_RATIO,
  STEP_TEST_RATIO,
  buildDegreeErrorCurve,
  clampInt,
  clipLineToBox,
  computeNextSeed,
  fitPolynomialRegression,
  getDataExtent,
  getRegressionDataset,
  isRegressionDatasetId,
  parseGdPolyParams,
  safeSvgCoord,
  snapLearningRate,
  snapTestRatio,
  splitTrainTest,
  traceGradientDescent,
  type DegreeErrorPoint,
  type FitClassification,
  type GdPolyParams,
  type GdPolySubMode,
  type GradientDescentStep,
  type GradientDescentTrace,
} from '../engine';

interface ScopedGdPolyState {
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: GdPolyParams;
}

const LR_CHIPS: readonly { label: string; value: number }[] = [
  { label: '느림 0.03', value: 0.03 },
  { label: '적정 0.25', value: 0.25 },
  { label: '진동 0.92', value: 0.92 },
  { label: '발산 1.08', value: 1.08 },
];

const SVG_W = 440;
const SVG_H = 290;
const PAD_L = 56;
const PAD_R = 18;
const PAD_T = 20;
const PAD_B = 44;

const GD_W_MIN = -2.4;
const GD_W_MAX = 2.4;

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '-';
  if (Math.abs(value) >= 1e5) return value.toExponential(2);
  return value.toFixed(digits);
}

function formatTick(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 100) return Math.round(val).toString();
  if (abs >= 10) return val.toFixed(0);
  return val.toFixed(1);
}

function buildTicks(min: number, max: number, count: number): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [0];
  return Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);
}

function trianglePoints(cx: number, cy: number, r: number): string {
  const top = `${safeSvgCoord(cx, 0)},${safeSvgCoord(cy - r, 0)}`;
  const left = `${safeSvgCoord(cx - r * 0.92, 0)},${safeSvgCoord(cy + r * 0.78, 0)}`;
  const right = `${safeSvgCoord(cx + r * 0.92, 0)},${safeSvgCoord(cy + r * 0.78, 0)}`;
  return `${top} ${left} ${right}`;
}

function getFitBadgeMeta(cls: FitClassification): {
  label: string;
  className: string;
} {
  if (cls === 'underfit') {
    return {
      label: '과소적합',
      className: 'border-[#595959] bg-[#f4f4f4] text-[#111111]',
    };
  }
  if (cls === 'overfit') {
    return {
      label: '과적합',
      className: 'border-[#111111] bg-[#111111] text-[#ffffff]',
    };
  }
  return {
    label: '적절',
    className: 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
  };
}

function getGdStatusLabel(status: GradientDescentStep['status']): string {
  if (status === 'diverged') return '발산 (오차 폭증)';
  if (status === 'oscillating') return '진동 (좌우 교차)';
  if (status === 'converged') return '수렴 완료';
  return '수렴 중';
}

function buildClippedCurveSegments(
  predict: (x: number) => number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  mapX: (x: number) => number,
  mapY: (y: number) => number,
  samples = 120,
): { segments: string[]; clipped: boolean } {
  const segments: string[] = [];
  let current: string[] = [];
  let clipped = false;
  let prevX = minX;
  let prevY = predict(minX);
  let prevIn = Number.isFinite(prevY) && prevY >= minY && prevY <= maxY;
  if (prevIn) {
    current.push(`${mapX(prevX)},${mapY(prevY)}`);
  } else {
    clipped = true;
  }

  for (let i = 1; i <= samples; i += 1) {
    const x = minX + ((maxX - minX) * i) / samples;
    const y = predict(x);
    const inBox = Number.isFinite(y) && y >= minY && y <= maxY;

    if (inBox) {
      if (
        !prevIn &&
        Number.isFinite(prevY) &&
        Number.isFinite(y - prevY) &&
        Math.abs(y - prevY) > 1e-12
      ) {
        const edgeY = prevY > maxY ? maxY : minY;
        const t = Math.min(1, Math.max(0, (edgeY - prevY) / (y - prevY)));
        current.push(`${mapX(prevX + t * (x - prevX))},${mapY(edgeY)}`);
      }
      current.push(`${mapX(x)},${mapY(y)}`);
    } else {
      clipped = true;
      if (
        prevIn &&
        Number.isFinite(y) &&
        Number.isFinite(y - prevY) &&
        Math.abs(y - prevY) > 1e-12
      ) {
        const edgeY = y > maxY ? maxY : minY;
        const t = Math.min(1, Math.max(0, (edgeY - prevY) / (y - prevY)));
        current.push(`${mapX(prevX + t * (x - prevX))},${mapY(edgeY)}`);
      }
      if (current.length >= 2) {
        segments.push(current.join(' '));
      }
      current = [];
    }
    prevX = x;
    prevY = y;
    prevIn = inBox;
  }

  if (current.length >= 2) {
    segments.push(current.join(' '));
  }
  return { segments, clipped };
}

function toRecord(params: GdPolyParams): Record<string, unknown> {
  return {
    degree: params.degree,
    learningRate: params.learningRate,
    subMode: params.subMode,
    datasetId: params.datasetId,
    testRatio: params.testRatio,
  };
}

function buildGdSummary(
  params: GdPolyParams,
  seed: number,
  datasetTitle: string,
  trace: GradientDescentTrace,
  step: GradientDescentStep,
  stepIdx: number,
): LabExperimentSummary {
  const total = trace.steps.length;
  return {
    labTitle: '회귀 & 경사 하강법 랩',
    presetLabel: '경사 하강법 · 다항 회귀 과적합',
    seed,
    params: [
      { label: '탐구 모드', value: '경사 하강법 (손실 함수)' },
      { label: '데이터셋', value: datasetTitle },
      { label: '학습률 (α)', value: fmt(params.learningRate, 2) },
    ],
    metrics: [
      { label: '진행 단계', value: `${stepIdx + 1} / ${total}` },
      { label: '표준화 기울기 (w)', value: `${fmt(step.w, 3)} (최적 w*=${fmt(trace.wStar, 3)})` },
      { label: '접선 기울기 (dL/dw)', value: fmt(step.grad, 3) },
      { label: '표준화 손실 L(w)', value: fmt(step.loss, 4) },
      { label: '상태 판정', value: getGdStatusLabel(step.status) },
    ],
    observationNote: trace.diverged
      ? `학습률 α=${fmt(params.learningRate, 2)}이 임계값(1.0)을 넘어 손실이 커지며 발산합니다.`
      : `학습률 α=${fmt(params.learningRate, 2)}로 단계 ${stepIdx}/${total - 1}에서 w=${fmt(step.w, 3)}, 손실 L(w)=${fmt(step.loss, 4)}입니다.`,
    reproduceUrl: '',
  };
}

function buildPolySummary(
  params: GdPolyParams,
  seed: number,
  datasetTitle: string,
  trainCount: number,
  testCount: number,
  currentPoint: DegreeErrorPoint,
  bestDegree: number,
  minTestRmse: number,
): LabExperimentSummary {
  const clsLabel = getFitBadgeMeta(currentPoint.classification).label;
  return {
    labTitle: '회귀 & 경사 하강법 랩',
    presetLabel: '경사 하강법 · 다항 회귀 과적합',
    seed,
    params: [
      { label: '탐구 모드', value: '다항 회귀 · 과적합' },
      { label: '데이터셋', value: datasetTitle },
      { label: '다항 차수 (d)', value: `${params.degree}차` },
      {
        label: '테스트 데이터 비율',
        value: `${Math.round(params.testRatio * 100)}% (훈련 ${trainCount} / 테스트 ${testCount})`,
      },
    ],
    metrics: [
      { label: '훈련 RMSE (Train)', value: fmt(currentPoint.trainRmse, 2) },
      { label: '테스트 RMSE (Test)', value: fmt(currentPoint.testRmse, 2) },
      { label: '테스트 R²', value: fmt(currentPoint.testR2, 3) },
      { label: '적합 상태', value: clsLabel },
      {
        label: '최적 테스트 차수',
        value: `${bestDegree}차 (RMSE ${fmt(minTestRmse, 2)})`,
      },
    ],
    observationNote: `${params.degree}차 다항 회귀의 훈련 RMSE는 ${fmt(currentPoint.trainRmse, 2)}, 테스트 RMSE는 ${fmt(currentPoint.testRmse, 2)}(${clsLabel})이며, 최소 테스트 오차는 ${bestDegree}차에서 나타납니다.`,
    reproduceUrl: '',
  };
}

export default function GradientDescentPolyPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedGdPolyState>(() => ({
    resetSignal,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseGdPolyParams(initialParams),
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
          effectiveSeed: seed,
          params: parseGdPolyParams(nextInitial),
        };
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          propSeed: seed,
          effectiveSeed: seed,
        };
      }
      return prev;
    });
  }, [resetSignal, seed]);

  const params = state.params;
  const activeSeed = state.effectiveSeed;
  const isStateSynced =
    state.resetSignal === resetSignal && state.propSeed === seed;

  const dataset = useMemo(
    () => getRegressionDataset(params.datasetId),
    [params.datasetId],
  );
  const extent = useMemo(() => getDataExtent(dataset.points), [dataset.points]);

  // GD trace
  const gdTrace = useMemo(
    () =>
      traceGradientDescent(
        dataset.points,
        params.learningRate,
        DEFAULT_GD_MAX_STEPS,
      ),
    [dataset.points, params.learningRate],
  );

  // Poly regression analysis
  const polyAnalysis = useMemo(() => {
    const split = splitTrainTest(dataset.points, params.testRatio, activeSeed);
    const fit = fitPolynomialRegression(split.train, params.degree);
    const curve = buildDegreeErrorCurve(split.train, split.test, MAX_POLY_DEGREE);
    const currentPoint =
      curve.points.find((pt) => pt.degree === params.degree) ?? curve.points[0];
    return { split, fit, curve, currentPoint };
  }, [dataset.points, params.testRatio, params.degree, activeSeed]);

  // Step player (active only when subMode === 'gd')
  const player = useStepPlayer(gdTrace.steps.length, 320);
  const resetPlayer = player.reset;

  const playbackInputKey = `${resetSignal}:${params.subMode}:${params.datasetId}:${params.learningRate}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `단계 ${player.currentStep} / ${Math.max(0, player.totalSteps - 1)}`,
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
    if (params.subMode === 'gd') {
      callbacksRef.current.onPlaybackChange?.(stepPlayback);
    } else {
      callbacksRef.current.onPlaybackChange?.(null);
    }
  }, [params.subMode, stepPlayback, resetSignal, state.resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Decouple onParamsChange from player.currentStep ticks!
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), activeSeed);
  }, [state, resetSignal, seed, isStateSynced, activeSeed]);

  const gdIdx = Math.min(player.currentStep, gdTrace.steps.length - 1);
  const currentGdStep = gdTrace.steps[gdIdx];

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    if (params.subMode === 'gd') {
      callbacksRef.current.onSummaryChange(
        buildGdSummary(
          state.params,
          activeSeed,
          dataset.title,
          gdTrace,
          currentGdStep,
          gdIdx,
        ),
      );
    } else {
      callbacksRef.current.onSummaryChange(
        buildPolySummary(
          state.params,
          activeSeed,
          dataset.title,
          polyAnalysis.split.train.length,
          polyAnalysis.split.test.length,
          polyAnalysis.currentPoint,
          polyAnalysis.curve.bestDegree,
          polyAnalysis.curve.minTestRmse,
        ),
      );
    }
  }, [
    state,
    params.subMode,
    resetSignal,
    seed,
    isStateSynced,
    activeSeed,
    dataset.title,
    gdTrace,
    currentGdStep,
    gdIdx,
    polyAnalysis,
  ]);

  const updateParams = useCallback(
    (updater: (prev: GdPolyParams) => GdPolyParams) => {
      setState((prev) => {
        const next = updater(prev.params);
        return next === prev.params ? prev : { ...prev, params: next };
      });
    },
    [],
  );

  const handleSubMode = useCallback(
    (nextMode: GdPolySubMode) => {
      updateParams((prev) =>
        prev.subMode === nextMode ? prev : { ...prev, subMode: nextMode },
      );
    },
    [updateParams],
  );

  const handleResplit = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
  }, []);

  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;
  const { minX, maxX, minY, maxY } = extent;
  const mapSX = (x: number) =>
    safeSvgCoord(PAD_L + ((x - minX) / Math.max(1e-9, maxX - minX)) * plotW, PAD_L);
  const mapSY = (y: number) =>
    safeSvgCoord(
      PAD_T + plotH * (1 - (y - minY) / Math.max(1e-9, maxY - minY)),
      PAD_T + plotH,
    );
  const xTicks = buildTicks(minX, maxX, 4);
  const yTicks = buildTicks(minY, maxY, 4);

  // GD Loss curve model
  const lossYMax = Math.max(
    gdTrace.lossAt(GD_W_MIN),
    gdTrace.lossAt(GD_W_MAX),
    2.5,
  );
  const mapLossX = (w: number) => {
    const clamped = Math.min(GD_W_MAX, Math.max(GD_W_MIN, w));
    return safeSvgCoord(
      PAD_L + ((clamped - GD_W_MIN) / (GD_W_MAX - GD_W_MIN)) * plotW,
      PAD_L + plotW / 2,
    );
  };
  const mapLossY = (loss: number) => {
    const clamped = Math.min(lossYMax, Math.max(0, loss));
    return safeSvgCoord(
      PAD_T + plotH * (1 - clamped / Math.max(1e-9, lossYMax)),
      PAD_T + plotH,
    );
  };
  const parabolaPoints = useMemo(() => {
    const pts: string[] = [];
    const count = 80;
    const denom = Math.max(1e-9, lossYMax);
    for (let i = 0; i <= count; i += 1) {
      const w = GD_W_MIN + ((GD_W_MAX - GD_W_MIN) * i) / count;
      const loss = Math.min(lossYMax, Math.max(0, gdTrace.lossAt(w)));
      const px = safeSvgCoord(
        PAD_L + ((w - GD_W_MIN) / (GD_W_MAX - GD_W_MIN)) * plotW,
        PAD_L + plotW / 2,
      );
      const py = safeSvgCoord(
        PAD_T + plotH * (1 - loss / denom),
        PAD_T + plotH,
      );
      pts.push(`${px},${py}`);
    }
    return pts.join(' ');
  }, [gdTrace, lossYMax, plotW, plotH]);

  const currentWOutOfView =
    currentGdStep.w < GD_W_MIN || currentGdStep.w > GD_W_MAX;
  const tangentSpan = 0.55;
  const tangentSegment = !currentWOutOfView
    ? clipLineToBox(
        currentGdStep.grad,
        currentGdStep.loss - currentGdStep.grad * currentGdStep.w,
        Math.max(GD_W_MIN, currentGdStep.w - tangentSpan),
        Math.min(GD_W_MAX, currentGdStep.w + tangentSpan),
        0,
        lossYMax,
      )
    : null;

  const trailSteps = gdTrace.steps.slice(0, gdIdx + 1);
  const olsRefLine = clipLineToBox(
    gdTrace.olsSlope,
    gdTrace.olsIntercept,
    minX,
    maxX,
    minY,
    maxY,
  );
  const gdActiveLine = clipLineToBox(
    currentGdStep.slopeOrig,
    currentGdStep.b,
    minX,
    maxX,
    minY,
    maxY,
  );

  // Poly fitted curve & U-curve scaling
  const polyCurve = useMemo(() => {
    const xSpan = Math.max(1e-9, maxX - minX);
    const ySpan = Math.max(1e-9, maxY - minY);
    return buildClippedCurveSegments(
      polyAnalysis.fit.predict,
      minX,
      maxX,
      minY,
      maxY,
      (x) => safeSvgCoord(PAD_L + ((x - minX) / xSpan) * plotW, PAD_L),
      (y) =>
        safeSvgCoord(PAD_T + plotH * (1 - (y - minY) / ySpan), PAD_T + plotH),
      120,
    );
  }, [polyAnalysis.fit, minX, maxX, minY, maxY, plotW, plotH]);

  const rmseScale = useMemo(() => {
    const vals = polyAnalysis.curve.points.flatMap((p) => [
      p.trainRmse,
      p.testRmse,
    ]);
    const sorted = [...vals].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 1;
    const rawMax = Math.max(1, ...vals);
    const softCap = Math.max(median * 3.8, polyAnalysis.curve.minTestRmse * 4, 1);
    const capped = rawMax > softCap * 1.15;
    const yMax = (capped ? softCap : rawMax) * 1.12;
    return { yMax: Math.max(1, yMax), capped, rawMax };
  }, [polyAnalysis.curve]);

  const mapDegX = (d: number) =>
    safeSvgCoord(
      PAD_L +
        ((d - MIN_POLY_DEGREE) / (MAX_POLY_DEGREE - MIN_POLY_DEGREE)) * plotW,
      PAD_L,
    );
  const mapRmseY = (v: number) => {
    const clamped = Math.min(rmseScale.yMax, Math.max(0, v));
    return safeSvgCoord(
      PAD_T + plotH * (1 - clamped / Math.max(1e-9, rmseScale.yMax)),
      PAD_T + plotH,
    );
  };

  const fitBadge = getFitBadgeMeta(polyAnalysis.currentPoint.classification);

  return (
    <section
      data-lab-id="regression-lab"
      data-preset-id="gradient-descent-poly"
      data-seed={activeSeed}
      aria-label="경사 하강법 및 다항 회귀 과적합"
      className="space-y-5 break-words"
    >
      {/* Top Controls & S5 source badge */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-1 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{dataset.sourceLabel}</span>
          </span>
          <span className="text-[13px] text-[var(--p-muted)]">
            {params.subMode === 'gd'
              ? '아래 재생 막대로 단계별 이동을 관찰하세요'
              : `훈련 ${polyAnalysis.split.train.length}개 / 테스트 ${polyAnalysis.split.test.length}개`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="space-y-1.5 lg:col-span-6">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              탐구 모드
            </span>
            <div
              role="group"
              aria-label="탐구 모드"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { id: 'gd', label: '경사 하강법 (손실 함수)' },
                  { id: 'poly', label: '다항 회귀 · 과적합' },
                ] as const
              ).map((opt) => {
                const active = params.subMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSubMode(opt.id)}
                    className={[
                      'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-6">
            <span>데이터셋 선택</span>
            <select
              aria-label="데이터셋 선택"
              value={params.datasetId}
              onChange={(event) => {
                const rawId = event.target.value;
                if (isRegressionDatasetId(rawId)) {
                  updateParams((prev) => ({ ...prev, datasetId: rawId }));
                }
              }}
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[15px] text-[var(--p-ink)]"
            >
              {ML_REGRESSION_DATASETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Sub-mode specific controls */}
        {params.subMode === 'gd' ? (
          <div className="space-y-3 border-t border-[var(--p-line)] pt-3">
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
              <span className="flex items-center justify-between gap-2">
                <span>학습률 α (임계값 1.0 · 표준화 좌표 기준)</span>
                <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                  α = {fmt(params.learningRate, 2)}
                </span>
              </span>
              <input
                type="range"
                aria-label="학습률"
                min={MIN_LEARNING_RATE}
                max={MAX_LEARNING_RATE}
                step={0.01}
                value={params.learningRate}
                onChange={(event) => {
                  const nextLr = snapLearningRate(
                    Number(event.target.value),
                    params.learningRate,
                  );
                  updateParams((prev) => ({ ...prev, learningRate: nextLr }));
                }}
                className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
              />
            </label>

            <div
              role="group"
              aria-label="학습률 빠른 선택"
              className="flex flex-wrap gap-2"
            >
              {LR_CHIPS.map((chip) => {
                const active = Math.abs(params.learningRate - chip.value) < 0.005;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({
                        ...prev,
                        learningRate: chip.value,
                      }))
                    }
                    className={[
                      'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:border-[#1a4be0]',
                    ].join(' ')}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 border-t border-[var(--p-line)] pt-3 lg:grid-cols-12 lg:items-end">
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-5">
              <span className="flex items-center justify-between gap-2">
                <span>다항 차수 d (1~9)</span>
                <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                  {params.degree}차
                </span>
              </span>
              <input
                type="range"
                aria-label="다항 차수"
                min={MIN_POLY_DEGREE}
                max={MAX_POLY_DEGREE}
                step={1}
                value={params.degree}
                onChange={(event) => {
                  const nextDeg = clampInt(
                    Number(event.target.value),
                    MIN_POLY_DEGREE,
                    MAX_POLY_DEGREE,
                    params.degree,
                  );
                  updateParams((prev) => ({ ...prev, degree: nextDeg }));
                }}
                className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
              <span className="flex items-center justify-between gap-2">
                <span>테스트 데이터 비율</span>
                <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                  {Math.round(params.testRatio * 100)}%
                </span>
              </span>
              <input
                type="range"
                aria-label="테스트 데이터 비율"
                min={MIN_TEST_RATIO}
                max={MAX_TEST_RATIO}
                step={STEP_TEST_RATIO}
                value={params.testRatio}
                onChange={(event) => {
                  const nextRatio = snapTestRatio(
                    Number(event.target.value),
                    params.testRatio,
                  );
                  updateParams((prev) => ({ ...prev, testRatio: nextRatio }));
                }}
                className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
              />
            </label>

            <div className="lg:col-span-3">
              <button
                type="button"
                onClick={handleResplit}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:border-[#1a4be0] hover:text-[#1a4be0]"
              >
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>새 시드로 재분할</span>
                <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                  #{activeSeed}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* SUB-MODE A: GRADIENT DESCENT                                      */}
      {/* ================================================================= */}
      {params.subMode === 'gd' && (
        <>
          {gdTrace.diverged && (
            <div
              role="alert"
              className="rounded-[var(--r-md)] border-2 border-[#111111] bg-[#111111] p-4 text-[#ffffff]"
            >
              <p className="m-0 text-base font-medium">
                발산 경고: 학습률 α = {fmt(params.learningRate, 2)}이 너무 커서
                손실 함수가 최솟값을 지나쳐 폭증합니다
              </p>
              <p className="mt-1 mb-0 text-base text-[#f4f4f4]">
                표준화 MSE 손실 <code className="font-mono">L(w)</code>의 수렴
                임계값은 <code className="font-mono">α &lt; 1.00</code>입니다.
                학습률을 <code className="font-mono">0.25</code> 등 더 작은 값으로
                낮춰 수렴 과정을 비교해 보세요.
                {gdTrace.overflowStopped
                  ? ' (수치 안전 가드로 오버플로 직전 자동 정지됨)'
                  : ''}
              </p>
            </div>
          )}

          {!gdTrace.diverged && gdTrace.oscillating && (
            <div
              role="status"
              className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4 text-[#111111]"
            >
              <p className="m-0 text-base">
                <strong>진동 구간 (0.50 &lt; α ≤ 1.00):</strong> 매 단계마다
                최솟값 <code className="font-mono">w*</code>의 반대편으로 건너뛰며
                지그재그로 움직입니다.{' '}
                {params.learningRate >= 1
                  ? 'α = 1.00에서는 진폭이 줄지 않고 제자리를 왕복합니다.'
                  : '진폭은 점차 줄어들며 최솟값에 가까워집니다.'}
              </p>
            </div>
          )}

          {/* KPI Bar */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">진행 단계</div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                {currentGdStep.step}
                <span className="ml-1 text-[14px] font-normal text-[var(--p-muted)]">
                  / {gdTrace.steps.length - 1}
                </span>
              </div>
              <div className="mt-0.5 text-[13px] text-[var(--p-muted)]">
                {getGdStatusLabel(currentGdStep.status)}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                표준화 기울기 w
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#1a4be0]">
                {fmt(currentGdStep.w, 3)}
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                최적 w* = {fmt(gdTrace.wStar, 3)}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                접선 기울기 dL/dw
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                {fmt(currentGdStep.grad, 3)}
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                이동량 −α·g = {fmt(-params.learningRate * currentGdStep.grad, 3)}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                손실 함수 MSE L(w)
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                {fmt(currentGdStep.loss, 4)}
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                최솟값 {fmt(gdTrace.minLoss, 4)}
              </div>
            </div>
          </div>

          {/* Side-by-side SVGs */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Loss Curve SVG */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={headingClass}>MSE 손실 곡선 L(w)과 접선</h2>
                {currentWOutOfView && (
                  <span className="rounded-[var(--r-sm)] bg-[#111111] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
                    시야 밖 (|w| &gt; 2.4)
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
                <svg
                  role="img"
                  aria-label={`표준화 MSE 손실 함수 포물선 L(w): 현재 단계 ${currentGdStep.step}, w=${fmt(currentGdStep.w, 3)}, 손실=${fmt(currentGdStep.loss, 4)}, 최적 w*=${fmt(gdTrace.wStar, 3)}`}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="block h-auto w-full min-w-[300px]"
                >
                  {buildTicks(0, lossYMax, 4).map((t, idx) => {
                    const py = mapLossY(t);
                    return (
                      <g key={`ly-${idx}`}>
                        <line
                          x1={PAD_L}
                          y1={py}
                          x2={SVG_W - PAD_R}
                          y2={py}
                          stroke="#e5e5e5"
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={py + 4}
                          textAnchor="end"
                          fontSize="12"
                          fill="#595959"
                        >
                          {t.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}
                  {[-2, -1, 0, 1, 2].map((wt) => {
                    const px = mapLossX(wt);
                    return (
                      <g key={`lx-${wt}`}>
                        <line
                          x1={px}
                          y1={PAD_T}
                          x2={px}
                          y2={SVG_H - PAD_B}
                          stroke="#efefef"
                          strokeWidth="1"
                        />
                        <text
                          x={px}
                          y={SVG_H - PAD_B + 18}
                          textAnchor="middle"
                          fontSize="12"
                          fill="#595959"
                        >
                          {wt}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1={PAD_L}
                    y1={SVG_H - PAD_B}
                    x2={SVG_W - PAD_R}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={PAD_L}
                    y1={PAD_T}
                    x2={PAD_L}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  {/* Optimal w* guide */}
                  <line
                    x1={mapLossX(gdTrace.wStar)}
                    y1={PAD_T}
                    x2={mapLossX(gdTrace.wStar)}
                    y2={SVG_H - PAD_B}
                    stroke="#595959"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx={mapLossX(gdTrace.wStar)}
                    cy={mapLossY(gdTrace.minLoss)}
                    r="4.5"
                    fill="#ffffff"
                    stroke="#111111"
                    strokeWidth="2"
                  />
                  {/* Parabola */}
                  <polyline
                    points={parabolaPoints}
                    fill="none"
                    stroke="#1a4be0"
                    strokeWidth="2.4"
                  />
                  {/* Trail lines */}
                  {trailSteps.length >= 2 && (
                    <polyline
                      points={trailSteps
                        .map((s) => `${mapLossX(s.w)},${mapLossY(s.loss)}`)
                        .join(' ')}
                      fill="none"
                      stroke="#111111"
                      strokeWidth="1.5"
                      strokeDasharray="3 2"
                    />
                  )}
                  {trailSteps.slice(0, -1).map((s) => (
                    <circle
                      key={`tr-${s.step}`}
                      cx={mapLossX(s.w)}
                      cy={mapLossY(s.loss)}
                      r="2.8"
                      fill="#595959"
                      opacity="0.7"
                    />
                  ))}
                  {/* Tangent line */}
                  {tangentSegment && (
                    <line
                      x1={mapLossX(tangentSegment.x1)}
                      y1={mapLossY(tangentSegment.y1)}
                      x2={mapLossX(tangentSegment.x2)}
                      y2={mapLossY(tangentSegment.y2)}
                      stroke="#111111"
                      strokeWidth="2"
                    />
                  )}
                  {/* Current point */}
                  <circle
                    cx={mapLossX(currentGdStep.w)}
                    cy={mapLossY(currentGdStep.loss)}
                    r="6"
                    fill={
                      currentGdStep.status === 'diverged'
                        ? '#111111'
                        : '#1a4be0'
                    }
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={PAD_L + plotW / 2}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                  >
                    표준화 기울기 w (최적 w* = {fmt(gdTrace.wStar, 2)})
                  </text>
                  <text
                    x={14}
                    y={PAD_T + plotH / 2}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                    transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
                  >
                    손실 L(w)
                  </text>
                </svg>
              </div>
              <p className="m-0 text-base text-[var(--p-muted)]">
                갱신 규칙:{' '}
                <code className="font-mono text-[#111111]">
                  wₜ₊₁ = wₜ − α · dL/dw
                </code>
                . 접선 기울기(<code className="font-mono">dL/dw</code>)와 반대
                방향으로 <code className="font-mono">α</code>만큼 내려갑니다.
              </p>
            </article>

            {/* Scatter + Rotating Line SVG */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={headingClass}>산점도와 적합 직선 변화</h2>
                <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                  원본 MSE {fmt(currentGdStep.lossOrigMse, 1)}
                </span>
              </div>

              <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
                <svg
                  role="img"
                  aria-label={`경사 하강법 단계 ${currentGdStep.step} 적합 직선 산점도: 원본 기울기 ${fmt(currentGdStep.slopeOrig, 2)}, 절편 ${fmt(currentGdStep.b, 2)}`}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="block h-auto w-full min-w-[300px]"
                >
                  {yTicks.map((t, idx) => {
                    const py = mapSY(t);
                    return (
                      <g key={`gy-${idx}`}>
                        <line
                          x1={PAD_L}
                          y1={py}
                          x2={SVG_W - PAD_R}
                          y2={py}
                          stroke="#e5e5e5"
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={py + 4}
                          textAnchor="end"
                          fontSize="12"
                          fill="#595959"
                        >
                          {formatTick(t)}
                        </text>
                      </g>
                    );
                  })}
                  {xTicks.map((t, idx) => {
                    const px = mapSX(t);
                    return (
                      <g key={`gx-${idx}`}>
                        <line
                          x1={px}
                          y1={PAD_T}
                          x2={px}
                          y2={SVG_H - PAD_B}
                          stroke="#efefef"
                          strokeWidth="1"
                        />
                        <text
                          x={px}
                          y={SVG_H - PAD_B + 18}
                          textAnchor="middle"
                          fontSize="12"
                          fill="#595959"
                        >
                          {formatTick(t)}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1={PAD_L}
                    y1={SVG_H - PAD_B}
                    x2={SVG_W - PAD_R}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={PAD_L}
                    y1={PAD_T}
                    x2={PAD_L}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  {/* Reference optimal OLS line */}
                  {olsRefLine && (
                    <line
                      x1={mapSX(olsRefLine.x1)}
                      y1={mapSY(olsRefLine.y1)}
                      x2={mapSX(olsRefLine.x2)}
                      y2={mapSY(olsRefLine.y2)}
                      stroke="#595959"
                      strokeWidth="1.6"
                      strokeDasharray="5 4"
                    />
                  )}
                  {/* Current GD fitted line (clipped cleanly to viewport) */}
                  {gdActiveLine && (
                    <line
                      x1={mapSX(gdActiveLine.x1)}
                      y1={mapSY(gdActiveLine.y1)}
                      x2={mapSX(gdActiveLine.x2)}
                      y2={mapSY(gdActiveLine.y2)}
                      stroke={
                        currentGdStep.status === 'diverged'
                          ? '#111111'
                          : '#1a4be0'
                      }
                      strokeWidth="2.8"
                    />
                  )}
                  {dataset.points.map((pt) => (
                    <circle
                      key={`gp-${pt.id}`}
                      cx={mapSX(pt.x)}
                      cy={mapSY(pt.y)}
                      r="4"
                      fill="#1a4be0"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  ))}
                  <text
                    x={PAD_L + plotW / 2}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                  >
                    {dataset.xLabel} ({dataset.xUnit})
                  </text>
                  <text
                    x={14}
                    y={PAD_T + plotH / 2}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                    transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
                  >
                    {dataset.yLabel} ({dataset.yUnit})
                  </text>
                </svg>
              </div>
              <p className="m-0 text-base text-[var(--p-muted)]">
                점선은 최적 기준 직선(기울기{' '}
                <span className="tabular-nums font-mono text-[#111111]">
                  {fmt(gdTrace.olsSlope, 2)}
                </span>
                ), 실선은 현재 단계 직선(기울기{' '}
                <span className="tabular-nums font-mono text-[#111111]">
                  {fmt(currentGdStep.slopeOrig, 2)}
                </span>
                )입니다.
              </p>
            </article>
          </div>
        </>
      )}

      {/* ================================================================= */}
      {/* SUB-MODE B: POLYNOMIAL REGRESSION & OVERFITTING                   */}
      {/* ================================================================= */}
      {params.subMode === 'poly' && (
        <>
          {/* KPI Bar */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[var(--p-muted)]">현재 차수</span>
                <span
                  className={`rounded-[var(--r-sm)] border px-2 py-0.5 text-[13px] font-medium ${fitBadge.className}`}
                >
                  {fitBadge.label}
                </span>
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                d = {params.degree}
              </div>
              <div className="mt-0.5 tabular-nums text-[13px] text-[var(--p-muted)]">
                최적 테스트 차수: {polyAnalysis.curve.bestDegree}차
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                훈련 RMSE (Train)
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#1a4be0]">
                {fmt(polyAnalysis.currentPoint.trainRmse, 2)}
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                Train R² = {fmt(polyAnalysis.currentPoint.trainR2, 3)}
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                테스트 RMSE (Test)
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                {fmt(polyAnalysis.currentPoint.testRmse, 2)}
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                최소 {fmt(polyAnalysis.curve.minTestRmse, 2)} ({polyAnalysis.curve.bestDegree}차)
              </div>
            </div>

            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                테스트 설명력 (Test R²)
              </div>
              <div className="mt-1 tabular-nums font-mono text-[20px] font-semibold text-[#111111]">
                {fmt(polyAnalysis.currentPoint.testR2, 3)}
              </div>
              <div className="mt-0.5 text-[13px] text-[var(--p-muted)]">
                과적합 시 급락(음수 가능)
              </div>
            </div>
          </div>

          {/* Side-by-side SVGs */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Fitted Polynomial Curve */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={headingClass}>
                  {params.degree}차 다항 회귀 적합 곡선
                </h2>
                {polyCurve.clipped && (
                  <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-0.5 text-[13px] text-[#111111]">
                    가장자리 급변 축 범위 절단
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
                <svg
                  role="img"
                  aria-label={`${params.degree}차 다항 회귀 적합 곡선: 훈련 RMSE=${fmt(polyAnalysis.currentPoint.trainRmse, 2)}, 테스트 RMSE=${fmt(polyAnalysis.currentPoint.testRmse, 2)}, 판정 ${fitBadge.label}`}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="block h-auto w-full min-w-[300px]"
                >
                  {yTicks.map((t, idx) => {
                    const py = mapSY(t);
                    return (
                      <g key={`py-${idx}`}>
                        <line
                          x1={PAD_L}
                          y1={py}
                          x2={SVG_W - PAD_R}
                          y2={py}
                          stroke="#e5e5e5"
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={py + 4}
                          textAnchor="end"
                          fontSize="12"
                          fill="#595959"
                        >
                          {formatTick(t)}
                        </text>
                      </g>
                    );
                  })}
                  {xTicks.map((t, idx) => {
                    const px = mapSX(t);
                    return (
                      <g key={`px-${idx}`}>
                        <line
                          x1={px}
                          y1={PAD_T}
                          x2={px}
                          y2={SVG_H - PAD_B}
                          stroke="#efefef"
                          strokeWidth="1"
                        />
                        <text
                          x={px}
                          y={SVG_H - PAD_B + 18}
                          textAnchor="middle"
                          fontSize="12"
                          fill="#595959"
                        >
                          {formatTick(t)}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1={PAD_L}
                    y1={SVG_H - PAD_B}
                    x2={SVG_W - PAD_R}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={PAD_L}
                    y1={PAD_T}
                    x2={PAD_L}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  {polyCurve.segments.map((seg, idx) => (
                    <polyline
                      key={`seg-${idx}`}
                      points={seg}
                      fill="none"
                      stroke="#1a4be0"
                      strokeWidth="2.6"
                    />
                  ))}
                  {polyAnalysis.split.train.map((pt) => (
                    <circle
                      key={`ptr-${pt.id}`}
                      cx={mapSX(pt.x)}
                      cy={mapSY(pt.y)}
                      r="4.2"
                      fill="#1a4be0"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  ))}
                  {polyAnalysis.split.test.map((pt) => (
                    <polygon
                      key={`pte-${pt.id}`}
                      points={trianglePoints(mapSX(pt.x), mapSY(pt.y), 5.6)}
                      fill="#111111"
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  ))}
                  <text
                    x={PAD_L + plotW / 2}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                  >
                    {dataset.xLabel} ({dataset.xUnit})
                  </text>
                  <text
                    x={14}
                    y={PAD_T + plotH / 2}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                    transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
                  >
                    {dataset.yLabel} ({dataset.yUnit})
                  </text>
                </svg>
              </div>
              <div className="flex flex-wrap gap-4 text-[13px] text-[var(--p-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[#1a4be0]">●</span>
                  <span>훈련 데이터 ({polyAnalysis.split.train.length}개)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[#111111]">▲</span>
                  <span>테스트 데이터 ({polyAnalysis.split.test.length}개)</span>
                </span>
              </div>
            </article>

            {/* U-Curve: Degree vs Train/Test RMSE */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={headingClass}>
                  차수별 Train 대 Test RMSE (과적합 확인)
                </h2>
                {rmseScale.capped && (
                  <span className="tabular-nums rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-0.5 text-[13px] text-[#111111]">
                    Y축 상한 {fmt(rmseScale.yMax, 1)} (최대 {fmt(rmseScale.rawMax, 1)})
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
                <svg
                  role="img"
                  aria-label={`다항 차수 1부터 9까지의 훈련 및 테스트 RMSE 비교 U-커브. 현재 ${params.degree}차, 최적 테스트 차수 ${polyAnalysis.curve.bestDegree}차`}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="block h-auto w-full min-w-[300px]"
                >
                  {buildTicks(0, rmseScale.yMax, 4).map((t, idx) => {
                    const py = mapRmseY(t);
                    return (
                      <g key={`uy-${idx}`}>
                        <line
                          x1={PAD_L}
                          y1={py}
                          x2={SVG_W - PAD_R}
                          y2={py}
                          stroke="#e5e5e5"
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={py + 4}
                          textAnchor="end"
                          fontSize="12"
                          fill="#595959"
                        >
                          {formatTick(t)}
                        </text>
                      </g>
                    );
                  })}
                  {/* Current degree highlight band */}
                  <rect
                    x={mapDegX(params.degree) - 14}
                    y={PAD_T}
                    width="28"
                    height={plotH}
                    fill="#e9edf7"
                  />
                  {/* Best degree vertical dashed line */}
                  <line
                    x1={mapDegX(polyAnalysis.curve.bestDegree)}
                    y1={PAD_T}
                    x2={mapDegX(polyAnalysis.curve.bestDegree)}
                    y2={SVG_H - PAD_B}
                    stroke="#1a4be0"
                    strokeWidth="1.3"
                    strokeDasharray="4 3"
                  />
                  {polyAnalysis.curve.points.map((pt) => (
                    <text
                      key={`ux-${pt.degree}`}
                      x={mapDegX(pt.degree)}
                      y={SVG_H - PAD_B + 18}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight={pt.degree === params.degree ? '700' : '400'}
                      fill={pt.degree === params.degree ? '#1a4be0' : '#595959'}
                    >
                      {pt.degree}
                    </text>
                  ))}
                  <line
                    x1={PAD_L}
                    y1={SVG_H - PAD_B}
                    x2={SVG_W - PAD_R}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={PAD_L}
                    y1={PAD_T}
                    x2={PAD_L}
                    y2={SVG_H - PAD_B}
                    stroke="#111111"
                    strokeWidth="1.2"
                  />
                  {/* Train RMSE polyline */}
                  <polyline
                    points={polyAnalysis.curve.points
                      .map((p) => `${mapDegX(p.degree)},${mapRmseY(p.trainRmse)}`)
                      .join(' ')}
                    fill="none"
                    stroke="#1a4be0"
                    strokeWidth="2.2"
                    strokeDasharray="6 3"
                  />
                  {/* Test RMSE polyline */}
                  <polyline
                    points={polyAnalysis.curve.points
                      .map((p) => `${mapDegX(p.degree)},${mapRmseY(p.testRmse)}`)
                      .join(' ')}
                    fill="none"
                    stroke="#111111"
                    strokeWidth="2.5"
                  />
                  {polyAnalysis.curve.points.map((p) => (
                    <g key={`um-${p.degree}`}>
                      <circle
                        cx={mapDegX(p.degree)}
                        cy={mapRmseY(p.trainRmse)}
                        r={p.degree === params.degree ? 5 : 3.6}
                        fill="#1a4be0"
                        stroke="#ffffff"
                        strokeWidth="1"
                      />
                      <polygon
                        points={trianglePoints(
                          mapDegX(p.degree),
                          mapRmseY(p.testRmse),
                          p.degree === params.degree ? 6.2 : 4.8,
                        )}
                        fill="#111111"
                        stroke="#ffffff"
                        strokeWidth="1"
                      />
                    </g>
                  ))}
                  <text
                    x={PAD_L + plotW / 2}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                  >
                    다항 차수 d (파란 점선: 최적 {polyAnalysis.curve.bestDegree}차)
                  </text>
                  <text
                    x={14}
                    y={PAD_T + plotH / 2}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#111111"
                    transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
                  >
                    RMSE ({dataset.yUnit})
                  </text>
                </svg>
              </div>
              <div className="flex flex-wrap gap-4 text-[13px] text-[var(--p-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[#1a4be0]">● ---</span>
                  <span>훈련 RMSE (차수↑ → 계속 감소)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[#111111]">▲ ──</span>
                  <span>테스트 RMSE (과적합 시 반등)</span>
                </span>
              </div>
            </article>
          </div>

          {/* Compact Degree Table */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>차수별 오차 요약표 (d = 1~9)</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[#111111]">
                    <th className="px-3 py-2 font-medium">차수 (d)</th>
                    <th className="px-3 py-2 font-medium">훈련 RMSE</th>
                    <th className="px-3 py-2 font-medium">테스트 RMSE</th>
                    <th className="px-3 py-2 font-medium">테스트 R²</th>
                    <th className="px-3 py-2 font-medium">상태</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--p-line)]">
                  {polyAnalysis.curve.points.map((pt) => {
                    const meta = getFitBadgeMeta(pt.classification);
                    const isCurrent = pt.degree === params.degree;
                    const isBest = pt.degree === polyAnalysis.curve.bestDegree;
                    return (
                      <tr
                        key={pt.degree}
                        className={isCurrent ? 'bg-[#e9edf7]' : undefined}
                      >
                        <td className="tabular-nums font-mono px-3 py-2 font-medium text-[#111111]">
                          {pt.degree}차{isBest ? ' ★' : ''}
                        </td>
                        <td className="tabular-nums font-mono px-3 py-2">
                          {fmt(pt.trainRmse, 2)}
                        </td>
                        <td className="tabular-nums font-mono px-3 py-2 font-semibold text-[#111111]">
                          {fmt(pt.testRmse, 2)}
                        </td>
                        <td className="tabular-nums font-mono px-3 py-2">
                          {fmt(pt.testR2, 3)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded-[var(--r-sm)] border px-2 py-0.5 text-[13px] font-medium ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="m-0 text-base text-[var(--p-muted)]">
              차수가 너무 낮으면 데이터의 곡률을 놓쳐{' '}
              <strong className="text-[#111111]">과소적합</strong>(훈련·테스트
              오차 모두 큼)이 되고, 너무 높으면 훈련 잡음까지 외워{' '}
              <strong className="text-[#111111]">과적합</strong>(훈련 오차는
              작지만 테스트 오차 급증)이 발생합니다.
            </p>
          </article>
        </>
      )}
    </section>
  );
}
