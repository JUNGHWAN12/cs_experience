import { lazy, Suspense } from 'react';
import type { LabRuntimeProps } from '../types';

const CpuSchedulingPreset = lazy(() => import('./presets/CpuSchedulingPreset'));
const DiskSchedulingPreset = lazy(() => import('./presets/DiskSchedulingPreset'));

export default function OsResourceLab(props: LabRuntimeProps) {
  const disk = props.presetId === 'disk-scheduling';
  const Preset = disk ? DiskSchedulingPreset : CpuSchedulingPreset;
  return (
    <section
      data-lab-id="os-resource-lab"
      data-preset-id={props.presetId}
      data-seed={props.seed}
      aria-label={disk ? '디스크 스케줄링' : 'CPU 스케줄링'}
      className={`space-y-5 tabular-nums ${props.presentationMode ? 'text-lg' : 'text-base'}`}
    >
      <Suspense fallback={<p role="status">스케줄링 실험을 불러오는 중입니다.</p>}>
        <Preset key={props.resetSignal} {...props} />
      </Suspense>
    </section>
  );
}
