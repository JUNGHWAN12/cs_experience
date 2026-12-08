import { createSeededRng } from '../../lib/prng';

export const LAB_ID = 'creative-art-lab' as const;
export const LAB_TITLE = '크리에이티브 코딩 & 미디어 아트 랩';

export type CreativeArtPresetId = 'interactive-canvas';

export const PRESET_LABELS: Record<CreativeArtPresetId, string> = {
  'interactive-canvas': '인터랙티브 · 제너레이티브 크리에이티브 코딩',
};

export type ArtMode = 'mandala' | 'wave-grid' | 'recursive-tiles';
export type PaletteId = 'biro-blue' | 'ink-mono' | 'cobalt-tint';
export type InkRole = 'primary' | 'ink' | 'muted' | 'tint' | 'surface';

export interface InteractiveCanvasParams {
  symmetry: number;
  density: number;
  mode: ArtMode;
  palette: PaletteId;
  jitter: number;
  hue: number;
  saturation: number;
  lightness: number;
  strokeWeight: number;
}

export interface NormalizedPointer {
  x: number;
  y: number;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface CanvasPaletteTokens {
  background: string;
  primary: string;
  ink: string;
  muted: string;
  tint: string;
  surface: string;
  rgb: RgbColor;
  hslText: string;
  rgbText: string;
  hexText: string;
}

export interface ArtPoint {
  x: number;
  y: number;
}

export interface LinePrimitive {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: InkRole;
  lineWidth: number;
  alpha: number;
}

export interface CirclePrimitive {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  stroke: InkRole | null;
  fill: InkRole | null;
  lineWidth: number;
  alpha: number;
}

export interface ArcPrimitive {
  kind: 'arc';
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  endAngle: number;
  stroke: InkRole;
  lineWidth: number;
  alpha: number;
}

export interface PolygonPrimitive {
  kind: 'polygon';
  points: readonly ArtPoint[];
  closed: boolean;
  stroke: InkRole | null;
  fill: InkRole | null;
  lineWidth: number;
  alpha: number;
}

export type ArtPrimitive =
  | LinePrimitive
  | CirclePrimitive
  | ArcPrimitive
  | PolygonPrimitive;

export interface ArtScene {
  primitives: readonly ArtPrimitive[];
  loopCount: number;
  structureLabel: string;
  truncated: boolean;
}

export interface ArtModeOption {
  id: ArtMode;
  label: string;
  badge: string;
  conceptTag: string;
  description: string;
}

export interface PalettePresetOption {
  id: PaletteId;
  label: string;
  description: string;
  hue: number;
  saturation: number;
  lightness: number;
  background: string;
  tint: string;
  surface: string;
}

export interface MediaArtComparisonRow {
  category: string;
  corePrinciple: string;
  medium: string;
  audienceRole: string;
  outputTrait: string;
  example: string;
}

export const MIN_SYMMETRY = 2;
export const MAX_SYMMETRY = 12;
export const MIN_DENSITY = 6;
export const MAX_DENSITY = 48;
export const MIN_JITTER = 0;
export const MAX_JITTER = 1;
export const MIN_HUE = 205;
export const MAX_HUE = 232;
export const MIN_SATURATION = 0;
export const MAX_SATURATION = 80;
export const MIN_LIGHTNESS = 12;
export const MAX_LIGHTNESS = 85;
export const MIN_STROKE_WEIGHT = 0.8;
export const MAX_STROKE_WEIGHT = 3.6;

export const MAX_PRIMITIVES = 1200;
export const FRAME_STEP_RAD = Math.PI / 18; // 10 degrees per discrete frame step
export const MIN_SEED = 1;
export const MAX_SEED = 99999;

export const ART_MODE_OPTIONS: readonly ArtModeOption[] = [
  {
    id: 'mandala',
    label: '방사 대칭 만다라',
    badge: '제너레이티브',
    conceptTag: '제너레이티브 아트',
    description:
      '대칭 수(symmetry)와 반복 밀도(density), 난수 시드 규칙으로 방사형 기하 패턴을 자율 생성합니다.',
  },
  {
    id: 'wave-grid',
    label: '파동 격자',
    badge: '인터랙티브',
    conceptTag: '인터랙티브 아트',
    description:
      '각 격자 셀이 포인터(또는 방향키) 초점까지의 유클리드 거리와 위상각 θ에 실시간으로 반응합니다.',
  },
  {
    id: 'recursive-tiles',
    label: '재귀 분할 타일',
    badge: '알고리즘 코딩',
    conceptTag: '크리에이티브 코딩',
    description:
      '쿼드트리 재귀 분할과 시드 확률로 호·빗금·마름모 타일을 배치하며, 초점 근처를 더 깊게 쪼갭니다.',
  },
];

export const PALETTE_PRESETS: readonly PalettePresetOption[] = [
  {
    id: 'biro-blue',
    label: '볼펜 블루',
    description: '흰 용지 위에 선명한 코발트 블루와 흑연 잉크를 조합합니다.',
    hue: 225,
    saturation: 79,
    lightness: 49,
    background: '#ffffff',
    tint: '#e9edf7',
    surface: '#f4f4f4',
  },
  {
    id: 'ink-mono',
    label: '모노 잉크',
    description: '채도 0%의 무채색 잉크 단계로 명도와 선 밀도에 집중합니다.',
    hue: 220,
    saturation: 0,
    lightness: 20,
    background: '#ffffff',
    tint: '#f4f4f4',
    surface: '#e9edf7',
  },
  {
    id: 'cobalt-tint',
    label: '블루프린트 틴트',
    description: '연회색 제도지 위에 차분한 청회색 선과 푸른 채움을 얹습니다.',
    hue: 212,
    saturation: 62,
    lightness: 38,
    background: '#f4f4f4',
    tint: '#dbe5ff',
    surface: '#ffffff',
  },
];

export const DEFAULT_PARAMS: InteractiveCanvasParams = {
  symmetry: 6,
  density: 24,
  mode: 'mandala',
  palette: 'biro-blue',
  jitter: 0.25,
  hue: 225,
  saturation: 79,
  lightness: 49,
  strokeWeight: 1.4,
};

export const MEDIA_ART_COMPARISON_ROWS: readonly MediaArtComparisonRow[] = [
  {
    category: '전통 미술',
    corePrinciple: '작가의 수작업과 물리적 재료의 직접 표현',
    medium: '물감 · 캔버스 · 점토 · 석재',
    audienceRole: '완성된 작품을 시각적으로 감상하는 관찰자',
    outputTrait: '전시 시점에 고정된 단일 원본 작품',
    example: '유화, 수묵화, 대리석 조각, 판화',
  },
  {
    category: '인터랙티브 아트',
    corePrinciple: '센서·포인터·소리 등 외부 입력에 실시간 반응',
    medium: '디스플레이 · 카메라 · 센서 · 마이크 · 입력 장치',
    audienceRole: '움직임과 조작으로 작품 변화를 이끄는 참여자',
    outputTrait: '관객의 행동과 환경에 따라 매 순간 달라짐',
    example: '움직임 추적 프로젝션 매핑, 포인터 반응형 파동 격자',
  },
  {
    category: '제너레이티브 아트',
    corePrinciple: '사전 설계한 규칙·알고리즘·난수 시드의 자율 생성',
    medium: '알고리즘 · 난수 생성기 · 수학 함수 · 플로터',
    audienceRole: '규칙과 시드가 만들어 낸 변주와 우연성을 탐색',
    outputTrait: '같은 코드라도 시드·매개변수마다 새 변형 생성',
    example: '방사 대칭 만다라, 프랙털 패턴, 절차적 건축 텍스처',
  },
  {
    category: '크리에이티브 코딩',
    corePrinciple: '실용 기능보다 예술적·시각적 표현을 위한 프로그래밍',
    medium: 'HTML5 Canvas · p5.js · Processing · 셰이더 코드',
    audienceRole: '코드를 수정하며 실험·재창작하는 창작자 겸 탐구자',
    outputTrait: '반복문·재귀·좌표·색상 계산이 곧 시각 조형 언어가 됨',
    example: '알고리즘 포스터, 데이터 아트, 재귀 분할 타일 스케치',
  },
];

const TAU = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clampSymmetry(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.symmetry;
  }
  return Math.round(clamp(value, MIN_SYMMETRY, MAX_SYMMETRY));
}

export function clampDensity(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.density;
  }
  return Math.round(clamp(value, MIN_DENSITY, MAX_DENSITY));
}

export function clampJitter(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.jitter;
  }
  return roundTo(clamp(value, MIN_JITTER, MAX_JITTER), 2);
}

export function clampHue(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.hue;
  }
  return Math.round(clamp(value, MIN_HUE, MAX_HUE));
}

export function clampSaturation(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.saturation;
  }
  return Math.round(clamp(value, MIN_SATURATION, MAX_SATURATION));
}

export function clampLightness(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.lightness;
  }
  return Math.round(clamp(value, MIN_LIGHTNESS, MAX_LIGHTNESS));
}

export function clampStrokeWeight(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARAMS.strokeWeight;
  }
  return roundTo(clamp(value, MIN_STROKE_WEIGHT, MAX_STROKE_WEIGHT), 1);
}

export function clampPointer(pointer: NormalizedPointer): NormalizedPointer {
  const x = Number.isFinite(pointer.x) ? clamp(pointer.x, 0, 1) : 0.5;
  const y = Number.isFinite(pointer.y) ? clamp(pointer.y, 0, 1) : 0.5;
  return { x: roundTo(x, 4), y: roundTo(y, 4) };
}

export function getPalettePreset(id: PaletteId): PalettePresetOption {
  const found = PALETTE_PRESETS.find((item) => item.id === id);
  return found ?? PALETTE_PRESETS[0];
}

export function getModeOption(id: ArtMode): ArtModeOption {
  const found = ART_MODE_OPTIONS.find((item) => item.id === id);
  return found ?? ART_MODE_OPTIONS[0];
}

function isArtMode(value: unknown): value is ArtMode {
  return (
    value === 'mandala' ||
    value === 'wave-grid' ||
    value === 'recursive-tiles'
  );
}

function isPaletteId(value: unknown): value is PaletteId {
  return (
    value === 'biro-blue' ||
    value === 'ink-mono' ||
    value === 'cobalt-tint'
  );
}

function readOwnFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  if (!Object.hasOwn(record, key)) {
    return null;
  }
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

/**
 * Prototype-safe parameter parser supporting partial URL / Back-Forward state restoration.
 */
export function parseInteractiveCanvasParams(
  raw: unknown,
): InteractiveCanvasParams {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_PARAMS };
  }
  const record = raw as Record<string, unknown>;

  const rawMode = Object.hasOwn(record, 'mode') ? record.mode : undefined;
  const mode: ArtMode = isArtMode(rawMode) ? rawMode : DEFAULT_PARAMS.mode;

  const rawPalette = Object.hasOwn(record, 'palette')
    ? record.palette
    : undefined;
  const palette: PaletteId = isPaletteId(rawPalette)
    ? rawPalette
    : DEFAULT_PARAMS.palette;
  const paletteDefaults = getPalettePreset(palette);

  const rawSymmetry = readOwnFiniteNumber(record, 'symmetry');
  const rawDensity = readOwnFiniteNumber(record, 'density');
  const rawJitter = readOwnFiniteNumber(record, 'jitter');
  const rawHue = readOwnFiniteNumber(record, 'hue');
  const rawHueShift = readOwnFiniteNumber(record, 'hueShift');
  const rawSaturation = readOwnFiniteNumber(record, 'saturation');
  const rawLightness = readOwnFiniteNumber(record, 'lightness');
  const rawStrokeWeight = readOwnFiniteNumber(record, 'strokeWeight');

  const resolvedHue =
    rawHue !== null
      ? clampHue(rawHue)
      : rawHueShift !== null
        ? clampHue(paletteDefaults.hue + rawHueShift)
        : paletteDefaults.hue;

  return {
    symmetry:
      rawSymmetry !== null
        ? clampSymmetry(rawSymmetry)
        : DEFAULT_PARAMS.symmetry,
    density:
      rawDensity !== null ? clampDensity(rawDensity) : DEFAULT_PARAMS.density,
    mode,
    palette,
    jitter:
      rawJitter !== null ? clampJitter(rawJitter) : DEFAULT_PARAMS.jitter,
    hue: resolvedHue,
    saturation:
      rawSaturation !== null
        ? clampSaturation(rawSaturation)
        : paletteDefaults.saturation,
    lightness:
      rawLightness !== null
        ? clampLightness(rawLightness)
        : paletteDefaults.lightness,
    strokeWeight:
      rawStrokeWeight !== null
        ? clampStrokeWeight(rawStrokeWeight)
        : DEFAULT_PARAMS.strokeWeight,
  };
}

export function toParamsRecord(
  params: InteractiveCanvasParams,
): Record<string, unknown> {
  return {
    symmetry: params.symmetry,
    density: params.density,
    mode: params.mode,
    palette: params.palette,
    jitter: params.jitter,
    hue: params.hue,
    saturation: params.saturation,
    lightness: params.lightness,
    strokeWeight: params.strokeWeight,
  };
}

export function computeNextSeed(currentSeed: number): number {
  const safe = Number.isFinite(currentSeed) ? currentSeed >>> 0 : 1;
  const stepped = (Math.imul(safe, 1664525) + 1013904223) >>> 0;
  const candidate = (stepped % MAX_SEED) + MIN_SEED;
  if (candidate === ((safe % MAX_SEED) + MIN_SEED) || candidate === safe) {
    return (candidate % MAX_SEED) + MIN_SEED;
  }
  return candidate;
}

/**
 * Standard HSL (h in degrees, s in 0..100, l in 0..100) to sRGB (0..255).
 */
export function hslToRgb(h: number, s: number, l: number): RgbColor {
  if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l)) {
    return { r: 26, g: 75, b: 224 };
  }
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;

  if (sat === 0) {
    const channel = Math.round(light * 255);
    return { r: channel, g: channel, b: channel };
  }

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const sector = hue / 60;
  const x = c * (1 - Math.abs((sector % 2) - 1));
  const m = light - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (sector < 1) {
    rPrime = c;
    gPrime = x;
  } else if (sector < 2) {
    rPrime = x;
    gPrime = c;
  } else if (sector < 3) {
    gPrime = c;
    bPrime = x;
  } else if (sector < 4) {
    gPrime = x;
    bPrime = c;
  } else if (sector < 5) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  return {
    r: Math.round((rPrime + m) * 255),
    g: Math.round((gPrime + m) * 255),
    b: Math.round((bPrime + m) * 255),
  };
}

function toHexByte(channel: number): string {
  return Math.round(clamp(channel, 0, 255))
    .toString(16)
    .padStart(2, '0');
}

export function formatRgb(rgb: RgbColor): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

export function formatHsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)}°, ${Math.round(s)}%, ${Math.round(l)}%)`;
}

export function formatHex(rgb: RgbColor): string {
  return `#${toHexByte(rgb.r)}${toHexByte(rgb.g)}${toHexByte(rgb.b)}`;
}

export function buildCanvasPalette(
  params: InteractiveCanvasParams,
): CanvasPaletteTokens {
  const preset = getPalettePreset(params.palette);
  const h = clampHue(params.hue);
  const s = clampSaturation(params.saturation);
  const l = clampLightness(params.lightness);
  const rgb = hslToRgb(h, s, l);
  const rgbText = formatRgb(rgb);
  return {
    background: preset.background,
    primary: rgbText,
    ink: '#111111',
    muted: '#595959',
    tint: preset.tint,
    surface: preset.surface,
    rgb,
    hslText: formatHsl(h, s, l),
    rgbText,
    hexText: formatHex(rgb),
  };
}

export function resolveInkColor(
  palette: CanvasPaletteTokens,
  role: InkRole,
): string {
  switch (role) {
    case 'primary':
      return palette.primary;
    case 'ink':
      return palette.ink;
    case 'muted':
      return palette.muted;
    case 'tint':
      return palette.tint;
    case 'surface':
      return palette.surface;
  }
}

export function computeWaveGridSize(density: number): number {
  const d = clampDensity(density);
  return Math.round(6 + ((d - MIN_DENSITY) / (MAX_DENSITY - MIN_DENSITY)) * 8);
}

export function computeRecursiveMaxDepth(density: number): number {
  const d = clampDensity(density);
  if (d <= 14) {
    return 2;
  }
  if (d <= 28) {
    return 3;
  }
  return 4;
}

export function normalizePhaseDegrees(phase: number): number {
  if (!Number.isFinite(phase)) {
    return 0;
  }
  const deg = (((phase * 180) / Math.PI) % 360 + 360) % 360;
  return Math.round(deg);
}

function pushBounded(
  list: ArtPrimitive[],
  primitive: ArtPrimitive,
  flag: { truncated: boolean },
): boolean {
  if (list.length >= MAX_PRIMITIVES) {
    flag.truncated = true;
    return false;
  }
  list.push(primitive);
  return true;
}

function buildMandalaScene(
  params: InteractiveCanvasParams,
  seed: number,
  pointer: NormalizedPointer,
  phase: number,
): ArtScene {
  const rng = createSeededRng((seed >>> 0) ^ 0x1a4be0);
  const primitives: ArtPrimitive[] = [];
  const flag = { truncated: false };

  const symmetry = clampSymmetry(params.symmetry);
  const density = clampDensity(params.density);
  const jitter = clampJitter(params.jitter);
  const sw = clampStrokeWeight(params.strokeWeight);

  const dx = pointer.x - 0.5;
  const dy = pointer.y - 0.5;
  const pointerDist = Math.hypot(dx, dy);
  const pointerAngle = Math.atan2(dy, dx);

  const cx = 0.5 + dx * 0.14;
  const cy = 0.5 + dy * 0.14;
  const maxRadius = 0.39 * (1 - pointerDist * 0.16);
  const minRadius = 0.055;
  const sectorAngle = TAU / symmetry;
  const baseTwist = phase * 0.65 + dx * 1.35 + dy * 0.65;

  // Blueprint drafting guides
  pushBounded(
    primitives,
    {
      kind: 'line',
      x1: 0.06,
      y1: cy,
      x2: 0.94,
      y2: cy,
      stroke: 'muted',
      lineWidth: 0.7,
      alpha: 0.18,
    },
    flag,
  );
  pushBounded(
    primitives,
    {
      kind: 'line',
      x1: cx,
      y1: 0.06,
      x2: cx,
      y2: 0.94,
      stroke: 'muted',
      lineWidth: 0.7,
      alpha: 0.18,
    },
    flag,
  );

  for (const ratio of [0.35, 0.7, 1.04]) {
    pushBounded(
      primitives,
      {
        kind: 'circle',
        cx,
        cy,
        r: maxRadius * ratio,
        stroke: 'muted',
        fill: null,
        lineWidth: ratio > 1 ? 0.9 : 0.7,
        alpha: ratio > 1 ? 0.24 : 0.14,
      },
      flag,
    );
  }

  // Rotational symmetry axes & framing polygon
  const outerRingPoints: ArtPoint[] = [];
  for (let fold = 0; fold < symmetry; fold += 1) {
    const axisAngle = baseTwist * 0.35 + fold * sectorAngle;
    const ax = cx + Math.cos(axisAngle) * maxRadius * 1.04;
    const ay = cy + Math.sin(axisAngle) * maxRadius * 1.04;
    outerRingPoints.push({ x: ax, y: ay });
    pushBounded(
      primitives,
      {
        kind: 'line',
        x1: cx,
        y1: cy,
        x2: ax,
        y2: ay,
        stroke: 'muted',
        lineWidth: 0.65,
        alpha: 0.16,
      },
      flag,
    );
  }
  pushBounded(
    primitives,
    {
      kind: 'polygon',
      points: outerRingPoints,
      closed: true,
      stroke: 'ink',
      fill: null,
      lineWidth: sw * 0.55,
      alpha: 0.24,
    },
    flag,
  );

  // Generative core: density steps x symmetry folds
  for (let step = 0; step < density; step += 1) {
    const u = density === 1 ? 0.5 : step / (density - 1);
    const stepJitterR = (rng() - 0.5) * 0.08 * jitter;
    const stepJitterA = (rng() - 0.5) * sectorAngle * 0.42 * jitter;
    const stepJitterS = 1 + (rng() - 0.5) * 0.48 * jitter;
    const waveMod = Math.sin(u * Math.PI * 2.5 - phase * 1.4) * 0.018;

    const rBase = clamp(
      minRadius + u * (maxRadius - minRadius) + stepJitterR + waveMod,
      0.025,
      0.44,
    );
    const motifType = step % 3;
    const twistOffset =
      baseTwist +
      u * (0.9 + Math.sin(phase * 0.5) * 0.22 + pointerDist * 1.1) +
      stepJitterA;

    for (let fold = 0; fold < symmetry; fold += 1) {
      const microR = (rng() - 0.5) * 0.024 * jitter;
      const microA = (rng() - 0.5) * 0.14 * jitter;
      const angle = twistOffset + fold * sectorAngle + microA;
      const r = clamp(rBase + microR, 0.02, 0.45);
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;

      if (motifType === 0) {
        // Biro petal diamond
        const halfLen = (0.018 + (1 - u * 0.45) * 0.036) * stepJitterS;
        const halfWid =
          halfLen * clamp(0.32 + (1 / symmetry) * 1.35, 0.26, 0.58);
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const perpX = -sinA;
        const perpY = cosA;
        const tip: ArtPoint = {
          x: px + cosA * halfLen,
          y: py + sinA * halfLen,
        };
        const tail: ArtPoint = {
          x: px - cosA * halfLen,
          y: py - sinA * halfLen,
        };
        const left: ArtPoint = {
          x: px + perpX * halfWid,
          y: py + perpY * halfWid,
        };
        const right: ArtPoint = {
          x: px - perpX * halfWid,
          y: py - perpY * halfWid,
        };
        const isAccent = step % 6 === 0;
        pushBounded(
          primitives,
          {
            kind: 'polygon',
            points: [tip, left, tail, right],
            closed: true,
            stroke: isAccent ? 'primary' : 'ink',
            fill: isAccent ? 'tint' : null,
            lineWidth: sw * (isAccent ? 0.95 : 0.72),
            alpha: clamp(0.42 + (1 - u) * 0.42, 0.3, 0.9),
          },
          flag,
        );
      } else if (motifType === 1) {
        // Drafting arc sweep
        const span = sectorAngle * (0.42 + 0.34 * stepJitterS);
        const isPrimary = (step + fold) % 2 === 0;
        pushBounded(
          primitives,
          {
            kind: 'arc',
            cx,
            cy,
            r,
            startAngle: angle - span * 0.5,
            endAngle: angle + span * 0.5,
            stroke: isPrimary ? 'primary' : 'ink',
            lineWidth: sw * (isPrimary ? 1.0 : 0.65),
            alpha: clamp(0.32 + u * 0.52, 0.28, 0.88),
          },
          flag,
        );
      } else {
        // Node circle + chord ray
        const nodeR = clamp((0.0045 + (1 - u) * 0.009) * stepJitterS, 0.003, 0.02);
        const isPrimary = step % 2 === 0;
        if (step % 6 === 2) {
          const nextAngle = angle + sectorAngle * 0.5;
          const innerR = Math.max(0.02, r * 0.78);
          pushBounded(
            primitives,
            {
              kind: 'line',
              x1: px,
              y1: py,
              x2: cx + Math.cos(nextAngle) * innerR,
              y2: cy + Math.sin(nextAngle) * innerR,
              stroke: 'primary',
              lineWidth: sw * 0.55,
              alpha: 0.34,
            },
            flag,
          );
        }
        pushBounded(
          primitives,
          {
            kind: 'circle',
            cx: px,
            cy: py,
            r: nodeR,
            stroke: isPrimary ? 'primary' : 'ink',
            fill: isPrimary ? 'primary' : 'surface',
            lineWidth: sw * 0.65,
            alpha: clamp(0.48 + (1 - u * 0.4) * 0.42, 0.35, 0.94),
          },
          flag,
        );
      }
    }
  }

  // Center rosette marker + subtle pointer anchor indicator
  pushBounded(
    primitives,
    {
      kind: 'circle',
      cx,
      cy,
      r: 0.022 + Math.sin(phase) * 0.003,
      stroke: 'primary',
      fill: 'tint',
      lineWidth: sw * 1.05,
      alpha: 0.92,
    },
    flag,
  );
  pushBounded(
    primitives,
    {
      kind: 'circle',
      cx: cx + Math.cos(pointerAngle) * Math.min(0.012, pointerDist * 0.03),
      cy: cy + Math.sin(pointerAngle) * Math.min(0.012, pointerDist * 0.03),
      r: 0.006,
      stroke: null,
      fill: 'ink',
      lineWidth: 0,
      alpha: 0.9,
    },
    flag,
  );

  return {
    primitives,
    loopCount: symmetry * density,
    structureLabel: `${symmetry}중 회전 대칭 × ${density}단계`,
    truncated: flag.truncated,
  };
}

function buildWaveGridScene(
  params: InteractiveCanvasParams,
  seed: number,
  pointer: NormalizedPointer,
  phase: number,
): ArtScene {
  const rng = createSeededRng((seed >>> 0) ^ 0x4b2e91);
  const primitives: ArtPrimitive[] = [];
  const flag = { truncated: false };

  const symmetry = clampSymmetry(params.symmetry);
  const density = clampDensity(params.density);
  const jitter = clampJitter(params.jitter);
  const sw = clampStrokeWeight(params.strokeWeight);

  const gridSize = computeWaveGridSize(density);
  const pad = 0.085;
  const span = 1 - pad * 2;
  const cellStep = gridSize > 1 ? span / (gridSize - 1) : 0;
  const baseRadius = Math.min(cellStep * 0.41, 0.045);
  const waveFreq = 5 + ((density - MIN_DENSITY) / (MAX_DENSITY - MIN_DENSITY)) * 12;

  // Faint drafting frame
  pushBounded(
    primitives,
    {
      kind: 'polygon',
      points: [
        { x: pad * 0.6, y: pad * 0.6 },
        { x: 1 - pad * 0.6, y: pad * 0.6 },
        { x: 1 - pad * 0.6, y: 1 - pad * 0.6 },
        { x: pad * 0.6, y: 1 - pad * 0.6 },
      ],
      closed: true,
      stroke: 'muted',
      fill: null,
      lineWidth: 0.8,
      alpha: 0.22,
    },
    flag,
  );

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      const gx = pad + col * cellStep;
      const gy = pad + row * cellStep;
      const jitterX = (rng() - 0.5) * cellStep * 0.34 * jitter;
      const jitterY = (rng() - 0.5) * cellStep * 0.34 * jitter;
      const jitterAngle = (rng() - 0.5) * Math.PI * 0.45 * jitter;

      const cx = clamp(gx + jitterX, 0.04, 0.96);
      const cy = clamp(gy + jitterY, 0.04, 0.96);

      const dx = cx - pointer.x;
      const dy = cy - pointer.y;
      const dist = Math.hypot(dx, dy);
      const dir = Math.atan2(dy, dx);

      const angularHarmonic = Math.cos(symmetry * dir) * 0.55;
      const wave = Math.sin(dist * waveFreq - phase * 2.1 + angularHarmonic);
      const proximity = Math.exp(-dist * dist * 6.8);

      const scale = clamp(0.38 + (wave * 0.5 + 0.5) * 0.58 + proximity * 0.46, 0.28, 1.38);
      const angle = dir + wave * 0.85 + jitterAngle;
      const isClose = proximity > 0.32 || wave > 0.62;
      const useDiamond = (row + col) % 2 === 0;
      const r = baseRadius * scale;

      if (useDiamond) {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const rx = r * 0.95;
        const ry = r * (0.48 + proximity * 0.36);
        pushBounded(
          primitives,
          {
            kind: 'polygon',
            points: [
              { x: cx + cosA * rx, y: cy + sinA * rx },
              { x: cx - sinA * ry, y: cy + cosA * ry },
              { x: cx - cosA * rx, y: cy - sinA * rx },
              { x: cx + sinA * ry, y: cy - cosA * ry },
            ],
            closed: true,
            stroke: isClose ? 'primary' : 'ink',
            fill: proximity > 0.42 ? 'tint' : null,
            lineWidth: sw * (isClose ? 0.95 : 0.65),
            alpha: clamp(0.32 + proximity * 0.58 + (wave + 1) * 0.1, 0.28, 0.95),
          },
          flag,
        );
      } else {
        pushBounded(
          primitives,
          {
            kind: 'circle',
            cx,
            cy,
            r: r * 0.72,
            stroke: isClose ? 'primary' : 'muted',
            fill: proximity > 0.5 ? 'tint' : null,
            lineWidth: sw * (isClose ? 0.9 : 0.62),
            alpha: clamp(0.3 + proximity * 0.58 + (wave + 1) * 0.1, 0.26, 0.92),
          },
          flag,
        );
      }

      // Directional compass vector line reacting to pointer
      const vecLen = baseRadius * (0.55 + proximity * 0.75 + (wave * 0.5 + 0.5) * 0.25);
      const vx = Math.cos(angle) * vecLen;
      const vy = Math.sin(angle) * vecLen;
      pushBounded(
        primitives,
        {
          kind: 'line',
          x1: cx - vx * 0.45,
          y1: cy - vy * 0.45,
          x2: cx + vx * 0.75,
          y2: cy + vy * 0.75,
          stroke: proximity > 0.28 ? 'primary' : 'ink',
          lineWidth: sw * (proximity > 0.28 ? 0.95 : 0.58),
          alpha: clamp(0.36 + proximity * 0.58, 0.3, 0.94),
        },
        flag,
      );

      if (proximity > 0.46) {
        pushBounded(
          primitives,
          {
            kind: 'circle',
            cx: cx + vx * 0.75,
            cy: cy + vy * 0.75,
            r: Math.max(0.003, baseRadius * 0.14),
            stroke: null,
            fill: 'primary',
            lineWidth: 0,
            alpha: clamp(0.45 + proximity * 0.5, 0.45, 0.96),
          },
          flag,
        );
      }
    }
  }

  // Ripple rings anchored to live pointer coordinate
  for (let i = 0; i < 2; i += 1) {
    const ripplePhase = ((phase * 0.28 + i * 0.5) % 1 + 1) % 1;
    const rippleR = 0.025 + ripplePhase * 0.24;
    pushBounded(
      primitives,
      {
        kind: 'circle',
        cx: pointer.x,
        cy: pointer.y,
        r: rippleR,
        stroke: 'primary',
        fill: null,
        lineWidth: 1.0,
        alpha: clamp((1 - ripplePhase) * 0.38, 0.04, 0.38),
      },
      flag,
    );
  }

  return {
    primitives,
    loopCount: gridSize * gridSize,
    structureLabel: `${gridSize}×${gridSize} 격자 · ${symmetry}차 각조화파`,
    truncated: flag.truncated,
  };
}

function buildRecursiveTilesScene(
  params: InteractiveCanvasParams,
  seed: number,
  pointer: NormalizedPointer,
  phase: number,
): ArtScene {
  const rng = createSeededRng((seed >>> 0) ^ 0x7c3d15);
  const primitives: ArtPrimitive[] = [];
  const flag = { truncated: false };

  const symmetry = clampSymmetry(params.symmetry);
  const density = clampDensity(params.density);
  const jitter = clampJitter(params.jitter);
  const sw = clampStrokeWeight(params.strokeWeight);

  const maxDepth = computeRecursiveMaxDepth(density);
  const densityNorm = (density - MIN_DENSITY) / (MAX_DENSITY - MIN_DENSITY);
  const hatchCount = Math.round(clamp(Math.floor(symmetry / 2) + 1, 2, 5));
  const pad = 0.06;
  const rootSize = 1 - pad * 2;
  let leafCount = 0;

  function drawLeaf(x: number, y: number, size: number, depth: number): void {
    leafCount += 1;
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const dist = Math.hypot(cx - pointer.x, cy - pointer.y);
    const isNear = dist < 0.24;
    const inset = size * clamp(0.03 + rng() * 0.045 * jitter, 0.015, 0.11);
    const ix = x + inset;
    const iy = y + inset;
    const isize = Math.max(0.008, size - inset * 2);

    const pick = rng();
    const flip = rng() < 0.5;
    const patternIndex = Math.floor((pick * 4 + (symmetry % 4)) % 4);

    // Architectural tile border
    pushBounded(
      primitives,
      {
        kind: 'polygon',
        points: [
          { x, y },
          { x: x + size, y },
          { x: x + size, y: y + size },
          { x, y: y + size },
        ],
        closed: true,
        stroke: isNear ? 'primary' : 'muted',
        fill: isNear && depth >= maxDepth - 1 ? 'tint' : null,
        lineWidth: isNear ? sw * 0.72 : 0.75,
        alpha: isNear ? 0.65 : 0.34,
      },
      flag,
    );

    if (patternIndex === 0) {
      // Truchet quarter-circle dual arcs
      const r = size * 0.5;
      const role: InkRole = isNear || depth % 2 === 1 ? 'primary' : 'ink';
      if (flip) {
        pushBounded(
          primitives,
          {
            kind: 'arc',
            cx: x,
            cy: y,
            r,
            startAngle: 0,
            endAngle: Math.PI * 0.5,
            stroke: role,
            lineWidth: sw * 0.95,
            alpha: isNear ? 0.92 : 0.74,
          },
          flag,
        );
        pushBounded(
          primitives,
          {
            kind: 'arc',
            cx: x + size,
            cy: y + size,
            r,
            startAngle: Math.PI,
            endAngle: Math.PI * 1.5,
            stroke: role,
            lineWidth: sw * 0.95,
            alpha: isNear ? 0.92 : 0.74,
          },
          flag,
        );
      } else {
        pushBounded(
          primitives,
          {
            kind: 'arc',
            cx: x + size,
            cy: y,
            r,
            startAngle: Math.PI * 0.5,
            endAngle: Math.PI,
            stroke: role,
            lineWidth: sw * 0.95,
            alpha: isNear ? 0.92 : 0.74,
          },
          flag,
        );
        pushBounded(
          primitives,
          {
            kind: 'arc',
            cx: x,
            cy: y + size,
            r,
            startAngle: Math.PI * 1.5,
            endAngle: TAU,
            stroke: role,
            lineWidth: sw * 0.95,
            alpha: isNear ? 0.92 : 0.74,
          },
          flag,
        );
      }
    } else if (patternIndex === 1) {
      // Blueprint inset block + diagonal drafting hatching
      if (pick > 0.32) {
        pushBounded(
          primitives,
          {
            kind: 'polygon',
            points: [
              { x: ix, y: iy },
              { x: ix + isize, y: iy },
              { x: ix + isize, y: iy + isize },
              { x: ix, y: iy + isize },
            ],
            closed: true,
            stroke: null,
            fill: isNear ? 'tint' : 'surface',
            lineWidth: 0,
            alpha: isNear ? 0.78 : 0.65,
          },
          flag,
        );
      }
      const lines = depth >= 4 ? Math.min(2, hatchCount) : hatchCount;
      for (let i = 1; i <= lines; i += 1) {
        const t = i / (lines + 1);
        const offset = isize * t;
        pushBounded(
          primitives,
          flip
            ? {
                kind: 'line',
                x1: ix + offset,
                y1: iy,
                x2: ix,
                y2: iy + offset,
                stroke: isNear ? 'primary' : 'ink',
                lineWidth: sw * 0.58,
                alpha: 0.56,
              }
            : {
                kind: 'line',
                x1: ix + isize - offset,
                y1: iy,
                x2: ix + isize,
                y2: iy + offset,
                stroke: isNear ? 'primary' : 'ink',
                lineWidth: sw * 0.58,
                alpha: 0.56,
              },
          flag,
        );
      }
    } else if (patternIndex === 2) {
      // Target circle reacting subtly to animation phase
      const pulse = 1 + Math.sin(phase * 1.5 + depth * 1.1 + cx * 6) * 0.1;
      const rOuter = clamp(isize * 0.36 * pulse, 0.005, size * 0.46);
      pushBounded(
        primitives,
        {
          kind: 'circle',
          cx,
          cy,
          r: rOuter,
          stroke: isNear ? 'primary' : 'ink',
          fill: isNear ? 'tint' : null,
          lineWidth: sw * 0.85,
          alpha: 0.84,
        },
        flag,
      );
      if (isize > 0.05) {
        pushBounded(
          primitives,
          {
            kind: 'circle',
            cx,
            cy,
            r: rOuter * 0.34,
            stroke: null,
            fill: isNear || flip ? 'primary' : 'ink',
            lineWidth: 0,
            alpha: 0.88,
          },
          flag,
        );
      }
    } else {
      // Rotated inscribed diamond
      const waveSkew = Math.sin(phase + (cx + cy) * 5) * 0.08;
      const h = isize * (0.44 + waveSkew * 0.3);
      pushBounded(
        primitives,
        {
          kind: 'polygon',
          points: [
            { x: cx, y: cy - h },
            { x: cx + h, y: cy },
            { x: cx, y: cy + h },
            { x: cx - h, y: cy },
          ],
          closed: true,
          stroke: isNear || flip ? 'primary' : 'ink',
          fill: flip ? 'tint' : null,
          lineWidth: sw * 0.78,
          alpha: 0.8,
        },
        flag,
      );
    }
  }

  function subdivide(x: number, y: number, size: number, depth: number): void {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const dist = Math.hypot(cx - pointer.x, cy - pointer.y);
    const localProximityBoost = dist < size * 1.18 ? 0.52 : 0;
    const baseProb = 0.24 + densityNorm * 0.56 - depth * 0.14;
    const jitterNoise = (rng() - 0.5) * 0.48 * jitter;
    const roll = rng();

    const mustSplitRoot = depth === 0;
    const canSplit = depth < maxDepth && primitives.length < MAX_PRIMITIVES - 16;
    const shouldSplit =
      mustSplitRoot ||
      (canSplit && roll < clamp(baseProb + localProximityBoost + jitterNoise, 0.05, 0.96));

    if (!shouldSplit) {
      drawLeaf(x, y, size, depth);
      return;
    }

    const half = size * 0.5;
    subdivide(x, y, half, depth + 1);
    subdivide(x + half, y, half, depth + 1);
    subdivide(x, y + half, half, depth + 1);
    subdivide(x + half, y + half, half, depth + 1);
  }

  subdivide(pad, pad, rootSize, 0);

  return {
    primitives,
    loopCount: leafCount,
    structureLabel: `최대 깊이 ${maxDepth} · ${leafCount}개 분할 타일`,
    truncated: flag.truncated,
  };
}

/**
 * Pure deterministic geometry generator returning resolution-independent [0, 1] primitives.
 */
export function generateArtPrimitives(
  rawParams: InteractiveCanvasParams,
  seed: number,
  rawPointer: NormalizedPointer = { x: 0.5, y: 0.5 },
  phase = 0,
): ArtScene {
  const params = parseInteractiveCanvasParams(rawParams);
  const pointer = clampPointer(rawPointer);
  const safePhase = Number.isFinite(phase) ? phase : 0;
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;

  switch (params.mode) {
    case 'mandala':
      return buildMandalaScene(params, safeSeed, pointer, safePhase);
    case 'wave-grid':
      return buildWaveGridScene(params, safeSeed, pointer, safePhase);
    case 'recursive-tiles':
      return buildRecursiveTilesScene(params, safeSeed, pointer, safePhase);
  }
}

/**
 * Renders pure ArtPrimitives onto a Canvas 2D context without any gradient calls.
 */
export function renderSceneToContext(
  ctx: CanvasRenderingContext2D,
  scene: ArtScene,
  palette: CanvasPaletteTokens,
  cssSize: number,
  pointer: NormalizedPointer,
  pinned: boolean,
): void {
  const size = Math.max(1, cssSize);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const item of scene.primitives) {
    ctx.globalAlpha = clamp(item.alpha, 0, 1);

    if (item.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(item.x1 * size, item.y1 * size);
      ctx.lineTo(item.x2 * size, item.y2 * size);
      ctx.strokeStyle = resolveInkColor(palette, item.stroke);
      ctx.lineWidth = item.lineWidth;
      ctx.stroke();
    } else if (item.kind === 'circle') {
      const r = Math.max(0.5, item.r * size);
      ctx.beginPath();
      ctx.arc(item.cx * size, item.cy * size, r, 0, TAU);
      if (item.fill !== null) {
        ctx.fillStyle = resolveInkColor(palette, item.fill);
        ctx.fill();
      }
      if (item.stroke !== null) {
        ctx.strokeStyle = resolveInkColor(palette, item.stroke);
        ctx.lineWidth = item.lineWidth;
        ctx.stroke();
      }
    } else if (item.kind === 'arc') {
      const r = Math.max(0.5, item.r * size);
      ctx.beginPath();
      ctx.arc(item.cx * size, item.cy * size, r, item.startAngle, item.endAngle);
      ctx.strokeStyle = resolveInkColor(palette, item.stroke);
      ctx.lineWidth = item.lineWidth;
      ctx.stroke();
    } else {
      if (item.points.length < 2) {
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(item.points[0].x * size, item.points[0].y * size);
      for (let i = 1; i < item.points.length; i += 1) {
        ctx.lineTo(item.points[i].x * size, item.points[i].y * size);
      }
      if (item.closed) {
        ctx.closePath();
      }
      if (item.fill !== null) {
        ctx.fillStyle = resolveInkColor(palette, item.fill);
        ctx.fill();
      }
      if (item.stroke !== null) {
        ctx.strokeStyle = resolveInkColor(palette, item.stroke);
        ctx.lineWidth = item.lineWidth;
        ctx.stroke();
      }
    }
  }

  // Crisp drafting focal reticle at pointer coordinate
  const fx = pointer.x * size;
  const fy = pointer.y * size;
  const arm = pinned ? 9 : 6;
  ctx.globalAlpha = pinned ? 0.92 : 0.45;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = pinned ? 1.5 : 1.0;
  ctx.beginPath();
  ctx.moveTo(fx - arm, fy);
  ctx.lineTo(fx + arm, fy);
  ctx.moveTo(fx, fy - arm);
  ctx.lineTo(fx, fy + arm);
  ctx.stroke();

  if (pinned) {
    ctx.beginPath();
    ctx.arc(fx, fy, 6, 0, TAU);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Generates live synchronized pseudocode reflecting exact current parameters, seed, and pointer.
 */
export function buildPseudocode(
  rawParams: InteractiveCanvasParams,
  seed: number,
  rawPointer: NormalizedPointer = { x: 0.5, y: 0.5 },
  phase = 0,
): string {
  const params = parseInteractiveCanvasParams(rawParams);
  const pointer = clampPointer(rawPointer);
  const palette = buildCanvasPalette(params);
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const deg = normalizePhaseDegrees(phase);
  const pxText = pointer.x.toFixed(2);
  const pyText = pointer.y.toFixed(2);
  const iterTotal = params.symmetry * params.density;

  const header = [
    `// 크리에이티브 코딩 규칙 (seed = ${safeSeed})`,
    `rng     = createSeededRng(${safeSeed})`,
    `pointer = (${pxText}, ${pyText})  // θ = ${deg}°`,
    `ink     = hslToRgb(${params.hue}, ${params.saturation}%, ${params.lightness}%)  // ${palette.rgbText}`,
    `stroke  = ${params.strokeWeight.toFixed(1)}px, jitter = ${params.jitter.toFixed(2)}`,
    '',
  ];

  if (params.mode === 'mandala') {
    const sectorDeg = (360 / params.symmetry).toFixed(1);
    return [
      ...header,
      `// 총 반복 횟수: symmetry(${params.symmetry}) × density(${params.density}) = ${iterTotal}회`,
      `for step in 0 .. ${params.density - 1}:`,
      `  r = lerp(0.06, 0.39, step / ${Math.max(1, params.density - 1)}) + rand(-1, 1) * ${params.jitter.toFixed(2)}`,
      `  for fold in 0 .. ${params.symmetry - 1}:`,
      `    angle = θ(${deg}°) + fold * ${sectorDeg}° + pointerShift(${pxText}, ${pyText})`,
      `    drawMotif(step % 3, polar(center, r, angle), ink)`,
    ].join('\n');
  }

  if (params.mode === 'wave-grid') {
    const gridSize = computeWaveGridSize(params.density);
    const cellTotal = gridSize * gridSize;
    return [
      ...header,
      `// 격자 셀: ${gridSize} × ${gridSize} = ${cellTotal}개 (대칭×밀도 계수 = ${iterTotal})`,
      `for row in 0 .. ${gridSize - 1}:`,
      `  for col in 0 .. ${gridSize - 1}:`,
      `    d = hypot(cell.x - ${pxText}, cell.y - ${pyText})`,
      `    w = sin(d * freq(${params.density}) - θ(${deg}°) + cos(${params.symmetry} * dir))`,
      `    drawCell(cell, scale(w, d), rotate(dir + w), ink)`,
    ].join('\n');
  }

  const maxDepth = computeRecursiveMaxDepth(params.density);
  const hatchLines = Math.round(
    clamp(Math.floor(params.symmetry / 2) + 1, 2, 5),
  );
  return [
    ...header,
    `// 재귀 최대 깊이: ${maxDepth} (밀도 ${params.density}, 빗금 ${hatchLines}선, 계수 ${iterTotal})`,
    `function subdivide(x, y, size, depth):`,
    `  near = hypot(cx - ${pxText}, cy - ${pyText}) < size * 1.18`,
    `  if depth < ${maxDepth} and (near or rng() < bias(${params.density}, ${params.jitter.toFixed(2)})):`,
    `    repeat 4 quadrants -> subdivide(qx, qy, size / 2, depth + 1)`,
    `  else:`,
    `    drawTile(x, y, size, hatch=${hatchLines}, ink)`,
  ].join('\n');
}
