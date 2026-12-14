import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OsResourceLab from '../../src/labs/os-resource-lab';
import type { LabRuntimeProps } from '../../src/labs/types';
import { decodeUrlParams, encodeUrlParams } from '../../src/lib/prng';

async function mount(initialParams?: Record<string, unknown>) {
  const props = {
    presetId: 'deadlock', seed: 7, initialParams, resetSignal: 0, presentationMode: true,
    onParamsChange: vi.fn<LabRuntimeProps['onParamsChange']>(),
    onSummaryChange: vi.fn<LabRuntimeProps['onSummaryChange']>(),
    onPlaybackChange: vi.fn<NonNullable<LabRuntimeProps['onPlaybackChange']>>(),
  };
  const view = render(<OsResourceLab {...props} />);
  await screen.findByRole('radiogroup', { name: '시나리오' }, { timeout: 5000 });
  let resetSignal = 0;
  return {
    props,
    summary: () => props.onSummaryChange.mock.lastCall![0],
    reset: (params?: Record<string, unknown>) => view.rerender(
      <OsResourceLab {...props} initialParams={params} resetSignal={++resetSignal} />,
    ),
  };
}

function end(process: string) {
  fireEvent.click(screen.getByRole('button', { name: process + ' 종료' }));
}

describe('교착 상태와 자원 할당 그래프', () => {
  it('기본 그래프에서 순환, 요청과 할당 방향, 교착 상태의 네 조건을 읽을 수 있다', async () => {
    const { props, summary } = await mount();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: /기본/ })).toBeChecked();
    expect(screen.getByRole('region', { name: /교착 상태/ })).toHaveClass('text-lg');
    const svg = screen.getByRole('img', { name: /자원 할당 그래프/ });
    expect(svg).toHaveAccessibleName(/요청.*P1 → R2.*할당.*R1 → P1/);
    expect(svg.querySelectorAll('rect')).toHaveLength(2);
    expect(svg.querySelectorAll('circle')).toHaveLength(4);
    expect(svg.querySelectorAll('[marker-end]')).toHaveLength(4);
    expect(svg.querySelectorAll('[stroke-dasharray]')).toHaveLength(2);
    for (const id of ['P1', 'P2', 'R1', 'R2']) expect(svg).toHaveTextContent(id);
    expect(screen.getByText(/요청.*점선/)).toBeVisible();
    expect(screen.getByText(/할당.*실선/)).toBeVisible();
    expect(screen.getByText(/P1 → R2 → P2 → R1 → P1/)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('교착 상태: P1, P2');
    const table = within(screen.getByRole('table', { name: /교착 상태/ }));
    for (const name of ['상호 배제', '점유와 대기', '비선점', '순환 대기']) {
      expect(table.getByRole('rowheader', { name })).toBeVisible();
    }
    expect(table.getByRole('row', { name: /순환 대기.*성립/ })).toBeVisible();
    expect(props.onParamsChange).toHaveBeenLastCalledWith({ scenario: 'classic-cycle', terminated: [] }, 7);
    expect(props.onPlaybackChange).toHaveBeenLastCalledWith(null);
    expect(summary().metrics).toEqual([
      { label: '시나리오', value: '기본 · 자원 1개씩' },
      { label: '순환 여부', value: '있음' },
      { label: '교착 프로세스 수', value: '2' },
      { label: '종료한 프로세스', value: '없음' },
    ]);
    for (const control of document.querySelectorAll('label, button')) {
      expect(control).toHaveClass('min-w-[44px]', 'min-h-[44px]');
      expect(control.className).toMatch(/focus-(within|visible):outline-2/);
    }
  });

  it('순환이 있어도 먼저 끝나는 P2가 R1을 돌려주면 P1이 진행할 수 있음을 보여 준다', async () => {
    await mount();
    fireEvent.click(screen.getByRole('radio', { name: /2개씩/ }));
    expect(screen.getByRole('img').querySelectorAll('circle')).toHaveLength(8);
    expect(screen.getByText(/P1 → R1 → P3 → R2 → P1/)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('교착 상태 아님: 종료 순서 P2 → P1 → P3 → P4');
    expect(screen.getByText(/P2가.*R1을.*돌려주면 P1/)).toBeVisible();
    end('P2');
    expect(screen.getByRole('status')).toHaveTextContent('종료 순서 P1 → P3 → P4');
    expect(screen.getByText(/P1 → R1 → P3 → R2 → P1/)).toBeVisible();
    expect(screen.queryByText(/P2가.*돌려주면/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /R2가 비어/ }));
    expect(screen.getByRole('status')).toHaveTextContent('교착 상태 아님: 종료 순서 P1 → P2');
    expect(screen.getByText('순환 없음')).toBeVisible();
  });

  it('종료할 때 간선과 판정을 갱신하고 모두 종료한 뒤 초기화한다', async () => {
    const { summary, reset } = await mount();
    end('P1');
    expect(screen.getByRole('img')).not.toHaveAccessibleName(/P1/);
    expect(screen.getByRole('status')).toHaveTextContent('교착 상태 아님: 종료 순서 P2');
    expect(screen.getByRole('row', { name: /순환 대기.*불성립/ })).toBeVisible();
    expect(summary().metrics).toContainEqual({ label: '교착 프로세스 수', value: '0' });
    end('P2');
    expect(screen.getByRole('img').querySelector('[marker-end]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('모든 프로세스 종료');
    expect(summary().metrics).toContainEqual({ label: '종료한 프로세스', value: 'P1, P2' });
    reset();
    expect(screen.getByRole('status')).toHaveTextContent('교착 상태: P1, P2');
    expect(screen.getByRole('button', { name: 'P1 종료' })).toBeEnabled();
  });

  it('공유 링크로 시나리오와 종료 목록을 복원하고 잘못된 프로세스와 중복을 거른다', async () => {
    const { props, summary, reset } = await mount();
    fireEvent.click(screen.getByRole('radio', { name: /2개씩/ }));
    end('P4');
    end('P2');
    const shared = decodeUrlParams(encodeUrlParams(props.onParamsChange.mock.lastCall![0]))!;
    expect(shared).toEqual({ scenario: 'cycle-no-deadlock', terminated: ['P4', 'P2'] });
    const saved = summary();
    reset();
    expect(screen.getByRole('radio', { name: /기본/ })).toBeChecked();
    reset(shared);
    expect(screen.getByRole('radio', { name: /2개씩/ })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('종료 순서 P1 → P3');
    expect(summary()).toEqual(saved);
    reset({ scenario: 'safe', terminated: ['P1', 'P1', 'P4', null] });
    expect(props.onParamsChange).toHaveBeenLastCalledWith({ scenario: 'safe', terminated: ['P1'] }, 7);
    reset({ scenario: 'constructor', terminated: 'P1' });
    expect(props.onParamsChange).toHaveBeenLastCalledWith({ scenario: 'classic-cycle', terminated: [] }, 7);
  });
});
