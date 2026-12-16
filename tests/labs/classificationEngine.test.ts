import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CLASSIFICATION_SCORE_DATASETS,
  ML_CLASSIFICATION_DATASETS,
  type MlClassPoint,
} from '../../src/content/datasets';
import ClassificationLab from '../../src/labs/classification-lab';
import {
  MAX_ADDED_POINTS,
  buildThresholdCurve,
  computeBoundaryGrid,
  computeConfusionMetrics,
  computeGini,
  evaluateClassifierAccuracy,
  formatTreeRules,
  getBoundaryDataset,
  getScoreDataset,
  normalizeOddK,
  normalizeThreshold,
  parseConfusionMetricsParams,
  parseDecisionBoundariesParams,
  predictKnn,
  predictTree,
  sigmoid,
  trainDecisionTree,
  trainLogisticRegression,
  type TreeNode,
} from '../../src/labs/classification-lab/engine';
import type { LabExperimentSummary } from '../../src/labs/types';

function assertTreeGiniNonIncreasing(node: TreeNode): void {
  if (node.kind === 'leaf') {
    expect(node.gini).toBeGreaterThanOrEqual(0);
    expect(node.gini).toBeLessThanOrEqual(0.5 + 1e-9);
    return;
  }
  expect(node.weightedChildGini).toBeLessThanOrEqual(node.gini + 1e-12);
  expect(node.giniGain).toBeGreaterThanOrEqual(0);
  expect(node.left.count + node.right.count).toBe(node.count);
  assertTreeGiniNonIncreasing(node.left);
  assertTreeGiniNonIncreasing(node.right);
}

function assertUniqueSummaryLabels(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

describe('classification-lab pure engine', () => {
  it('keeps the moons interleaved so one straight boundary misses more training points than either local rule', () => {
    const points = getBoundaryDataset('moons-nonlinear').points;
    const line = trainLogisticRegression(points);
    const tree = trainDecisionTree(points, 2);
    expect(points).toHaveLength(32);
    expect(evaluateClassifierAccuracy(points, line.predictLabel).correct).toBe(26);
    expect(evaluateClassifierAccuracy(points, (x, y) => predictKnn(points, x, y, 3).label).correct).toBe(30);
    expect(evaluateClassifierAccuracy(points, (x, y) => predictTree(tree, x, y).label).correct).toBe(28);
  });

  it('achieves 100% training accuracy for k-NN (k=1) on unique points, handles ties/empty safely, and normalizes even k to odd', () => {
    for (const ds of ML_CLASSIFICATION_DATASETS) {
      const ev = evaluateClassifierAccuracy(
        ds.points,
        (x, y) => predictKnn(ds.points, x, y, 1).label,
      );
      expect(ev.total).toBe(ds.points.length);
      expect(ev.accuracy).toBe(1);
      expect(ev.correct).toBe(ds.points.length);
    }

    // Empty point set guard
    expect(predictKnn([], 0.5, 0.5, 3)).toEqual({ label: 0, prob1: 0 });
    expect(evaluateClassifierAccuracy([], () => 1)).toEqual({
      correct: 0,
      total: 0,
      accuracy: null,
      confusion: { tp: 0, fp: 0, fn: 0, tn: 0 },
    });

    // k larger than points.length clamps safely
    const tiny: MlClassPoint[] = [
      { x: 0.1, y: 0.1, label: 1 },
      { x: 0.2, y: 0.2, label: 1 },
      { x: 0.9, y: 0.9, label: 0 },
    ];
    expect(predictKnn(tiny, 0.5, 0.5, 15).label).toBe(1);

    // Deterministic tie-break: closer distance wins; exact equidistant defaults to 0
    const closerOne: MlClassPoint[] = [
      { x: 0.45, y: 0.5, label: 1 },
      { x: 0.9, y: 0.5, label: 0 },
    ];
    expect(predictKnn(closerOne, 0.5, 0.5, 2)).toEqual({ label: 1, prob1: 0.5 });

    const equidistant: MlClassPoint[] = [
      { x: 0.4, y: 0.5, label: 1 },
      { x: 0.6, y: 0.5, label: 0 },
    ];
    expect(predictKnn(equidistant, 0.5, 0.5, 2)).toEqual({
      label: 0,
      prob1: 0.5,
    });

    // Even k normalization in [1, 15]
    expect(normalizeOddK(0)).toBe(1);
    expect(normalizeOddK(1)).toBe(1);
    expect(normalizeOddK(2)).toBe(3);
    expect(normalizeOddK(4)).toBe(5);
    expect(normalizeOddK(14)).toBe(15);
    expect(normalizeOddK(16)).toBe(15);
    expect(normalizeOddK(Number.NaN)).toBe(3);
    for (let raw = -5; raw <= 20; raw += 1) {
      const normalized = normalizeOddK(raw);
      expect(normalized % 2).toBe(1);
      expect(normalized).toBeGreaterThanOrEqual(1);
      expect(normalized).toBeLessThanOrEqual(15);
    }
  });

  it('trains CART decision trees with non-increasing Gini impurity and monotonic accuracy with maxDepth', () => {
    expect(computeGini(0, 0)).toBe(0);
    expect(computeGini(10, 0)).toBe(0);
    expect(computeGini(5, 5)).toBeCloseTo(0.5, 10);

    for (const ds of ML_CLASSIFICATION_DATASETS) {
      for (const depth of [1, 2, 3, 5]) {
        const tree = trainDecisionTree(ds.points, depth);
        assertTreeGiniNonIncreasing(tree);
      }
    }

    // moons-nonlinear: higher maxDepth achieves >= accuracy of maxDepth=1
    const moons = getBoundaryDataset('moons-nonlinear').points;
    const moonsD1 = evaluateClassifierAccuracy(
      moons,
      (x, y) => predictTree(trainDecisionTree(moons, 1), x, y).label,
    );
    const moonsD4 = evaluateClassifierAccuracy(
      moons,
      (x, y) => predictTree(trainDecisionTree(moons, 4), x, y).label,
    );
    expect(moonsD4.accuracy!).toBeGreaterThanOrEqual(moonsD1.accuracy!);

    // overlap-noise: deeper tree strictly improves training accuracy over depth=1
    const overlap = getBoundaryDataset('overlap-noise').points;
    const overlapD1 = evaluateClassifierAccuracy(
      overlap,
      (x, y) => predictTree(trainDecisionTree(overlap, 1), x, y).label,
    );
    const overlapD5 = evaluateClassifierAccuracy(
      overlap,
      (x, y) => predictTree(trainDecisionTree(overlap, 5), x, y).label,
    );
    expect(overlapD5.accuracy!).toBeGreaterThan(overlapD1.accuracy!);

    // Human-readable Korean rules include split syntax & Gini delta
    const linearTree = trainDecisionTree(
      getBoundaryDataset('linear-sep').points,
      2,
    );
    const rules = formatTreeRules(linearTree);
    expect(rules.length).toBeGreaterThanOrEqual(3);
    expect(rules[0]).toMatch(/x[₁₂] <= \d\.\d{2}/);
    expect(rules[0]).toContain('지니');
    expect(rules[0]).toContain('Δ');

    // Empty points guard
    const emptyTree = trainDecisionTree([], 3);
    expect(emptyTree.kind).toBe('leaf');
    expect(predictTree(emptyTree, 0.5, 0.5)).toEqual({ label: 0, prob1: 0 });
  });

  it('trains deterministic logistic regression (>=90% on linear-sep) and keeps sigmoid finite on extreme inputs', () => {
    for (const z of [-1000, -1e100, -30, 0, 30, 1000, 1e100, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NaN]) {
      const s = sigmoid(z);
      expect(Number.isFinite(s)).toBe(true);
      expect(Number.isNaN(s)).toBe(false);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(1000)).toBeGreaterThan(0.999999);
    expect(sigmoid(-1000)).toBeLessThan(0.000001);

    const linear = getBoundaryDataset('linear-sep').points;
    const modelA = trainLogisticRegression(linear);
    const modelB = trainLogisticRegression(linear);
    expect(modelA.w1).toBe(modelB.w1);
    expect(modelA.w2).toBe(modelB.w2);
    expect(modelA.bias).toBe(modelB.bias);

    const ev = evaluateClassifierAccuracy(linear, modelA.predictLabel);
    expect(ev.accuracy).not.toBeNull();
    expect(ev.accuracy!).toBeGreaterThanOrEqual(0.9);
    expect(Number.isFinite(modelA.finalLoss)).toBe(true);

    // Constant coordinate guard (zero std) & empty points guard
    const constantPts: MlClassPoint[] = [
      { x: 0.5, y: 0.5, label: 0 },
      { x: 0.5, y: 0.5, label: 1 },
    ];
    const constModel = trainLogisticRegression(constantPts);
    expect(Number.isFinite(constModel.predictProb(0.5, 0.5))).toBe(true);
    expect(trainLogisticRegression([]).predictProb(0.5, 0.5)).toBe(0.5);

    // Boundary grid returns finite [0, 1] values for all 3 models
    for (const model of ['knn', 'tree', 'logistic'] as const) {
      const grid = computeBoundaryGrid(linear, { model, k: 3, maxDepth: 2 }, 16);
      expect(grid).toHaveLength(256);
      for (let i = 0; i < grid.length; i += 1) {
        expect(Number.isFinite(grid[i])).toBe(true);
        expect(grid[i]).toBeGreaterThanOrEqual(0);
        expect(grid[i]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('computes exact confusion metrics, returns null (never NaN) on zero denominators, and proves accuracy paradox on imbalanced-screening', () => {
    const imbalanced = getScoreDataset('imbalanced-screening').samples;

    // Default threshold 0.5 on imbalanced-screening:
    // Positives >= 0.5: P01(0.94), P02(0.82), P03(0.68) => TP=3, FN=2
    // Negatives >= 0.5: N01(0.78), N02(0.64), N03(0.57), N04(0.52) => FP=4, TN=41
    const m50 = computeConfusionMetrics(imbalanced, 0.5);
    expect(m50.tp).toBe(3);
    expect(m50.fp).toBe(4);
    expect(m50.fn).toBe(2);
    expect(m50.tn).toBe(41);
    expect(m50.total).toBe(50);
    expect(m50.accuracy).toBeCloseTo(44 / 50, 10);
    expect(m50.precision).toBeCloseTo(3 / 7, 10);
    expect(m50.recall).toBeCloseTo(3 / 5, 10);
    expect(m50.f1).toBeCloseTo(0.5, 10);
    expect(m50.fpr).toBeCloseTo(4 / 45, 10);

    // Accuracy paradox at threshold = 0.95 (max prob is 0.94)
    const m95 = computeConfusionMetrics(imbalanced, 0.95);
    expect(m95.tp).toBe(0);
    expect(m95.fp).toBe(0);
    expect(m95.fn).toBe(5);
    expect(m95.tn).toBe(45);
    expect(m95.accuracy).toBe(0.9);
    expect(m95.recall).toBe(0);
    expect(m95.precision).toBeNull();
    expect(m95.f1).toBeNull();
    expect(m95.fpr).toBe(0);

    // threshold = 0.99 on balanced-spam (max prob is 0.96) -> TP+FP = 0 => precision & f1 null
    const spam = getScoreDataset('balanced-spam').samples;
    const m99 = computeConfusionMetrics(spam, 0.99);
    expect(m99.tp + m99.fp).toBe(0);
    expect(m99.precision).toBeNull();
    expect(m99.f1).toBeNull();
    expect(m99.recall).toBe(0);

    // Zero precision + zero recall (TP=0, FP=1, FN=1) -> F1 strictly null (never NaN)
    const zeroTp = computeConfusionMetrics(
      [
        { id: 'A', prob: 0.2, actual: 1 },
        { id: 'B', prob: 0.8, actual: 0 },
      ],
      0.5,
    );
    expect(zeroTp.precision).toBe(0);
    expect(zeroTp.recall).toBe(0);
    expect(zeroTp.f1).toBeNull();

    // Empty sample list -> all ratio metrics null
    const empty = computeConfusionMetrics([], 0.5);
    expect(empty.total).toBe(0);
    expect(empty.accuracy).toBeNull();
    expect(empty.precision).toBeNull();
    expect(empty.recall).toBeNull();
    expect(empty.f1).toBeNull();
    expect(empty.fpr).toBeNull();

    // Threshold curves & ROC AUC
    const curve = buildThresholdCurve(imbalanced);
    expect(curve.points).toHaveLength(21);
    expect(curve.points[0].threshold).toBe(0);
    expect(curve.points[20].threshold).toBe(1);
    expect(curve.aucRoc).not.toBeNull();
    expect(curve.aucRoc!).toBeGreaterThan(0.7);
    expect(curve.aucRoc!).toBeLessThanOrEqual(1);
    expect(buildThresholdCurve([]).aucRoc).toBeNull();
  });

  it('never mutates deep-frozen datasets and ignores prototype-inherited or non-plain initialParams', () => {
    const beforeClass = JSON.stringify(ML_CLASSIFICATION_DATASETS);
    const beforeScore = JSON.stringify(CLASSIFICATION_SCORE_DATASETS);

    for (const ds of ML_CLASSIFICATION_DATASETS) {
      predictKnn(ds.points, 0.3, 0.7, 5);
      trainDecisionTree(ds.points, 5);
      trainLogisticRegression(ds.points, 100, 1.5);
      computeBoundaryGrid(ds.points, { model: 'knn', k: 3, maxDepth: 2 }, 12);
    }
    for (const ds of CLASSIFICATION_SCORE_DATASETS) {
      computeConfusionMetrics(ds.samples, 0.5);
      buildThresholdCurve(ds.samples);
    }

    expect(JSON.stringify(ML_CLASSIFICATION_DATASETS)).toBe(beforeClass);
    expect(JSON.stringify(CLASSIFICATION_SCORE_DATASETS)).toBe(beforeScore);

    // Non-plain objects fall back cleanly
    expect(parseDecisionBoundariesParams(null)).toEqual({
      model: 'logistic',
      k: 3,
      maxDepth: 2,
      datasetId: 'moons-nonlinear',
    });
    expect(parseDecisionBoundariesParams([])).toEqual({
      model: 'logistic',
      k: 3,
      maxDepth: 2,
      datasetId: 'moons-nonlinear',
    });
    expect(parseConfusionMetricsParams(null)).toEqual({
      threshold: 0.5,
      scoreDataset: 'imbalanced-screening',
    });
    expect(parseConfusionMetricsParams([])).toEqual({
      threshold: 0.5,
      scoreDataset: 'imbalanced-screening',
    });

    // Prototype-inherited keys are ignored via Object.hasOwn
    const inheritedBoundary = Object.create({
      model: 'tree',
      k: 9,
      maxDepth: 5,
      datasetId: 'overlap-noise',
    }) as Record<string, unknown>;
    expect(parseDecisionBoundariesParams(inheritedBoundary)).toEqual({
      model: 'logistic',
      k: 3,
      maxDepth: 2,
      datasetId: 'moons-nonlinear',
    });

    const inheritedConfusion = Object.create({
      threshold: 0.85,
      scoreDataset: 'balanced-spam',
    }) as Record<string, unknown>;
    expect(parseConfusionMetricsParams(inheritedConfusion)).toEqual({
      threshold: 0.5,
      scoreDataset: 'imbalanced-screening',
    });

    // Even k and out-of-range threshold snap cleanly
    expect(
      parseDecisionBoundariesParams({
        model: 'tree',
        k: 4,
        maxDepth: 99,
        datasetId: 'moons-nonlinear',
      }),
    ).toEqual({
      model: 'tree',
      k: 5,
      maxDepth: 5,
      datasetId: 'moons-nonlinear',
    });
    expect(normalizeThreshold(0.01)).toBe(0.05);
    expect(normalizeThreshold(0.99)).toBe(0.95);
    expect(normalizeThreshold(0.32)).toBe(0.3);
  });
});

describe('ClassificationLab component (StrictMode, jsdom-safe canvas)', () => {
  it('renders decision-boundaries preset safely when getContext returns null, shows sourceLabel, adds keyboard points up to cap, and handles resetSignal Back/Forward & clean re-emission', () => {
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);

    try {
      const onParamsChange = vi.fn();
      const onSummaryChange = vi.fn();
      const onPlaybackChange = vi.fn();

      const { container, rerender, unmount } = render(
        createElement(
          StrictMode,
          null,
          createElement(ClassificationLab, {
            presetId: 'decision-boundaries',
            presentationMode: false,
            resetSignal: 0,
            seed: 42,
            initialParams: { model: 'knn', k: 4, maxDepth: 2, datasetId: 'linear-sep' },
            onParamsChange,
            onPlaybackChange,
            onSummaryChange,
          }),
        ),
      );

      const root = container.querySelector(
        'section[data-lab-id="classification-lab"][data-preset-id="decision-boundaries"]',
      );
      expect(root).not.toBeNull();

      // S5 sourceLabel badge visibly rendered
      expect(
        screen.getByText('가상 교육용 데이터 (수업 체험용)'),
      ).toBeInTheDocument();

      // Even k=4 snapped safely to odd k=5
      expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
        { model: 'knn', k: 5, maxDepth: 2, datasetId: 'linear-sep' },
        42,
      ]);
      expect(onPlaybackChange).toHaveBeenCalledWith(null);

      const initialSummary = onSummaryChange.mock.calls.slice(
        -1,
      )[0][0] as LabExperimentSummary;
      assertUniqueSummaryLabels(initialSummary);

      // Keyboard point addition works & updates count/summary
      const xInput = screen.getByLabelText('x1 좌표') as HTMLInputElement;
      const yInput = screen.getByLabelText('x2 좌표') as HTMLInputElement;
      const addBtn = screen.getByRole('button', { name: '점 추가' });

      fireEvent.change(xInput, { target: { value: '0.25' } });
      fireEvent.change(yInput, { target: { value: '0.80' } });
      fireEvent.click(addBtn);
      expect(
        screen.getByText(/표본 33건 \(기본 32 \+ 추가 1\)/),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: `추가 점 지우기 (1/${MAX_ADDED_POINTS})`,
        }),
      ).toBeEnabled();

      // Switch brush to class 0 and add up to MAX_ADDED_POINTS cap (+20)
      fireEvent.click(screen.getByRole('button', { name: /클래스 0/ }));
      for (let i = 1; i <= MAX_ADDED_POINTS + 2; i += 1) {
        fireEvent.click(addBtn);
      }
      expect(
        screen.getByText(
          `표본 ${32 + MAX_ADDED_POINTS}건 (기본 32 + 추가 ${MAX_ADDED_POINTS})`,
        ),
      ).toBeInTheDocument();
      expect(addBtn).toBeDisabled();

      // Clear button empties added points, then add 1 back to verify resetSignal clears it
      fireEvent.click(
        screen.getByRole('button', {
          name: `추가 점 지우기 (${MAX_ADDED_POINTS}/${MAX_ADDED_POINTS})`,
        }),
      );
      expect(
        screen.getByText(/표본 32건 \(기본 32 \+ 추가 0\)/),
      ).toBeInTheDocument();
      expect(addBtn).toBeEnabled();
      fireEvent.click(addBtn);
      expect(
        screen.getByText(/표본 33건 \(기본 32 \+ 추가 1\)/),
      ).toBeInTheDocument();

      // Switch to Decision Tree & verify Korean Gini rules rendered
      fireEvent.click(screen.getByRole('button', { name: '결정 트리' }));
      expect(screen.getAllByText(/지니/).length).toBeGreaterThan(0);

      // Switch to Logistic Regression & verify equation readout
      fireEvent.click(screen.getByRole('button', { name: '로지스틱 회귀' }));
      expect(screen.getByText(/p = σ\(/)).toBeInTheDocument();

      // Sibling classifiers covered in collapsible <details>
      expect(screen.getByText(/나이브 베이즈 \(Naive Bayes\)/)).toBeInTheDocument();
      expect(screen.getByText(/서포트 벡터 머신 \(SVM\)/)).toBeInTheDocument();
      expect(screen.getByText(/랜덤 포레스트 \(Random Forest\)/)).toBeInTheDocument();

      // Back/Forward restoration via resetSignal with non-empty initialParams clears added points
      onPlaybackChange.mockClear();
      onSummaryChange.mockClear();
      rerender(
        createElement(
          StrictMode,
          null,
          createElement(ClassificationLab, {
            presetId: 'decision-boundaries',
            presentationMode: false,
            resetSignal: 1,
            seed: 99,
            initialParams: {
              model: 'tree',
              k: 7,
              maxDepth: 4,
              datasetId: 'overlap-noise',
            },
            onParamsChange,
            onPlaybackChange,
            onSummaryChange,
          }),
        ),
      );

      expect(onPlaybackChange).toHaveBeenCalledWith(null);
      expect(onSummaryChange).toHaveBeenCalled();
      expect(
        screen.getByText(/표본 32건 \(기본 32 \+ 추가 0\)/),
      ).toBeInTheDocument();
      expect(
        (screen.getByLabelText('분류 데이터셋 선택') as HTMLSelectElement)
          .value,
      ).toBe('overlap-noise');
      expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
        { model: 'tree', k: 7, maxDepth: 4, datasetId: 'overlap-noise' },
        99,
      ]);
      assertUniqueSummaryLabels(
        onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
      );

      // Repeated clean resets (resetSignal 2 -> 3) still re-emit playback(null) and summary
      rerender(
        createElement(
          StrictMode,
          null,
          createElement(ClassificationLab, {
            presetId: 'decision-boundaries',
            presentationMode: false,
            resetSignal: 2,
            seed: 42,
            onParamsChange,
            onPlaybackChange,
            onSummaryChange,
          }),
        ),
      );
      onPlaybackChange.mockClear();
      onSummaryChange.mockClear();
      rerender(
        createElement(
          StrictMode,
          null,
          createElement(ClassificationLab, {
            presetId: 'decision-boundaries',
            presentationMode: false,
            resetSignal: 3,
            seed: 42,
            onParamsChange,
            onPlaybackChange,
            onSummaryChange,
          }),
        ),
      );
      expect(onPlaybackChange).toHaveBeenCalledWith(null);
      expect(onSummaryChange).toHaveBeenCalled();
      expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
        { model: 'logistic', k: 3, maxDepth: 2, datasetId: 'moons-nonlinear' },
        42,
      ]);

      unmount();
      expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    } finally {
      getContextSpy.mockRestore();
    }
  });

  it('renders confusion-metrics preset, shows 정의 불가 (0/0) at threshold=0.95 with accuracy paradox, emits finite SVGs, and supports resetSignal Back/Forward & clean re-emission', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(ClassificationLab, {
          presetId: 'confusion-metrics',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="classification-lab"][data-preset-id="confusion-metrics"]',
    );
    expect(root).not.toBeNull();
    expect(
      screen.getByText('가상 교육용 데이터 (수업 체험용)'),
    ).toBeInTheDocument();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);

    const summary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(summary);

    // Semantic confusion matrix table exists with expected default counts
    const table = screen.getByRole('table');
    expect(within(table).getByText('3건')).toBeInTheDocument(); // TP
    expect(within(table).getByText('41건')).toBeInTheDocument(); // TN

    // Click '전부 음성 0.95' scenario chip -> accuracy 90.0%, recall 0.0%, precision & F1 show 정의 불가 (0/0)
    fireEvent.click(screen.getByRole('button', { name: '전부 음성 0.95' }));
    expect(screen.getAllByText('정의 불가 (0/0)').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('90.0%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('0.0%').length).toBeGreaterThanOrEqual(1);
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('Infinity');

    // All role="img" SVGs contain finite coordinates and zero clickable <g>
    const svgs = container.querySelectorAll('svg[role="img"]');
    expect(svgs.length).toBe(3);
    for (const svg of svgs) {
      expect(svg.innerHTML).not.toContain('NaN');
      expect(svg.innerHTML).not.toContain('Infinity');
      expect(svg.querySelectorAll('g[role="button"]').length).toBe(0);
    }

    // Back/Forward restoration via resetSignal
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClassificationLab, {
          presetId: 'confusion-metrics',
          presentationMode: false,
          resetSignal: 1,
          seed: 12,
          initialParams: { threshold: 0.25, scoreDataset: 'balanced-spam' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { threshold: 0.25, scoreDataset: 'balanced-spam' },
      12,
    ]);
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Repeated clean reset re-emits playback(null) and summary
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClassificationLab, {
          presetId: 'confusion-metrics',
          presentationMode: false,
          resetSignal: 2,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClassificationLab, {
          presetId: 'confusion-metrics',
          presentationMode: false,
          resetSignal: 3,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { threshold: 0.5, scoreDataset: 'imbalanced-screening' },
      7,
    ]);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
