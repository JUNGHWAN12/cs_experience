import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RecursionStackLab from '../../src/labs/recursion-stack-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  EXPRESSION_COMPARISON,
  GLOBAL_BONUS_VALUE,
  INDUCTION_PAIRS,
  MAX_SAFE_DEPTH,
  buildFibonacciComparison,
  computeScopeChainGrade,
  parseCallStackParams,
  parseRecursionCompareParams,
  traceCallStack,
  traceHanoi,
  type PegId,
} from '../../src/labs/recursion-stack-lab/engine';

function assertUniqueSummary(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

describe('recursion-stack-lab pure engine', () => {
  it('traces factorial(0) = 1 and factorial(5) = 120 with maxDepth = n + 1 and empty final stack', () => {
    const fact0 = traceCallStack('factorial', 0);
    expect(fact0.finalResult).toBe('1');
    expect(fact0.overflow).toBe(false);
    expect(fact0.maxDepth).toBe(1);
    expect(fact0.totalCalls).toBe(1);
    expect(fact0.steps[fact0.steps.length - 1].frames).toEqual([]);
    expect(fact0.steps[fact0.steps.length - 1].eventType).toBe('done');

    const fact5 = traceCallStack('factorial', 5);
    expect(fact5.finalResult).toBe('120');
    expect(fact5.overflow).toBe(false);
    expect(fact5.maxDepth).toBe(6);
    expect(fact5.totalCalls).toBe(6);
    expect(fact5.steps[fact5.steps.length - 1].frames).toEqual([]);
    expect(fact5.steps[fact5.steps.length - 1].eventType).toBe('done');

    // Out-of-range inputs clamped to [0, 8]
    expect(traceCallStack('factorial', -4).n).toBe(0);
    expect(traceCallStack('factorial', 99).n).toBe(8);
    expect(traceCallStack('factorial', 8).finalResult).toBe('40320');
  });

  it('traces sum-to(10) = 55 with maxDepth = 10 and empty final stack', () => {
    const sum10 = traceCallStack('sum-to', 10);
    expect(sum10.finalResult).toBe('55');
    expect(sum10.overflow).toBe(false);
    expect(sum10.maxDepth).toBe(10);
    expect(sum10.totalCalls).toBe(10);
    expect(sum10.steps[sum10.steps.length - 1].frames).toEqual([]);

    const sum1 = traceCallStack('sum-to', 1);
    expect(sum1.finalResult).toBe('1');
    expect(sum1.maxDepth).toBe(1);
  });

  it('keeps globals separate from frame-local variables in scope-chain and returns exact grade', () => {
    expect(computeScopeChainGrade(98)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 100,
      grade: 'A',
    });
    expect(computeScopeChainGrade(85)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 90,
      grade: 'A',
    });
    expect(computeScopeChainGrade(82)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 87,
      grade: 'B',
    });
    expect(computeScopeChainGrade(65)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 70,
      grade: 'C',
    });
    expect(computeScopeChainGrade(55)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 60,
      grade: 'D',
    });
    expect(computeScopeChainGrade(40)).toEqual({
      bonus: GLOBAL_BONUS_VALUE,
      adjusted: 45,
      grade: 'F',
    });

    const scope = traceCallStack('scope-chain', 82);
    expect(scope.finalResult).toBe('B (87점)');
    expect(scope.maxDepth).toBe(3);
    expect(scope.totalCalls).toBe(3);

    // Every step exposes BONUS strictly inside globals, never duplicated into frame locals
    for (const step of scope.steps) {
      expect(step.globals).toHaveLength(1);
      expect(step.globals[0].name).toBe('BONUS');
      expect(step.globals[0].value).toBe(String(GLOBAL_BONUS_VALUE));
      for (const frame of step.frames) {
        expect(frame.locals.some((v) => v.name === 'BONUS')).toBe(false);
        expect(frame.params.some((v) => v.name === 'BONUS')).toBe(false);
      }
    }

    // main.base remains unchanged (82) even after applyBonus computes 87
    const returnToMainStep = scope.steps[scope.steps.length - 2];
    expect(returnToMainStep.frames[0].fnName).toBe('main');
    expect(
      returnToMainStep.frames[0].locals.find((v) => v.name === 'base')?.value,
    ).toBe('82');

    // Final step clears call stack while global BONUS persists
    const last = scope.steps[scope.steps.length - 1];
    expect(last.frames).toEqual([]);
    expect(last.globals[0].name).toBe('BONUS');
  });

  it('halts missing-base safely at MAX_SAFE_DEPTH = 12 with overflow = true', () => {
    const broken = traceCallStack('missing-base', 5);
    expect(MAX_SAFE_DEPTH).toBe(12);
    expect(broken.overflow).toBe(true);
    expect(broken.finalResult).toBeNull();
    expect(broken.maxDepth).toBe(MAX_SAFE_DEPTH);
    expect(broken.totalCalls).toBe(MAX_SAFE_DEPTH);

    const last = broken.steps[broken.steps.length - 1];
    expect(last.eventType).toBe('overflow');
    expect(last.frames).toHaveLength(MAX_SAFE_DEPTH);
    expect(last.message).toContain('StackOverflowError');
    expect(last.message).toContain(String(MAX_SAFE_DEPTH));
  });

  it('computes exact fibonacci values, naive/memo call counts, clamping, and finite SVG tree layout', () => {
    const fib0 = buildFibonacciComparison(0, false);
    expect(fib0.value).toBe(0);
    expect(fib0.naiveCalls).toBe(1);
    expect(fib0.memoCalls).toBe(1);

    const fib1 = buildFibonacciComparison(1, false);
    expect(fib1.value).toBe(1);
    expect(fib1.naiveCalls).toBe(1);
    expect(fib1.memoCalls).toBe(1);

    const fib5 = buildFibonacciComparison(5, false);
    expect(fib5.value).toBe(5);
    expect(fib5.naiveCalls).toBe(15);

    const fib6 = buildFibonacciComparison(6, false);
    expect(fib6.value).toBe(8);
    expect(fib6.naiveCalls).toBe(25);
    expect(fib6.nodes).toHaveLength(25);
    expect(fib6.iterSteps).toBe(5);

    const fib7 = buildFibonacciComparison(7, false);
    expect(fib7.value).toBe(13);
    expect(fib7.naiveCalls).toBe(41);
    expect(fib7.nodes).toHaveLength(41);

    // memoCalls < naiveCalls for every n >= 3
    for (let k = 3; k <= 10; k += 1) {
      const cmp = buildFibonacciComparison(k, true);
      expect(cmp.memoCalls).toBeLessThan(cmp.naiveCalls);
      expect(cmp.memoCacheHits).toBe(k - 2);
      expect(cmp.nodes.some((node) => node.cacheHit)).toBe(true);
    }

    // Naive mode clamps n to <= 8; memoized allows up to 10
    const clampedNaive = buildFibonacciComparison(10, false);
    expect(clampedNaive.n).toBe(8);
    expect(clampedNaive.naiveCalls).toBe(67);

    const clampedMemo = buildFibonacciComparison(15, true);
    expect(clampedMemo.n).toBe(10);
    expect(clampedMemo.value).toBe(55);

    // Layout coordinates are all finite
    expect(Number.isFinite(fib6.layout.width)).toBe(true);
    expect(Number.isFinite(fib6.layout.height)).toBe(true);
    for (const node of fib6.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }

    expect(INDUCTION_PAIRS.length).toBe(3);
    expect(EXPRESSION_COMPARISON.length).toBe(3);
  });

  it('solves Tower of Hanoi in 2^disks - 1 moves for disks 1..5 without ever violating size invariant', () => {
    const pegIds: readonly PegId[] = ['A', 'B', 'C'];

    for (let disks = 1; disks <= 5; disks += 1) {
      const result = traceHanoi(disks);
      const expectedMoves = 2 ** disks - 1;
      expect(result.disks).toBe(disks);
      expect(result.totalMoves).toBe(expectedMoves);
      expect(result.steps).toHaveLength(expectedMoves + 1);

      for (const step of result.steps) {
        const seen: number[] = [];
        for (const peg of pegIds) {
          const stack = step.pegs[peg];
          for (let i = 0; i < stack.length - 1; i += 1) {
            // Bottom (i) MUST always be strictly larger than upper disk (i + 1)
            expect(stack[i]).toBeGreaterThan(stack[i + 1]);
          }
          seen.push(...stack);
        }
        seen.sort((a, b) => a - b);
        expect(seen).toEqual(
          Array.from({ length: disks }, (_, idx) => idx + 1),
        );
      }

      const finalStep = result.steps[result.steps.length - 1];
      expect(finalStep.moveNumber).toBe(expectedMoves);
      expect(finalStep.pegs.A).toEqual([]);
      expect(finalStep.pegs.B).toEqual([]);
      expect(finalStep.pegs.C).toEqual(
        Array.from({ length: disks }, (_, idx) => disks - idx),
      );
    }
  });

  it('ignores prototype-inherited properties and invalid inputs in param parsers', () => {
    const protoCall = { example: 'missing-base', n: 8 };
    const inheritedCall = Object.create(protoCall) as Record<string, unknown>;
    expect(parseCallStackParams(inheritedCall)).toEqual({
      example: 'factorial',
      n: 5,
    });
    expect(parseCallStackParams(null)).toEqual({ example: 'factorial', n: 5 });
    expect(parseCallStackParams(['factorial', 3])).toEqual({
      example: 'factorial',
      n: 5,
    });

    const protoRec = {
      example: 'hanoi',
      n: 10,
      memoized: true,
      hanoiDisks: 5,
    };
    const inheritedRec = Object.create(protoRec) as Record<string, unknown>;
    expect(parseRecursionCompareParams(inheritedRec)).toEqual({
      example: 'fibonacci',
      n: 6,
      memoized: false,
      hanoiDisks: 3,
    });
    expect(
      parseRecursionCompareParams({ example: 'fibonacci', n: 10, memoized: false }),
    ).toEqual({
      example: 'fibonacci',
      n: 8,
      memoized: false,
      hanoiDisks: 3,
    });
  });
});

describe('recursion-stack-lab StrictMode component contracts', () => {
  it('syncs playback, decouples onParamsChange from step ticks, handles overflow, and re-hydrates/re-emits on resetSignal for call-stack-trace', () => {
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
        createElement(RecursionStackLab, {
          presetId: 'unknown-preset-falls-back',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="recursion-stack-lab"][data-preset-id="call-stack-trace"]',
      ),
    ).not.toBeNull();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    const initialSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    assertUniqueSummary(initialSummary);

    // Step ticks must NOT trigger onParamsChange, while summary updates
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    act(() => {
      latestPlayback!.onSeek(4);
    });
    expect(latestPlayback!.currentStep).toBe(4);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Return to step 0, clear mocks, increment resetSignal -> MUST re-emit playback & summary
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
        createElement(RecursionStackLab, {
          presetId: 'call-stack-trace',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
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

    // Switch to missing-base and seek to overflow banner
    fireEvent.click(
      screen.getByRole('button', { name: '기저 조건 누락(오버플로)' }),
    );
    act(() => {
      latestPlayback!.onSeek(latestPlayback!.totalSteps - 1);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('StackOverflowError');

    // Re-hydrate from non-empty initialParams on resetSignal (Back/Forward)
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RecursionStackLab, {
          presetId: 'call-stack-trace',
          presentationMode: true,
          resetSignal: 2,
          seed: 42,
          initialParams: { example: 'scope-chain', n: 91 },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      screen.getByRole('button', { name: '지역·전역·매개변수' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      example: 'scope-chain',
      n: 91,
    });
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders fibonacci & hanoi modes, clamps n on memo toggle, decouples onParamsChange from ticks, and re-hydrates/re-emits on resetSignal for recursion-vs-iteration', () => {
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
        createElement(RecursionStackLab, {
          presetId: 'recursion-vs-iteration',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      container.querySelector(
        'section[data-lab-id="recursion-stack-lab"][data-preset-id="recursion-vs-iteration"]',
      ),
    ).not.toBeNull();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // SVG call tree rendered with finite attributes
    const treeSvg = container.querySelector('svg[role="img"]');
    expect(treeSvg).not.toBeNull();
    for (const circle of treeSvg!.querySelectorAll('circle')) {
      expect(Number.isFinite(Number(circle.getAttribute('cx')))).toBe(true);
      expect(Number.isFinite(Number(circle.getAttribute('cy')))).toBe(true);
    }

    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Step ticks must NOT fire onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Return to step 0 and verify resetSignal re-emits playback & summary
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
        createElement(RecursionStackLab, {
          presetId: 'recursion-vs-iteration',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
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

    // Enable memoization, raise n to 10, then disable memoization -> n clamps to 8
    fireEvent.click(
      screen.getByRole('button', { name: /메모이제이션 적용/ }),
    );
    const fibSlider = screen.getByLabelText(/피보나치 항 n/) as HTMLInputElement;
    fireEvent.change(fibSlider, { target: { value: '10' } });
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      example: 'fibonacci',
      n: 10,
      memoized: true,
      hanoiDisks: 3,
    });
    fireEvent.click(
      screen.getByRole('button', { name: /메모이제이션 적용/ }),
    );
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      example: 'fibonacci',
      n: 8,
      memoized: false,
      hanoiDisks: 3,
    });

    // Switch to Hanoi mode
    fireEvent.click(screen.getByRole('button', { name: '하노이 탑' }));
    expect(latestPlayback!.totalSteps).toBe(8);
    assertUniqueSummary(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Re-hydrate non-empty initialParams on resetSignal
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(RecursionStackLab, {
          presetId: 'recursion-vs-iteration',
          presentationMode: false,
          resetSignal: 2,
          seed: 7,
          initialParams: { example: 'hanoi', hanoiDisks: 4 },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(latestPlayback!.totalSteps).toBe(16);
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      example: 'hanoi',
      n: 6,
      memoized: false,
      hanoiDisks: 4,
    });

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
