import type { ComponentType } from 'react';
import type { StepPlaybackState } from '../lib/useStepPlayer';
import type { SubjectId } from '../types/curriculum';

export type { StepPlaybackState } from '../lib/useStepPlayer';

export type LabCategory =
  | 'system'
  | 'data'
  | 'algorithm'
  | 'ai'
  | 'simulation'
  | 'culture';

export type LabStatus = 'ready' | 'planned';

export type LabMilestone = 'M1' | 'M2' | 'M3' | 'M4' | 'M5';

export interface LabMission {
  id: string;
  question: string;
  hint: string;
}

export interface LabPreset<TParams = Record<string, unknown>> {
  id: string;
  label: string;
  description: string;
  tier: 'core' | 'extended';
  defaultParams: TParams;
  missions: LabMission[];
}

export interface LabExperimentSummary {
  labTitle: string;
  presetLabel: string;
  seed?: number;
  params: { label: string; value: string }[];
  metrics: { label: string; value: string }[];
  observationNote?: string;
  reproduceUrl: string;
}

export interface LabRuntimeProps<TParams = Record<string, unknown>> {
  presetId: string;
  conceptId?: string;
  presentationMode: boolean;
  resetSignal: number;
  seed: number;
  initialParams?: Partial<TParams>;
  onParamsChange: (params: TParams, seed: number) => void;
  onPlaybackChange?: (playback: StepPlaybackState | null) => void;
  onSummaryChange: (summary: LabExperimentSummary) => void;
}

export interface LabModuleMeta {
  id: string;
  title: string;
  shortTitle: string;
  summary: string;
  category: LabCategory;
  status: LabStatus;
  milestone: LabMilestone;
  subjectIds: SubjectId[];
  unitIds: string[];
  presets: LabPreset[];
  /** Give the experiment the full row, with the supporting panels below. */
  fullWidthStage?: boolean;
  load?: () => Promise<{ default: ComponentType<LabRuntimeProps> }>;
}
