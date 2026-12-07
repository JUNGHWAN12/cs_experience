import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  HIERARCHICAL_SAMPLE_DATASET,
  ML_CLUSTERING_DATASETS,
  type MlClusterPoint,
} from '../../src/content/datasets';
import ClusteringLab from '../../src/labs/clustering-lab';
import {
  DEFAULT_DBSCAN_PCA_PARAMS,
  DEFAULT_KMEANS_DENDROGRAM_PARAMS,
  buildElbowAndSilhouette,
  buildHierarchicalTree,
  computePca2D,
  computeSilhouetteScore,
  cutDendrogram,
  distance2D,
  getClusteringDataset,
  parseDbscanPcaParams,
  parseKmeansDendrogramParams,
  projectOntoAngle,
  runDbscan,
  traceKMeans,
} from '../../src/labs/clustering-lab/engine';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';

function assertUniqueSummary(summary: LabExperimentSummary) {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  expect(paramLabels.length).toBeGreaterThan(0);
  expect(metricLabels.length).toBeGreaterThan(0);
}

describe('clustering-lab pure engine', () => {
  it('computes exact Euclidean and Manhattan distances', () => {
    const a = { x: 0.1, y: 0.2 };
    const b = { x: 0.4, y: 0.6 };
    expect(distance2D(a, b, 'euclidean')).toBeCloseTo(0.5, 10);
    expect(distance2D(a, b, 'manhattan')).toBeCloseTo(0.7, 10);
  });

  it('converges deterministically with traceKMeans on three-blobs (k=3) and keeps WCSS monotonically non-increasing', () => {
    const blobs = getClusteringDataset('three-blobs').points;
    const runA = traceKMeans(blobs, 3, 'euclidean', 42);
    const runB = traceKMeans(blobs, 3, 'euclidean', 42);
    const runC = traceKMeans(blobs, 3, 'euclidean', 99);

    expect(runA).toEqual(runB);
    expect(runA[0].centroids).not.toEqual(runC[0].centroids);
    expect(runA[0].phase).toBe('init');
    expect(runA[1].phase).toBe('assign');
    expect(runA[2].phase).toBe('update');

    const finalA = runA[runA.length - 1];
    expect(finalA.converged).toBe(true);
    expect(finalA.clusterSizes.reduce((s, v) => s + v, 0)).toBe(blobs.length);

    // WCSS monotonically non-increasing across assign/update pairs
    const scored = runA.filter((step) => step.phase !== 'init');
    for (let i = 1; i < scored.length; i += 1) {
      expect(scored[i].wcss).toBeLessThanOrEqual(scored[i - 1].wcss + 1e-12);
    }

    // Manhattan metric also converges cleanly without NaN
    const manhattanRun = traceKMeans(blobs, 3, 'manhattan', 42);
    const manhattanFinal = manhattanRun[manhattanRun.length - 1];
    expect(manhattanFinal.converged).toBe(true);
    for (const step of manhattanRun) {
      expect(Number.isFinite(step.wcss)).toBe(true);
      expect(Number.isFinite(step.meanInterCentroidDist)).toBe(true);
    }
    const mScored = manhattanRun.filter((s) => s.phase !== 'init');
    for (let i = 1; i < mScored.length; i += 1) {
      expect(mScored[i].wcss).toBeLessThanOrEqual(mScored[i - 1].wcss + 1e-12);
    }
  });

  it('handles duplicate points, empty clusters, k > n, and empty arrays without NaN', () => {
    const duplicates: MlClusterPoint[] = [
      { id: 'P1', x: 0.5, y: 0.5 },
      { id: 'P2', x: 0.5, y: 0.5 },
      { id: 'P3', x: 0.5, y: 0.5 },
      { id: 'P4', x: 0.5, y: 0.5 },
    ];
    const dupSteps = traceKMeans(duplicates, 3, 'euclidean', 7);
    expect(dupSteps.some((s) => s.emptyClusterRescued)).toBe(true);
    for (const step of dupSteps) {
      expect(Number.isNaN(step.wcss)).toBe(false);
      expect(Number.isNaN(step.meanInterCentroidDist)).toBe(false);
      for (const c of step.centroids) {
        expect(Number.isFinite(c.x)).toBe(true);
        expect(Number.isFinite(c.y)).toBe(true);
      }
    }
    expect(dupSteps[dupSteps.length - 1].converged).toBe(true);

    // Rescue puts centroid on farthest distinct point when coordinates duplicate partially
    const partialDup: MlClusterPoint[] = [
      { id: 'D1', x: 0.2, y: 0.2 },
      { id: 'D2', x: 0.2, y: 0.2 },
      { id: 'D3', x: 0.2, y: 0.2 },
      { id: 'D4', x: 0.9, y: 0.9 },
    ];
    const pSteps = traceKMeans(partialDup, 3, 'euclidean', 1);
    for (const step of pSteps) {
      expect(Number.isFinite(step.wcss)).toBe(true);
      for (const c of step.centroids) {
        expect(Number.isFinite(c.x)).toBe(true);
        expect(Number.isFinite(c.y)).toBe(true);
      }
    }

    // k > n clamps safely
    const twoPts = partialDup.slice(2);
    const overK = traceKMeans(twoPts, 6, 'euclidean', 3);
    expect(overK[0].centroids).toHaveLength(2);

    // Empty input
    const empty = traceKMeans([], 3, 'euclidean', 1);
    expect(empty).toHaveLength(1);
    expect(empty[0].converged).toBe(true);
    expect(empty[0].wcss).toBe(0);
  });

  it('builds a 7-merge hierarchical tree on A..H and cuts monotonically into 8, 3 ({A,B,C},{D,E},{F,G,H}), and 1 clusters', () => {
    const pts = HIERARCHICAL_SAMPLE_DATASET.points;
    for (const linkage of ['single', 'complete', 'average'] as const) {
      for (const metric of ['euclidean', 'manhattan'] as const) {
        const tree = buildHierarchicalTree(pts, linkage, metric);
        expect(tree.leafCount).toBe(8);
        expect(tree.merges).toHaveLength(7);
        expect([...tree.leafOrder].sort((a, b) => a - b)).toEqual([
          0, 1, 2, 3, 4, 5, 6, 7,
        ]);

        const lowCut = cutDendrogram(tree, 0.05);
        expect(lowCut.clusterCount).toBe(8);

        const highCut = cutDendrogram(tree, 1.1);
        expect(highCut.clusterCount).toBe(1);

        const midCut = cutDendrogram(tree, 0.45);
        expect(midCut.clusterCount).toBe(3);
        const groups = midCut.clusters.map((members) =>
          members.map((idx) => pts[idx].id).sort(),
        );
        expect(groups).toEqual([
          ['A', 'B', 'C'],
          ['D', 'E'],
          ['F', 'G', 'H'],
        ]);

        // Monotonic non-decreasing cluster count as cutHeight decreases
        let prevCount = 1;
        for (let h = 1.1; h >= 0.049; h -= 0.05) {
          const cut = cutDendrogram(tree, Math.round(h * 100) / 100);
          expect(cut.clusterCount).toBeGreaterThanOrEqual(prevCount);
          prevCount = cut.clusterCount;
        }
      }
    }

    const emptyTree = buildHierarchicalTree([], 'average', 'euclidean');
    expect(cutDendrogram(emptyTree, 0.5).clusterCount).toBe(0);
  });

  it('runs DBSCAN on two-moons finding 2 main clusters, marking Z01/Z02 as noise, and labeling border points', () => {
    const moons = getClusteringDataset('two-moons').points;
    const z01Idx = moons.findIndex((p) => p.id === 'Z01');
    const z02Idx = moons.findIndex((p) => p.id === 'Z02');

    for (const [eps, minPts] of [
      [0.14, 3],
      [0.25, 4],
    ] as const) {
      const res = runDbscan(moons, eps, minPts);
      expect(res.clusterCount).toBe(2);
      expect(res.labels[z01Idx]).toBe(-1);
      expect(res.labels[z02Idx]).toBe(-1);
      expect(res.pointTypes[z01Idx]).toBe('noise');
      expect(res.pointTypes[z02Idx]).toBe('noise');
      expect(res.noiseCount).toBe(2);
      expect(res.coreCount + res.borderCount + res.noiseCount).toBe(
        moons.length,
      );

      // Upper moon (0..14) unified and distinct from lower moon (15..29)
      const upperLabel = res.labels[0];
      const lowerLabel = res.labels[15];
      expect(upperLabel).not.toBe(lowerLabel);
      for (let i = 0; i < 15; i += 1) {
        expect(res.labels[i]).toBe(upperLabel);
      }
      for (let i = 15; i < 30; i += 1) {
        expect(res.labels[i]).toBe(lowerLabel);
      }
    }

    // Explicit border point check
    const borderSample: MlClusterPoint[] = [
      { id: 'A', x: 0.0, y: 0.0 },
      { id: 'B', x: 0.05, y: 0.0 },
      { id: 'C', x: 0.0, y: 0.05 },
      { id: 'D', x: 0.14, y: 0.0 }, // within 0.1 of B only -> border!
      { id: 'N', x: 0.8, y: 0.8 }, // isolated -> noise!
    ];
    const bRes = runDbscan(borderSample, 0.1, 3);
    expect(bRes.clusterCount).toBe(1);
    expect(bRes.pointTypes[1]).toBe('core');
    expect(bRes.pointTypes[3]).toBe('border');
    expect(bRes.labels[3]).toBe(0);
    expect(bRes.pointTypes[4]).toBe('noise');
    expect(bRes.labels[4]).toBe(-1);
  });

  it('computes bounded Silhouette scores, safely returns 0 on degenerate inputs, and recommends k=3 on three-blobs', () => {
    const blobs = getClusteringDataset('three-blobs').points;
    const elbow = buildElbowAndSilhouette(blobs, 42);
    expect(elbow.entries).toHaveLength(5);
    expect(elbow.recommendedK).toBe(3);

    for (const e of elbow.entries) {
      expect(e.silhouette).toBeGreaterThanOrEqual(-1);
      expect(e.silhouette).toBeLessThanOrEqual(1);
      expect(Number.isNaN(e.silhouette)).toBe(false);
    }

    // Single cluster -> 0
    expect(
      computeSilhouetteScore(
        blobs,
        blobs.map(() => 0),
      ),
    ).toBe(0);

    // All singleton clusters -> 0
    expect(
      computeSilhouetteScore(
        blobs,
        blobs.map((_, idx) => idx),
      ),
    ).toBe(0);

    // Identical points in two clusters -> denom 0 guard -> 0
    const samePts: MlClusterPoint[] = [
      { id: '1', x: 0.5, y: 0.5 },
      { id: '2', x: 0.5, y: 0.5 },
      { id: '3', x: 0.5, y: 0.5 },
      { id: '4', x: 0.5, y: 0.5 },
    ];
    expect(computeSilhouetteScore(samePts, [0, 0, 1, 1])).toBe(0);

    // Empty / mismatched / all-noise
    expect(computeSilhouetteScore([], [])).toBe(0);
    expect(computeSilhouetteScore(samePts, [0, 1])).toBe(0);
    expect(computeSilhouetteScore(samePts, [-1, -1, -1, -1])).toBe(0);
  });

  it('computes exact analytical 2D PCA invariants, orthogonality, maximal projection variance at PC1, and >85% on correlated-ellipse', () => {
    for (const ds of ML_CLUSTERING_DATASETS) {
      const pca = computePca2D(ds.points);
      expect(pca.lambda1).toBeGreaterThanOrEqual(pca.lambda2);
      expect(pca.lambda2).toBeGreaterThanOrEqual(0);
      expect(pca.lambda1 + pca.lambda2).toBeCloseTo(pca.cxx + pca.cyy, 9);
      expect(Math.hypot(pca.pc1.x, pca.pc1.y)).toBeCloseTo(1, 12);
      expect(Math.hypot(pca.pc2.x, pca.pc2.y)).toBeCloseTo(1, 12);
      expect(pca.pc1.x * pca.pc2.x + pca.pc1.y * pca.pc2.y).toBeCloseTo(0, 12);
      expect(pca.pc1AngleDeg).toBeGreaterThanOrEqual(0);
      expect(pca.pc1AngleDeg).toBeLessThan(180);

      const optProj = projectOntoAngle(
        ds.points,
        pca.meanX,
        pca.meanY,
        pca.pc1AngleDeg,
      );
      expect(optProj.projectedVariance).toBeCloseTo(pca.lambda1, 9);
      expect(optProj.projectedVariance + optProj.reconstructionMse).toBeCloseTo(
        pca.totalVariance,
        9,
      );

      for (let deg = 0; deg < 180; deg += 5) {
        const testProj = projectOntoAngle(ds.points, pca.meanX, pca.meanY, deg);
        expect(optProj.projectedVariance).toBeGreaterThanOrEqual(
          testProj.projectedVariance - 1e-12,
        );
        expect(
          testProj.projectedVariance + testProj.reconstructionMse,
        ).toBeCloseTo(pca.totalVariance, 9);
      }
    }

    const ellipsePca = computePca2D(
      getClusteringDataset('correlated-ellipse').points,
    );
    expect(ellipsePca.explainedRatio1).toBeGreaterThan(0.85);

    // Zero-variance and empty guards
    const zeroPca = computePca2D([
      { id: 'Z1', x: 0.4, y: 0.4 },
      { id: 'Z2', x: 0.4, y: 0.4 },
    ]);
    expect(zeroPca.totalVariance).toBe(0);
    expect(zeroPca.explainedRatio1).toBe(0);
    expect(Number.isNaN(zeroPca.explainedRatio1)).toBe(false);

    const emptyPca = computePca2D([]);
    expect(emptyPca.totalVariance).toBe(0);
    expect(emptyPca.explainedRatio1).toBe(0);
  });

  it('never mutates frozen datasets and ignores prototype-inherited initialParams', () => {
    const mlSnapshot = JSON.stringify(ML_CLUSTERING_DATASETS);
    const hierSnapshot = JSON.stringify(HIERARCHICAL_SAMPLE_DATASET);

    traceKMeans(ML_CLUSTERING_DATASETS[0].points, 4, 'euclidean', 12);
    buildHierarchicalTree(
      HIERARCHICAL_SAMPLE_DATASET.points,
      'average',
      'euclidean',
    );
    runDbscan(ML_CLUSTERING_DATASETS[1].points, 0.25, 4);
    buildElbowAndSilhouette(ML_CLUSTERING_DATASETS[0].points, 5);
    computePca2D(ML_CLUSTERING_DATASETS[2].points);

    expect(JSON.stringify(ML_CLUSTERING_DATASETS)).toBe(mlSnapshot);
    expect(JSON.stringify(HIERARCHICAL_SAMPLE_DATASET)).toBe(hierSnapshot);

    const inheritedKmeans = Object.create({
      k: 6,
      subMode: 'dendrogram',
      metric: 'manhattan',
      linkage: 'complete',
      cutHeight: 0.9,
      datasetId: 'two-moons',
    });
    expect(parseKmeansDendrogramParams(inheritedKmeans)).toEqual(
      DEFAULT_KMEANS_DENDROGRAM_PARAMS,
    );
    expect(parseKmeansDendrogramParams(['bad'])).toEqual(
      DEFAULT_KMEANS_DENDROGRAM_PARAMS,
    );
    expect(
      parseKmeansDendrogramParams({
        k: 99,
        cutHeight: Number.NaN,
        metric: 'invalid',
      }),
    ).toEqual({
      ...DEFAULT_KMEANS_DENDROGRAM_PARAMS,
      k: 6,
    });

    const inheritedDbscan = Object.create({
      eps: 0.5,
      minPts: 8,
      subMode: 'pca',
      datasetId: 'correlated-ellipse',
      pcaAngleDeg: 45,
    });
    expect(parseDbscanPcaParams(inheritedDbscan)).toEqual(
      DEFAULT_DBSCAN_PCA_PARAMS,
    );
    expect(parseDbscanPcaParams(null)).toEqual(DEFAULT_DBSCAN_PCA_PARAMS);
    expect(
      parseDbscanPcaParams({
        eps: 0.01,
        minPts: 100,
        pcaAngleDeg: 250,
      }),
    ).toEqual({
      ...DEFAULT_DBSCAN_PCA_PARAMS,
      eps: 0.06,
      minPts: 8,
      pcaAngleDeg: 180,
    });
  });
});

describe('clustering-lab React StrictMode component contracts', () => {
  it('handles kmeans <-> dendrogram playback toggle, sourceLabel badge, decoupled ticks, rapid seed clicks, and resetSignal Back/Forward + step-0 re-emission', () => {
    const onParamsChange = vi.fn();
    let latestSummary: LabExperimentSummary | null = null;
    const onSummaryChange = vi.fn((s: LabExperimentSummary) => {
      latestSummary = s;
    });
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'unknown-fallback',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="clustering-lab"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute('data-preset-id')).toBe('kmeans-dendrogram');
    expect(
      screen.getByText(/가상 교육용 데이터 \(수업 체험용\)/),
    ).toBeInTheDocument();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestSummary).not.toBeNull();
    assertUniqueSummary(latestSummary!);

    // Playback step ticks MUST NOT call onParamsChange, while onSummaryChange updates
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    act(() => {
      latestPlayback!.onSeek(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    assertUniqueSummary(latestSummary!);

    // Return to step 0 and simulate LabWorkspacePage clearing playback/summary on resetSignal increment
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
        createElement(ClusteringLab, {
          presetId: 'kmeans-dendrogram',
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

    // Rapid seed clicks advance seed deterministically and reset playback to step 0
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    onParamsChange.mockClear();
    const seedBtn = screen.getByRole('button', { name: /새 초기 중심/ });
    fireEvent.click(seedBtn);
    fireEvent.click(seedBtn);
    const emittedSeeds = onParamsChange.mock.calls.map((c) => c[1] as number);
    expect(emittedSeeds.length).toBeGreaterThanOrEqual(2);
    expect(emittedSeeds[emittedSeeds.length - 1]).not.toBe(42);
    expect(latestPlayback!.currentStep).toBe(0);

    // Toggle kmeans -> dendrogram emits playback(null) and keeps sourceLabel visible
    onPlaybackChange.mockClear();
    fireEvent.click(
      screen.getByRole('button', { name: '계층적 군집 (덴드로그램)' }),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(latestPlayback).toBeNull();
    expect(
      screen.getByText(/가상 교육용 데이터 \(수업 체험용\)/),
    ).toBeInTheDocument();
    assertUniqueSummary(latestSummary!);

    // resetSignal while in dendrogram via initialParams restores URL state & re-emits playback(null)
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'kmeans-dendrogram',
          presentationMode: false,
          resetSignal: 2,
          seed: 101,
          initialParams: {
            k: 4,
            subMode: 'dendrogram',
            metric: 'manhattan',
            linkage: 'complete',
            cutHeight: 0.45,
            datasetId: 'two-moons',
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
      screen.getByRole('button', { name: '최장 (complete)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: '맨해튼 (L1)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    assertUniqueSummary(latestSummary!);

    // Toggle back to kmeans restores valid StepPlaybackState
    fireEvent.click(screen.getByRole('button', { name: 'k-평균 (중심 이동)' }));
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.totalSteps).toBeGreaterThan(1);

    // Clean reset restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'kmeans-dendrogram',
          presentationMode: false,
          resetSignal: 3,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('군집 수 k') as HTMLInputElement).value).toBe(
      '3',
    );

    onPlaybackChange.mockClear();
    unmount();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
  });

  it('renders dbscan-pca across all 3 sub-modes with sourceLabel badge, playback(null), unique summary labels, PCA auto-lock, and resetSignal restoration', () => {
    const onParamsChange = vi.fn();
    let latestSummary: LabExperimentSummary | null = null;
    const onSummaryChange = vi.fn((s: LabExperimentSummary) => {
      latestSummary = s;
    });
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'dbscan-pca',
          presentationMode: false,
          resetSignal: 0,
          seed: 11,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="clustering-lab"]');
    expect(root?.getAttribute('data-preset-id')).toBe('dbscan-pca');
    expect(
      screen.getByText(/가상 교육용 데이터 \(수업 체험용\)/),
    ).toBeInTheDocument();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    assertUniqueSummary(latestSummary!);

    // Switch to elbow-silhouette sub-mode
    fireEvent.click(
      screen.getByRole('button', { name: '엘보 · 실루엣 (k 선택)' }),
    );
    expect(
      screen.getByText(/가상 교육용 데이터 \(수업 체험용\)/),
    ).toBeInTheDocument();
    assertUniqueSummary(latestSummary!);

    // Switch to PCA sub-mode, adjust angle, then snap back to optimal PC1
    fireEvent.click(
      screen.getByRole('button', { name: '2D→1D PCA 차원 축소' }),
    );
    assertUniqueSummary(latestSummary!);
    const angleSlider = screen.getByLabelText('사영 축 각도') as HTMLInputElement;
    fireEvent.change(angleSlider, { target: { value: '120' } });
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      subMode: 'pca',
      pcaAngleDeg: 120,
    });
    fireEvent.click(screen.getByRole('button', { name: '최적 PC1 축 맞추기' }));
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toMatchObject({
      subMode: 'pca',
      pcaAngleDeg: -1,
    });

    // resetSignal with identical/restored params re-emits playback(null) and summary
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'dbscan-pca',
          presentationMode: false,
          resetSignal: 1,
          seed: 11,
          initialParams: {
            subMode: 'pca',
            datasetId: 'correlated-ellipse',
            pcaAngleDeg: 30,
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
      (screen.getByLabelText('데이터셋 선택') as HTMLSelectElement).value,
    ).toBe('correlated-ellipse');
    expect((screen.getByLabelText('사영 축 각도') as HTMLInputElement).value).toBe(
      '30',
    );
    assertUniqueSummary(latestSummary!);

    // Clean reset restores default dbscan sub-mode (eps=0.25, minPts=4)
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ClusteringLab, {
          presetId: 'dbscan-pca',
          presentationMode: false,
          resetSignal: 2,
          seed: 11,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect((screen.getByLabelText('반경 eps') as HTMLInputElement).value).toBe(
      '0.25',
    );
    expect(
      (screen.getByLabelText('최소 이웃 수 minPts') as HTMLInputElement).value,
    ).toBe('4');

    unmount();
  });
});
