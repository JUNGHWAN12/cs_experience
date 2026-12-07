import { useMemo } from 'react';
import {
  FileSignature,
  Hash,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { LabExperimentSummary } from '../../types';
import {
  MAX_TEXT_LENGTH,
  PRIME_PAIR_OPTIONS,
  buildDigitalSignatureDemo,
  buildRsaDemo,
  clampText,
  compareHashAvalanche,
  getPrimePairOption,
  rsaDecrypt,
  rsaEncrypt,
  sha256Hex,
  symmetricXorDemo,
  utf8ByteLength,
  type ModernCryptoMode,
  type PrimePairId,
} from '../engine';

export interface ModernParams {
  mode: ModernCryptoMode;
  symKey: number;
  primePair: PrimePairId;
  messageNum: number;
  hashTextA: string;
  hashTextB: string;
  tamperDoc: boolean;
}

export const DEFAULT_MODERN_PARAMS: ModernParams = {
  mode: 'rsa-demo',
  symKey: 7,
  primePair: '11-17',
  messageNum: 42,
  hashTextA: '정보 보안',
  hashTextB: '정보 보안!',
  tamperDoc: false,
};

const MODE_OPTIONS: readonly {
  id: ModernCryptoMode;
  label: string;
}[] = [
  { id: 'rsa-demo', label: '대칭키 · 공개키(RSA)' },
  { id: 'signature', label: '전자 서명' },
  { id: 'sha256', label: 'SHA-256 해시 · 눈사태 효과' },
];

const DOC_SAMPLES: readonly string[] = [
  '정보 보안',
  '학생회 예산 100,000원 승인',
  '2026 수행평가 보고서 제출',
];

const HASH_SAMPLES: readonly { label: string; a: string; b: string }[] = [
  { label: '한글 1글자 추가', a: '정보 보안', b: '정보 보안!' },
  { label: '대소문자 1글자', a: 'Hello World', b: 'hello World' },
  { label: '빈 문자열 vs abc', a: '', b: 'abc' },
];

function isModernCryptoMode(value: unknown): value is ModernCryptoMode {
  return value === 'rsa-demo' || value === 'signature' || value === 'sha256';
}

function isPrimePairId(value: unknown): value is PrimePairId {
  return (
    value === '11-17' ||
    value === '13-19' ||
    value === '17-23' ||
    value === '29-31' ||
    value === '41-47'
  );
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function parseModernParams(
  raw: Record<string, unknown> | undefined,
): ModernParams {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_MODERN_PARAMS };
  }
  const own = (key: string): unknown =>
    Object.hasOwn(raw, key) ? raw[key] : undefined;

  const rawPrimePair = own('primePair');
  const rawMode = own('mode');
  const rawSymKey = own('symKey');
  const rawMessageNum = own('messageNum');
  const rawHashTextA = own('hashTextA');
  const rawHashTextB = own('hashTextB');
  const rawTamperDoc = own('tamperDoc');

  const primePair = isPrimePairId(rawPrimePair)
    ? rawPrimePair
    : DEFAULT_MODERN_PARAMS.primePair;
  const maxMessage = getPrimePairOption(primePair).n - 1;

  return {
    mode: isModernCryptoMode(rawMode) ? rawMode : DEFAULT_MODERN_PARAMS.mode,
    symKey: clampInt(rawSymKey, 1, 255, DEFAULT_MODERN_PARAMS.symKey),
    primePair,
    messageNum: clampInt(
      rawMessageNum,
      0,
      maxMessage,
      Math.min(DEFAULT_MODERN_PARAMS.messageNum, maxMessage),
    ),
    hashTextA:
      typeof rawHashTextA === 'string'
        ? clampText(rawHashTextA, MAX_TEXT_LENGTH)
        : DEFAULT_MODERN_PARAMS.hashTextA,
    hashTextB:
      typeof rawHashTextB === 'string'
        ? clampText(rawHashTextB, MAX_TEXT_LENGTH)
        : DEFAULT_MODERN_PARAMS.hashTextB,
    tamperDoc:
      typeof rawTamperDoc === 'boolean'
        ? rawTamperDoc
        : DEFAULT_MODERN_PARAMS.tamperDoc,
  };
}

export function modernParamsToRecord(
  params: ModernParams,
): Record<string, unknown> {
  return {
    mode: params.mode,
    symKey: params.symKey,
    primePair: params.primePair,
    messageNum: params.messageNum,
    hashTextA: params.hashTextA,
    hashTextB: params.hashTextB,
    tamperDoc: params.tamperDoc,
  };
}

function flipOneChar(source: string): string {
  if (source.length === 0) {
    return '!';
  }
  if (source.length < MAX_TEXT_LENGTH) {
    if (source.endsWith('!')) {
      return `${source.slice(0, -1)}?`;
    }
    return `${source}!`;
  }
  const chars = Array.from(source);
  const last = chars[chars.length - 1];
  chars[chars.length - 1] = last === '!' ? '?' : '!';
  return chars.join('');
}

export function buildModernSummary(
  params: ModernParams,
  seed: number,
): LabExperimentSummary {
  const pair = getPrimePairOption(params.primePair);
  const rsa = buildRsaDemo(pair.p, pair.q);

  if (params.mode === 'rsa-demo') {
    const safeMsg = Math.min(pair.n - 1, Math.max(0, Math.round(params.messageNum)));
    const sym = symmetricXorDemo(safeMsg, params.symKey);
    const cipher = rsaEncrypt(BigInt(safeMsg), rsa.e, rsa.n);
    const recovered = rsaDecrypt(cipher, rsa.d, rsa.n);

    return {
      labTitle: '암호화 & 해독 랩',
      presetLabel: '대칭키 · 공개키(RSA) · 해시 함수',
      seed,
      params: [
        { label: '탐구 모드', value: '대칭키 · 공개키(RSA)' },
        { label: '소수 쌍 (p, q)', value: pair.label },
        { label: '평문 정수 m', value: `${safeMsg} (0 ~ ${pair.n - 1})` },
        { label: '대칭키 k', value: `${sym.key}` },
      ],
      metrics: [
        {
          label: '대칭키 XOR 결과',
          value: `암호문 ${sym.ciphertext} → 복호문 ${sym.decrypted}`,
        },
        {
          label: 'RSA 공개키 (e, n)',
          value: `(${rsa.e.toString()}, ${rsa.n.toString()})`,
        },
        {
          label: 'RSA 개인키 (d, n)',
          value: `(${rsa.d.toString()}, ${rsa.n.toString()})`,
        },
        {
          label: 'RSA 암·복호화',
          value: `c = ${cipher.toString()} → m = ${recovered.toString()}`,
        },
      ],
      observationNote: `소수 p=${rsa.p.toString()}, q=${rsa.q.toString()}(n=${rsa.n.toString()})에서 공개키로 암호화한 ${cipher.toString()}이 개인키로 원래 평문 ${recovered.toString()}으로 복원되었습니다.`,
      reproduceUrl: '',
    };
  }

  if (params.mode === 'signature') {
    const sigDemo = buildDigitalSignatureDemo(
      params.hashTextA,
      rsa,
      params.tamperDoc,
    );
    return {
      labTitle: '암호화 & 해독 랩',
      presetLabel: '대칭키 · 공개키(RSA) · 해시 함수',
      seed,
      params: [
        { label: '탐구 모드', value: '전자 서명' },
        { label: '소수 쌍 (p, q)', value: pair.label },
        {
          label: '원본 문서 길이',
          value: `${Array.from(params.hashTextA).length}자 (${utf8ByteLength(params.hashTextA)}B)`,
        },
        {
          label: '위변조 설정',
          value: params.tamperDoc ? '전송 중 위변조 적용' : '원본 그대로 전송',
        },
      ],
      metrics: [
        {
          label: '원본 해시 요약 (mod n)',
          value: `${sigDemo.originalDigestMod.toString()}`,
        },
        {
          label: '전자 서명 s',
          value: `${sigDemo.signature.toString()}`,
        },
        {
          label: '수신 해시 요약 (mod n)',
          value: `${sigDemo.receivedDigestMod.toString()}`,
        },
        {
          label: '검증 판정',
          value: sigDemo.isValid
            ? '검증 성공 (무결성 일치)'
            : '서명 불일치 — 위변조 탐지',
        },
      ],
      observationNote: sigDemo.isValid
        ? '송신자의 개인키로 생성한 서명을 공개키로 복원한 값과 수신 문서의 해시 요약이 일치합니다.'
        : '전송 중 문서가 변경되어 수신 문서 해시 요약이 서명 복원값과 불일치합니다(위변조 탐지).',
      reproduceUrl: '',
    };
  }

  const hashA = sha256Hex(params.hashTextA);
  const hashB = sha256Hex(params.hashTextB);
  const diff = compareHashAvalanche(hashA, hashB);
  const bytesA = utf8ByteLength(params.hashTextA);
  const bytesB = utf8ByteLength(params.hashTextB);

  return {
    labTitle: '암호화 & 해독 랩',
    presetLabel: '대칭키 · 공개키(RSA) · 해시 함수',
    seed,
    params: [
      { label: '탐구 모드', value: 'SHA-256 해시 · 눈사태 효과' },
      { label: '원본 A 크기', value: `${Array.from(params.hashTextA).length}자 (${bytesA}B)` },
      { label: '비교 B 크기', value: `${Array.from(params.hashTextB).length}자 (${bytesB}B)` },
      {
        label: '입력 일치 여부',
        value: params.hashTextA === params.hashTextB ? '동일 입력' : '서로 다른 입력',
      },
    ],
    metrics: [
      { label: '출력 길이', value: '256비트 (16진수 64자리 고정)' },
      { label: '바뀐 비트 수', value: `${diff.flippedBits} / 256비트` },
      { label: '비트 변화율', value: `${diff.ratioPercent.toFixed(1)}%` },
      { label: '바뀐 16진수 자리', value: `${diff.flippedNibbles} / 64자리` },
    ],
    observationNote:
      params.hashTextA === params.hashTextB
        ? '입력이 완전히 같으면 SHA-256 해시 값도 256비트 모두 동일합니다(결정성).'
        : `입력 차이로 인해 256비트 중 ${diff.flippedBits}비트(${diff.ratioPercent.toFixed(1)}%)가 뒤바뀌었습니다(눈사태 효과).`,
    reproduceUrl: '',
  };
}

interface ModernCryptoHashPresetProps {
  params: ModernParams;
  presentationMode: boolean;
  onUpdate: (updater: (prev: ModernParams) => ModernParams) => void;
}

export function ModernCryptoHashPreset({
  params,
  presentationMode,
  onUpdate,
}: ModernCryptoHashPresetProps) {
  const pair = useMemo(
    () => getPrimePairOption(params.primePair),
    [params.primePair],
  );
  const rsa = useMemo(() => buildRsaDemo(pair.p, pair.q), [pair.p, pair.q]);
  const maxMessage = pair.n - 1;
  const safeMessageNum = Math.min(
    maxMessage,
    Math.max(0, Math.round(params.messageNum)),
  );

  const symResult = useMemo(
    () => symmetricXorDemo(safeMessageNum, params.symKey),
    [safeMessageNum, params.symKey],
  );

  const rsaCipher = useMemo(
    () => rsaEncrypt(BigInt(safeMessageNum), rsa.e, rsa.n),
    [safeMessageNum, rsa.e, rsa.n],
  );
  const rsaRecovered = useMemo(
    () => rsaDecrypt(rsaCipher, rsa.d, rsa.n),
    [rsaCipher, rsa.d, rsa.n],
  );

  const sigDemo = useMemo(
    () => buildDigitalSignatureDemo(params.hashTextA, rsa, params.tamperDoc),
    [params.hashTextA, rsa, params.tamperDoc],
  );

  const hashA = useMemo(() => sha256Hex(params.hashTextA), [params.hashTextA]);
  const hashB = useMemo(() => sha256Hex(params.hashTextB), [params.hashTextB]);
  const avalanche = useMemo(
    () => compareHashAvalanche(hashA, hashB),
    [hashA, hashB],
  );
  const bytesA = useMemo(
    () => utf8ByteLength(params.hashTextA),
    [params.hashTextA],
  );
  const bytesB = useMemo(
    () => utf8ByteLength(params.hashTextB),
    [params.hashTextB],
  );

  const handlePrimePairChange = (nextId: string) => {
    if (!isPrimePairId(nextId)) {
      return;
    }
    const nextMax = getPrimePairOption(nextId).n - 1;
    onUpdate((prev) => ({
      ...prev,
      primePair: nextId,
      messageNum: Math.min(nextMax, Math.max(0, prev.messageNum)),
    }));
  };

  return (
    <div className="space-y-5">
      {/* 3 Sub-mode Switcher */}
      <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <span className="mb-2 block text-[14px] font-medium text-[#111111]">
          현대 암호 · 해시 탐구 모드
        </span>
        <div
          role="group"
          aria-label="현대 암호 및 해시 하위 모드 선택"
          className="flex flex-wrap gap-2"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = params.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate((prev) => ({ ...prev, mode: opt.id }))}
                className={[
                  'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-4 text-[14px] font-medium transition-colors',
                  active
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]',
                ].join(' ')}
              >
                {opt.id === 'rsa-demo' && (
                  <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                {opt.id === 'signature' && (
                  <FileSignature className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                {opt.id === 'sha256' && (
                  <Hash className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* Sub-mode 1: Symmetric vs Public-Key (RSA)                         */}
      {/* ================================================================= */}
      {params.mode === 'rsa-demo' && (
        <div className="space-y-4">
          {/* Shared Message Input */}
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex flex-1 flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                <span className="flex items-center justify-between gap-2">
                  <span>공통 평문 정수 m (0 ~ {maxMessage})</span>
                  <span className="tabular-nums font-mono text-[15px] font-semibold text-[#1a4be0]">
                    m = {safeMessageNum}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="평문 정수 m 슬라이더"
                  min={0}
                  max={maxMessage}
                  value={safeMessageNum}
                  onChange={(e) => {
                    const nextVal = clampInt(
                      Number(e.target.value),
                      0,
                      maxMessage,
                      safeMessageNum,
                    );
                    onUpdate((prev) => ({ ...prev, messageNum: nextVal }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                />
              </label>

              <label className="flex w-full flex-col gap-1.5 text-[14px] font-medium text-[#111111] sm:w-40">
                <span>직접 입력 (0~{maxMessage})</span>
                <input
                  type="number"
                  aria-label="평문 정수 m 숫자 입력"
                  min={0}
                  max={maxMessage}
                  value={safeMessageNum}
                  onChange={(e) => {
                    const nextVal = clampInt(
                      Number(e.target.value),
                      0,
                      maxMessage,
                      safeMessageNum,
                    );
                    onUpdate((prev) => ({ ...prev, messageNum: nextVal }));
                  }}
                  className="tabular-nums min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
              </label>
            </div>
            <p className="m-0 mt-2 text-[14px] text-[#595959]">
              RSA 수학 원리상 평문 정수 <code className="font-mono text-[#111111]">m</code>은 반드시{' '}
              <code className="font-mono text-[#111111]">0 ≤ m &lt; n ({pair.n})</code> 범위여야 손실 없이 복호화됩니다.
            </p>
          </div>

          {/* Side-by-Side Comparison: Symmetric vs RSA */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Symmetric Key Card */}
            <article className="flex flex-col justify-between gap-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    className={
                      presentationMode
                        ? 'text-[18px] font-medium text-[#111111]'
                        : 'text-[16px] font-medium text-[#111111]'
                    }
                  >
                    대칭키 암호 (단일 비밀키 · XOR 체험)
                  </h2>
                  <span className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]">
                    암호화 키 = 복호화 키
                  </span>
                </div>

                <p className="m-0 text-base leading-relaxed text-[#595959]">
                  송신자와 수신자가 <span className="font-medium text-[#111111]">같은 비밀키 k</span>를 공유합니다. 연산이 빠르지만(예: AES), 키를 안전하게 전달하는 <span className="font-medium text-[#111111]">키 배송 문제</span>가 따릅니다.
                </p>

                <label className="flex flex-col gap-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3 text-[14px] font-medium text-[#111111]">
                  <span className="flex items-center justify-between gap-2">
                    <span>공유 비밀키 k (1~255)</span>
                    <span className="tabular-nums font-mono text-[15px] font-semibold text-[#1a4be0]">
                      k = {symResult.key}
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="대칭키 k 슬라이더"
                    min={1}
                    max={255}
                    value={symResult.key}
                    onChange={(e) => {
                      const nextKey = clampInt(
                        Number(e.target.value),
                        1,
                        255,
                        symResult.key,
                      );
                      onUpdate((prev) => ({ ...prev, symKey: nextKey }));
                    }}
                    className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
                  />
                </label>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2.5 text-[14px]">
                    <span className="text-[#595959]">1. 평문 m</span>
                    <span className="tabular-nums font-mono text-[#111111]">
                      <strong>{symResult.plaintext}</strong>{' '}
                      <span className="text-[13px] text-[#595959]">
                        ({symResult.plaintextBin}₂)
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2.5 text-[14px]">
                    <span className="text-[#595959]">2. 공유 비밀키 k</span>
                    <span className="tabular-nums font-mono text-[#111111]">
                      <strong>{symResult.key}</strong>{' '}
                      <span className="text-[13px] text-[#595959]">
                        ({symResult.keyBin}₂)
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2.5 text-[14px]">
                    <span className="font-medium text-[#1a4be0]">
                      3. 암호문 c = m ⊕ k
                    </span>
                    <span className="tabular-nums font-mono text-[#111111]">
                      <strong>{symResult.ciphertext}</strong>{' '}
                      <span className="text-[13px] text-[#595959]">
                        ({symResult.ciphertextBin}₂)
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-3 py-2.5 text-[14px]">
                    <span className="font-medium text-[#111111]">
                      4. 복호문 m = c ⊕ k
                    </span>
                    <span className="tabular-nums font-mono font-semibold text-[#111111]">
                      {symResult.decrypted}{' '}
                      <span className="ml-1 rounded bg-[#111111] px-2 py-0.5 font-sans text-[13px] font-medium text-[#ffffff]">
                        {symResult.matches ? '원문 일치' : '불일치'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2 text-[13px] text-[#595959]">
                XOR 성질: <code className="font-mono text-[#111111]">(m ⊕ k) ⊕ k = m</code> — 같은 키를 두 번 적용하면 원래 비트가 그대로 복원됩니다.
              </div>
            </article>

            {/* Asymmetric RSA Card */}
            <article className="flex flex-col justify-between gap-4 rounded-[var(--r-md)] border border-[#1a4be0] bg-[#ffffff] p-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    className={
                      presentationMode
                        ? 'text-[18px] font-medium text-[#1a4be0]'
                        : 'text-[16px] font-medium text-[#1a4be0]'
                    }
                  >
                    공개키 암호 (비대칭키 · RSA 단계별 원리)
                  </h2>
                  <span className="rounded-[var(--r-sm)] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#1a4be0]">
                    공개키 ≠ 개인키
                  </span>
                </div>

                <p className="m-0 text-base leading-relaxed text-[#595959]">
                  모두에게 알리는 <span className="font-medium text-[#111111]">공개키 (e, n)</span>로 암호화하고, 수신자만 보관하는 <span className="font-medium text-[#111111]">개인키 (d, n)</span>로 복호화합니다.
                </p>

                <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                  <span>두 소수 쌍 (p, q) 선택</span>
                  <select
                    aria-label="RSA 소수 쌍 선택"
                    value={params.primePair}
                    onChange={(e) => handlePrimePairChange(e.target.value)}
                    className="tabular-nums min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#f4f4f4] px-3 font-mono text-[15px] text-[#111111]"
                  >
                    {PRIME_PAIR_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2.5">
                    <div className="text-[13px] text-[#595959]">
                      1. 모듈러스 n = p × q
                    </div>
                    <div className="tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                      {rsa.p.toString()} × {rsa.q.toString()} = {rsa.n.toString()}
                    </div>
                  </div>
                  <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2.5">
                    <div className="text-[13px] text-[#595959]">
                      2. 오일러 φ(n) = (p-1)(q-1)
                    </div>
                    <div className="tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                      {(rsa.p - 1n).toString()} × {(rsa.q - 1n).toString()} ={' '}
                      {rsa.phi.toString()}
                    </div>
                  </div>
                  <div className="rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2.5">
                    <div className="text-[13px] font-medium text-[#1a4be0]">
                      3. 공개키 (e, n) · 배포
                    </div>
                    <div className="tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                      ({rsa.e.toString()}, {rsa.n.toString()})
                    </div>
                  </div>
                  <div className="rounded-[var(--r-sm)] border border-[#111111] bg-[#111111] px-3 py-2.5 text-[#ffffff]">
                    <div className="text-[13px] text-[#d4d4d4]">
                      4. 개인키 (d, n) · 비밀 보관
                    </div>
                    <div className="tabular-nums font-mono text-[15px] font-semibold">
                      ({rsa.d.toString()}, {rsa.n.toString()})
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2.5 text-[14px]">
                    <span className="font-medium text-[#1a4be0]">
                      5. 암호문 c = mᵉ mod n
                    </span>
                    <span
                      data-testid="rsa-ciphertext"
                      className="tabular-nums font-mono text-[#111111]"
                    >
                      {safeMessageNum}^{rsa.e.toString()} mod {rsa.n.toString()} ={' '}
                      <strong>{rsaCipher.toString()}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-3 py-2.5 text-[14px]">
                    <span className="font-medium text-[#111111]">
                      6. 복호문 m = cᵈ mod n
                    </span>
                    <span
                      data-testid="rsa-decrypted"
                      className="tabular-nums font-mono text-[#111111]"
                    >
                      {rsaCipher.toString()}^{rsa.d.toString()} mod {rsa.n.toString()} ={' '}
                      <strong>{rsaRecovered.toString()}</strong>
                      <span className="ml-1.5 rounded bg-[#111111] px-2 py-0.5 font-sans text-[13px] font-medium text-[#ffffff]">
                        {rsaRecovered === BigInt(safeMessageNum)
                          ? '원문 일치'
                          : '불일치'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1 rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2 text-[13px] text-[#595959]">
                <div className="tabular-nums">
                  역원 확인:{' '}
                  <code className="font-mono text-[#111111]">
                    ({rsa.e.toString()} × {rsa.d.toString()}) mod {rsa.phi.toString()} ={' '}
                    {((rsa.e * rsa.d) % rsa.phi).toString()}
                  </code>
                </div>
                <div>
                  실제 RSA는 2048비트 이상 큰 소수와 OAEP·PSS 패딩을 사용합니다.
                </div>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* Sub-mode 2: Digital Signature Flow                                */}
      {/* ================================================================= */}
      {params.mode === 'signature' && (
        <div className="space-y-4">
          {/* Document & Key Controls */}
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              <div className="space-y-1.5 lg:col-span-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="crypto-sig-doc"
                    className="text-[14px] font-medium text-[#111111]"
                  >
                    서명할 원본 문서
                  </label>
                  <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                    {params.hashTextA.length} / {MAX_TEXT_LENGTH}자
                  </span>
                </div>
                <input
                  id="crypto-sig-doc"
                  type="text"
                  aria-label="서명할 원본 문서 입력"
                  maxLength={MAX_TEXT_LENGTH}
                  value={params.hashTextA}
                  onChange={(e) =>
                    onUpdate((prev) => ({
                      ...prev,
                      hashTextA: clampText(e.target.value, MAX_TEXT_LENGTH),
                    }))
                  }
                  className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
              </div>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[#111111]">
                <span>서명용 RSA 소수 쌍</span>
                <select
                  aria-label="전자 서명용 RSA 소수 쌍 선택"
                  value={params.primePair}
                  onChange={(e) => handlePrimePairChange(e.target.value)}
                  className="tabular-nums min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[14px] text-[#111111]"
                >
                  {PRIME_PAIR_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium text-[#595959]">
                예시 문서:
              </span>
              {DOC_SAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      hashTextA: sample,
                    }))
                  }
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {/* 3-Stage Signature Flow */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Step 1: Sender */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111111]">
                  1. 송신자 (개인키 서명)
                </h2>
                <span className="rounded bg-[#111111] px-2 py-0.5 text-[13px] font-medium text-[#ffffff]">
                  개인키 사용
                </span>
              </div>
              <div className="space-y-2 text-[14px]">
                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">원본 문서</div>
                  <div className="break-all font-mono text-[#111111]">
                    {sigDemo.originalDoc.length > 0
                      ? sigDemo.originalDoc
                      : '(빈 문서)'}
                  </div>
                </div>
                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">
                    SHA-256 해시 (앞 8자리 16진수 강조)
                  </div>
                  <div className="break-all font-mono text-[13px] text-[#595959]">
                    <span className="rounded bg-[#dbe5ff] px-1 font-semibold text-[#1a4be0]">
                      {sigDemo.originalDigestPrefix}
                    </span>
                    {sigDemo.originalHash.slice(8, 28)}…
                  </div>
                </div>
                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">
                    교육용 요약값 h = 0x{sigDemo.originalDigestPrefix} mod{' '}
                    {rsa.n.toString()}
                  </div>
                  <div className="tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                    h = {sigDemo.originalDigestMod.toString()}
                  </div>
                </div>
                <div className="rounded-[var(--r-sm)] border border-[#111111] bg-[#e9edf7] p-2.5">
                  <div className="text-[13px] font-medium text-[#111111]">
                    전자 서명 s = hᵈ mod n (d={rsa.d.toString()})
                  </div>
                  <div className="tabular-nums font-mono text-[16px] font-semibold text-[#1a4be0]">
                    s = {sigDemo.signature.toString()}
                  </div>
                </div>
              </div>
            </article>

            {/* Step 2: Transmission & Tamper Toggle */}
            <article
              className={[
                'space-y-3 rounded-[var(--r-md)] border p-4',
                params.tamperDoc
                  ? 'border-2 border-dashed border-[#111111] bg-[#f4f4f4]'
                  : 'border-[var(--p-line)] bg-[#ffffff]',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111111]">
                  2. 네트워크 전송
                </h2>
                <span
                  className={[
                    'rounded px-2 py-0.5 text-[13px] font-medium',
                    params.tamperDoc
                      ? 'bg-[#111111] text-[#ffffff]'
                      : 'bg-[#f4f4f4] text-[#595959]',
                  ].join(' ')}
                >
                  {params.tamperDoc ? '위변조 발생' : '정상 전송'}
                </span>
              </div>

              <p className="m-0 text-base leading-relaxed text-[#595959]">
                문서와 전자 서명(<code className="font-mono text-[#111111]">s = {sigDemo.signature.toString()}</code>)이 함께 전송됩니다. 아래 체크박스로 중간 위변조를 실험해 보세요.
              </p>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3.5 py-2.5 text-[14px] font-medium text-[#111111]">
                <input
                  type="checkbox"
                  aria-label="전송 중 문서 위변조 시뮬레이션"
                  checked={params.tamperDoc}
                  onChange={(e) =>
                    onUpdate((prev) => ({
                      ...prev,
                      tamperDoc: e.target.checked,
                    }))
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer accent-[#1a4be0]"
                />
                <span>전송 중 문서 위변조하기</span>
              </label>

              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-2.5 text-[14px]">
                <div className="text-[13px] text-[#595959]">
                  수신자에게 도착한 문서
                </div>
                <div className="mt-0.5 break-all font-mono font-medium text-[#111111]">
                  {sigDemo.transmittedDoc.length > 0
                    ? sigDemo.transmittedDoc
                    : '(빈 문서)'}
                </div>
                {params.tamperDoc && (
                  <div className="mt-1.5 text-[13px] text-[#1a4be0]">
                    원본과 다르게 수정되었으나, 공격자는 개인키가 없어 서명 s를 다시 만들 수 없습니다.
                  </div>
                )}
              </div>
            </article>

            {/* Step 3: Receiver Verification */}
            <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#111111]">
                  3. 수신자 (공개키 검증)
                </h2>
                <span className="rounded bg-[#e9edf7] px-2 py-0.5 text-[13px] font-medium text-[#1a4be0]">
                  공개키 사용
                </span>
              </div>

              <div className="space-y-2 text-[14px]">
                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">
                    수신 문서 해시 (앞 8자리)
                  </div>
                  <div className="break-all font-mono text-[13px] text-[#595959]">
                    <span
                      className={[
                        'rounded px-1 font-semibold',
                        sigDemo.originalDigestPrefix === sigDemo.receivedDigestPrefix
                          ? 'bg-[#dbe5ff] text-[#1a4be0]'
                          : 'bg-[#111111] text-[#ffffff]',
                      ].join(' ')}
                    >
                      {sigDemo.receivedDigestPrefix}
                    </span>
                    {sigDemo.receivedHash.slice(8, 28)}…
                  </div>
                </div>

                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">
                    ① 수신 문서 요약값 h&apos; (직접 계산)
                  </div>
                  <div className="tabular-nums font-mono text-[15px] font-semibold text-[#111111]">
                    h&apos; = {sigDemo.receivedDigestMod.toString()}
                  </div>
                </div>

                <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] p-2.5">
                  <div className="text-[13px] text-[#595959]">
                    ② 서명 복원값 v = sᵉ mod n (e={rsa.e.toString()})
                  </div>
                  <div className="tabular-nums font-mono text-[15px] font-semibold text-[#1a4be0]">
                    v = {sigDemo.verifiedDigestMod.toString()}
                  </div>
                </div>

                <div
                  role="status"
                  aria-live="polite"
                  data-testid="signature-verdict"
                  className={[
                    'flex items-start gap-2.5 rounded-[var(--r-sm)] border p-3',
                    sigDemo.isValid
                      ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                      : 'border-2 border-[#111111] bg-[#111111] text-[#ffffff]',
                  ].join(' ')}
                >
                  {sigDemo.isValid ? (
                    <ShieldCheck
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#1a4be0]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#ffffff]"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <div className="text-[15px] font-semibold">
                      {sigDemo.isValid
                        ? '검증 성공'
                        : '서명 불일치 — 위변조 탐지'}
                    </div>
                    <div
                      className={[
                        'tabular-nums text-[13px]',
                        sigDemo.isValid ? 'text-[#595959]' : 'text-[#d4d4d4]',
                      ].join(' ')}
                    >
                      {sigDemo.isValid
                        ? `h' (${sigDemo.receivedDigestMod.toString()}) = v (${sigDemo.verifiedDigestMod.toString()}) · 무결성·인증 확인`
                        : `h' (${sigDemo.receivedDigestMod.toString()}) ≠ v (${sigDemo.verifiedDigestMod.toString()}) · 문서가 변조됨`}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <p className="m-0 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] px-4 py-3 text-[14px] leading-relaxed text-[#595959]">
            <strong className="text-[#111111]">보안 참고:</strong>{' '}
            {sigDemo.securityNote} 전자 서명은 문서의 <span className="font-medium text-[#111111]">무결성</span>(변조 여부), <span className="font-medium text-[#111111]">인증</span>(작성자 확인), <span className="font-medium text-[#111111]">부인 방지</span>를 보장합니다.
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* Sub-mode 3: SHA-256 Hash & Avalanche Effect                       */}
      {/* ================================================================= */}
      {params.mode === 'sha256' && (
        <div className="space-y-4">
          {/* Misconception Clarifications */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#e9edf7] p-3.5">
              <div className="text-[13px] font-semibold text-[#1a4be0]">
                자주 하는 오해 ① · 단방향성
              </div>
              <p className="m-0 mt-1 text-base leading-relaxed text-[#111111]">
                &ldquo;해시 값은 복호화해서 원문으로 되돌릴 수 있다&rdquo;는 잘못된 생각입니다. 해시는 키가 없는 <strong>단방향 함수</strong>로, 항상 256비트 고정 길이로 요약하며 역산할 수 없습니다.
              </p>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#e9edf7] p-3.5">
              <div className="text-[13px] font-semibold text-[#1a4be0]">
                자주 하는 오해 ② · 눈사태 효과
              </div>
              <p className="m-0 mt-1 text-base leading-relaxed text-[#111111]">
                &ldquo;1글자만 바꾸면 해시 값도 조금만 바뀐다&rdquo;는 잘못된 생각입니다. <strong>눈사태 효과</strong>로 인해 1글자만 달라도 256비트 중 약 절반(40~60%)이 뒤바뀝니다.
              </p>
            </div>
          </div>

          {/* Live Inputs A & B */}
          <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="crypto-hash-a"
                    className="text-[14px] font-medium text-[#111111]"
                  >
                    원본 A
                  </label>
                  <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                    {params.hashTextA.length} / {MAX_TEXT_LENGTH}자 · UTF-8 {bytesA}B
                  </span>
                </div>
                <input
                  id="crypto-hash-a"
                  type="text"
                  aria-label="해시 원본 A 입력"
                  maxLength={MAX_TEXT_LENGTH}
                  value={params.hashTextA}
                  onChange={(e) =>
                    onUpdate((prev) => ({
                      ...prev,
                      hashTextA: clampText(e.target.value, MAX_TEXT_LENGTH),
                    }))
                  }
                  placeholder="빈 문자열도 256비트로 해시됩니다"
                  className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="crypto-hash-b"
                    className="text-[14px] font-medium text-[#111111]"
                  >
                    비교 B
                  </label>
                  <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                    {params.hashTextB.length} / {MAX_TEXT_LENGTH}자 · UTF-8 {bytesB}B
                  </span>
                </div>
                <input
                  id="crypto-hash-b"
                  type="text"
                  aria-label="해시 비교 B 입력"
                  maxLength={MAX_TEXT_LENGTH}
                  value={params.hashTextB}
                  onChange={(e) =>
                    onUpdate((prev) => ({
                      ...prev,
                      hashTextB: clampText(e.target.value, MAX_TEXT_LENGTH),
                    }))
                  }
                  placeholder="비교할 문자열을 입력하세요"
                  className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 font-mono text-[15px] text-[#111111]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    hashTextB: flipOneChar(prev.hashTextA),
                  }))
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-3.5 text-[14px] font-medium text-[#ffffff] transition-colors hover:border-[#111111] hover:bg-[#111111]"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>1글자만 바꾸기</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    hashTextB: prev.hashTextA,
                  }))
                }
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]"
              >
                A와 동일하게 맞추기
              </button>
              {HASH_SAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      hashTextA: sample.a,
                      hashTextB: sample.b,
                    }))
                  }
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 text-[13px] font-medium text-[#111111] hover:border-[#1a4be0] hover:text-[#1a4be0]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {/* Hex Output with Nibble Diff Highlight + Metrics */}
          <article className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3.5 py-2.5">
                <div className="text-[13px] text-[#595959]">출력 길이 (고정)</div>
                <div className="tabular-nums font-mono text-[16px] font-semibold text-[#111111]">
                  256비트 · 64자리
                </div>
              </div>
              <div className="rounded-[var(--r-sm)] bg-[#e9edf7] px-3.5 py-2.5">
                <div className="text-[13px] font-medium text-[#1a4be0]">
                  바뀐 비트 수 (눈사태)
                </div>
                <div
                  data-testid="avalanche-count"
                  className="tabular-nums font-mono text-[16px] font-semibold text-[#1a4be0]"
                >
                  {avalanche.flippedBits} / 256 ({avalanche.ratioPercent.toFixed(1)}%)
                </div>
              </div>
              <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3.5 py-2.5">
                <div className="text-[13px] text-[#595959]">바뀐 16진수 자리</div>
                <div className="tabular-nums font-mono text-[16px] font-semibold text-[#111111]">
                  {avalanche.flippedNibbles} / 64자리
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="mb-1 text-[13px] font-medium text-[#595959]">
                  SHA-256(원본 A)
                </div>
                <div
                  data-testid="sha256-hex-a"
                  className="flex flex-wrap gap-y-1 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3 font-mono text-[14px] leading-snug tracking-wide text-[#111111]"
                >
                  {Array.from(hashA).map((ch, idx) => (
                    <span
                      key={`ha-${idx}`}
                      className={[
                        'inline-block px-[1px]',
                        avalanche.nibbleDiffs[idx]
                          ? 'rounded-[2px] bg-[#dbe5ff] font-semibold text-[#1a4be0]'
                          : 'text-[#111111]',
                        idx > 0 && idx % 8 === 0 ? 'ml-2' : '',
                      ].join(' ')}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[13px] font-medium text-[#595959]">
                  SHA-256(비교 B) — 서로 다른 16진수 자리는 파란색으로 강조
                </div>
                <div
                  data-testid="sha256-hex-b"
                  className="flex flex-wrap gap-y-1 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3 font-mono text-[14px] leading-snug tracking-wide text-[#111111]"
                >
                  {Array.from(hashB).map((ch, idx) => (
                    <span
                      key={`hb-${idx}`}
                      className={[
                        'inline-block px-[1px]',
                        avalanche.nibbleDiffs[idx]
                          ? 'rounded-[2px] bg-[#1a4be0] font-semibold text-[#ffffff]'
                          : 'text-[#111111]',
                        idx > 0 && idx % 8 === 0 ? 'ml-2' : '',
                      ].join(' ')}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 16x16 = 256-bit Avalanche Diff Grid */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  className={
                    presentationMode
                      ? 'text-[18px] font-medium text-[#111111]'
                      : 'text-[16px] font-medium text-[#111111]'
                  }
                >
                  16×16 = 256비트 눈사태 차이 격자
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-[14px] text-[#595959]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-3.5 rounded-[2px] bg-[#1a4be0]"
                    />
                    <span>바뀐 비트 ({avalanche.flippedBits})</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-3.5 rounded-[2px] border border-[var(--p-line)] bg-[#f4f4f4]"
                    />
                    <span>동일한 비트 ({256 - avalanche.flippedBits})</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-3 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-4 sm:flex-row sm:items-start">
                <svg
                  role="img"
                  data-testid="avalanche-grid"
                  aria-label={`SHA-256 16행 16열 총 256비트 눈사태 차이 격자: ${avalanche.flippedBits}비트(${avalanche.ratioPercent.toFixed(1)}%)가 다름`}
                  viewBox="0 0 320 320"
                  className="h-auto w-full max-w-[300px] shrink-0"
                >
                  {avalanche.bitDiffs.map((flipped, bitIdx) => {
                    const row = Math.floor(bitIdx / 16);
                    const col = bitIdx % 16;
                    return (
                      <rect
                        key={`bit-${bitIdx}`}
                        x={col * 20 + 2}
                        y={row * 20 + 2}
                        width={16}
                        height={16}
                        rx={2}
                        fill={flipped ? '#1a4be0' : '#f4f4f4'}
                        stroke="rgba(17,17,17,0.12)"
                        strokeWidth={1}
                      >
                        <title>
                          비트 #{bitIdx} (행 {row + 1}, 열 {col + 1}):{' '}
                          {flipped ? '변경됨' : '동일'}
                        </title>
                      </rect>
                    );
                  })}
                </svg>

                <div className="space-y-2 text-base leading-relaxed text-[#595959]">
                  <p className="m-0">
                    각 칸은 SHA-256 출력의 <strong className="text-[#111111]">1비트</strong>(왼쪽 위 비트 #0 ~ 오른쪽 아래 비트 #255)를 나타냅니다.
                  </p>
                  <p className="m-0">
                    {avalanche.flippedBits === 0 ? (
                      <>
                        현재 두 입력이 같아 <strong className="text-[#111111]">0비트(0.0%)</strong>가 바뀌었습니다. 같은 입력은 언제나 같은 해시 값을 출력하는 <strong className="text-[#111111]">결정성</strong>을 확인할 수 있습니다.
                      </>
                    ) : (
                      <>
                        현재 <strong className="tabular-nums text-[#1a4be0]">{avalanche.flippedBits}비트({avalanche.ratioPercent.toFixed(1)}%)</strong>가 파란색으로 표시되어 격자 전체에 고르게 흩어져 있습니다. 이 때문에 해시 값의 유사도로 원문의 유사도를 추측할 수 없습니다.
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
