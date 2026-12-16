import { StrictMode, act, createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NeuralNetLab from '../../src/labs/neural-net-lab';
import {
  CNN_IMAGES,
  CNN_KERNELS,
  CNN_TOTAL_STEPS,
  DEFAULT_CNN_FILTER_PARAMS,
  DEFAULT_CUSTOM_KERNEL,
  DEFAULT_PERCEPTRON_MLP_PARAMS,
  LOGIC_GATES,
  MLP_SNAPSHOT_EPOCHS,
  MLP_TOTAL_EPOCHS,
  PLOT_ACTIVATION_IDS,
  applyActivation,
  applyActivationDerivative,
  computeConvolutionStep,
  computeFeatureMap,
  computeMaxPooling2x2,
  computeMlpBoundaryGrid,
  computeSingleBoundaryGrid,
  evaluateSinglePerceptron,
  forwardMlpPoint,
  getActiveKernelSpec,
  parseCnnFilterParams,
  parsePerceptronMlpParams,
  trainMlpGate,
} from '../../src/labs/neural-net-lab/engine';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';

function assertValidSummary(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  for (const item of [...summary.params, ...summary.metrics]) {
    expect(item.value).not.toContain('NaN');
    expect(item.value).not.toContain('Infinity');
  }
}

describe('neural-net-lab pure engine: single-layer perceptron', () => {
  it('solves AND and OR gates with 4/4 (100%) accuracy using optimal weights', () => {
    const andOpt = LOGIC_GATES.AND.optimalSingle;
    const andEval = evaluateSinglePerceptron(
      'AND',
      andOpt.w1,
      andOpt.w2,
      andOpt.bias,
    );
    expect(andEval.correctCount).toBe(4);
    expect(andEval.accuracy).toBe(1);
    expect(andEval.rows.map((r) => r.stepOut)).toEqual([0, 0, 0, 1]);

    const orOpt = LOGIC_GATES.OR.optimalSingle;
    const orEval = evaluateSinglePerceptron(
      'OR',
      orOpt.w1,
      orOpt.w2,
      orOpt.bias,
    );
    expect(orEval.correctCount).toBe(4);
    expect(orEval.accuracy).toBe(1);
    expect(orEval.rows.map((r) => r.stepOut)).toEqual([0, 1, 1, 1]);
  });

  it('proves XOR linear impossibility (max 3/4 = 75% across weight sweep)', () => {
    let bestCorrect = 0;
    for (let w1 = -3; w1 <= 3; w1 += 0.5) {
      for (let w2 = -3; w2 <= 3; w2 += 0.5) {
        for (let b = -3; b <= 3; b += 0.5) {
          const ev = evaluateSinglePerceptron('XOR', w1, w2, b);
          if (ev.correctCount > bestCorrect) {
            bestCorrect = ev.correctCount;
          }
        }
      }
    }
    expect(bestCorrect).toBe(3);

    const xorOpt = LOGIC_GATES.XOR.optimalSingle;
    const xorEval = evaluateSinglePerceptron(
      'XOR',
      xorOpt.w1,
      xorOpt.w2,
      xorOpt.bias,
    );
    expect(xorEval.correctCount).toBe(3);
    expect(xorEval.accuracy).toBe(0.75);
  });

  it('produces finite single-layer decision boundary probabilities in [0, 1]', () => {
    const grid = computeSingleBoundaryGrid(1.5, 1.5, -2.2, 16);
    expect(grid.length).toBe(256);
    for (const v of grid) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('neural-net-lab pure engine: activation functions & derivatives', () => {
  it('returns exact values and finite derivatives including extreme inputs', () => {
    expect(applyActivation('step', -0.01)).toBe(0);
    expect(applyActivation('step', 0)).toBe(1);
    expect(applyActivation('step', 2)).toBe(1);
    expect(applyActivation('sigmoid', 0)).toBeCloseTo(0.5, 10);
    expect(applyActivation('tanh', 0)).toBeCloseTo(0, 10);
    expect(applyActivation('relu', -3)).toBe(0);
    expect(applyActivation('relu', 0)).toBe(0);
    expect(applyActivation('relu', 3.5)).toBeCloseTo(3.5, 10);

    const testInputs = [-1000, -60, -2, -0.5, 0, 0.5, 2, 60, 1000, Infinity, -Infinity, NaN];
    for (const kind of PLOT_ACTIVATION_IDS) {
      for (const z of testInputs) {
        expect(Number.isFinite(applyActivation(kind, z))).toBe(true);
        expect(Number.isFinite(applyActivationDerivative(kind, z))).toBe(true);
      }
    }

    // Finite-difference derivative verification away from z=0
    const eps = 1e-5;
    for (const z of [-2.2, -0.4, 0.7, 2.5]) {
      for (const kind of ['sigmoid', 'tanh', 'relu'] as const) {
        const numeric =
          (applyActivation(kind, z + eps) - applyActivation(kind, z - eps)) /
          (2 * eps);
        const analytic = applyActivationDerivative(kind, z);
        expect(analytic).toBeCloseTo(numeric, 4);
      }
    }
  });
});

describe('neural-net-lab pure engine: MLP backpropagation', () => {
  it('converges XOR to 4/4 (100%) and low MSE (< 0.05) with hiddenUnits=2 for sigmoid and tanh across multiple seeds', () => {
    const seeds = [1, 2, 3, 7, 13, 42, 99];
    for (const actKind of ['sigmoid', 'tanh'] as const) {
      for (const seed of seeds) {
        const res = trainMlpGate('XOR', 2, actKind, seed);
        expect(res.snapshots.length).toBe(MLP_SNAPSHOT_EPOCHS.length);
        expect(res.snapshots[0].epoch).toBe(0);
        expect(res.finalSnapshot.epoch).toBe(MLP_TOTAL_EPOCHS);
        expect(res.finalSnapshot.correctCount).toBe(4);
        expect(res.finalSnapshot.accuracy).toBe(1);
        expect(res.finalSnapshot.mse).toBeLessThan(0.05);
        expect(res.finalSnapshot.mse).toBeLessThan(res.snapshots[0].mse);
      }
    }
  });

  it('converges XOR with ReLU (hiddenUnits >= 3) to 4/4 (100%) and tracks finite values / dead neurons gracefully', () => {
    const seeds = [1, 7, 42];
    for (const seed of seeds) {
      const res3 = trainMlpGate('XOR', 3, 'relu', seed);
      expect(res3.finalSnapshot.correctCount).toBe(4);
      expect(res3.finalSnapshot.mse).toBeLessThan(0.05);

      const res4 = trainMlpGate('XOR', 4, 'relu', seed);
      expect(res4.finalSnapshot.correctCount).toBe(4);
      expect(res4.finalSnapshot.mse).toBeLessThan(0.05);

      const res2 = trainMlpGate('XOR', 2, 'relu', seed);
      expect(Number.isFinite(res2.finalSnapshot.mse)).toBe(true);
      expect(res2.finalSnapshot.deadHiddenCount).toBeGreaterThanOrEqual(0);
      expect(res2.finalSnapshot.deadHiddenCount).toBeLessThanOrEqual(2);
    }
  });

  it('solves AND and OR with MLP and is strictly deterministic per seed', () => {
    for (const gate of ['AND', 'OR'] as const) {
      const res = trainMlpGate(gate, 2, 'sigmoid', 1);
      expect(res.finalSnapshot.correctCount).toBe(4);
      expect(res.finalSnapshot.mse).toBeLessThan(0.05);
    }

    const runA = trainMlpGate('XOR', 2, 'sigmoid', 42, 0.6);
    const runB = trainMlpGate('XOR', 2, 'sigmoid', 42, 0.6);
    expect(runA).toEqual(runB);

    const runOther = trainMlpGate('XOR', 2, 'sigmoid', 43, 0.6);
    expect(runOther.snapshots[0].wHidden).not.toEqual(runA.snapshots[0].wHidden);

    const grid = computeMlpBoundaryGrid(runA.finalSnapshot, 'sigmoid', 12);
    expect(grid.length).toBe(144);
    for (const v of grid) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }

    const fwd = forwardMlpPoint(runA.finalSnapshot, 'sigmoid', 0, 1);
    expect(fwd.predicted).toBe(1);
    expect(fwd.output).toBeGreaterThan(0.8);
  });
});

describe('neural-net-lab pure engine: CNN 3x3 convolution & 2x2 max pooling', () => {
  it('matches hand-verified Laplacian edge convolution, ReLU clamping, blur ÷9, and sharpen', () => {
    const cross = CNN_IMAGES.cross.pixels;
    const edge = CNN_KERNELS.edge;

    // (0,0) center (1,1)=0, orthogonal neighbors (0,1)=0,(1,0)=0,(1,2)=1,(2,1)=1 -> -2
    const step00Raw = computeConvolutionStep(cross, edge.weights, edge.divisor, 0, 0, false);
    expect(step00Raw.rawSum).toBe(-2);
    expect(step00Raw.normalized).toBe(-2);
    expect(step00Raw.activated).toBe(-2);
    expect(step00Raw.clampedByRelu).toBe(false);
    expect(step00Raw.terms.length).toBe(9);

    const step00Relu = computeConvolutionStep(cross, edge.weights, edge.divisor, 0, 0, true);
    expect(step00Relu.rawSum).toBe(-2);
    expect(step00Relu.activated).toBe(0);
    expect(step00Relu.clampedByRelu).toBe(true);

    // (0,1) center (1,2)=1, neighbors (0,2)=1,(1,1)=0,(1,3)=1,(2,2)=1 -> 4 - 3 = +1
    const step01 = computeConvolutionStep(cross, edge.weights, edge.divisor, 0, 1, true);
    expect(step01.rawSum).toBe(1);
    expect(step01.activated).toBe(1);

    // (1,1) center (2,2)=1, all 4 orthogonal neighbors = 1 -> 4 - 4 = 0 (flat interior)
    const step11 = computeConvolutionStep(cross, edge.weights, edge.divisor, 1, 1, true);
    expect(step11.rawSum).toBe(0);
    expect(step11.activated).toBe(0);

    // Blur normalization (÷9)
    const allOnes = new Array<number>(36).fill(1);
    const blur = CNN_KERNELS.blur;
    expect(blur.divisor).toBe(9);
    const blurOnes = computeFeatureMap(allOnes, blur.weights, blur.divisor, true);
    expect(blurOnes.featureMap.length).toBe(CNN_TOTAL_STEPS);
    for (const v of blurOnes.featureMap) {
      expect(v).toBeCloseTo(1, 10);
    }

    const diagBlur00 = computeConvolutionStep(
      CNN_IMAGES.diagonal.pixels,
      blur.weights,
      blur.divisor,
      0,
      0,
      true,
    );
    expect(diagBlur00.rawSum).toBe(3);
    expect(diagBlur00.normalized).toBeCloseTo(1 / 3, 10);

    // Sharpen on cross flat interior (1,1): 5*1 - 4*1 = 1
    const sharp = CNN_KERNELS.sharpen;
    const sharp11 = computeConvolutionStep(cross, sharp.weights, sharp.divisor, 1, 1, true);
    expect(sharp11.activated).toBe(1);

    // Vertical filter on box: left edge positive, right edge negative (suppressed by ReLU)
    const box = CNN_IMAGES.box.pixels;
    const vert = CNN_KERNELS.vertical;
    const boxVertRaw = computeFeatureMap(box, vert.weights, vert.divisor, false);
    const boxVertRelu = computeFeatureMap(box, vert.weights, vert.divisor, true);
    expect(boxVertRaw.featureMap[0]).toBeGreaterThan(0); // left vertical edge
    expect(boxVertRaw.featureMap[3]).toBeLessThan(0); // right vertical edge
    expect(boxVertRelu.featureMap[3]).toBe(0);
    expect(boxVertRelu.zeroedByReluCount).toBeGreaterThan(0);
  });

  it('computes exact 2x2 max pooling with deterministic first-tie winner index', () => {
    const map = [
      1, 4, -1, 0,
      4, 2, -2, -1,
      0, 0, 5, 3,
      0, 0, 2, 9,
    ];
    const pooled = computeMaxPooling2x2(map);
    expect(pooled.length).toBe(4);
    // Q1: [1, 4, 4, 2] -> max 4, first tie at index 1 (row 0, col 1)
    expect(pooled[0].maxValue).toBe(4);
    expect(pooled[0].winnerIndex).toBe(1);
    expect(pooled[0].winnerRow).toBe(0);
    expect(pooled[0].winnerCol).toBe(1);
    // Q2: [-1, 0, -2, -1] -> max 0 at index 3 (row 0, col 3)
    expect(pooled[1].maxValue).toBe(0);
    expect(pooled[1].winnerIndex).toBe(3);
    // Q3: all 0 -> max 0 at first index 8 (row 2, col 0)
    expect(pooled[2].maxValue).toBe(0);
    expect(pooled[2].winnerIndex).toBe(8);
    // Q4: [5, 3, 2, 9] -> max 9 at index 15 (row 3, col 3)
    expect(pooled[3].maxValue).toBe(9);
    expect(pooled[3].winnerIndex).toBe(15);
  });

  it('returns customKernel weights with divisor 1 when kernel is custom', () => {
    const custom = [1, 0, -1, 2, 0, -2, 1, 0, -1];
    const spec = getActiveKernelSpec({
      kernel: 'custom',
      imageId: 'box',
      applyRelu: false,
      customKernel: custom,
    });
    expect(spec.divisor).toBe(1);
    expect(spec.weights).toEqual(custom);
  });
});

describe('neural-net-lab prototype-safe param parsers', () => {
  it('starts XOR with a single line and respects a saved multilayer choice', () => {
    expect(parsePerceptronMlpParams(undefined)).toMatchObject({ gate: 'XOR', arch: 'single' });
    expect(parsePerceptronMlpParams({ arch: 'mlp' })).toMatchObject({ gate: 'XOR', arch: 'mlp' });
  });

  it('ignores inherited prototype properties and clamps invalid values for perceptron-mlp', () => {
    const inherited = Object.create({
      gate: 'AND',
      hiddenUnits: 4,
      arch: 'mlp',
      activation: 'tanh',
      learningRate: 1.2,
      w1: -2,
    });
    expect(parsePerceptronMlpParams(inherited)).toEqual(
      DEFAULT_PERCEPTRON_MLP_PARAMS,
    );
    expect(parsePerceptronMlpParams(null)).toEqual(DEFAULT_PERCEPTRON_MLP_PARAMS);
    expect(parsePerceptronMlpParams(['XOR'])).toEqual(
      DEFAULT_PERCEPTRON_MLP_PARAMS,
    );

    const nullProto = Object.assign(Object.create(null), {
      gate: 'OR',
      hiddenUnits: 99,
      arch: 'single',
      activation: 'relu',
      learningRate: -5,
      w1: 10,
      w2: NaN,
      bias: -10,
    });
    expect(parsePerceptronMlpParams(nullProto)).toEqual({
      gate: 'OR',
      hiddenUnits: 4,
      arch: 'single',
      activation: 'relu',
      learningRate: 0.1,
      w1: 3,
      w2: DEFAULT_PERCEPTRON_MLP_PARAMS.w2,
      bias: -3,
    });
  });

  it('ignores inherited prototype properties and validates customKernel for cnn-filter', () => {
    const inherited = Object.create({
      kernel: 'blur',
      imageId: 'diagonal',
      applyRelu: false,
      customKernel: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    });
    expect(parseCnnFilterParams(inherited)).toEqual(DEFAULT_CNN_FILTER_PARAMS);
    expect(parseCnnFilterParams(undefined)).toEqual(DEFAULT_CNN_FILTER_PARAMS);
    expect(parseCnnFilterParams('edge')).toEqual(DEFAULT_CNN_FILTER_PARAMS);

    // Wrong length or non-finite falls back cleanly
    expect(
      parseCnnFilterParams({ kernel: 'custom', customKernel: [1, 2] })
        .customKernel,
    ).toEqual(DEFAULT_CUSTOM_KERNEL);
    expect(
      parseCnnFilterParams({
        kernel: 'custom',
        customKernel: [0, 0, 0, 0, NaN, 0, 0, 0, 0],
      }).customKernel,
    ).toEqual(DEFAULT_CUSTOM_KERNEL);

    // Clamps integer custom kernel to [-2, 2]
    const parsed = parseCnnFilterParams({
      kernel: 'custom',
      imageId: 'box',
      applyRelu: false,
      customKernel: [-5, -1.6, 0, 1, 9, 2, -2, 0.2, 1.4],
    });
    expect(parsed).toEqual({
      kernel: 'custom',
      imageId: 'box',
      applyRelu: false,
      customKernel: [-2, -2, 0, 1, 2, 2, -2, 0, 1],
    });
  });
});

describe('neural-net-lab React StrictMode contract & runtime behavior', () => {
  it('renders perceptron-mlp in StrictMode, decouples onParamsChange from playback, toggles single-layer null playback, restores Back/Forward & re-emits step-0 reset', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'perceptron-mlp',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          initialParams: { arch: 'mlp' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="neural-net-lab"][data-preset-id="perceptron-mlp"]',
    );
    expect(root).not.toBeNull();

    // Preserves defaultParams keys gate & hiddenUnits
    const lastParamsCall = onParamsChange.mock.calls.slice(-1)[0];
    expect(lastParamsCall[0]).toMatchObject({ gate: 'XOR', hiddenUnits: 2, arch: 'mlp' });
    expect(lastParamsCall[1]).toBe(1);

    // Emits playback state in MLP mode
    const initialPlayback = onPlaybackChange.mock.calls.slice(
      -1,
    )[0][0] as StepPlaybackState;
    expect(initialPlayback).not.toBeNull();
    expect(initialPlayback.currentStep).toBe(0);
    expect(initialPlayback.totalSteps).toBe(MLP_SNAPSHOT_EPOCHS.length);

    // Summary valid & unique labels
    assertValidSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // All SVGs finite & zero clickable <g>
    const svgs = container.querySelectorAll('svg[role="img"]');
    expect(svgs.length).toBeGreaterThanOrEqual(3);
    for (const svg of svgs) {
      expect(svg.innerHTML).not.toContain('NaN');
      expect(svg.innerHTML).not.toContain('Infinity');
      expect(svg.querySelectorAll('g[role="button"]').length).toBe(0);
    }

    // Seeking playback MUST NOT call onParamsChange!
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      initialPlayback.onSeek(MLP_SNAPSHOT_EPOCHS.length - 1);
    });
    expect(onParamsChange).not.toHaveBeenCalled();
    const finalSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    assertValidSummary(finalSummary);
    expect(finalSummary.metrics.some((m) => m.value.includes('4 / 4 (100%)'))).toBe(
      true,
    );

    // Step-0 repeated clean reset MUST re-emit both onPlaybackChange and onSummaryChange
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'perceptron-mlp',
          presentationMode: false,
          resetSignal: 1,
          seed: 1,
          initialParams: { arch: 'mlp' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    const afterReset1 = onPlaybackChange.mock.calls.slice(
      -1,
    )[0][0] as StepPlaybackState;
    expect(afterReset1.currentStep).toBe(0);

    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'perceptron-mlp',
          presentationMode: false,
          resetSignal: 2,
          seed: 1,
          initialParams: { arch: 'mlp' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(
      (onPlaybackChange.mock.calls.slice(-1)[0][0] as StepPlaybackState)
        .currentStep,
    ).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();

    // Switch to single-layer perceptron -> emits null playback & shows XOR impossibility proof
    fireEvent.click(screen.getByRole('button', { name: '단층 퍼셉트론' }));
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    expect(
      screen.getByText(/왜 단층 퍼셉트론은 XOR을 100% 풀 수 없을까/),
    ).toBeInTheDocument();

    // Switch to AND and click optimal weights button -> 4/4 (100%)
    fireEvent.click(screen.getByRole('button', { name: /AND/ }));
    fireEvent.click(
      screen.getByRole('button', { name: '최적 가중치 예시 맞춤' }),
    );
    expect(screen.getByText('4 / 4 (100%)')).toBeInTheDocument();

    // Back/Forward restoration via resetSignal with initialParams
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'perceptron-mlp',
          presentationMode: false,
          resetSignal: 3,
          seed: 7,
          initialParams: {
            gate: 'OR',
            hiddenUnits: 3,
            arch: 'single',
            w1: 1.5,
            w2: 1.5,
            bias: -0.7,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      gate: 'OR',
      hiddenUnits: 3,
      arch: 'single',
      w1: 1.5,
      w2: 1.5,
      bias: -0.7,
    });
    expect(onParamsChange.mock.calls.slice(-1)[0][1]).toBe(7);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders cnn-filter in StrictMode, avoids role="grid", decouples playback from onParamsChange, supports blur ÷9 & custom kernel & resetSignal re-emission', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'cnn-filter',
          presentationMode: false,
          resetSignal: 0,
          seed: 5,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="neural-net-lab"][data-preset-id="cnn-filter"]',
    );
    expect(root).not.toBeNull();
    // Never use role="grid" directly wrapping <button>
    expect(container.querySelector('[role="grid"]')).toBeNull();

    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      kernel: 'edge',
      imageId: 'cross',
      applyRelu: true,
    });

    const playback = onPlaybackChange.mock.calls.slice(
      -1,
    )[0][0] as StepPlaybackState;
    expect(playback.totalSteps).toBe(16);
    expect(playback.currentStep).toBe(0);
    assertValidSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Stepping playback does NOT trigger onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      playback.onStepDelta(1);
    });
    expect(onParamsChange).not.toHaveBeenCalled();
    const step1Playback = onPlaybackChange.mock.calls.slice(
      -1,
    )[0][0] as StepPlaybackState;
    expect(step1Playback.currentStep).toBe(1);
    expect(onSummaryChange).toHaveBeenCalled();

    // Select blur kernel -> displays ÷ 9 normalization badge
    fireEvent.click(screen.getByRole('button', { name: '흐림 (÷9)' }));
    expect(screen.getByText('÷ 9 정규화')).toBeInTheDocument();
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      kernel: 'blur',
    });

    // Select custom kernel -> renders 9 weight selects and updates customKernel
    fireEvent.click(screen.getByRole('button', { name: '사용자 정의' }));
    const weightSelects = screen.getAllByRole('combobox');
    expect(weightSelects.length).toBe(9);
    fireEvent.change(weightSelects[4], { target: { value: '2' } });
    const latestCustom = (
      onParamsChange.mock.calls.slice(-1)[0][0] as { customKernel: number[] }
    ).customKernel;
    expect(latestCustom[4]).toBe(2);

    // Toggle ReLU off
    fireEvent.click(screen.getByRole('button', { name: /ReLU max\(0, z\)/ }));
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      applyRelu: false,
    });

    // Back/Forward restore via resetSignal
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'cnn-filter',
          presentationMode: false,
          resetSignal: 1,
          seed: 9,
          initialParams: {
            kernel: 'vertical',
            imageId: 'box',
            applyRelu: false,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      kernel: 'vertical',
      imageId: 'box',
      applyRelu: false,
    });
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Repeated step-0 clean reset ALWAYS re-emits playback & summary
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NeuralNetLab, {
          presetId: 'cnn-filter',
          presentationMode: false,
          resetSignal: 2,
          seed: 5,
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
        createElement(NeuralNetLab, {
          presetId: 'cnn-filter',
          presentationMode: false,
          resetSignal: 3,
          seed: 5,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(
      (onPlaybackChange.mock.calls.slice(-1)[0][0] as StepPlaybackState)
        .currentStep,
    ).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();
    assertValidSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('falls back cleanly to perceptron-mlp on unknown presetId', () => {
    const { container } = render(
      createElement(NeuralNetLab, {
        presetId: 'unknown-preset',
        presentationMode: false,
        resetSignal: 0,
        seed: 1,
        onParamsChange: vi.fn(),
        onPlaybackChange: vi.fn(),
        onSummaryChange: vi.fn(),
      }),
    );
    expect(
      container.querySelector(
        'section[data-lab-id="neural-net-lab"][data-preset-id="perceptron-mlp"]',
      ),
    ).not.toBeNull();
  });
});
