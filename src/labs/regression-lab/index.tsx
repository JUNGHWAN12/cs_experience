import type { LabRuntimeProps } from '../types';
import type { RegressionPresetId } from './engine';
import GradientDescentPolyPreset from './presets/GradientDescentPolyPreset';
import StatVsMlRegressionPreset from './presets/StatVsMlRegressionPreset';

function resolvePresetId(presetId: string): RegressionPresetId {
  if (presetId === 'gradient-descent-poly') {
    return 'gradient-descent-poly';
  }
  return 'stat-vs-ml-regression';
}

export default function RegressionLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'gradient-descent-poly') {
    return (
      <GradientDescentPolyPreset
        {...props}
        presetId="gradient-descent-poly"
      />
    );
  }

  return (
    <StatVsMlRegressionPreset
      {...props}
      presetId="stat-vs-ml-regression"
    />
  );
}
