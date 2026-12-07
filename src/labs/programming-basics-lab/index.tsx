import type { LabRuntimeProps } from '../types';
import { resolvePresetId } from './engine';
import ControlFlowTracerPreset from './presets/ControlFlowTracerPreset';
import OopInstancesPreset from './presets/OopInstancesPreset';
import TypesAndArraysPreset from './presets/TypesAndArraysPreset';

export default function ProgrammingBasicsLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'types-and-arrays') {
    return <TypesAndArraysPreset {...props} presetId="types-and-arrays" />;
  }

  if (activePreset === 'oop-instances') {
    return <OopInstancesPreset {...props} presetId="oop-instances" />;
  }

  return <ControlFlowTracerPreset {...props} presetId="control-flow-tracer" />;
}
