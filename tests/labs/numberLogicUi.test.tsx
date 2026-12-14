import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NumberLogicLab from '../../src/labs/number-logic-lab';
import type { LabRuntimeProps } from '../../src/labs/types';

function mount(presetId: string, initialParams?: LabRuntimeProps['initialParams']) {
  const props = {
    presetId, initialParams, resetSignal: 0, seed: 42, presentationMode: false,
    onParamsChange: vi.fn<LabRuntimeProps['onParamsChange']>(),
    onPlaybackChange: vi.fn<NonNullable<LabRuntimeProps['onPlaybackChange']>>(),
    onSummaryChange: vi.fn<LabRuntimeProps['onSummaryChange']>(),
  };
  const view = render(<NumberLogicLab {...props} />);
  return {
    reset: () => view.rerender(<NumberLogicLab {...props} resetSignal={1} initialParams={undefined} />),
    params: () => props.onParamsChange.mock.lastCall,
    metrics: () => props.onSummaryChange.mock.lastCall?.[0].metrics,
    player: () => props.onPlaybackChange.mock.lastCall?.[0],
  };
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function checkTargets() {
  for (const element of screen.getAllByRole('button')) {
    expect(element).toHaveClass('min-h-[44px]', 'min-w-[44px]');
  }
}

describe('진법 변환과 이진 사칙연산', () => {
  it('45를 네 진법으로 나타내고 변환 과정과 요약을 갱신한다', async () => {
    const lab = mount('base-arithmetic', { value: '5' });
    await screen.findByLabelText('변환할 수');
    change('변환할 수', '45');
    for (const result of ['101101', '55', '45', '2D']) expect(screen.getByText(result)).toBeVisible();
    expect(screen.getByText(/45 ÷ 2 = 22, 나머지 1/)).toBeVisible();
    expect(lab.params()).toEqual([expect.objectContaining({ value: '45', fromBase: 10, bits: 8 }), 42]);
    expect(lab.metrics()).toContainEqual({ label: '2진수', value: '101101' });
    checkTargets();
  });

  it('자리올림과 오버플로를 구별하고 재생 단계를 처음으로 되돌린다', async () => {
    const lab = mount('base-arithmetic', { bits: 4, a: '7', b: '1' });
    await screen.findByText('오버플로 발생');
    expect(lab.metrics()).toContainEqual({ label: '오버플로', value: '발생' });
    act(() => lab.player()?.onStepDelta(1));
    expect(lab.player()?.currentStep).toBe(1);
    change('첫 번째 수', '-1');
    expect(lab.player()?.currentStep).toBe(0);
    expect(screen.getByText('최상위 자리올림 1')).toBeVisible();
    expect(screen.getByText('오버플로 없음')).toBeVisible();
    change('첫 번째 수', '-5');
    expect(screen.getByText('1011')).toBeVisible();
    lab.reset();
    expect(screen.getByLabelText('비트 수')).toHaveValue('8');
    expect(screen.getByLabelText('변환할 수')).toHaveValue('45');
    expect(lab.params()?.[0]).toMatchObject({ bits: 8, fromBase: 10, value: '45' });
  });

  it('잘못된 숫자, 빈 입력, 범위 초과와 0으로 나누기를 알리고 수정을 받는다', async () => {
    mount('base-arithmetic', { fromBase: 2, value: '102' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/2진수/);
    change('변환할 수', '');
    expect(screen.getByRole('alert')).toHaveTextContent(/입력/);
    change('변환할 수', '101');
    change('첫 번째 수', '200');
    expect(screen.getByRole('alert')).toHaveTextContent(/8비트/);
    change('연산', 'divide');
    change('두 번째 수', '0');
    expect(screen.getByRole('alert')).toHaveTextContent(/0으로/);
    change('두 번째 수', '3');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('공유한 이진 피연산자로 뺄셈, 곱셈과 나눗셈 단계를 확인한다', async () => {
    const lab = mount('base-arithmetic', { operandBase: 2, a: '101', b: '11', operation: 'multiply' });
    expect(await screen.findByText(/부분곱.*1010/)).toBeVisible();
    expect(lab.metrics()).toContainEqual({ label: '곱', value: '1111' });
    change('연산', 'subtract');
    expect(screen.getByText(/모든 비트를 뒤집으면/)).toBeVisible();
    change('연산', 'divide');
    change('첫 번째 수', '1101');
    expect(lab.metrics()).toContainEqual({ label: '몫', value: '100' });
    expect(lab.metrics()).toContainEqual({ label: '나머지', value: '1' });
    change('첫 번째 수', '111111111');
    expect(screen.getByRole('alert')).toHaveTextContent(/8비트/);
  });

  it('피연산자의 진법을 바꿔도 부호 있는 값과 올림이 유지된다', async () => {
    const lab = mount('base-arithmetic', { a: '-1', b: '1' });
    await screen.findByLabelText('피연산자 진법');
    change('피연산자 진법', '2');
    expect(lab.params()?.[0]).toMatchObject({ operandBase: 2, a: '11111111', b: '00000001' });
    expect(lab.metrics()).toContainEqual({ label: '최상위 자리올림', value: '1' });
    change('피연산자 진법', '10');
    expect(screen.getByLabelText('첫 번째 수')).toHaveValue('-1');
    expect(lab.metrics()).toContainEqual({ label: '오버플로', value: '없음' });
  });
});

describe('논리식 간략화와 게이트 회로', () => {
  it('공유 링크의 중복 번호와 범위 밖 번호를 걸러내고 상수 회로를 그린다', async () => {
    const lab = mount('logic-circuit', { variables: 2, minterms: [0, 0, 1, 2, 3, -1, 4, '2'], input: 7 });
    expect(await screen.findByText('간략화 식 1')).toBeVisible();
    expect(lab.params()?.[0]).toEqual({ variables: 2, minterms: [0, 1, 2, 3], input: 0 });
    for (const button of screen.getAllByRole('button', { name: /번 칸,/ })) fireEvent.click(button);
    expect(screen.getByText('간략화 식 0')).toBeVisible();
    expect(screen.getByRole('img', { name: /출력 0/ })).toBeVisible();
  });

  it('키보드로 칸을 바꾸면 식, 게이트 수와 두 진리표가 함께 바뀐다', async () => {
    const lab = mount('logic-circuit');
    const cell = await screen.findByRole('button', { name: /^1번 칸,/ });
    const row = () => within(screen.getByRole('table', { name: /진리표/ })).getAllByRole('row')[2];
    expect(cell).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('간략화 식 C')).toBeVisible();
    expect(lab.metrics()).toContainEqual({ label: '간략화 후 게이트 수', value: '0' });
    cell.focus();
    fireEvent.keyDown(cell, { key: 'Enter' });
    expect(cell).toHaveFocus();
    expect(cell).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('간략화 식 C')).toBeNull();
    expect(lab.params()).toEqual([expect.objectContaining({ minterms: [3, 5, 7] }), 42]);
    expect(lab.metrics()).toContainEqual({ label: '간략화 전 게이트 수', value: '10' });
    expect(lab.metrics()).toContainEqual({ label: '간략화 후 게이트 수', value: '3' });
    expect(row().textContent).toMatch(/00$/);
    fireEvent.keyDown(cell, { key: ' ' });
    expect(cell).toHaveAttribute('aria-pressed', 'true');
    expect(row().textContent).toMatch(/11$/);
    expect(lab.player()).toBeNull();
    checkTargets();
  });

  it('네 변수의 모서리 묶음과 회로 출력을 복원하고 입력을 바꾼다', async () => {
    const lab = mount('logic-circuit', { variables: 4, minterms: [0, 2, 8, 10], input: 0 });
    expect(await screen.findByText("간략화 식 B'D'")).toBeVisible();
    expect(screen.getByRole('img', { name: /출력 1/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^입력 B/ }));
    expect(screen.getByRole('img', { name: /출력 0/ })).toBeVisible();
    expect(lab.params()?.[0]).toMatchObject({ variables: 4, input: 4 });
    change('변수 수', '2');
    expect(within(screen.getByRole('table', { name: /진리표/ })).getAllByRole('row')).toHaveLength(5);
    lab.reset();
    expect(lab.params()?.[0]).toMatchObject({ variables: 3, minterms: [1, 3, 5, 7] });
    expect(screen.getByText('간략화 식 C')).toBeVisible();
  });
});
