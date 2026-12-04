import type { LabRuntimeProps } from '../types';

export default function CompressionLabStub({
  presetId,
  seed,
}: LabRuntimeProps) {
  return (
    <section
      data-lab-id="compression-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="디지털 표현 & 데이터 압축 랩"
    >
      <p>디지털 표현 &amp; 데이터 압축 랩 준비 중입니다.</p>
    </section>
  );
}
