import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SortingLab from '../../src/labs/sorting-lab';
import type { StepPlaybackState } from '../../src/labs/types';
import {
  SORT_ALGORITHM_LABELS,
  generateInputArray,
  generateSortSteps,
  type InputDistribution,
  type SortAlgorithm,
} from '../../src/labs/sorting-lab/engine';

const ALL_ALGORITHMS: readonly SortAlgorithm[] = [
  'selection',
  'bubble',
  'insertion',
  'quick',
  'merge',
];

const ALL_DISTRIBUTIONS: readonly InputDistribution[] = [
  'random',
  'nearly-sorted',
  'sorted',
  'reversed',
];

function sortedCopy(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

describe('sorting-lab pure engine', () => {
  it('generates deterministic seeded arrays and clamps size within [4, 40]', () => {
    const a = generateInputArray(12, 'random', 2026);
    const b = generateInputArray(12, 'random', 2026);
    const c = generateInputArray(12, 'random', 2027);

    expect(a).toEqual(b);
    expect(a).toHaveLength(12);
    expect(a).not.toEqual(c);

    expect(generateInputArray(1, 'random', 42)).toHaveLength(4);
    expect(generateInputArray(-10, 'random', 42)).toHaveLength(4);
    expect(generateInputArray(100, 'random', 42)).toHaveLength(40);
    expect(generateInputArray(Number.NaN, 'random', 42).length).toBeGreaterThanOrEqual(4);
    expect(generateInputArray(Number.NaN, 'random', 42).length).toBeLessThanOrEqual(40);

    const sortedArr = generateInputArray(12, 'sorted', 2026);
    for (let i = 1; i < sortedArr.length; i += 1) {
      expect(sortedArr[i]).toBeGreaterThanOrEqual(sortedArr[i - 1]);
    }

    const reversedArr = generateInputArray(12, 'reversed', 2026);
    for (let i = 1; i < reversedArr.length; i += 1) {
      expect(reversedArr[i]).toBeLessThanOrEqual(reversedArr[i - 1]);
    }

    const nearlyA = generateInputArray(14, 'nearly-sorted', 99);
    const nearlyB = generateInputArray(14, 'nearly-sorted', 99);
    expect(nearlyA).toEqual(nearlyB);
    expect(nearlyA).toHaveLength(14);
  });

  it('sorts random, nearly-sorted, sorted, reversed, and duplicate arrays accurately for all 5 algorithms while preserving multiset and trace invariants', () => {
    const duplicateInput = [42, 15, 42, 7, 15, 99, 7, 23, 42];

    for (const algo of ALL_ALGORITHMS) {
      const meta = SORT_ALGORITHM_LABELS[algo];
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.best.length).toBeGreaterThan(0);
      expect(meta.avg.length).toBeGreaterThan(0);
      expect(meta.worst.length).toBeGreaterThan(0);
      expect(typeof meta.stable).toBe('boolean');

      const inputs: number[][] = [
        ...ALL_DISTRIBUTIONS.map((dist) => generateInputArray(14, dist, 2026)),
        duplicateInput,
      ];

      for (const input of inputs) {
        const expected = sortedCopy(input);
        const steps = generateSortSteps(input, algo);

        expect(steps.length).toBeGreaterThanOrEqual(1);
        expect(steps[0].array).toEqual(input);
        expect(steps[0].comparisons).toBe(0);
        expect(steps[0].swaps).toBe(0);

        let prevComp = 0;
        let prevSwap = 0;
        for (const step of steps) {
          expect(step.comparisons).toBeGreaterThanOrEqual(prevComp);
          expect(step.swaps).toBeGreaterThanOrEqual(prevSwap);
          prevComp = step.comparisons;
          prevSwap = step.swaps;

          expect(sortedCopy(step.array)).toEqual(expected);
          expect(step.message.length).toBeGreaterThan(0);

          for (const idx of [
            ...step.comparing,
            ...step.swapping,
            ...step.sortedIndices,
          ]) {
            expect(idx).toBeGreaterThanOrEqual(0);
            expect(idx).toBeLessThan(input.length);
          }
        }

        const lastStep = steps[steps.length - 1];
        expect(lastStep.array).toEqual(expected);
        expect(lastStep.comparing).toEqual([]);
        expect(lastStep.swapping).toEqual([]);
        expect([...lastStep.sortedIndices].sort((a, b) => a - b)).toEqual(
          input.map((_, idx) => idx),
        );
      }
    }
  });

  it('matches exact comparison and swap counts on a sorted 12-element array (insertion=11/0, selection=66/0) and shows selection swap advantage on reversed input', () => {
    const sorted12 = generateInputArray(12, 'sorted', 1);
    const insertionSteps = generateSortSteps(sorted12, 'insertion');
    const insertionFinal = insertionSteps[insertionSteps.length - 1];
    expect(insertionFinal.comparisons).toBe(11);
    expect(insertionFinal.swaps).toBe(0);

    const selectionSteps = generateSortSteps(sorted12, 'selection');
    const selectionFinal = selectionSteps[selectionSteps.length - 1];
    expect(selectionFinal.comparisons).toBe(66);
    expect(selectionFinal.swaps).toBe(0);

    const reversed12 = generateInputArray(12, 'reversed', 1);
    const selectionRev = generateSortSteps(reversed12, 'selection').slice(-1)[0];
    const bubbleRev = generateSortSteps(reversed12, 'bubble').slice(-1)[0];
    const insertionRev = generateSortSteps(reversed12, 'insertion').slice(-1)[0];
    expect(selectionRev.swaps).toBeLessThanOrEqual(11);
    expect(selectionRev.swaps).toBeLessThan(bubbleRev.swaps);
    expect(selectionRev.swaps).toBeLessThan(insertionRev.swaps);
  });

  it('handles empty and single-element inputs gracefully', () => {
    for (const algo of ALL_ALGORITHMS) {
      const emptySteps = generateSortSteps([], algo);
      expect(emptySteps).toHaveLength(1);
      expect(emptySteps[0].array).toEqual([]);
      expect(emptySteps[0].sortedIndices).toEqual([]);

      const singleSteps = generateSortSteps([17], algo);
      expect(singleSteps.length).toBeGreaterThanOrEqual(1);
      const last = singleSteps[singleSteps.length - 1];
      expect(last.array).toEqual([17]);
      expect(last.sortedIndices).toEqual([0]);
    }
  });
});

describe('SortingLab component (StrictMode, PlaybackBar sync, seeded reproducibility, reset)', () => {
  it('renders basic-compare preset, wires useStepPlayer to onPlaybackChange, generates new seed, and resets on param/resetSignal change', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(SortingLab, {
          presetId: 'basic-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 2026,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBeGreaterThan(1);

    const summary = onSummaryChange.mock.calls.slice(-1)[0][0];
    expect(summary.reproduceUrl).toBe('');
    expect(summary.seed).toBe(2026);
    expect(summary.metrics.length).toBeGreaterThanOrEqual(2);

    // (a) Modify algoA / algoB <select> (including algoA === algoB) and size slider
    const selectA = screen.getByLabelText('알고리즘 A 선택') as HTMLSelectElement;
    const selectB = screen.getByLabelText('알고리즘 B 선택') as HTMLSelectElement;
    const sizeSlider = screen.getByLabelText('배열 크기') as HTMLInputElement;
    expect(sizeSlider.className).toContain('min-h-[44px]');

    fireEvent.change(selectA, { target: { value: 'bubble' } });
    fireEvent.change(selectB, { target: { value: 'bubble' } });
    fireEvent.change(sizeSlider, { target: { value: '10' } });

    expect(selectA.value).toBe('bubble');
    expect(selectB.value).toBe('bubble');
    expect(sizeSlider.value).toBe('10');

    const sameAlgoSummary = onSummaryChange.mock.calls.slice(-1)[0][0];
    const metricLabels = sameAlgoSummary.metrics.map(
      (m: { label: string }) => m.label,
    );
    expect(new Set(metricLabels).size).toBe(metricLabels.length);
    expect(metricLabels[0]).toMatch(/^A · /);
    expect(metricLabels[1]).toMatch(/^B · /);

    // Advance playback step via PlaybackBar callback
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);

    // Changing distribution resets playback to step 0
    const distButton = screen.getByRole('button', { name: '이미 정렬' });
    fireEvent.click(distButton);
    expect(latestPlayback!.currentStep).toBe(0);

    // "새 시드 생성" emits a new seed via onParamsChange
    const newSeedBtn = screen.getByRole('button', { name: /새 시드 생성/ });
    fireEvent.click(newSeedBtn);
    const lastParamsCall = onParamsChange.mock.calls.slice(-1)[0];
    expect(lastParamsCall[1]).not.toBe(2026);

    // (b) Increment resetSignal within the SAME presetId ('basic-compare') resets modified params to preset defaults
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SortingLab, {
          presetId: 'basic-compare',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback!.currentStep).toBe(0);
    expect((screen.getByLabelText('알고리즘 A 선택') as HTMLSelectElement).value).toBe('selection');
    expect((screen.getByLabelText('알고리즘 B 선택') as HTMLSelectElement).value).toBe('insertion');
    expect((screen.getByLabelText('배열 크기') as HTMLInputElement).value).toBe('16');
    expect(screen.getByRole('button', { name: '거의 정렬' })).toHaveAttribute('aria-pressed', 'true');

    // Switching to divide-conquer preset and resetting via resetSignal works cleanly
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SortingLab, {
          presetId: 'divide-conquer',
          presentationMode: true,
          resetSignal: 2,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback!.currentStep).toBe(0);
    expect(screen.getAllByText(/퀵 정렬/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/병합 정렬/).length).toBeGreaterThanOrEqual(1);

    // (d) Unmounting emits onPlaybackChange(null)
    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('falls back cleanly when initialParams contains malformed or out-of-range values', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(SortingLab, {
          presetId: 'basic-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          initialParams: {
            algoA: 'invalid-algo',
            algoB: 123,
            size: Number.NaN,
            distribution: 'unknown-dist',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect((screen.getByLabelText('알고리즘 A 선택') as HTMLSelectElement).value).toBe('selection');
    expect((screen.getByLabelText('알고리즘 B 선택') as HTMLSelectElement).value).toBe('insertion');
    expect((screen.getByLabelText('배열 크기') as HTMLInputElement).value).toBe('16');
    expect(screen.getByRole('button', { name: '거의 정렬' })).toHaveAttribute('aria-pressed', 'true');

    const emittedParams = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(emittedParams).toEqual({
      algoA: 'selection',
      algoB: 'insertion',
      size: 16,
      distribution: 'nearly-sorted',
    });

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
