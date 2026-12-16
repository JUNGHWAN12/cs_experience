import type { ReactNode } from 'react';

export const teal = '#006e61';
export const blue = '#2551ad';
export const rust = '#b33219';

export function Chart({ children, label, viewBox = '0 0 360 200' }: {
  children: ReactNode;
  label: string;
  viewBox?: string;
}) {
  const [, , width, height] = viewBox.split(' ').map(Number);
  return (
    <svg role="img" aria-label={label} viewBox={viewBox}
      className="mx-auto block h-auto w-full overflow-hidden" style={{ maxWidth: 225 * width / height }} fill="currentColor">
      {children}
    </svg>
  );
}

export function Slider({ label, value, display, min, max, step = 1, onChange }: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="grid">
      <span className="flex justify-between gap-2">{label} <b>{display}</b></span>
      <input aria-label={label} type="range" min={min} max={max} step={step}
        value={value} aria-valuetext={display} onChange={e => onChange(e.target.valueAsNumber)} />
    </label>
  );
}

// Use the same coordinates for the classifier, its two shaded regions and the dividing line.
export function LineRegions({ w1, w2, bias }: { w1: number; w2: number; bias: number }) {
  const rotation = -Math.atan2(w2, w1) * 180 / Math.PI;
  const offset = -(bias + (w1 + w2) / 2) / Math.hypot(w1, w2);
  return (
    <g transform={`translate(0.5 0.5) rotate(${rotation})`}>
      <rect x="-2" y="-2" width="4" height="4" fill="#d0eee1" />
      <rect x={offset} y="-2" width="2" height="4" fill="#dae6ff" />
      <path d={`M${offset} -2v4`} stroke="#243d49" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

export function ClassPoint({ x, y, label, error, size }: {
  x: number;
  y: number;
  label: number;
  error: boolean;
  size: number;
}) {
  return (
    <g transform={`translate(${x} ${1 - y}) scale(${size})`}>
      {error && <circle r="1.65" fill="white" stroke={rust} strokeWidth=".38" />}
      {label === 0
        ? <circle r="1" fill={teal} stroke="white" strokeWidth=".2" />
        : <path d="M0 -1.2 1.2 0 0 1.2 -1.2 0Z" fill={blue} stroke="white" strokeWidth=".2" />}
    </g>
  );
}

export function ClassKey() {
  return (
    <p className="flex flex-wrap justify-center gap-x-4 text-sm font-medium">
      <span style={{ color: teal }}>● 초록</span>
      <span style={{ color: blue }}>◆ 파랑</span>
      <span style={{ color: rust }}>◎ 틀린 점</span>
    </p>
  );
}
