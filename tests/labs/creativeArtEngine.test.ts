import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreativeArtLab from '../../src/labs/creative-art-lab';
import {
  DEFAULT_PARAMS,
  MAX_DENSITY,
  MAX_HUE,
  MAX_LIGHTNESS,
  MAX_PRIMITIVES,
  MAX_SATURATION,
  MAX_STROKE_WEIGHT,
  MAX_SYMMETRY,
  MIN_DENSITY,
  MIN_HUE,
  MIN_LIGHTNESS,
  MIN_SATURATION,
  MIN_STROKE_WEIGHT,
  MIN_SYMMETRY,
  buildCanvasPalette,
  buildPseudocode,
  computeNextSeed,
  generateArtPrimitives,
  hslToRgb,
  parseInteractiveCanvasParams,
  renderSceneToContext,
  type ArtMode,
  type ArtPrimitive,
  type InteractiveCanvasParams,
} from '../../src/labs/creative-art-lab/engine';
import type { LabExperimentSummary } from '../../src/labs/types';

function assertAllPrimitivesFinite(primitives: readonly ArtPrimitive[]): void {
  expect(primitives.length).toBeGreaterThan(0);
  expect(primitives.length).toBeLessThanOrEqual(MAX_PRIMITIVES);

  for (const item of primitives) {
    expect(Number.isFinite(item.lineWidth)).toBe(true);
    expect(Number.isFinite(item.alpha)).toBe(true);
    expect(item.alpha).toBeGreaterThanOrEqual(0);
    expect(item.alpha).toBeLessThanOrEqual(1);

    if (item.kind === 'line') {
      expect(Number.isFinite(item.x1)).toBe(true);
      expect(Number.isFinite(item.y1)).toBe(true);
      expect(Number.isFinite(item.x2)).toBe(true);
      expect(Number.isFinite(item.y2)).toBe(true);
    } else if (item.kind === 'circle') {
      expect(Number.isFinite(item.cx)).toBe(true);
      expect(Number.isFinite(item.cy)).toBe(true);
      expect(Number.isFinite(item.r)).toBe(true);
      expect(item.r).toBeGreaterThan(0);
    } else if (item.kind === 'arc') {
      expect(Number.isFinite(item.cx)).toBe(true);
      expect(Number.isFinite(item.cy)).toBe(true);
      expect(Number.isFinite(item.r)).toBe(true);
      expect(item.r).toBeGreaterThan(0);
      expect(Number.isFinite(item.startAngle)).toBe(true);
      expect(Number.isFinite(item.endAngle)).toBe(true);
    } else {
      expect(item.points.length).toBeGreaterThanOrEqual(2);
      for (const pt of item.points) {
        expect(Number.isFinite(pt.x)).toBe(true);
        expect(Number.isFinite(pt.y)).toBe(true);
      }
    }
  }
}

function assertUniqueSummary(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  for (const label of paramLabels) {
    expect(metricLabels).not.toContain(label);
  }
}

function mockMatchMedia(prefersReduced: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? prefersReduced : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('creative-art-lab pure engine', () => {
  const modes: readonly ArtMode[] = ['mandala', 'wave-grid', 'recursive-tiles'];

  it('produces deterministic geometry for the same seed across all 3 modes', () => {
    for (const mode of modes) {
      const params: InteractiveCanvasParams = {
        ...DEFAULT_PARAMS,
        mode,
        symmetry: 7,
        density: 28,
        jitter: 0.45,
      };
      const first = generateArtPrimitives(params, 2026, { x: 0.35, y: 0.62 }, 0.75);
      const second = generateArtPrimitives(params, 2026, { x: 0.35, y: 0.62 }, 0.75);
      expect(second).toEqual(first);
      assertAllPrimitivesFinite(first.primitives);
    }
  });

  it('produces different geometry for different seeds when jitter > 0 across all 3 modes', () => {
    for (const mode of modes) {
      const params: InteractiveCanvasParams = {
        ...DEFAULT_PARAMS,
        mode,
        symmetry: 6,
        density: 24,
        jitter: 0.5,
      };
      const sceneA = generateArtPrimitives(params, 101, { x: 0.5, y: 0.5 }, 0);
      const sceneB = generateArtPrimitives(params, 202, { x: 0.5, y: 0.5 }, 0);
      expect(sceneA.primitives).not.toEqual(sceneB.primitives);
    }
  });

  it('enforces finite coordinates, symmetry/density clamping, and primitive upper bound cap', () => {
    const extremeLow: InteractiveCanvasParams = {
      ...DEFAULT_PARAMS,
      symmetry: -10,
      density: -5,
      jitter: -2,
      strokeWeight: 0,
    };
    const extremeHigh: InteractiveCanvasParams = {
      ...DEFAULT_PARAMS,
      symmetry: 999,
      density: 999,
      jitter: 12,
      strokeWeight: 99,
    };

    for (const mode of modes) {
      const lowScene = generateArtPrimitives(
        { ...extremeLow, mode },
        Number.NaN,
        { x: Number.NaN, y: Infinity },
        Number.NaN,
      );
      const highScene = generateArtPrimitives(
        { ...extremeHigh, mode },
        999999,
        { x: 5, y: -5 },
        100,
      );
      assertAllPrimitivesFinite(lowScene.primitives);
      assertAllPrimitivesFinite(highScene.primitives);
      expect(lowScene.primitives.length).toBeLessThanOrEqual(MAX_PRIMITIVES);
      expect(highScene.primitives.length).toBeLessThanOrEqual(MAX_PRIMITIVES);
    }
  });

  it('converts HSL to RGB accurately for gray, blue (h=225), pure white, and invalid values', () => {
    // Achromatic gray (s = 0)
    expect(hslToRgb(225, 0, 50)).toEqual({ r: 128, g: 128, b: 128 });
    expect(hslToRgb(120, 0, 20)).toEqual({ r: 51, g: 51, b: 51 });

    // Pure white (l = 100)
    expect(hslToRgb(0, 0, 100)).toEqual({ r: 255, g: 255, b: 255 });
    expect(hslToRgb(225, 79, 100)).toEqual({ r: 255, g: 255, b: 255 });

    // Blue (h = 225)
    expect(hslToRgb(225, 100, 50)).toEqual({ r: 0, g: 64, b: 255 });
    expect(hslToRgb(225, 79, 49)).toEqual({ r: 26, g: 76, b: 224 });

    // Negative / wrapped hue
    expect(hslToRgb(-135, 100, 50)).toEqual({ r: 0, g: 64, b: 255 });
    expect(hslToRgb(585, 100, 50)).toEqual({ r: 0, g: 64, b: 255 });

    // Non-finite fallback
    expect(hslToRgb(Number.NaN, 50, 50)).toEqual({ r: 26, g: 75, b: 224 });
  });

  it('builds synchronized pseudocode reflecting live params, seed, pointer, loop counts, and RGB/HSL', () => {
    const params: InteractiveCanvasParams = {
      ...DEFAULT_PARAMS,
      mode: 'mandala',
      symmetry: 8,
      density: 30,
      jitter: 0.4,
      hue: 225,
      saturation: 79,
      lightness: 49,
      strokeWeight: 2.2,
    };
    const mandalaCode = buildPseudocode(params, 777, { x: 0.25, y: 0.8 }, Math.PI / 2);
    expect(mandalaCode).toContain('seed = 777');
    expect(mandalaCode).toContain('(0.25, 0.80)');
    expect(mandalaCode).toContain('θ = 90°');
    expect(mandalaCode).toContain('symmetry(8) × density(30) = 240회');
    expect(mandalaCode).toContain('hslToRgb(225, 79%, 49%)');
    expect(mandalaCode).toContain('rgb(26, 76, 224)');
    expect(mandalaCode).toContain('jitter = 0.40');
    expect(mandalaCode).toContain('stroke  = 2.2px');

    const waveCode = buildPseudocode({ ...params, mode: 'wave-grid' }, 777, { x: 0.6, y: 0.4 }, 0);
    expect(waveCode).toContain('hypot(cell.x - 0.60, cell.y - 0.40)');
    expect(waveCode).toContain('cos(8 * dir)');
    expect(waveCode).toContain('계수 = 240');

    const tileCode = buildPseudocode(
      { ...params, mode: 'recursive-tiles' },
      777,
      { x: 0.15, y: 0.9 },
      0,
    );
    expect(tileCode).toContain('subdivide(x, y, size, depth)');
    expect(tileCode).toContain('재귀 최대 깊이: 4');
    expect(tileCode).toContain('계수 240');
  });

  it('parses params safely against prototype pollution, invalid types, and out-of-range values', () => {
    expect(parseInteractiveCanvasParams(undefined)).toEqual(DEFAULT_PARAMS);
    expect(parseInteractiveCanvasParams(null)).toEqual(DEFAULT_PARAMS);
    expect(parseInteractiveCanvasParams([1, 2, 3])).toEqual(DEFAULT_PARAMS);
    expect(parseInteractiveCanvasParams('mandala')).toEqual(DEFAULT_PARAMS);

    // Inherited prototype properties must be ignored
    const inherited = Object.create({
      symmetry: 11,
      density: 44,
      mode: 'recursive-tiles',
      palette: 'ink-mono',
      hue: 210,
    });
    expect(parseInteractiveCanvasParams(inherited)).toEqual(DEFAULT_PARAMS);

    // JSON __proto__ payload must be ignored without mutating Object.prototype
    const protoPayload: unknown = JSON.parse(
      '{"__proto__":{"symmetry":12,"mode":"wave-grid"},"symmetry":9}',
    );
    const parsedProto = parseInteractiveCanvasParams(protoPayload);
    expect(parsedProto.symmetry).toBe(9);
    expect(parsedProto.mode).toBe('mandala');

    // Out-of-range clamping & palette default HSL fallback
    const clampedLow = parseInteractiveCanvasParams({
      symmetry: 0,
      density: 1,
      jitter: -5,
      hue: 10,
      saturation: -20,
      lightness: 0,
      strokeWeight: 0.1,
      mode: 'unknown',
      palette: 'invalid',
    });
    expect(clampedLow).toEqual({
      symmetry: MIN_SYMMETRY,
      density: MIN_DENSITY,
      mode: 'mandala',
      palette: 'biro-blue',
      jitter: 0,
      hue: MIN_HUE,
      saturation: MIN_SATURATION,
      lightness: MIN_LIGHTNESS,
      strokeWeight: MIN_STROKE_WEIGHT,
    });

    const clampedHigh = parseInteractiveCanvasParams({
      symmetry: 100,
      density: 200,
      jitter: 3,
      hue: 350,
      saturation: 100,
      lightness: 100,
      strokeWeight: 20,
      mode: 'wave-grid',
      palette: 'cobalt-tint',
    });
    expect(clampedHigh).toEqual({
      symmetry: MAX_SYMMETRY,
      density: MAX_DENSITY,
      mode: 'wave-grid',
      palette: 'cobalt-tint',
      jitter: 1,
      hue: MAX_HUE,
      saturation: MAX_SATURATION,
      lightness: MAX_LIGHTNESS,
      strokeWeight: MAX_STROKE_WEIGHT,
    });

    // Non-finite numbers fall back to defaults
    const nonFinite = parseInteractiveCanvasParams({
      symmetry: Number.NaN,
      density: Infinity,
      jitter: -Infinity,
      palette: 'ink-mono',
    });
    expect(nonFinite.symmetry).toBe(DEFAULT_PARAMS.symmetry);
    expect(nonFinite.density).toBe(DEFAULT_PARAMS.density);
    expect(nonFinite.jitter).toBe(DEFAULT_PARAMS.jitter);
    expect(nonFinite.palette).toBe('ink-mono');
    expect(nonFinite.saturation).toBe(0);
    expect(nonFinite.lightness).toBe(20);

    // Optional hueShift offset clamped within calm blueprint spectrum
    const shifted = parseInteractiveCanvasParams({ hueShift: -10 });
    expect(shifted.hue).toBe(215);

    // Palette never yields pure black or gradients
    const palette = buildCanvasPalette(clampedLow);
    expect(palette.ink).toBe('#111111');
    expect(palette.background).toBe('#ffffff');
    expect(computeNextSeed(42)).not.toBe(42);
  });

  it('draws primitives through a CanvasRenderingContext2D mock without using gradients', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    } as unknown as CanvasRenderingContext2D;

    for (const mode of modes) {
      const params: InteractiveCanvasParams = { ...DEFAULT_PARAMS, mode };
      const scene = generateArtPrimitives(params, 12, { x: 0.4, y: 0.6 }, 0.3);
      const tokens = buildCanvasPalette(params);
      expect(() =>
        renderSceneToContext(ctx, scene, tokens, 400, { x: 0.4, y: 0.6 }, true),
      ).not.toThrow();
    }
    expect(ctx.save).toHaveBeenCalledTimes(3);
    expect(ctx.restore).toHaveBeenCalledTimes(3);
  });
});

describe('creative-art-lab React component runtime', () => {
  it('renders cleanly under StrictMode when canvas getContext("2d") returns null', () => {
    mockMatchMedia(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container } = render(
      createElement(
        StrictMode,
        null,
        createElement(CreativeArtLab, {
          presetId: 'interactive-canvas',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="creative-art-lab"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute('data-preset-id')).toBe('interactive-canvas');
    expect(root?.getAttribute('data-seed')).toBe('42');

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    const lastSummary = onSummaryChange.mock.calls.at(-1)?.[0] as LabExperimentSummary;
    assertUniqueSummary(lastSummary);
    expect(lastSummary.seed).toBe(42);

    // Media art concept comparison table includes all 4 categories
    const table = container.querySelector('details table');
    expect(table).not.toBeNull();
    const scopedTable = within(table as HTMLElement);
    expect(scopedTable.getByText('전통 미술')).toBeInTheDocument();
    expect(scopedTable.getByText('인터랙티브 아트')).toBeInTheDocument();
    expect(scopedTable.getByText('제너레이티브 아트')).toBeInTheDocument();
    expect(scopedTable.getByText('크리에이티브 코딩')).toBeInTheDocument();
  });

  it('starts paused with explicit badge when prefers-reduced-motion: reduce is active', () => {
    mockMatchMedia(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

    render(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 0,
        seed: 7,
        onParamsChange: vi.fn(),
        onPlaybackChange: vi.fn(),
        onSummaryChange: vi.fn(),
      }),
    );

    expect(screen.getByTestId('reduced-motion-badge')).toHaveTextContent(
      '동작 줄이기 설정 감지 · 정지 상태',
    );
    const playBtn = screen.getByRole('button', { name: '애니메이션 재생' });
    expect(playBtn).toHaveAttribute('aria-pressed', 'false');
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it('supports explicit Play/Pause toggle, +1 frame stepping, and cleans up rAF on pause/unmount', () => {
    mockMatchMedia(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(123);
    const cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const onParamsChange = vi.fn();

    const { unmount } = render(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 0,
        seed: 10,
        onParamsChange,
        onPlaybackChange: vi.fn(),
        onSummaryChange: vi.fn(),
      }),
    );

    onParamsChange.mockClear();

    // Start animation
    fireEvent.click(screen.getByRole('button', { name: '애니메이션 재생' }));
    expect(screen.getByRole('button', { name: '애니메이션 정지' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Pause animation cancels rAF cleanly
    fireEvent.click(screen.getByRole('button', { name: '애니메이션 정지' }));
    expect(cafSpy).toHaveBeenCalledWith(123);

    // Step +1 frame advances phase from 0° to 10° without firing onParamsChange
    expect(screen.getByTestId('kpi-phase')).toHaveTextContent('0°');
    fireEvent.click(screen.getByRole('button', { name: '+1 프레임' }));
    expect(screen.getByTestId('kpi-phase')).toHaveTextContent('10°');
    expect(screen.getByTestId('live-pseudocode')).toHaveTextContent('θ = 10°');
    expect(onParamsChange).not.toHaveBeenCalled();

    // Re-enable animation and verify unmount cancels rAF
    fireEvent.click(screen.getByRole('button', { name: '애니메이션 재생' }));
    unmount();
    expect(cafSpy).toHaveBeenCalledTimes(2);
  });

  it('updates pointer readout via keyboard arrow keys and coordinate sliders without firing onParamsChange', () => {
    mockMatchMedia(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const onParamsChange = vi.fn();

    render(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 0,
        seed: 15,
        onParamsChange,
        onPlaybackChange: vi.fn(),
        onSummaryChange: vi.fn(),
      }),
    );

    onParamsChange.mockClear();
    const stage = screen.getByTestId('art-canvas-stage');
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('50%, 50%');

    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('55%, 50%');

    fireEvent.keyDown(stage, { key: 'ArrowDown' });
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('55%, 55%');

    // Fine step with Shift (1%)
    fireEvent.keyDown(stage, { key: 'ArrowLeft', shiftKey: true });
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('54%, 55%');
    expect(screen.getByTestId('live-pseudocode')).toHaveTextContent('(0.54, 0.55)');

    // Enter toggles pin
    fireEvent.keyDown(stage, { key: 'Enter' });
    expect(screen.getByRole('button', { name: '초점 해제' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Coordinate slider fallback
    const xSlider = screen.getByLabelText(/X 좌표/);
    fireEvent.change(xSlider, { target: { value: '80' } });
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('80%, 55%');

    // None of the pointer/keyboard interactions emit durable onParamsChange
    expect(onParamsChange).not.toHaveBeenCalled();

    // Durable parameter change DOES emit onParamsChange
    fireEvent.click(screen.getByRole('button', { name: '새 시드' }));
    expect(onParamsChange).toHaveBeenCalledTimes(1);
    const [, emittedSeed] = onParamsChange.mock.calls[0] as [Record<string, unknown>, number];
    expect(emittedSeed).not.toBe(15);
  });

  it('re-hydrates cleanly on resetSignal (Back/Forward restore & clean reset) and re-emits playback(null) and summary', () => {
    mockMatchMedia(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { rerender } = render(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 0,
        seed: 5,
        initialParams: { symmetry: 6, density: 24 },
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );

    // Mutate pointer, phase, and symmetry
    const stage = screen.getByTestId('art-canvas-stage');
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    fireEvent.keyDown(stage, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: '+1 프레임' }));
    fireEvent.change(screen.getByLabelText(/대칭 수/), { target: { value: '11' } });
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('55%, 50%');
    expect(screen.getByTestId('kpi-phase')).toHaveTextContent('10°');

    onParamsChange.mockClear();
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    // Back/Forward history restore with resetSignal = 1 and custom initialParams
    rerender(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 1,
        seed: 88,
        initialParams: {
          mode: 'wave-grid',
          symmetry: 9,
          density: 36,
          palette: 'cobalt-tint',
        },
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'wave-grid',
        symmetry: 9,
        density: 36,
        palette: 'cobalt-tint',
      }),
      88,
    );
    expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('50%, 50%');
    expect(screen.getByTestId('kpi-phase')).toHaveTextContent('0°');
    expect(screen.getByRole('button', { name: '초점 고정' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const restoredSummary = onSummaryChange.mock.calls.at(-1)?.[0] as LabExperimentSummary;
    assertUniqueSummary(restoredSummary);
    expect(restoredSummary.seed).toBe(88);

    onParamsChange.mockClear();
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    // Clean reset with resetSignal = 2 and initialParams = undefined
    rerender(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 2,
        seed: 1,
        initialParams: undefined,
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'mandala',
        symmetry: 6,
        density: 24,
        palette: 'biro-blue',
      }),
      1,
    );
    const cleanSummary = onSummaryChange.mock.calls.at(-1)?.[0] as LabExperimentSummary;
    assertUniqueSummary(cleanSummary);
  });

  it('guards PNG export gracefully when toDataURL throws and updates RGB/HSL palette readout', () => {
    mockMatchMedia(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
      throw new Error('unsupported');
    });

    render(
      createElement(CreativeArtLab, {
        presetId: 'interactive-canvas',
        presentationMode: false,
        resetSignal: 0,
        seed: 3,
        onParamsChange: vi.fn(),
        onPlaybackChange: vi.fn(),
        onSummaryChange: vi.fn(),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'PNG 저장' }));
    expect(screen.getByRole('status', { name: 'PNG 저장 결과' })).toHaveTextContent('지원하지 않습니다');

    const paletteGroup = screen.getByRole('group', { name: '팔레트 프리셋 선택' });
    fireEvent.click(within(paletteGroup).getByRole('button', { name: '모노 잉크' }));
    expect(screen.getByTestId('readout-rgb')).toHaveTextContent('rgb(51, 51, 51)');
    expect(screen.getByTestId('readout-hsl')).toHaveTextContent('hsl(220°, 0%, 20%)');
  });
});
