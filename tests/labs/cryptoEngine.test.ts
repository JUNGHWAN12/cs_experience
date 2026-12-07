import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LabExperimentSummary } from '../../src/labs/types';
import CryptoLab from '../../src/labs/crypto-lab';
import {
  PRIME_PAIR_OPTIONS,
  buildColumnarGrid,
  buildDigitalSignatureDemo,
  buildRailFenceGrid,
  buildRsaDemo,
  caesarTransform,
  columnarDecrypt,
  columnarEncrypt,
  compareHashAvalanche,
  computeLetterFrequencies,
  gcdBigInt,
  modInverse,
  modPow,
  normalizeColumnarKey,
  normalizeShift,
  railFenceDecrypt,
  railFenceEncrypt,
  rankCaesarCandidates,
  rsaDecrypt,
  rsaEncrypt,
  sanitizeVigenereKey,
  sha256Hex,
  symmetricXorDemo,
  vigenereTransform,
} from '../../src/labs/crypto-lab/engine';

function assertUniqueSummaryLabels(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

describe('crypto-lab pure classical cipher engine', () => {
  it('round-trips Caesar cipher including negative shifts, mixed case, and Korean/punctuation pass-through', () => {
    const sample = 'Hello, 정보 보안 World! 2026 (XyZ)';
    expect(caesarTransform('ABCxyz', 3, 'encrypt')).toBe('DEFabc');
    expect(caesarTransform('DEFabc', 3, 'decrypt')).toBe('ABCxyz');

    for (const shift of [-55, -3, 0, 1, 3, 13, 25, 29, 100]) {
      const encrypted = caesarTransform(sample, shift, 'encrypt');
      const decrypted = caesarTransform(encrypted, shift, 'decrypt');
      expect(decrypted).toBe(sample);
      expect(encrypted).toContain('정보 보안');
      expect(encrypted).toContain('2026');
    }

    expect(caesarTransform('ABC', -3, 'encrypt')).toBe('XYZ');
    expect(normalizeShift(-3)).toBe(23);
    expect(normalizeShift(Number.NaN)).toBe(0);
  });

  it('round-trips Vigenère cipher and falls back cleanly on empty/non-ASCII keys', () => {
    const sample = 'Attack at Dawn! 정보 123 (Zz)';
    const encrypted = vigenereTransform(sample, 'INFO', 'encrypt');
    expect(encrypted).not.toBe(sample);
    expect(encrypted).toContain('정보 123');
    expect(vigenereTransform(encrypted, 'INFO', 'decrypt')).toBe(sample);

    // Key index must NOT advance on spaces or punctuation
    expect(vigenereTransform('A B', 'BC', 'encrypt')).toBe('B D');

    // Empty / numeric / Korean-only key fallback to 'A' (shift 0)
    expect(sanitizeVigenereKey('')).toEqual({ key: 'A', usedFallback: true });
    expect(sanitizeVigenereKey('1234!@#')).toEqual({
      key: 'A',
      usedFallback: true,
    });
    expect(sanitizeVigenereKey('한글키')).toEqual({
      key: 'A',
      usedFallback: true,
    });
    expect(vigenereTransform(sample, '1234', 'encrypt')).toBe(sample);
  });

  it('round-trips Rail Fence across rails 2..6 and guards rails <= 1, rails >= length, and empty strings', () => {
    const samples = [
      '',
      'A',
      'AB',
      'HELLO INFORMATION WORLD',
      'WE ARE DISCOVERED RUN AT ONCE',
      '정보 보안 🔒 암호화 테스트!',
    ];

    for (const text of samples) {
      for (const rails of [2, 3, 4, 5, 6]) {
        const encrypted = railFenceEncrypt(text, rails);
        expect(railFenceDecrypt(encrypted, rails)).toBe(text);
      }

      // Degenerate rails guards (must return immediately without infinite loop)
      for (const badRails of [-2, 0, 1, Number.NaN, 100]) {
        expect(railFenceEncrypt(text, badRails)).toBe(text);
        expect(railFenceDecrypt(text, badRails)).toBe(text);
      }
    }

    expect(railFenceEncrypt('WEAREDISCOVEREDFLEEATONCE', 3)).toBe(
      'WECRLTEERDSOEEFEAOCAIVDEN',
    );
    const grid = buildRailFenceGrid('HELLO', 3, 'encrypt');
    expect(grid.effectiveRails).toBe(3);
    expect(grid.railStrings.join('')).toBe(railFenceEncrypt('HELLO', 3));

    const emptyGrid = buildRailFenceGrid('', 0, 'encrypt');
    expect(emptyGrid.length).toBe(0);
    expect(emptyGrid.effectiveRails).toBe(1);
  });

  it('round-trips Columnar transposition losslessly across ragged lengths, duplicate keys, and empty/1-char guards', () => {
    const samples = [
      '',
      'X',
      'AB',
      'HELLO',
      'HELLO INFORMATION WORLD',
      'XXXX',
      '한글과 English 12345 🔐',
    ];
    const keys = ['3142', 'KEY', 'INFO', 'BALL', '221', 'ZEBRAS', '12345678'];

    for (const text of samples) {
      for (const key of keys) {
        const encrypted = columnarEncrypt(text, key);
        expect(columnarDecrypt(encrypted, key)).toBe(text);
      }
    }

    // Fallback guards on empty / 1-char / symbol keys
    for (const badKey of ['', 'A', '1', '!!!', '한글']) {
      const normalized = normalizeColumnarKey(badKey);
      expect(normalized.usedFallback).toBe(true);
      expect(normalized.colCount).toBe(2);
      const encrypted = columnarEncrypt('ABCDEFG', badKey);
      expect(columnarDecrypt(encrypted, badKey)).toBe('ABCDEFG');
    }

    // Duplicate characters yield a unique permutation
    const dupKey = normalizeColumnarKey('BALL');
    expect(dupKey.usedFallback).toBe(false);
    expect(new Set(dupKey.readOrder).size).toBe(4);
    expect(dupKey.readOrder).toEqual([1, 0, 2, 3]);

    const grid = buildColumnarGrid('HELLO WORLD', '3142', 'encrypt');
    expect(grid.columnChunks.map((c) => c.chunk).join('')).toBe(
      columnarEncrypt('HELLO WORLD', '3142'),
    );
  });

  it('computes A–Z letter frequencies and cracks Caesar shift via chi-squared distance', () => {
    const plaintext =
      'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND INFORMATION SECURITY MATTERS EVERY SINGLE DAY';
    const ciphertext = caesarTransform(plaintext, 11, 'encrypt');

    const freq = computeLetterFrequencies(ciphertext);
    expect(freq.totalLetters).toBeGreaterThan(60);
    const percentSum = freq.items.reduce((sum, item) => sum + item.percent, 0);
    expect(percentSum).toBeCloseTo(100, 5);

    const ranked = rankCaesarCandidates(ciphertext, 5);
    expect(ranked).toHaveLength(5);
    expect(ranked[0].shift).toBe(11);
    expect(ranked[0].preview).toBe(plaintext.slice(0, 80));

    // No ASCII letters returns empty candidate list safely
    expect(rankCaesarCandidates('한글만 있는 문장 1234!')).toEqual([]);
  });
});

describe('crypto-lab pure modern crypto & NIST SHA-256 engine', () => {
  it('supports BigInt RSA keygen & encrypt/decrypt round-trips on all curated prime pairs plus guards', () => {
    expect(gcdBigInt(48n, 18n)).toBe(6n);
    expect(modPow(2n, 10n, 1000n)).toBe(24n);
    expect(modInverse(7n, 160n)).toBe(23n);
    expect(modInverse(4n, 8n)).toBeNull();
    expect(modInverse(6n, 9n)).toBeNull();
    expect(modInverse(0n, 17n)).toBeNull();

    for (const pair of PRIME_PAIR_OPTIONS) {
      const rsa = buildRsaDemo(pair.p, pair.q);
      expect(rsa.n).toBe(pair.p * pair.q);
      expect(rsa.phi).toBe((pair.p - 1n) * (pair.q - 1n));
      expect((rsa.e * rsa.d) % rsa.phi).toBe(1n);
      expect(rsa.e).not.toBe(rsa.d);

      for (const m of [0n, 1n, 7n, 42n, rsa.n - 1n]) {
        const c = rsaEncrypt(m, rsa.e, rsa.n);
        const recovered = rsaDecrypt(c, rsa.d, rsa.n);
        expect(recovered).toBe(m);
      }

      // Range guards: never silently wrap m >= n or m < 0
      expect(() => rsaEncrypt(rsa.n, rsa.e, rsa.n)).toThrow(RangeError);
      expect(() => rsaEncrypt(rsa.n + 5n, rsa.e, rsa.n)).toThrow(RangeError);
      expect(() => rsaEncrypt(-1n, rsa.e, rsa.n)).toThrow(RangeError);
      expect(() => rsaDecrypt(rsa.n, rsa.d, rsa.n)).toThrow(RangeError);
      expect(() => rsaDecrypt(-1n, rsa.d, rsa.n)).toThrow(RangeError);
    }

    // Explicit preferredE & validation guards
    const textbook = buildRsaDemo(61n, 53n, 17n);
    expect(textbook.n).toBe(3233n);
    expect(textbook.d).toBe(2753n);
    expect(rsaEncrypt(65n, textbook.e, textbook.n)).toBe(2790n);
    expect(rsaDecrypt(2790n, textbook.d, textbook.n)).toBe(65n);

    expect(() => buildRsaDemo(11n, 11n)).toThrow(RangeError);
    expect(() => buildRsaDemo(12n, 17n)).toThrow(RangeError);
    expect(() => buildRsaDemo(11n, 17n, 4n)).toThrow(RangeError);

    // Symmetric XOR round-trip
    const sym = symmetricXorDemo(42, 7);
    expect(sym.decrypted).toBe(42);
    expect(sym.matches).toBe(true);
    expect(sym.ciphertext).toBe(42 ^ 7);
  });

  it('verifies untampered digital signatures and rejects tampered documents across prime pairs', () => {
    const docs = ['정보 보안', '학생회 예산 100,000원 승인', '', 'Hello!'];
    for (const pair of PRIME_PAIR_OPTIONS) {
      const rsa = buildRsaDemo(pair.p, pair.q);
      for (const doc of docs) {
        const valid = buildDigitalSignatureDemo(doc, rsa, false);
        expect(valid.isValid).toBe(true);
        expect(valid.verifiedDigestMod).toBe(valid.receivedDigestMod);
        expect(valid.transmittedDoc).toBe(doc);

        const tampered = buildDigitalSignatureDemo(doc, rsa, true);
        expect(tampered.isValid).toBe(false);
        expect(tampered.verifiedDigestMod).not.toBe(tampered.receivedDigestMod);
        expect(tampered.transmittedDoc).not.toBe(doc);
      }
    }
  });

  it('matches official NIST FIPS 180-4 SHA-256 test vectors, 55/56/64-byte boundaries, and Korean UTF-8 avalanche', () => {
    // NIST FIPS 180-4 / CAVP vectors
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    // 56-byte boundary (forces 2nd 64-byte block)
    expect(
      sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
    ).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    // 112-byte multi-block NIST vector
    expect(
      sha256Hex(
        'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
      ),
    ).toBe('cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');

    // Verified 55/56/64/65-byte block boundary & Korean UTF-8 digests
    const boundaryVectors: readonly [string, string][] = [
      [
        'a'.repeat(55),
        '9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318',
      ],
      [
        'a'.repeat(56),
        'b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a',
      ],
      [
        'a'.repeat(64),
        'ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb',
      ],
      [
        'a'.repeat(65),
        '635361c48bb9eab14198e76ea8ab7f1a41685d6ad62aa9146d301d4f17eb0ae0',
      ],
      [
        '정보 보안',
        '54bc171084f8f5a9e206c76f2242e883e4ea2940ac177d69745e492ca6f6b57e',
      ],
      [
        '정보 보안!',
        '81c206745c77cba797acc7f274fcc0c729451d77c971ebafaa454a446b11cbcd',
      ],
    ];
    for (const [input, expected] of boundaryVectors) {
      expect(sha256Hex(input)).toBe(expected);
    }

    // Identical hash yields 0 flipped bits
    const hKoA = sha256Hex('정보 보안');
    const hKoB = sha256Hex('정보 보안!');
    const sameDiff = compareHashAvalanche(hKoA, hKoA);
    expect(sameDiff.flippedBits).toBe(0);
    expect(sameDiff.ratioPercent).toBe(0);
    expect(sameDiff.bitDiffs).toHaveLength(256);

    // 1-char change exhibits strong avalanche (~40–60%)
    const diff = compareHashAvalanche(hKoA, hKoB);
    expect(diff.totalBits).toBe(256);
    expect(diff.flippedBits).toBeGreaterThanOrEqual(96);
    expect(diff.flippedBits).toBeLessThanOrEqual(160);
    expect(diff.ratioPercent).toBeGreaterThanOrEqual(37.5);
    expect(diff.ratioPercent).toBeLessThanOrEqual(62.5);
  });
});

describe('CryptoLab component (StrictMode, presets, malformed initialParams, resetSignal)', () => {
  it('renders classical-ciphers preset, switches all 4 ciphers, cracks Caesar shift, and resets cleanly', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'classical-ciphers',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="crypto-lab"]');
    expect(root).not.toBeNull();
    expect(root).toHaveAttribute('data-preset-id', 'classical-ciphers');
    expect(onPlaybackChange).toHaveBeenCalledWith(null);

    // Terminology strip & default Caesar output
    expect(screen.getByLabelText('암호화 기본 용어 흐름')).toBeInTheDocument();
    expect(screen.getByTestId('classical-output').textContent).toBe(
      caesarTransform('HELLO INFORMATION WORLD', 3, 'encrypt'),
    );

    // Check summary uniqueness & reproduceUrl
    const latestSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(latestSummary);

    // Switch through Vigenère, Rail Fence, and Columnar
    fireEvent.click(screen.getByRole('button', { name: /비즈네르/ }));
    expect(screen.getByLabelText('비즈네르 키워드 입력')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('비즈네르 키워드 입력'), {
      target: { value: '123' },
    });
    expect(screen.getByText(/임시 키/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /레일펜스/ }));
    expect(screen.getByLabelText('레일 수 슬라이더').className).toContain(
      'min-h-[44px]',
    );

    fireEvent.click(screen.getByRole('button', { name: /열 전치/ }));
    expect(screen.getByLabelText('열 전치 키 입력')).toBeInTheDocument();

    // Switch back to Caesar with longer English text and apply top frequency candidate
    fireEvent.click(screen.getByRole('button', { name: /시저/ }));
    fireEvent.click(
      screen.getByRole('button', { name: '영문 빈도 분석용 문장' }),
    );
    fireEvent.change(screen.getByLabelText('시저 이동 거리 슬라이더'), {
      target: { value: '7' },
    });
    const applyBtn = screen.getByRole('button', {
      name: '키 7로 복호화 적용',
    });
    fireEvent.click(applyBtn);
    expect(screen.getByTestId('classical-output').textContent).toBe(
      'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG',
    );

    // Verify resetSignal restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'classical-ciphers',
          presentationMode: true,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(
      (screen.getByLabelText('평문 입력') as HTMLTextAreaElement).value,
    ).toBe('HELLO INFORMATION WORLD');
    expect(
      (screen.getByLabelText('시저 이동 거리 슬라이더') as HTMLInputElement)
        .value,
    ).toBe('3');

    // No milestone tokens in visible UI
    expect(container.textContent).not.toMatch(/\bM[1-4]\b/);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders modern-crypto-hash preset across rsa-demo, signature (tamper toggle), and sha256 (16x16 grid)', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'modern-crypto-hash',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="crypto-lab"]');
    expect(root).toHaveAttribute('data-preset-id', 'modern-crypto-hash');
    expect(onPlaybackChange).toHaveBeenCalledWith(null);

    // RSA mode default check
    expect(screen.getByTestId('rsa-decrypted').textContent).toContain('42');
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Switch to Digital Signature mode & test tamper checkbox
    fireEvent.click(screen.getByRole('button', { name: '전자 서명' }));
    expect(screen.getByTestId('signature-verdict').textContent).toContain(
      '검증 성공',
    );
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    const tamperCheckbox = screen.getByLabelText(
      '전송 중 문서 위변조 시뮬레이션',
    ) as HTMLInputElement;
    fireEvent.click(tamperCheckbox);
    expect(tamperCheckbox.checked).toBe(true);
    expect(screen.getByTestId('signature-verdict').textContent).toContain(
      '서명 불일치 — 위변조 탐지',
    );

    // Switch to SHA-256 mode & verify 256-bit grid + 1-char buttons
    fireEvent.click(
      screen.getByRole('button', { name: 'SHA-256 해시 · 눈사태 효과' }),
    );
    const grid = screen.getByTestId('avalanche-grid');
    expect(grid.querySelectorAll('rect')).toHaveLength(256);
    expect(screen.getByTestId('sha256-hex-a').textContent).toBe(
      sha256Hex('정보 보안'),
    );
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'A와 동일하게 맞추기' }),
    );
    expect(screen.getByTestId('avalanche-count').textContent).toContain(
      '0 / 256 (0.0%)',
    );

    fireEvent.click(screen.getByRole('button', { name: '1글자만 바꾸기' }));
    expect(screen.getByTestId('avalanche-count').textContent).not.toContain(
      '0 / 256',
    );

    // Verify resetSignal returns to rsa-demo default
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'modern-crypto-hash',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(screen.getByLabelText('RSA 소수 쌍 선택')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bM[1-4]\b/);

    unmount();
  });

  it('falls back safely on malformed initialParams and unknown presetId', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender } = render(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'unknown-preset',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          initialParams: {
            cipher: 'enigma',
            shift: Number.NaN,
            vigenereKey: 123,
            rails: -10,
            colKey: null,
            text: 999,
            direction: 'sideways',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section[data-lab-id="crypto-lab"]');
    expect(root).toHaveAttribute('data-preset-id', 'classical-ciphers');
    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      cipher: 'caesar',
      shift: 3,
      vigenereKey: 'INFO',
      rails: 3,
      colKey: '3142',
      text: 'HELLO INFORMATION WORLD',
      direction: 'encrypt',
    });

    // Switch to modern-crypto-hash with malformed initialParams (including out-of-range messageNum)
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'modern-crypto-hash',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          initialParams: {
            mode: 'invalid',
            symKey: 9999,
            primePair: '99-101',
            messageNum: 99999,
            hashTextA: 42,
            hashTextB: 'x'.repeat(250),
            tamperDoc: 'yes',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const latestModern = onParamsChange.mock.calls.slice(-1)[0][0] as Record<
      string,
      unknown
    >;
    expect(latestModern.mode).toBe('rsa-demo');
    expect(latestModern.symKey).toBe(255);
    expect(latestModern.primePair).toBe('11-17');
    expect(latestModern.messageNum).toBe(186);
    expect(latestModern.hashTextA).toBe('정보 보안');
    expect((latestModern.hashTextB as string).length).toBe(200);
    expect(latestModern.tamperDoc).toBe(false);

    // Every rendered button/select/range has min-h-[44px]
    const sectionEl = root as HTMLElement;
    for (const btn of within(sectionEl).getAllByRole('button')) {
      expect(btn.className).toContain('min-h-[44px]');
    }
    for (const select of sectionEl.querySelectorAll('select')) {
      expect(select.className).toContain('min-h-[44px]');
    }
    for (const range of sectionEl.querySelectorAll('input[type="range"]')) {
      expect(range.className).toContain('min-h-[44px]');
    }
  });

  it('guards modPow, topN, unsigned XOR, and empty/non-ASCII computeLetterFrequencies', () => {
    expect(() => modPow(2n, -1n, 5n)).toThrow(RangeError);
    expect(() => modPow(2n, 3n, 0n)).toThrow(RangeError);
    expect(() => modPow(2n, 3n, -7n)).toThrow(RangeError);
    expect(modPow(5n, 3n, 1n)).toBe(0n);

    expect(rankCaesarCandidates('HELLO WORLD', Number.NaN)).toHaveLength(5);
    expect(rankCaesarCandidates('HELLO WORLD', Number.POSITIVE_INFINITY)).toHaveLength(5);

    const highXor = symmetricXorDemo(0x80000000, 7);
    expect(highXor.ciphertext).toBe(0x80000007);
    expect(highXor.ciphertext).toBeGreaterThan(0);
    expect(highXor.decrypted).toBe(0x80000000);
    expect(highXor.matches).toBe(true);

    for (const emptyOrNonAscii of ['', '한글 1234! 🔐']) {
      const freq = computeLetterFrequencies(emptyOrNonAscii);
      expect(freq.totalLetters).toBe(0);
      expect(freq.items).toHaveLength(26);
      for (const item of freq.items) {
        expect(item.count).toBe(0);
        expect(item.percent).toBe(0);
      }
    }
  });

  it('renders accurate Rail Fence decrypt grid for >36-char ciphertext without pre-truncating', () => {
    const plaintext = 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG'; // 43 chars
    const ciphertext = railFenceEncrypt(plaintext, 3);
    expect(ciphertext.length).toBe(43);

    render(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'classical-ciphers',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          initialParams: {
            cipher: 'rail-fence',
            rails: 3,
            text: ciphertext,
            direction: 'decrypt',
          },
          onParamsChange: vi.fn(),
          onPlaybackChange: vi.fn(),
          onSummaryChange: vi.fn(),
        }),
      ),
    );

    // Full decrypted output matches original 43-char plaintext
    expect(screen.getByTestId('classical-output').textContent).toBe(plaintext);

    // Rendered 36-column zigzag table matches the exact first 36 chars of plaintext
    const table = screen.getByTestId('rail-fence-grid');
    const bodyRows = Array.from(table.querySelectorAll('tbody tr'));
    expect(bodyRows).toHaveLength(3);

    const reconstructed: string[] = [];
    let hiddenDotCount = 0;
    for (let col = 0; col < 36; col += 1) {
      let foundChar: string | null = null;
      for (const row of bodyRows) {
        const td = row.querySelectorAll('td')[col];
        const hiddenSpan = td.querySelector('span[aria-hidden="true"]');
        if (hiddenSpan && hiddenSpan.textContent === '·') {
          hiddenDotCount += 1;
        } else {
          foundChar = td.textContent === '␣' ? ' ' : (td.textContent ?? '');
        }
      }
      expect(foundChar).not.toBeNull();
      reconstructed.push(foundChar as string);
    }

    expect(reconstructed.join('')).toBe(plaintext.slice(0, 36));
    expect(hiddenDotCount).toBe(36 * 2);
  });

  it('ignores prototype-inherited initialParams, accepts negative Caesar shift typing, and re-emits summary on resetSignal from defaults', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const protoClassical = Object.create({
      cipher: 'vigenere',
      shift: 19,
      vigenereKey: 'SECRET',
      rails: 6,
      colKey: 'KEY',
      text: 'INHERITED',
      direction: 'decrypt',
    }) as Record<string, unknown>;

    const { rerender } = render(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'classical-ciphers',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          initialParams: protoClassical,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      cipher: 'caesar',
      shift: 3,
      vigenereKey: 'INFO',
      rails: 3,
      colKey: '3142',
      text: 'HELLO INFORMATION WORLD',
      direction: 'encrypt',
    });

    // Resetting while already at defaults must still re-emit onSummaryChange
    const summaryCallsBeforeReset = onSummaryChange.mock.calls.length;
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'classical-ciphers',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onSummaryChange.mock.calls.length).toBeGreaterThan(
      summaryCallsBeforeReset,
    );

    // Typing '-' then '-3' in Caesar direct input stays editable and normalizes to 23
    const shiftInput = screen.getByLabelText(
      '시저 이동 거리 숫자 입력',
    ) as HTMLInputElement;
    fireEvent.change(shiftInput, { target: { value: '-' } });
    expect(shiftInput.value).toBe('-');
    fireEvent.change(shiftInput, { target: { value: '-3' } });
    expect(shiftInput.value).toBe('-3');
    expect(
      (screen.getByLabelText('시저 이동 거리 슬라이더') as HTMLInputElement)
        .value,
    ).toBe('23');
    fireEvent.blur(shiftInput);
    expect(shiftInput.value).toBe('23');

    // Prototype-inherited keys are also ignored on modern-crypto-hash
    const protoModern = Object.create({
      mode: 'sha256',
      symKey: 99,
      primePair: '41-47',
      messageNum: 123,
      hashTextA: 'INHERITED_A',
      hashTextB: 'INHERITED_B',
      tamperDoc: true,
    }) as Record<string, unknown>;

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CryptoLab, {
          presetId: 'modern-crypto-hash',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          initialParams: protoModern,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onParamsChange.mock.calls.slice(-1)[0][0]).toEqual({
      mode: 'rsa-demo',
      symKey: 7,
      primePair: '11-17',
      messageNum: 42,
      hashTextA: '정보 보안',
      hashTextB: '정보 보안!',
      tamperDoc: false,
    });
  });
});
