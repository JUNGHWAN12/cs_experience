import type { LabRuntimeProps } from '../types';
import type { ClassificationPresetId } from './engine';
import ConfusionMetricsPreset from './presets/ConfusionMetricsPreset';
import DecisionBoundariesPreset from './presets/DecisionBoundariesPreset';

function resolvePresetId(presetId: string): ClassificationPresetId {
  if (presetId === 'confusion-metrics') {
    return 'confusion-metrics';
  }
  return 'decision-boundaries';
}

export default function ClassificationLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'confusion-metrics') {
    return <ConfusionMetricsPreset {...props} presetId="confusion-metrics" />;
  }

  return <DecisionBoundariesPreset {...props} presetId="decision-boundaries" />;
}
