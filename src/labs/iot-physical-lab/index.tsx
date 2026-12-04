import type { LabRuntimeProps } from '../types';

export default function IotPhysicalLabStub({
  presetId,
  seed,
}: LabRuntimeProps) {
  return (
    <section
      data-lab-id="iot-physical-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="가상 피지컬 & IoT 시스템 랩"
    >
      <p>가상 피지컬 &amp; IoT 시스템 랩 준비 중입니다.</p>
    </section>
  );
}
