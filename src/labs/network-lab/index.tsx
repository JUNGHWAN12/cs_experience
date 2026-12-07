import type { LabRuntimeProps } from '../types';
import { resolveNetworkPresetId } from './engine';
import PacketRoutingPreset from './presets/PacketRoutingPreset';
import WiredWirelessPreset from './presets/WiredWirelessPreset';

export default function NetworkLab(props: LabRuntimeProps) {
  const activePreset = resolveNetworkPresetId(props.presetId);
  if (activePreset === 'packet-routing') {
    return <PacketRoutingPreset {...props} presetId={activePreset} />;
  }
  return <WiredWirelessPreset {...props} presetId={activePreset} />;
}
