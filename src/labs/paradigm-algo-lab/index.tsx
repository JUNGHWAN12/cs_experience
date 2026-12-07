import type { LabRuntimeProps } from '../types';
import type { ParadigmAlgoPresetId } from './engine';
import BacktrackingBnbPreset from './presets/BacktrackingBnbPreset';
import GreedyVsDpPreset from './presets/GreedyVsDpPreset';

function resolvePresetId(presetId: string): ParadigmAlgoPresetId {
  if (presetId === 'greedy-vs-dp') {
    return 'greedy-vs-dp';
  }
  return 'backtracking-bnb';
}

export default function ParadigmAlgoLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'greedy-vs-dp') {
    return <GreedyVsDpPreset {...props} presetId="greedy-vs-dp" />;
  }

  return <BacktrackingBnbPreset {...props} presetId="backtracking-bnb" />;
}
