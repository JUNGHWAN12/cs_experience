import type { ReactNode } from 'react';
import './activity.css';

interface ActivityProps {
  children: ReactNode;
  controls: ReactNode;
  result: ReactNode;
}

export function Activity({ children, controls, result }: ActivityProps) {
  return (
    <div className="trial">
      <div className="trial-scene">{children}</div>
      <div className="trial-actions">
        <div className="trial-input">{controls}</div>
        <div className="trial-outcome" role="status" aria-atomic="true">{result}</div>
      </div>
    </div>
  );
}

interface OptionsProps<T extends string | number> {
  label: string;
  value: T;
  choices: readonly { label: string; value: T }[];
  onChange: (value: T) => void;
}

export function Options<T extends string | number>({ label, value, choices, onChange }: OptionsProps<T>) {
  return (
    <div className="trial-options" role="group" aria-label={label}>
      {choices.map(choice => (
        <button
          key={choice.value}
          type="button"
          aria-pressed={choice.value === value}
          onClick={() => onChange(choice.value)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

interface BarsProps {
  items: readonly { label: string; value: number }[];
  unit?: string;
}

export function Bars({ items, unit = '' }: BarsProps) {
  const max = Math.max(0, ...items.map(item => item.value)) || 1;
  return (
    <dl className="trial-bars">
      {items.map(({ label, value }, i) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span className="trial-track" aria-hidden="true">
              <span style={{ width: `${Math.max(0, value) / max * 100}%`, background: i % 2 ? '#2956ba' : '#007663' }} />
            </span>
            <b>{value}{unit}</b>
          </dd>
        </div>
      ))}
    </dl>
  );
}
