export interface TextBitEntry {
  char: string;
  codePointHex: string;
  utf8Bytes: number[];
  bits: string;
}

export interface AudioSamplePoint {
  t: number;
  analog: number;
  quantized: number;
  levelIndex: number;
}

export interface AudioSampleResult {
  sampleRateHz: number;
  bitDepth: number;
  durationSec: number;
  levels: number;
  totalBits: number;
  samples: AudioSamplePoint[];
  mse: number;
}

export interface RleRun {
  char: string;
  count: number;
}

export interface HuffmanNode {
  id: string;
  char: string | null;
  freq: number;
  left: HuffmanNode | null;
  right: HuffmanNode | null;
}

export interface HuffmanFrequencyEntry {
  char: string;
  freq: number;
  code: string;
}

export type PixelPatternId = 'gradient' | 'smiley' | 'stripes' | 'circle';

const utf8Encoder = new TextEncoder();

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function inspectTextBits(text: string): {
  entries: TextBitEntry[];
  totalBytes: number;
  totalBits: number;
} {
  const entries: TextBitEntry[] = [];
  let totalBytes = 0;

  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    const codePointHex = `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
    const utf8Bytes = Array.from(utf8Encoder.encode(char));
    const bits = utf8Bytes
      .map((byte) => byte.toString(2).padStart(8, '0'))
      .join(' ');
    totalBytes += utf8Bytes.length;
    entries.push({
      char,
      codePointHex,
      utf8Bytes,
      bits,
    });
  }

  return {
    entries,
    totalBytes,
    totalBits: totalBytes * 8,
  };
}

export function calcImageBytes(
  width: number,
  height: number,
  colorDepthBits: number,
): { bits: number; bytes: number; kilobytes: number } {
  const safeWidth = Number.isFinite(width) ? Math.max(0, Math.round(width)) : 0;
  const safeHeight = Number.isFinite(height)
    ? Math.max(0, Math.round(height))
    : 0;
  const safeDepth = Number.isFinite(colorDepthBits)
    ? Math.max(0, Math.round(colorDepthBits))
    : 0;

  const bits = safeWidth * safeHeight * safeDepth;
  const bytes = bits / 8;
  const kilobytes = Number((bytes / 1024).toFixed(2));

  return { bits, bytes, kilobytes };
}

export function sampleAudioWave(
  sampleRateHz: number,
  bitDepth: number,
  durationSec = 1,
  freqHz = 1.5,
): AudioSampleResult {
  const safeRate = Number.isFinite(sampleRateHz)
    ? Math.round(clampNumber(sampleRateHz, 1, 4096))
    : 16;
  const safeDepth = Number.isFinite(bitDepth)
    ? Math.round(clampNumber(bitDepth, 1, 16))
    : 4;
  const safeDuration =
    Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1;
  const safeFreq = Number.isFinite(freqHz) && freqHz > 0 ? freqHz : 1.5;

  const count = Math.max(1, Math.round(safeRate * safeDuration));
  const levels = 2 ** safeDepth;
  const totalBits = count * safeDepth;

  const samples: AudioSamplePoint[] = [];
  let squaredErrorSum = 0;

  for (let i = 0; i < count; i += 1) {
    const t = i / safeRate;
    const analog = Math.sin(2 * Math.PI * safeFreq * t);
    const normalized = (analog + 1) / 2;
    const levelIndex = Math.min(
      levels - 1,
      Math.max(0, Math.floor(normalized * levels)),
    );
    const quantized = ((levelIndex + 0.5) / levels) * 2 - 1;
    const error = analog - quantized;
    squaredErrorSum += error * error;

    samples.push({
      t,
      analog,
      quantized,
      levelIndex,
    });
  }

  return {
    sampleRateHz: safeRate,
    bitDepth: safeDepth,
    durationSec: safeDuration,
    levels,
    totalBits,
    samples,
    mse: Number((squaredErrorSum / count).toFixed(6)),
  };
}

export function rleEncode(text: string): {
  runs: RleRun[];
  encodedText: string;
  originalChars: number;
  originalBits: number;
  compressedBits: number;
  ratioPercent: number;
} {
  const chars = Array.from(text);
  const originalChars = chars.length;

  if (originalChars === 0) {
    return {
      runs: [],
      encodedText: '',
      originalChars: 0,
      originalBits: 0,
      compressedBits: 0,
      ratioPercent: 0,
    };
  }

  const runs: RleRun[] = [];
  let currentChar = chars[0];
  let currentCount = 1;

  for (let i = 1; i < chars.length; i += 1) {
    if (chars[i] === currentChar) {
      currentCount += 1;
    } else {
      runs.push({ char: currentChar, count: currentCount });
      currentChar = chars[i];
      currentCount = 1;
    }
  }
  runs.push({ char: currentChar, count: currentCount });

  const encodedText = runs.map((run) => `${run.char}${run.count}`).join('');
  const originalBits = utf8Encoder.encode(text).length * 8;
  const compressedBits = utf8Encoder.encode(encodedText).length * 8;
  const ratioPercent =
    originalBits > 0
      ? Number(((compressedBits / originalBits) * 100).toFixed(1))
      : 0;

  return {
    runs,
    encodedText,
    originalChars,
    originalBits,
    compressedBits,
    ratioPercent,
  };
}

export function rleDecode(runs: readonly RleRun[]): string {
  return runs
    .map((run) => (run.count > 0 ? run.char.repeat(run.count) : ''))
    .join('');
}

export function buildHuffman(text: string): {
  tree: HuffmanNode | null;
  codes: Record<string, string>;
  frequencies: HuffmanFrequencyEntry[];
  encodedBits: string;
  fixedLengthBits: number;
  huffmanBits: number;
  ratioPercent: number;
} {
  const chars = Array.from(text);
  if (chars.length === 0) {
    return {
      tree: null,
      codes: {},
      frequencies: [],
      encodedBits: '',
      fixedLengthBits: 0,
      huffmanBits: 0,
      ratioPercent: 0,
    };
  }

  const freqMap = new Map<string, number>();
  for (const char of chars) {
    freqMap.set(char, (freqMap.get(char) ?? 0) + 1);
  }

  const sortedEntries = Array.from(freqMap.entries()).sort(([a], [b]) => {
    return (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0);
  });

  interface QueueItem {
    node: HuffmanNode;
    order: number;
  }

  let nextOrder = 0;
  const queue: QueueItem[] = sortedEntries.map(([char, freq], index) => ({
    node: {
      id: `leaf-${index}`,
      char,
      freq,
      left: null,
      right: null,
    },
    order: nextOrder++,
  }));

  let internalIndex = 0;
  while (queue.length > 1) {
    queue.sort((a, b) => a.node.freq - b.node.freq || a.order - b.order);
    const left = queue.shift()!;
    const right = queue.shift()!;
    const merged: HuffmanNode = {
      id: `node-${internalIndex++}`,
      char: null,
      freq: left.node.freq + right.node.freq,
      left: left.node,
      right: right.node,
    };
    queue.push({ node: merged, order: nextOrder++ });
  }

  const tree = queue[0].node;
  const codes: Record<string, string> = {};

  if (tree.left === null && tree.right === null && tree.char !== null) {
    codes[tree.char] = '0';
  } else {
    const assignCodes = (node: HuffmanNode, prefix: string) => {
      if (node.char !== null && node.left === null && node.right === null) {
        codes[node.char] = prefix;
        return;
      }
      if (node.left) {
        assignCodes(node.left, `${prefix}0`);
      }
      if (node.right) {
        assignCodes(node.right, `${prefix}1`);
      }
    };
    assignCodes(tree, '');
  }

  const frequencies: HuffmanFrequencyEntry[] = sortedEntries
    .map(([char, freq]) => ({
      char,
      freq,
      code: codes[char],
    }))
    .sort(
      (a, b) =>
        b.freq - a.freq ||
        (a.char.codePointAt(0) ?? 0) - (b.char.codePointAt(0) ?? 0),
    );

  const encodedBits = chars.map((char) => codes[char]).join('');
  const fixedLengthBits = utf8Encoder.encode(text).length * 8;
  const huffmanBits = encodedBits.length;
  const ratioPercent =
    fixedLengthBits > 0
      ? Number(((huffmanBits / fixedLengthBits) * 100).toFixed(1))
      : 0;

  return {
    tree,
    codes,
    frequencies,
    encodedBits,
    fixedLengthBits,
    huffmanBits,
    ratioPercent,
  };
}

export function huffmanDecode(
  encodedBits: string,
  tree: HuffmanNode | null,
): string {
  if (!tree || encodedBits.length === 0) {
    return '';
  }

  if (tree.left === null && tree.right === null && tree.char !== null) {
    let result = '';
    for (const bit of encodedBits) {
      if (bit === '0') {
        result += tree.char;
      }
    }
    return result;
  }

  let output = '';
  let current: HuffmanNode | null = tree;

  for (const bit of encodedBits) {
    if (!current) {
      break;
    }
    current = bit === '0' ? current.left : current.right;
    if (current && current.char !== null) {
      output += current.char;
      current = tree;
    }
  }

  return output;
}

export function quantizePixelGrid(
  grid: readonly (readonly number[])[],
  bitsPerPixel: number,
): {
  quantized: number[][];
  levels: number;
  originalBits: number;
  quantizedBits: number;
  rleBits: number;
  mse: number;
} {
  const safeBits = Number.isFinite(bitsPerPixel)
    ? Math.round(clampNumber(bitsPerPixel, 1, 8))
    : 8;
  const levels = 2 ** safeBits;

  const flattenedOriginal: number[] = [];
  const quantized: number[][] = [];
  let squaredErrorSum = 0;

  for (const row of grid) {
    const outRow: number[] = [];
    for (const rawValue of row) {
      const clamped = Number.isFinite(rawValue)
        ? Math.round(clampNumber(rawValue, 0, 255))
        : 0;
      flattenedOriginal.push(clamped);

      let qValue: number;
      if (levels === 256) {
        qValue = clamped;
      } else {
        const bucket = Math.min(
          levels - 1,
          Math.max(0, Math.floor((clamped / 256) * levels)),
        );
        qValue = Math.round((bucket / (levels - 1)) * 255);
      }

      const diff = clamped - qValue;
      squaredErrorSum += diff * diff;
      outRow.push(qValue);
    }
    quantized.push(outRow);
  }

  const pixelCount = flattenedOriginal.length;
  let rleRuns = 0;
  if (pixelCount > 0) {
    let prev = flattenedOriginal[0];
    let runLen = 1;
    rleRuns = 1;
    for (let i = 1; i < pixelCount; i += 1) {
      if (flattenedOriginal[i] === prev && runLen < 255) {
        runLen += 1;
      } else {
        prev = flattenedOriginal[i];
        runLen = 1;
        rleRuns += 1;
      }
    }
  }

  const originalBits = pixelCount * 8;
  const quantizedBits = pixelCount * safeBits;
  const rleBits = rleRuns * 16;
  const mse =
    pixelCount > 0 ? Number((squaredErrorSum / pixelCount).toFixed(2)) : 0;

  return {
    quantized,
    levels,
    originalBits,
    quantizedBits,
    rleBits,
    mse,
  };
}

export function createPixelPattern(patternId: PixelPatternId): number[][] {
  if (patternId === 'stripes') {
    return Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, () => (r % 2 === 0 ? 255 : 24)),
    );
  }
  if (patternId === 'smiley') {
    const template = [
      [245, 245, 40, 40, 40, 40, 245, 245],
      [245, 40, 210, 210, 210, 210, 40, 245],
      [40, 210, 30, 210, 210, 30, 210, 40],
      [40, 210, 210, 210, 210, 210, 210, 40],
      [40, 210, 60, 210, 210, 60, 210, 40],
      [40, 210, 210, 60, 60, 210, 210, 40],
      [245, 40, 210, 210, 210, 210, 40, 245],
      [245, 245, 40, 40, 40, 40, 245, 245],
    ];
    return template.map((row) => [...row]);
  }
  if (patternId === 'circle') {
    return Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (__, c) => {
        const dx = c - 3.5;
        const dy = r - 3.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        return Math.round(clampNumber(255 - (dist / 5) * 235, 16, 255));
      }),
    );
  }
  // 'gradient' default: smooth 64-shade diagonal gradient
  return Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (__, c) => Math.round(((r * 8 + c) / 63) * 255)),
  );
}
