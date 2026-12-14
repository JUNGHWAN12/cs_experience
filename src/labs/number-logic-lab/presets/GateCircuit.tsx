import type { ReactNode } from 'react';

type Pin = { x: number; y: number; value: number };

// Each leaf gets a separate row. Balanced binary gates keep the drawing
// compact and use exactly one physical gate per operator in gateCount.
export default function GateCircuit({ expression, input }: { expression: string; input: string }) {
  const nodes: ReactNode[] = [];
  let height = 0;

  function wire(pin: Pin, x: number, y: number) {
    const middle = x - 20;
    nodes.push(
      <path key={nodes.length} d={`M${pin.x} ${pin.y} H${middle} V${y} H${x}`}
        fill="none" stroke={pin.value ? '#1a4be0' : '#595959'} strokeWidth={pin.value ? 3 : 2}
        strokeDasharray={pin.value ? undefined : '5 3'} />,
    );
  }

  function gate(kind: 'AND' | 'OR' | 'NOT', first: Pin, second?: Pin): Pin {
    const x = Math.max(first.x, second?.x ?? 0) + 42;
    const y = second ? (first.y + second.y) / 2 : first.y;
    const value = second
      ? (kind === 'AND' ? first.value & second.value : first.value | second.value)
      : 1 - first.value;
    wire(first, x, second ? y - 8 : y);
    if (second) wire(second, x, y + 8);
    nodes.push(
      <g key={nodes.length} transform={`translate(${x},${y})`}>
        <rect y="-16" width="52" height="32" rx="6" fill="white" stroke="#111111" strokeWidth="1.5" />
        <text x="26" y="5" textAnchor="middle">{kind}</text>
        <text x="56" y="-6">{value}</text>
      </g>,
    );
    return { x: x + 52, y, value };
  }

  function combine(kind: 'AND' | 'OR', pins: Pin[]): Pin {
    if (pins.length === 1) return pins[0];
    const mid = Math.ceil(pins.length / 2);
    return gate(kind, combine(kind, pins.slice(0, mid)), combine(kind, pins.slice(mid)));
  }

  function literal(token: string): Pin {
    const index = 'ABCD'.indexOf(token[0]);
    const value = Number(index < 0 ? token : input[index]);
    const pin = { x: 54, y: height + 24, value };
    height += 48;
    nodes.push(
      <text key={nodes.length} x="4" y={pin.y + 5}>{index < 0 ? token : `${token[0]}=${value}`}</text>,
    );
    return token.endsWith("'") ? gate('NOT', pin) : pin;
  }

  const products = expression.split(' + ').map(term =>
    combine('AND', term.match(/[A-D]'?|[01]/g)!.map(literal)),
  );
  const result = combine('OR', products);
  const width = result.x + 115;
  wire(result, result.x + 42, result.y);
  return (
    <div className="max-h-96 overflow-auto rounded bg-white p-2" tabIndex={0} role="region" aria-label="간략화한 회로도">
      <svg role="img" aria-label={`${expression} 게이트 회로, 입력 ${input}, 출력 ${result.value}`}
        width={width} height={height} viewBox={`0 0 ${width} ${height}`} fontSize="15" fontFamily="monospace">
        {nodes}
        <text x={result.x + 48} y={result.y + 5}>출력 {result.value}</text>
      </svg>
    </div>
  );
}
