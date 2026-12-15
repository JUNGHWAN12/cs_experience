import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ART_MODE_OPTIONS,
  FRAME_STEP_RAD,
  LAB_ID,
  LAB_TITLE,
  MAX_DENSITY,
  MAX_HUE,
  MAX_JITTER,
  MAX_LIGHTNESS,
  MAX_SATURATION,
  MAX_STROKE_WEIGHT,
  MAX_SYMMETRY,
  MEDIA_ART_COMPARISON_ROWS,
  MIN_DENSITY,
  MIN_HUE,
  MIN_JITTER,
  MIN_LIGHTNESS,
  MIN_SATURATION,
  MIN_STROKE_WEIGHT,
  MIN_SYMMETRY,
  PALETTE_PRESETS,
  PRESET_LABELS,
  buildCanvasPalette,
  buildPseudocode,
  clampDensity,
  clampHue,
  clampJitter,
  clampLightness,
  clampPointer,
  clampSaturation,
  clampStrokeWeight,
  clampSymmetry,
  computeNextSeed,
  generateArtPrimitives,
  getModeOption,
  getPalettePreset,
  normalizePhaseDegrees,
  parseInteractiveCanvasParams,
  renderSceneToContext,
  toParamsRecord,
  type ArtMode,
  type CreativeArtPresetId,
  type InteractiveCanvasParams,
  type NormalizedPointer,
  type PaletteId,
} from '../engine';

interface ScopedArtState {
  scopeKey: string;
  propSeed: number;
  effectiveSeed: number;
  params: InteractiveCanvasParams;
}

interface TransientCanvasState {
  scopeKey: string;
  announcement?: string;
  pointer: NormalizedPointer;
  speed: number;
  pinned: boolean;
  phase: number;
  exportStatus: string | null;
}

interface InteractiveCanvasPresetProps extends LabRuntimeProps {
  presetId: CreativeArtPresetId;
}

const DEFAULT_CANVAS_SIZE = 440;
const ANIMATION_RAD_PER_SEC = 0.48;
const READOUT_SYNC_MS = 120;
const DRAG_THRESHOLD_PX = 10;
const TAU = Math.PI * 2;

function detectReducedMotion(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function getSafeDpr(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  const raw = window.devicePixelRatio;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  return Math.min(raw, 2);
}

function getSafeContext2D(
  canvas: HTMLCanvasElement | null,
): CanvasRenderingContext2D | null {
  if (!canvas || typeof canvas.getContext !== 'function') {
    return null;
  }
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

function normalizeRadians(rad: number): number {
  if (!Number.isFinite(rad)) {
    return 0;
  }
  return ((rad % TAU) + TAU) % TAU;
}

function buildSummary(
  params: InteractiveCanvasParams,
  effectiveSeed: number,
  basePrimitiveCount: number,
  baseLoopCount: number,
  baseStructureLabel: string,
): LabExperimentSummary {
  const modeMeta = getModeOption(params.mode);
  const paletteMeta = getPalettePreset(params.palette);
  const paletteTokens = buildCanvasPalette(params);

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['interactive-canvas'],
    seed: effectiveSeed,
    params: [
      { label: '생성 모드', value: `${modeMeta.label} (${modeMeta.badge})` },
      { label: '대칭 수 (symmetry)', value: `${params.symmetry}` },
      { label: '밀도 (density)', value: `${params.density}` },
      { label: '난수 흔들림 (jitter)', value: params.jitter.toFixed(2) },
      { label: '선 두께', value: `${params.strokeWeight.toFixed(1)}px` },
      { label: '팔레트', value: paletteMeta.label },
      { label: '주 색상 (HSL)', value: paletteTokens.hslText },
    ],
    metrics: [
      { label: '기본 도형 수', value: `${basePrimitiveCount}개` },
      { label: '반복 연산 규모', value: `${baseLoopCount}회` },
      { label: '주 색상 (RGB)', value: paletteTokens.rgbText },
      { label: '주 색상 (HEX)', value: paletteTokens.hexText },
      { label: '패턴 구조', value: baseStructureLabel },
    ],
    observationNote: `${modeMeta.label} 모드에서 시드 #${effectiveSeed}, 대칭 ${params.symmetry}, 밀도 ${params.density}, 흔들림 ${params.jitter.toFixed(2)} 규칙으로 기본 도형 ${basePrimitiveCount}개(${baseStructureLabel})를 생성했습니다. 주 색상은 ${paletteTokens.hslText} → ${paletteTokens.rgbText}입니다.`,
    reproduceUrl: '',
  };
}

export default function InteractiveCanvasPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: InteractiveCanvasPresetProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedArtState>(() => ({
    scopeKey,
    propSeed: seed,
    effectiveSeed: seed,
    params: parseInteractiveCanvasParams(initialParams),
  }));

  const [transient, setTransient] = useState<TransientCanvasState>(() => ({
    scopeKey,
    pointer: { x: 0.5, y: 0.5 },
    speed: 0,
    pinned: false,
    phase: 0,
    exportStatus: null,
  }));

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    detectReducedMotion(),
  );
  const [isAnimating, setIsAnimating] = useState<boolean>(
    () => !detectReducedMotion(),
  );
  const [canvasSize, setCanvasSize] = useState<number>(DEFAULT_CANVAS_SIZE);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const livePhaseRef = useRef<number>(0);
  const dragRef = useRef<{
    clientX: number;
    clientY: number;
    moved: boolean;
    pointerId: number;
  } | null>(null);
  const speedSampleRef = useRef<{ x: number; y: number; ts: number } | null>(
    null,
  );

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  const renderStateRef = useRef({
    params: state.params,
    effectiveSeed: state.effectiveSeed,
    pointer: transient.pointer,
    pinned: transient.pinned,
    canvasSize,
  });

  // Effect 1: Post-render ref sync ONLY (zero render-time ref mutations)
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    renderStateRef.current = {
      params: state.params,
      effectiveSeed: state.effectiveSeed,
      pointer: transient.pointer,
      pinned: transient.pinned,
      canvasSize,
    };
  }, [
    state.params,
    state.effectiveSeed,
    transient.pointer,
    transient.pinned,
    canvasSize,
  ]);

  // Effect 2: Re-hydrate cleanly on resetSignal / preset scope or external seed changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey !== scopeKey) {
        return {
          scopeKey,
          propSeed: seed,
          effectiveSeed: seed,
          params: parseInteractiveCanvasParams(nextInitial),
        };
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          propSeed: seed,
          effectiveSeed: seed,
        };
      }
      return prev;
    });
    setTransient((prev) => {
      if (prev.scopeKey === scopeKey) {
        return prev;
      }
      return {
        scopeKey,
        pointer: { x: 0.5, y: 0.5 },
        speed: 0,
        pinned: false,
        phase: 0,
        exportStatus: null,
      };
    });
  }, [scopeKey, seed]);

  // Sync imperative refs on scope reset
  useEffect(() => {
    livePhaseRef.current = 0;
    dragRef.current = null;
    speedSampleRef.current = null;
    const prefersReduced = detectReducedMotion();
    setReducedMotion(prefersReduced);
    if (prefersReduced) {
      setIsAnimating(false);
    }
  }, [scopeKey]);

  // Observe prefers-reduced-motion media query changes
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    let mql: MediaQueryList | null = null;
    try {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return undefined;
    }
    if (!mql || typeof mql.addEventListener !== 'function') {
      return undefined;
    }
    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) {
        setIsAnimating(false);
      }
    };
    mql.addEventListener('change', handleChange);
    return () => {
      mql?.removeEventListener('change', handleChange);
    };
  }, []);

  // Measure responsive square canvas container
  useEffect(() => {
    const el = stageRef.current;
    if (!el) {
      return;
    }
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const measured = Math.floor(rect.width);
      if (measured >= 120) {
        setCanvasSize(measured);
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'function') {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const isSynced = state.scopeKey === scopeKey && state.propSeed === seed;

  // Durable base scene used only for summary (keeps summary decoupled from pointer/rAF)
  const baseScene = useMemo(
    () =>
      generateArtPrimitives(
        state.params,
        state.effectiveSeed,
        { x: 0.5, y: 0.5 },
        0,
      ),
    [state.params, state.effectiveSeed],
  );

  // Live scene used for KPI primitive readout & discrete renders
  const liveScene = useMemo(
    () =>
      generateArtPrimitives(
        state.params,
        state.effectiveSeed,
        transient.pointer,
        transient.phase,
      ),
    [state.params, state.effectiveSeed, transient.pointer, transient.phase],
  );

  const paletteTokens = useMemo(
    () => buildCanvasPalette(state.params),
    [state.params],
  );

  const pseudocode = useMemo(
    () =>
      buildPseudocode(
        state.params,
        state.effectiveSeed,
        transient.pointer,
        transient.phase,
      ),
    [state.params, state.effectiveSeed, transient.pointer, transient.phase],
  );

  const summary = useMemo(
    () =>
      buildSummary(
        state.params,
        state.effectiveSeed,
        baseScene.primitives.length,
        baseScene.loopCount,
        baseScene.structureLabel,
      ),
    [
      state.params,
      state.effectiveSeed,
      baseScene.primitives.length,
      baseScene.loopCount,
      baseScene.structureLabel,
    ],
  );

  // Effect 3: Always emit onPlaybackChange(null) on mount, resetSignal, and unmount
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [isSynced, scopeKey, resetSignal]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Effect 4: Emit durable params ONLY (decoupled from pointer moves & animation frames)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toParamsRecord(state.params),
      state.effectiveSeed,
    );
  }, [isSynced, scopeKey, resetSignal, state.params, state.effectiveSeed]);

  // Effect 5: Emit experiment summary on durable state / resetSignal changes
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  // Helper to paint current frame onto DPR-scaled Canvas 2D
  const paintCanvas = useCallback(
    (
      scene: ReturnType<typeof generateArtPrimitives>,
      tokens: ReturnType<typeof buildCanvasPalette>,
      size: number,
      pointer: NormalizedPointer,
      pinned: boolean,
    ) => {
      const canvas = canvasRef.current;
      const ctx = getSafeContext2D(canvas);
      if (!canvas || !ctx) {
        return;
      }
      const dpr = getSafeDpr();
      const pixelSize = Math.max(1, Math.round(size * dpr));
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderSceneToContext(ctx, scene, tokens, size, pointer, pinned);
    },
    [],
  );

  // Paint on discrete state changes (covers paused state, slider changes, pointer/keyboard moves)
  useEffect(() => {
    paintCanvas(
      liveScene,
      paletteTokens,
      canvasSize,
      transient.pointer,
      transient.pinned,
    );
  }, [
    paintCanvas,
    liveScene,
    paletteTokens,
    canvasSize,
    transient.pointer,
    transient.pinned,
  ]);

  // Animation loop via requestAnimationFrame (strictly cleaned up on pause/unmount)
  useEffect(() => {
    if (
      !isAnimating ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      return;
    }

    let rafId = 0;
    let lastTick = performance.now();
    let lastSync = lastTick;

    const step = (now: number) => {
      const dt = Math.min(0.08, Math.max(0, (now - lastTick) / 1000));
      lastTick = now;

      const nextPhase = normalizeRadians(
        livePhaseRef.current + dt * ANIMATION_RAD_PER_SEC,
      );
      livePhaseRef.current = nextPhase;

      const current = renderStateRef.current;
      const frameScene = generateArtPrimitives(
        current.params,
        current.effectiveSeed,
        current.pointer,
        nextPhase,
      );
      const framePalette = buildCanvasPalette(current.params);
      paintCanvas(
        frameScene,
        framePalette,
        current.canvasSize,
        current.pointer,
        current.pinned,
      );

      if (now - lastSync >= READOUT_SYNC_MS) {
        lastSync = now;
        const syncedPhase = nextPhase;
        setTransient((prev) => ({ ...prev, phase: syncedPhase }));
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isAnimating, paintCanvas]);

  const updateParams = useCallback(
    (updater: (prev: InteractiveCanvasParams) => InteractiveCanvasParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return { ...prev, params: nextParams };
      });
    },
    [],
  );

  const handleSelectMode = useCallback(
    (mode: ArtMode) => {
      updateParams((prev) => (prev.mode === mode ? prev : { ...prev, mode }));
    },
    [updateParams],
  );

  const handleSelectPalette = useCallback(
    (paletteId: PaletteId) => {
      const preset = getPalettePreset(paletteId);
      updateParams((prev) => ({
        ...prev,
        palette: paletteId,
        hue: preset.hue,
        saturation: preset.saturation,
        lightness: preset.lightness,
      }));
    },
    [updateParams],
  );

  const handleToggleAnimation = useCallback(() => {
    if (isAnimating) {
      const frozen = livePhaseRef.current;
      setIsAnimating(false);
      setTransient((prev) => ({ ...prev, phase: frozen }));
    } else {
      setIsAnimating(true);
    }
  }, [isAnimating]);

  const handleStepFrame = useCallback(() => {
    setIsAnimating(false);
    const nextPhase = normalizeRadians(livePhaseRef.current + FRAME_STEP_RAD);
    livePhaseRef.current = nextPhase;
    setTransient((prev) => ({
      ...prev,
      phase: nextPhase,
      exportStatus: null,
    }));
  }, []);

  const handleNewSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
    setTransient((prev) => ({ ...prev, exportStatus: null }));
  }, []);

  const handleResetPointer = useCallback(() => {
    speedSampleRef.current = null;
    setTransient((prev) => ({
      ...prev,
      pointer: { x: 0.5, y: 0.5 },
      speed: 0,
      pinned: false,
      exportStatus: null,
    }));
  }, []);

  const handleTogglePin = useCallback(() => {
    setTransient((prev) => ({
      ...prev,
      pinned: !prev.pinned,
      speed: 0,
      exportStatus: null,
    }));
  }, []);

  const handleExportPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.toDataURL !== 'function') {
      setTransient((prev) => ({
        ...prev,
        exportStatus: '현재 환경에서는 PNG 이미지 저장을 지원하지 않습니다.',
      }));
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
        setTransient((prev) => ({
          ...prev,
          exportStatus: '캔버스 이미지를 생성할 수 없습니다.',
        }));
        return;
      }
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `creative-art-${state.params.mode}-seed-${state.effectiveSeed}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTransient((prev) => ({
        ...prev,
        exportStatus: `PNG 저장 완료: ${link.download}`,
      }));
    } catch {
      setTransient((prev) => ({
        ...prev,
        exportStatus: '현재 환경에서는 PNG 이미지 저장을 지원하지 않습니다.',
      }));
    }
  }, [state.params.mode, state.effectiveSeed]);

  const readNormalizedPointer = useCallback(
    (clientX: number, clientY: number): NormalizedPointer | null => {
      const el = stageRef.current;
      if (!el) {
        return null;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      return clampPointer({
        x: (clientX - rect.left) / rect.width,
        y: (clientY - rect.top) / rect.height,
      });
    },
    [],
  );

  const commitPointer = useCallback(
    (next: NormalizedPointer, pinnedOverride?: boolean) => {
      const now = performance.now();
      const prevSample = speedSampleRef.current;
      let nextSpeed = 0;
      if (prevSample && now > prevSample.ts) {
        const dtSec = (now - prevSample.ts) / 1000;
        const dist = Math.hypot(next.x - prevSample.x, next.y - prevSample.y);
        nextSpeed = Math.min(9.99, Math.round((dist / dtSec) * 100) / 100);
      }
      speedSampleRef.current = { x: next.x, y: next.y, ts: now };

      setTransient((prev) => ({
        ...prev,
        pointer: next,
        speed: nextSpeed,
        pinned: pinnedOverride !== undefined ? pinnedOverride : prev.pinned,
      }));
    },
    [],
  );

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const normalized = readNormalizedPointer(event.clientX, event.clientY);
      if (!normalized) {
        return;
      }
      dragRef.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        moved: false,
        pointerId: event.pointerId,
      };
      if (typeof event.currentTarget.setPointerCapture === 'function') {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore unsupported synthetic pointer capture
        }
      }
      commitPointer(normalized);
    },
    [readNormalizedPointer, commitPointer],
  );

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const normalized = readNormalizedPointer(event.clientX, event.clientY);
      if (!normalized) {
        return;
      }
      const drag = dragRef.current;
      if (drag && drag.pointerId === event.pointerId) {
        const distPx = Math.hypot(
          event.clientX - drag.clientX,
          event.clientY - drag.clientY,
        );
        if (distPx >= DRAG_THRESHOLD_PX) {
          drag.moved = true;
        }
        commitPointer(normalized);
        return;
      }
      if (!renderStateRef.current.pinned && event.pointerType !== 'touch') {
        commitPointer(normalized);
      }
    },
    [readNormalizedPointer, commitPointer],
  );

  const handlePointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (typeof event.currentTarget.releasePointerCapture === 'function') {
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore if capture was not held
        }
      }
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      if (!drag.moved) {
        const normalized = readNormalizedPointer(event.clientX, event.clientY);
        setTransient((prev) => ({
          ...prev,
          pointer: normalized ?? prev.pointer,
          pinned: !prev.pinned,
          speed: 0,
        }));
      } else {
        setTransient((prev) => ({ ...prev, speed: 0 }));
      }
    },
    [readNormalizedPointer],
  );

  const handlePointerLeave = useCallback(() => {
    speedSampleRef.current = null;
    setTransient((prev) => (prev.speed === 0 ? prev : { ...prev, speed: 0 }));
  }, []);

  const handleCanvasKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const { key, shiftKey } = event;
      const step = shiftKey ? 0.01 : 0.05;
      const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
      const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
      const toggle = key === 'Enter' || key === ' ';
      if (!dx && !dy && !toggle && key !== 'Home') {
        return;
      }

      event.preventDefault();
      setTransient((prev) => {
        const pointer = key === 'Home'
          ? { x: 0.5, y: 0.5 }
          : clampPointer({ x: prev.pointer.x + dx, y: prev.pointer.y + dy });
        const pinned = key === 'Home' ? false : toggle ? !prev.pinned : prev.pinned;
        // Each 1% slider position is one stop, including both 0% and 100%.
        const row = Math.round(pointer.y * 100) + 1;
        const col = Math.round(pointer.x * 100) + 1;
        const action = pinned ? '고정' : toggle ? '해제' : '이동';
        return {
          ...prev,
          pointer,
          pinned,
          speed: 0,
          announcement: `${row}행 ${col}열, 초점 ${action}`,
        };
      });
    },
    [],
  );

  const { params } = state;
  const activeModeMeta = getModeOption(params.mode);
  const pointerXPct = Math.round(transient.pointer.x * 100);
  const pointerYPct = Math.round(transient.pointer.y * 100);
  const phaseDeg = normalizePhaseDegrees(transient.phase);
  const iterTotal = params.symmetry * params.density;

  const bodyClass = presentationMode
    ? 'text-lg leading-relaxed text-[#595959] break-words'
    : 'text-base leading-relaxed text-[#595959] break-words';
  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[#111111]'
    : 'text-[17px] font-medium text-[#111111]';

  const rgbChannels = [
    { key: 'R', label: 'R (빨강 채널)', value: paletteTokens.rgb.r, barClass: 'bg-[#8a8a8a]' },
    { key: 'G', label: 'G (초록 채널)', value: paletteTokens.rgb.g, barClass: 'bg-[#595959]' },
    { key: 'B', label: 'B (파랑 채널)', value: paletteTokens.rgb.b, barClass: 'bg-[#1a4be0]' },
  ];

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      data-seed={state.effectiveSeed}
      aria-label="크리에이티브 코딩과 미디어 아트 체험"
      className="space-y-5"
    >
      {/* Top mode & concept header */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
              />
              {activeModeMeta.conceptTag}
            </span>
            <span
              data-testid="animation-status-badge"
              className={
                isAnimating
                  ? 'inline-flex items-center rounded-full bg-[#e9edf7] px-3 py-1 text-[13px] font-medium text-[#1a4be0]'
                  : 'inline-flex items-center rounded-full bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#595959]'
              }
            >
              {isAnimating ? '애니메이션 재생 중' : '정지 상태'}
            </span>
            {reducedMotion && (
              <span
                data-testid="reduced-motion-badge"
                className="inline-flex items-center rounded-full border border-[var(--p-line)] bg-[#dbe5ff] px-3 py-1 text-[13px] font-medium text-[#111111]"
              >
                동작 줄이기 설정 감지 · 정지 상태
              </span>
            )}
          </div>
          <span className="text-[13px] font-medium text-[#595959] tabular-nums">
            시드 #{state.effectiveSeed} · {transient.pinned ? '초점 고정됨' : '초점 추적 중'}
          </span>
        </div>

        <p className={bodyClass}>{activeModeMeta.description}</p>

        {/* 3 Generative / Interactive Modes */}
        <div
          role="group"
          aria-label="미디어 아트 생성 모드 선택"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {ART_MODE_OPTIONS.map((opt) => {
            const active = params.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectMode(opt.id)}
                className={
                  active
                    ? 'flex min-h-[44px] flex-col items-start justify-center rounded-[var(--r-btn)] bg-[#1a4be0] px-3.5 py-2.5 text-left text-[#ffffff] ring-2 ring-inset ring-[#1a4be0] transition-colors'
                    : 'flex min-h-[44px] flex-col items-start justify-center rounded-[var(--r-btn)] bg-[#f4f4f4] px-3.5 py-2.5 text-left text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors'
                }
              >
                <span className="text-[14px] font-medium">{opt.label}</span>
                <span
                  className={
                    active
                      ? 'text-[13px] text-[#dbe5ff]'
                      : 'text-[13px] text-[#595959]'
                  }
                >
                  {opt.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column studio layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Left: Canvas stage + action bar + KPIs + live pseudocode */}
        <div className="min-w-0 space-y-4">
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3 sm:p-4">
            <div
              ref={stageRef}
              data-testid="art-canvas-stage"
              role="application"
              aria-roledescription="그리기 캔버스"
              tabIndex={0}
              aria-label="인터랙티브 미디어 아트 캔버스. 한 칸은 1%입니다. 방향키로 5칸, Shift+방향키로 1칸 이동하고 Space 또는 Enter로 초점을 고정하거나 해제합니다."
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              onKeyDown={handleCanvasKeyDown}
              className="touch-canvas relative mx-auto aspect-square w-full max-w-[520px] cursor-crosshair overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] select-none"
            >
              <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="touch-canvas block h-full w-full"
              />
              <div className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-2.5 py-1 text-[13px] font-medium text-[#111111] tabular-nums">
                ({pointerXPct}%, {pointerYPct}%) · {transient.pinned ? '고정' : '이동'}
              </div>
              <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {transient.announcement}
              </span>
            </div>
            <p className="text-[13px] break-keep text-[#595959]">
              방향키로 초점 이동 · Shift+방향키로 미세 이동 · Space 또는 Enter로 고정·해제
            </p>

            {/* Canvas control buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={isAnimating}
                onClick={handleToggleAnimation}
                className={
                  isAnimating
                    ? 'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#111111] px-3.5 py-2 text-[14px] font-medium text-[#ffffff] hover:bg-[#595959] transition-colors'
                    : 'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#1a4be0] px-3.5 py-2 text-[14px] font-medium text-[#ffffff] hover:bg-[#111111] transition-colors'
                }
              >
                {isAnimating ? '애니메이션 정지' : '애니메이션 재생'}
              </button>
              <button
                type="button"
                onClick={handleStepFrame}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors"
              >
                +1 프레임
              </button>
              <button
                type="button"
                onClick={handleNewSeed}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors"
              >
                새 시드
              </button>
              <button
                type="button"
                aria-pressed={transient.pinned}
                onClick={handleTogglePin}
                className={
                  transient.pinned
                    ? 'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#e9edf7] px-3.5 py-2 text-[14px] font-medium text-[#1a4be0] ring-2 ring-inset ring-[#1a4be0] transition-colors'
                    : 'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors'
                }
              >
                {transient.pinned ? '초점 해제' : '초점 고정'}
              </button>
              <button
                type="button"
                onClick={handleResetPointer}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors"
              >
                초점 중앙 초기화
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] bg-[#ffffff] px-3.5 py-2 text-[14px] font-medium text-[#1a4be0] ring-1 ring-inset ring-[#1a4be0] hover:bg-[#e9edf7] transition-colors"
              >
                PNG 저장
              </button>
            </div>

            {transient.exportStatus !== null && (
              <p
                role="status"
                aria-label="PNG 저장 결과"
                aria-live="polite"
                aria-atomic="true"
                className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2 text-[13px] text-[#111111]"
              >
                {transient.exportStatus}
              </p>
            )}

            {/* Live KPI readout strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-2.5">
                <div className="text-[13px] text-[#595959]">도형 수</div>
                <div
                  data-testid="kpi-primitive-count"
                  className="mt-0.5 text-[16px] font-medium text-[#111111] tabular-nums"
                >
                  {liveScene.primitives.length}개
                </div>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-2.5">
                <div className="text-[13px] text-[#595959]">좌표 (px, py)</div>
                <div
                  data-testid="kpi-pointer"
                  className="mt-0.5 text-[16px] font-medium text-[#111111] tabular-nums"
                >
                  {pointerXPct}%, {pointerYPct}%
                </div>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-2.5">
                <div className="text-[13px] text-[#595959]">위상각 θ</div>
                <div
                  data-testid="kpi-phase"
                  className="mt-0.5 text-[16px] font-medium text-[#111111] tabular-nums"
                >
                  {phaseDeg}°
                </div>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-2.5">
                <div className="text-[13px] text-[#595959]">포인터 속도</div>
                <div className="mt-0.5 text-[16px] font-medium text-[#111111] tabular-nums">
                  {transient.speed.toFixed(2)}/s
                </div>
              </div>
            </div>
          </div>

          {/* Live synchronized pseudocode */}
          <div className="min-w-0 space-y-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={headingClass}>실시간 동기화 의사코드</h3>
              <span className="rounded-full border border-[var(--p-line)] bg-[#ffffff] px-2.5 py-0.5 text-[13px] font-medium text-[#1a4be0] tabular-nums">
                {params.symmetry} × {params.density} = {iterTotal}
              </span>
            </div>
            <pre
              data-testid="live-pseudocode"
              className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-3 font-mono text-[13px] leading-relaxed text-[#111111] tabular-nums"
            >
              {pseudocode}
            </pre>
            <p className="text-[13px] text-[#595959] tabular-nums">
              현재 구조: {liveScene.structureLabel}
              {liveScene.truncated ? ' (성능 보호를 위해 도형 상한 적용)' : ''}
            </p>
          </div>
        </div>

        {/* Right: Parameters, keyboard pointer sliders, RGB/HSL color controls */}
        <div className="min-w-0 space-y-4">
          {/* Generative rules */}
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
            <h3 className={headingClass}>알고리즘 규칙 매개변수</h3>

            <div className="space-y-1">
              <label
                htmlFor="art-symmetry"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>대칭 수 (symmetry)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.symmetry}
                </span>
              </label>
              <input
                id="art-symmetry"
                type="range"
                min={MIN_SYMMETRY}
                max={MAX_SYMMETRY}
                step={1}
                value={params.symmetry}
                onChange={(e) => {
                  const next = clampSymmetry(Number(e.target.value));
                  updateParams((prev) =>
                    prev.symmetry === next ? prev : { ...prev, symmetry: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-density"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>밀도 (density)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.density}
                </span>
              </label>
              <input
                id="art-density"
                type="range"
                min={MIN_DENSITY}
                max={MAX_DENSITY}
                step={1}
                value={params.density}
                onChange={(e) => {
                  const next = clampDensity(Number(e.target.value));
                  updateParams((prev) =>
                    prev.density === next ? prev : { ...prev, density: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-jitter"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>난수 흔들림 (jitter)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.jitter.toFixed(2)}
                </span>
              </label>
              <input
                id="art-jitter"
                type="range"
                min={MIN_JITTER}
                max={MAX_JITTER}
                step={0.05}
                value={params.jitter}
                onChange={(e) => {
                  const next = clampJitter(Number(e.target.value));
                  updateParams((prev) =>
                    prev.jitter === next ? prev : { ...prev, jitter: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-stroke"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>선 두께 (strokeWeight)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.strokeWeight.toFixed(1)}px
                </span>
              </label>
              <input
                id="art-stroke"
                type="range"
                min={MIN_STROKE_WEIGHT}
                max={MAX_STROKE_WEIGHT}
                step={0.2}
                value={params.strokeWeight}
                onChange={(e) => {
                  const next = clampStrokeWeight(Number(e.target.value));
                  updateParams((prev) =>
                    prev.strokeWeight === next
                      ? prev
                      : { ...prev, strokeWeight: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>
          </div>

          {/* Keyboard fallback coordinate sliders */}
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={headingClass}>초점 좌표 (키보드 · 정밀 제어)</h3>
              <span className="font-mono text-[13px] text-[#595959] tabular-nums">
                ({transient.pointer.x.toFixed(2)}, {transient.pointer.y.toFixed(2)})
              </span>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-pointer-x"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>X 좌표 (0~100%)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {pointerXPct}%
                </span>
              </label>
              <input
                id="art-pointer-x"
                type="range"
                min={0}
                max={100}
                step={1}
                value={pointerXPct}
                onChange={(e) => {
                  const nextX = Number(e.target.value) / 100;
                  setTransient((prev) => ({
                    ...prev,
                    pointer: clampPointer({ x: nextX, y: prev.pointer.y }),
                    speed: 0,
                  }));
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-pointer-y"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>Y 좌표 (0~100%)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {pointerYPct}%
                </span>
              </label>
              <input
                id="art-pointer-y"
                type="range"
                min={0}
                max={100}
                step={1}
                value={pointerYPct}
                onChange={(e) => {
                  const nextY = Number(e.target.value) / 100;
                  setTransient((prev) => ({
                    ...prev,
                    pointer: clampPointer({ x: prev.pointer.x, y: nextY }),
                    speed: 0,
                  }));
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <p className="text-[13px] leading-relaxed text-[#595959]">
              캔버스를 클릭·탭하면 초점이 고정됩니다. 키보드 포커스 상태에서
              방향키(5%), <kbd className="rounded border border-[var(--p-line)] bg-[#f4f4f4] px-1 font-mono text-[13px]">Shift</kbd>+방향키(1%),{' '}
              <kbd className="rounded border border-[var(--p-line)] bg-[#f4f4f4] px-1 font-mono text-[13px]">Enter</kbd>(고정)를 사용할 수 있습니다.
            </p>
          </div>

          {/* Pure numeric RGB/HSL color controls in calm blueprint-ink range */}
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
            <h3 className={headingClass}>RGB · HSL 색상 원리 (잉크 스펙트럼)</h3>

            <div
              role="group"
              aria-label="팔레트 프리셋 선택"
              className="grid grid-cols-3 gap-2"
            >
              {PALETTE_PRESETS.map((preset) => {
                const active = params.palette === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectPalette(preset.id)}
                    className={
                      active
                        ? 'min-h-[44px] rounded-[var(--r-btn)] bg-[#e9edf7] px-2 py-2 text-[13px] font-medium text-[#1a4be0] ring-2 ring-inset ring-[#1a4be0] transition-colors'
                        : 'min-h-[44px] rounded-[var(--r-btn)] bg-[#ffffff] px-2 py-2 text-[13px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7] transition-colors'
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Swatch & exact numeric RGB/HSL readout */}
            <div className="flex items-center gap-3 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-3">
              <div
                aria-label={`현재 주 색상 미리보기 ${paletteTokens.rgbText}`}
                className="h-12 w-12 shrink-0 rounded-[var(--r-sm)] border border-[var(--p-line)]"
                style={{ backgroundColor: paletteTokens.primary }}
              />
              <div className="min-w-0 space-y-0.5 font-mono text-[13px] text-[#111111] tabular-nums">
                <div data-testid="readout-rgb" className="truncate font-medium">
                  {paletteTokens.rgbText}
                </div>
                <div data-testid="readout-hsl" className="truncate text-[#595959]">
                  {paletteTokens.hslText} · {paletteTokens.hexText}
                </div>
              </div>
            </div>

            {/* R / G / B numeric breakdown bars (monochrome + link blue) */}
            <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-3">
              {rgbChannels.map((ch) => (
                <div key={ch.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[13px] text-[#595959] tabular-nums">
                    <span>{ch.label}</span>
                    <span className="font-mono text-[#111111]">{ch.value} / 255</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#f4f4f4]">
                    <div
                      className={`h-full ${ch.barClass}`}
                      style={{ width: `${Math.round((ch.value / 255) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-hue"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>색상 H (205°~232°)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.hue}°
                </span>
              </label>
              <input
                id="art-hue"
                type="range"
                min={MIN_HUE}
                max={MAX_HUE}
                step={1}
                value={params.hue}
                onChange={(e) => {
                  const next = clampHue(Number(e.target.value));
                  updateParams((prev) =>
                    prev.hue === next ? prev : { ...prev, hue: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-saturation"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>채도 S (0%~80%)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.saturation}%
                </span>
              </label>
              <input
                id="art-saturation"
                type="range"
                min={MIN_SATURATION}
                max={MAX_SATURATION}
                step={1}
                value={params.saturation}
                onChange={(e) => {
                  const next = clampSaturation(Number(e.target.value));
                  updateParams((prev) =>
                    prev.saturation === next
                      ? prev
                      : { ...prev, saturation: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="art-lightness"
                className="flex items-center justify-between text-[14px] font-medium text-[#111111]"
              >
                <span>명도 L (12%~85%)</span>
                <span className="font-mono text-[13px] text-[#1a4be0] tabular-nums">
                  {params.lightness}%
                </span>
              </label>
              <input
                id="art-lightness"
                type="range"
                min={MIN_LIGHTNESS}
                max={MAX_LIGHTNESS}
                step={1}
                value={params.lightness}
                onChange={(e) => {
                  const next = clampLightness(Number(e.target.value));
                  updateParams((prev) =>
                    prev.lightness === next
                      ? prev
                      : { ...prev, lightness: next },
                  );
                }}
                className="min-h-[44px] w-full accent-[#1a4be0]"
              />
            </div>

            <p className="text-[13px] leading-relaxed text-[#595959]">
              HSL(색상·채도·명도) 값을 조절하면 <code className="font-mono">hslToRgb()</code>{' '}
              공식이 즉시 R·G·B(0~255) 빛의 삼원색 수치로 변환합니다. 채도 S=0%에서는
              R=G=B인 무채색 회색이 됩니다.
            </p>
          </div>
        </div>
      </div>

      {/* Collapsible concept comparison card: 미디어 아트의 개념 */}
      <details className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff]">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[15px] font-medium text-[#111111] hover:bg-[#f4f4f4] transition-colors">
          <span>
            개념 정리: 미디어 아트의 개념 (전통 미술 · 인터랙티브 · 제너레이티브 · 크리에이티브 코딩 비교)
          </span>
          <span
            aria-hidden="true"
            className="shrink-0 text-[13px] font-medium text-[#1a4be0]"
          >
            펼치기 / 접기
          </span>
        </summary>
        <div className="space-y-3 border-t border-[var(--p-line)] p-4">
          <p className={bodyClass}>
            미디어 아트는 디지털 기술·센서·소프트웨어 코드를 예술 표현의 매체로
            확장한 영역입니다. 아래 표에서 전통 미술과 세 가지 대표 소프트웨어
            예술 개념의 차이를 비교해 보세요.
          </p>
          <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
            <table className="w-full min-w-[620px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-[13px] font-medium text-[#111111]">
                  <th scope="col" className="px-3 py-2.5">구분</th>
                  <th scope="col" className="px-3 py-2.5">핵심 원리</th>
                  <th scope="col" className="px-3 py-2.5">매체 · 도구</th>
                  <th scope="col" className="px-3 py-2.5">관객의 역할</th>
                  <th scope="col" className="px-3 py-2.5">결과물 특징</th>
                  <th scope="col" className="px-3 py-2.5">대표 예시</th>
                </tr>
              </thead>
              <tbody>
                {MEDIA_ART_COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.category}
                    className="border-b border-[var(--p-line)] last:border-b-0 odd:bg-[#ffffff] even:bg-[#f4f4f4]"
                  >
                    <th
                      scope="row"
                      className="px-3 py-2.5 font-medium whitespace-nowrap text-[#111111]"
                    >
                      {row.category}
                    </th>
                    <td className="px-3 py-2.5 text-[#111111]">{row.corePrinciple}</td>
                    <td className="px-3 py-2.5 text-[#595959]">{row.medium}</td>
                    <td className="px-3 py-2.5 text-[#111111]">{row.audienceRole}</td>
                    <td className="px-3 py-2.5 text-[#595959]">{row.outputTrait}</td>
                    <td className="px-3 py-2.5 text-[#595959]">{row.example}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  );
}
