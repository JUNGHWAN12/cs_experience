import type { LabRuntimeProps } from '../types';
import type { ReinforcementPresetId } from './engine';
import GridworldQlearningPreset from './presets/GridworldQlearningPreset';

function resolvePresetId(_presetId: string): ReinforcementPresetId {
  return 'gridworld-qlearning';
}

export default function ReinforcementLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);
  return <GridworldQlearningPreset {...props} presetId={activePreset} />;
}
