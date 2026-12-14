import { useEffect, useEffectEvent } from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';

export const control = 'min-h-[44px] min-w-[44px] rounded-[var(--r-btn)] border border-[#595959] px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a4be0]';
export const field = control + ' mt-1 block w-full bg-white';
export const toggle = control + ' bg-white aria-pressed:border-[#1a4be0] aria-pressed:bg-[#1a4be0] aria-pressed:text-white';
export const panel = 'min-w-0 space-y-3 rounded-[var(--r-md)] bg-[var(--p-surface)] p-3';
export const heading = 'text-[1.15em] font-semibold';

export function useReport(
  props: LabRuntimeProps,
  params: Record<string, unknown>,
  summary: Pick<LabExperimentSummary, 'presetLabel' | 'params' | 'metrics'>,
) {
  const report = useEffectEvent(() => {
    props.onParamsChange(params, props.seed);
    props.onSummaryChange({
      labTitle: '진법·이진 연산·논리 회로 랩',
      seed: props.seed,
      reproduceUrl: '',
      ...summary,
    });
  });
  // Metrics are derived entirely from the input state. Playback only highlights a row.
  useEffect(() => { report(); }, [params, props.seed]);
}
