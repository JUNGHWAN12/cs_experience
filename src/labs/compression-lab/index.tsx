import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../types';
import {
  buildHuffman,
  calcImageBytes,
  clampNumber,
  createPixelPattern,
  huffmanDecode,
  inspectTextBits,
  quantizePixelGrid,
  rleDecode,
  rleEncode,
  sampleAudioWave,
  type HuffmanNode,
  type PixelPatternId,
} from './engine';

interface LosslessParams {
  text: string;
}

interface LossyParams {
  bitsPerChannel: number;
  sampleRateHz: number;
  audioBitDepth: number;
}

interface DigitalBitsParams {
  text: string;
  width: number;
  height: number;
  colorDepthBits: number;
}

const DEFAULT_LOSSLESS_PARAMS: LosslessParams = {
  text: 'ABRACADABRA',
};

const DEFAULT_LOSSY_PARAMS: LossyParams = {
  bitsPerChannel: 3,
  sampleRateHz: 16,
  audioBitDepth: 4,
};

const DEFAULT_DIGITAL_BITS_PARAMS: DigitalBitsParams = {
  text: '정보 AI',
  width: 640,
  height: 480,
  colorDepthBits: 24,
};

const LOSSLESS_SAMPLES: readonly { label: string; text: string }[] = [
  { label: 'ABRACADABRA', text: 'ABRACADABRA' },
  { label: '반복 많음 (AAAAABBBCC)', text: 'AAAAABBBCC' },
  { label: '반복 없음 (ABCDEFGH)', text: 'ABCDEFGH' },
  { label: '한글 (정보과학정보)', text: '정보과학정보' },
  { label: '단일 문자 (AAAAA)', text: 'AAAAA' },
];

const PIXEL_PATTERNS: readonly { id: PixelPatternId; label: string }[] = [
  { id: 'gradient', label: '그라데이션' },
  { id: 'smiley', label: '스마일' },
  { id: 'stripes', label: '가로 줄무늬' },
  { id: 'circle', label: '원형 명암' },
];

const BRUSH_SHADES: readonly { value: number; label: string }[] = [
  { value: 0, label: '검정 (0)' },
  { value: 96, label: '진회색 (96)' },
  { value: 180, label: '연회색 (180)' },
  { value: 255, label: '흰색 (255)' },
];

const RESOLUTION_PRESETS: readonly {
  label: string;
  width: number;
  height: number;
}[] = [
  { label: '320×240', width: 320, height: 240 },
  { label: '640×480', width: 640, height: 480 },
  { label: '1280×720 (HD)', width: 1280, height: 720 },
  { label: '1920×1080 (FHD)', width: 1920, height: 1080 },
];

const COLOR_DEPTH_OPTIONS: readonly { bits: number; label: string }[] = [
  { bits: 1, label: '1-bit (흑백 2색)' },
  { bits: 8, label: '8-bit (회색조/256색)' },
  { bits: 16, label: '16-bit (하이컬러)' },
  { bits: 24, label: '24-bit (트루컬러 RGB)' },
  { bits: 32, label: '32-bit (RGBA)' },
];

const DIGITAL_TEXT_SAMPLES: readonly string[] = [
  '정보 AI',
  'Hello',
  '가나다라',
  'CS 2026',
];

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseLosslessParams(
  raw: Record<string, unknown> | undefined,
): LosslessParams {
  if (!raw || typeof raw.text !== 'string') {
    return { ...DEFAULT_LOSSLESS_PARAMS };
  }
  return {
    text: raw.text.slice(0, 48),
  };
}

function parseLossyParams(
  raw: Record<string, unknown> | undefined,
): LossyParams {
  if (!raw) {
    return { ...DEFAULT_LOSSY_PARAMS };
  }
  return {
    bitsPerChannel:
      isFiniteInt(raw.bitsPerChannel) && raw.bitsPerChannel > 0
        ? Math.round(clampNumber(raw.bitsPerChannel, 1, 8))
        : DEFAULT_LOSSY_PARAMS.bitsPerChannel,
    sampleRateHz:
      isFiniteInt(raw.sampleRateHz) && raw.sampleRateHz > 0
        ? Math.round(clampNumber(raw.sampleRateHz, 4, 48))
        : DEFAULT_LOSSY_PARAMS.sampleRateHz,
    audioBitDepth:
      isFiniteInt(raw.audioBitDepth) && raw.audioBitDepth > 0
        ? Math.round(clampNumber(raw.audioBitDepth, 1, 8))
        : DEFAULT_LOSSY_PARAMS.audioBitDepth,
  };
}

function parseDigitalBitsParams(
  raw: Record<string, unknown> | undefined,
): DigitalBitsParams {
  if (!raw) {
    return { ...DEFAULT_DIGITAL_BITS_PARAMS };
  }
  const validDepths = new Set([1, 8, 16, 24, 32]);
  const parsedDepth = isFiniteInt(raw.colorDepthBits)
    ? Math.round(raw.colorDepthBits)
    : DEFAULT_DIGITAL_BITS_PARAMS.colorDepthBits;

  return {
    text:
      typeof raw.text === 'string'
        ? raw.text.slice(0, 32)
        : DEFAULT_DIGITAL_BITS_PARAMS.text,
    width:
      isFiniteInt(raw.width) && raw.width > 0
        ? Math.round(clampNumber(raw.width, 16, 3840))
        : DEFAULT_DIGITAL_BITS_PARAMS.width,
    height:
      isFiniteInt(raw.height) && raw.height > 0
        ? Math.round(clampNumber(raw.height, 16, 2160))
        : DEFAULT_DIGITAL_BITS_PARAMS.height,
    colorDepthBits: validDepths.has(parsedDepth)
      ? parsedDepth
      : DEFAULT_DIGITAL_BITS_PARAMS.colorDepthBits,
  };
}

function toDisplayShadeRgb(value: number): string {
  const shade = Math.round(17 + (clampNumber(value, 0, 255) / 255) * (255 - 17));
  return `rgb(${shade}, ${shade}, ${shade})`;
}

interface PositionedNode {
  id: string;
  char: string | null;
  freq: number;
  x: number;
  y: number;
  leftX?: number;
  leftY?: number;
  rightX?: number;
  rightY?: number;
}

function layoutHuffmanTree(tree: HuffmanNode | null): {
  nodes: PositionedNode[];
  width: number;
  height: number;
} {
  if (!tree) {
    return { nodes: [], width: 520, height: 180 };
  }

  let maxDepth = 0;
  let leafCount = 0;
  const measure = (node: HuffmanNode, depth: number) => {
    maxDepth = Math.max(maxDepth, depth);
    if (node.left === null && node.right === null) {
      leafCount += 1;
      return;
    }
    if (node.left) {
      measure(node.left, depth + 1);
    }
    if (node.right) {
      measure(node.right, depth + 1);
    }
  };
  measure(tree, 0);

  const width = Math.max(520, leafCount * 68);
  const levelHeight = 58;
  const topPad = 32;
  const height = Math.max(180, topPad + (maxDepth + 1) * levelHeight);

  let nextLeafIndex = 0;
  const nodes: PositionedNode[] = [];

  const place = (
    node: HuffmanNode,
    depth: number,
  ): { x: number; y: number } => {
    const y = topPad + depth * levelHeight;
    if (node.left === null && node.right === null) {
      const stepX = width / (leafCount + 1);
      const x = stepX * (nextLeafIndex + 1);
      nextLeafIndex += 1;
      nodes.push({
        id: node.id,
        char: node.char,
        freq: node.freq,
        x,
        y,
      });
      return { x, y };
    }

    const leftPos = node.left ? place(node.left, depth + 1) : undefined;
    const rightPos = node.right ? place(node.right, depth + 1) : undefined;
    const x =
      leftPos && rightPos
        ? (leftPos.x + rightPos.x) / 2
        : (leftPos?.x ?? rightPos?.x ?? width / 2);

    nodes.push({
      id: node.id,
      char: node.char,
      freq: node.freq,
      x,
      y,
      leftX: leftPos?.x,
      leftY: leftPos?.y,
      rightX: rightPos?.x,
      rightY: rightPos?.y,
    });
    return { x, y };
  };

  place(tree, 0);
  return { nodes, width, height };
}

type ActivePresetId =
  | 'lossless-rle-huffman'
  | 'lossless-vs-lossy'
  | 'digital-bits';

function resolvePresetId(presetId: string): ActivePresetId {
  if (presetId === 'lossless-vs-lossy') {
    return 'lossless-vs-lossy';
  }
  if (presetId === 'digital-bits') {
    return 'digital-bits';
  }
  return 'lossless-rle-huffman';
}

interface ScopedState<T> {
  scopeKey: string;
  params: T;
}

export default function CompressionLab({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const activePreset = resolvePresetId(presetId);
  const currentScopeKey = `${activePreset}:${resetSignal}`;

  const [losslessState, setLosslessState] = useState<
    ScopedState<LosslessParams>
  >(() => ({
    scopeKey: currentScopeKey,
    params: parseLosslessParams(initialParams),
  }));

  const [lossyState, setLossyState] = useState<ScopedState<LossyParams>>(
    () => ({
      scopeKey: currentScopeKey,
      params: parseLossyParams(initialParams),
    }),
  );

  const [digitalState, setDigitalState] = useState<
    ScopedState<DigitalBitsParams>
  >(() => ({
    scopeKey: currentScopeKey,
    params: parseDigitalBitsParams(initialParams),
  }));

  const [pixelGrid, setPixelGrid] = useState<number[][]>(() =>
    createPixelPattern('gradient'),
  );
  const [patternId, setPatternId] = useState<PixelPatternId>('gradient');
  const [brushShade, setBrushShade] = useState<number>(0);

  const callbacksRef = useRef({
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });
  const initialParamsRef = useRef(initialParams);

  useEffect(() => {
    callbacksRef.current = {
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
    initialParamsRef.current = initialParams;
  });

  useEffect(() => {
    callbacksRef.current.onPlaybackChange?.(null);

    if (activePreset === 'lossless-vs-lossy') {
      setLossyState((prev) => {
        if (prev.scopeKey === currentScopeKey) {
          return prev;
        }
        return {
          scopeKey: currentScopeKey,
          params: parseLossyParams(initialParamsRef.current),
        };
      });
      setPatternId('gradient');
      setPixelGrid(createPixelPattern('gradient'));
    } else if (activePreset === 'digital-bits') {
      setDigitalState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              params: parseDigitalBitsParams(initialParamsRef.current),
            },
      );
    } else {
      setLosslessState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              params: parseLosslessParams(initialParamsRef.current),
            },
      );
    }
  }, [activePreset, currentScopeKey]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const losslessParams = losslessState.params;
  const lossyParams = lossyState.params;
  const digitalParams = digitalState.params;

  const rleResult = useMemo(
    () => rleEncode(losslessParams.text),
    [losslessParams.text],
  );
  const huffmanResult = useMemo(
    () => buildHuffman(losslessParams.text),
    [losslessParams.text],
  );
  const quantResult = useMemo(
    () => quantizePixelGrid(pixelGrid, lossyParams.bitsPerChannel),
    [pixelGrid, lossyParams.bitsPerChannel],
  );
  const audioResult = useMemo(
    () =>
      sampleAudioWave(
        lossyParams.sampleRateHz,
        lossyParams.audioBitDepth,
        1,
        1.5,
      ),
    [lossyParams.sampleRateHz, lossyParams.audioBitDepth],
  );
  const textBitsResult = useMemo(
    () => inspectTextBits(digitalParams.text),
    [digitalParams.text],
  );
  const imageBytesResult = useMemo(
    () =>
      calcImageBytes(
        digitalParams.width,
        digitalParams.height,
        digitalParams.colorDepthBits,
      ),
    [digitalParams.width, digitalParams.height, digitalParams.colorDepthBits],
  );

  useEffect(() => {
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;

    if (activePreset === 'lossless-vs-lossy') {
      if (lossyState.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams({ ...lossyParams }, seed);
      const summary: LabExperimentSummary = {
        labTitle: '디지털 표현 & 데이터 압축 랩',
        presetLabel: '무손실 대 손실 (양자화 · 소리 파형)',
        seed,
        params: [
          {
            label: '색 양자화 깊이',
            value: `${lossyParams.bitsPerChannel} bit (${quantResult.levels}단계)`,
          },
          {
            label: '소리 표본화·양자화',
            value: `${lossyParams.sampleRateHz} Hz · ${lossyParams.audioBitDepth} bit (${audioResult.levels}단계)`,
          },
        ],
        metrics: [
          {
            label: '무손실 RLE 크기 (8×8)',
            value: `${quantResult.rleBits} bits (MSE 0)`,
          },
          {
            label: '손실 색 양자화 크기 (8×8)',
            value: `${quantResult.quantizedBits} bits / ${quantResult.originalBits} bits`,
          },
          {
            label: '이미지 양자화 오차 (MSE)',
            value: `${quantResult.mse}`,
          },
          {
            label: '소리 비트율 · 오차',
            value: `${audioResult.totalBits} bps · MSE ${audioResult.mse.toFixed(4)}`,
          },
        ],
        observationNote: `무손실 압축(RLE·허프만)은 원본을 100% 복원(MSE 0)하는 반면, 손실 압축(색 양자화 ${lossyParams.bitsPerChannel}bit, 소리 ${lossyParams.sampleRateHz}Hz/${lossyParams.audioBitDepth}bit)은 일부 정밀도를 버려 용량을 줄입니다.`,
        reproduceUrl: '',
      };
      emitSummary(summary);
      return;
    }

    if (activePreset === 'digital-bits') {
      if (digitalState.scopeKey !== currentScopeKey) {
        return;
      }
      emitParams({ ...digitalParams }, seed);
      const summary: LabExperimentSummary = {
        labTitle: '디지털 표현 & 데이터 압축 랩',
        presetLabel: '디지털 표현 (비트 · 문자 · 이미지 용량)',
        seed,
        params: [
          { label: 'UTF-8 문자열', value: digitalParams.text || '(빈 문자열)' },
          {
            label: '이미지 규격',
            value: `${digitalParams.width} × ${digitalParams.height} · ${digitalParams.colorDepthBits} bit`,
          },
        ],
        metrics: [
          {
            label: '문자 저장 크기',
            value: `${textBitsResult.totalBytes} Bytes (${textBitsResult.totalBits} bits)`,
          },
          {
            label: '비압축 이미지 용량',
            value: `${imageBytesResult.bytes.toLocaleString('ko-KR')} Bytes (${imageBytesResult.kilobytes} KB)`,
          },
          {
            label: '이미지 총 비트 수',
            value: `${imageBytesResult.bits.toLocaleString('ko-KR')} bits`,
          },
        ],
        observationNote: `UTF-8은 영문을 1바이트(8비트), 한글을 3바이트(24비트)로 부호화하며, 비압축 이미지 용량은 가로 × 세로 × 색 깊이에 비례합니다.`,
        reproduceUrl: '',
      };
      emitSummary(summary);
      return;
    }

    if (losslessState.scopeKey !== currentScopeKey) {
      return;
    }
    emitParams({ ...losslessParams }, seed);
    const summary: LabExperimentSummary = {
      labTitle: '디지털 표현 & 데이터 압축 랩',
      presetLabel: '무손실 압축 (RLE · 허프만 트리)',
      seed,
      params: [
        { label: '입력 문자열', value: losslessParams.text || '(빈 문자열)' },
      ],
      metrics: [
        {
          label: '원본 크기 (UTF-8)',
          value: `${rleResult.originalBits} bits (${rleResult.originalChars}자)`,
        },
        {
          label: 'RLE 압축 크기',
          value: `${rleResult.compressedBits} bits (${rleResult.ratioPercent}%)`,
        },
        {
          label: '허프만 압축 크기',
          value: `${huffmanResult.huffmanBits} bits (${huffmanResult.ratioPercent}%)`,
        },
      ],
      observationNote:
        rleResult.compressedBits > rleResult.originalBits
          ? '연속 반복이 적은 문자열에서는 RLE 부호화 크기가 원본보다 커질 수 있지만, 허프만 부호화는 출현 빈도가 높은 문자에 더 짧은 비트를 배정합니다.'
          : 'RLE와 허프만 부호화는 모두 복호화 시 원본 문자열을 오차 없이 100% 되돌리는 무손실 압축 기법입니다.',
      reproduceUrl: '',
    };
    emitSummary(summary);
  }, [
    activePreset,
    currentScopeKey,
    seed,
    losslessState.scopeKey,
    lossyState.scopeKey,
    digitalState.scopeKey,
    losslessParams,
    lossyParams,
    digitalParams,
    rleResult,
    huffmanResult,
    quantResult,
    audioResult,
    textBitsResult,
    imageBytesResult,
  ]);

  if (activePreset === 'lossless-vs-lossy') {
    return (
      <LosslessVsLossyStage
        params={lossyParams}
        pixelGrid={pixelGrid}
        patternId={patternId}
        brushShade={brushShade}
        quantResult={quantResult}
        audioResult={audioResult}
        presentationMode={presentationMode}
        onUpdateParams={(updater) =>
          setLossyState((prev) => ({
            scopeKey: prev.scopeKey,
            params: updater(prev.params),
          }))
        }
        onSelectPattern={(nextId) => {
          setPatternId(nextId);
          setPixelGrid(createPixelPattern(nextId));
        }}
        onSelectBrush={setBrushShade}
        onPaintCell={(row, col, shade) =>
          setPixelGrid((prev) =>
            prev.map((r, rIdx) =>
              rIdx === row
                ? r.map((cell, cIdx) => (cIdx === col ? shade : cell))
                : r,
            ),
          )
        }
      />
    );
  }

  if (activePreset === 'digital-bits') {
    return (
      <DigitalBitsStage
        params={digitalParams}
        textBitsResult={textBitsResult}
        imageBytesResult={imageBytesResult}
        presentationMode={presentationMode}
        onUpdateParams={(updater) =>
          setDigitalState((prev) => ({
            scopeKey: prev.scopeKey,
            params: updater(prev.params),
          }))
        }
      />
    );
  }

  return (
    <LosslessRleHuffmanStage
      params={losslessParams}
      rleResult={rleResult}
      huffmanResult={huffmanResult}
      presentationMode={presentationMode}
      onUpdateText={(nextText) =>
        setLosslessState((prev) => ({
          scopeKey: prev.scopeKey,
          params: { text: nextText.slice(0, 48) },
        }))
      }
    />
  );
}

interface LosslessStageProps {
  params: LosslessParams;
  rleResult: ReturnType<typeof rleEncode>;
  huffmanResult: ReturnType<typeof buildHuffman>;
  presentationMode: boolean;
  onUpdateText: (text: string) => void;
}

function LosslessRleHuffmanStage({
  params,
  rleResult,
  huffmanResult,
  presentationMode,
  onUpdateText,
}: LosslessStageProps) {
  const treeLayout = useMemo(
    () => layoutHuffmanTree(huffmanResult.tree),
    [huffmanResult.tree],
  );
  const rleRestored = useMemo(
    () => rleDecode(rleResult.runs),
    [rleResult.runs],
  );
  const huffmanRestored = useMemo(
    () => huffmanDecode(huffmanResult.encodedBits, huffmanResult.tree),
    [huffmanResult.encodedBits, huffmanResult.tree],
  );

  const maxBits = Math.max(
    1,
    rleResult.originalBits,
    rleResult.compressedBits,
    huffmanResult.huffmanBits,
  );
  const rleExpanded = rleResult.compressedBits > rleResult.originalBits;

  return (
    <section
      data-lab-id="compression-lab"
      data-preset-id="lossless-rle-huffman"
      aria-label="무손실 압축 RLE 및 허프만 트리 시뮬레이터"
      className="space-y-5"
    >
      {/* Input & Preset Chips */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="compression-text-input"
            className="text-base font-medium text-[var(--p-ink)]"
          >
            압축할 문자열 입력 (최대 48자)
          </label>
          <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
            {rleResult.originalChars}자 · 원본 UTF-8 {rleResult.originalBits} bits
          </span>
        </div>

        <input
          id="compression-text-input"
          aria-label="압축할 문자열 입력"
          type="text"
          value={params.text}
          maxLength={48}
          onChange={(event) => onUpdateText(event.target.value)}
          placeholder="예: ABRACADABRA"
          className="min-h-[44px] w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 font-mono text-base text-[var(--p-ink)]"
        />

        <div
          role="group"
          aria-label="예제 문자열 선택"
          className="flex flex-wrap gap-2"
        >
          {LOSSLESS_SAMPLES.map((sample) => {
            const active = params.text === sample.text;
            return (
              <button
                key={sample.text}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateText(sample.text)}
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                  active
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
                ].join(' ')}
              >
                {sample.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bit Comparison Bars */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[var(--p-ink)]'
                : 'text-[16px] font-medium text-[var(--p-ink)]'
            }
          >
            고정 길이(UTF-8) 대 RLE 대 허프만 비트 비교
          </h2>
          <span className="text-[13px] text-[var(--p-muted)]">
            복원 검증: RLE {rleRestored === params.text ? '일치' : '불일치'} ·
            허프만 {huffmanRestored === params.text ? '일치' : '불일치'}
          </span>
        </div>

        <div className="space-y-2.5">
          <ComparisonBarRow
            label="고정 길이 (UTF-8)"
            bits={rleResult.originalBits}
            maxBits={maxBits}
            note="100.0%"
            tone="muted"
          />
          <ComparisonBarRow
            label="RLE (런 길이)"
            bits={rleResult.compressedBits}
            maxBits={maxBits}
            note={
              rleExpanded
                ? `${rleResult.ratioPercent}% (확장됨)`
                : `${rleResult.ratioPercent}%`
            }
            tone={rleExpanded ? 'ink' : 'accent'}
          />
          <ComparisonBarRow
            label="허프만 부호화"
            bits={huffmanResult.huffmanBits}
            maxBits={maxBits}
            note={`${huffmanResult.ratioPercent}%`}
            tone="accent"
          />
        </div>
      </div>

      {/* RLE + Huffman Table Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              RLE 런 길이 분해
            </h3>
            <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
              {rleResult.runs.length}개 런
            </span>
          </div>

          {rleResult.runs.length === 0 ? (
            <p className="text-base text-[var(--p-muted)]">
              문자열을 입력하면 연속 반복 구간이 표시됩니다.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {rleResult.runs.map((run, idx) => (
                  <span
                    key={`${run.char}-${idx}`}
                    className="tabular-nums inline-flex items-center gap-1 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 font-mono text-[14px] text-[var(--p-ink)]"
                  >
                    <strong className="font-semibold text-[var(--p-accent)]">
                      {run.char === ' ' ? '␣' : run.char}
                    </strong>
                    <span>×{run.count}</span>
                  </span>
                ))}
              </div>
              <p className="font-mono text-[13px] text-[var(--p-muted)] break-all">
                부호화 문자열:{' '}
                <span className="text-[var(--p-ink)]">
                  {rleResult.encodedText}
                </span>
              </p>
              {rleExpanded && (
                <p
                  role="note"
                  className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2 text-[14px] text-[var(--p-ink)]"
                >
                  연속 반복이 적어 횟수 숫자까지 저장하느라 원본(
                  {rleResult.originalBits} bits)보다 RLE 크기(
                  {rleResult.compressedBits} bits)가 커졌습니다.
                </p>
              )}
            </>
          )}
        </div>

        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              허프만 빈도 및 접두어 없는 코드
            </h3>
            <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
              {huffmanResult.frequencies.length}종 문자
            </span>
          </div>

          {huffmanResult.frequencies.length === 0 ? (
            <p className="text-base text-[var(--p-muted)]">
              빈 문자는 트리를 생성하지 않습니다.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] text-[var(--p-muted)]">
                    <th className="py-1.5 pr-3 font-medium">문자</th>
                    <th className="py-1.5 pr-3 font-medium">빈도</th>
                    <th className="py-1.5 pr-3 font-medium">허프만 코드</th>
                    <th className="py-1.5 font-medium">비트 길이</th>
                  </tr>
                </thead>
                <tbody>
                  {huffmanResult.frequencies.map((entry) => (
                    <tr
                      key={entry.char}
                      className="border-b border-[var(--p-line)] last:border-b-0"
                    >
                      <td className="py-1.5 pr-3 font-mono font-medium text-[var(--p-ink)]">
                        {entry.char === ' ' ? '␣(공백)' : entry.char}
                      </td>
                      <td className="tabular-nums py-1.5 pr-3 text-[var(--p-ink)]">
                        {entry.freq}
                      </td>
                      <td className="tabular-nums py-1.5 pr-3 font-mono font-medium text-[var(--p-accent)]">
                        {entry.code}
                      </td>
                      <td className="tabular-nums py-1.5 text-[var(--p-muted)]">
                        {entry.code.length} bit
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {huffmanResult.encodedBits.length > 0 && (
            <p className="font-mono text-[13px] text-[var(--p-muted)] break-all">
              압축 비트열 ({huffmanResult.huffmanBits} bits):{' '}
              <span className="text-[var(--p-ink)]">
                {huffmanResult.encodedBits}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Huffman Binary Tree SVG */}
      <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
            허프만 이진 트리 (왼쪽=0, 오른쪽=1)
          </h3>
          <span className="text-[13px] text-[var(--p-muted)]">
            모든 문자는 단말 노드에만 위치해 코드 접두어가 겹치지 않습니다.
          </span>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${treeLayout.width} ${treeLayout.height}`}
            className="h-auto w-full"
            style={{ minWidth: `${Math.max(360, treeLayout.width)}px` }}
            role="img"
            aria-label="허프만 이진 트리 시각화"
          >
            {treeLayout.nodes.map((node) => (
              <g key={`edges-${node.id}`}>
                {node.leftX !== undefined && node.leftY !== undefined && (
                  <>
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={node.leftX}
                      y2={node.leftY}
                      stroke="#1a4be0"
                      strokeWidth="1.5"
                    />
                    <text
                      x={(node.x + node.leftX) / 2 - 8}
                      y={(node.y + node.leftY) / 2 - 3}
                      fontSize="11"
                      fontWeight="600"
                      fill="#1a4be0"
                    >
                      0
                    </text>
                  </>
                )}
                {node.rightX !== undefined && node.rightY !== undefined && (
                  <>
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={node.rightX}
                      y2={node.rightY}
                      stroke="#595959"
                      strokeWidth="1.5"
                    />
                    <text
                      x={(node.x + node.rightX) / 2 + 5}
                      y={(node.y + node.rightY) / 2 - 3}
                      fontSize="11"
                      fontWeight="600"
                      fill="#595959"
                    >
                      1
                    </text>
                  </>
                )}
              </g>
            ))}

            {treeLayout.nodes.map((node) => {
              const isLeaf = node.char !== null;
              return (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isLeaf ? 18 : 15}
                    fill={isLeaf ? '#ffffff' : '#f4f4f4'}
                    stroke={isLeaf ? '#1a4be0' : '#111111'}
                    strokeWidth={isLeaf ? '2' : '1.25'}
                  />
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fontSize={isLeaf ? '12' : '11'}
                    fontWeight={isLeaf ? '600' : '500'}
                    fill="#111111"
                  >
                    {isLeaf
                      ? `${node.char === ' ' ? '␣' : node.char}:${node.freq}`
                      : node.freq}
                  </text>
                </g>
              );
            })}

            {treeLayout.nodes.length === 0 && (
              <text
                x={treeLayout.width / 2}
                y={treeLayout.height / 2}
                textAnchor="middle"
                fontSize="14"
                fill="#595959"
              >
                문자열을 입력하면 허프만 트리가 그려집니다.
              </text>
            )}
          </svg>
        </div>
      </div>
    </section>
  );
}

interface ComparisonBarRowProps {
  label: string;
  bits: number;
  maxBits: number;
  note: string;
  tone: 'accent' | 'muted' | 'ink';
}

function ComparisonBarRow({
  label,
  bits,
  maxBits,
  note,
  tone,
}: ComparisonBarRowProps) {
  const widthPercent =
    bits <= 0 ? 0 : Math.max(4, Math.min(100, (bits / maxBits) * 100));
  const barBg =
    tone === 'accent'
      ? 'bg-[var(--p-accent)]'
      : tone === 'ink'
        ? 'bg-[var(--p-ink)]'
        : 'bg-[var(--p-muted)]';

  return (
    <div className="grid items-center gap-2 sm:grid-cols-[150px_1fr_130px]">
      <span className="text-[14px] font-medium text-[var(--p-ink)]">
        {label}
      </span>
      <div className="h-5 w-full overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)]">
        <div
          className={`h-full transition-all ${barBg}`}
          style={{ width: `${widthPercent}%` }}
        />
      </div>
      <span className="tabular-nums text-right font-mono text-[13px] text-[var(--p-ink)]">
        {bits} bits ({note})
      </span>
    </div>
  );
}

interface LossyStageProps {
  params: LossyParams;
  pixelGrid: number[][];
  patternId: PixelPatternId;
  brushShade: number;
  quantResult: ReturnType<typeof quantizePixelGrid>;
  audioResult: ReturnType<typeof sampleAudioWave>;
  presentationMode: boolean;
  onUpdateParams: (updater: (prev: LossyParams) => LossyParams) => void;
  onSelectPattern: (id: PixelPatternId) => void;
  onSelectBrush: (shade: number) => void;
  onPaintCell: (row: number, col: number, shade: number) => void;
}

function LosslessVsLossyStage({
  params,
  pixelGrid,
  patternId,
  brushShade,
  quantResult,
  audioResult,
  presentationMode,
  onUpdateParams,
  onSelectPattern,
  onSelectBrush,
  onPaintCell,
}: LossyStageProps) {
  const isPaintingRef = useRef(false);
  const [focusedCell, setFocusedCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const [gridFocused, setGridFocused] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const paintFromPointer = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const relX = (event.clientX - rect.left) / rect.width;
      const relY = (event.clientY - rect.top) / rect.height;
      const col = Math.min(7, Math.max(0, Math.floor(relX * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(relY * 8)));
      setFocusedCell((prev) =>
        prev.row === row && prev.col === col ? prev : { row, col },
      );
      onPaintCell(row, col, brushShade);
    },
    [brushShade, onPaintCell],
  );

  const handleGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      let { row, col } = focusedCell;
      const paint = event.key === 'Enter' || event.key === ' ';
      if (event.key === 'ArrowUp') {
        row = Math.max(0, row - 1);
      } else if (event.key === 'ArrowDown') {
        row = Math.min(7, row + 1);
      } else if (event.key === 'ArrowLeft') {
        col = Math.max(0, col - 1);
      } else if (event.key === 'ArrowRight') {
        col = Math.min(7, col + 1);
      } else if (event.key === 'Home') {
        col = 0;
      } else if (event.key === 'End') {
        col = 7;
      } else if (!paint) {
        return;
      }

      event.preventDefault();
      if (paint) {
        onPaintCell(row, col, brushShade);
      } else {
        setFocusedCell({ row, col });
      }
      const value = paint ? brushShade : pixelGrid[row][col];
      const shade =
        BRUSH_SHADES.find((s) => s.value === value)?.label ?? `명암 ${value}`;
      setAnnouncement(
        `${row + 1}행 ${col + 1}열, ${shade}${paint ? ' 브러시로 칠함' : ''}`,
      );
    },
    [brushShade, focusedCell, onPaintCell, pixelGrid],
  );

  // Audio SVG coordinate mapping
  const svgW = 640;
  const svgH = 220;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yForValue = (v: number) => padT + ((1 - v) / 2) * plotH;

  const analogPath = useMemo(() => {
    const steps = 120;
    const parts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = padL + t * plotW;
      const val = Math.sin(2 * Math.PI * 1.5 * t);
      const y = yForValue(val);
      parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return parts.join(' ');
  }, [plotW]);

  const staircasePath = useMemo(() => {
    if (audioResult.samples.length === 0) {
      return '';
    }
    const n = audioResult.samples.length;
    const stepW = plotW / n;
    const parts: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const x0 = padL + i * stepW;
      const x1 = padL + (i + 1) * stepW;
      const y = yForValue(audioResult.samples[i].quantized);
      parts.push(`${i === 0 ? 'M' : 'L'} ${x0.toFixed(1)} ${y.toFixed(1)}`);
      parts.push(`L ${x1.toFixed(1)} ${y.toFixed(1)}`);
    }
    return parts.join(' ');
  }, [audioResult.samples, plotW]);

  return (
    <section
      data-lab-id="compression-lab"
      data-preset-id="lossless-vs-lossy"
      aria-label="무손실 대 손실 압축 및 소리 파형 체험"
      className="space-y-6"
    >
      {/* C1 Clear Distinction Header */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <h2
          className={
            presentationMode
              ? 'text-[18px] font-medium text-[var(--p-ink)]'
              : 'text-[16px] font-medium text-[var(--p-ink)]'
          }
        >
          무손실 압축(RLE·허프만) 대 손실 압축(색 양자화)
        </h2>
        <p className="mt-1 text-base text-[var(--p-muted)]">
          무손실 압축은 모든 픽셀 값을 보존해 오차(MSE)가 0이지만, 손실 압축인
          색 양자화는 표현 단계를 줄여 용량을 낮추는 대신 미세한 명암 정보를
          영구히 잃습니다.
        </p>
      </div>

      {/* 8x8 Pixel Quantization Experiment */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="8×8 픽셀 패턴 선택"
            className="flex flex-wrap gap-2"
          >
            {PIXEL_PATTERNS.map((pat) => (
              <button
                key={pat.id}
                type="button"
                aria-pressed={patternId === pat.id}
                onClick={() => onSelectPattern(pat.id)}
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                  patternId === pat.id
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                {pat.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="픽셀 브러시 밝기"
            className="flex flex-wrap gap-2"
          >
            {BRUSH_SHADES.map((shade) => (
              <button
                key={shade.value}
                type="button"
                aria-pressed={brushShade === shade.value}
                onClick={() => onSelectBrush(shade.value)}
                className={[
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-2.5 text-[13px] font-medium transition-colors',
                  brushShade === shade.value
                    ? 'border-[var(--p-accent)] bg-[var(--p-surface)] text-[var(--p-accent)]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 rounded-xs border border-[var(--p-line)]"
                  style={{ backgroundColor: toDisplayShadeRgb(shade.value) }}
                />
                <span>{shade.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Bit Depth Slider */}
        <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pixel-bit-depth-slider"
              className="text-base font-medium text-[var(--p-ink)]"
            >
              색 양자화 비트 깊이 (손실 압축 강도)
            </label>
            <span className="tabular-nums font-mono text-[14px] font-medium text-[var(--p-accent)]">
              {params.bitsPerChannel} bit ({quantResult.levels}단계 명암)
            </span>
          </div>
          <input
            id="pixel-bit-depth-slider"
            aria-label="색 양자화 비트 깊이"
            type="range"
            min={1}
            max={8}
            step={1}
            value={params.bitsPerChannel}
            onChange={(event) =>
              onUpdateParams((prev) => ({
                ...prev,
                bitsPerChannel: Number(event.target.value),
              }))
            }
            className="min-h-[44px] w-full accent-[var(--p-action)]"
          />
        </div>

        {/* Side-by-side 8x8 Grids */}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--p-ink)]">
                원본 8×8 이미지
              </span>
              <span className="tabular-nums font-mono text-[var(--p-muted)]">
                8-bit · {quantResult.originalBits} bits
              </span>
            </div>
            <div
              data-testid="quantize-pixel-grid"
              tabIndex={0}
              role="application"
              aria-roledescription="그리기 격자"
              aria-label={`원본 8×8 픽셀 격자. 방향키로 이동하고 Space 또는 Enter로 칠합니다. 브러시 명암 ${brushShade}.`}
              className="touch-canvas grid aspect-square max-w-[300px] grid-cols-8 overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)] select-none"
              onFocus={() => setGridFocused(true)}
              onBlur={() => setGridFocused(false)}
              onKeyDown={handleGridKeyDown}
              onPointerDown={(event) => {
                isPaintingRef.current = true;
                event.currentTarget.setPointerCapture?.(event.pointerId);
                paintFromPointer(event);
              }}
              onPointerMove={(event) => {
                if (isPaintingRef.current) {
                  paintFromPointer(event);
                }
              }}
              onPointerUp={() => {
                isPaintingRef.current = false;
              }}
              onPointerCancel={() => {
                isPaintingRef.current = false;
              }}
            >
              {pixelGrid.map((row, rIdx) =>
                row.map((val, cIdx) => {
                  const isFocused =
                    gridFocused &&
                    focusedCell.row === rIdx &&
                    focusedCell.col === cIdx;
                  return (
                    <div
                      key={`orig-${rIdx}-${cIdx}`}
                      className={
                        isFocused
                          ? 'border border-[#1a4be0] ring-2 ring-inset ring-[#1a4be0] outline-1 -outline-offset-4 outline-white'
                          : 'border border-[var(--p-line)]'
                      }
                      style={{ backgroundColor: toDisplayShadeRgb(val) }}
                      title={`(${rIdx},${cIdx}) = ${val}`}
                    />
                  );
                }),
              )}
              <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {announcement}
              </span>
            </div>
            <div className="text-[13px] break-keep text-[#595959]">
              <p className="tabular-nums">
                {focusedCell.row + 1}행 {focusedCell.col + 1}열 · 명암 {pixelGrid[focusedCell.row][focusedCell.col]}
              </p>
              <p className="break-keep">드래그로 칠하기 · 방향키로 이동 · Space 또는 Enter로 칠하기</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--p-ink)]">
                손실 색 양자화 결과 ({params.bitsPerChannel}-bit)
              </span>
              <span className="tabular-nums font-mono text-[var(--p-accent)]">
                {quantResult.quantizedBits} bits · MSE {quantResult.mse}
              </span>
            </div>
            <div className="grid aspect-square max-w-[300px] grid-cols-8 overflow-hidden rounded-[var(--r-sm)] border border-[var(--p-line)]">
              {quantResult.quantized.map((row, rIdx) =>
                row.map((val, cIdx) => (
                  <div
                    key={`quant-${rIdx}-${cIdx}`}
                    className="border border-[var(--p-line)]"
                    style={{ backgroundColor: toDisplayShadeRgb(val) }}
                    title={`양자화 (${rIdx},${cIdx}) = ${val}`}
                  />
                )),
              )}
            </div>
          </div>
        </div>

        {/* Comparison Summary Cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-muted)]">비압축 원본</p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-ink)]">
              {quantResult.originalBits} bits
            </p>
            <p className="tabular-nums text-[13px] text-[var(--p-muted)]">
              MSE = 0 (256단계)
            </p>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-muted)]">
              무손실 압축 (RLE)
            </p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-ink)]">
              {quantResult.rleBits} bits
            </p>
            <p className="tabular-nums text-[13px] text-[var(--p-muted)]">
              MSE = 0 · 100% 복원
            </p>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--p-accent)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-accent)]">
              손실 압축 (색 양자화)
            </p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-accent)]">
              {quantResult.quantizedBits} bits
            </p>
            <p className="tabular-nums text-[13px] text-[var(--p-ink)]">
              MSE = {quantResult.mse} ({quantResult.levels}단계)
            </p>
          </div>
        </div>
      </div>

      {/* C3 Audio Sampling & Quantization SVG Experience */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              소리 표본화·양자화 파형 SVG 체험
            </h3>
            <p className="text-[14px] text-[var(--p-muted)]">
              아날로그 사인파(점선)를 표본화 주파수(Hz) 간격으로 추출하고
              양자화 비트 수(2ⁿ 단계)로 반올림한 디지털 계단 파형(파란색)을
              비교합니다.
            </p>
          </div>
          <div className="tabular-nums font-mono text-[13px] text-[var(--p-ink)]">
            비트율 {audioResult.totalBits} bits/s · MSE{' '}
            {audioResult.mse.toFixed(4)}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <div className="flex items-center justify-between text-[14px]">
              <label
                htmlFor="audio-sample-rate-slider"
                className="font-medium text-[var(--p-ink)]"
              >
                소리 표본화 주파수 (Hz)
              </label>
              <span className="tabular-nums font-mono text-[var(--p-accent)]">
                {params.sampleRateHz} Hz (초당 {audioResult.samples.length}회)
              </span>
            </div>
            <input
              id="audio-sample-rate-slider"
              aria-label="소리 표본화 주파수"
              type="range"
              min={4}
              max={48}
              step={2}
              value={params.sampleRateHz}
              onChange={(event) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  sampleRateHz: Number(event.target.value),
                }))
              }
              className="min-h-[44px] w-full accent-[var(--p-action)]"
            />
          </div>

          <div className="space-y-1 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <div className="flex items-center justify-between text-[14px]">
              <label
                htmlFor="audio-bit-depth-slider"
                className="font-medium text-[var(--p-ink)]"
              >
                소리 양자화 비트 수 (bit)
              </label>
              <span className="tabular-nums font-mono text-[var(--p-accent)]">
                {params.audioBitDepth} bit ({audioResult.levels}단계)
              </span>
            </div>
            <input
              id="audio-bit-depth-slider"
              aria-label="소리 양자화 비트 수"
              type="range"
              min={1}
              max={8}
              step={1}
              value={params.audioBitDepth}
              onChange={(event) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  audioBitDepth: Number(event.target.value),
                }))
              }
              className="min-h-[44px] w-full accent-[var(--p-action)]"
            />
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)]"
          role="img"
          aria-label="소리 표본화·양자화 파형 비교 그래프"
        >
          {/* Quantization level horizontal guides (show up to 16 lines cleanly) */}
          {Array.from(
            { length: Math.min(16, audioResult.levels) },
            (_, idx) => {
              const step = audioResult.levels / Math.min(16, audioResult.levels);
              const levelVal = ((idx * step + 0.5) / audioResult.levels) * 2 - 1;
              const y = yForValue(levelVal);
              return (
                <line
                  key={`qline-${idx}`}
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke="rgba(17,17,17,0.08)"
                  strokeWidth="1"
                />
              );
            },
          )}

          {/* Zero axis */}
          <line
            x1={padL}
            y1={yForValue(0)}
            x2={svgW - padR}
            y2={yForValue(0)}
            stroke="rgba(17,17,17,0.22)"
            strokeWidth="1"
          />
          <text x="8" y={yForValue(1) + 4} fontSize="11" fill="#595959">
            +1.0
          </text>
          <text x="12" y={yForValue(0) + 4} fontSize="11" fill="#595959">
            0.0
          </text>
          <text x="8" y={yForValue(-1) + 4} fontSize="11" fill="#595959">
            -1.0
          </text>

          {/* Continuous Analog Sine Wave */}
          <path
            d={analogPath}
            fill="none"
            stroke="#595959"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />

          {/* Digital Staircase Quantized Wave */}
          <path
            d={staircasePath}
            fill="none"
            stroke="#1a4be0"
            strokeWidth="2.25"
          />

          {/* Sample Points */}
          {audioResult.samples.map((sample, idx) => {
            const x = padL + (sample.t / audioResult.durationSec) * plotW;
            const yQ = yForValue(sample.quantized);
            const yA = yForValue(sample.analog);
            return (
              <g key={`sample-${idx}`}>
                <line
                  x1={x}
                  y1={yA}
                  x2={x}
                  y2={yQ}
                  stroke="rgba(26,75,224,0.35)"
                  strokeWidth="1"
                />
                <circle cx={x} cy={yQ} r="3.5" fill="#1a4be0" />
              </g>
            );
          })}

          <text x={padL} y={svgH - 6} fontSize="11" fill="#595959">
            0.0s (아날로그 점선 vs 디지털 양자화 계단선)
          </text>
          <text
            x={svgW - padR}
            y={svgH - 6}
            textAnchor="end"
            fontSize="11"
            fill="#1a4be0"
          >
            총 {audioResult.totalBits} bits / 1.0s
          </text>
        </svg>
      </div>
    </section>
  );
}

interface DigitalBitsStageProps {
  params: DigitalBitsParams;
  textBitsResult: ReturnType<typeof inspectTextBits>;
  imageBytesResult: ReturnType<typeof calcImageBytes>;
  presentationMode: boolean;
  onUpdateParams: (updater: (prev: DigitalBitsParams) => DigitalBitsParams) => void;
}

function DigitalBitsStage({
  params,
  textBitsResult,
  imageBytesResult,
  presentationMode,
  onUpdateParams,
}: DigitalBitsStageProps) {
  return (
    <section
      data-lab-id="compression-lab"
      data-preset-id="digital-bits"
      aria-label="디지털 표현 비트 문자 이미지 용량 계산기"
      className="space-y-6"
    >
      {/* Text UTF-8 Bit Breakdown */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[var(--p-ink)]'
                : 'text-[16px] font-medium text-[var(--p-ink)]'
            }
          >
            문자 표현: ASCII · UTF-8 바이트 및 2진수 비트 분해
          </h2>
          <span className="tabular-nums font-mono text-[14px] font-medium text-[var(--p-accent)]">
            총 {textBitsResult.totalBytes} Bytes ({textBitsResult.totalBits} bits)
          </span>
        </div>

        <input
          aria-label="UTF-8 분석 문자열"
          type="text"
          value={params.text}
          maxLength={32}
          onChange={(event) =>
            onUpdateParams((prev) => ({
              ...prev,
              text: event.target.value.slice(0, 32),
            }))
          }
          className="min-h-[44px] w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 font-mono text-base text-[var(--p-ink)]"
        />

        <div className="flex flex-wrap gap-2">
          {DIGITAL_TEXT_SAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              aria-pressed={params.text === sample}
              onClick={() =>
                onUpdateParams((prev) => ({ ...prev, text: sample }))
              }
              className={[
                'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                params.text === sample
                  ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)]',
              ].join(' ')}
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)]">
          <table className="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)]">
                <th className="px-3 py-2 font-medium">문자</th>
                <th className="px-3 py-2 font-medium">유니코드</th>
                <th className="px-3 py-2 font-medium">바이트 수</th>
                <th className="px-3 py-2 font-medium">UTF-8 2진수 비트</th>
              </tr>
            </thead>
            <tbody>
              {textBitsResult.entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-3 text-center text-[var(--p-muted)]"
                  >
                    문자를 입력하면 UTF-8 비트 구조가 표시됩니다.
                  </td>
                </tr>
              ) : (
                textBitsResult.entries.map((entry, idx) => (
                  <tr
                    key={`${entry.codePointHex}-${idx}`}
                    className="border-b border-[var(--p-line)] last:border-b-0"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-[var(--p-ink)]">
                      {entry.char === ' ' ? '␣(공백)' : entry.char}
                    </td>
                    <td className="tabular-nums px-3 py-2 font-mono text-[var(--p-muted)]">
                      {entry.codePointHex}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-[var(--p-ink)]">
                      {entry.utf8Bytes.length}B (
                      {entry.utf8Bytes.length * 8} bits)
                    </td>
                    <td className="tabular-nums px-3 py-2 font-mono text-[var(--p-accent)]">
                      {entry.bits}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Image Resolution & Color Depth Calculator */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
          이미지 해상도 · 색 깊이 비압축 저장 용량 계산기
        </h3>

        <div
          role="group"
          aria-label="해상도 빠른 선택"
          className="flex flex-wrap gap-2"
        >
          {RESOLUTION_PRESETS.map((res) => {
            const active =
              params.width === res.width && params.height === res.height;
            return (
              <button
                key={res.label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    width: res.width,
                    height: res.height,
                  }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                  active
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)]',
                ].join(' ')}
              >
                {res.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label
              htmlFor="img-width-slider"
              className="block text-[14px] font-medium text-[var(--p-ink)]"
            >
              가로 픽셀: <span className="tabular-nums">{params.width}px</span>
            </label>
            <input
              id="img-width-slider"
              aria-label="이미지 가로 픽셀"
              type="range"
              min={64}
              max={1920}
              step={16}
              value={params.width}
              onChange={(event) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  width: Number(event.target.value),
                }))
              }
              className="min-h-[44px] w-full accent-[var(--p-action)]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="img-height-slider"
              className="block text-[14px] font-medium text-[var(--p-ink)]"
            >
              세로 픽셀: <span className="tabular-nums">{params.height}px</span>
            </label>
            <input
              id="img-height-slider"
              aria-label="이미지 세로 픽셀"
              type="range"
              min={64}
              max={1080}
              step={16}
              value={params.height}
              onChange={(event) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  height: Number(event.target.value),
                }))
              }
              className="min-h-[44px] w-full accent-[var(--p-action)]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="img-depth-select"
              className="block text-[14px] font-medium text-[var(--p-ink)]"
            >
              색 깊이 (Color Depth)
            </label>
            <select
              id="img-depth-select"
              aria-label="이미지 색 깊이"
              value={params.colorDepthBits}
              onChange={(event) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  colorDepthBits: Number(event.target.value),
                }))
              }
              className="min-h-[44px] w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              {COLOR_DEPTH_OPTIONS.map((opt) => (
                <option key={opt.bits} value={opt.bits}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-muted)]">총 픽셀 수</p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-ink)]">
              {(params.width * params.height).toLocaleString('ko-KR')} px
            </p>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-muted)]">총 비트 수</p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-ink)]">
              {imageBytesResult.bits.toLocaleString('ko-KR')} bits
            </p>
          </div>
          <div className="rounded-[var(--r-sm)] border border-[var(--p-accent)] bg-[var(--p-surface)] p-3">
            <p className="text-[13px] text-[var(--p-accent)]">
              비압축 파일 용량
            </p>
            <p className="tabular-nums mt-0.5 font-mono text-[18px] font-medium text-[var(--p-accent)]">
              {imageBytesResult.kilobytes.toLocaleString('ko-KR')} KB
            </p>
            <p className="tabular-nums text-[13px] text-[var(--p-muted)]">
              ({imageBytesResult.bytes.toLocaleString('ko-KR')} Bytes)
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
