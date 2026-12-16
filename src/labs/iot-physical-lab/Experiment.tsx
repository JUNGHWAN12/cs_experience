import { useId, type ReactNode, type Ref } from 'react';
import './experiment.css';

interface ExperimentProps {
  title: string;
  task: string;
  scene: ReactNode;
  readings: [string, string, ('idle' | 'cut' | '')?][];
  controls: ReactNode;
  observed: boolean;
  feedback: string;
  children: ReactNode;
}

export function Experiment({
  title, task, scene, readings, controls, observed, feedback, children,
}: ExperimentProps) {
  const titleId = useId();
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
      <div role="status" aria-atomic="true" className="iot-feedback">
        <b>{observed ? '관찰한 변화' : '먼저 예상해요'}</b>
        <p>{feedback}</p>
      </div>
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
