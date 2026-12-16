import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CompressionLab from '../../src/labs/compression-lab';
import {
  buildHuffman,
  calcImageBytes,
  huffmanDecode,
  inspectTextBits,
  quantizePixelGrid,
  rleDecode,
  rleEncode,
  sampleAudioWave,
} from '../../src/labs/compression-lab/engine';

function makeGradientGrid8x8(): number[][] {
  return Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (__, c) => Math.round(((r * 8 + c) / 63) * 255)),
  );
}

describe('compression-lab pure engine', () => {
  it('encodes and decodes repetitive and non-repetitive strings with RLE', () => {
    const repetitive = rleEncode('AAAAABBBCC');
    expect(repetitive.originalChars).toBe(10);
    expect(repetitive.originalBits).toBe(80);
    expect(repetitive.compressedBits).toBeLessThan(repetitive.originalBits);
    expect(repetitive.runs).toEqual([
      { char: 'A', count: 5 },
      { char: 'B', count: 3 },
      { char: 'C', count: 2 },
    ]);
    expect(rleDecode(repetitive.runs)).toBe('AAAAABBBCC');

    const nonRepetitive = rleEncode('ABCDEF');
    expect(nonRepetitive.originalBits).toBe(48);
    expect(nonRepetitive.compressedBits).toBeGreaterThan(
      nonRepetitive.originalBits,
    );
    expect(rleDecode(nonRepetitive.runs)).toBe('ABCDEF');

    const empty = rleEncode('');
    expect(empty).toEqual({
      runs: [],
      encodedText: '',
      originalChars: 0,
      originalBits: 0,
      compressedBits: 0,
      ratioPercent: 0,
    });
    expect(rleDecode(empty.runs)).toBe('');
  });

  it('builds prefix-free Huffman codes for ABRACADABRA and round-trips via huffmanDecode', () => {
    const result = buildHuffman('ABRACADABRA');
    expect(result.tree).not.toBeNull();
    expect(result.codes.A.length).toBeLessThan(result.codes.C.length);
    expect(result.codes.A.length).toBeLessThan(result.codes.D.length);

    const codeValues = Object.values(result.codes);
    for (let i = 0; i < codeValues.length; i += 1) {
      for (let j = 0; j < codeValues.length; j += 1) {
        if (i !== j) {
          expect(codeValues[j].startsWith(codeValues[i])).toBe(false);
        }
      }
    }

    expect(result.huffmanBits).toBe(result.encodedBits.length);
    expect(result.huffmanBits).toBeLessThan(result.fixedLengthBits);
    expect(huffmanDecode(result.encodedBits, result.tree)).toBe('ABRACADABRA');
  });

  it('handles degenerate empty, single-char, and Korean UTF-8 inputs safely', () => {
    const empty = buildHuffman('');
    expect(empty.tree).toBeNull();
    expect(empty.encodedBits).toBe('');
    expect(empty.huffmanBits).toBe(0);
    expect(empty.ratioPercent).toBe(0);
    expect(huffmanDecode('', empty.tree)).toBe('');

    const single = buildHuffman('AAAAA');
    expect(single.codes.A).toBe('0');
    expect(single.encodedBits).toBe('00000');
    expect(single.huffmanBits).toBe(5);
    expect(huffmanDecode(single.encodedBits, single.tree)).toBe('AAAAA');

    const korean = buildHuffman('가나다라가나');
    expect(korean.tree).not.toBeNull();
    expect(Number.isFinite(korean.ratioPercent)).toBe(true);
    expect(korean.huffmanBits).toBeGreaterThan(0);
    expect(huffmanDecode(korean.encodedBits, korean.tree)).toBe('가나다라가나');

    const bitsKo = inspectTextBits('정보');
    expect(bitsKo.entries).toHaveLength(2);
    expect(bitsKo.totalBytes).toBe(6);
    expect(bitsKo.totalBits).toBe(48);
    expect(bitsKo.entries[0].utf8Bytes).toHaveLength(3);
    expect(bitsKo.entries[0].codePointHex).toBe('U+C815');

    const bitsEn = inspectTextBits('AI');
    expect(bitsEn.totalBytes).toBe(2);
    expect(bitsEn.totalBits).toBe(16);
  });

  it('computes uncompressed image bytes, pixel quantization MSE, and audio wave sampling', () => {
    const img = calcImageBytes(640, 480, 24);
    expect(img.bits).toBe(7372800);
    expect(img.bytes).toBe(921600);
    expect(img.kilobytes).toBe(900);

    const grid = makeGradientGrid8x8();
    const q8 = quantizePixelGrid(grid, 8);
    expect(q8.levels).toBe(256);
    expect(q8.originalBits).toBe(512);
    expect(q8.quantizedBits).toBe(512);
    expect(q8.mse).toBe(0);

    const q2 = quantizePixelGrid(grid, 2);
    expect(q2.levels).toBe(4);
    expect(q2.quantizedBits).toBe(128);
    expect(q2.mse).toBeGreaterThan(0);
    expect(q2.rleBits).toBeGreaterThan(0);

    const audio = sampleAudioWave(8, 3, 1);
    expect(audio.samples).toHaveLength(8);
    expect(audio.levels).toBe(8);
    expect(audio.totalBits).toBe(24);
    expect(audio.mse).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(audio.mse)).toBe(true);
    for (const s of audio.samples) {
      expect(s.levelIndex).toBeGreaterThanOrEqual(0);
      expect(s.levelIndex).toBeLessThan(8);
    }

    const audioLowBit = sampleAudioWave(16, 2, 1);
    const audioHighBit = sampleAudioWave(16, 6, 1);
    expect(audioHighBit.mse).toBeLessThan(audioLowBit.mse);
  });
});

describe('CompressionLab component (StrictMode, 3 presets, malformed initialParams, resetSignal)', () => {
  it('renders lossless-rle-huffman preset, updates text input, and emits unique summary metrics', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(CompressionLab, {
          presetId: 'lossless-rle-huffman',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    const input = screen.getByLabelText('압축할 문자열 입력') as HTMLInputElement;
    expect(input.value).toBe('ABRACADABRA');
    expect(screen.getByRole('img', { name: /허프만 이진 트리/ })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'AAAAABBBCC' } });
    expect(input.value).toBe('AAAAABBBCC');

    const latestParams = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(latestParams).toEqual({ text: 'AAAAABBBCC' });

    const latestSummary = onSummaryChange.mock.calls.slice(-1)[0][0];
    expect(latestSummary.reproduceUrl).toBe('');
    const metricLabels = latestSummary.metrics.map(
      (m: { label: string }) => m.label,
    );
    expect(new Set(metricLabels).size).toBe(metricLabels.length);

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders lossless-vs-lossy preset with C1/C3 wording, 8x8 touch grid, audio SVG, and resetSignal reset', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(CompressionLab, {
          presetId: 'lossless-vs-lossy',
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
      screen.getByText(/무손실 압축\(RLE·허프만\) 대 손실 압축\(색 양자화\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /소리 표본화·양자화 파형/ }),
    ).toBeInTheDocument();

    const pixelGrid = screen.getByTestId('quantize-pixel-grid');
    expect(pixelGrid.className).toContain('touch-canvas');

    // Verify pointer painting on the 8x8 touch canvas updates cell values
    Object.defineProperty(pixelGrid, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        left: 0,
        top: 0,
        width: 160,
        height: 160,
        right: 160,
        bottom: 160,
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: /흰색 \(255\)/ }));
    fireEvent.pointerDown(pixelGrid, {
      clientX: 10,
      clientY: 10,
      pointerId: 1,
    });
    fireEvent.pointerUp(pixelGrid, { pointerId: 1 });
    expect(screen.getByTitle('(0,0) = 255')).toBeInTheDocument();

    const bitDepthSlider = screen.getByLabelText(
      /색 양자화 비트 깊이/,
    ) as HTMLInputElement;
    const sampleRateSlider = screen.getByLabelText(
      /소리 표본화 주파수/,
    ) as HTMLInputElement;
    const audioBitSlider = screen.getByLabelText(
      /소리 양자화 비트/,
    ) as HTMLInputElement;

    expect(bitDepthSlider.className).toContain('min-h-[44px]');
    expect(sampleRateSlider.className).toContain('min-h-[44px]');
    expect(audioBitSlider.className).toContain('min-h-[44px]');

    fireEvent.change(bitDepthSlider, { target: { value: '2' } });
    fireEvent.change(sampleRateSlider, { target: { value: '8' } });
    fireEvent.change(audioBitSlider, { target: { value: '2' } });

    expect(bitDepthSlider.value).toBe('2');
    expect(sampleRateSlider.value).toBe('8');
    expect(audioBitSlider.value).toBe('2');

    // Reset via resetSignal
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(CompressionLab, {
          presetId: 'lossless-vs-lossy',
          presentationMode: true,
          resetSignal: 1,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect((screen.getByLabelText(/색 양자화 비트 깊이/) as HTMLInputElement).value).toBe('3');
    expect((screen.getByLabelText(/소리 표본화 주파수/) as HTMLInputElement).value).toBe('16');
    expect((screen.getByLabelText(/소리 양자화 비트/) as HTMLInputElement).value).toBe('4');

    unmount();
  });

  it('supports keyboard painting on the 8x8 quantize-pixel-grid without turning cells into buttons', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    render(
      createElement(
        StrictMode,
        null,
        createElement(CompressionLab, {
          presetId: 'lossless-vs-lossy',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const pixelGrid = screen.getByTestId('quantize-pixel-grid');
    expect(pixelGrid).toHaveAttribute('tabindex', '0');
    expect(pixelGrid).toHaveAttribute('role', 'application');
    expect(pixelGrid.querySelectorAll('button, [role="button"]')).toHaveLength(0);

    // Select white (255) brush and verify cell (0,1) initially differs from 255
    fireEvent.click(screen.getByRole('button', { name: /흰색 \(255\)/ }));
    expect(screen.queryByTitle('(0,1) = 255')).not.toBeInTheDocument();

    fireEvent.focus(pixelGrid);
    fireEvent.keyDown(pixelGrid, { key: 'ArrowRight' });
    fireEvent.keyDown(pixelGrid, { key: ' ' });
    expect(screen.getByTitle('(0,1) = 255')).toBeInTheDocument();
  });

  it('renders digital-bits preset and falls back cleanly on malformed initialParams', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    render(
      createElement(
        StrictMode,
        null,
        createElement(CompressionLab, {
          presetId: 'digital-bits',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          initialParams: {
            text: 999,
            width: Number.NaN,
            height: -50,
            colorDepthBits: 'invalid',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const textInput = screen.getByLabelText(
      /UTF-8 분석 문자열/,
    ) as HTMLInputElement;
    expect(textInput.value).toBe('정보 AI');

    const latestParams = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(latestParams).toEqual({
      text: '정보 AI',
      width: 640,
      height: 480,
      colorDepthBits: 24,
    });
  });
});
