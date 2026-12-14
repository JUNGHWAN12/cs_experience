import { lazy, Suspense, useEffect } from 'react';
import type { LabRuntimeProps } from '../types';
import type { ScenarioId } from './engine';
import { scenarioLabels } from './scenarios';

const TerminalPreset = lazy(() => import('./presets/TerminalPreset'));

function isScenario(id: unknown): id is ScenarioId {
  return typeof id === 'string' && Object.hasOwn(scenarioLabels, id);
}

export default function LinuxTerminalLab({
  presetId, initialParams, seed, resetSignal, presentationMode,
  onParamsChange, onPlaybackChange, onSummaryChange,
}: LabRuntimeProps) {
  const selected = isScenario(presetId) ? presetId : initialParams?.scenarioId;
  const scenarioId = isScenario(selected) ? selected : 'file-basics';

  // Keep the shell boundary independent of the session, including during lazy loading.
  useEffect(() => {
    onParamsChange({ scenarioId }, seed);
    onPlaybackChange?.(null);
    onSummaryChange({
      labTitle: '가상 리눅스 터미널 랩',
      presetLabel: scenarioLabels[scenarioId],
      seed,
      params: [{ label: '시나리오', value: scenarioId }],
      metrics: [],
      reproduceUrl: '',
    });
  }, [scenarioId, seed, resetSignal, onParamsChange, onPlaybackChange, onSummaryChange]);

  return (
    <Suspense fallback={<p role="status">가상 터미널을 준비하고 있습니다.</p>}>
      <TerminalPreset
        key={`${scenarioId}:${seed}:${resetSignal}`}
        scenarioId={scenarioId}
        presentationMode={presentationMode}
      />
    </Suspense>
  );
}
