import type { LabRuntimeProps } from '../types';
import { resolveKnowledgeLogicPresetId } from './engine';
import RuleInferencePreset from './presets/RuleInferencePreset';
import TuringDialoguePreset from './presets/TuringDialoguePreset';

export default function KnowledgeLogicLab(props: LabRuntimeProps) {
  const activePreset = resolveKnowledgeLogicPresetId(props.presetId);

  if (activePreset === 'turing-dialogue') {
    return <TuringDialoguePreset {...props} presetId="turing-dialogue" />;
  }

  return <RuleInferencePreset {...props} presetId="rule-inference" />;
}
