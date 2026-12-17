import { Children, isValidElement, useState, type ReactNode } from 'react';
import './activity.css';

interface ActivityProps {
  children: ReactNode;
  controls: ReactNode;
  result: ReactNode;
}

// The lab results use text, formatted numbers and inline markup. Keep a
// read-only first reading without mounting a second set of live elements.
function reading(node: ReactNode): string {
  return Children.toArray(node).map(part => {
    if (!isValidElement<{ children?: ReactNode }>(part)) return String(part);
    return part.type === 'br' ? ' ' : reading(part.props.children);
  }).join('');
}

export function Activity({ children, controls, result }: ActivityProps) {
  const current = reading(result);
  const [initial] = useState(current);
  return (
    <div className="trial">
      <div className="trial-scene">{children}</div>
      <div className="trial-actions">
        <div className="trial-input">{controls}</div>
        <dl className="trial-readings" aria-label="첫 실험 관찰 결과">
          {initial && initial !== current && (
            <div><dt>처음</dt><dd>{initial}</dd></div>
          )}
          <div>
            <dt>지금</dt>
            <dd className="trial-outcome" role="status" aria-atomic="true">{result}</dd>
          </div>
        </dl>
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
