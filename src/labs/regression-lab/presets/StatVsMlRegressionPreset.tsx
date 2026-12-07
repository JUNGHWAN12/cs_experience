import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ML_REGRESSION_DATASETS } from '../../../content/datasets';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  MAX_RIDGE_LAMBDA,
  MAX_TEST_RATIO,
  MIN_RIDGE_LAMBDA,
  MIN_TEST_RATIO,
  STEP_RIDGE_LAMBDA,
  STEP_TEST_RATIO,
  analyzeResidualPattern,
  clipLineToBox,
  computeLinearTStatApprox,
  computeNextSeed,
  evaluateRegressionMetrics,
  fitLinearOls,
  fitRegularizedComparison,
  getDataExtent,
  getRegressionDataset,
  isRegressionDatasetId,
  parseStatVsMlParams,
  safeSvgCoord,
  snapRidgeLambda,
  snapTestRatio,
  splitTrainTest,
  type LinearOlsResult,
  type LinearTStatApprox,
  type RegressionMetrics,
  type RegularizedComparison,
  type StatVsMlParams,
} from '../engine';

interface ScopedStatState {
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: StatVsMlParams;
}

const SCATTER_W = 440;
const SCATTER_H = 290;
const PAD_L = 56;
const PAD_R = 18;
const PAD_T = 20;
const PAD_B = 44;

const RESID_W = 720;
const RESID_H = 220;

function fmt(value: number, digits = 2): string {
  return Number.isFinite(value) ? value.toFixed(digits) : '-';
}

function fmtEquation(slope: number, intercept: number): string {
  const sign = intercept >= 0 ? '+' : '−';
  return `ŷ = ${fmt(slope, 2)}x ${sign} ${fmt(Math.abs(intercept), 2)}`;
}

function trianglePoints(cx: number, cy: number, r: number): string {
  const top = `${safeSvgCoord(cx, 0)},${safeSvgCoord(cy - r, 0)}`;
  const left = `${safeSvgCoord(cx - r * 0.92, 0)},${safeSvgCoord(cy + r * 0.78, 0)}`;
  const right = `${safeSvgCoord(cx + r * 0.92, 0)},${safeSvgCoord(cy + r * 0.78, 0)}`;
  return `${top} ${left} ${right}`;
}

function buildTicks(min: number, max: number, count: number): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return [0];
  }
  return Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);
}

function formatTick(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 100) return Math.round(val).toString();
  if (abs >= 10) return val.toFixed(0);
  return val.toFixed(1);
}

function toRecord(params: StatVsMlParams): Record<string, unknown> {
  return {
    testRatio: params.testRatio,
    datasetId: params.datasetId,
    ridgeLambda: params.ridgeLambda,
  };
}

function buildSummary(
  params: StatVsMlParams,
  seed: number,
  datasetTitle: string,
  trainCount: number,
  testCount: number,
  fullOls: LinearOlsResult,
  tStat: LinearTStatApprox,
  trainOls: LinearOlsResult,
  testMetrics: RegressionMetrics,
  reg: RegularizedComparison,
): LabExperimentSummary {
  return {
    labTitle: '회귀 & 경사 하강법 랩',
    presetLabel: '통계적 회귀 대 기계학습 회귀 비교',
    seed,
    params: [
      { label: '데이터셋', value: datasetTitle },
      {
        label: '테스트 데이터 비율',
        value: `${Math.round(params.testRatio * 100)}% (훈련 ${trainCount} / 테스트 ${testCount})`,
      },
      { label: '규제 강도 (λ)', value: fmt(params.ridgeLambda, 1) },
    ],
    metrics: [
      {
        label: '통계적 회귀식 (전체)',
        value: fmtEquation(fullOls.slope, fullOls.intercept),
      },
      { label: '전체 설명력 (R²)', value: fmt(fullOls.r2, 3) },
      {
        label: '기울기 표준오차 · |t|',
        value: tStat.exactFit
          ? 'SE 0.00 · 완전 선형'
          : `SE ${fmt(tStat.seSlope, 3)} · |t| = ${fmt(tStat.tStatAbs, 2)} (df=${tStat.df})`,
      },
      {
        label: '훈련 오차 (Train RMSE)',
        value: fmt(trainOls.rmse, 2),
      },
      {
        label: '테스트 오차 (Test RMSE / MAE)',
        value: `${fmt(testMetrics.rmse, 2)} / ${fmt(testMetrics.mae, 2)}`,
      },
      { label: '테스트 설명력 (Test R²)', value: fmt(testMetrics.r2, 3) },
      {
        label: '규제 표준화 기울기 (Ridge / Lasso)',
        value: `${fmt(reg.ridgeStd, 3)} / ${reg.lassoZeroed ? '0.000 (축소 완료)' : fmt(reg.lassoStd, 3)}`,
      },
    ],
    observationNote: `통계적 회귀는 전체 ${trainCount + testCount}개 데이터로 관계 해석(R²=${fmt(fullOls.r2, 3)}, 기울기=${fmt(fullOls.slope, 2)})에 집중하고, 기계학습 회귀는 훈련 ${trainCount}개로 학습해 처음 보는 테스트 ${testCount}개의 일반화 오차(RMSE=${fmt(testMetrics.rmse, 2)})를 검증합니다.`,
    reproduceUrl: '',
  };
}

export default function StatVsMlRegressionPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedStatState>(() => ({
    resetSignal,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseStatVsMlParams(initialParams),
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
          params: parseStatVsMlParams(nextInitial),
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

  // Non-stepping preset: always emit null playback when synced & on resetSignal/unmount
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [resetSignal, state.resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const dataset = useMemo(
    () => getRegressionDataset(params.datasetId),
    [params.datasetId],
  );

  const analysis = useMemo(() => {
    const fullOls = fitLinearOls(dataset.points);
    const tStat = computeLinearTStatApprox(dataset.points, fullOls);
    const residualNote = analyzeResidualPattern(
      dataset.points,
      fullOls.residuals,
    );
    const split = splitTrainTest(dataset.points, params.testRatio, activeSeed);
    const trainOls = fitLinearOls(split.train);
    const testPreds = split.test.map((p) => trainOls.predict(p.x));
    const testMetrics = evaluateRegressionMetrics(
      split.test.map((p) => p.y),
      testPreds,
    );
    const reg = fitRegularizedComparison(split.train, params.ridgeLambda);
    const extent = getDataExtent(dataset.points);

    return {
      fullOls,
      tStat,
      residualNote,
      split,
      trainOls,
      testMetrics,
      reg,
      extent,
    };
  }, [dataset.points, params.testRatio, params.ridgeLambda, activeSeed]);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), activeSeed);
    callbacksRef.current.onSummaryChange(
      buildSummary(
        state.params,
        activeSeed,
        dataset.title,
        analysis.split.train.length,
        analysis.split.test.length,
        analysis.fullOls,
        analysis.tStat,
        analysis.trainOls,
        analysis.testMetrics,
        analysis.reg,
      ),
    );
  }, [state, resetSignal, seed, isStateSynced, activeSeed, dataset.title, analysis]);

  const updateParams = useCallback(
    (updater: (prev: StatVsMlParams) => StatVsMlParams) => {
      setState((prev) => {
        const next = updater(prev.params);
        return next === prev.params ? prev : { ...prev, params: next };
      });
    },
    [],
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

  // Scatter plot coordinate mappers (shared scale across both panels)
  const plotW = SCATTER_W - PAD_L - PAD_R;
  const plotH = SCATTER_H - PAD_T - PAD_B;
  const { minX, maxX, minY, maxY } = analysis.extent;
  const mapSX = (x: number) =>
    safeSvgCoord(PAD_L + ((x - minX) / Math.max(1e-9, maxX - minX)) * plotW, PAD_L);
  const mapSY = (y: number) =>
    safeSvgCoord(
      PAD_T + plotH * (1 - (y - minY) / Math.max(1e-9, maxY - minY)),
      PAD_T + plotH,
    );
  const xTicks = buildTicks(minX, maxX, 4);
  const yTicks = buildTicks(minY, maxY, 4);

  const fullLine = clipLineToBox(
    analysis.fullOls.slope,
    analysis.fullOls.intercept,
    minX,
    maxX,
    minY,
    maxY,
  );
  const trainLine = clipLineToBox(
    analysis.trainOls.slope,
    analysis.trainOls.intercept,
    minX,
    maxX,
    minY,
    maxY,
  );
  const ridgeLine =
    params.ridgeLambda > 0
      ? clipLineToBox(
          analysis.reg.ridgeSlope,
          analysis.reg.ridgeIntercept,
          minX,
          maxX,
          minY,
          maxY,
        )
      : null;

  // Residual plot coordinate mappers
  const rPlotW = RESID_W - PAD_L - PAD_R;
  const rPlotH = RESID_H - PAD_T - PAD_B;
  const maxAbsRes = Math.max(
    1,
    ...analysis.fullOls.residuals.map((r) => Math.abs(r)),
  );
  const resBound = maxAbsRes * 1.22;
  const mapRX = (x: number) =>
    safeSvgCoord(PAD_L + ((x - minX) / Math.max(1e-9, maxX - minX)) * rPlotW, PAD_L);
  const mapRY = (r: number) =>
    safeSvgCoord(
      PAD_T + rPlotH * (1 - (r + resBound) / (2 * resBound)),
      PAD_T + rPlotH / 2,
    );
  const resZeroY = mapRY(0);
  const resSd = analysis.fullOls.residualStd;
  const showSdBand = resSd > 1e-6 && resSd < resBound;

  // Regularization bar scale
  const regMaxAbs = Math.max(0.05, Math.abs(analysis.reg.olsStd));
  const barWidthPct = (val: number) =>
    Math.min(100, Math.max(0, (Math.abs(val) / regMaxAbs) * 100));

  return (
    <section
      data-lab-id="regression-lab"
      data-preset-id="stat-vs-ml-regression"
      data-seed={activeSeed}
      aria-label="통계적 회귀 대 기계학습 회귀 비교"
      className="space-y-5 break-words"
    >
      {/* Controls & S5 source badge */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-1 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{dataset.sourceLabel}</span>
          </span>
          <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
            전체 {dataset.points.length}개 · 훈련 {analysis.split.train.length}개 · 테스트{' '}
            {analysis.split.test.length}개
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-5">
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

        <p className="m-0 text-base text-[var(--p-muted)]">
          {dataset.description}
        </p>
      </div>

      {/* C2 Misconception Guardrail Banner */}
      <div
        role="note"
        aria-label="통계적 회귀와 기계학습 회귀 구분 안내"
        className="rounded-[var(--r-md)] border-2 border-[#1a4be0] bg-[#e9edf7] p-4"
      >
        <p className="m-0 text-base font-medium text-[#111111]">
          오개념 주의: &ldquo;최소제곱법 대 경사하강법&rdquo;이 핵심 차이가
          아닙니다
        </p>
        <p className="mt-1 mb-0 text-base text-[#111111]">
          최소제곱법과 경사하강법은 둘 다 오차를 줄이는{' '}
          <strong>공통 최적화 수단</strong>입니다. <strong>통계적 회귀</strong>
          는 <strong>전체 데이터 적합</strong>으로 변수 간 관계(기울기·절편·설명력
          R²·잔차 패턴)를 <strong>해석하고 가정을 점검</strong>하며,{' '}
          <strong>기계학습 회귀</strong>는{' '}
          <strong>훈련/테스트 데이터 분할</strong>로 처음 보는 테스트 데이터의{' '}
          <strong>예측 오차(MAE·MSE·RMSE·Test R²) 최소화(일반화)</strong>를
          목표로 합니다.
        </p>
      </div>

      {/* Side-by-side Scatter Plots */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Left: Statistical Regression */}
        <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>
              통계적 회귀 (전체 데이터 · 해석)
            </h2>
            <span className="rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]">
              전체 n = {dataset.points.length}
            </span>
          </div>

          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
            <svg
              role="img"
              aria-label={`통계적 선형 회귀 산점도: 전체 ${dataset.points.length}개 점과 적합 직선 ${fmtEquation(analysis.fullOls.slope, analysis.fullOls.intercept)}, R²=${fmt(analysis.fullOls.r2, 3)}`}
              viewBox={`0 0 ${SCATTER_W} ${SCATTER_H}`}
              className="block h-auto w-full min-w-[300px]"
            >
              {yTicks.map((t, idx) => {
                const py = mapSY(t);
                return (
                  <g key={`sy-${idx}`}>
                    <line
                      x1={PAD_L}
                      y1={py}
                      x2={SCATTER_W - PAD_R}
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
                  <g key={`sx-${idx}`}>
                    <line
                      x1={px}
                      y1={PAD_T}
                      x2={px}
                      y2={SCATTER_H - PAD_B}
                      stroke="#efefef"
                      strokeWidth="1"
                    />
                    <text
                      x={px}
                      y={SCATTER_H - PAD_B + 18}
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
                y1={SCATTER_H - PAD_B}
                x2={SCATTER_W - PAD_R}
                y2={SCATTER_H - PAD_B}
                stroke="#111111"
                strokeWidth="1.2"
              />
              <line
                x1={PAD_L}
                y1={PAD_T}
                x2={PAD_L}
                y2={SCATTER_H - PAD_B}
                stroke="#111111"
                strokeWidth="1.2"
              />
              {/* Residual stems */}
              {dataset.points.map((pt) => (
                <line
                  key={`sr-${pt.id}`}
                  x1={mapSX(pt.x)}
                  y1={mapSY(pt.y)}
                  x2={mapSX(pt.x)}
                  y2={mapSY(analysis.fullOls.predict(pt.x))}
                  stroke="#595959"
                  strokeWidth="1.1"
                  strokeDasharray="3 2"
                  opacity="0.7"
                />
              ))}
              {fullLine && (
                <line
                  x1={mapSX(fullLine.x1)}
                  y1={mapSY(fullLine.y1)}
                  x2={mapSX(fullLine.x2)}
                  y2={mapSY(fullLine.y2)}
                  stroke="#1a4be0"
                  strokeWidth="2.5"
                />
              )}
              {dataset.points.map((pt) => (
                <circle
                  key={`sp-${pt.id}`}
                  cx={mapSX(pt.x)}
                  cy={mapSY(pt.y)}
                  r="4.2"
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              ))}
              <text
                x={PAD_L + plotW / 2}
                y={SCATTER_H - 6}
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

          <div className="grid grid-cols-2 gap-2.5 text-[14px]">
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">회귀 직선식</div>
              <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-[#111111]">
                {fmtEquation(analysis.fullOls.slope, analysis.fullOls.intercept)}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">설명력 (R²)</div>
              <div className="mt-0.5 tabular-nums font-mono text-[16px] font-semibold text-[#1a4be0]">
                {fmt(analysis.fullOls.r2, 3)}{' '}
                <span className="text-[13px] font-normal text-[var(--p-muted)]">
                  ({fmt(analysis.fullOls.r2 * 100, 1)}%)
                </span>
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                기울기 표준오차 (SE)
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                {fmt(analysis.tStat.seSlope, 3)}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                t-통계량 |t| (df={analysis.tStat.df})
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                {analysis.tStat.exactFit
                  ? '완전 선형'
                  : fmt(analysis.tStat.tStatAbs, 2)}
              </div>
            </div>
          </div>

          <p className="m-0 text-base text-[var(--p-muted)]">
            {dataset.xLabel} 1{dataset.xUnit} 증가할 때 {dataset.yLabel}은(는) 평균{' '}
            <strong className="tabular-nums text-[#111111]">
              {analysis.fullOls.slope >= 0 ? '+' : ''}
              {fmt(analysis.fullOls.slope, 2)}
              {dataset.yUnit}
            </strong>{' '}
            변화합니다. {analysis.tStat.note}
          </p>
        </article>

        {/* Right: ML Regression */}
        <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>
              기계학습 회귀 (훈련/테스트 분할 · 예측)
            </h2>
            <span className="rounded-[var(--r-sm)] border border-[#111111] bg-[#111111] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
              시드 #{activeSeed}
            </span>
          </div>

          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
            <svg
              role="img"
              aria-label={`기계학습 선형 회귀 산점도: 훈련 ${analysis.split.train.length}개(파란 원)로 적합 후 테스트 ${analysis.split.test.length}개(검은 삼각형) 평가, Test RMSE=${fmt(analysis.testMetrics.rmse, 2)}`}
              viewBox={`0 0 ${SCATTER_W} ${SCATTER_H}`}
              className="block h-auto w-full min-w-[300px]"
            >
              {yTicks.map((t, idx) => {
                const py = mapSY(t);
                return (
                  <g key={`my-${idx}`}>
                    <line
                      x1={PAD_L}
                      y1={py}
                      x2={SCATTER_W - PAD_R}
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
                  <g key={`mx-${idx}`}>
                    <line
                      x1={px}
                      y1={PAD_T}
                      x2={px}
                      y2={SCATTER_H - PAD_B}
                      stroke="#efefef"
                      strokeWidth="1"
                    />
                    <text
                      x={px}
                      y={SCATTER_H - PAD_B + 18}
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
                y1={SCATTER_H - PAD_B}
                x2={SCATTER_W - PAD_R}
                y2={SCATTER_H - PAD_B}
                stroke="#111111"
                strokeWidth="1.2"
              />
              <line
                x1={PAD_L}
                y1={PAD_T}
                x2={PAD_L}
                y2={SCATTER_H - PAD_B}
                stroke="#111111"
                strokeWidth="1.2"
              />
              {/* Test prediction error stems */}
              {analysis.split.test.map((pt) => (
                <line
                  key={`mr-${pt.id}`}
                  x1={mapSX(pt.x)}
                  y1={mapSY(pt.y)}
                  x2={mapSX(pt.x)}
                  y2={mapSY(analysis.trainOls.predict(pt.x))}
                  stroke="#111111"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
              ))}
              {trainLine && (
                <line
                  x1={mapSX(trainLine.x1)}
                  y1={mapSY(trainLine.y1)}
                  x2={mapSX(trainLine.x2)}
                  y2={mapSY(trainLine.y2)}
                  stroke="#1a4be0"
                  strokeWidth="2.5"
                />
              )}
              {ridgeLine && (
                <line
                  x1={mapSX(ridgeLine.x1)}
                  y1={mapSY(ridgeLine.y1)}
                  x2={mapSX(ridgeLine.x2)}
                  y2={mapSY(ridgeLine.y2)}
                  stroke="#111111"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              )}
              {/* Train points: circle #1a4be0 */}
              {analysis.split.train.map((pt) => (
                <circle
                  key={`mt-${pt.id}`}
                  cx={mapSX(pt.x)}
                  cy={mapSY(pt.y)}
                  r="4.2"
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              ))}
              {/* Test points: triangle #111111 */}
              {analysis.split.test.map((pt) => (
                <polygon
                  key={`me-${pt.id}`}
                  points={trianglePoints(mapSX(pt.x), mapSY(pt.y), 5.6)}
                  fill="#111111"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              ))}
              <text
                x={PAD_L + plotW / 2}
                y={SCATTER_H - 6}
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

          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--p-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="text-[#1a4be0]">
                ●
              </span>
              <span>훈련 데이터 ({analysis.split.train.length}개)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="text-[#111111]">
                ▲
              </span>
              <span>테스트 데이터 ({analysis.split.test.length}개)</span>
            </span>
            {params.ridgeLambda > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="font-mono text-[#111111]">
                  ---
                </span>
                <span>Ridge (λ={fmt(params.ridgeLambda, 1)})</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-[14px]">
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                훈련 적합식 (Train)
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-[#111111]">
                {fmtEquation(
                  analysis.trainOls.slope,
                  analysis.trainOls.intercept,
                )}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                테스트 RMSE (일반화)
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[16px] font-semibold text-[#1a4be0]">
                {fmt(analysis.testMetrics.rmse, 2)} {dataset.yUnit}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">테스트 MAE</div>
              <div className="mt-0.5 tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                {fmt(analysis.testMetrics.mae, 2)} {dataset.yUnit}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-2.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                테스트 R² (Test R²)
              </div>
              <div className="mt-0.5 tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                {fmt(analysis.testMetrics.r2, 3)}
              </div>
            </div>
          </div>

          <p className="m-0 text-base text-[var(--p-muted)]">
            시드를 바꾸면 훈련/테스트 구성이 달라져 Test RMSE가 변동합니다.
            모델의 실전 예측력은 훈련 오차가 아닌{' '}
            <strong className="text-[#111111]">테스트 오차</strong>로 평가합니다.
          </p>
        </article>
      </div>

      {/* Regression Evaluation Metrics Table */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <h2 className={headingClass}>회귀 평가 지표 비교 (MAE · MSE · RMSE · R²)</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[var(--p-ink)]">
                <th className="px-3 py-2.5 font-medium">지표</th>
                <th className="px-3 py-2.5 font-medium">통계적 (전체)</th>
                <th className="px-3 py-2.5 font-medium">기계학습 (훈련)</th>
                <th className="px-3 py-2.5 font-medium">기계학습 (테스트)</th>
                <th className="px-3 py-2.5 font-medium">해석 포인트</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--p-line)]">
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">MAE</td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.fullOls.mae, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.trainOls.mae, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5 font-semibold text-[#1a4be0]">
                  {fmt(analysis.testMetrics.mae, 2)}
                </td>
                <td className="px-3 py-2.5 text-[var(--p-muted)]">
                  평균 절대 오차 (원본 단위 {dataset.yUnit}, 이상치 영향 적음)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">MSE</td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.fullOls.mse, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.trainOls.mse, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5 font-semibold text-[#1a4be0]">
                  {fmt(analysis.testMetrics.mse, 2)}
                </td>
                <td className="px-3 py-2.5 text-[var(--p-muted)]">
                  평균 제곱 오차 (큰 오차에 제곱 가중치, 대표 손실 함수)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">RMSE</td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.fullOls.rmse, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.trainOls.rmse, 2)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5 font-semibold text-[#1a4be0]">
                  {fmt(analysis.testMetrics.rmse, 2)}
                </td>
                <td className="px-3 py-2.5 text-[var(--p-muted)]">
                  √MSE (원본 단위 {dataset.yUnit} 복원, 큰 오차 민감)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">R²</td>
                <td className="tabular-nums font-mono px-3 py-2.5 font-semibold text-[#1a4be0]">
                  {fmt(analysis.fullOls.r2, 3)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5">
                  {fmt(analysis.trainOls.r2, 3)}
                </td>
                <td className="tabular-nums font-mono px-3 py-2.5 font-semibold text-[#111111]">
                  {fmt(analysis.testMetrics.r2, 3)}
                </td>
                <td className="px-3 py-2.5 text-[var(--p-muted)]">
                  결정계수 (1에 가까울수록 우수, 테스트에서는 음수도 가능)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

      {/* Residual Analysis Plot */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>잔차 분석 (Residual Plot: x 대 y − ŷ)</h2>
          <span
            className={[
              'rounded-[var(--r-sm)] border px-2.5 py-0.5 text-[13px] font-medium',
              analysis.residualNote.curved
                ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                : 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
            ].join(' ')}
          >
            {analysis.residualNote.curved
              ? '곡률 패턴 감지 (비선형 의심)'
              : '0 주변 고른 분포 (선형 가정 양호)'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
          <svg
            role="img"
            aria-label={`잔차 플롯: ${dataset.xLabel}에 대한 전체 회귀 잔차 분포. ${analysis.residualNote.curved ? 'U자형 곡률 패턴이 관찰됨' : '0 기준선 주변에 고르게 분포함'}`}
            viewBox={`0 0 ${RESID_W} ${RESID_H}`}
            className="block h-auto w-full min-w-[420px]"
          >
            {showSdBand && (
              <rect
                x={PAD_L}
                y={mapRY(resSd)}
                width={rPlotW}
                height={Math.max(1, mapRY(-resSd) - mapRY(resSd))}
                fill="#e9edf7"
                opacity="0.65"
              />
            )}
            <line
              x1={PAD_L}
              y1={resZeroY}
              x2={RESID_W - PAD_R}
              y2={resZeroY}
              stroke="#111111"
              strokeWidth="1.5"
            />
            {showSdBand && (
              <>
                <line
                  x1={PAD_L}
                  y1={mapRY(resSd)}
                  x2={RESID_W - PAD_R}
                  y2={mapRY(resSd)}
                  stroke="#1a4be0"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <line
                  x1={PAD_L}
                  y1={mapRY(-resSd)}
                  x2={RESID_W - PAD_R}
                  y2={mapRY(-resSd)}
                  stroke="#1a4be0"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </>
            )}
            <text
              x={PAD_L - 8}
              y={resZeroY + 4}
              textAnchor="end"
              fontSize="12"
              fill="#111111"
            >
              0
            </text>
            <text
              x={PAD_L - 8}
              y={PAD_T + 10}
              textAnchor="end"
              fontSize="12"
              fill="#595959"
            >
              +{formatTick(resBound)}
            </text>
            <text
              x={PAD_L - 8}
              y={RESID_H - PAD_B}
              textAnchor="end"
              fontSize="12"
              fill="#595959"
            >
              −{formatTick(resBound)}
            </text>
            {xTicks.map((t, idx) => (
              <text
                key={`rx-${idx}`}
                x={mapRX(t)}
                y={RESID_H - PAD_B + 18}
                textAnchor="middle"
                fontSize="12"
                fill="#595959"
              >
                {formatTick(t)}
              </text>
            ))}
            <line
              x1={PAD_L}
              y1={PAD_T}
              x2={PAD_L}
              y2={RESID_H - PAD_B}
              stroke="#111111"
              strokeWidth="1.2"
            />
            <line
              x1={PAD_L}
              y1={RESID_H - PAD_B}
              x2={RESID_W - PAD_R}
              y2={RESID_H - PAD_B}
              stroke="#111111"
              strokeWidth="1.2"
            />
            {dataset.points.map((pt, i) => {
              const r = analysis.fullOls.residuals[i] ?? 0;
              const px = mapRX(pt.x);
              const py = mapRY(r);
              return (
                <g key={`res-${pt.id}`}>
                  <line
                    x1={px}
                    y1={resZeroY}
                    x2={px}
                    y2={py}
                    stroke="#595959"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={px}
                    cy={py}
                    r="4.2"
                    fill={r >= 0 ? '#1a4be0' : '#111111'}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                </g>
              );
            })}
            <text
              x={PAD_L + rPlotW / 2}
              y={RESID_H - 6}
              textAnchor="middle"
              fontSize="12"
              fill="#111111"
            >
              {dataset.xLabel} ({dataset.xUnit}) · 연파랑 음영: ±1 잔차 표준오차 (
              {fmt(resSd, 2)}
              {dataset.yUnit})
            </text>
          </svg>
        </div>

        <p className="m-0 text-base text-[var(--p-muted)]">
          {analysis.residualNote.summary} (예: &lsquo;주간 학습 시간&rsquo;은
          무작위 띠, &lsquo;일평균 기온&rsquo;은 뚜렷한 U자 곡률이 나타납니다.)
        </p>
      </article>

      {/* Regularized Regression: Ridge (L2) vs Lasso (L1) */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>규제 회귀 미리보기 (Ridge L2 대 Lasso L1)</h2>
          <span
            className={[
              'rounded-[var(--r-sm)] border px-2.5 py-0.5 text-[13px] font-medium tabular-nums',
              analysis.reg.lassoZeroed && params.ridgeLambda > 0
                ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)]',
            ].join(' ')}
          >
            {analysis.reg.lassoZeroed && params.ridgeLambda > 0
              ? 'Lasso 기울기 = 0 (변수 제거 효과)'
              : `Lasso 0 도달 기준 λ ≈ ${fmt(analysis.reg.lassoZeroThreshold, 2)}`}
          </span>
        </div>

        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
          <span className="flex items-center justify-between gap-2">
            <span>규제 강도 λ (훈련 데이터 표준화 기준)</span>
            <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
              λ = {fmt(params.ridgeLambda, 1)}
            </span>
          </span>
          <input
            type="range"
            aria-label="규제 강도 람다"
            min={MIN_RIDGE_LAMBDA}
            max={MAX_RIDGE_LAMBDA}
            step={STEP_RIDGE_LAMBDA}
            value={params.ridgeLambda}
            onChange={(event) => {
              const nextLambda = snapRidgeLambda(
                Number(event.target.value),
                params.ridgeLambda,
              );
              updateParams((prev) => ({ ...prev, ridgeLambda: nextLambda }));
            }}
            className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
          />
        </label>

        <div className="space-y-2.5">
          {[
            {
              name: 'OLS (규제 없음)',
              std: analysis.reg.olsStd,
              orig: analysis.reg.olsSlope,
              rmse: analysis.reg.olsRmse,
              barClass: 'bg-[#595959]',
            },
            {
              name: 'Ridge (L2: 제곱 벌점)',
              std: analysis.reg.ridgeStd,
              orig: analysis.reg.ridgeSlope,
              rmse: analysis.reg.ridgeRmse,
              barClass: 'bg-[#1a4be0]',
            },
            {
              name: 'Lasso (L1: 절댓값 벌점)',
              std: analysis.reg.lassoStd,
              orig: analysis.reg.lassoSlope,
              rmse: analysis.reg.lassoRmse,
              barClass: 'bg-[#111111]',
            },
          ].map((row) => (
            <div
              key={row.name}
              className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                <span className="font-medium text-[#111111]">{row.name}</span>
                <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                  표준화 w = <strong className="text-[#111111]">{fmt(row.std, 3)}</strong> ·
                  원본 기울기 {fmt(row.orig, 2)} · 훈련 RMSE {fmt(row.rmse, 2)}
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full border border-[var(--p-line)] bg-[#ffffff]">
                <div
                  className={`h-full transition-all ${row.barClass}`}
                  style={{ width: `${barWidthPct(row.std).toFixed(1)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <p className="m-0 text-base text-[var(--p-muted)]">
          λ를 높이면 <strong className="text-[#111111]">Ridge(L2)</strong>는
          기울기를 0에 가깝게 부드럽게 줄이지만 완전히 0으로 만들지는 않으며,{' '}
          <strong className="text-[#111111]">Lasso(L1)</strong>는 임계값을
          넘는 순간 기울기를 정확히 <code className="font-mono">0</code>으로
          만들어 불필요한 변수를 덜어 냅니다.
        </p>
      </article>

      {/* C2 Side-by-side Comparison Table */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <h2 className={headingClass}>두 접근의 비교 (통계적 회귀 대 기계학습 회귀)</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[#111111]">
                <th className="px-3 py-2.5 font-medium">비교 기준</th>
                <th className="px-3 py-2.5 font-medium">통계적 회귀모델</th>
                <th className="px-3 py-2.5 font-medium">기계학습 회귀모델</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--p-line)]">
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">핵심 목적</td>
                <td className="px-3 py-2.5">
                  변수 간 관계 해석, 계수 의미 추론 및 가정 점검
                </td>
                <td className="px-3 py-2.5">
                  처음 보는 새로운 데이터의 예측 오차 최소화(일반화)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">데이터 활용</td>
                <td className="px-3 py-2.5">전체 데이터에 한 번에 적합</td>
                <td className="px-3 py-2.5">
                  훈련 데이터로 학습, 테스트 데이터로 별도 검증
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">핵심 지표</td>
                <td className="px-3 py-2.5">
                  기울기·절편, SE, t-통계량, 설명력 R², 잔차 패턴
                </td>
                <td className="px-3 py-2.5">
                  Test MAE, MSE, RMSE, Test R² 및 규제 강도(λ)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-[#111111]">
                  최적화 수단
                </td>
                <td className="px-3 py-2.5" colSpan={2}>
                  최소제곱법(OLS)과 경사하강법(GD)은 둘 다 손실을 줄이는 공통
                  계산 수단이며, 두 접근을 가르는 기준이 아닙니다.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
