import { lazy, Suspense } from 'react';
import type { LabRuntimeProps } from '../types';

const Arithmetic = lazy(() => import('./presets/BaseArithmeticPreset'));
const Circuit = lazy(() => import('./presets/LogicCircuitPreset'));

export default function NumberLogicLab(props: LabRuntimeProps) {
  const Preset = props.presetId === 'logic-circuit' ? Circuit : Arithmetic;
  return (
    <Suspense fallback={<p role="status">실습을 불러오는 중입니다…</p>}>
      <Preset key={`${props.resetSignal}:${props.seed}`} {...props} />
    </Suspense>
  );
}
