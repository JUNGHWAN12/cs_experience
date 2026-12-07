import { useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronDown, KeyRound, Lock, Unlock } from 'lucide-react';
import type { LabExperimentSummary } from '../../types';
import {
  ALPHABET,
  CIPHER_META,
  MAX_RAILS,
  MAX_TEXT_LENGTH,
  MIN_RAILS,
  buildColumnarGrid,
  buildRailFenceGrid,
  buildVigenereSteps,
  caesarTransform,
  clampText,
  columnarDecrypt,
  columnarEncrypt,
  computeLetterFrequencies,
  normalizeColumnarKey,
  normalizeShift,
  railFenceDecrypt,
  railFenceEncrypt,
  rankCaesarCandidates,
  sanitizeVigenereKey,
  vigenereTransform,
  type CipherDirection,
  type CipherKind,
} from '../engine';

export interface ClassicalParams {
  cipher: CipherKind;
  shift: number;
  vigenereKey: string;
  rails: number;
  colKey: string;
  text: string;
  direction: CipherDirection;
}

export const DEFAULT_CLASSICAL_PARAMS: ClassicalParams = {
  cipher: 'caesar',
  shift: 3,
  vigenereKey: 'INFO',
  rails: 3,
  colKey: '3142',
  text: 'HELLO INFORMATION WORLD',
  direction: 'encrypt',
};

const ALL_CIPHERS: readonly CipherKind[] = [
  'caesar',
  'vigenere',
  'rail-fence',
  'columnar',
];

const SAMPLE_TEXTS: readonly { id: string; label: string; text: string }[] = [
  {
    id: 'info',
    label: 'HELLO INFORMATION WORLD',
    text: 'HELLO INFORMATION WORLD',
  },
  {
    id: 'pangram',
    label: '영문 빈도 분석용 문장',
    text: 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG',
  },
  {
    id: 'korean-mix',
    label: '한글 혼합 (Hello 정보 2026!)',
    text: 'Hello 정보 보안 2026!',
  },
];

const COLUMNAR_KEY_PRESETS: readonly string[] = ['3142', 'KEY', 'INFO'];

const REAL_WORLD_USAGES: readonly {
  title: string;
  category: string;
  detail: string;
}[] = [
  {
    title: 'HTTPS / TLS',
    category: '웹 통신 보호',
    detail:
      '공개키 방식으로 안전하게 세션 키를 교환한 뒤, 실제 웹 페이지 데이터는 빠른 대칭키 암호(AES 등)로 암호화해 전송합니다.',
  },
  {
    title: 'Wi-Fi WPA3',
    category: '무선 네트워크 보안',
    detail:
      '공용 공간의 무선 전파 도청을 막기 위해 기기와 공유기 사이의 패킷을 암호화하고 강력한 키 교환 절차를 적용합니다.',
  },
  {
    title: '비밀번호 해시 저장',
    category: '계정 정보 보호',
    detail:
      '서버는 사용자 비밀번호 원문을 저장하지 않고, 솔트(salt)를 더한 단방향 해시 값만 보관해 유출 시 역산을 방지합니다.',
  },
  {
    title: '전자 서명 인증서',
    category: '신원·무결성 검증',
    detail:
      '문서나 소프트웨어 업데이트 파일의 해시 값에 개인키로 서명해, 배포자 신원과 위변조 여부를 공개키로 검증합니다.',
  },
];

const MAX_VISUAL_CHARS = 36;
const MAX_VISUAL_COL_ROWS = 10;

function isCipherKind(value: unknown): value is CipherKind {
  return (
    value === 'caesar' ||
    value === 'vigenere' ||
    value === 'rail-fence' ||
    value === 'columnar'
  );
}

function isCipherDirection(value: unknown): value is CipherDirection {
  return value === 'encrypt' || value === 'decrypt';
}

function clampRailsUi(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(MAX_RAILS, Math.max(MIN_RAILS, Math.round(value)));
}

export function parseClassicalParams(
  raw: Record<string, unknown> | undefined,
): ClassicalParams {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_CLASSICAL_PARAMS };
  }
  const own = (key: string): unknown =>
    Object.hasOwn(raw, key) ? raw[key] : undefined;

  const rawCipher = own('cipher');
  const rawShift = own('shift');
  const rawVigenereKey = own('vigenereKey');
  const rawRails = own('rails');
  const rawColKey = own('colKey');
  const rawText = own('text');
  const rawDirection = own('direction');

  return {
    cipher: isCipherKind(rawCipher)
      ? rawCipher
      : DEFAULT_CLASSICAL_PARAMS.cipher,
    shift:
      typeof rawShift === 'number' && Number.isFinite(rawShift)
        ? normalizeShift(rawShift)
        : DEFAULT_CLASSICAL_PARAMS.shift,
    vigenereKey:
      typeof rawVigenereKey === 'string'
        ? rawVigenereKey.slice(0, 32)
        : DEFAULT_CLASSICAL_PARAMS.vigenereKey,
    rails: clampRailsUi(rawRails, DEFAULT_CLASSICAL_PARAMS.rails),
    colKey:
      typeof rawColKey === 'string'
        ? rawColKey.slice(0, 16)
        : DEFAULT_CLASSICAL_PARAMS.colKey,
    text:
      typeof rawText === 'string'
        ? clampText(rawText, MAX_TEXT_LENGTH)
        : DEFAULT_CLASSICAL_PARAMS.text,
    direction: isCipherDirection(rawDirection)
      ? rawDirection
      : DEFAULT_CLASSICAL_PARAMS.direction,
  };
}

export function classicalParamsToRecord(
  params: ClassicalParams,
): Record<string, unknown> {
  return {
    cipher: params.cipher,
    shift: params.shift,
    vigenereKey: params.vigenereKey,
    rails: params.rails,
    colKey: params.colKey,
    text: params.text,
    direction: params.direction,
  };
}

export function computeClassicalOutput(params: ClassicalParams): string {
  switch (params.cipher) {
    case 'caesar':
      return caesarTransform(params.text, params.shift, params.direction);
    case 'vigenere':
      return vigenereTransform(
        params.text,
        params.vigenereKey,
        params.direction,
      );
    case 'rail-fence':
      return params.direction === 'encrypt'
        ? railFenceEncrypt(params.text, params.rails)
        : railFenceDecrypt(params.text, params.rails);
    case 'columnar':
      return params.direction === 'encrypt'
        ? columnarEncrypt(params.text, params.colKey)
        : columnarDecrypt(params.text, params.colKey);
  }
}

export function describeClassicalKey(params: ClassicalParams): string {
  switch (params.cipher) {
    case 'caesar':
      return `이동 거리 k = ${normalizeShift(params.shift)}`;
    case 'vigenere': {
      const info = sanitizeVigenereKey(params.vigenereKey);
      return info.usedFallback ? `키워드 ${info.key} (기본 대체)` : `키워드 ${info.key}`;
    }
    case 'rail-fence':
      return `레일 ${params.rails}줄`;
    case 'columnar': {
      const info = normalizeColumnarKey(params.colKey);
      const orderText = info.ranks.map((r) => r + 1).join('-');
      return info.usedFallback
        ? `열 키 ${info.displayKey} (순서 ${orderText}, 기본 대체)`
        : `열 키 ${info.displayKey} (순서 ${orderText})`;
    }
  }
}

export function buildClassicalSummary(
  params: ClassicalParams,
  seed: number,
  outputText: string,
): LabExperimentSummary {
  const meta = CIPHER_META[params.cipher];
  const cipherForAnalysis =
    params.direction === 'encrypt' ? outputText : params.text;
  const freq = computeLetterFrequencies(cipherForAnalysis);
  const topCandidate = rankCaesarCandidates(cipherForAnalysis, 1)[0];

  const topFreqLetter = freq.items.reduce(
    (best, item) => (item.count > best.count ? item : best),
    freq.items[0],
  );

  return {
    labTitle: '암호화 & 해독 랩',
    presetLabel: '치환 · 전치 암호와 빈도 분석',
    seed,
    params: [
      { label: '암호 방식', value: `${meta.label} (${meta.family})` },
      {
        label: '변환 방향',
        value: params.direction === 'encrypt' ? '암호화' : '복호화',
      },
      { label: '적용 키', value: describeClassicalKey(params) },
      { label: '입력 길이', value: `${Array.from(params.text).length}자` },
    ],
    metrics: [
      {
        label: '출력 미리보기',
        value:
          outputText.length > 0
            ? outputText.slice(0, 36) + (outputText.length > 36 ? '…' : '')
            : '(빈 문자열)',
      },
      {
        label: '분석 영문자 수',
        value: `${freq.totalLetters}자`,
      },
      {
        label: '최빈 영문자',
        value:
          freq.totalLetters > 0
            ? `${topFreqLetter.letter} (${topFreqLetter.percent.toFixed(1)}%)`
            : '없음',
      },
      {
        label: '시저 해독 1순위',
        value: topCandidate
          ? `키 ${topCandidate.shift} (χ² = ${topCandidate.chiSquared.toFixed(1)})`
          : '영문자 필요',
      },
    ],
    observationNote: `${meta.label}(${describeClassicalKey(params)})로 ${params.direction === 'encrypt' ? '암호화' : '복호화'}를 수행했습니다.`,
    reproduceUrl: '',
  };
}

function renderVisibleChar(ch: string): string {
  return ch === ' ' ? '␣' : ch;
}

interface ClassicalCiphersPresetProps {
  params: ClassicalParams;
  presentationMode: boolean;
  onUpdate: (updater: (prev: ClassicalParams) => ClassicalParams) => void;
}

export function ClassicalCiphersPreset({
  params,
  presentationMode,
  onUpdate,
}: ClassicalCiphersPresetProps) {
  const meta = CIPHER_META[params.cipher];
  const outputText = useMemo(() => computeClassicalOutput(params), [params]);
  const vigenereInfo = useMemo(
    () => sanitizeVigenereKey(params.vigenereKey),
    [params.vigenereKey],
  );
  const columnarInfo = useMemo(
    () => normalizeColumnarKey(params.colKey),
    [params.colKey],
  );

  const normalizedShift = normalizeShift(params.shift);
  const [shiftDraft, setShiftDraft] = useState<{
    baseShift: number;
    text: string;
  } | null>(null);
  const shiftInputValue =
    shiftDraft !== null && shiftDraft.baseShift === normalizedShift
      ? shiftDraft.text
      : String(normalizedShift);
  const cipherForAnalysis =
    params.direction === 'encrypt' ? outputText : params.text;

  const frequencyResult = useMemo(
    () => computeLetterFrequencies(cipherForAnalysis),
    [cipherForAnalysis],
  );
  const caesarCandidates = useMemo(
    () => rankCaesarCandidates(cipherForAnalysis, 5),
    [cipherForAnalysis],
  );

  const activeInputLetters = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < params.text.length; i += 1) {
      const ch = params.text[i].toUpperCase();
      if (ch >= 'A' && ch <= 'Z') {
        set.add(ch);
      }
    }
    return set;
  }, [params.text]);

  const charCount = useMemo(() => Array.from(params.text).length, [params.text]);
  const visualSliceText = useMemo(
    () => Array.from(params.text).slice(0, MAX_VISUAL_CHARS).join(''),
    [params.text],
  );

  const vigenereSteps = useMemo(
    () =>
      params.cipher === 'vigenere'
        ? buildVigenereSteps(
            visualSliceText,
            params.vigenereKey,
            params.direction,
          )
        : [],
    [params.cipher, visualSliceText, params.vigenereKey, params.direction],
  );

  const railFenceGrid = useMemo(
    () =>
      params.cipher === 'rail-fence'
        ? buildRailFenceGrid(params.text, params.rails, params.direction)
        : null,
    [params.cipher, params.text, params.rails, params.direction],
  );

  const columnarGrid = useMemo(
    () =>
      params.cipher === 'columnar'
        ? buildColumnarGrid(params.text, params.colKey, params.direction)
        : null,
    [params.cipher, params.text, params.colKey, params.direction],
  );

  const hasNonLatin = useMemo(
    () => /[^A-Za-z0-9\s.,!?'"():;\-/]/.test(params.text),
    [params.text],
  );

  const maxFreqPercent = useMemo(() => {
    let maxVal = 14;
    for (const item of frequencyResult.items) {
      if (item.percent > maxVal) {
        maxVal = item.percent;
      }
      if (item.standardPercent > maxVal) {
        maxVal = item.standardPercent;
      }
    }
    return Math.ceil(maxVal / 5) * 5;
  }, [frequencyResult.items]);

  const handleSwapOutputToInput = () => {
    onUpdate((prev) => ({
      ...prev,
      text: clampText(outputText, MAX_TEXT_LENGTH),
      direction: prev.direction === 'encrypt' ? 'decrypt' : 'encrypt',
    }));
  };

  const handleApplyCandidateShift = (candidateShift: number) => {
    setShiftDraft(null);
    onUpdate((prev) => ({
      ...prev,
      cipher: 'caesar',
      shift: candidateShift,
      text: clampText(cipherForAnalysis, MAX_TEXT_LENGTH),
      direction: 'decrypt',
    }));
  };

  const isEncrypt = params.direction === 'encrypt';

  return (
    <div className="space-y-5">
      {/* 1-line Basic Terminology Strip */}
      <div
        aria-label="암호화 기본 용어 흐름"
        className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#e9edf7] px-4 py-2.5 text-[14px] text-[#111111]"
      >
        <span className="rounded-[var(--r-sm)] bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium text-[#1a4be0]">
          기본 용어
        </span>
        <span className="font-medium">평문</span>
        <span aria-hidden="true" className="text-[#595959]">
          →
        </span>
        <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium">
          [암호화 + 키]
        </span>
        <span aria-hidden="true" className="text-[#595959]">
          →
        </span>
        <span className="font-medium text-[#1a4be0]">암호문</span>
        <span aria-hidden="true" className="text-[#595959]">
          →
        </span>
        <span className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium">
          [복호화 + 키]
        </span>
        <span aria-hidden="true" className="text-[#595959]">
          →
        </span>
        <span className="font-medium">평문</span>
      </div>

      {/* Controls Bar */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          {/* Cipher Switcher */}
          <div className="space-y-1.5">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              고전 암호 방식 (치환 · 전치)
            </span>
            <div
              role="group"
              aria-label="고전 암호 방식 선택"
              className="flex flex-wrap gap-2"
            >
              {ALL_CIPHERS.map((cipherId) => {
                const info = CIPHER_META[cipherId];
                const active = params.cipher === cipherId;
                return (
                  <button
                    key={cipherId}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdate((prev) => ({ ...prev, cipher: cipherId }))
                    }
                    className={[
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]',
                    ].join(' ')}
                  >
                    <span>{info.shortLabel}</span>
                    <span
                      className={[
                        'rounded px-1.5 py-0.5 text-[13px]',
                        active
                          ? 'bg-[#ffffff] text-[#1a4be0]'
                          : 'bg-[#f4f4f4] text-[#595959]',
                      ].join(' ')}
                    >
                      {info.family === '치환 암호' ? '치환' : '전치'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direction Toggle */}
          <div className="space-y-1.5">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              변환 방향
            </span>
            <div
              role="group"
              aria-label="암호화 또는 복호화 선택"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={isEncrypt}
                onClick={() =>
                  onUpdate((prev) => ({ ...prev, direction: 'encrypt' }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                  isEncrypt
                    ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]',
                ].join(' ')}
              >
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>암호화</span>
              </button>
              <button
                type="button"
                aria-pressed={!isEncrypt}
                onClick={() =>
                  onUpdate((prev) => ({ ...prev, direction: 'decrypt' }))
                }
                className={[
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                  !isEncrypt
                    ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]',
                ].join(' ')}
              >
                <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>복호화</span>
              </button>
            </div>
          </div>
        </div>

        {/* Selected Cipher Description */}
        <p className="m-0 text-base leading-relaxed text-[var(--p-muted)]">
          <span className="mr-2 inline-block rounded-[var(--r-sm)] bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium text-[#1a4be0]">
            {meta.family}
          </span>
          {meta.description}
        </p>

        {/* Key Controls */}
        <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
          {params.cipher === 'caesar' && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex flex-1 flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-[#1a4be0]" aria-hidden="true" />
                    시저 이동 거리 (키 k, 0~25)
                  </span>
                  <span className="tabular-nums font-mono text-[15px] font-semibold text-[#1a4be0]">
                    k = {normalizedShift}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="시저 이동 거리 슬라이더"
                  min={0}
                  max={25}
                  value={normalizedShift}
                  onChange={(e) => {
                    const nextShift = normalizeShift(Number(e.target.value));
                    setShiftDraft(null);
                    onUpdate((prev) => ({ ...prev, shift: nextShift }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>

              <label className="flex w-full flex-col gap-1.5 text-[14px] font-medium text-[#111111] sm:w-36">
                <span>직접 입력 (음수 가능)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="시저 이동 거리 숫자 입력"
                  value={shiftInputValue}
                  onChange={(e) => {
                    const rawText = e.target.value;
                    if (rawText === '' || rawText === '-' || rawText === '+') {
                      setShiftDraft({
                        baseShift: normalizedShift,
                        text: rawText,
                      });
                      return;
                    }
                    const trimmed = rawText.trim();
                    if (/^[+-]?\d+$/.test(trimmed)) {
                      const parsed = Number.parseInt(trimmed, 10);
                      if (Number.isFinite(parsed)) {
                        const nextShift = normalizeShift(parsed);
                        setShiftDraft({
                          baseShift: nextShift,
                          text: trimmed,
                        });
                        onUpdate((prev) => ({
                          ...prev,
                          shift: nextShift,
                        }));
                      }
                    }
                  }}
                  onBlur={() => setShiftDraft(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setShiftDraft(null);
                    }
                  }}
                  className="tabular-nums min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
              </label>
            </div>
          )}

          {params.cipher === 'vigenere' && (
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="flex flex-1 flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-[#1a4be0]" aria-hidden="true" />
                    비즈네르 키워드 (영문자 A–Z)
                  </span>
                  <input
                    type="text"
                    aria-label="비즈네르 키워드 입력"
                    maxLength={32}
                    value={params.vigenereKey}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        vigenereKey: e.target.value.slice(0, 32),
                      }))
                    }
                    placeholder="예: INFO"
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                  />
                </label>
                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2 text-[14px] text-[#111111]">
                  적용 키:{' '}
                  <code className="font-mono font-semibold text-[#1a4be0]">
                    {vigenereInfo.key}
                  </code>{' '}
                  <span className="tabular-nums text-[13px] text-[#595959]">
                    ({vigenereInfo.key.length}자 반복)
                  </span>
                </div>
              </div>
              {vigenereInfo.usedFallback && (
                <p
                  role="status"
                  className="m-0 rounded-[var(--r-sm)] bg-[#e9edf7] px-3 py-2 text-[14px] text-[#111111]"
                >
                  영문자(A–Z)가 없어 임시 키 <code className="font-mono font-semibold">A</code>(이동 거리 0)를 적용했습니다.
                </p>
              )}
            </div>
          )}

          {params.cipher === 'rail-fence' && (
            <div className="space-y-2">
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-[#1a4be0]" aria-hidden="true" />
                    레일(줄) 수 ({MIN_RAILS}~{MAX_RAILS})
                  </span>
                  <span className="tabular-nums font-mono text-[15px] font-semibold text-[#1a4be0]">
                    {params.rails}줄
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="레일 수 슬라이더"
                  min={MIN_RAILS}
                  max={MAX_RAILS}
                  value={params.rails}
                  onChange={(e) => {
                    const nextRails = clampRailsUi(
                      Number(e.target.value),
                      params.rails,
                    );
                    onUpdate((prev) => ({ ...prev, rails: nextRails }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>
              {charCount > 0 && params.rails >= charCount && (
                <p className="m-0 text-[14px] text-[#595959]">
                  레일 수({params.rails})가 문장 길이({charCount}자) 이상이므로 글자 순서가 바뀌지 않습니다.
                </p>
              )}
            </div>
          )}

          {params.cipher === 'columnar' && (
            <div className="space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="flex flex-1 flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-[#1a4be0]" aria-hidden="true" />
                    열 전치 키 (숫자 또는 영문 2~8자)
                  </span>
                  <input
                    type="text"
                    aria-label="열 전치 키 입력"
                    maxLength={16}
                    value={params.colKey}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        colKey: e.target.value.slice(0, 16),
                      }))
                    }
                    placeholder="예: 3142 또는 KEY"
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COLUMNAR_KEY_PRESETS.map((presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        onUpdate((prev) => ({ ...prev, colKey: presetKey }))
                      }
                      className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#f4f4f4] px-3 font-mono text-[14px] font-medium text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]"
                    >
                      {presetKey}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[14px] text-[#595959]">
                <span>
                  적용 키:{' '}
                  <code className="font-mono font-semibold text-[#1a4be0]">
                    {columnarInfo.displayKey}
                  </code>
                </span>
                <span>·</span>
                <span className="tabular-nums">
                  열 읽기 순서:{' '}
                  <code className="font-mono text-[#111111]">
                    {columnarInfo.readOrder
                      .map(
                        (colIdx) =>
                          `${columnarInfo.labels[colIdx]}(${colIdx + 1}열)`,
                      )
                      .join(' → ')}
                  </code>
                </span>
              </div>
              {columnarInfo.usedFallback && (
                <p
                  role="status"
                  className="m-0 rounded-[var(--r-sm)] bg-[#e9edf7] px-3 py-2 text-[14px] text-[#111111]"
                >
                  영문·숫자 2~8자가 필요해 임시 키 <code className="font-mono font-semibold">21</code>(2열 교환)을 적용했습니다.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Text Input & Sample Chips */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="crypto-classical-text"
              className="text-[14px] font-medium text-[#111111]"
            >
              {isEncrypt ? '평문 입력 (Plaintext)' : '암호문 입력 (Ciphertext)'}
            </label>
            <span className="tabular-nums font-mono text-[13px] text-[#595959]">
              {params.text.length} / {MAX_TEXT_LENGTH}자
            </span>
          </div>
          <textarea
            id="crypto-classical-text"
            aria-label={isEncrypt ? '평문 입력' : '암호문 입력'}
            rows={2}
            maxLength={MAX_TEXT_LENGTH}
            value={params.text}
            onChange={(e) =>
              onUpdate((prev) => ({
                ...prev,
                text: clampText(e.target.value, MAX_TEXT_LENGTH),
              }))
            }
            placeholder="암호화하거나 복호화할 문장을 입력하세요."
            className="w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 py-2.5 font-mono text-[15px] leading-relaxed text-[#111111]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-medium text-[#595959]">
              예시 문장:
            </span>
            {SAMPLE_TEXTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    text: sample.text,
                    direction: 'encrypt',
                  }))
                }
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#1a4be0] hover:text-[#1a4be0]"
              >
                {sample.label}
              </button>
            ))}
          </div>
          {hasNonLatin && (params.cipher === 'caesar' || params.cipher === 'vigenere') && (
            <p className="m-0 text-[14px] text-[#595959]">
              안내: 시저·비즈네르 치환 암호는 영문 알파벳(A–Z, a–z)만 이동시키며 한글·숫자·공백·기호는 그대로 통과시킵니다.
            </p>
          )}
        </div>
      </div>

      {/* Input -> Output Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[#111111]'
                  : 'text-[16px] font-medium text-[#111111]'
              }
            >
              {isEncrypt ? '입력 · 평문' : '입력 · 암호문'}
            </h2>
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#f4f4f4] px-2 py-0.5 font-mono text-[13px] text-[#595959]">
              {charCount}자
            </span>
          </div>
          <div className="min-h-[3.5rem] break-all rounded-[var(--r-sm)] bg-[#f4f4f4] p-3 font-mono text-[15px] leading-relaxed text-[#111111]">
            {params.text.length > 0 ? (
              params.text
            ) : (
              <span className="text-[#595959]">(비어 있음)</span>
            )}
          </div>
        </article>

        <article className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#ffffff] p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[#1a4be0]'
                  : 'text-[16px] font-medium text-[#1a4be0]'
              }
            >
              {isEncrypt ? '결과 · 암호문' : '결과 · 복호화된 평문'}
            </h2>
            <button
              type="button"
              onClick={handleSwapOutputToInput}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#f4f4f4] px-3 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#1a4be0] hover:text-[#1a4be0]"
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isEncrypt ? '암호문으로 복호화 검증' : '평문으로 다시 암호화'}</span>
            </button>
          </div>
          <div
            data-testid="classical-output"
            aria-live="polite"
            className="min-h-[3.5rem] break-all rounded-[var(--r-sm)] bg-[#e9edf7] p-3 font-mono text-[15px] leading-relaxed font-medium text-[#111111]"
          >
            {outputText.length > 0 ? (
              outputText
            ) : (
              <span className="font-normal text-[#595959]">(비어 있음)</span>
            )}
          </div>
        </article>
      </div>

      {/* Visual Mechanism View */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[#111111]'
                : 'text-[16px] font-medium text-[#111111]'
            }
          >
            변환 원리 시각화 · {meta.shortLabel}
          </h2>
          <span className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-2.5 py-1 text-[13px] font-medium text-[#595959]">
            {describeClassicalKey(params)}
          </span>
        </div>

        {/* Caesar Mapping Strip */}
        {params.cipher === 'caesar' && (
          <div className="space-y-2">
            <p className="m-0 text-base text-[#595959]">
              알파벳 26글자가{' '}
              <span className="font-medium text-[#111111]">
                {isEncrypt ? `+${normalizedShift}` : `-${normalizedShift}`}칸
              </span>{' '}
              이동해 1:1로 대응합니다. 입력에 포함된 문자는 파란색으로 강조됩니다.
            </p>
            <div className="overflow-x-auto pb-1">
              <table className="w-full min-w-[680px] border-collapse text-center font-mono text-[13px]">
                <tbody>
                  <tr>
                    <th
                      scope="row"
                      className="w-16 border border-[var(--p-line)] bg-[#f4f4f4] px-2 py-2 text-left font-sans text-[13px] font-medium text-[#111111]"
                    >
                      {isEncrypt ? '평문' : '암호문'}
                    </th>
                    {Array.from(ALPHABET).map((letter) => {
                      const used = activeInputLetters.has(letter);
                      return (
                        <td
                          key={`in-${letter}`}
                          className={[
                            'border border-[var(--p-line)] px-1 py-2 font-medium',
                            used
                              ? 'bg-[#e9edf7] text-[#1a4be0]'
                              : 'bg-[#ffffff] text-[#111111]',
                          ].join(' ')}
                        >
                          {letter}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="w-16 border border-[var(--p-line)] bg-[#f4f4f4] px-2 py-2 text-left font-sans text-[13px] font-medium text-[#1a4be0]"
                    >
                      {isEncrypt ? '암호문' : '평문'}
                    </th>
                    {Array.from(ALPHABET).map((letter) => {
                      const mapped = caesarTransform(
                        letter,
                        normalizedShift,
                        params.direction,
                      );
                      const used = activeInputLetters.has(letter);
                      return (
                        <td
                          key={`out-${letter}`}
                          className={[
                            'border border-[var(--p-line)] px-1 py-2 font-semibold',
                            used
                              ? 'bg-[#1a4be0] text-[#ffffff]'
                              : 'bg-[#f4f4f4] text-[#595959]',
                          ].join(' ')}
                        >
                          {mapped}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Vigenere Mapping Strip */}
        {params.cipher === 'vigenere' && (
          <div className="space-y-2">
            <p className="m-0 text-base text-[#595959]">
              영문자 위치에서만 키워드{' '}
              <code className="font-mono font-medium text-[#1a4be0]">
                {vigenereInfo.key}
              </code>
              의 인덱스가 1씩 증가하며, 공백·기호·한글은 키를 소모하지 않고 그대로 유지됩니다.
            </p>
            {vigenereSteps.length === 0 ? (
              <p className="m-0 rounded-[var(--r-sm)] bg-[#f4f4f4] p-3 text-[14px] text-[#595959]">
                문자를 입력하면 위치별 키 대응 표가 표시됩니다.
              </p>
            ) : (
              <div className="overflow-x-auto pb-1">
                <table className="border-collapse text-center font-mono text-[13px]">
                  <tbody>
                    <tr>
                      <th
                        scope="row"
                        className="whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#111111]"
                      >
                        입력
                      </th>
                      {vigenereSteps.map((step) => (
                        <td
                          key={`vi-${step.index}`}
                          className="min-w-[32px] border border-[var(--p-line)] bg-[#ffffff] px-1.5 py-2 text-[#111111]"
                        >
                          {renderVisibleChar(step.inputChar)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th
                        scope="row"
                        className="whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#595959]"
                      >
                        키 문자
                      </th>
                      {vigenereSteps.map((step) => (
                        <td
                          key={`vk-${step.index}`}
                          className={[
                            'min-w-[32px] border border-[var(--p-line)] px-1.5 py-2',
                            step.isLetter
                              ? 'bg-[#e9edf7] font-semibold text-[#1a4be0]'
                              : 'bg-[#f4f4f4] text-[#595959]',
                          ].join(' ')}
                        >
                          {step.keyChar ?? '·'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th
                        scope="row"
                        className="whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#595959]"
                      >
                        이동량
                      </th>
                      {vigenereSteps.map((step) => (
                        <td
                          key={`vs-${step.index}`}
                          className="tabular-nums min-w-[32px] border border-[var(--p-line)] bg-[#ffffff] px-1.5 py-1.5 text-[13px] text-[#595959]"
                        >
                          {step.shift === null
                            ? '유지'
                            : `${isEncrypt ? '+' : '-'}${step.shift}`}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th
                        scope="row"
                        className="whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#1a4be0]"
                      >
                        출력
                      </th>
                      {vigenereSteps.map((step) => (
                        <td
                          key={`vo-${step.index}`}
                          className={[
                            'min-w-[32px] border border-[var(--p-line)] px-1.5 py-2 font-semibold',
                            step.isLetter
                              ? 'bg-[#dbe5ff] text-[#111111]'
                              : 'bg-[#f4f4f4] text-[#595959]',
                          ].join(' ')}
                        >
                          {renderVisibleChar(step.outputChar)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            {charCount > MAX_VISUAL_CHARS && (
              <p className="m-0 text-[13px] text-[#595959]">
                시각화 표는 앞 {MAX_VISUAL_CHARS}글자만 표시하며, 실제 변환 결과에는 전체 {charCount}글자가 반영됩니다.
              </p>
            )}
          </div>
        )}

        {/* Rail Fence Zigzag Grid */}
        {params.cipher === 'rail-fence' && railFenceGrid && (
          <div className="space-y-2.5">
            <p className="m-0 text-base text-[#595959]">
              {isEncrypt
                ? '평문을 대각선 지그재그로 적은 뒤, 위쪽 레일부터 가로로 이어 읽어 암호문을 만듭니다.'
                : '암호문을 각 레일의 글자 수만큼 가로로 채운 뒤, 지그재그 경로를 따라 읽어 평문을 복원합니다.'}
            </p>
            {railFenceGrid.length === 0 ? (
              <p className="m-0 rounded-[var(--r-sm)] bg-[#f4f4f4] p-3 text-[14px] text-[#595959]">
                문자를 입력하면 지그재그 레일 격자가 표시됩니다.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto pb-1">
                  <table
                    data-testid="rail-fence-grid"
                    className="border-collapse text-center font-mono text-[13px]"
                  >
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-1.5 text-left font-sans text-[13px] font-medium text-[#595959]"
                        >
                          레일
                        </th>
                        {Array.from(
                          {
                            length: Math.min(
                              railFenceGrid.length,
                              MAX_VISUAL_CHARS,
                            ),
                          },
                          (_, idx) => (
                            <th
                              key={`col-${idx}`}
                              scope="col"
                              className="tabular-nums min-w-[30px] border border-[var(--p-line)] bg-[#f4f4f4] px-1 py-1.5 text-[13px] font-normal text-[#595959]"
                            >
                              {idx + 1}
                            </th>
                          ),
                        )}
                        {railFenceGrid.length > MAX_VISUAL_CHARS && (
                          <th
                            scope="col"
                            className="min-w-[32px] border border-[var(--p-line)] bg-[#f4f4f4] px-1.5 py-1.5 text-[13px] font-normal text-[#595959]"
                          >
                            …
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {railFenceGrid.rows.map((row, rowIdx) => (
                        <tr key={`rail-${rowIdx}`}>
                          <th
                            scope="row"
                            className="tabular-nums whitespace-nowrap border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#111111]"
                          >
                            레일 {rowIdx + 1}
                          </th>
                          {row
                            .slice(0, MAX_VISUAL_CHARS)
                            .map((cell, colIdx) => (
                              <td
                                key={`rf-${rowIdx}-${colIdx}`}
                                className={[
                                  'min-w-[30px] border border-[var(--p-line)] px-1 py-2',
                                  cell
                                    ? 'bg-[#e9edf7] font-semibold text-[#1a4be0]'
                                    : 'bg-[#ffffff] text-[#d4d4d4]',
                                ].join(' ')}
                              >
                                {cell ? (
                                  renderVisibleChar(cell.char)
                                ) : (
                                  <span aria-hidden="true">·</span>
                                )}
                              </td>
                            ))}
                          {railFenceGrid.length > MAX_VISUAL_CHARS && (
                            <td className="border border-[var(--p-line)] bg-[#f4f4f4] px-1.5 py-2 text-[#595959]">
                              <span aria-hidden="true">…</span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#595959]">
                  <span className="font-medium text-[#111111]">행별 읽기:</span>
                  {railFenceGrid.railStrings.map((chunk, idx) => {
                    const chunkChars = Array.from(chunk);
                    const isChunkTruncated = chunkChars.length > 18;
                    const displayChunk = (
                      isChunkTruncated
                        ? chunkChars.slice(0, 18).join('')
                        : chunk
                    ).replace(/ /g, '␣');
                    return (
                      <span
                        key={`chunk-${idx}`}
                        className="break-all rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-2 py-1 font-mono text-[13px] text-[#111111]"
                      >
                        R{idx + 1}:{' '}
                        {chunkChars.length > 0
                          ? `${displayChunk}${isChunkTruncated ? '…' : ''}`
                          : '∅'}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
            {charCount > MAX_VISUAL_CHARS && (
              <p className="m-0 text-[13px] text-[#595959]">
                지그재그 격자는 앞 {MAX_VISUAL_CHARS}글자만 표시하며, 실제 변환 결과에는 전체 {charCount}글자가 반영됩니다.
              </p>
            )}
          </div>
        )}

        {/* Columnar Matrix Table */}
        {params.cipher === 'columnar' && columnarGrid && (
          <div className="space-y-2.5">
            <p className="m-0 text-base text-[#595959]">
              평문을 가로 행으로 채운 뒤 키 정렬 순위(1순위→{columnarGrid.keyInfo.colCount}순위)에 따라 세로 열을 순서대로 읽습니다. 빈칸 패딩 없는 정확한 열 길이 계산으로 모든 문자열을 무손실 복호화합니다.
            </p>
            {columnarGrid.length === 0 ? (
              <p className="m-0 rounded-[var(--r-sm)] bg-[#f4f4f4] p-3 text-[14px] text-[#595959]">
                문자를 입력하면 열 전치 행렬 표가 표시됩니다.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto pb-1">
                  <table className="border-collapse text-center font-mono text-[14px]">
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#595959]"
                        >
                          키 / 순서
                        </th>
                        {columnarGrid.keyInfo.labels.map((label, colIdx) => (
                          <th
                            key={`ch-${colIdx}`}
                            scope="col"
                            className="min-w-[68px] border border-[var(--p-line)] bg-[#e9edf7] px-2.5 py-2 text-[#111111]"
                          >
                            <div className="font-mono text-[15px] font-semibold">
                              {label}
                            </div>
                            <div className="tabular-nums font-sans text-[13px] font-medium text-[#1a4be0]">
                              읽기 {columnarGrid.keyInfo.ranks[colIdx] + 1}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {columnarGrid.rows
                        .slice(0, MAX_VISUAL_COL_ROWS)
                        .map((row, rIdx) => (
                          <tr key={`cr-${rIdx}`}>
                            <th
                              scope="row"
                              className="tabular-nums border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-2 text-left font-sans text-[13px] font-medium text-[#595959]"
                            >
                              행 {rIdx + 1}
                            </th>
                            {row.map((cell, cIdx) => (
                              <td
                                key={`cc-${rIdx}-${cIdx}`}
                                className={[
                                  'border border-[var(--p-line)] px-2.5 py-2',
                                  cell !== null
                                    ? 'bg-[#ffffff] font-medium text-[#111111]'
                                    : 'bg-[#f4f4f4] text-[#595959]',
                                ].join(' ')}
                              >
                                {cell !== null ? renderVisibleChar(cell) : '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                {columnarGrid.rows.length > MAX_VISUAL_COL_ROWS && (
                  <p className="m-0 text-[13px] text-[#595959]">
                    표는 앞 {MAX_VISUAL_COL_ROWS}행만 표시하며(전체 {columnarGrid.rows.length}행), 실제 결과에는 모든 문자가 포함됩니다.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#595959]">
                  <span className="font-medium text-[#111111]">
                    열 결합 순서:
                  </span>
                  {columnarGrid.columnChunks.map((item) => {
                    const chunkChars = Array.from(item.chunk);
                    const isChunkTruncated = chunkChars.length > 14;
                    const displayChunk = (
                      isChunkTruncated
                        ? chunkChars.slice(0, 14).join('')
                        : item.chunk
                    ).replace(/ /g, '␣');
                    return (
                      <span
                        key={`colchunk-${item.colIdx}`}
                        className="break-all rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-2.5 py-1 font-mono text-[13px] text-[#111111]"
                      >
                        {item.rank}({item.label}): {displayChunk}
                        {isChunkTruncated ? '…' : ''}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </article>

      {/* Frequency Analysis & Caesar Cracker */}
      <article className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[#111111]'
                  : 'text-[16px] font-medium text-[#111111]'
              }
            >
              빈도 분석 해독기 (암호 해독)
            </h2>
            <p className="m-0 mt-1 text-base text-[#595959]">
              영어 문장에서는 <code className="font-mono text-[#111111]">E · T · A · O</code>가 자주 등장합니다. 현재{' '}
              <span className="font-medium text-[#111111]">암호문</span>의 영문자 빈도(파란색)와 영어 표준 빈도(회색)를 비교해 시저 암호 키를 추정합니다.
            </p>
          </div>
          <span className="tabular-nums rounded-[var(--r-sm)] bg-[#f4f4f4] px-2.5 py-1 text-[13px] font-medium text-[#111111]">
            분석 영문자 {frequencyResult.totalLetters}자
          </span>
        </div>

        {(params.cipher === 'rail-fence' || params.cipher === 'columnar') && (
          <p className="m-0 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] text-[#111111]">
            관찰 포인트: 전치 암호는 문자 자체를 바꾸지 않고 위치만 재배열하므로, 암호문의 A–Z 빈도 분포가 평문과 동일하게 유지됩니다.
          </p>
        )}
        {params.cipher === 'vigenere' && (
          <p className="m-0 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-2 text-[14px] text-[#111111]">
            관찰 포인트: 비즈네르 암호는 여러 이동 거리를 섞기 때문에 단일 문자 치환(시저)보다 빈도 봉우리가 완만해져 단순 시저 해독이 어려워집니다.
          </p>
        )}

        {/* Dual-bar SVG Legend */}
        <div className="flex flex-wrap items-center gap-5 text-[14px] text-[#595959]">
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]"
            />
            <span>현재 암호문 빈도 (%)</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 rounded-[3px] border border-[#595959] bg-[#d4d4d4]"
            />
            <span>영어 표준 빈도 (%)</span>
          </span>
        </div>

        {/* Dual-bar SVG Chart (non-interactive) */}
        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3">
          <svg
            role="img"
            aria-label={`암호문 영문자 A부터 Z까지의 빈도와 영어 표준 빈도를 비교한 이중 막대 그래프 (총 영문자 ${frequencyResult.totalLetters}자)`}
            viewBox="0 0 820 220"
            className="h-auto w-full min-w-[580px]"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 176 - ratio * 150;
              const labelVal = Math.round(maxFreqPercent * ratio);
              return (
                <g key={`grid-${ratio}`}>
                  <line
                    x1={42}
                    y1={y}
                    x2={806}
                    y2={y}
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth={1}
                  />
                  <text
                    x={36}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={12}
                    fill="#595959"
                  >
                    {labelVal}%
                  </text>
                </g>
              );
            })}

            {/* 26 dual bars */}
            {frequencyResult.items.map((item, idx) => {
              const slotWidth = 758 / 26;
              const baseX = 46 + idx * slotWidth;
              const barW = 10;
              const stdHeight = (item.standardPercent / maxFreqPercent) * 150;
              const obsHeight = (item.percent / maxFreqPercent) * 150;
              return (
                <g key={item.letter}>
                  <rect
                    x={baseX + 3}
                    y={176 - stdHeight}
                    width={barW}
                    height={Math.max(0, stdHeight)}
                    fill="#d4d4d4"
                    stroke="#595959"
                    strokeWidth={0.75}
                    rx={1.5}
                  >
                    <title>
                      {item.letter} 영어 표준: {item.standardPercent.toFixed(1)}%
                    </title>
                  </rect>
                  <rect
                    x={baseX + 3 + barW + 1.5}
                    y={176 - obsHeight}
                    width={barW}
                    height={Math.max(0, obsHeight)}
                    fill="#1a4be0"
                    rx={1.5}
                  >
                    <title>
                      {item.letter} 암호문: {item.count}회 ({item.percent.toFixed(1)}%)
                    </title>
                  </rect>
                  <text
                    x={baseX + slotWidth / 2}
                    y={198}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={item.count > 0 ? 600 : 400}
                    fill={item.count > 0 ? '#111111' : '#595959'}
                  >
                    {item.letter}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Top 5 Chi-Squared Caesar Shift Candidates */}
        <div className="space-y-2">
          <h3 className="text-[15px] font-medium text-[#111111]">
            시저 암호 후보 키 상위 5개 (카이제곱 χ² 거리 오름차순)
          </h3>
          {caesarCandidates.length === 0 ? (
            <p className="m-0 rounded-[var(--r-sm)] bg-[#f4f4f4] px-3.5 py-3 text-[14px] text-[#595959]">
              영문자(A–Z)가 1글자 이상 포함되어야 빈도 분석 후보 키를 계산할 수 있습니다.
            </p>
          ) : (
            <ul className="m-0 list-none space-y-2 p-0">
              {caesarCandidates.map((cand, rankIdx) => (
                <li
                  key={`cand-${cand.shift}`}
                  className={[
                    'flex flex-col gap-2 rounded-[var(--r-sm)] border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between',
                    rankIdx === 0
                      ? 'border-[#1a4be0] bg-[#e9edf7]'
                      : 'border-[var(--p-line)] bg-[#f4f4f4]',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-[14px]">
                      <span
                        className={[
                          'tabular-nums rounded px-2 py-0.5 text-[13px] font-medium',
                          rankIdx === 0
                            ? 'bg-[#1a4be0] text-[#ffffff]'
                            : 'bg-[#ffffff] text-[#111111]',
                        ].join(' ')}
                      >
                        {rankIdx + 1}순위
                      </span>
                      <span className="tabular-nums font-mono font-semibold text-[#111111]">
                        키 k = {cand.shift}
                      </span>
                      <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                        χ² = {cand.chiSquared.toFixed(2)}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[14px] text-[#111111]">
                      {cand.preview}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyCandidateShift(cand.shift)}
                    className={[
                      'inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      rankIdx === 0
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] hover:bg-[#111111] hover:border-[#111111]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]',
                    ].join(' ')}
                  >
                    키 {cand.shift}로 복호화 적용
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </article>

      {/* Collapsible Real-World Usage Examples */}
      <details className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4]">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[15px] font-medium text-[#111111]">
          <span>실생활 암호화 활용 사례 살펴보기 (HTTPS · Wi-Fi · 비밀번호 · 인증서)</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[#595959] transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--p-line)] bg-[#ffffff] p-4 sm:grid-cols-2 rounded-b-[var(--r-md)]">
          {REAL_WORLD_USAGES.map((usage) => (
            <div
              key={usage.title}
              className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[14px] font-semibold text-[#111111]">
                  {usage.title}
                </span>
                <span className="rounded bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium text-[#1a4be0]">
                  {usage.category}
                </span>
              </div>
              <p className="m-0 mt-1.5 text-base leading-relaxed text-[#595959]">
                {usage.detail}
              </p>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
