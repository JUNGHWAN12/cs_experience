import type { LabRuntimeProps } from '../types';
import type { CreativeArtPresetId } from './engine';
import InteractiveCanvasPreset from './presets/InteractiveCanvasPreset';

function resolvePresetId(_presetId: string): CreativeArtPresetId {
  return 'interactive-canvas';
}

export default function CreativeArtLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);
  return <InteractiveCanvasPreset {...props} presetId={activePreset} />;
}
