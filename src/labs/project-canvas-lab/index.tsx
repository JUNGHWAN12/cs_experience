import type { LabRuntimeProps } from '../types';
import type { ProjectCanvasPresetId } from './engine';
import ProjectSdgsMvpPreset from './presets/ProjectSdgsMvpPreset';
import RubricEvaluationPreset from './presets/RubricEvaluationPreset';

function resolvePresetId(presetId: string): ProjectCanvasPresetId {
  if (presetId === 'rubric-evaluation') {
    return 'rubric-evaluation';
  }
  return 'project-sdgs-mvp';
}

export default function ProjectCanvasLab(props: LabRuntimeProps) {
  const activePreset = resolvePresetId(props.presetId);

  if (activePreset === 'rubric-evaluation') {
    return (
      <RubricEvaluationPreset {...props} presetId="rubric-evaluation" />
    );
  }

  return <ProjectSdgsMvpPreset {...props} presetId="project-sdgs-mvp" />;
}
