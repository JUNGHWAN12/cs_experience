import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OsResourceLab from '../../src/labs/os-resource-lab';
import type { LabRuntimeProps } from '../../src/labs/types';
import { decodeUrlParams, encodeUrlParams } from '../../src/lib/prng';

async function mount(presetId: string, initialParams?: Record<string, unknown>) {
  const props = {
    presetId, initialParams, seed: 7, resetSignal: 0, presentationMode: false,
    onPlaybackChange: vi.fn<NonNullable<LabRuntimeProps['onPlaybackChange']>>(),
    onSummaryChange: vi.fn<LabRuntimeProps['onSummaryChange']>(),
    onParamsChange: vi.fn<LabRuntimeProps['onParamsChange']>(),
  };
  const view = render(<OsResourceLab {...props} />);
  let resetSignal = 0;
  await screen.findByRole('radiogroup', { name: '알고리즘' }, { timeout: 5000 });
  return {
    ...view, props,
    playback: () => props.onPlaybackChange.mock.lastCall![0]!,
    metrics: () => props.onSummaryChange.mock.lastCall![0].metrics,
    share: () => decodeUrlParams(encodeUrlParams(props.onParamsChange.mock.lastCall![0]))!,
    reset: (params?: Record<string, unknown>) => view.rerender(
      <OsResourceLab {...props} resetSignal={++resetSignal} initialParams={params} />,
    ),
  };
}

function change(name: string, value: number) {
  fireEvent.change(screen.getByRole('spinbutton', { name }), { target: { value: String(value) } });
}

function select(name: RegExp) {
  fireEvent.click(screen.getByRole('radio', { name }));
}

function checkTargets() {
  for (const element of document.querySelectorAll('input, button')) {
    const target = element.matches('[type=radio]') ? element.closest('label') : element;
    expect(target).toHaveClass('min-h-[44px]', 'min-w-[44px]');
  }
}

describe('CPU 스케줄링', () => {
  it('알고리즘별 간트 구간과 평균 시간을 글자로 표시하고 결과를 보고한다', async () => {
    const { props, metrics } = await mount('cpu-scheduling');
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(props.onParamsChange).toHaveBeenLastCalledWith({ algorithm: 'FCFS', quantum: 4, workload: 'classic' }, 7);
    const gantt = screen.getByRole('img', { name: /간트 차트/ });
    const labels = () => Array.from(gantt.querySelectorAll('text'), el => el.textContent).filter(t => t?.startsWith('P'));
    expect(labels()).toEqual(['P1', 'P2', 'P3']);
    const table = within(screen.getByRole('table', { name: '평균 시간' }));
    expect(table.getByText('17')).toBeInTheDocument();
    expect(table.getByText('27')).toBeInTheDocument();
    select(/SJF/);
    expect(labels()).toEqual(['P2', 'P3', 'P1']);
    expect(metrics()).toEqual([
      { label: '평균 대기 시간', value: '3' },
      { label: '평균 반환 시간', value: '13' },
    ]);
    select(/우선순위/);
    change('P1 우선순위', 1);
    expect(labels()).toEqual(['P1', 'P2', 'P3']);
    select(/라운드 로빈/);
    expect(labels()).toHaveLength(8);
    change('시간 할당량', 0);
    expect(screen.getByRole('alert')).toHaveTextContent(/1/);
    expect(labels()).toHaveLength(8);
    checkTargets();
  });

  it('작업을 여섯 개까지 편집하고 공유 링크와 초기화를 재현한다', async () => {
    const { share, reset, props } = await mount('cpu-scheduling');
    const add = screen.getByRole('button', { name: '프로세스 추가' });
    for (let i = 0; i < 3; i++) fireEvent.click(add);
    expect(add).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'P4 삭제' }));
    change('P6 도착 시각', 5);
    change('P6 실행 시간', 9);
    select(/라운드 로빈/);
    change('시간 할당량', 2);
    const shared = share();
    expect(shared).toMatchObject({ algorithm: 'RR', quantum: 2, workload: 'custom' });
    const summary = props.onSummaryChange.mock.lastCall![0];
    reset();
    expect(screen.queryByLabelText('P6 도착 시각')).toBeNull();
    expect(screen.getByRole('radio', { name: /FCFS/ })).toBeChecked();
    reset(shared);
    expect(screen.getByLabelText('P6 도착 시각')).toHaveValue(5);
    expect(screen.getByLabelText('P6 실행 시간')).toHaveValue(9);
    expect(screen.getByLabelText('시간 할당량')).toHaveValue(2);
    expect(props.onSummaryChange).toHaveBeenLastCalledWith(summary);
  });

  it('재생 시각에 따라 상태와 유휴 구간을 표시하고 종료 시 재생기를 해제한다', async () => {
    const { playback, unmount, props } = await mount('cpu-scheduling');
    const states = within(screen.getByRole('table', { name: /프로세스 상태/ }));
    expect(playback().totalSteps).toBe(31);
    expect(states.getByRole('row', { name: /P1 실행 중/ })).toBeInTheDocument();
    act(() => playback().onSeek(24));
    expect(states.getByRole('row', { name: /P2 실행 중/ })).toBeInTheDocument();
    act(() => playback().onSeek(30));
    expect(states.getAllByText('종료')).toHaveLength(3);
    change('P1 도착 시각', 10);
    expect(playback().currentStep).toBe(0);
    act(() => playback().onSeek(7));
    expect(states.getByRole('row', { name: /P1 도착 전/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /간트 차트/ })).toHaveTextContent('유휴');
    unmount();
    expect(props.onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('잘못된 링크의 할당량과 작업 목록을 기본값으로 복구한다', async () => {
    const { share } = await mount('cpu-scheduling', { algorithm: 'RR', quantum: 0, workload: 'custom', procs: [null] });
    expect(share()).toEqual({ algorithm: 'RR', quantum: 4, workload: 'classic' });
  });
});

describe('디스크 스케줄링', () => {
  it('네 알고리즘의 거리를 비교하고 방향에 따라 SVG 경로를 바꾼다', async () => {
    const { metrics, props } = await mount('disk-scheduling');
    const table = within(screen.getByRole('table', { name: '알고리즘 4개 한눈에 비교' }));
    for (const n of [640, 236, 331, 382]) expect(table.getByText(String(n))).toBeInTheDocument();
    const chart = screen.getByRole('img', { name: /헤드 이동 경로/ });
    const path = () => chart.querySelector('polyline')!.getAttribute('points');
    const initial = path();
    select(/^SCAN/);
    expect(path()).not.toBe(initial);
    expect(chart).toHaveTextContent('199');
    const up = path();
    select(/작은 번호/);
    expect(path()).not.toBe(up);
    expect(metrics()).toEqual([{ label: '총 이동 거리', value: '236' }]);
    expect(props.onParamsChange).toHaveBeenLastCalledWith(
      { algorithm: 'SCAN', head: 53, direction: 'down', workload: 'classic' }, 7,
    );
    checkTargets();
  });

  it('시작 위치를 변경하고 공유 링크에서 경로를 복원한다', async () => {
    const { reset, share, metrics } = await mount('disk-scheduling');
    change('헤드 시작 위치', 98);
    expect(metrics()).toEqual([{ label: '총 이동 거리', value: '595' }]);
    select(/C-SCAN/);
    const shared = share();
    const path = screen.getByRole('img').getAttribute('aria-label');
    reset();
    expect(screen.getByLabelText('헤드 시작 위치')).toHaveValue(53);
    expect(metrics()).toEqual([{ label: '총 이동 거리', value: '640' }]);
    reset(shared);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', path);
    expect(screen.getByLabelText('헤드 시작 위치')).toHaveValue(98);
  });
});
