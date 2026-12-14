import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SearchBigoLab from '../../src/labs/search-bigo-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  ALGORITHM_COMPLEXITY_TABLE,
  ALL_COMPLEXITY_CLASSES,
  MAX_ARRAY_SIZE,
  MAX_OPS,
  MIN_ARRAY_SIZE,
  buildGrowthSeries,
  buildHashTable,
  computeHash,
  evaluateComplexity,
  generateSortedDataset,
  getMissingTarget,
  getNextValidTableSize,
  parseBigoGrowthParams,
  parseSearchCompareParams,
  traceBinarySearch,
  traceHashSearch,
  traceLinearSearch,
} from '../../src/labs/search-bigo-lab/engine';

describe('search-bigo-lab pure engine', () => {
  it('generates strictly increasing deterministic sorted datasets and clamps size to [8, 48]', () => {
    const a = generateSortedDataset(24, 2026);
    const b = generateSortedDataset(24, 2026);
    const c = generateSortedDataset(24, 2027);

    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(24);

    for (let i = 1; i < a.length; i += 1) {
      expect(a[i]).toBeGreaterThan(a[i - 1]);
      expect(Number.isInteger(a[i])).toBe(true);
    }

    expect(generateSortedDataset(2, 1)).toHaveLength(MIN_ARRAY_SIZE);
    expect(generateSortedDataset(999, 1)).toHaveLength(MAX_ARRAY_SIZE);
    expect(generateSortedDataset(Number.NaN, 1)).toHaveLength(32);
  });

  it('traces linear search for best case (index 0 -> 1 comparison), present target, absent target (size comparisons), and empty array', () => {
    const arr = generateSortedDataset(16, 42);

    // Best case: index 0
    const bestSteps = traceLinearSearch(arr, arr[0]);
    const bestFinal = bestSteps[bestSteps.length - 1];
    expect(bestSteps[0].comparisons).toBe(0);
    expect(bestFinal.foundIndex).toBe(0);
    expect(bestFinal.comparisons).toBe(1);
    expect(bestFinal.done).toBe(true);

    // Middle present element
    const midSteps = traceLinearSearch(arr, arr[10]);
    const midFinal = midSteps[midSteps.length - 1];
    expect(midFinal.foundIndex).toBe(10);
    expect(midFinal.comparisons).toBe(11);
    expect(midFinal.checkedIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    // Absent element (worst case)
    const absent = getMissingTarget(arr);
    expect(absent).toBe(arr[arr.length - 1] + 7);
    const missSteps = traceLinearSearch(arr, absent);
    const missFinal = missSteps[missSteps.length - 1];
    expect(missFinal.foundIndex).toBeNull();
    expect(missFinal.comparisons).toBe(arr.length);
    expect(missFinal.checkedIndices).toHaveLength(arr.length);
    expect(missFinal.done).toBe(true);

    // Empty array
    const emptySteps = traceLinearSearch([], 5);
    expect(emptySteps).toHaveLength(1);
    expect(emptySteps[0].done).toBe(true);
    expect(emptySteps[0].foundIndex).toBeNull();
  });

  it('traces binary search finding every element within ceil(log2(n+1)) comparisons and terminating with low > high on absent targets', () => {
    for (const size of [8, 15, 32, 48]) {
      const arr = generateSortedDataset(size, 100 + size);
      const maxAllowed = Math.ceil(Math.log2(size + 1));

      for (let i = 0; i < arr.length; i += 1) {
        const steps = traceBinarySearch(arr, arr[i]);
        const final = steps[steps.length - 1];
        expect(final.done).toBe(true);
        expect(final.foundIndex).toBe(i);
        expect(final.comparisons).toBeGreaterThanOrEqual(1);
        expect(final.comparisons).toBeLessThanOrEqual(maxAllowed);

        // Non-decreasing comparison count and valid label
        let prevComp = 0;
        for (const step of steps) {
          expect(step.comparisons).toBeGreaterThanOrEqual(prevComp);
          prevComp = step.comparisons;
          expect(step.label.length).toBeGreaterThan(0);
        }
      }

      // Absent values: below min, above max, and in gap
      const absentTargets = [arr[0] - 5, getMissingTarget(arr)];
      for (let i = 1; i < arr.length; i += 1) {
        if (arr[i] - arr[i - 1] > 1) {
          absentTargets.push(arr[i - 1] + 1);
          break;
        }
      }

      for (const target of absentTargets) {
        const steps = traceBinarySearch(arr, target);
        const final = steps[steps.length - 1];
        expect(final.done).toBe(true);
        expect(final.foundIndex).toBeNull();
        expect(final.low).toBeGreaterThan(final.high);
        expect(final.comparisons).toBeLessThanOrEqual(maxAllowed);
      }
    }
  });

  it('builds chaining hash tables with negative-safe modulo, finds all items, and terminates on absent keys', () => {
    expect(computeHash(-3, 11)).toBe(8);
    expect(computeHash(25, 11)).toBe(3);

    const arr = generateSortedDataset(32, 77);
    const table = buildHashTable(arr, 11, 'chaining');
    expect(table.unplacedCount).toBe(0);
    expect(table.placedCount).toBe(32);
    expect(table.loadFactor).toBeCloseTo(32 / 11, 5);
    expect(table.collisionCount).toBeGreaterThan(0);
    expect(table.maxChainLength).toBeGreaterThanOrEqual(2);

    const totalInBuckets = table.buckets.reduce(
      (sum, bucket) => sum + bucket.length,
      0,
    );
    expect(totalInBuckets).toBe(32);

    for (let i = 0; i < arr.length; i += 1) {
      const steps = traceHashSearch(table, arr[i]);
      const final = steps[steps.length - 1];
      expect(final.done).toBe(true);
      expect(final.foundIndex).toBe(i);
      expect(final.foundBucket).toBe(computeHash(arr[i], 11));
      expect(final.comparisons).toBeGreaterThanOrEqual(1);
    }

    const missSteps = traceHashSearch(table, getMissingTarget(arr));
    const missFinal = missSteps[missSteps.length - 1];
    expect(missFinal.done).toBe(true);
    expect(missFinal.foundIndex).toBeNull();
  });

  it('handles linear-probing present/absent, exact-full table, and oversubscribed table (size > tableSize) without infinite loops', () => {
    // Enough capacity (32 items in 41 slots)
    const arr32 = generateSortedDataset(32, 99);
    const table41 = buildHashTable(arr32, 41, 'linear-probing');
    expect(table41.unplacedCount).toBe(0);
    expect(table41.placedCount).toBe(32);

    for (let i = 0; i < arr32.length; i += 1) {
      const steps = traceHashSearch(table41, arr32[i]);
      const final = steps[steps.length - 1];
      expect(final.done).toBe(true);
      expect(final.foundIndex).toBe(i);
      expect(final.probeCount).toBeLessThanOrEqual(41);
    }

    const miss41 = traceHashSearch(table41, getMissingTarget(arr32));
    expect(miss41[miss41.length - 1].foundIndex).toBeNull();
    expect(miss41[miss41.length - 1].probeCount).toBeLessThanOrEqual(41);

    // Exact full table (11 items in 11 slots) - absent lookup MUST terminate in <= 11 probes
    const arr11 = generateSortedDataset(11, 13);
    const fullTable = buildHashTable(arr11, 11, 'linear-probing');
    expect(fullTable.placedCount).toBe(11);
    expect(fullTable.unplacedCount).toBe(0);
    const fullMiss = traceHashSearch(fullTable, getMissingTarget(arr11));
    const fullMissFinal = fullMiss[fullMiss.length - 1];
    expect(fullMissFinal.done).toBe(true);
    expect(fullMissFinal.foundIndex).toBeNull();
    expect(fullMissFinal.probeCount).toBe(11);
    for (const step of fullMiss) {
      expect(step.probeCount).toBeLessThanOrEqual(11);
    }

    // Oversubscribed table (32 items in 11 slots) - overflow guard reports unplacedCount = 21
    const overflowTable = buildHashTable(arr32, 11, 'linear-probing');
    expect(overflowTable.placedCount).toBe(11);
    expect(overflowTable.unplacedCount).toBe(21);
    expect(overflowTable.unplacedKeys).toHaveLength(21);

    // Looking up an unplaced item terminates cleanly with probeCount <= 11
    const unplacedKey = overflowTable.unplacedKeys[0];
    const unplacedSearch = traceHashSearch(overflowTable, unplacedKey);
    const unplacedFinal = unplacedSearch[unplacedSearch.length - 1];
    expect(unplacedFinal.done).toBe(true);
    expect(unplacedFinal.foundIndex).toBeNull();
    expect(unplacedFinal.probeCount).toBeLessThanOrEqual(11);
    expect(unplacedFinal.label).toContain('배치되지');

    expect(getNextValidTableSize(32)).toBe(41);
    expect(getNextValidTableSize(48)).toBe(53);
  });

  it('safely evaluates O(2^n) without NaN/Infinity, caps large values, and builds clean growth series & complexity table', () => {
    const exp16 = evaluateComplexity('O(2^n)', 16);
    expect(exp16.value).toBe(65536);
    expect(exp16.capped).toBe(false);

    const exp64 = evaluateComplexity('O(2^n)', 64);
    expect(exp64.capped).toBe(true);
    expect(exp64.value).toBe(MAX_OPS);
    expect(Number.isFinite(exp64.value)).toBe(true);
    expect(exp64.display).toBe('2^64 ≈ 1.84×10¹⁹');

    const exp100 = evaluateComplexity('O(2^n)', 100);
    expect(exp100.capped).toBe(true);
    expect(exp100.value).toBe(MAX_OPS);
    expect(Number.isFinite(exp100.value)).toBe(true);
    expect(Number.isNaN(exp100.value)).toBe(false);
    expect(exp100.display).toContain('2^100');

    // Extreme exponent beyond float64 max (2^2000) still yields finite value and scientific label
    const exp2000 = evaluateComplexity('O(2^n)', 2000);
    expect(exp2000.capped).toBe(true);
    expect(exp2000.value).toBe(MAX_OPS);
    expect(Number.isFinite(exp2000.value)).toBe(true);
    expect(exp2000.display).not.toContain('NaN');
    expect(exp2000.display).not.toContain('Infinity');

    // buildGrowthSeries falls back to all 6 classes when given empty list
    const fallbackSeries = buildGrowthSeries(64, []);
    expect(fallbackSeries.map((s) => s.id)).toEqual([...ALL_COMPLEXITY_CLASSES]);
    for (const s of fallbackSeries) {
      expect(s.points).toHaveLength(64);
      for (const pt of s.points) {
        expect(Number.isFinite(pt.value)).toBe(true);
        expect(Number.isNaN(pt.value)).toBe(false);
      }
    }

    // ALGORITHM_COMPLEXITY_TABLE includes all 7 expected algorithms
    expect(ALGORITHM_COMPLEXITY_TABLE).toHaveLength(7);
    const names = ALGORITHM_COMPLEXITY_TABLE.map((row) => row.name);
    expect(names).toEqual([
      '선형 탐색',
      '이진 탐색',
      '해시 탐색 (체이닝)',
      '선택 정렬',
      '삽입 정렬',
      '병합 정렬',
      '퀵 정렬',
    ]);
  });

  it('hardens computeHash, param parsers (non-plain objects & inherited prototype keys), and O(n^2) scientific rollover', () => {
    expect(computeHash(Number.NaN, 11)).toBe(0);
    expect(computeHash(Number.POSITIVE_INFINITY, 11)).toBe(0);
    expect(computeHash(Number.NEGATIVE_INFINITY, 11)).toBe(0);
    expect(computeHash(15.9, 11)).toBe(4);

    // Non-plain records fall back safely to defaults
    expect(
      parseSearchCompareParams(null as unknown as Record<string, unknown>),
    ).toEqual({
      size: 32,
      targetIndex: 25,
      hashMode: 'chaining',
      tableSize: 11,
      targetMissing: false,
    });
    expect(
      parseSearchCompareParams([] as unknown as Record<string, unknown>),
    ).toEqual({
      size: 32,
      targetIndex: 25,
      hashMode: 'chaining',
      tableSize: 11,
      targetMissing: false,
    });
    expect(
      parseBigoGrowthParams([] as unknown as Record<string, unknown>),
    ).toEqual({
      maxN: 64,
      probeN: 16,
      yScale: 'linear',
      visibleClasses: [...ALL_COMPLEXITY_CLASSES],
    });

    // Inherited prototype keys are ignored via Object.hasOwn
    const inheritedSearch = Object.create({
      size: 12,
      targetIndex: 3,
      hashMode: 'linear-probing',
      tableSize: 17,
      targetMissing: true,
    }) as Record<string, unknown>;
    expect(parseSearchCompareParams(inheritedSearch)).toEqual({
      size: 32,
      targetIndex: 25,
      hashMode: 'chaining',
      tableSize: 11,
      targetMissing: false,
    });

    const inheritedBigo = Object.create({
      maxN: 20,
      probeN: 5,
      yScale: 'log',
      visibleClasses: ['O(1)'],
    }) as Record<string, unknown>;
    expect(parseBigoGrowthParams(inheritedBigo)).toEqual({
      maxN: 64,
      probeN: 16,
      yScale: 'linear',
      visibleClasses: [...ALL_COMPLEXITY_CLASSES],
    });

    // O(n^2) rollover near 9.999e15 rolls over to 1.00×10¹⁶ rather than 10.00×10¹⁵
    const rollover = evaluateComplexity('O(n^2)', 99999999);
    expect(rollover.capped).toBe(true);
    expect(rollover.value).toBe(MAX_OPS);
    expect(rollover.display).toBe('≈ 1.00×10¹⁶');
    expect(rollover.display).not.toContain('10.00');
  });
});

describe('SearchBigoLab component (StrictMode)', () => {
  it('renders search-compare preset, emits valid playback and unique summary labels, guards linear-probing overflow, recovers invalid initialParams, and resets on resetSignal', () => {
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
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 2026,
          initialParams: {
            size: 999,
            targetIndex: -10,
            hashMode: 'unknown-mode',
            tableSize: Number.NaN,
            targetMissing: 'nope',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="search-bigo-lab"][data-preset-id="search-compare"]',
    );
    expect(root).not.toBeNull();

    // Malformed initialParams safely recover & clamp
    const lastParams = onParamsChange.mock.calls.slice(-1)[0][0] as Record<
      string,
      unknown
    >;
    expect(lastParams).toEqual({
      size: 48,
      targetIndex: 0,
      hashMode: 'chaining',
      tableSize: 11,
      targetMissing: false,
    });

    // Valid StepPlaybackState emitted
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBeGreaterThan(1);

    // Summary invariants: reproduceUrl === '' and unique labels
    const summary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    expect(summary.reproduceUrl).toBe('');
    const paramLabels = summary.params.map((p) => p.label);
    const metricLabels = summary.metrics.map((m) => m.label);
    expect(new Set(paramLabels).size).toBe(paramLabels.length);
    expect(new Set(metricLabels).size).toBe(metricLabels.length);

    // Switch to linear-probing with size=48 > tableSize=11 -> shows overflow banner & 1-click fix button
    fireEvent.click(screen.getByRole('button', { name: '선형 조사' }));
    expect(screen.getByText(/선형 조사 테이블 용량 부족/)).toBeInTheDocument();

    const expandBtn = screen.getByRole('button', {
      name: '테이블 크기를 53칸으로 늘리기',
    });
    fireEvent.click(expandBtn);
    expect(
      screen.queryByText(/선형 조사 테이블 용량 부족/),
    ).not.toBeInTheDocument();
    expect(
      (screen.getByLabelText('해시 테이블 크기') as HTMLSelectElement).value,
    ).toBe('53');

    // Toggle missing target & step forward
    fireEvent.click(screen.getByRole('button', { name: '없는 값 탐색(최악)' }));
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);

    const excluded = screen.getAllByRole('button', { name: /이진 탐색 인덱스 .*제외됨/ });
    for (const tile of excluded) {
      expect(tile).toBeEnabled();
      expect(tile.className).not.toMatch(/opacity-/);
    }
    expect(excluded.some(tile => tile.classList.contains('line-through'))).toBe(true);
    expect(excluded.some(tile => tile.getAttribute('aria-label')?.endsWith(', 제외됨'))).toBe(true);

    // Increment resetSignal restores preset defaults and resets playback step to 0
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 1,
          seed: 2026,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback!.currentStep).toBe(0);
    expect((screen.getByLabelText('배열 크기') as HTMLInputElement).value).toBe(
      '32',
    );
    expect(
      (screen.getByLabelText('해시 테이블 크기') as HTMLSelectElement).value,
    ).toBe('11');
    expect(screen.getByRole('button', { name: '체이닝' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('button', { name: '없는 값 탐색(최악)' }),
    ).toHaveAttribute('aria-pressed', 'false');

    const resetParams = onParamsChange.mock.calls.slice(-1)[0][0] as Record<
      string,
      unknown
    >;
    expect(resetParams).toEqual({
      size: 32,
      targetIndex: 25,
      hashMode: 'chaining',
      tableSize: 11,
      targetMissing: false,
    });

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders bigo-growth preset in StrictMode, emits onPlaybackChange(null), toggles log scale, and renders finite SVG coordinates', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'bigo-growth',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          initialParams: {
            maxN: 100,
            probeN: 64,
            yScale: 'invalid',
            visibleClasses: ['not-a-class'],
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="search-bigo-lab"][data-preset-id="bigo-growth"]',
    );
    expect(root).not.toBeNull();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);

    // Invalid visibleClasses falls back to all 6, invalid yScale falls back to 'linear'
    const initialEmitted = onParamsChange.mock.calls.slice(-1)[0][0] as Record<
      string,
      unknown
    >;
    expect(initialEmitted).toEqual({
      maxN: 100,
      probeN: 64,
      yScale: 'linear',
      visibleClasses: [...ALL_COMPLEXITY_CLASSES],
    });

    // Summary unique labels & empty reproduceUrl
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

    // Capped O(2^n) scientific notation displayed for probeN=64
    expect(screen.getAllByText(/2\^64 ≈ 1\.84×10¹⁹/).length).toBeGreaterThan(0);

    // Switch to log scale
    const logBtn = screen.getByRole('button', { name: '로그 (log₁₀)' });
    fireEvent.click(logBtn);
    expect(logBtn).toHaveAttribute('aria-pressed', 'true');
    const logEmitted = onParamsChange.mock.calls.slice(-1)[0][0] as Record<
      string,
      unknown
    >;
    expect(logEmitted.yScale).toBe('log');

    // Verify zero NaN / Infinity in SVG polyline coordinates
    const polylines = container.querySelectorAll('svg[role="img"] polyline');
    expect(polylines.length).toBeGreaterThanOrEqual(6);
    for (const line of polylines) {
      const pts = line.getAttribute('points') ?? '';
      expect(pts).not.toContain('NaN');
      expect(pts).not.toContain('Infinity');
    }

    // Toggle a complexity pill off
    const o1Pill = screen.getByRole('button', { name: 'O(1)' });
    fireEvent.click(o1Pill);
    expect(o1Pill).toHaveAttribute('aria-pressed', 'false');
    const hiddenBadge = screen.getByText('곡선 숨김');
    expect(hiddenBadge.parentElement).toHaveTextContent('O(1)');
    expect(hiddenBadge.parentElement?.parentElement).toHaveClass('border-dashed');
    expect(hiddenBadge.parentElement?.parentElement?.className).not.toMatch(/opacity-/);
    fireEvent.click(o1Pill);
    expect(screen.queryByText('곡선 숨김')).toBeNull();
    fireEvent.click(o1Pill);

    // Reset signal restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'bigo-growth',
          presentationMode: true,
          resetSignal: 1,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('최대 입력 크기') as HTMLInputElement).value).toBe('64');
    expect((screen.getByLabelText('관찰 지점 n') as HTMLInputElement).value).toBe('16');
    expect(screen.getByRole('button', { name: '선형' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'O(1)' })).toHaveAttribute('aria-pressed', 'true');

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('re-hydrates from non-empty initialParams on resetSignal (Back/Forward), re-emits playback & summary when already at step 0, keeps chaining miss nodes highlighted, and avoids emitting onParamsChange on playback ticks', () => {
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
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 0,
          seed: 2026,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // 1. Playback step ticks MUST NOT call onParamsChange, while onSummaryChange updates
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    act(() => {
      latestPlayback!.onSeek(3);
    });
    expect(latestPlayback!.currentStep).toBe(3);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Return to step 0 with identical default params, then simulate LabWorkspacePage clearing playback/summary on resetSignal increment
    act(() => {
      latestPlayback!.onSeek(0);
    });
    expect(latestPlayback!.currentStep).toBe(0);
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 1,
          seed: 2026,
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

    // 2. resetSignal with non-empty initialParams restores URL state (browser Back/Forward)
    onParamsChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 2,
          seed: 303,
          initialParams: {
            size: 16,
            targetIndex: 4,
            hashMode: 'linear-probing',
            tableSize: 23,
            targetMissing: false,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect((screen.getByLabelText('배열 크기') as HTMLInputElement).value).toBe('16');
    expect((screen.getByLabelText('해시 테이블 크기') as HTMLSelectElement).value).toBe('23');
    expect(screen.getByRole('button', { name: '선형 조사' })).toHaveAttribute('aria-pressed', 'true');
    // Open addressing complexity text shows O(1/(1-α)) when α < 1
    expect(screen.getByText('O(1/(1-α))')).toBeInTheDocument();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      {
        size: 16,
        targetIndex: 4,
        hashMode: 'linear-probing',
        tableSize: 23,
        targetMissing: false,
      },
      303,
    ]);

    // 3. New seed button emits new seed cleanly via effect and resets step to 0
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    onParamsChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /새 시드 생성/ }));
    expect(onParamsChange).toHaveBeenCalled();
    const newSeed = onParamsChange.mock.calls.slice(-1)[0][1] as number;
    expect(newSeed).not.toBe(303);
    expect(latestPlayback!.currentStep).toBe(0);

    // 4. Clean reset (initialParams: undefined) restores preset defaults and chaining miss keeps visited nodes highlighted
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'search-compare',
          presentationMode: false,
          resetSignal: 3,
          seed: 77,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('배열 크기') as HTMLInputElement).value).toBe('32');
    fireEvent.click(screen.getByRole('button', { name: '없는 값 탐색(최악)' }));
    act(() => {
      latestPlayback!.onSeek(latestPlayback!.totalSteps - 1);
    });
    const highlightedChainNodes = container.querySelectorAll(
      '[aria-label="체이닝 해시 버킷 목록"] span[class*="bg-[#dbe5ff]"]',
    );
    const dataset77 = generateSortedDataset(32, 77);
    const missing77 = getMissingTarget(dataset77);
    const homeBucketLen = buildHashTable(dataset77, 11, 'chaining').buckets[
      computeHash(missing77, 11)
    ].length;
    expect(highlightedChainNodes.length).toBe(homeBucketLen);

    // 5. Target tile outline uses ring utility instead of conflicting border-[#111111]
    fireEvent.click(screen.getByRole('button', { name: '없는 값 탐색(최악)' }));
    const targetBtn = container.querySelector(
      '[aria-label="선형 탐색 정렬 배열"] button[aria-pressed="true"]',
    );
    expect(targetBtn).not.toBeNull();
    expect(targetBtn!.className).toContain('ring-[#111111]');
    expect(targetBtn!.className).not.toContain('border-[#111111]');

    unmount();
  });

  it('re-hydrates bigo-growth from initialParams on resetSignal, re-emits playback(null) & summary, and shows sole O(2^n) linear cap copy with 1T axis tick', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'bigo-growth',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    // Back/Forward restoration with non-empty initialParams (sole O(2^n) class)
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'bigo-growth',
          presentationMode: false,
          resetSignal: 1,
          seed: 1,
          initialParams: {
            maxN: 64,
            probeN: 45,
            yScale: 'linear',
            visibleClasses: ['O(2^n)'],
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect((screen.getByLabelText('관찰 지점 n') as HTMLInputElement).value).toBe('45');
    expect(screen.getByText(/O\(2ⁿ\) 안전 상한 도달/)).toBeInTheDocument();
    expect(container.querySelector('svg[role="img"]')?.textContent).toContain('1T');

    // Clean reset with initialParams: undefined restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SearchBigoLab, {
          presetId: 'bigo-growth',
          presentationMode: false,
          resetSignal: 2,
          seed: 1,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('관찰 지점 n') as HTMLInputElement).value).toBe('16');
    expect(screen.getByRole('button', { name: 'O(1)' })).toHaveAttribute('aria-pressed', 'true');

    unmount();
  });
});
