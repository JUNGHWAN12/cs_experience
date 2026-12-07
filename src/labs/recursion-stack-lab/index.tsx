import type { LabRuntimeProps } from '../types';
import type { RecursionStackPresetId } from './engine';
import CallStackTracePreset from './presets/CallStackTracePreset';
import RecursionVsIterationPreset from './presets/RecursionVsIterationPreset';

function resolvePresetId(presetId: string): RecursionStackPresetId {
  if (presetId === 'recursion-vs-iteration') {
    return 'recursion-vs-iteration';
  }
  return 'call-stack-trace';
}

export default function RecursionStackLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'recursion-vs-iteration') {
    return (
      <RecursionVsIterationPreset
        {...props}
        presetId="recursion-vs-iteration"
      />
    );
  }

  return <CallStackTracePreset {...props} presetId="call-stack-trace" />;
}
