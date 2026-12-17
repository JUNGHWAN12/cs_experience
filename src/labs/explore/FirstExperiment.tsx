import { lazy, Suspense, useId, useState } from 'react';
import { ArrowDown, RotateCcw } from 'lucide-react';
import type { LabPreset } from '../types';
import { lessons } from './lessons';
import { ObservationNote } from '../../components/ObservationNote';
import './firstExperiment.css';

const activities = {
  Foundations: lazy(() => import('./Foundations')),
  Applications: lazy(() => import('./Applications')),
  Intelligence: lazy(() => import('./Intelligence')),
  Systems: lazy(() => import('./Systems')),
};

interface FirstExperimentProps {
  preset: LabPreset;
  goToMain?: () => void;
}

export function FirstExperiment({ preset, goToMain }: FirstExperimentProps) {
  const [round, setRound] = useState(0);
  const heading = useId();
  const lesson = lessons[preset.id];
  const mission = preset.missions[0];
  if (!lesson || !mission) return null;
  const Exercise = activities[lesson.group];

  return (
    <section className="first-experiment" data-first-experiment={preset.id} aria-labelledby={heading}>
      <div className="first-tools">
        <button type="button" onClick={() => setRound(value => value + 1)}>
          <RotateCcw size={15} aria-hidden="true" />첫 실험 다시 시작
        </button>
        {goToMain && (
          <button type="button" onClick={goToMain}>
            본 실험으로 이동<ArrowDown size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <h2 id={heading}>{lesson.title}</h2>
      <p className="first-task">{lesson.task}</p>
      <div key={`${preset.id}-${round}`}>
        <Suspense fallback={<p className="first-loading" role="status">첫 실험을 준비하고 있어요…</p>}>
          <Exercise presetId={preset.id} />
        </Suspense>
        <div className="first-reflect">
          <h3>내 말로 설명해요</h3>
          <p>{mission.question}</p>
        </div>
        <ObservationNote />
        <div className="first-guidance">
          <details>
            <summary>단서 보기</summary>
            <p>{mission.hint}</p>
          </details>
          <details>
            <summary>개념과 연결하기</summary>
            <h3>{lesson.concept}</h3>
            <p>{lesson.explanation}</p>
            <p className="first-transfer"><strong>한 걸음 더</strong>{lesson.transfer}</p>
          </details>
        </div>
      </div>
    </section>
  );
}
