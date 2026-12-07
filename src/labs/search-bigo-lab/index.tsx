import type { LabRuntimeProps } from '../types';
import type { SearchBigoPresetId } from './engine';
import BigoGrowthPreset from './presets/BigoGrowthPreset';
import SearchComparePreset from './presets/SearchComparePreset';

function resolvePresetId(presetId: string): SearchBigoPresetId {
  if (presetId === 'bigo-growth') {
    return 'bigo-growth';
  }
  return 'search-compare';
}

export default function SearchBigoLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'bigo-growth') {
    return <BigoGrowthPreset {...props} presetId="bigo-growth" />;
  }

  return <SearchComparePreset {...props} presetId="search-compare" />;
}
