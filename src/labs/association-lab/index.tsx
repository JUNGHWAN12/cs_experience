import type { LabRuntimeProps } from '../types';
import { resolveAssociationPresetId } from './engine';
import AprioriBasketPreset from './presets/AprioriBasketPreset';

export default function AssociationLab(props: LabRuntimeProps) {
  const activePreset = resolveAssociationPresetId(props.presetId);
  return <AprioriBasketPreset {...props} presetId={activePreset} />;
}
