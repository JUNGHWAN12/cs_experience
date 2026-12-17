import { useId } from 'react';
import { PencilLine } from 'lucide-react';

export function ObservationNote() {
  const hint = useId();
  return (
    <details className="observation-note">
      <summary><PencilLine size={16} aria-hidden="true" /> 내 설명 적기</summary>
      <label>
        <span>무엇이 달라졌고, 왜 그랬을까요?</span>
        <textarea rows={3} maxLength={600} aria-describedby={hint} />
      </label>
      <p id={hint}>이 메모는 저장하거나 공유하지 않아요. 초기화하거나 다른 체험으로 이동하면 지워져요.</p>
    </details>
  );
}
