import { useId, useState, type ReactNode, type Ref } from 'react';
import { ObservationNote } from '../../components/ObservationNote';
import './experiment.css';

interface ExperimentProps {
  title: string;
  task: string;
  scene: ReactNode;
  readings: [string, string, ('idle' | 'cut' | '')?][];
  controls: ReactNode;
  comparison: [string, string][];
  observed: boolean;
  feedback: string;
  children: ReactNode;
}

export function Experiment({
  title, task, scene, readings, controls, comparison, observed, feedback, children,
}: ExperimentProps) {
  const titleId = useId();
  // The parent remounts this experiment on reset or shared-link restoration.
  const [first] = useState(comparison);
  return (
    <section className="iot-lesson" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <p className="iot-task">{task}</p>
      <div className="iot-experiment">
        <div className="iot-scene">
          {scene}
          <dl>
            {readings.map(([label, value, tone]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={tone}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="iot-panel">{controls}</div>
      </div>
      <div className="iot-notebook">
        <div role="status" aria-atomic="true" className="iot-feedback">
          <b>{observed ? '관찰한 변화' : '먼저 예상해요'}</b>
          <p>{feedback}</p>
        </div>
        <table aria-label="처음과 지금의 실험 결과">
          <thead>
            <tr><th scope="col">시점</th>{comparison.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">처음</th>{first.map(([label, value]) => <td key={label}>{value}</td>)}</tr>
            <tr><th scope="row">지금</th>{comparison.map(([label, value], i) => (
              <td key={label}>{value !== first[i][1] ? <strong>{value}</strong> : value}</td>
            ))}</tr>
          </tbody>
        </table>
      </div>
      <ObservationNote />
      {children}
    </section>
  );
}

interface PercentControlProps {
  label: string;
  percent: number;
  onChange: (value: number) => void;
  choices?: number[];
  inputRef?: Ref<HTMLInputElement>;
  min?: number;
  max?: number;
}

export function PercentControl({
  label, percent, onChange, choices, inputRef, min = 0, max = 100,
}: PercentControlProps) {
  const id = useId();
  return (
    <div>
      <div className="iot-row">
        <label htmlFor={id}>{label}</label>
        <strong>{percent}%</strong>
      </div>
      <input
        ref={inputRef} type="range" id={id} min={min} max={max} value={percent}
        aria-valuetext={`${percent}%`}
        onChange={event => onChange(event.currentTarget.valueAsNumber)}
      />
      {choices && (
        <div className="iot-choices" role="group" aria-label={`${label} 바로 설정`}>
          {choices.map(value => (
            <button
              type="button" key={value} aria-pressed={percent === value}
              className={percent === value ? 'underline' : ''}
              onClick={() => onChange(value)}
            >
              {value}%
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
