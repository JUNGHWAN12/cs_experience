import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import viteConfig from '../vite.config';
import tokensCss from '../src/styles/tokens.css?raw';
import indexHtml from '../index.html?raw';
import App from '../src/App';
import {
  createSeededRng,
  decodeUrlParams,
  encodeUrlParams,
  normalizeSeed,
} from '../src/lib/prng';
import { useStepPlayer } from '../src/lib/useStepPlayer';

describe('foundation smoke checks', () => {
  it('configures vite base as ./', () => {
    expect(viteConfig).toMatchObject({ base: './' });
  });

  it('defines the navy and cobalt design tokens without pure black or external CDNs', () => {
    expect(tokensCss).toContain('--p-bg: #ffffff');
    expect(tokensCss).toContain('--p-surface: #f3f6fb');
    expect(tokensCss).toContain('--p-ink: #11264a');
    expect(tokensCss).toContain('--p-muted: #485d75');
    expect(tokensCss).toContain('--p-accent: #164ce4');
    expect(tokensCss.toLowerCase()).not.toContain('#000000');

    expect(indexHtml).not.toContain('fonts.googleapis.com');
    expect(indexHtml).not.toContain('cdn.jsdelivr.net');
  });

  it('provides deterministic prng and safe url param serialization', () => {
    const rngA = createSeededRng(42);
    const rngB = createSeededRng(42);
    const seqA = Array.from({ length: 5 }, () => rngA());
    const seqB = Array.from({ length: 5 }, () => rngB());

    expect(seqA).toEqual(seqB);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }

    expect(normalizeSeed('abc', 100)).toBe(100);
    expect(normalizeSeed('1234', 100)).toBe(1234);
    expect(normalizeSeed('9007199254740993', 100)).toBe(100);
    expect(normalizeSeed('-9007199254740993', 100)).toBe(100);

    const payload = { seed: 42, mode: '탐구', items: [1, 2, 3] };
    const encoded = encodeUrlParams(payload);
    expect(decodeUrlParams(encoded)).toEqual(payload);
    expect(decodeUrlParams('invalid!!!')).toBeNull();
  });

  it('renders App root main landmark inside MemoryRouter', () => {
    const { container } = render(
      createElement(MemoryRouter, null, createElement(App)),
    );
    const main = container.querySelector('main#top');
    expect(main).toBeInTheDocument();
  });

  it('manages step playback controls cleanly in useStepPlayer', () => {
    vi.useFakeTimers();
    try {
      const renderSnapshots: { total: number; isPlaying: boolean }[] = [];
      const { result, rerender } = renderHook(
        ({ total }) => {
          const state = useStepPlayer(total, 100);
          renderSnapshots.push({ total, isPlaying: state.isPlaying });
          return state;
        },
        { initialProps: { total: 3 } },
      );

      expect(result.current.currentStep).toBe(0);
      expect(result.current.totalSteps).toBe(3);
      expect(result.current.isPlaying).toBe(false);
      expect(result.current.speedMs).toBe(100);

      act(() => {
        result.current.onPlayPause();
      });
      expect(result.current.isPlaying).toBe(true);

      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(result.current.currentStep).toBe(1);
      expect(result.current.isPlaying).toBe(true);

      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(result.current.currentStep).toBe(2);
      expect(result.current.isPlaying).toBe(false);

      // Replaying from the final step restarts from 0
      act(() => {
        result.current.onPlayPause();
      });
      expect(result.current.currentStep).toBe(0);
      expect(result.current.isPlaying).toBe(true);

      // Shrinking totalSteps to <= 1 stops playback immediately on that exact render
      renderSnapshots.length = 0;
      rerender({ total: 1 });
      expect(renderSnapshots.length).toBeGreaterThan(0);
      expect(renderSnapshots[0]).toEqual({ total: 1, isPlaying: false });
      expect(result.current.currentStep).toBe(0);
      expect(result.current.isPlaying).toBe(false);

      rerender({ total: 4 });
      act(() => {
        result.current.onStepDelta(2);
      });
      expect(result.current.currentStep).toBe(2);

      act(() => {
        result.current.onSeek(10);
      });
      expect(result.current.currentStep).toBe(3);

      act(() => {
        result.current.onSpeedChange(250);
      });
      expect(result.current.speedMs).toBe(250);

      act(() => {
        result.current.reset();
      });
      expect(result.current.currentStep).toBe(0);
      expect(result.current.isPlaying).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
