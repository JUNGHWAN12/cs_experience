import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OsResourceLab from '../../src/labs/os-resource-lab';
import type { LabRuntimeProps } from '../../src/labs/types';
import { decodeUrlParams, encodeUrlParams } from '../../src/lib/prng';

async function mount(initialParams?: Record<string, unknown>) {
  const props = {
    presetId: 'page-replacement', initialParams, seed: 7, resetSignal: 0, presentationMode: false,
    onPlaybackChange: vi.fn<NonNullable<LabRuntimeProps['onPlaybackChange']>>(),
    onSummaryChange: vi.fn<LabRuntimeProps['onSummaryChange']>(),
    onParamsChange: vi.fn<LabRuntimeProps['onParamsChange']>(),
  };
  const view = render(<OsResourceLab {...props} />);
  await screen.findByRole('radiogroup', { name: '알고리즘' }, { timeout: 5000 });
  let signal = 0;
  return {
    ...view, props,
    playback: () => props.onPlaybackChange.mock.lastCall![0]!,
    summary: () => props.onSummaryChange.mock.lastCall![0],
    share: () => decodeUrlParams(encodeUrlParams(props.onParamsChange.mock.lastCall![0]))!,
    reset: (params?: Record<string, unknown>) => view.rerender(
      <OsResourceLab {...props} resetSignal={++signal} initialParams={params} />,
    ),
  };
}

function choose(name: string) {
  fireEvent.click(screen.getByRole('radio', { name }));
}

function setFrames(frames: number) {
  fireEvent.change(screen.getByRole('combobox', { name: '프레임 수' }), { target: { value: String(frames) } });
}

function enterRefs(value: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '참조열 직접 입력' }), { target: { value } });
}

const defaults = { algorithm: 'FIFO', frames: 3, workload: 'classic' };

describe('페이지 교체 프리셋', () => {
  it('세 가지 교체 알고리즘과 프레임 1~7개를 선택하고 전체 결과를 보고한다', async () => {
    const { props, summary, share } = await mount();
    expect(props.onParamsChange).toHaveBeenLastCalledWith(defaults, 7);
    expect(summary().metrics).toEqual([
      { label: '페이지 부재 수', value: '15' },
      { label: '적중 수', value: '5' },
      { label: '부재율', value: '75%' },
    ]);
    expect(screen.getByText(/처음 참조될 때 적재되어 빈 프레임에서도 부재가 생깁니다/)).toBeInTheDocument();
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    choose('LRU');
    expect(summary().metrics[0].value).toBe('12');
    choose('OPT');
    expect(summary().metrics[0].value).toBe('9');
    setFrames(1);
    expect(share().frames).toBe(1);
    choose('FIFO');
    setFrames(7);
    expect(summary().metrics[0].value).toBe('6');
    expect(share()).toEqual({ ...defaults, frames: 7 });
  });

  it('참조 순서별 프레임과 부재·적중·교체를 표시하고 재생 단계를 따라간다', async () => {
    const { playback, unmount, props } = await mount();
    const table = within(screen.getByRole('table', { name: '참조 순서별 프레임 상태' }));
    const frameRows = table.getAllByRole('row', { name: /^프레임 \d/ });
    expect(frameRows).toHaveLength(3);
    expect(frameRows.map(row => within(row).getAllByRole('cell')[3].textContent)).toEqual(['2', '0', '1']);
    expect(table.getAllByText('부재')).toHaveLength(15);
    expect(table.getAllByText('적중')).toHaveLength(5);
    expect(table.getAllByText('교체: 7')[0]).toBeInTheDocument();
    expect(playback()).toMatchObject({ currentStep: 0, totalSteps: 20 });
    expect(screen.getByRole('img', { name: /현재 프레임/ })).toHaveTextContent('빈칸');
    act(() => playback().onStepDelta(1));
    expect(playback().currentStep).toBe(1);
    act(() => playback().onSeek(3));
    expect(table.getByRole('columnheader', { current: 'step' })).toHaveTextContent('4');
    expect(playback().stepLabel).toContain('교체: 7');
    act(() => playback().onStepDelta(1));
    expect(playback().stepLabel).toContain('적중');
    setFrames(4);
    expect(playback().currentStep).toBe(0);
    unmount();
    expect(props.onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('부재 횟수가 늘어난 칸에만 벨레이디의 모순을 표시한다', async () => {
    const { share, reset } = await mount();
    choose('벨레이디 예제');
    const table = within(screen.getByRole('table', { name: '프레임 수 1~7별 부재 횟수' }));
    const rows = table.getAllByRole('row');
    expect(rows).toHaveLength(8);
    expect(rows[0]).toHaveTextContent(/FIFO.*LRU.*OPT/);
    const values = (n: number) => within(rows[n]).getAllByRole('cell');
    expect(values(3)[0]).toHaveTextContent('9');
    expect(values(4)[0]).toHaveTextContent(/10.*벨레이디의 모순/);
    expect(values(3)[1]).toHaveTextContent('10');
    expect(values(4)[1]).toHaveTextContent('8');
    expect(table.getAllByText('벨레이디의 모순')).toHaveLength(1);
    setFrames(4);
    const link = share();
    expect(link).toEqual({ ...defaults, frames: 4, workload: 'belady' });
    choose('기본');
    expect(table.queryByText('벨레이디의 모순')).toBeNull();
    reset(link);
    expect(screen.getByRole('radio', { name: '벨레이디 예제' })).toBeChecked();
    expect(screen.getByRole('combobox')).toHaveValue('4');
  });

  it('잘못된 참조열을 한국어로 안내하고 마지막 유효한 설정을 유지한다', async () => {
    const { share, playback } = await mount();
    choose('직접 입력');
    enterRefs('1 1 1');
    const valid = share();
    for (const bad of ['', 'a', '10', '1 2 -3', Array(31).fill('1').join(' ')]) {
      enterRefs(bad);
      expect(screen.getByRole('alert')).toHaveTextContent(/[가-힣]/);
      expect(screen.getByRole('textbox')).toBeInvalid();
      expect(share()).toEqual(valid);
      expect(playback().totalSteps).toBe(3);
    }
    enterRefs('9');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(playback().totalSteps).toBe(1);
  });

  it('직접 입력한 참조열과 설정을 초기화하고 공유 링크로 복원한다', async () => {
    const { reset, share, summary } = await mount();
    choose('직접 입력');
    choose('LRU');
    setFrames(1);
    enterRefs('1 1 1');
    const link = share();
    const result = summary();
    expect(link).toEqual({ algorithm: 'LRU', frames: 1, workload: 'custom', refs: [1, 1, 1] });
    expect(result.metrics[2].value).toBe('33.33%');
    for (const field of document.querySelectorAll('input, select')) {
      const target = field.matches('[type=radio]') ? field.closest('label') : field;
      expect(target).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    }
    reset();
    expect(share()).toEqual(defaults);
    expect(screen.queryByRole('textbox')).toBeNull();
    reset(link);
    expect(screen.getByRole('textbox')).toHaveValue('1 1 1');
    expect(summary()).toEqual(result);
  });

  it('공유 링크에 잘못된 프레임 수나 참조열이 있으면 안전하게 복구한다', async () => {
    const { share } = await mount({ algorithm: '?', frames: 8, workload: 'custom', refs: [null, -1] });
    expect(screen.getByRole('alert')).toHaveTextContent(/[가-힣]/);
    expect(share()).toEqual(defaults);
  });
});
