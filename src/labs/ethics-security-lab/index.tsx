import type { LabRuntimeProps } from '../types';
import type { EthicsSecurityPresetId } from './engine';
import BiasDeidSimPreset from './presets/BiasDeidSimPreset';
import EthicsSecurityCasesPreset from './presets/EthicsSecurityCasesPreset';

function resolvePresetId(presetId: string): EthicsSecurityPresetId {
  if (presetId === 'ethics-security-cases') {
    return 'ethics-security-cases';
  }
  return 'bias-deid-sim';
}

export default function EthicsSecurityLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'ethics-security-cases') {
    return (
      <EthicsSecurityCasesPreset {...props} presetId="ethics-security-cases" />
    );
  }

  return <BiasDeidSimPreset {...props} presetId="bias-deid-sim" />;
}
