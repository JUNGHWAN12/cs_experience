import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { LAB_REGISTRY } from '../../src/labs/registry';
import { lessons } from '../../src/labs/explore/lessons';
import { FirstExperiment } from '../../src/labs/explore/FirstExperiment';

const labs = LAB_REGISTRY.filter(lab => lab.status === 'ready' && lab.id !== 'iot-physical-lab');
const presets = labs.flatMap(lab => lab.presets);

it('covers every remaining preset exactly once with a concrete task, explanation and transfer question', () => {
  expect(labs).toHaveLength(25);
  expect(presets).toHaveLength(55);
  expect(Object.keys(lessons).sort()).toEqual(presets.map(p => p.id).sort());
  for (const preset of presets) {
    const lesson = lessons[preset.id];
    expect(lesson.title).toContain('?');
    expect(lesson.task.length).toBeGreaterThan(10);
    expect(lesson.explanation.length).toBeGreaterThan(24);
    expect(lesson.transfer).toContain('?');
    expect(preset.missions[0].id).toEqual(preset.id + '-m1');
    expect(preset.missions[0].question).toContain('?');
  }
});

it('lets learners open an explanation freely and reset only the starter', async () => {
  const preset = presets.find(item => item.id === 'cpu-scheduling')!;
  render(<FirstExperiment preset={preset} />);
  const lesson = lessons[preset.id];
  const section = within(await screen.findByRole('region', { name: lesson.title }));
  const action = await section.findByRole('button', { name: '짧은 작업 먼저' });
  expect(section.getByText(lesson.explanation)).not.toBeVisible();
  fireEvent.click(section.getByText('개념과 연결하기'));
  expect(section.getByText(lesson.explanation)).toBeVisible();
  expect(section.getByText(lesson.transfer)).toBeVisible();
  fireEvent.click(action);
  expect(section.getByRole('status')).toHaveTextContent('평균 대기 3');
  fireEvent.click(section.getByRole('button', { name: '첫 실험 다시 시작' }));
  expect(section.getByRole('status')).toHaveTextContent('평균 대기 17');
  expect(section.getByText(lesson.explanation)).not.toBeVisible();
});

it('records the corrected initial data and network mode for the original labs', () => {
  expect(presets.find(p => p.id === 'perceptron-mlp')?.defaultParams).toMatchObject({ gate: 'XOR', arch: 'single' });
  expect(presets.find(p => p.id === 'decision-boundaries')?.defaultParams).toMatchObject({ datasetId: 'moons-nonlinear', model: 'logistic' });
});
