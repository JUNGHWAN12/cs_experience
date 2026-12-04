import type { LabRuntimeProps } from '../types';

export default function SortingLabStub({ presetId, seed }: LabRuntimeProps) {
  return (
    <section
      data-lab-id="sorting-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="정렬 알고리즘 비교 랩"
    >
      <p>정렬 알고리즘 비교 랩 준비 중입니다.</p>
    </section>
  );
}
