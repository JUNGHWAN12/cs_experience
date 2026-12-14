import { useId, useState } from 'react';

export const controlClass =
  'min-h-[44px] min-w-[44px] rounded-[var(--r-btn)] border border-[#767676] bg-white px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a4be0]';
export const tableClass =
  'w-full text-center [&_th]:font-medium [&_th]:px-1 [&_td]:px-1 [&_tr]:border-b [&_tr]:border-[var(--p-line)] [&_thead]:bg-[var(--p-surface)] [&_tr]:h-10';

interface ChoicesProps<T extends string> {
  label: string;
  labels: Record<T, string>;
  value: T;
  onChange: (next: T) => void;
}

export function Choices<T extends string>({ label, labels, value, onChange }: ChoicesProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {(Object.keys(labels) as T[]).map(key => (
        <label
          key={key}
          className={`${controlClass} flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#1a4be0] ${
            value === key ? 'border-[#1a4be0] text-[#1a4be0] font-semibold' : ''
          }`}
        >
          <input
            type="radio" name={name} value={key} checked={value === key}
            className="size-4 accent-[#1a4be0] focus-visible:outline-none" onChange={() => onChange(key)}
          />
          {labels[key]}
        </label>
      ))}
    </div>
  );
}

export function inRange(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
}

interface NumberFieldProps {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}

export function NumberField({ label, min, max, value, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const errorId = useId();
  return (
    <>
      <input
        type="number" inputMode="numeric" aria-label={label} min={min} max={max}
        aria-invalid={draft !== null} aria-describedby={draft !== null ? errorId : undefined}
        className={`${controlClass} w-[5em] max-w-full`} value={draft ?? value}
        onChange={event => {
          const { valueAsNumber, value: raw } = event.currentTarget;
          if (inRange(valueAsNumber, min, max)) {
            setDraft(null);
            onChange(valueAsNumber);
          } else {
            setDraft(raw);
          }
        }}
        onBlur={() => setDraft(null)}
      />
      {draft !== null && (
        <span role="alert" id={errorId} className="block text-sm font-medium">
          {min}~{max} 사이의 정수를 입력하세요.
        </span>
      )}
    </>
  );
}
