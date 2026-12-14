import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OsResourceLab from '../../src/labs/os-resource-lab';
import type { LabRuntimeProps } from '../../src/labs/types';
import { decodeUrlParams, encodeUrlParams } from '../../src/lib/prng';

const defaults = { strategy: 'first', mode: 'variable', workload: 'classic' };

async function mount(initialParams?: Record<string, unknown>) {
  const props = {
    presetId: 'memory-placement', initialParams, seed: 7, resetSignal: 0, presentationMode: true,
    onPlaybackChange: vi.fn<NonNullable<LabRuntimeProps['onPlaybackChange']>>(),
    onSummaryChange: vi.fn<LabRuntimeProps['onSummaryChange']>(),
    onParamsChange: vi.fn<LabRuntimeProps['onParamsChange']>(),
  };
  const view = render(<OsResourceLab {...props} />);
  let resetSignal = 0;
  await screen.findByRole('radiogroup', { name: '배치 전략' });
  return {
    props, unmount: view.unmount,
    playback: () => props.onPlaybackChange.mock.lastCall![0]!,
    summary: () => props.onSummaryChange.mock.lastCall![0],
    share: () => decodeUrlParams(encodeUrlParams(props.onParamsChange.mock.lastCall![0]))!,
    reset: (params?: Record<string, unknown>) => view.rerender(
      <OsResourceLab {...props} resetSignal={++resetSignal} initialParams={params} />,
    ),
  };
}

const chart = () => screen.getByRole('img', { name: /메모리 배치/ });
const select = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const edit = (name: RegExp, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

describe('메모리 배치 전략과 단편화', () => {
  it('전략 세 가지와 분할 방식 두 가지를 선택하고 최종 결과를 비교한다', async () => {
    const { props, summary } = await mount();
    expect(props.onParamsChange).toHaveBeenLastCalledWith(defaults, 7);
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByRole('radio', { name: '최초 적합' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '가변 분할' })).toBeChecked();
    const table = within(screen.getByRole('table', { name: '전략 3개 비교' }));
    expect(table.getByRole('row', { name: /최초 적합.*426.*959.*300.*0/ })).toBeInTheDocument();
    expect(table.getByRole('row', { name: /최적 적합.*없음.*533.*174.*0/ })).toBeInTheDocument();
    expect(table.getByRole('row', { name: /최악 적합.*426.*959.*300.*0/ })).toBeInTheDocument();
    expect(summary().metrics).toEqual([
      { label: '실패 요청 수', value: '1' },
      { label: '외부 단편화', value: '있음' },
      { label: '내부 단편화', value: '0KB' },
    ]);
    select('최악 적합');
    select('고정 분할');
    select('최적 적합');
    expect(summary().metrics).toEqual([
      { label: '실패 요청 수', value: '0' },
      { label: '외부 단편화', value: '없음' },
      { label: '내부 단편화', value: '433KB' },
    ]);
    for (const input of screen.getAllByRole('radio').concat(screen.getAllByRole('textbox'))) {
      const target = input.matches('[type=radio]') ? input.closest('label') : input;
      expect(target).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    }
  });

  it('요청별로 막대의 글자와 실패 이유를 갱신하고 재생기를 해제한다', async () => {
    const { playback, props, unmount } = await mount();
    expect(playback().totalSteps).toBe(5);
    expect(chart()).toHaveTextContent('빈 공간 500');
    act(() => playback().onStepDelta(1));
    expect(chart()).toHaveTextContent('요청 212');
    expect(chart()).toHaveTextContent('빈 공간 288');
    expect(chart()).not.toHaveTextContent('요청 417');
    act(() => playback().onSeek(4));
    expect(playback().stepLabel).toMatch(/426.*실패/);
    expect(screen.getByText(/959.*300.*외부 단편화/)).toBeInTheDocument();
    select('최적 적합');
    expect(playback().currentStep).toBe(0);
    select('고정 분할');
    act(() => playback().onSeek(1));
    expect(chart()).toHaveTextContent('내부 단편화 88');
    expect(chart()).not.toHaveTextContent('빈 공간 88');
    unmount();
    expect(props.onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('잘못된 크기를 한국어로 알리고 마지막 유효한 설정을 유지한다', async () => {
    const { share, playback, summary } = await mount();
    for (const name of [/분할 크기/, /요청 크기/]) {
      const input = screen.getByRole('textbox', { name });
      const original = (input as HTMLInputElement).value;
      for (const bad of ['', '0', '-5', 'abc', '10000', '1,2,3,4,5,6,7,8,9']) {
        edit(name, bad);
        expect(screen.getByRole('alert')).toHaveTextContent(/정수/);
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(share()).toEqual(defaults);
      }
      edit(name, original);
      expect(screen.queryByRole('alert')).toBeNull();
    }
    edit(/분할 크기/, '100');
    edit(/요청 크기/, '1000');
    act(() => playback().onSeek(1));
    expect(playback().stepLabel).toMatch(/1000.*실패/);
    expect(summary().metrics).toContainEqual({ label: '외부 단편화', value: '없음' });
  });

  it('사용자 설정과 요약을 공유 링크로 재현하고 초기화한다', async () => {
    const { playback, reset, share, summary } = await mount();
    edit(/분할 크기/, '500, 300');
    edit(/요청 크기/, '200 300 300');
    select('최적 적합');
    select('고정 분할');
    const params = share();
    expect(params).toEqual({
      strategy: 'best', mode: 'fixed', workload: 'custom', partitions: [500, 300], requests: [200, 300, 300],
    });
    const report = summary();
    act(() => playback().onSeek(3));
    reset();
    expect(share()).toEqual(defaults);
    expect(playback().currentStep).toBe(0);
    reset(params);
    expect(share()).toEqual(params);
    expect(summary()).toEqual(report);
    expect(screen.getByRole('textbox', { name: /분할 크기/ })).toHaveValue('500, 300');
    expect(playback().totalSteps).toBe(4);
  });

  it('잘못된 링크는 기본 예제로 복구한다', async () => {
    const { share } = await mount({
      strategy: 'invalid', mode: 'invalid', workload: 'custom', partitions: [null], requests: ['abc'],
    });
    expect(share()).toEqual(defaults);
    expect(chart()).toHaveTextContent('빈 공간 500');
  });
});
