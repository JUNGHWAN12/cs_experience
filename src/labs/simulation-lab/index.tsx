import type { LabRuntimeProps } from '../types';
import { resolveSimulationPresetId } from './engine';
import CaAgentSirPreset from './presets/CaAgentSirPreset';
import MonteCarloPhysicsPreset from './presets/MonteCarloPhysicsPreset';

export default function SimulationLab(props: LabRuntimeProps) {
  const activePreset = resolveSimulationPresetId(props.presetId);

  if (activePreset === 'ca-agent-sir') {
    return <CaAgentSirPreset {...props} presetId="ca-agent-sir" />;
  }

  return (
    <MonteCarloPhysicsPreset {...props} presetId="monte-carlo-physics" />
  );
}
