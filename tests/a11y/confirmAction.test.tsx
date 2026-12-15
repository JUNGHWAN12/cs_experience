import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmActionButton } from '../../src/components/ConfirmActionButton';
import { Layout } from '../../src/components/Layout';
import ProjectCanvasLab from '../../src/labs/project-canvas-lab';
import {
  clearStudyData,
  getBookmarks,
  PROJECT_DRAFT_STORAGE_KEY,
  STUDY_STORAGE_KEY,
  toggleBookmark,
} from '../../src/lib/studyStorage';
import tokens from '../../src/styles/tokens.css?raw';

afterEach(() => {
  vi.useRealTimers();
  clearStudyData();
});

it('sets a 44px base height for select, summary and text-like inputs', () => {
  const base = tokens.slice(tokens.indexOf('@layer base'), tokens.indexOf('@layer utilities'));
  const excluded = ['checkbox', 'radio', 'range', 'hidden', 'color', 'file'];
  const input = 'input' + excluded.map(type => `:not([type="${type}"])`).join('');
  const rule = base.split('}').find(block => block.includes(input));
  expect(rule).toMatch(/\bselect\b/);
  expect(rule).toMatch(/\bsummary\b/);
  expect(rule).toMatch(/min-height:\s*44px/);
});

describe('ConfirmActionButton', () => {
  const label = '초안 비우기';
  const confirmLabel = '한 번 더 누르면 초안이 지워집니다';

  function setup(timeoutMs?: number) {
    const onConfirm = vi.fn();
    const { unmount } = render(
      <ConfirmActionButton
        label={label}
        confirmLabel={confirmLabel}
        onConfirm={onConfirm}
        timeoutMs={timeoutMs}
      />,
    );
    const button = screen.getByRole('button', { name: label });
    fireEvent.click(button);
    return { button, onConfirm, unmount };
  }

  it('announces the warning and confirms exactly once on the second press', () => {
    const { button, onConfirm } = setup();
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAccessibleName(confirmLabel);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent(confirmLabel);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(button).toHaveAccessibleName(label);
    expect(status).toBeEmptyDOMElement();
  });

  it.each(['Escape', 'blur'])('disarms on %s', (reason) => {
    const { button, onConfirm } = setup();
    if (reason === 'blur') fireEvent.blur(button);
    else fireEvent.keyDown(button, { key: 'Escape' });
    expect(button).toHaveAccessibleName(label);
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('disarms after five seconds and clears the timer on unmount', () => {
    vi.useFakeTimers();
    const { button, onConfirm, unmount } = setup();
    act(() => vi.advanceTimersByTime(4999));
    expect(button).toHaveAccessibleName(confirmLabel);
    act(() => vi.advanceTimersByTime(1));
    expect(button).toHaveAccessibleName(label);
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('honors a custom timeout', () => {
    vi.useFakeTimers();
    const { button, onConfirm } = setup(200);
    act(() => vi.advanceTimersByTime(200));
    expect(button).toHaveAccessibleName(label);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blocks repeated activation while pending and announces a failed reset', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('Storage unavailable'));
    render(
      <ConfirmActionButton
        label={label}
        confirmLabel={confirmLabel}
        onConfirm={onConfirm}
        errorMessage="기록을 초기화하지 못했습니다."
      />,
    );
    const button = screen.getByRole('button');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('초기화하지 못했습니다'));
    expect(button).toHaveAccessibleName(label);
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

it('keeps a stored bookmark until the second header reset press', async () => {
  toggleBookmark('info-1-3-quick-sort');
  const saved = localStorage.getItem(STUDY_STORAGE_KEY);
  expect(saved).toContain('info-1-3-quick-sort');
  render(<MemoryRouter><Layout><div /></Layout></MemoryRouter>);
  const button = screen.getByRole('button', { name: '내 기록 초기화' });
  fireEvent.click(button);
  expect(localStorage.getItem(STUDY_STORAGE_KEY)).toBe(saved);
  expect(button).toHaveAccessibleName('한 번 더 누르면 모든 기록이 지워집니다');
  fireEvent.click(button);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('초기화했습니다'));
  expect(getBookmarks()).toEqual([]);
});

it.each([
  ['project-sdgs-mvp', '발견한 문제 상황'],
  ['rubric-evaluation', '윤리적 관점 근거 및 개선 메모'],
])('keeps %s draft text until the second erase press', (presetId, field) => {
  render(
    <ProjectCanvasLab
      presetId={presetId}
      presentationMode={false}
      seed={7}
      resetSignal={0}
      onParamsChange={vi.fn()}
      onSummaryChange={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '예시 채우기' }));
  expect(screen.getByRole('status')).toHaveTextContent('예시');
  const input = screen.getByLabelText(field);
  const text = '설문에 참여한 학생의 개인정보를 보호합니다.';
  fireEvent.change(input, { target: { value: text } });
  const button = screen.getByRole('button', { name: '초안 비우기' });
  fireEvent.click(button);
  expect(input).toHaveValue(text);
  expect(localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).toContain(text);
  expect(button).toHaveAccessibleName('한 번 더 누르면 초안이 지워집니다');
  expect(screen.getByRole('status')).toHaveTextContent('한 번 더 누르면 초안이 지워집니다');
  fireEvent.click(button);
  expect(input).toHaveValue('');
  expect(screen.getByRole('status')).toHaveTextContent('초안을 비웠습니다');
});
