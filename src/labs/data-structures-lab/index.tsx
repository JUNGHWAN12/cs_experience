import type { LabRuntimeProps } from '../types';
import { resolveDataStructuresPresetId } from './engine';
import StackQueuePreset from './presets/StackQueuePreset';
import TreeGraphPreset from './presets/TreeGraphPreset';

export default function DataStructuresLab(props: LabRuntimeProps) {
  const activePreset = resolveDataStructuresPresetId(props.presetId);

  if (activePreset === 'tree-graph') {
    return <TreeGraphPreset {...props} presetId="tree-graph" />;
  }

  return <StackQueuePreset {...props} presetId="stack-queue" />;
}
