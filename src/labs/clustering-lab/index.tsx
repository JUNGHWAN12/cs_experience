import type { LabRuntimeProps } from '../types';
import { resolveClusteringPresetId } from './engine';
import DbscanPcaPreset from './presets/DbscanPcaPreset';
import KmeansDendrogramPreset from './presets/KmeansDendrogramPreset';

export default function ClusteringLab(props: LabRuntimeProps) {
  const activePreset = resolveClusteringPresetId(props.presetId);

  if (activePreset === 'dbscan-pca') {
    return <DbscanPcaPreset {...props} presetId="dbscan-pca" />;
  }

  return <KmeansDendrogramPreset {...props} presetId="kmeans-dendrogram" />;
}
