import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SimulationLab from '../../src/labs/simulation-lab';
import {
  CA_MAX_TICKS,
  DEFAULT_CA_SIR_PARAMS,
  DEFAULT_MC_PHYSICS_PARAMS,
  MAX_MC_SAMPLES,
  MAX_PHYSICS_STEPS,
  MC_CHECKPOINT_COUNT,
  SIR_AGENT_COUNT,
  SIR_MAX_TICKS,
  computeNextSeed,
  createLifePatternGrid,
  parseCaAgentSirParams,
  parseMonteCarloPhysicsParams,
  resolveSimulationPresetId,
  simulateForestFire,
  simulateLife,
  simulateMonteCarlo,
  simulateProjectile,
  simulateQueue,
  simulateSir,
  toggleLifeCell,
} from '../../src/labs/simulation-lab/engine';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';

function assertSummaryInvariants(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  expect(summary.params.length).toBeGreaterThan(0);
  expect(summary.metrics.length).toBeGreaterThan(0);
  expect(new Set(summary.params.map((p) => p.label)).size).toBe(
    summary.params.length,
  );
  expect(new Set(summary.metrics.map((m) => m.label)).size).toBe(
    summary.metrics.length,
  );
}

describe('simulation-lab pure engine', () => {
  it('resolves preset ids cleanly with safe fallback', () => {
    expect(resolveSimulationPresetId('monte-carlo-physics')).toBe(
      'monte-carlo-physics',
    );
    expect(resolveSimulationPresetId('ca-agent-sir')).toBe('ca-agent-sir');
    expect(resolveSimulationPresetId('unknown-preset')).toBe(
      'monte-carlo-physics',
    );
  });

  it('runs deterministic Monte Carlo π estimation, caps samples at 5000, and converges within 0.15 of Math.PI', () => {
    const runA = simulateMonteCarlo(5000, 42);
    const runB = simulateMonteCarlo(5000, 42);
    const runDiff = simulateMonteCarlo(5000, 99);

    expect(runA.totalSamples).toBe(5000);
    expect(runA.checkpoints).toHaveLength(MC_CHECKPOINT_COUNT);
    expect(runA.finalInsideCount).toBe(runB.finalInsideCount);
    expect(runA.finalPiEstimate).toBe(runB.finalPiEstimate);
    expect(Array.from(runA.inside)).toEqual(Array.from(runB.inside));
    expect(runA.finalInsideCount).not.toBe(runDiff.finalInsideCount);

    // Progressive checkpoint monotonicity 5% -> 100%
    expect(runA.checkpoints[0].percent).toBe(5);
    expect(runA.checkpoints[runA.checkpoints.length - 1].count).toBe(5000);
    for (let i = 1; i < runA.checkpoints.length; i += 1) {
      expect(runA.checkpoints[i].count).toBeGreaterThan(
        runA.checkpoints[i - 1].count,
      );
      expect(runA.checkpoints[i].insideCount).toBeGreaterThanOrEqual(
        runA.checkpoints[i - 1].insideCount,
      );
    }

    // Convergence accuracy at N = 5000
    expect(Math.abs(runA.finalPiEstimate - Math.PI)).toBeLessThan(0.15);
    expect(runA.finalAbsError).toBeCloseTo(
      Math.abs(runA.finalPiEstimate - Math.PI),
      10,
    );

    // Hard cap enforcement
    const capped = simulateMonteCarlo(999999, 42);
    expect(capped.totalSamples).toBe(MAX_MC_SAMPLES);
  });

  it('proves 45° max drag-free analytic range, verifies RK4 drag reduction, and bounds steps <= 500 cleanly', () => {
    const at45 = simulateProjectile({
      v0: 30,
      angleDeg: 45,
      gravity: 9.8,
      drag: 0,
    });
    for (const deg of [15, 30, 40, 50, 60, 75]) {
      const other = simulateProjectile({
        v0: 30,
        angleDeg: deg,
        gravity: 9.8,
        drag: 0,
      });
      expect(at45.analyticRange).toBeGreaterThan(other.analyticRange);
    }

    // Exact drag-free analytic equations check
    expect(at45.analyticRange).toBeCloseTo((30 * 30) / 9.8, 8);
    expect(at45.analyticMaxHeight).toBeCloseTo(
      (30 * Math.SQRT1_2) ** 2 / (2 * 9.8),
      8,
    );
    expect(at45.analyticFlightTime).toBeCloseTo(
      (2 * 30 * Math.SQRT1_2) / 9.8,
      8,
    );

    // RK4 matches analytic closely when drag === 0
    expect(at45.simRange).toBeCloseTo(at45.analyticRange, 1);
    expect(at45.simMaxHeight).toBeCloseTo(at45.analyticMaxHeight, 1);
    expect(at45.simFlightTime).toBeCloseTo(at45.analyticFlightTime, 2);
    expect(at45.simPoints[at45.simPoints.length - 1].y).toBe(0);

    // Linear air drag strictly reduces range, max height, and flight time
    const withDrag = simulateProjectile({
      v0: 30,
      angleDeg: 45,
      gravity: 9.8,
      drag: 0.05,
    });
    expect(withDrag.simRange).toBeLessThan(at45.simRange);
    expect(withDrag.simMaxHeight).toBeLessThan(at45.simMaxHeight);
    expect(withDrag.simFlightTime).toBeLessThan(at45.simFlightTime);
    expect(withDrag.simPoints[withDrag.simPoints.length - 1].y).toBe(0);

    // Extreme longest-flight case (Moon gravity, max v0, steep angle) stays within MAX_PHYSICS_STEPS
    const moonExtreme = simulateProjectile({
      v0: 50,
      angleDeg: 80,
      gravity: 1.62,
      drag: 0,
    });
    expect(moonExtreme.stepCount).toBeLessThanOrEqual(MAX_PHYSICS_STEPS);
    expect(moonExtreme.simPoints[moonExtreme.simPoints.length - 1].y).toBe(0);
    for (const pt of moonExtreme.simPoints) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
      expect(pt.y).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes deterministic M/M/c queue results and sets saturation flag strictly when rho >= 1', () => {
    const stableA = simulateQueue(0.5, 0.4, 2, 77); // rho = 0.625 < 1
    const stableB = simulateQueue(0.5, 0.4, 2, 77);
    const stableDiff = simulateQueue(0.5, 0.4, 2, 1234);

    expect(stableA).toEqual(stableB);
    expect(stableA.timeline).not.toEqual(stableDiff.timeline);
    expect(stableA.trafficIntensity).toBeCloseTo(0.625, 8);
    expect(stableA.isSaturated).toBe(false);
    expect(stableA.theoreticalWaitMin).not.toBeNull();
    expect(stableA.theoreticalWaitMin!).toBeGreaterThan(0);
    expect(stableA.timeline).toHaveLength(121);

    // Exact boundary rho === 1
    const boundary = simulateQueue(0.8, 0.4, 2, 77);
    expect(boundary.trafficIntensity).toBeCloseTo(1, 8);
    expect(boundary.isSaturated).toBe(true);
    expect(boundary.theoreticalWaitMin).toBeNull();

    // IEEE-754 floating-point boundary pairs where mathematically rho === 1 (e.g. 3 * 0.2 = 0.6000000000000001)
    for (const [lambda, mu, c] of [
      [0.6, 0.2, 3],
      [1.2, 0.4, 3],
      [0.9, 0.3, 3],
    ] as const) {
      const fpBoundary = simulateQueue(lambda, mu, c, 77);
      expect(fpBoundary.trafficIntensity).toBe(1);
      expect(fpBoundary.isSaturated).toBe(true);
      expect(fpBoundary.theoreticalWaitMin).toBeNull();
    }

    // Heavily saturated rho > 1
    const overloaded = simulateQueue(1.1, 0.3, 1, 77);
    expect(overloaded.isSaturated).toBe(true);
    expect(overloaded.theoreticalWaitMin).toBeNull();
    expect(overloaded.maxQueueLength).toBeGreaterThan(stableA.maxQueueLength);
    expect(overloaded.avgWaitMin).toBeGreaterThan(stableA.avgWaitMin);
  });

  it('preserves SIR S + I + R === N invariant at every tick, bounds ticks <= MAX_TICKS, and reduces peak I with higher vaccineRatio', () => {
    const lowVaxSeeds = [11, 22, 33, 44, 55];
    let peakSumLow = 0;
    let peakSumHigh = 0;

    for (const s of lowVaxSeeds) {
      const low = simulateSir(
        { infectionRate: 0.45, recoveryRate: 0.08, vaccineRatio: 0 },
        s,
      );
      const high = simulateSir(
        { infectionRate: 0.45, recoveryRate: 0.08, vaccineRatio: 0.65 },
        s,
      );

      expect(low.frames.length).toBeGreaterThanOrEqual(1);
      expect(low.frames[low.frames.length - 1].tick).toBeLessThanOrEqual(
        SIR_MAX_TICKS,
      );
      expect(high.frames[high.frames.length - 1].tick).toBeLessThanOrEqual(
        SIR_MAX_TICKS,
      );

      for (const frame of low.frames) {
        expect(frame.s + frame.i + frame.r).toBe(SIR_AGENT_COUNT);
        expect(frame.s).toBeGreaterThanOrEqual(0);
        expect(frame.i).toBeGreaterThanOrEqual(0);
        expect(frame.r).toBeGreaterThanOrEqual(0);
      }
      for (const frame of high.frames) {
        expect(frame.s + frame.i + frame.r).toBe(SIR_AGENT_COUNT);
      }

      // Check early termination stops immediately once I === 0
      for (let idx = 0; idx < low.frames.length - 1; idx += 1) {
        expect(low.frames[idx].i).toBeGreaterThan(0);
      }

      peakSumLow += low.peakI;
      peakSumHigh += high.peakI;
    }

    expect(peakSumHigh / lowVaxSeeds.length).toBeLessThan(
      peakSumLow / lowVaxSeeds.length,
    );

    // Determinism check
    const a = simulateSir(
      { infectionRate: 0.25, recoveryRate: 0.1, vaccineRatio: 0.2 },
      42,
    );
    const b = simulateSir(
      { infectionRate: 0.25, recoveryRate: 0.1, vaccineRatio: 0.2 },
      42,
    );
    expect(a.peakI).toBe(b.peakI);
    expect(a.finalS).toBe(b.finalS);
    expect(a.finalR).toBe(b.finalR);
    expect(a.frames).toHaveLength(b.frames.length);
  });

  it('verifies Conway Blinker period-2 oscillation, Beacon period-2, Glider 5-cell conservation, and immutable toggleLifeCell', () => {
    const blinkerGrid = createLifePatternGrid('blinker', 1);
    const blinker = simulateLife(blinkerGrid, 10);
    expect(blinker.frames).toHaveLength(11);
    expect(blinker.frames[0].aliveCount).toBe(3);
    expect(blinker.frames[1].aliveCount).toBe(3);
    expect(Array.from(blinker.frames[1].cells)).not.toEqual(
      Array.from(blinker.frames[0].cells),
    );
    expect(Array.from(blinker.frames[2].cells)).toEqual(
      Array.from(blinker.frames[0].cells),
    );
    expect(Array.from(blinker.frames[4].cells)).toEqual(
      Array.from(blinker.frames[0].cells),
    );

    const beaconGrid = createLifePatternGrid('beacon', 1);
    const beacon = simulateLife(beaconGrid, 6);
    expect(beacon.frames[0].aliveCount).toBe(8);
    expect(beacon.frames[1].aliveCount).toBe(6);
    expect(beacon.frames[2].aliveCount).toBe(8);
    expect(Array.from(beacon.frames[2].cells)).toEqual(
      Array.from(beacon.frames[0].cells),
    );

    const gliderGrid = createLifePatternGrid('glider', 1);
    const glider = simulateLife(gliderGrid, CA_MAX_TICKS);
    expect(glider.frames).toHaveLength(CA_MAX_TICKS + 1);
    for (const f of glider.frames) {
      expect(f.aliveCount).toBe(5);
    }
    expect(Array.from(glider.frames[4].cells)).not.toEqual(
      Array.from(glider.frames[0].cells),
    );

    // Immutable toggleLifeCell
    const toggled = toggleLifeCell(blinkerGrid, 0, 0);
    expect(toggled[0]).toBe(1);
    expect(blinkerGrid[0]).toBe(0);
    const untoggled = toggleLifeCell(toggled, 0, 0);
    expect(untoggled[0]).toBe(0);
  });

  it('shows higher forest fire density increases burned ratio with bounded deterministic termination', () => {
    const seeds = [5, 19, 42, 88, 123];
    let lowSum = 0;
    let highSum = 0;

    for (const s of seeds) {
      const sparse = simulateForestFire(0.3, s);
      const dense = simulateForestFire(0.85, s);
      expect(sparse.durationTicks).toBeLessThanOrEqual(CA_MAX_TICKS);
      expect(dense.durationTicks).toBeLessThanOrEqual(CA_MAX_TICKS);
      const sparseLast = sparse.frames[sparse.frames.length - 1];
      const denseLast = dense.frames[dense.frames.length - 1];
      if (sparse.durationTicks < CA_MAX_TICKS) {
        expect(sparseLast.burningCount).toBe(0);
      }
      if (dense.durationTicks < CA_MAX_TICKS) {
        expect(denseLast.burningCount).toBe(0);
      }
      lowSum += sparse.burnedRatioPct;
      highSum += dense.burnedRatioPct;
    }

    expect(highSum / seeds.length).toBeGreaterThan(lowSum / seeds.length + 30);

    // Determinism
    const f1 = simulateForestFire(0.6, 42);
    const f2 = simulateForestFire(0.6, 42);
    expect(f1.totalBurned).toBe(f2.totalBurned);
    expect(f1.durationTicks).toBe(f2.durationTicks);
    expect(f1.reachedRightEdge).toBe(f2.reachedRightEdge);
  });

  it('parses params prototype-safely, clamps out-of-range inputs, and preserves registry default keys', () => {
    expect(DEFAULT_MC_PHYSICS_PARAMS.samples).toBe(1000);
    expect(DEFAULT_CA_SIR_PARAMS.infectionRate).toBe(0.25);
    expect(DEFAULT_CA_SIR_PARAMS.recoveryRate).toBe(0.1);

    const inheritedMc = Object.create({
      samples: 4500,
      subMode: 'queue',
      v0: 48,
      servers: 3,
    }) as Record<string, unknown>;
    expect(parseMonteCarloPhysicsParams(inheritedMc)).toEqual(
      DEFAULT_MC_PHYSICS_PARAMS,
    );
    expect(parseMonteCarloPhysicsParams(null)).toEqual(
      DEFAULT_MC_PHYSICS_PARAMS,
    );
    expect(parseMonteCarloPhysicsParams([])).toEqual(DEFAULT_MC_PHYSICS_PARAMS);
    expect(
      parseMonteCarloPhysicsParams({
        samples: 99999,
        subMode: 'physics',
        v0: -10,
        angleDeg: 120,
        gravity: 0.1,
        drag: 5,
        arrivalRate: Number.NaN,
        serviceRate: 9,
        servers: 10,
      }),
    ).toEqual({
      samples: 5000,
      subMode: 'physics',
      v0: 10,
      angleDeg: 80,
      gravity: 1.62,
      drag: 0.08,
      arrivalRate: 0.55,
      serviceRate: 0.8,
      servers: 3,
    });

    const inheritedCa = Object.create({
      infectionRate: 0.75,
      recoveryRate: 0.4,
      subMode: 'fire',
      vaccineRatio: 0.5,
      lifePattern: 'beacon',
      forestDensity: 0.85,
    }) as Record<string, unknown>;
    expect(parseCaAgentSirParams(inheritedCa)).toEqual(DEFAULT_CA_SIR_PARAMS);
    expect(parseCaAgentSirParams(null)).toEqual(DEFAULT_CA_SIR_PARAMS);
    expect(parseCaAgentSirParams([])).toEqual(DEFAULT_CA_SIR_PARAMS);
    expect(
      parseCaAgentSirParams({
        infectionRate: 5,
        recoveryRate: -1,
        subMode: 'life',
        vaccineRatio: 2,
        lifePattern: 'invalid',
        forestDensity: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({
      infectionRate: 0.8,
      recoveryRate: 0.02,
      subMode: 'life',
      vaccineRatio: 0.7,
      lifePattern: 'glider',
      forestDensity: 0.6,
    });

    expect(computeNextSeed(42)).not.toBe(42);
    expect(computeNextSeed(computeNextSeed(42))).not.toBe(computeNextSeed(42));
  });
});

describe('SimulationLab components (StrictMode, getContext("2d") === null safe)', () => {
  let getContextSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);
  });

  afterEach(() => {
    getContextSpy.mockRestore();
  });

  it('renders monte-carlo-physics safely in StrictMode, decouples onParamsChange from playback step, emits null playback for physics & queue, and handles resetSignal restore & step-0 re-emission', () => {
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
        createElement(SimulationLab, {
          presetId: 'monte-carlo-physics',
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
        'section[data-lab-id="simulation-lab"][data-preset-id="monte-carlo-physics"]',
      ),
    ).not.toBeNull();
    expect(container.querySelector('[role="grid"]')).toBeNull();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBe(MC_CHECKPOINT_COUNT);

    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Step playback forward -> must NOT trigger onParamsChange, MUST update summary
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(4);
    });
    expect(latestPlayback!.currentStep).toBe(4);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Rapid "새 시드" clicks emit distinct incremented seed
    onParamsChange.mockClear();
    const seedBtn = screen.getByRole('button', { name: '새 시드' });
    fireEvent.click(seedBtn);
    fireEvent.click(seedBtn);
    const [, emittedSeed] = onParamsChange.mock.calls.slice(-1)[0] as [
      Record<string, unknown>,
      number,
    ];
    expect(emittedSeed).toBe(computeNextSeed(computeNextSeed(42)));

    // Switch to physics -> emits onPlaybackChange(null) and valid unique summary
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /물리 포물선/ }));
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Switch to queue -> emits onPlaybackChange(null), shows saturation badge when rho >= 1
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /대기 행렬/ }));
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );
    fireEvent.click(screen.getByRole('button', { name: '1개' }));
    expect(screen.getByTestId('queue-saturation-badge').textContent).toContain(
      '포화 경고',
    );

    // Clean reset via resetSignal=1 (undefined initialParams -> returns to default montecarlo step 0, seed 42)
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SimulationLab, {
          presetId: 'monte-carlo-physics',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();

    // Step-0 re-emission when already at step 0 with default params
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SimulationLab, {
          presetId: 'monte-carlo-physics',
          presentationMode: false,
          resetSignal: 2,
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

    // Back/Forward restoration via resetSignal=3 + non-empty initialParams (physics, emits null!)
    onParamsChange.mockClear();
    onPlaybackChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SimulationLab, {
          presetId: 'monte-carlo-physics',
          presentationMode: true,
          resetSignal: 3,
          seed: 303,
          initialParams: {
            samples: 2500,
            subMode: 'physics',
            v0: 40,
            angleDeg: 35,
            gravity: 1.62,
            drag: 0.04,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    expect(
      (screen.getByLabelText('초기 속력 (v₀)') as HTMLInputElement).value,
    ).toBe('40');
    const [restoredParams, restoredSeed] = onParamsChange.mock.calls.slice(
      -1,
    )[0] as [Record<string, unknown>, number];
    expect(restoredSeed).toBe(303);
    expect(restoredParams.subMode).toBe('physics');
    expect(restoredParams.samples).toBe(2500);
    expect(restoredParams.gravity).toBe(1.62);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders ca-agent-sir across sir, life (keyboard/select edit without param churn), and fire, handling resetSignal restore & clearing manual edits', () => {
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
        createElement(SimulationLab, {
          presetId: 'ca-agent-sir',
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
        'section[data-lab-id="simulation-lab"][data-preset-id="ca-agent-sir"]',
      ),
    ).not.toBeNull();
    expect(container.querySelector('[role="grid"]')).toBeNull();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.isPlaying).toBe(false);
    expect(latestPlayback!.currentStep).toBe(0);
    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Step SIR playback -> decoupled from onParamsChange
    onParamsChange.mockClear();
    onSummaryChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(3);
    });
    expect(latestPlayback!.currentStep).toBe(3);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Switch to Conway's Game of Life -> edit cell via select & button without calling onParamsChange
    fireEvent.click(screen.getByRole('button', { name: /콘웨이 생명 게임/ }));
    expect(screen.getByTestId('life-alive-count').textContent).toBe('5칸');
    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    onParamsChange.mockClear();
    fireEvent.change(screen.getByLabelText('생명 게임 커서 행'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('생명 게임 커서 열'), {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByRole('button', { name: '셀 토글' }));
    expect(screen.getByTestId('life-alive-count').textContent).toBe('6칸');
    expect(onParamsChange).not.toHaveBeenCalled();

    // Keyboard arrow + Space toggles adjacent cell without calling onParamsChange
    const gridWrapper = container.querySelector('[tabindex="0"]') as HTMLElement;
    expect(gridWrapper).not.toBeNull();
    fireEvent.keyDown(gridWrapper, { key: 'ArrowRight' });
    expect(screen.getByTestId('life-cursor-readout').textContent).toBe(
      '11행 12열',
    );
    fireEvent.keyDown(gridWrapper, { key: ' ' });
    expect(screen.getByTestId('life-alive-count').textContent).toBe('7칸');
    expect(onParamsChange).not.toHaveBeenCalled();

    // Switch to Forest Fire -> check summary invariants & playback emitted
    fireEvent.click(screen.getByRole('button', { name: /산불 확산 모델/ }));
    expect(latestPlayback).not.toBeNull();
    assertSummaryInvariants(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Back/Forward resetSignal=1 restores life pattern & clears manual edits
    onParamsChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SimulationLab, {
          presetId: 'ca-agent-sir',
          presentationMode: false,
          resetSignal: 1,
          seed: 77,
          initialParams: {
            subMode: 'life',
            lifePattern: 'blinker',
            infectionRate: 0.4,
            recoveryRate: 0.14,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(screen.getByTestId('life-alive-count').textContent).toBe('3칸');
    const [restoredCa, restoredCaSeed] = onParamsChange.mock.calls.slice(
      -1,
    )[0] as [Record<string, unknown>, number];
    expect(restoredCaSeed).toBe(77);
    expect(restoredCa.lifePattern).toBe('blinker');
    expect(restoredCa.infectionRate).toBe(0.4);
    expect(restoredCa.recoveryRate).toBe(0.14);

    // Step-0 re-emission on resetSignal=2
    expect(latestPlayback!.currentStep).toBe(0);
    latestPlayback = null;
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(SimulationLab, {
          presetId: 'ca-agent-sir',
          presentationMode: false,
          resetSignal: 2,
          seed: 77,
          initialParams: {
            subMode: 'life',
            lifePattern: 'blinker',
            infectionRate: 0.4,
            recoveryRate: 0.14,
          },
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

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });
});
