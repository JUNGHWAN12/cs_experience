import type { LabRuntimeProps } from '../types';
import type { NeuralNetPresetId } from './engine';
import CnnFilterPreset from './presets/CnnFilterPreset';
import PerceptronMlpPreset from './presets/PerceptronMlpPreset';

function resolvePresetId(presetId: string): NeuralNetPresetId {
  if (presetId === 'cnn-filter') {
    return 'cnn-filter';
  }
  return 'perceptron-mlp';
}

export default function NeuralNetLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'cnn-filter') {
    return <CnnFilterPreset {...props} presetId="cnn-filter" />;
  }

  return <PerceptronMlpPreset {...props} presetId="perceptron-mlp" />;
}
