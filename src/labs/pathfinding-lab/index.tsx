import type { LabRuntimeProps } from '../types';

export default function PathfindingLabStub({
  presetId,
  seed,
}: LabRuntimeProps) {
  return (
    <section
      data-lab-id="pathfinding-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="지능적 탐색(길찾기) 랩"
    >
      <p>지능적 탐색(길찾기) 랩 준비 중입니다.</p>
    </section>
  );
}
