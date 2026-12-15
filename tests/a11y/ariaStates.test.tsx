import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AprioriBasketPreset from '../../src/labs/association-lab/presets/AprioriBasketPreset';
import DecisionBoundariesPreset from '../../src/labs/classification-lab/presets/DecisionBoundariesPreset';
import IotPhysicalLab from '../../src/labs/iot-physical-lab';
import RuleInferencePreset from '../../src/labs/knowledge-logic-lab/presets/RuleInferencePreset';
import PerceptronMlpPreset from '../../src/labs/neural-net-lab/presets/PerceptronMlpPreset';
import { FLOAT_QUICK_PRESETS } from '../../src/labs/programming-basics-lab/engine';
import ControlFlowTracerPreset from '../../src/labs/programming-basics-lab/presets/ControlFlowTracerPreset';
import TypesAndArraysPreset from '../../src/labs/programming-basics-lab/presets/TypesAndArraysPreset';
import MonteCarloPhysicsPreset from '../../src/labs/simulation-lab/presets/MonteCarloPhysicsPreset';

const runtime = {
  presentationMode: false,
  seed: 7,
  resetSignal: 0,
  onParamsChange: vi.fn(),
  onSummaryChange: vi.fn(),
};

afterEach(() => {
  vi.restoreAllMocks();
});

function checkSelection(names: string[], initialIndex: number) {
  const buttons = names.map(name => screen.getByRole('button', { name }));
  function expectPressed(selected: number) {
    buttons.forEach((button, index) => {
      expect(button).toHaveAttribute('aria-pressed', String(index === selected));
      expect(button.classList.contains('underline')).toBe(index === selected);
    });
  }
  expectPressed(initialIndex);
  buttons.forEach((button, index) => {
    fireEvent.click(button);
    expectPressed(index);
  });
}

it('M-06 tracks the pressed sensor value', () => {
  render(<IotPhysicalLab {...runtime} presetId="physical-pwm" />);
  checkSelection(['0%', '25%', '50%', '75%', '100%'], 2);
});

it('M-07 tracks the pressed score', () => {
  render(
    <ControlFlowTracerPreset
      {...runtime}
      presetId="control-flow-tracer"
      initialParams={{ template: 'selection', score: 82 }}
    />,
  );
  checkSelection(['95점', '82점', '75점', '50점'], 1);
});

it('M-07 tracks the pressed float example', () => {
  render(<TypesAndArraysPreset {...runtime} presetId="types-and-arrays" />);
  checkSelection(FLOAT_QUICK_PRESETS.map(p => `${p.label} (${p.tag})`), 0);
});

it('M-08 names each truth-table probe by its row in both architectures', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  for (const arch of ['single', 'mlp']) {
    const { unmount } = render(
      <PerceptronMlpPreset {...runtime} presetId="perceptron-mlp" initialParams={{ arch }} />,
    );
    const weightedSum = screen.queryByRole('columnheader', { name: '가중합 z' });
    expect(Boolean(weightedSum)).toBe(arch === 'single');
    for (const label of ['(0, 0)', '(0, 1)', '(1, 0)', '(1, 1)']) {
      const row = screen.getByRole('cell', { name: label }).closest('tr')!;
      expect(within(row).getByRole('button')).toHaveAccessibleName(`입력 ${label} 좌표로 이동해 보기`);
    }
    unmount();
  }
});

it('M-09 updates both logic variable names', () => {
  render(
    <RuleInferencePreset {...runtime} presetId="rule-inference" initialParams={{ subView: 'logic' }} />,
  );
  const left = screen.getByRole('button', { name: '좌항 명제 변수 전환, 현재 P' });
  const right = screen.getByRole('button', { name: '우항 명제 변수 전환, 현재 Q' });
  fireEvent.click(left);
  expect(left).toHaveAccessibleName('좌항 명제 변수 전환, 현재 Q');
  fireEvent.click(right);
  expect(right).toHaveAccessibleName('우항 명제 변수 전환, 현재 P');
});

it('M-10 exposes three named canvas images', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  render(
    <>
      <DecisionBoundariesPreset {...runtime} presetId="decision-boundaries" />
      <PerceptronMlpPreset {...runtime} presetId="perceptron-mlp" />
      <MonteCarloPhysicsPreset {...runtime} presetId="monte-carlo-physics" />
    </>,
  );
  for (const name of [/결정 경계 캔버스/, /게이트 2차원 결정 경계/, /단위 사분원 몬테카를로 표본/]) {
    const images = screen.getAllByRole('img', { name });
    expect(images).toHaveLength(1);
    expect(images[0]).toBeInstanceOf(HTMLCanvasElement);
  }
});

it('M-12 distinguishes solid pruned and frequent bars', () => {
  render(<AprioriBasketPreset {...runtime} presetId="apriori-basket" />);
  fireEvent.click(screen.getByRole('button', { name: 'C2' }));
  function supportBar(status: RegExp) {
    const row = screen.getAllByRole('row', { name: status })[0];
    return within(row).getAllByRole('cell')[1].querySelector('[style*="width"]');
  }
  const pruned = supportBar(/지지도 미달 제외/);
  expect(pruned).not.toHaveClass('bg-[#595959]/45');
  expect(pruned).toHaveClass('bg-[#737373]');
  expect(supportBar(/빈발 유지/)).toHaveClass('bg-[#1a4be0]');
});
