import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import IotPhysicalLab from '../../src/labs/iot-physical-lab';

function openLab(presetId: string, initialParams?: Record<string, unknown>) {
  const props = {
    presetId, initialParams, seed: 42, presentationMode: false, resetSignal: 0,
    onParamsChange: vi.fn(), onSummaryChange: vi.fn(),
  };
  const view = render(<IotPhysicalLab {...props} />);
  return {
    ...props,
    reset: () => view.rerender(
      <IotPhysicalLab {...props} initialParams={undefined} resetSignal={1} />,
    ),
  };
}

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

it('compares local watering and cloud delivery without changing soil moisture', () => {
  const lab = openLab('iot-4stage');
  const farm = within(screen.getByRole('region', { name: '인터넷이 끊겨도 물이 나올까?' }));
  expect(farm.getByText('먼저 예상해요')).toBeVisible();
  expect(farm.getByRole('img')).toHaveAccessibleName(/32%.*밸브 열림.*기록 저장 중.*알림 발송/);
  press('연결 끊기');
  expect(farm.getByRole('img')).toHaveAccessibleName(/32%.*밸브 열림.*기록 저장 중단.*알림 전송 불가/);
  expect(farm.getByRole('status')).toHaveTextContent('관찰한 변화');
  expect(lab.onParamsChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ networkOnline: false, soilMoisture: 32 }), 42,
  );
  press('40%');
  expect(farm.getByRole('img')).toHaveAccessibleName(/밸브 닫힘/);
  press('39%');
  expect(farm.getByRole('img')).toHaveAccessibleName(/밸브 열림.*전송 불가/);
  press('다시 연결');
  expect(farm.getByRole('img')).toHaveAccessibleName(/39%.*알림 발송/);
  const more = screen.getByText(/심화 실험 · 스마트 교실/).closest('details')!;
  expect(more.open).toBe(false);
  fireEvent.click(more.querySelector('summary')!);
  const flow = screen.getByRole('list', { name: 'IoT 4단계 흐름' });
  expect(within(flow).getAllByRole('listitem')).toHaveLength(4);
  expect(flow).toHaveTextContent(/수분 39%.*MQTT.*저장.*밸브 90°/);
  press('연결 끊기');
  expect(flow).toHaveTextContent(/수분 39%.*전송 중단.*저장 중단.*밸브 90°.*알림 불가/);
  press('다시 연결');
  fireEvent.change(screen.getByLabelText('토양 수분 조건 연산자'), { target: { value: '>=' } });
  expect(farm.getByRole('img')).toHaveAccessibleName(/밸브 닫힘.*알림 대기/);
  press('40%');
  expect(farm.getByRole('img')).toHaveAccessibleName(/밸브 열림.*알림 발송/);
  lab.reset();
  expect(screen.getByText('먼저 예상해요')).toBeVisible();
  expect(screen.getByText(/심화 실험 · 스마트 교실/).closest('details')!.open).toBe(false);
});

it('compares against the shared state and clears the local explanation on reset', () => {
  const lab = openLab('iot-4stage', { soilMoisture: 39, networkOnline: false });
  const rows = () => within(screen.getByRole('table', {
    name: '처음과 지금의 실험 결과',
  })).getAllByRole('row');
  fireEvent.click(screen.getByText('내 설명 적기'));
  const note = screen.getByRole('textbox', { name: '무엇이 달라졌고, 왜 그랬을까요?' });
  fireEvent.change(note, { target: { value: '물이 나온다' } });
  press('다시 연결');
  press('40%');
  expect(rows()[1]).toHaveTextContent(/처음끊김39%.*열림/);
  expect(rows()[2]).toHaveTextContent(/지금연결40%.*닫힘/);
  const diagram = within(screen.getByRole('region', { name: '인터넷이 끊겨도 물이 나올까?' })).getByRole('img');
  expect(diagram).toHaveTextContent('수분 40%');
  press('연결 끊기');
  press('39%');
  expect(diagram).toHaveTextContent('수신 중단');
  expect(diagram).not.toHaveTextContent('수분 39%');
  press('다시 연결');
  expect(diagram).toHaveTextContent('수분 39%');
  expect(note).toHaveValue('물이 나온다');
  expect(JSON.stringify(lab.onParamsChange.mock.calls)).not.toContain('물이 나온다');
  lab.reset();
  expect(rows()[1]).toHaveTextContent(/처음연결32%/);
  fireEvent.click(screen.getByText('내 설명 적기'));
  expect(screen.getByRole('textbox', { name: '무엇이 달라졌고, 왜 그랬을까요?' })).toHaveValue('');
});

it('uses the shared rule and connection, including an inclusive limit', () => {
  const lab = openLab('iot-4stage', {
    scenario: 'smart-classroom', soilMoisture: 32, threshold: 32, soilOp: '<=', networkOnline: false,
  });
  const farm = within(screen.getByRole('region', { name: '인터넷이 끊겨도 물이 나올까?' }));
  expect(farm.getByText(/32% 이하면/)).toBeVisible();
  expect(farm.getByRole('img')).toHaveAccessibleName(/32%.*밸브 열림.*전송 불가/);
  press('33%');
  expect(farm.getByRole('img')).toHaveAccessibleName(/33%.*밸브 닫힘/);
  fireEvent.click(farm.getByText(/더 해 보기 · 물을 주는 기준/));
  fireEvent.change(farm.getByRole('slider', { name: '급수 기준' }), { target: { value: '33' } });
  expect(farm.getByRole('img')).toHaveAccessibleName(/33%.*밸브 열림/);
  expect(lab.onParamsChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ threshold: 33, soilOp: '<=', scenario: 'smart-classroom' }), 42,
  );
});

it('shows brightness and the timed signal together, with no pulses at either extreme', () => {
  const lab = openLab('physical-pwm');
  const lesson = within(screen.getByRole('region', { name: '켜고 끄기만 해도 밝기가 달라질까?' }));
  press('25%');
  expect(lesson.getByRole('img', { name: /교실 조명 설정 25%/ })).toBeVisible();
  expect(lesson.getByRole('img', { name: /8.16.*4주기.*25%/ })).toBeVisible();
  press('75%');
  press('980Hz');
  expect(lesson.getByRole('img', { name: /8.16.*8주기.*75%/ })).toBeVisible();
  expect(lesson.getByRole('status')).toHaveTextContent('75%');
  expect(lab.onParamsChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ sensorPercent: 75, pwmFrequencyHz: 980 }), 42,
  );
  for (const [name, flat] of [['0%', '항상 꺼짐'], ['100%', '항상 켜짐']]) {
    press(name);
    const wave = lesson.getByRole('img', { name: new RegExp(flat) });
    expect(wave.querySelector('path:last-child')?.getAttribute('d')).not.toContain('V');
  }
});

it('keeps analog input when switching back from a shared digital experiment', () => {
  const lab = openLab('physical-pwm', { inputMode: 'digital', digitalHigh: false, sensorPercent: 25 });
  const lesson = within(screen.getByRole('region', { name: '켜고 끄기만 해도 밝기가 달라질까?' }));
  expect(lesson.getByRole('img', { name: /교실 조명 설정 0%/ })).toBeVisible();
  press('스위치 켜기');
  expect(lesson.getByRole('img', { name: /교실 조명 설정 100%/ })).toBeVisible();
  press('조절기로 돌아가기');
  const dimmer = lesson.getByRole('slider', { name: '조명 조절기' });
  expect(dimmer).toHaveValue('25');
  expect(dimmer).toHaveFocus();
  fireEvent.click(lesson.getByText(/더 해 보기 · 스위치/));
  press('스위치 입력 사용');
  expect(lesson.getByRole('button', { name: '스위치 끄기' })).toHaveFocus();
  press('조절기로 돌아가기');
  expect(lab.onParamsChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ inputMode: 'analog', sensorPercent: 25 }), 42,
  );
});
