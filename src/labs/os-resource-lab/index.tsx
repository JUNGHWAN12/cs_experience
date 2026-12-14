import { lazy, Suspense } from 'react';
import type { LabRuntimeProps } from '../types';

const presets = [
  {
    id: 'cpu-scheduling',
    label: 'CPU 스케줄링',
    Preset: lazy(() => import('./presets/CpuSchedulingPreset')),
  },
  {
    id: 'disk-scheduling',
    label: '디스크 스케줄링',
    Preset: lazy(() => import('./presets/DiskSchedulingPreset')),
  },
  {
    id: 'deadlock',
    label: '교착 상태와 자원 할당 그래프',
    Preset: lazy(() => import('./presets/DeadlockPreset')),
  },
  {
    id: 'memory-placement',
    label: '메모리 배치 전략과 단편화',
    Preset: lazy(() => import('./presets/MemoryPlacementPreset')),
  },
  {
    id: 'page-replacement',
    label: '페이지 교체 알고리즘',
    Preset: lazy(() => import('./presets/PageReplacementPreset')),
  },
];

export default function OsResourceLab(props: LabRuntimeProps) {
  const { id, label, Preset } = presets.find((preset) => preset.id === props.presetId) ?? presets[0];
  return (
    <section
      data-lab-id="os-resource-lab"
      data-preset-id={id}
      data-seed={props.seed}
      aria-label={label}
      className={`space-y-5 tabular-nums ${props.presentationMode ? 'text-lg' : 'text-base'}`}
    >
      <Suspense fallback={<p role="status">실습을 불러오는 중입니다.</p>}>
        <Preset key={props.resetSignal} {...props} presetId={id} />
      </Suspense>
    </section>
  );
}
