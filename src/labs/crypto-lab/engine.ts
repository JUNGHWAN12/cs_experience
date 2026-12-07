/**
 * crypto-lab pure synchronous deterministic engine.
 * Zero React, DOM, or crypto.subtle dependencies.
 */

export type CipherKind = 'caesar' | 'vigenere' | 'rail-fence' | 'columnar';
export type CipherDirection = 'encrypt' | 'decrypt';
export type ModernCryptoMode = 'rsa-demo' | 'signature' | 'sha256';
export type PrimePairId = '11-17' | '13-19' | '17-23' | '29-31' | '41-47';

export const MAX_TEXT_LENGTH = 200;
export const MIN_RAILS = 2;
export const MAX_RAILS = 8;
export const MIN_COL_KEY_LEN = 2;
export const MAX_COL_KEY_LEN = 8;
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const CIPHER_META: Readonly<
  Record<
    CipherKind,
    {
      label: string;
      shortLabel: string;
      family: '치환 암호' | '전치 암호';
      description: string;
    }
  >
> = {
  caesar: {
    label: '시저 암호 (Caesar)',
    shortLabel: '시저',
    family: '치환 암호',
    description:
      '영문 알파벳을 일정한 이동 거리(키 k)만큼 밀어 다른 문자로 바꾸는 단일 문자 치환 암호입니다.',
  },
  vigenere: {
    label: '비즈네르 암호 (Vigenère)',
    shortLabel: '비즈네르',
    family: '치환 암호',
    description:
      '키워드 문자를 반복해 위치마다 서로 다른 이동 거리를 적용하는 다중 문자 치환 암호입니다.',
  },
  'rail-fence': {
    label: '레일펜스 암호 (Rail Fence)',
    shortLabel: '레일펜스',
    family: '전치 암호',
    description:
      '문자는 그대로 두고 지정한 줄(레일) 수만큼 지그재그로 적은 뒤 가로 행 순서대로 읽어 재배열합니다.',
  },
  columnar: {
    label: '열 전치 암호 (Columnar)',
    shortLabel: '열 전치',
    family: '전치 암호',
    description:
      '문자를 표에 가로로 채운 뒤 키의 정렬 순서에 따라 세로 열 단위로 읽어 위치를 바꾸는 전치 암호입니다.',
  },
};

/**
 * Standard English letter frequencies (A–Z, percentages summing to 100.0%).
 */
export const ENGLISH_STANDARD_FREQ: Readonly<Record<string, number>> = {
  A: 8.167,
  B: 1.492,
  C: 2.782,
  D: 4.253,
  E: 12.702,
  F: 2.228,
  G: 2.015,
  H: 6.094,
  I: 6.966,
  J: 0.153,
  K: 0.772,
  L: 4.025,
  M: 2.406,
  N: 6.749,
  O: 7.507,
  P: 1.929,
  Q: 0.095,
  R: 5.987,
  S: 6.327,
  T: 9.056,
  U: 2.758,
  V: 0.978,
  W: 2.36,
  X: 0.15,
  Y: 1.974,
  Z: 0.074,
};

export interface PrimePairOption {
  id: PrimePairId;
  p: bigint;
  q: bigint;
  n: number;
  label: string;
}

export const PRIME_PAIR_OPTIONS: readonly PrimePairOption[] = [
  { id: '11-17', p: 11n, q: 17n, n: 187, label: 'p = 11, q = 17 (n = 187)' },
  { id: '13-19', p: 13n, q: 19n, n: 247, label: 'p = 13, q = 19 (n = 247)' },
  { id: '17-23', p: 17n, q: 23n, n: 391, label: 'p = 17, q = 23 (n = 391)' },
  { id: '29-31', p: 29n, q: 31n, n: 899, label: 'p = 29, q = 31 (n = 899)' },
  { id: '41-47', p: 41n, q: 47n, n: 1927, label: 'p = 41, q = 47 (n = 1,927)' },
];

export function getPrimePairOption(id: PrimePairId): PrimePairOption {
  const found = PRIME_PAIR_OPTIONS.find((item) => item.id === id);
  return found ?? PRIME_PAIR_OPTIONS[0];
}

export function clampText(text: string, maxLen = MAX_TEXT_LENGTH): string {
  return text.slice(0, maxLen);
}

// ============================================================================
// 1. Classical Ciphers (Substitution & Transposition)
// ============================================================================

export function normalizeShift(shift: number): number {
  if (!Number.isFinite(shift)) {
    return 0;
  }
  const rounded = Math.round(shift);
  return ((rounded % 26) + 26) % 26;
}

function shiftAsciiLetter(charCode: number, delta: number): string | null {
  if (charCode >= 65 && charCode <= 90) {
    return String.fromCharCode(65 + ((charCode - 65 + delta) % 26));
  }
  if (charCode >= 97 && charCode <= 122) {
    return String.fromCharCode(97 + ((charCode - 97 + delta) % 26));
  }
  return null;
}

export function caesarTransform(
  text: string,
  shift: number,
  direction: CipherDirection = 'encrypt',
): string {
  const normalized = normalizeShift(shift);
  const delta = direction === 'decrypt' ? (26 - normalized) % 26 : normalized;
  let result = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const shifted = shiftAsciiLetter(code, delta);
    result += shifted ?? text[i];
  }
  return result;
}

export interface SanitizedVigenereKey {
  key: string;
  usedFallback: boolean;
}

export function sanitizeVigenereKey(rawKey: string): SanitizedVigenereKey {
  const cleaned = rawKey.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 32);
  if (cleaned.length === 0) {
    return { key: 'A', usedFallback: true };
  }
  return { key: cleaned, usedFallback: false };
}

export function vigenereTransform(
  text: string,
  rawKey: string,
  direction: CipherDirection = 'encrypt',
): string {
  const { key } = sanitizeVigenereKey(rawKey);
  let keyIndex = 0;
  let result = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const isAsciiLetter =
      (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    if (!isAsciiLetter) {
      result += text[i];
      continue;
    }
    const shift = key.charCodeAt(keyIndex % key.length) - 65;
    const delta = direction === 'decrypt' ? (26 - shift) % 26 : shift;
    result += shiftAsciiLetter(code, delta) ?? text[i];
    keyIndex += 1;
  }
  return result;
}

export interface VigenereStep {
  index: number;
  inputChar: string;
  keyChar: string | null;
  shift: number | null;
  outputChar: string;
  isLetter: boolean;
}

export function buildVigenereSteps(
  text: string,
  rawKey: string,
  direction: CipherDirection = 'encrypt',
): VigenereStep[] {
  const { key } = sanitizeVigenereKey(rawKey);
  const chars = Array.from(text);
  const steps: VigenereStep[] = [];
  let keyIndex = 0;

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const code = ch.length === 1 ? ch.charCodeAt(0) : -1;
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    if (!isLetter) {
      steps.push({
        index: i,
        inputChar: ch,
        keyChar: null,
        shift: null,
        outputChar: ch,
        isLetter: false,
      });
      continue;
    }
    const keyChar = key[keyIndex % key.length];
    const shift = keyChar.charCodeAt(0) - 65;
    const delta = direction === 'decrypt' ? (26 - shift) % 26 : shift;
    const outputChar = shiftAsciiLetter(code, delta) ?? ch;
    steps.push({
      index: i,
      inputChar: ch,
      keyChar,
      shift,
      outputChar,
      isLetter: true,
    });
    keyIndex += 1;
  }
  return steps;
}

function getRailFenceRowSequence(length: number, rails: number): number[] {
  if (length <= 0) {
    return [];
  }
  const r = Number.isFinite(rails) ? Math.trunc(rails) : 1;
  if (r <= 1) {
    return new Array<number>(length).fill(0);
  }
  if (r >= length) {
    return Array.from({ length }, (_, idx) => idx);
  }
  const cycle = 2 * (r - 1);
  const seq = new Array<number>(length);
  for (let i = 0; i < length; i += 1) {
    const pos = i % cycle;
    seq[i] = pos < r ? pos : cycle - pos;
  }
  return seq;
}

export function railFenceEncrypt(text: string, rails: number): string {
  const chars = Array.from(text);
  const r = Number.isFinite(rails) ? Math.trunc(rails) : 1;
  if (chars.length === 0 || r <= 1 || r >= chars.length) {
    return text;
  }
  const rowSeq = getRailFenceRowSequence(chars.length, r);
  const buckets: string[][] = Array.from({ length: r }, () => []);
  for (let i = 0; i < chars.length; i += 1) {
    buckets[rowSeq[i]].push(chars[i]);
  }
  return buckets.map((row) => row.join('')).join('');
}

export function railFenceDecrypt(ciphertext: string, rails: number): string {
  const chars = Array.from(ciphertext);
  const r = Number.isFinite(rails) ? Math.trunc(rails) : 1;
  if (chars.length === 0 || r <= 1 || r >= chars.length) {
    return ciphertext;
  }
  const rowSeq = getRailFenceRowSequence(chars.length, r);
  const counts = new Array<number>(r).fill(0);
  for (let i = 0; i < rowSeq.length; i += 1) {
    counts[rowSeq[i]] += 1;
  }
  const rows: string[][] = new Array<string[]>(r);
  let cursor = 0;
  for (let row = 0; row < r; row += 1) {
    rows[row] = chars.slice(cursor, cursor + counts[row]);
    cursor += counts[row];
  }
  const rowPointers = new Array<number>(r).fill(0);
  const out = new Array<string>(chars.length);
  for (let i = 0; i < chars.length; i += 1) {
    const row = rowSeq[i];
    out[i] = rows[row][rowPointers[row]];
    rowPointers[row] += 1;
  }
  return out.join('');
}

export interface RailFenceCell {
  char: string;
  plainIndex: number;
  cipherIndex: number;
  rail: number;
}

export interface RailFenceGrid {
  rows: (RailFenceCell | null)[][];
  railStrings: string[];
  effectiveRails: number;
  length: number;
}

export function buildRailFenceGrid(
  text: string,
  rails: number,
  direction: CipherDirection = 'encrypt',
): RailFenceGrid {
  const plainText =
    direction === 'decrypt' ? railFenceDecrypt(text, rails) : text;
  const chars = Array.from(plainText);
  const parsedRails = Number.isFinite(rails) ? Math.trunc(rails) : 1;
  const effectiveRails = parsedRails <= 1 ? 1 : parsedRails;

  if (chars.length === 0) {
    return {
      rows: Array.from({ length: effectiveRails }, () => []),
      railStrings: Array.from({ length: effectiveRails }, () => ''),
      effectiveRails,
      length: 0,
    };
  }

  const visualRails = Math.min(effectiveRails, Math.max(1, chars.length));
  const rowSeq = getRailFenceRowSequence(chars.length, visualRails);
  const counts = new Array<number>(visualRails).fill(0);
  for (let i = 0; i < rowSeq.length; i += 1) {
    counts[rowSeq[i]] += 1;
  }
  const rowOffsets = new Array<number>(visualRails).fill(0);
  for (let r = 1; r < visualRails; r += 1) {
    rowOffsets[r] = rowOffsets[r - 1] + counts[r - 1];
  }
  const seenInRow = new Array<number>(visualRails).fill(0);

  const rows: (RailFenceCell | null)[][] = Array.from(
    { length: effectiveRails },
    () => new Array<RailFenceCell | null>(chars.length).fill(null),
  );
  const railBuckets: string[][] = Array.from(
    { length: effectiveRails },
    () => [],
  );

  for (let i = 0; i < chars.length; i += 1) {
    const rail = rowSeq[i];
    const cipherIndex = rowOffsets[rail] + seenInRow[rail];
    seenInRow[rail] += 1;
    rows[rail][i] = {
      char: chars[i],
      plainIndex: i,
      cipherIndex,
      rail,
    };
    railBuckets[rail].push(chars[i]);
  }

  return {
    rows,
    railStrings: railBuckets.map((bucket) => bucket.join('')),
    effectiveRails,
    length: chars.length,
  };
}

export interface NormalizedColumnarKey {
  displayKey: string;
  labels: string[];
  /** readOrder[rank] = column index to read at step rank (0-based) */
  readOrder: number[];
  /** ranks[colIdx] = 0-based reading rank of column colIdx */
  ranks: number[];
  colCount: number;
  usedFallback: boolean;
}

export function normalizeColumnarKey(rawKey: string): NormalizedColumnarKey {
  const cleaned = rawKey
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, MAX_COL_KEY_LEN);

  const usedFallback = cleaned.length < MIN_COL_KEY_LEN;
  const effectiveKey = usedFallback ? '21' : cleaned;
  const labels = Array.from(effectiveKey);
  const colCount = labels.length;

  const indexed = labels.map((ch, colIdx) => ({
    ch,
    code: ch.charCodeAt(0),
    colIdx,
  }));
  indexed.sort((a, b) => (a.code !== b.code ? a.code - b.code : a.colIdx - b.colIdx));

  const readOrder = indexed.map((item) => item.colIdx);
  const ranks = new Array<number>(colCount).fill(0);
  for (let rank = 0; rank < colCount; rank += 1) {
    ranks[readOrder[rank]] = rank;
  }

  return {
    displayKey: effectiveKey,
    labels,
    readOrder,
    ranks,
    colCount,
    usedFallback,
  };
}

/**
 * Lossless ragged-column columnar transposition encryption.
 * Guarantees columnarDecrypt(columnarEncrypt(s, k), k) === s for all strings.
 */
export function columnarEncrypt(text: string, colKey: string): string {
  const chars = Array.from(text);
  if (chars.length === 0) {
    return '';
  }
  const { readOrder, colCount } = normalizeColumnarKey(colKey);
  const numRows = Math.ceil(chars.length / colCount);
  const out: string[] = [];

  for (let step = 0; step < readOrder.length; step += 1) {
    const col = readOrder[step];
    for (let row = 0; row < numRows; row += 1) {
      const idx = row * colCount + col;
      if (idx < chars.length) {
        out.push(chars[idx]);
      }
    }
  }
  return out.join('');
}

/**
 * Lossless ragged-column columnar transposition decryption.
 */
export function columnarDecrypt(ciphertext: string, colKey: string): string {
  const chars = Array.from(ciphertext);
  if (chars.length === 0) {
    return '';
  }
  const { readOrder, colCount } = normalizeColumnarKey(colKey);
  const fullRows = Math.floor(chars.length / colCount);
  const remainder = chars.length % colCount;
  const numRows = Math.ceil(chars.length / colCount);

  const columns: string[][] = new Array<string[]>(colCount);
  let cursor = 0;
  for (let step = 0; step < readOrder.length; step += 1) {
    const col = readOrder[step];
    const colLen = col < remainder ? fullRows + 1 : fullRows;
    columns[col] = chars.slice(cursor, cursor + colLen);
    cursor += colLen;
  }

  const out: string[] = [];
  for (let row = 0; row < numRows; row += 1) {
    for (let col = 0; col < colCount; col += 1) {
      if (row * colCount + col < chars.length) {
        out.push(columns[col][row]);
      }
    }
  }
  return out.join('');
}

export interface ColumnarGrid {
  keyInfo: NormalizedColumnarKey;
  rows: (string | null)[][];
  columnChunks: { rank: number; colIdx: number; label: string; chunk: string }[];
  length: number;
}

export function buildColumnarGrid(
  text: string,
  colKey: string,
  direction: CipherDirection = 'encrypt',
): ColumnarGrid {
  const keyInfo = normalizeColumnarKey(colKey);
  const plainText =
    direction === 'decrypt' ? columnarDecrypt(text, colKey) : text;
  const chars = Array.from(plainText);

  if (chars.length === 0) {
    return {
      keyInfo,
      rows: [],
      columnChunks: keyInfo.readOrder.map((colIdx, rank) => ({
        rank: rank + 1,
        colIdx,
        label: keyInfo.labels[colIdx],
        chunk: '',
      })),
      length: 0,
    };
  }

  const numRows = Math.ceil(chars.length / keyInfo.colCount);
  const rows: (string | null)[][] = Array.from({ length: numRows }, (_, r) =>
    Array.from({ length: keyInfo.colCount }, (__, c) => {
      const idx = r * keyInfo.colCount + c;
      return idx < chars.length ? chars[idx] : null;
    }),
  );

  const columnChunks = keyInfo.readOrder.map((colIdx, rank) => {
    let chunk = '';
    for (let r = 0; r < numRows; r += 1) {
      const cell = rows[r][colIdx];
      if (cell !== null) {
        chunk += cell;
      }
    }
    return {
      rank: rank + 1,
      colIdx,
      label: keyInfo.labels[colIdx],
      chunk,
    };
  });

  return {
    keyInfo,
    rows,
    columnChunks,
    length: chars.length,
  };
}

// ============================================================================
// 2. Frequency Analysis & Chi-Squared Caesar Cracker
// ============================================================================

export interface LetterFrequencyItem {
  letter: string;
  count: number;
  percent: number;
  standardPercent: number;
}

export interface LetterFrequencyResult {
  totalLetters: number;
  items: LetterFrequencyItem[];
}

export function computeLetterFrequencies(text: string): LetterFrequencyResult {
  const counts = new Array<number>(26).fill(0);
  let totalLetters = 0;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      counts[code - 65] += 1;
      totalLetters += 1;
    } else if (code >= 97 && code <= 122) {
      counts[code - 97] += 1;
      totalLetters += 1;
    }
  }

  const items: LetterFrequencyItem[] = Array.from({ length: 26 }, (_, idx) => {
    const letter = ALPHABET[idx];
    const count = counts[idx];
    const percent = totalLetters > 0 ? (count / totalLetters) * 100 : 0;
    return {
      letter,
      count,
      percent,
      standardPercent: ENGLISH_STANDARD_FREQ[letter],
    };
  });

  return { totalLetters, items };
}

export interface CaesarCandidate {
  shift: number;
  chiSquared: number;
  preview: string;
}

export function rankCaesarCandidates(
  ciphertext: string,
  topN = 5,
): CaesarCandidate[] {
  const baseCounts = new Array<number>(26).fill(0);
  let totalLetters = 0;

  for (let i = 0; i < ciphertext.length; i += 1) {
    const code = ciphertext.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      baseCounts[code - 65] += 1;
      totalLetters += 1;
    } else if (code >= 97 && code <= 122) {
      baseCounts[code - 97] += 1;
      totalLetters += 1;
    }
  }

  if (totalLetters === 0) {
    return [];
  }

  const safeTopN = Number.isFinite(topN) ? Math.trunc(topN) : 5;
  const limit = Math.max(1, Math.min(26, safeTopN));
  const candidates: CaesarCandidate[] = [];

  for (let shift = 0; shift < 26; shift += 1) {
    let chiSquared = 0;
    for (let plainIdx = 0; plainIdx < 26; plainIdx += 1) {
      const cipherIdx = (plainIdx + shift) % 26;
      const observed = baseCounts[cipherIdx];
      const expected =
        (totalLetters * ENGLISH_STANDARD_FREQ[ALPHABET[plainIdx]]) / 100;
      const diff = observed - expected;
      chiSquared += (diff * diff) / expected;
    }
    const preview = caesarTransform(ciphertext, shift, 'decrypt').slice(0, 80);
    candidates.push({
      shift,
      chiSquared: Math.round(chiSquared * 100) / 100,
      preview,
    });
  }

  candidates.sort((a, b) =>
    a.chiSquared !== b.chiSquared
      ? a.chiSquared - b.chiSquared
      : a.shift - b.shift,
  );

  return candidates.slice(0, limit);
}

// ============================================================================
// 3. Modern Cryptography (Symmetric XOR & BigInt RSA)
// ============================================================================

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const temp = x % y;
    x = y;
    y = temp;
  }
  return x;
}

export function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod <= 0n) {
    throw new RangeError('법(mod)은 양의 정수여야 합니다.');
  }
  if (exp < 0n) {
    throw new RangeError('지수(exp)는 0 이상의 정수여야 합니다.');
  }
  if (mod === 1n) {
    return 0n;
  }
  let result = 1n;
  let currentBase = ((base % mod) + mod) % mod;
  let currentExp = exp;

  while (currentExp > 0n) {
    if ((currentExp & 1n) === 1n) {
      result = (result * currentBase) % mod;
    }
    currentExp >>= 1n;
    if (currentExp > 0n) {
      currentBase = (currentBase * currentBase) % mod;
    }
  }
  return result;
}

export function modInverse(e: bigint, phi: bigint): bigint | null {
  if (phi <= 1n) {
    return null;
  }
  const a = ((e % phi) + phi) % phi;
  if (a === 0n) {
    return null;
  }

  let oldR = a;
  let r = phi;
  let oldS = 1n;
  let s = 0n;

  while (r !== 0n) {
    const q = oldR / r;
    const nextR = oldR - q * r;
    oldR = r;
    r = nextR;

    const nextS = oldS - q * s;
    oldS = s;
    s = nextS;
  }

  if (oldR !== 1n) {
    return null;
  }
  return ((oldS % phi) + phi) % phi;
}

export function isPrimeBigInt(n: bigint): boolean {
  if (n < 2n) {
    return false;
  }
  if (n === 2n || n === 3n) {
    return true;
  }
  if (n % 2n === 0n || n % 3n === 0n) {
    return false;
  }
  for (let i = 5n; i * i <= n; i += 6n) {
    if (n % i === 0n || n % (i + 2n) === 0n) {
      return false;
    }
  }
  return true;
}

export interface RsaKeyPair {
  p: bigint;
  q: bigint;
  n: bigint;
  phi: bigint;
  e: bigint;
  d: bigint;
}

const PREFERRED_PUBLIC_EXPONENTS: readonly bigint[] = [
  7n,
  5n,
  3n,
  11n,
  13n,
  17n,
  19n,
  23n,
  65537n,
];

export function buildRsaDemo(
  p: bigint,
  q: bigint,
  preferredE?: bigint,
): RsaKeyPair {
  if (p === q) {
    throw new RangeError('RSA의 두 소수 p와 q는 서로 달라야 합니다.');
  }
  if (!isPrimeBigInt(p) || !isPrimeBigInt(q)) {
    throw new RangeError('RSA의 p와 q는 모두 소수여야 합니다.');
  }

  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  if (phi <= 2n) {
    throw new RangeError('p와 q가 너무 작아 공개 지수 e를 선택할 수 없습니다.');
  }

  if (preferredE !== undefined) {
    if (preferredE <= 1n || preferredE >= phi) {
      throw new RangeError('공개 지수 e는 1보다 크고 φ(n)보다 작아야 합니다.');
    }
    const d = modInverse(preferredE, phi);
    if (d === null) {
      throw new RangeError('공개 지수 e는 φ(n)과 서로소여야 합니다.');
    }
    return { p, q, n, phi, e: preferredE, d };
  }

  // Prefer educational small e with d !== e so public and private keys are visibly distinct
  for (const cand of PREFERRED_PUBLIC_EXPONENTS) {
    if (cand > 1n && cand < phi && gcdBigInt(cand, phi) === 1n) {
      const d = modInverse(cand, phi);
      if (d !== null && d !== cand) {
        return { p, q, n, phi, e: cand, d };
      }
    }
  }

  for (let cand = 3n; cand < phi; cand += 2n) {
    if (gcdBigInt(cand, phi) === 1n) {
      const d = modInverse(cand, phi);
      if (d !== null && d !== cand) {
        return { p, q, n, phi, e: cand, d };
      }
    }
  }

  // Fallback when every coprime exponent is self-inverse (e.g. p=3, q=5, phi=8)
  for (let cand = 3n; cand < phi; cand += 2n) {
    if (gcdBigInt(cand, phi) === 1n) {
      const d = modInverse(cand, phi);
      if (d !== null) {
        return { p, q, n, phi, e: cand, d };
      }
    }
  }

  throw new RangeError('유효한 RSA 공개 지수 e를 찾을 수 없습니다.');
}

export function rsaEncrypt(m: bigint, e: bigint, n: bigint): bigint {
  if (n <= 1n) {
    throw new RangeError('모듈러스 n은 2 이상이어야 합니다.');
  }
  if (e <= 0n) {
    throw new RangeError('공개 지수 e는 양의 정수여야 합니다.');
  }
  if (m < 0n || m >= n) {
    throw new RangeError(
      `평문 정수 m(${m.toString()})은 0 이상 n(${n.toString()}) 미만이어야 합니다.`,
    );
  }
  return modPow(m, e, n);
}

export function rsaDecrypt(c: bigint, d: bigint, n: bigint): bigint {
  if (n <= 1n) {
    throw new RangeError('모듈러스 n은 2 이상이어야 합니다.');
  }
  if (d <= 0n) {
    throw new RangeError('개인 지수 d는 양의 정수여야 합니다.');
  }
  if (c < 0n || c >= n) {
    throw new RangeError(
      `암호문 정수 c(${c.toString()})은 0 이상 n(${n.toString()}) 미만이어야 합니다.`,
    );
  }
  return modPow(c, d, n);
}

export interface SymmetricXorResult {
  plaintext: number;
  key: number;
  ciphertext: number;
  decrypted: number;
  matches: boolean;
  bitWidth: number;
  plaintextBin: string;
  keyBin: string;
  ciphertextBin: string;
}

export function symmetricXorDemo(
  messageNum: number,
  symKey: number,
): SymmetricXorResult {
  const m = Number.isFinite(messageNum)
    ? Math.min(0xffffffff, Math.max(0, Math.trunc(messageNum))) >>> 0
    : 0;
  const k = Number.isFinite(symKey)
    ? Math.min(255, Math.max(1, Math.trunc(symKey))) >>> 0
    : 7;
  const ciphertext = (m ^ k) >>> 0;
  const decrypted = (ciphertext ^ k) >>> 0;
  const maxVal = Math.max(m, k, ciphertext, 1);
  const bitWidth = Math.max(8, maxVal.toString(2).length);

  return {
    plaintext: m,
    key: k,
    ciphertext,
    decrypted,
    matches: decrypted === m,
    bitWidth,
    plaintextBin: m.toString(2).padStart(bitWidth, '0'),
    keyBin: k.toString(2).padStart(bitWidth, '0'),
    ciphertextBin: ciphertext.toString(2).padStart(bitWidth, '0'),
  };
}

// ============================================================================
// 4. Synchronous FIPS 180-4 SHA-256 & Avalanche Comparison
// ============================================================================

const SHA256_INIT: readonly number[] = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

const SHA256_K: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr32(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

const utf8Encoder = new TextEncoder();

/**
 * Pure synchronous FIPS 180-4 SHA-256 digest (lowercase 64-char hex).
 * Encodes string inputs as UTF-8 bytes via TextEncoder.
 */
export function sha256Hex(input: string): string {
  const bytes = utf8Encoder.encode(input);
  const byteLen = bytes.length;
  const paddedLen = Math.ceil((byteLen + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[byteLen] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLen = BigInt(byteLen) * 8n;
  view.setUint32(paddedLen - 8, Number((bitLen >> 32n) & 0xffffffffn), false);
  view.setUint32(paddedLen - 4, Number(bitLen & 0xffffffffn), false);

  let h0 = SHA256_INIT[0];
  let h1 = SHA256_INIT[1];
  let h2 = SHA256_INIT[2];
  let h3 = SHA256_INIT[3];
  let h4 = SHA256_INIT[4];
  let h5 = SHA256_INIT[5];
  let h6 = SHA256_INIT[6];
  let h7 = SHA256_INIT[7];

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => (word >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

export function utf8ByteLength(input: string): number {
  return utf8Encoder.encode(input).length;
}

export interface HashAvalancheResult {
  flippedBits: number;
  totalBits: 256;
  ratioPercent: number;
  bitDiffs: boolean[];
  nibbleDiffs: boolean[];
  flippedNibbles: number;
}

function parseHexNibble(ch: string | undefined): number {
  if (!ch) {
    return 0;
  }
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) {
    return code - 48;
  }
  if (code >= 97 && code <= 102) {
    return code - 87;
  }
  if (code >= 65 && code <= 70) {
    return code - 55;
  }
  return 0;
}

export function compareHashAvalanche(
  hexA: string,
  hexB: string,
): HashAvalancheResult {
  const normA = hexA.padEnd(64, '0').slice(0, 64);
  const normB = hexB.padEnd(64, '0').slice(0, 64);

  const bitDiffs = new Array<boolean>(256);
  const nibbleDiffs = new Array<boolean>(64);
  let flippedBits = 0;
  let flippedNibbles = 0;

  for (let i = 0; i < 64; i += 1) {
    const nibA = parseHexNibble(normA[i]);
    const nibB = parseHexNibble(normB[i]);
    const xor = nibA ^ nibB;
    const nibChanged = xor !== 0;
    nibbleDiffs[i] = nibChanged;
    if (nibChanged) {
      flippedNibbles += 1;
    }
    for (let bit = 0; bit < 4; bit += 1) {
      const changed = (xor & (8 >> bit)) !== 0;
      bitDiffs[i * 4 + bit] = changed;
      if (changed) {
        flippedBits += 1;
      }
    }
  }

  return {
    flippedBits,
    totalBits: 256,
    ratioPercent: Math.round((flippedBits / 256) * 1000) / 10,
    bitDiffs,
    nibbleDiffs,
    flippedNibbles,
  };
}

// ============================================================================
// 5. Educational Digital Signature Demo (SHA-256 + RSA)
// ============================================================================

export interface DigitalSignatureDemo {
  originalDoc: string;
  transmittedDoc: string;
  tampered: boolean;
  originalHash: string;
  receivedHash: string;
  originalDigestPrefix: string;
  receivedDigestPrefix: string;
  originalDigestMod: bigint;
  receivedDigestMod: bigint;
  signature: bigint;
  verifiedDigestMod: bigint;
  isValid: boolean;
  securityNote: string;
}

function chooseTamperedDoc(
  docText: string,
  originalDigestMod: bigint,
  modN: bigint,
): string {
  const baseCandidates = [
    docText.endsWith('!') ? `${docText.slice(0, -1)}?` : `${docText}!`,
    `${docText} (변조)`,
    `${docText}#`,
    `${docText}.`,
  ];

  for (const cand of baseCandidates) {
    if (cand === docText) {
      continue;
    }
    const digest = sha256Hex(cand);
    const digestMod = BigInt(`0x${digest.slice(0, 8)}`) % modN;
    if (digestMod !== originalDigestMod) {
      return cand;
    }
  }

  for (let i = 1; i <= 32; i += 1) {
    const cand = `${docText} [변조${i}]`;
    const digest = sha256Hex(cand);
    const digestMod = BigInt(`0x${digest.slice(0, 8)}`) % modN;
    if (digestMod !== originalDigestMod) {
      return cand;
    }
  }

  return `${docText}!`;
}

export function buildDigitalSignatureDemo(
  docText: string,
  rsa: RsaKeyPair,
  tamperDoc: boolean,
): DigitalSignatureDemo {
  const originalHash = sha256Hex(docText);
  const originalDigestPrefix = originalHash.slice(0, 8);
  const originalDigestMod = BigInt(`0x${originalDigestPrefix}`) % rsa.n;
  const signature = modPow(originalDigestMod, rsa.d, rsa.n);
  const verifiedDigestMod = modPow(signature, rsa.e, rsa.n);

  const transmittedDoc = tamperDoc
    ? chooseTamperedDoc(docText, originalDigestMod, rsa.n)
    : docText;
  const receivedHash = sha256Hex(transmittedDoc);
  const receivedDigestPrefix = receivedHash.slice(0, 8);
  const receivedDigestMod = BigInt(`0x${receivedDigestPrefix}`) % rsa.n;
  const isValid = verifiedDigestMod === receivedDigestMod;

  return {
    originalDoc: docText,
    transmittedDoc,
    tampered: tamperDoc,
    originalHash,
    receivedHash,
    originalDigestPrefix,
    receivedDigestPrefix,
    originalDigestMod,
    receivedDigestMod,
    signature,
    verifiedDigestMod,
    isValid,
    securityNote:
      '이 데모는 계산 과정을 눈으로 확인하기 위해 작은 소수와 해시 앞 32비트(mod n)를 사용합니다. 실제 보안 환경의 RSA는 2048비트 이상 소수와 OAEP(암호화)·PSS(전자 서명) 패딩을 함께 사용합니다.',
  };
}
