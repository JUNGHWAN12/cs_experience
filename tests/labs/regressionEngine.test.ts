import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ML_REGRESSION_DATASETS,
  type MlRegressionPoint,
} from '../../src/content/datasets';
import RegressionLab from '../../src/labs/regression-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  DEFAULT_GD_POLY_PARAMS,
  DEFAULT_STAT_VS_ML_PARAMS,
  analyzeResidualPattern,
  buildDegreeErrorCurve,
  clipLineToBox,
  computeLinearTStatApprox,
  computeNextSeed,
  evaluateRegressionMetrics,
  fitLinearOls,
  fitPolynomialRegression,
  fitRegularizedComparison,
  getRegressionDataset,
  parseGdPolyParams,
  parseStatVsMlParams,
  splitTrainTest,
  traceGradientDescent,
} from '../../src/labs/regression-lab/engine';

describe('regression-lab pure engine', () => {
  it('recovers exact linear fit on noiseless y = 2x + 5 and safely guards zero-variance x or y and empty input', () => {
    const noiseless: MlRegressionPoint[] = [
      { id: 'P1', x: 0, y: 5 },
      { id: 'P2', x: 1, y: 7 },
      { id: 'P3', x: 2, y: 9 },
      { id: 'P4', x: 5, y: 15 },
      { id: 'P5', x: 10, y: 25 },
    ];
    const ols = fitLinearOls(noiseless);
    expect(ols.slope).toBeCloseTo(2, 10);
    expect(ols.intercept).toBeCloseTo(5, 10);
    expect(ols.r2).toBeCloseTo(1, 10);
    expect(ols.rmse).toBeCloseTo(0, 10);
    expect(ols.mae).toBeCloseTo(0, 10);
    expect(ols.mse).toBeCloseTo(0, 10);
    expect(ols.predict(7)).toBeCloseTo(19, 10);

    const exactT = computeLinearTStatApprox(noiseless, ols);
    expect(exactT.exactFit).toBe(true);
    expect(Number.isFinite(exactT.tStatAbs)).toBe(true);
    expect(Number.isFinite(exactT.seSlope)).toBe(true);

    // Zero-variance x guard (no NaN)
    const vertical: MlRegressionPoint[] = [
      { id: 'V1', x: 4, y: 10 },
      { id: 'V2', x: 4, y: 20 },
      { id: 'V3', x: 4, y: 30 },
    ];
    const vOls = fitLinearOls(vertical);
    expect(vOls.slope).toBe(0);
    expect(vOls.intercept).toBeCloseTo(20, 10);
    expect(vOls.r2).toBe(0);
    expect(Number.isFinite(vOls.rmse)).toBe(true);
    expect(Number.isNaN(vOls.slope)).toBe(false);
    expect(Number.isNaN(vOls.r2)).toBe(false);

    // Zero-variance y guard (no NaN)
    const horizontal: MlRegressionPoint[] = [
      { id: 'H1', x: 1, y: 12 },
      { id: 'H2', x: 2, y: 12 },
      { id: 'H3', x: 3, y: 12 },
    ];
    const hOls = fitLinearOls(horizontal);
    expect(hOls.slope).toBe(0);
    expect(hOls.intercept).toBe(12);
    expect(hOls.r2).toBe(0);
    expect(hOls.rmse).toBe(0);

    // Empty arrays guard
    expect(evaluateRegressionMetrics([], [])).toEqual({
      mae: 0,
      mse: 0,
      rmse: 0,
      r2: 0,
    });
    expect(fitLinearOls([]).residuals).toEqual([]);
  });

  it('splits train/test deterministically per seed, never mutates frozen ML_REGRESSION_DATASETS, and keeps train >= 2 and test >= 2', () => {
    const study = getRegressionDataset('study-score');
    const snapshotIds = study.points.map((p) => p.id);

    const a = splitTrainTest(study.points, 0.25, 2026);
    const b = splitTrainTest(study.points, 0.25, 2026);
    const c = splitTrainTest(study.points, 0.25, 2027);

    expect(a.train.map((p) => p.id)).toEqual(b.train.map((p) => p.id));
    expect(a.test.map((p) => p.id)).toEqual(b.test.map((p) => p.id));
    expect(a.test.map((p) => p.id)).not.toEqual(c.test.map((p) => p.id));
    expect(a.train.length + a.test.length).toBe(study.points.length);
    expect(study.points.map((p) => p.id)).toEqual(snapshotIds);

    // Small 4-point dataset still enforces train >= 2 and test >= 2 across extreme ratios
    const tiny = study.points.slice(0, 4);
    for (const ratio of [0.01, 0.15, 0.25, 0.45, 0.99]) {
      const sp = splitTrainTest(tiny, ratio, 42);
      expect(sp.train.length).toBeGreaterThanOrEqual(2);
      expect(sp.test.length).toBeGreaterThanOrEqual(2);
      expect(sp.train.length + sp.test.length).toBe(4);
    }

    // All built-in frozen datasets split cleanly without throwing on freeze
    for (const ds of ML_REGRESSION_DATASETS) {
      const sp = splitTrainTest(ds.points, 0.3, 99);
      expect(sp.train.length).toBeGreaterThanOrEqual(2);
      expect(sp.test.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('shrinks slope smoothly with Ridge (L2) and reaches exact 0 with Lasso (L1) for sufficiently large lambda', () => {
    const study = getRegressionDataset('study-score');
    const r0 = fitRegularizedComparison(study.points, 0);
    const r1 = fitRegularizedComparison(study.points, 1);
    const r5 = fitRegularizedComparison(study.points, 5);
    const r10 = fitRegularizedComparison(study.points, 10);

    expect(r0.ridgeStd).toBeCloseTo(r0.olsStd, 10);
    expect(r0.lassoStd).toBeCloseTo(r0.olsStd, 10);

    // Ridge strictly shrinks toward 0 but never reaches 0
    expect(Math.abs(r1.ridgeStd)).toBeLessThan(Math.abs(r0.ridgeStd));
    expect(Math.abs(r5.ridgeStd)).toBeLessThan(Math.abs(r1.ridgeStd));
    expect(Math.abs(r10.ridgeStd)).toBeLessThan(Math.abs(r5.ridgeStd));
    expect(Math.abs(r10.ridgeStd)).toBeGreaterThan(0);
    expect(Math.abs(r10.ridgeSlope)).toBeGreaterThan(0);

    // Lasso reaches exact 0 at large lambda
    expect(Math.abs(r1.lassoStd)).toBeLessThan(Math.abs(r0.lassoStd));
    expect(r5.lassoStd).toBe(0);
    expect(r5.lassoSlope).toBe(0);
    expect(r5.lassoZeroed).toBe(true);
    expect(r10.lassoStd).toBe(0);
    expect(r10.lassoSlope).toBe(0);
    expect(r10.lassoZeroed).toBe(true);
  });

  it('detects curved residual pattern on temp-power and random band on study-score', () => {
    const study = getRegressionDataset('study-score');
    const studyRes = analyzeResidualPattern(
      study.points,
      fitLinearOls(study.points).residuals,
    );
    expect(studyRes.curved).toBe(false);

    const temp = getRegressionDataset('temp-power');
    const tempRes = analyzeResidualPattern(
      temp.points,
      fitLinearOls(temp.points).residuals,
    );
    expect(tempRes.curved).toBe(true);
  });

  it('traces gradient descent converging at lr = 0.25 and safely diverging at lr = 1.1 and extreme lr without NaN/Infinity', () => {
    const study = getRegressionDataset('study-score');
    const ols = fitLinearOls(study.points);

    const conv = traceGradientDescent(study.points, 0.25, 40);
    expect(conv.diverged).toBe(false);
    expect(conv.converged).toBe(true);
    const convFinal = conv.steps[conv.steps.length - 1];
    expect(convFinal.slopeOrig).toBeCloseTo(ols.slope, 4);
    expect(convFinal.b).toBeCloseTo(ols.intercept, 4);
    expect(convFinal.loss).toBeLessThan(conv.steps[0].loss);
    // Monotonically non-increasing MSE for lr = 0.25
    for (let i = 1; i < conv.steps.length; i += 1) {
      expect(conv.steps[i].loss).toBeLessThanOrEqual(
        conv.steps[i - 1].loss + 1e-12,
      );
    }

    // Oscillating convergence at lr = 0.92
    const osc = traceGradientDescent(study.points, 0.92, 40);
    expect(osc.diverged).toBe(false);
    expect(osc.oscillating).toBe(true);

    // Diverging at lr = 1.1 and extreme lr = 5.0 with zero NaN/Infinity
    for (const badLr of [1.08, 1.1, 5.0]) {
      const div = traceGradientDescent(study.points, badLr, 40);
      expect(div.diverged).toBe(true);
      expect(div.steps.length).toBeGreaterThanOrEqual(2);
      for (const s of div.steps) {
        expect(Number.isFinite(s.w)).toBe(true);
        expect(Number.isFinite(s.slopeOrig)).toBe(true);
        expect(Number.isFinite(s.b)).toBe(true);
        expect(Number.isFinite(s.grad)).toBe(true);
        expect(Number.isFinite(s.loss)).toBe(true);
        expect(Number.isFinite(s.lossOrigMse)).toBe(true);
      }
    }

    // Zero-variance x guard in GD
    const flatX: MlRegressionPoint[] = [
      { id: 'X1', x: 5, y: 1 },
      { id: 'X2', x: 5, y: 3 },
    ];
    const flatTrace = traceGradientDescent(flatX, 0.25);
    expect(flatTrace.steps).toHaveLength(1);
    expect(Number.isFinite(flatTrace.steps[0].loss)).toBe(true);
  });

  it('fits polynomial regression degrees 1..9 with finite values on temp-power and degree 2 beats degree 1 on test RMSE', () => {
    const temp = getRegressionDataset('temp-power');
    const split = splitTrainTest(temp.points, 0.25, 2026);

    for (let d = 1; d <= 9; d += 1) {
      const fit = fitPolynomialRegression(split.train, d);
      expect(fit.coeffs).toHaveLength(d + 1);
      for (const c of fit.coeffs) {
        expect(Number.isFinite(c)).toBe(true);
      }
      for (const pt of temp.points) {
        expect(Number.isFinite(fit.predict(pt.x))).toBe(true);
      }
      expect(Number.isFinite(fit.metrics.rmse)).toBe(true);
    }

    const curve = buildDegreeErrorCurve(split.train, split.test, 9);
    expect(curve.points).toHaveLength(9);
    const deg1 = curve.points[0];
    const deg2 = curve.points[1];
    expect(deg2.testRmse).toBeLessThan(deg1.testRmse);
    expect(deg1.classification).toBe('underfit');
    expect(curve.bestDegree).toBeGreaterThanOrEqual(2);
  });

  it('ignores prototype-inherited keys and non-plain objects in parameter parsers and produces distinct next seeds', () => {
    const inheritedStat = Object.create({
      testRatio: 0.4,
      datasetId: 'temp-power',
      ridgeLambda: 6,
    }) as Record<string, unknown>;
    expect(parseStatVsMlParams(inheritedStat)).toEqual(DEFAULT_STAT_VS_ML_PARAMS);
    expect(parseStatVsMlParams(null)).toEqual(DEFAULT_STAT_VS_ML_PARAMS);
    expect(parseStatVsMlParams(['bad'])).toEqual(DEFAULT_STAT_VS_ML_PARAMS);

    const inheritedGd = Object.create({
      degree: 8,
      learningRate: 0.9,
      subMode: 'poly',
      datasetId: 'ad-visits',
      testRatio: 0.4,
    }) as Record<string, unknown>;
    expect(parseGdPolyParams(inheritedGd)).toEqual(DEFAULT_GD_POLY_PARAMS);
    expect(parseGdPolyParams(undefined)).toEqual(DEFAULT_GD_POLY_PARAMS);
    expect(parseGdPolyParams([])).toEqual(DEFAULT_GD_POLY_PARAMS);

    // Clipping line segment guard
    expect(clipLineToBox(Number.NaN, 0, 0, 10, 0, 10)).toBeNull();
    const s1 = computeNextSeed(1);
    const s2 = computeNextSeed(s1);
    expect(s1).not.toBe(1);
    expect(s2).not.toBe(s1);
  });
});

describe('RegressionLab components (StrictMode)', () => {
  it('renders stat-vs-ml-regression with sourceLabel badge, C2 framing, null playback, unique summary labels, rapid resplit, and resetSignal re-hydration', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'stat-vs-ml-regression',
          presentationMode: false,
          resetSignal: 0,
          seed: 2026,
          initialParams: {
            testRatio: 0.99,
            datasetId: 'invalid',
            ridgeLambda: -5,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="regression-lab"][data-preset-id="stat-vs-ml-regression"]',
      ),
    ).not.toBeNull();

    // S5 sourceLabel badge visible
    expect(
      screen.getByText('가상 교육용 데이터 (수업 체험용)'),
    ).toBeInTheDocument();

    // C2 pedagogical framing present (explicitly rejects OLS vs GD framing)
    expect(
      screen.getByText(/최소제곱법 대 경사하강법.*핵심 차이가 아닙니다/),
    ).toBeInTheDocument();
    expect(screen.getByText(/통계적 회귀 \(전체 데이터 · 해석\)/)).toBeInTheDocument();
    expect(
      screen.getByText(/기계학습 회귀 \(훈련\/테스트 분할 · 예측\)/),
    ).toBeInTheDocument();

    // Non-stepping preset emits null playback
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);

    // Clamped params emitted
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      testRatio: 0.45,
      datasetId: 'study-score',
      ridgeLambda: 0,
    });

    // Summary invariants
    const summary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(summary.reproduceUrl).toBe('');
    expect(new Set(summary.params.map((p) => p.label)).size).toBe(
      summary.params.length,
    );
    expect(new Set(summary.metrics.map((m) => m.label)).size).toBe(
      summary.metrics.length,
    );

    // Rapid resplit clicks produce distinct seeds
    onParamsChange.mockClear();
    const resplitBtn = screen.getByRole('button', { name: /새 시드로 재분할/ });
    fireEvent.click(resplitBtn);
    const seedAfter1 = onParamsChange.mock.calls.slice(-1)[0][1] as number;
    fireEvent.click(resplitBtn);
    const seedAfter2 = onParamsChange.mock.calls.slice(-1)[0][1] as number;
    expect(seedAfter1).not.toBe(2026);
    expect(seedAfter2).not.toBe(seedAfter1);

    // Switch dataset to temp-power -> residual plot detects curvature
    fireEvent.change(screen.getByLabelText('데이터셋 선택'), {
      target: { value: 'temp-power' },
    });
    expect(screen.getByText(/곡률 패턴 감지/)).toBeInTheDocument();

    // Drag lambda to 6 -> Lasso hits 0 badge
    fireEvent.change(screen.getByLabelText('규제 강도 람다'), {
      target: { value: '6' },
    });
    expect(screen.getByText(/Lasso 기울기 = 0/)).toBeInTheDocument();

    // resetSignal with non-empty initialParams (Back/Forward) re-emits playback(null) & summary
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'stat-vs-ml-regression',
          presentationMode: false,
          resetSignal: 1,
          seed: 55,
          initialParams: {
            testRatio: 0.35,
            datasetId: 'ad-visits',
            ridgeLambda: 2.5,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { testRatio: 0.35, datasetId: 'ad-visits', ridgeLambda: 2.5 },
      55,
    ]);

    // Clean reset restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'stat-vs-ml-regression',
          presentationMode: false,
          resetSignal: 2,
          seed: 55,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual(
      DEFAULT_STAT_VS_ML_PARAMS,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders gradient-descent-poly, toggles playback between valid state and null across gd <-> poly, decouples onParamsChange from ticks, shows alert on divergence, and re-emits on resetSignal at step 0', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'gradient-descent-poly',
          presentationMode: false,
          resetSignal: 0,
          seed: 101,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="regression-lab"][data-preset-id="gradient-descent-poly"]',
      ),
    ).not.toBeNull();
    expect(
      screen.getByText('가상 교육용 데이터 (수업 체험용)'),
    ).toBeInTheDocument();

    // Initially in gd sub-mode with valid playback state
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBe(41);

    // Step ticks MUST NOT trigger onParamsChange, MUST trigger onSummaryChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(3);
    });
    expect(latestPlayback!.currentStep).toBe(3);
    act(() => {
      latestPlayback!.onSeek(7);
    });
    expect(latestPlayback!.currentStep).toBe(7);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Verify summary invariants in gd mode
    const gdSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(gdSummary.reproduceUrl).toBe('');
    expect(new Set(gdSummary.params.map((p) => p.label)).size).toBe(
      gdSummary.params.length,
    );
    expect(new Set(gdSummary.metrics.map((m) => m.label)).size).toBe(
      gdSummary.metrics.length,
    );

    // Return to step 0 and increment resetSignal -> re-emits playback & summary even at step 0
    act(() => {
      latestPlayback!.onSeek(0);
    });
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'gradient-descent-poly',
          presentationMode: false,
          resetSignal: 1,
          seed: 101,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();

    // Click diverge chip (1.08) -> role="alert" banner appears & zero NaN/Infinity in SVGs
    fireEvent.click(screen.getByRole('button', { name: '발산 1.08' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/발산 경고/);
    act(() => {
      latestPlayback!.onSeek(latestPlayback!.totalSteps - 1);
    });
    for (const svg of container.querySelectorAll('svg[role="img"]')) {
      expect(svg.innerHTML).not.toContain('NaN');
      expect(svg.innerHTML).not.toContain('Infinity');
    }

    // Toggle gd -> poly: onPlaybackChange emits null
    fireEvent.click(
      screen.getByRole('button', { name: '다항 회귀 · 과적합' }),
    );
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);

    // Set degree = 9 -> zero NaN/Infinity in poly SVGs & valid unique summary labels
    fireEvent.change(screen.getByLabelText('다항 차수'), {
      target: { value: '9' },
    });
    for (const svg of container.querySelectorAll('svg[role="img"]')) {
      expect(svg.innerHTML).not.toContain('NaN');
      expect(svg.innerHTML).not.toContain('Infinity');
    }
    const polySummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(polySummary.reproduceUrl).toBe('');
    expect(new Set(polySummary.params.map((p) => p.label)).size).toBe(
      polySummary.params.length,
    );
    expect(new Set(polySummary.metrics.map((m) => m.label)).size).toBe(
      polySummary.metrics.length,
    );

    // Toggle poly -> gd: onPlaybackChange emits valid playback state again at step 0
    fireEvent.click(
      screen.getByRole('button', { name: '경사 하강법 (손실 함수)' }),
    );
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // Back/Forward resetSignal re-hydrates non-empty initialParams into poly mode & emits null playback
    onPlaybackChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RegressionLab, {
          presetId: 'gradient-descent-poly',
          presentationMode: true,
          resetSignal: 2,
          seed: 77,
          initialParams: {
            degree: 2,
            learningRate: 0.25,
            subMode: 'poly',
            datasetId: 'temp-power',
            testRatio: 0.3,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      {
        degree: 2,
        learningRate: 0.25,
        subMode: 'poly',
        datasetId: 'temp-power',
        testRatio: 0.3,
      },
      77,
    ]);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
