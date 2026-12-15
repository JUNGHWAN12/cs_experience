import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CompressionLab from '../../src/labs/compression-lab';
import CreativeArtLab from '../../src/labs/creative-art-lab';
import SimulationLab from '../../src/labs/simulation-lab';
import type { StepPlaybackState } from '../../src/labs/types';

const runtime = {
  presentationMode: false,
  seed: 7,
  resetSignal: 0,
  onParamsChange: vi.fn(),
  onSummaryChange: vi.fn(),
};

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function focusWidget(name: RegExp, description: string) {
  const widget = screen.getByRole('application', { name });
  expect(widget).toHaveAttribute('aria-roledescription', description);
  expect(widget).toHaveAccessibleName(/방향키.*Space.*Enter/);
  expect(screen.getByText(/방향키.*Space 또는 Enter/)).toHaveClass('break-keep');
  expect(widget.tabIndex).toBe(0);
  const status = within(widget).getByRole('status');
  expect(status).toHaveClass('sr-only');
  expect(status).toHaveAttribute('aria-live', 'polite');
  expect(status).toHaveAttribute('aria-atomic', 'true');
  act(() => widget.focus());
  expect(status).toBeEmptyDOMElement();
  return { widget, status };
}

function tap(target: HTMLElement) {
  target.getBoundingClientRect = () => new DOMRect(0, 0, 320, 320);
  const point = { clientX: 10, clientY: 10, pointerId: 1 };
  fireEvent.pointerDown(target, point);
  fireEvent.pointerUp(target, point);
}

it('announces pixel movement and brush strokes only from the keyboard', () => {
  render(<CompressionLab {...runtime} presetId="lossless-vs-lossy" />);
  fireEvent.click(screen.getByRole('button', { name: /흰색/ }));
  const { widget, status } = focusWidget(/8×8 픽셀 격자/, '그리기 격자');
  fireEvent.keyDown(widget, { key: 'ArrowRight' });
  expect(status).toHaveTextContent('1행 2열, 명암 4');
  expect(within(widget).getByTitle('(0,1) = 4')).toBeInTheDocument();
  fireEvent.keyDown(widget, { key: ' ' });
  expect(status).toHaveTextContent('1행 2열, 흰색 (255) 브러시로 칠함');
  expect(within(widget).getByTitle('(0,1) = 255')).toBeInTheDocument();
  expect(widget).toHaveFocus();

  const message = status.textContent;
  tap(widget);
  expect(within(widget).getByTitle('(0,0) = 255')).toBeInTheDocument();
  expect(status.textContent).toBe(message);
});

it('announces art focus movement and pinning only from the keyboard', () => {
  render(<CreativeArtLab {...runtime} presetId="interactive-canvas" />);
  const { widget, status } = focusWidget(/미디어 아트 캔버스/, '그리기 캔버스');
  fireEvent.keyDown(widget, { key: 'ArrowRight' });
  expect(status).toHaveTextContent('가로 55%, 세로 50%, 초점 이동');
  expect(screen.getByTestId('kpi-pointer')).toHaveTextContent('55%, 50%');
  fireEvent.keyDown(widget, { key: 'Enter' });
  expect(status).toHaveTextContent('가로 55%, 세로 50%, 초점 고정');
  expect(screen.getByRole('button', { name: '초점 해제' })).toHaveAttribute('aria-pressed', 'true');
  expect(widget).toHaveFocus();

  const message = status.textContent;
  tap(widget);
  expect(screen.getByRole('button', { name: '초점 고정' })).toHaveAttribute('aria-pressed', 'false');
  expect(status.textContent).toBe(message);
  fireEvent.click(screen.getByRole('button', { name: '+1 프레임' }));
  expect(status.textContent).toBe(message);
});

it('announces Life movement and initial cell edits only from the keyboard', () => {
  let playback: StepPlaybackState | null = null;
  render(
    <SimulationLab
      {...runtime}
      presetId="ca-agent-sir"
      initialParams={{ subMode: 'life', lifePattern: 'blinker' }}
      onPlaybackChange={(next) => { playback = next; }}
    />,
  );
  const { widget, status } = focusWidget(/16×16 생명 게임 격자/, '셀 격자');
  const canvas = within(widget).getByRole('img', { name: /생명 게임 격자/ });
  fireEvent.keyDown(widget, { key: 'ArrowRight' });
  expect(status).toHaveTextContent('8행 9열, 생존');
  expect(screen.getByTestId('life-alive-count')).toHaveTextContent('3칸');
  act(() => playback!.onStepDelta(1));
  expect(canvas).toHaveAccessibleName(/t=1 /);
  expect(status).toHaveTextContent('8행 9열, 생존');
  fireEvent.keyDown(widget, { key: 'ArrowLeft' });
  fireEvent.keyDown(widget, { key: 'ArrowRight' });
  expect(status).toHaveTextContent('8행 9열, 비어 있음');
  fireEvent.keyDown(widget, { key: ' ' });
  expect(status).toHaveTextContent('8행 9열, 초기 셀 비어 있음');
  expect(screen.getByTestId('life-alive-count')).toHaveTextContent('2칸');
  expect(widget).toHaveFocus();

  const message = status.textContent;
  tap(canvas);
  expect(screen.getByTestId('life-alive-count')).toHaveTextContent('3칸');
  expect(status.textContent).toBe(message);
});

it('exposes all three simulation canvases as named images and only Life as an application', () => {
  render(<SimulationLab {...runtime} presetId="ca-agent-sir" />);
  expect(screen.getByRole('img', { name: /SIR 에이전트 공간/ })).toBeInTheDocument();
  expect(screen.queryByRole('application')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /콘웨이 생명 게임/ }));
  expect(screen.getByRole('img', { name: /생명 게임 격자/ })).toBeInTheDocument();
  expect(screen.getByRole('application')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /산불 확산 모델/ }));
  expect(screen.getByRole('img', { name: /산불 확산 격자/ })).toBeInTheDocument();
  expect(screen.queryByRole('application')).toBeNull();
});
