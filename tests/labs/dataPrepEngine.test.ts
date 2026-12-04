import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DATASETS,
  JOIN_DATASET_PAIR,
  SIMPSON_DATASET,
} from '../../src/content/datasets';
import DataPrepVizLab from '../../src/labs/data-prep-viz-lab';
import {
  computeDescriptiveStats,
  evaluateSimpsonsParadox,
  handleMissingValues,
  joinTables,
  normalizeColumn,
  pearsonCorrelation,
} from '../../src/labs/data-prep-viz-lab/engine';

describe('data-prep-viz-lab pure engine', () => {
  it('flags IQR outliers and reveals mean vs median shift on skewed values', () => {
    const stats = computeDescriptiveStats([10, 12, 13, 14, 15, 16, 100]);

    expect(stats.count).toBe(7);
    expect(stats.missingCount).toBe(0);
    expect(stats.outlierIndices).toEqual([6]);
    expect(stats.median).toBe(14);
    expect(stats.mean).not.toBeNull();
    expect(stats.mean!).toBeCloseTo(180 / 7, 5);
    expect(stats.mean!).toBeGreaterThan(stats.median! + 10);
    expect(stats.q1).not.toBeNull();
    expect(stats.q3).not.toBeNull();
    expect(stats.iqr).toBeCloseTo(stats.q3! - stats.q1!, 6);
    expect(stats.upperFence).toBeCloseTo(stats.q3! + 1.5 * stats.iqr!, 6);
    expect(stats.stdDev).not.toBeNull();
    expect(Number.isFinite(stats.stdDev)).toBe(true);
  });

  it('handles all-null and empty arrays safely in computeDescriptiveStats', () => {
    const allNull = computeDescriptiveStats([null, null]);
    expect(allNull).toEqual({
      count: 0,
      missingCount: 2,
      mean: null,
      median: null,
      min: null,
      max: null,
      q1: null,
      q3: null,
      iqr: null,
      lowerFence: null,
      upperFence: null,
      stdDev: null,
      outlierIndices: [],
    });

    const empty = computeDescriptiveStats([]);
    expect(empty.count).toBe(0);
    expect(empty.missingCount).toBe(0);
    expect(empty.mean).toBeNull();
    expect(empty.outlierIndices).toEqual([]);
  });

  it('handles missing values (keep, drop, mean, median) without mutating frozen dataset rows', () => {
    const sleepDataset = DATASETS.find((d) => d.id === 'student-sleep-score')!;
    expect(sleepDataset).toBeDefined();
    expect(Object.isFrozen(sleepDataset.rows)).toBe(true);

    const kept = handleMissingValues(sleepDataset.rows, 'sleepHours', 'keep');
    expect(kept).toHaveLength(12);
    expect(kept[4].sleepHours).toBeNull();

    const dropped = handleMissingValues(sleepDataset.rows, 'sleepHours', 'drop');
    expect(dropped).toHaveLength(11);
    expect(dropped.every((row) => row.sleepHours !== null)).toBe(true);

    const meanImputed = handleMissingValues(
      sleepDataset.rows,
      'sleepHours',
      'mean',
    );
    expect(meanImputed).toHaveLength(12);
    const nonNullSleep = sleepDataset.rows
      .map((r) => r.sleepHours)
      .filter((v): v is number => typeof v === 'number');
    const expectedMean =
      nonNullSleep.reduce((acc, v) => acc + v, 0) / nonNullSleep.length;
    expect(meanImputed[4].sleepHours).toBeCloseTo(expectedMean, 6);

    const medianImputed = handleMissingValues(
      sleepDataset.rows,
      'sleepHours',
      'median',
    );
    expect(medianImputed).toHaveLength(12);
    expect(medianImputed[4].sleepHours).toBeCloseTo(7.2, 6);

    // Original frozen row remains untouched
    expect(sleepDataset.rows[4].sleepHours).toBeNull();

    // All-null column imputation never produces NaN
    const allNullRows = [{ x: null }, { x: null }];
    const imputedNulls = handleMissingValues(allNullRows, 'x', 'mean');
    expect(imputedNulls[0].x).toBeNull();
  });

  it('normalizes columns safely including zero-variance degenerate inputs', () => {
    expect(normalizeColumn([5, 5, 5], 'minmax')).toEqual([0, 0, 0]);
    expect(normalizeColumn([5, 5, 5], 'zscore')).toEqual([0, 0, 0]);
    expect(normalizeColumn([5, null, 5], 'minmax')).toEqual([0, null, 0]);
    expect(normalizeColumn([5, null, 5], 'zscore')).toEqual([0, null, 0]);
    expect(normalizeColumn([0, 10, 20], 'minmax')).toEqual([0, 0.5, 1]);
    expect(normalizeColumn([10, null, 30], 'none')).toEqual([10, null, 30]);

    const z = normalizeColumn([10, 20, 30], 'zscore');
    expect(z[1]).toBeCloseTo(0, 6);
    expect(z[0]!).toBeCloseTo(-z[2]!, 6);
  });

  it('computes Pearson correlation and returns r: null on zero-variance columns', () => {
    const perfectPos = pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8]);
    expect(perfectPos.pairCount).toBe(4);
    expect(perfectPos.r).not.toBeNull();
    expect(perfectPos.r!).toBeCloseTo(1.0, 6);

    const perfectNeg = pearsonCorrelation([1, 2, 3, 4], [8, 6, 4, 2]);
    expect(perfectNeg.pairCount).toBe(4);
    expect(perfectNeg.r!).toBeCloseTo(-1.0, 6);

    const zeroVar = pearsonCorrelation([5, 5, 5], [1, 2, 3]);
    expect(zeroVar).toEqual({ r: null, pairCount: 3 });

    const withNulls = pearsonCorrelation([1, null, 3, 4], [2, 5, null, 8]);
    expect(withNulls.pairCount).toBe(2);
    expect(withNulls.r!).toBeCloseTo(1.0, 6);
  });

  it('joins JOIN_DATASET_PAIR accurately for inner vs left join without mutating inputs', () => {
    const inner = joinTables(
      JOIN_DATASET_PAIR.leftTable.rows,
      JOIN_DATASET_PAIR.rightTable.rows,
      JOIN_DATASET_PAIR.joinKey,
      'inner',
    );
    expect(inner).toHaveLength(4);
    expect(inner.map((r) => r.studentId)).toEqual([
      'S101',
      'S102',
      'S104',
      'S105',
    ]);
    expect(inner.every((r) => r.clubName !== null)).toBe(true);

    const left = joinTables(
      JOIN_DATASET_PAIR.leftTable.rows,
      JOIN_DATASET_PAIR.rightTable.rows,
      JOIN_DATASET_PAIR.joinKey,
      'left',
    );
    expect(left).toHaveLength(6);
    const s103 = left.find((r) => r.studentId === 'S103');
    const s106 = left.find((r) => r.studentId === 'S106');
    expect(s103).toMatchObject({
      studentId: 'S103',
      name: '박지호',
      clubName: null,
      hours: null,
    });
    expect(s106).toMatchObject({
      studentId: 'S106',
      name: '한수빈',
      clubName: null,
      hours: null,
    });
    // Unmatched right-only row S109 is excluded from left join
    expect(left.some((r) => r.studentId === 'S109')).toBe(false);
  });

  it('detects Simpsons paradox on SIMPSON_DATASET.records', () => {
    const evaluation = evaluateSimpsonsParadox(SIMPSON_DATASET.records);

    expect(evaluation.paradoxDetected).toBe(true);
    expect(evaluation.overallByGroup).toHaveLength(2);
    const overallA = evaluation.overallByGroup.find(
      (g) => g.group === '지원군 A',
    )!;
    const overallB = evaluation.overallByGroup.find(
      (g) => g.group === '지원군 B',
    )!;
    expect(overallA.admitted).toBe(40);
    expect(overallA.total).toBe(100);
    expect(overallA.rate).toBeCloseTo(0.4, 6);
    expect(overallB.admitted).toBe(64);
    expect(overallB.total).toBe(100);
    expect(overallB.rate).toBeCloseTo(0.64, 6);

    expect(evaluation.bySubgroup).toHaveLength(2);
    for (const sub of evaluation.bySubgroup) {
      const a = sub.groups.find((g) => g.group === '지원군 A')!;
      const b = sub.groups.find((g) => g.group === '지원군 B')!;
      expect(a.rate).toBeGreaterThan(b.rate);
    }

    // Non-paradox control case
    const noParadox = evaluateSimpsonsParadox([
      { group: 'A', subgroup: 'S1', admitted: 8, total: 10 },
      { group: 'B', subgroup: 'S1', admitted: 4, total: 10 },
      { group: 'A', subgroup: 'S2', admitted: 7, total: 10 },
      { group: 'B', subgroup: 'S2', admitted: 3, total: 10 },
    ]);
    expect(noParadox.paradoxDetected).toBe(false);
  });
});

describe('DataPrepVizLab component (StrictMode, 3 presets, sourceLabel, reset, malformed initialParams)', () => {
  it('renders preprocess-iqr with sourceLabel badge, 44px controls, outlier removal mean shift, and summary emission', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(DataPrepVizLab, {
          presetId: 'preprocess-iqr',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    const summary = onSummaryChange.mock.calls.slice(-1)[0][0];
    expect(summary.reproduceUrl).toBe('');
    const metricLabels = summary.metrics.map((m: { label: string }) => m.label);
    expect(new Set(metricLabels).size).toBe(metricLabels.length);

    // S5 sourceLabel badge prominently displayed
    expect(
      screen.getByText(DATASETS[1].sourceLabel),
    ).toBeInTheDocument();

    // 44px touch targets on selects and buttons
    const datasetSelect = screen.getByLabelText('데이터셋 선택') as HTMLSelectElement;
    const columnSelect = screen.getByLabelText('분석 열 선택') as HTMLSelectElement;
    expect(datasetSelect.className).toContain('min-h-[44px]');
    expect(columnSelect.className).toContain('min-h-[44px]');

    const meanBeforeText = screen.getByTestId('stat-mean-value').textContent;
    const medianBeforeText = screen.getByTestId('stat-median-value').textContent;
    expect(meanBeforeText).toContain('8.10');
    expect(medianBeforeText).toContain('7.20');

    // Toggle IQR outlier removal -> mean drops sharply while median stays 7.20
    const outlierBtn = screen.getByRole('button', {
      name: /IQR 이상치 제거/,
    });
    expect(outlierBtn.className).toContain('min-h-[44px]');
    fireEvent.click(outlierBtn);
    expect(outlierBtn).toHaveAttribute('aria-pressed', 'true');

    const meanAfterText = screen.getByTestId('stat-mean-value').textContent;
    expect(meanAfterText).toContain('7.06');

    // Switch normalization to Min-Max
    const minmaxBtn = screen.getByRole('button', { name: /Min-Max/ });
    fireEvent.click(minmaxBtn);
    expect(minmaxBtn).toHaveAttribute('aria-pressed', 'true');

    // Reset clears toggled controls back to defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(DataPrepVizLab, {
          presetId: 'preprocess-iqr',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      screen.getByRole('button', { name: /IQR 이상치 제거/ }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('stat-mean-value').textContent).toContain('8.10');

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders viz-distortion-corr with Y-axis truncation slider, scatter correlation r toggle, and Simpsons Paradox switch', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(DataPrepVizLab, {
          presetId: 'viz-distortion-corr',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(screen.getByText(DATASETS[0].sourceLabel)).toBeInTheDocument();
    expect(screen.getByText(SIMPSON_DATASET.sourceLabel)).toBeInTheDocument();

    // Y-axis truncation toggle & slider: disabled at 0% · 시작값 0 when OFF
    const truncateBtn = screen.getByRole('button', {
      name: /Y축 하단 절단 비교/,
    });
    expect(truncateBtn.className).toContain('min-h-[44px]');
    expect(truncateBtn).toHaveAttribute('aria-pressed', 'false');

    const ySlider = screen.getByLabelText(
      '절단된 Y축 시작값 비율',
    ) as HTMLInputElement;
    expect(ySlider.className).toContain('min-h-[44px]');
    expect(ySlider).toBeDisabled();
    expect(ySlider.value).toBe('0');
    const ySliderLabel = document.querySelector(
      'label[for="y-truncate-slider"]',
    ) as HTMLLabelElement;
    expect(ySliderLabel.textContent).toContain('0% · 시작값 0');

    // Enable Y-axis truncation -> slider becomes active at 85% and adjustable
    fireEvent.click(truncateBtn);
    expect(truncateBtn).toHaveAttribute('aria-pressed', 'true');
    expect(ySlider).toBeEnabled();
    expect(ySlider.value).toBe('85');
    fireEvent.change(ySlider, { target: { value: '85' } });
    expect(ySlider.value).toBe('85');

    // Toggle Y-axis truncation OFF again -> slider resets readout to 0% · 시작값 0 (never 85% · 시작값 0)
    fireEvent.click(truncateBtn);
    expect(truncateBtn).toHaveAttribute('aria-pressed', 'false');
    expect(ySlider).toBeDisabled();
    expect(ySlider.value).toBe('0');
    expect(ySliderLabel.textContent).toContain('0% · 시작값 0');
    expect(ySliderLabel.textContent).not.toContain('85%');

    // Scatter plot SVG uses role="group" with keyboard-activatable data point buttons
    const scatterSvg = screen.getByRole('group', { name: '상관관계 산점도' });
    const firstScatterPoint = within(scatterSvg).getByRole('button', {
      name: /7\/01: 최고 기온 22, 아이스크림 판매 82/,
    });
    expect(firstScatterPoint).toHaveAttribute('tabindex', '0');
    expect(firstScatterPoint).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(firstScatterPoint, { key: 'Enter' });
    expect(firstScatterPoint).toHaveAttribute('aria-pressed', 'true');
    const readout = screen.getByText(/선택 지점:/);
    expect(readout.textContent).toContain('7/01');

    const secondScatterPoint = within(scatterSvg).getByRole('button', {
      name: /7\/02: 최고 기온 24, 아이스크림 판매 95/,
    });
    fireEvent.keyDown(secondScatterPoint, { key: ' ' });
    expect(secondScatterPoint).toHaveAttribute('aria-pressed', 'true');
    expect(firstScatterPoint).toHaveAttribute('aria-pressed', 'false');
    expect(readout.textContent).toContain('7/02');

    // Scatter outlier toggle jumps Pearson r toward 1.00
    const rBefore = screen.getByTestId('scatter-pearson-r').textContent;
    const scatterOutlierBtn = screen.getByRole('button', {
      name: /축제·오입력 이상치 제외/,
    });
    fireEvent.click(scatterOutlierBtn);
    const rAfter = screen.getByTestId('scatter-pearson-r').textContent;
    expect(rAfter).not.toBe(rBefore);
    expect(rAfter).toContain('0.99');

    // Simpson's Paradox toggle switches overall -> subgroup breakdown with consistent group colors
    expect(screen.getByText(/40\.0%/)).toBeInTheDocument();
    expect(screen.getByText(/64\.0%/)).toBeInTheDocument();

    const overallBarA = document.querySelector(
      '[data-simpson-group="지원군 A"]',
    ) as HTMLElement;
    const overallBarB = document.querySelector(
      '[data-simpson-group="지원군 B"]',
    ) as HTMLElement;
    expect(overallBarA.style.backgroundColor).toBe('rgb(26, 75, 224)');
    expect(overallBarB.style.backgroundColor).toBe('rgb(89, 89, 89)');

    const simpsonBtn = screen.getByRole('button', {
      name: /세부 학과별 분해 보기/,
    });
    fireEvent.click(simpsonBtn);
    expect(simpsonBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/공학부/)).toBeInTheDocument();
    expect(screen.getByText(/인문부/)).toBeInTheDocument();

    const subgroupBarsA = Array.from(
      document.querySelectorAll('[data-simpson-group="지원군 A"]'),
    ) as HTMLElement[];
    const subgroupBarsB = Array.from(
      document.querySelectorAll('[data-simpson-group="지원군 B"]'),
    ) as HTMLElement[];
    expect(subgroupBarsA).toHaveLength(2);
    expect(subgroupBarsB).toHaveLength(2);
    for (const barA of subgroupBarsA) {
      expect(barA.style.backgroundColor).toBe('rgb(26, 75, 224)');
    }
    for (const barB of subgroupBarsB) {
      expect(barB.style.backgroundColor).toBe('rgb(89, 89, 89)');
    }

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders table-join preset toggling INNER vs LEFT join and handles malformed initialParams cleanly', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(DataPrepVizLab, {
          presetId: 'table-join',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          initialParams: { joinType: 'invalid-join' as unknown as string },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(screen.getByText(JOIN_DATASET_PAIR.sourceLabel)).toBeInTheDocument();

    // Defaults safely to INNER JOIN (4 rows)
    const resultTable = screen.getByRole('table', {
      name: '조인 결과 테이블',
    });
    expect(within(resultTable).getAllByRole('row')).toHaveLength(5); // 1 header + 4 rows

    // Switch to LEFT JOIN (6 rows with NULL cells for S103 and S106)
    const leftJoinBtn = screen.getByRole('button', {
      name: /LEFT JOIN/,
    });
    expect(leftJoinBtn.className).toContain('min-h-[44px]');
    fireEvent.click(leftJoinBtn);
    expect(within(resultTable).getAllByRole('row')).toHaveLength(7); // 1 header + 6 rows
    expect(within(resultTable).getAllByText('NULL').length).toBeGreaterThanOrEqual(4);

    // Malformed initialParams on preprocess-iqr
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(DataPrepVizLab, {
          presetId: 'preprocess-iqr',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
          initialParams: {
            datasetId: 'non-existent-dataset',
            column: 'non-existent-col',
            missingStrategy: 'bogus',
            removeOutliers: 'yes',
            normalization: 123,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(
      (screen.getByLabelText('데이터셋 선택') as HTMLSelectElement).value,
    ).toBe('student-sleep-score');
    expect(
      (screen.getByLabelText('분석 열 선택') as HTMLSelectElement).value,
    ).toBe('sleepHours');

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
