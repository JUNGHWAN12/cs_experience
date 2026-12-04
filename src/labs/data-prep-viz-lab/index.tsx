import type { LabRuntimeProps } from '../types';

export default function DataPrepVizLabStub({
  presetId,
  seed,
}: LabRuntimeProps) {
  return (
    <section
      data-lab-id="data-prep-viz-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="데이터 전처리·시각화 & 통계 랩"
    >
      <p>데이터 전처리·시각화 &amp; 통계 랩 준비 중입니다.</p>
    </section>
  );
}
