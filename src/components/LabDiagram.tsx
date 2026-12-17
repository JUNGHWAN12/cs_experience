import type { ReactNode } from 'react';

// Each diagram is a visual cue for the lab as a whole. Its accent follows the subject filter.
function points(coords: [number, number][], radius = 2.5, color = 'currentColor') {
  return coords.map(([x, y]) => (
    <circle key={`${x}-${y}`} cx={x} cy={y} r={radius} fill={color} stroke={color} strokeWidth="2" />
  ));
}

const ink = 'var(--p-ink)';
const axes = <path d="M9 6V46H66" />;
const drawings: Record<string, ReactNode> = {
  'iot-physical-lab': (
    <>
      <path d="M5 24V12Q5 8 10 8H30V14" strokeWidth="4" />
      <path d="M30 16q-9 12 0 12q9 0 0-12Z" fill="currentColor" stroke="currentColor" strokeWidth="1" />
      <path d="M17 33H43L39 47H21Z" fill="white" />
      <path d="M21 38h18" stroke="currentColor" strokeWidth="3" />
      <rect x="47" y="7" width="19" height="36" rx="3" fill="white" />
      <path d="M54 12h5M54 38h5" />
      {points([[56,25]], 4)}
    </>
  ),
  'sorting-lab': (
    <>
      <path d="M5 46H66" />
      {[12, 28, 20, 36, 17].map((height, i) => (
        <rect key={i} x={7 + i * 12} y={44 - height} width="8" height={height} rx="1"
          stroke={i === 1 || i === 2 ? 'currentColor' : ink} fill={i === 1 ? 'currentColor' : 'white'} />
      ))}
      <path d="M19 9h14m-4-4l5 4-5 4" stroke="currentColor" />
    </>
  ),
  'compression-lab': (
    <>
      {[4, 20, 36, 52].map(x => (
        <rect key={x} x={x} y="5" width="14" height="12" rx="2"
          stroke={x === 52 ? ink : 'currentColor'} fill={x === 52 ? 'white' : 'currentColor'} />
      ))}
      <path d="M6 22l18 9 18-9M58 22v8" />
      <rect x="15" y="35" width="18" height="13" rx="3" stroke="currentColor" fill="currentColor" />
      <rect x="49" y="35" width="17" height="13" rx="3" fill="white" />
    </>
  ),
  'pathfinding-lab': (
    <>
      <rect x="4" y="4" width="64" height="46" rx="3" fill="white" />
      <path d="M4 20H18V4M6 35H33V20H48M48 35V50M48 20V5M48 35H60" />
      <path d="M12 42H40V28H24V12H40" stroke="currentColor" strokeWidth="4" />
      {points([[12,42]], 3)}
      <path d="M39 7v10l-9-5Z" stroke="currentColor" fill="currentColor" strokeWidth="1" />
    </>
  ),
  'data-prep-viz-lab': (
    <>
      <rect x="6" y="5" width="58" height="42" rx="3" fill="white" />
      <path d="M6 17H64M6 32H64M25 17V47M45 17V47" />
      <rect x="27" y="19" width="16" height="11" rx="1" stroke="currentColor" fill="currentColor" />
      <path d="M12 11H33" stroke="currentColor" />
    </>
  ),
  'search-bigo-lab': (
    <>
      {[4, 17, 30, 43, 56].map(x => (
        <rect key={x} x={x} y="7" width="11" height="15" rx="2"
          stroke={x === 30 ? 'currentColor' : ink} fill={x === 30 ? 'currentColor' : 'white'} />
      ))}
      <circle cx="35" cy="26" r="14" stroke="currentColor" />
      <path d="M46 36L60 49" stroke="currentColor" strokeWidth="5" />
    </>
  ),
  'crypto-lab': (
    <>
      <rect x="6" y="21" width="33" height="27" rx="3" fill="white" />
      <path d="M12 21V14a10 10 0 0 1 21 0v7" strokeWidth="4" />
      {points([[22,32]], 3)}
      <path d="M22 35v6M49 21V44h9M49 37h12" stroke="currentColor" strokeWidth="4" />
      <circle cx="49" cy="13" r="8" stroke="currentColor" fill="white" />
    </>
  ),
  'network-lab': (
    <>
      <path d="M13 35L35 13L58 36M13 35h45" />
      <circle cx="13" cy="35" r="8" fill="white" />
      <circle cx="58" cy="36" r="8" fill="white" />
      <circle cx="35" cy="13" r="8" fill="white" stroke="currentColor" />
      <path d="M21 35h14l-4-5m4 5-4 5" stroke="currentColor" strokeWidth="3" />
    </>
  ),
  'programming-basics-lab': (
    <g strokeWidth="4">
      <path d="M23 11L6 27L23 43M49 11L66 27L49 43" />
      <path d="M41 6L30 48" stroke="currentColor" />
    </g>
  ),
  'recursion-stack-lab': (
    <>
      {[37, 22, 7].map(y => (
        <rect key={y} x="7" y={y} width="37" height="11" rx="3"
          stroke={y === 7 ? 'currentColor' : ink} fill={y === 7 ? 'currentColor' : 'white'} />
      ))}
      <path d="M52 11h9v32h-9l4-4m-4 4 4 4" stroke="currentColor" />
    </>
  ),
  'data-structures-lab': (
    <>
      <path d="M35 13L19 28L8 44M35 13L53 28L63 44M19 28L31 44" />
      {points([[35,10],[19,28],[53,28]], 6)}
      {points([[8,44],[31,44],[63,44]], 4, ink)}
    </>
  ),
  'paradigm-algo-lab': (
    <g fill="white">
      <circle cx="14" cy="16" r="11" stroke="currentColor" />
      <circle cx="35" cy="16" r="6" />
      <circle cx="56" cy="16" r="6" />
      <circle cx="25" cy="39" r="9" stroke="currentColor" />
      <circle cx="47" cy="39" r="9" stroke="currentColor" />
    </g>
  ),
  'regression-lab': (
    <>
      {axes}
      {points([[16,33],[21,38],[26,24],[39,29],[44,16],[50,22],[58,10]])}
      <path d="M12 40L65 9" />
    </>
  ),
  'classification-lab': (
    <>
      {points([[7,29],[11,21],[19,15],[28,12],[36,13],[44,19],[47,27]], 3)}
      {points([[25,28],[28,36],[36,41],[46,42],[54,39],[62,32],[65,25]], 3, ink)}
    </>
  ),
  'clustering-lab': (
    <>
      {points([[11,14],[17,8],[23,14],[14,21],[18,32],[26,22]])}
      {points([[45,30],[55,25],[51,36],[62,33],[48,43],[60,44]], 2.5, ink)}
      <circle cx="18" cy="18" r="15" stroke="currentColor" />
      <circle cx="53" cy="35" r="15" />
    </>
  ),
  'association-lab': (
    <>
      <path d="M6 19H66L58 45H14ZM18 19L28 6M54 19L44 6" strokeWidth="3" fill="white" />
      <path d="M24 26l2 12M36 26v12M48 26l-2 12" stroke="currentColor" strokeWidth="4" />
    </>
  ),
  'reinforcement-lab': (
    <>
      <rect x="5" y="5" width="60" height="44" rx="3" fill="white" />
      <path d="M25 6V49M45 6V49M5 20H65M5 35H65" strokeWidth="1.5" />
      <rect x="26" y="21" width="18" height="13" fill={ink} />
      <path d="M15 42V13H54V40M49 35l5 6 5-6" stroke="currentColor" strokeWidth="3.5" />
    </>
  ),
  'neural-net-lab': (
    <>
      <path strokeWidth="1.6" d="M10 16L35 8L61 27L35 46L10 16L35 27H61M10 37L35 8M10 37L35 27M10 37L35 46" />
      {points([[10,16],[10,37],[61,27]], 6, ink)}
      {points([[35,8],[35,27],[35,46]], 5)}
    </>
  ),
  'knowledge-logic-lab': (
    <>
      <rect x="6" y="6" width="23" height="13" rx="3" fill="white" />
      <rect x="6" y="35" width="23" height="13" rx="3" fill="white" />
      <path d="M29 12H38V42H29M38 27H65" />
      <path d="M53 16L65 27L53 38" stroke="currentColor" strokeWidth="4" />
    </>
  ),
  'creative-art-lab': (
    <g strokeWidth="2">
      {[-45, -30, -15, 0, 15, 30, 45].map(angle => (
        <ellipse key={angle} rx="30" ry="9" cx="36" cy="27" stroke={angle % 30 ? ink : 'currentColor'}
          transform={`rotate(${angle} 36 27)`} />
      ))}
    </g>
  ),
  'simulation-lab': (
    <>
      {axes}
      <path d="M13 41Q39-24 62 41" stroke="currentColor" strokeWidth="2.8" />
      {points([[22,22],[37,9],[53,21]], 3, ink)}
    </>
  ),
  'ethics-security-lab': (
    <>
      <path d="M36 6V46M23 46H49M13 14H59M16 14L5 34H27ZM56 14L45 34H67Z" />
      <path d="M5 34q11 15 22 0M45 34q11 15 22 0" stroke="currentColor" fill="currentColor" />
      {points([[36,14]], 4)}
    </>
  ),
  'project-canvas-lab': (
    <>
      <rect x="12" y="6" width="48" height="43" rx="3" fill="white" />
      <rect x="25" y="4" width="22" height="9" rx="3" fill="white" />
      <path d="M18 23l4 4 7-8M18 37l4 4 7-8" stroke="currentColor" strokeWidth="3" />
      <path d="M35 23h18M35 37h18" />
    </>
  ),
  'number-logic-lab': (
    <>
      <path d="M5 15h17M5 39h17M48 27H66M22 8H32A19 19 0 0 1 32 46H22Z" fill="white" />
      {points([[7,15],[7,39],[64,27]], 3)}
    </>
  ),
  'os-resource-lab': (
    <>
      {axes}
      <rect x="15" y="8" width="18" height="8" rx="2" fill="white" />
      <rect x="31" y="21" width="18" height="8" rx="2" fill="currentColor" />
      <rect x="47" y="34" width="18" height="8" rx="2" fill="white" />
    </>
  ),
  'linux-terminal-lab': (
    <>
      <rect x="5" y="6" width="62" height="42" rx="3" fill="white" />
      <path d="M6 16H65" />
      <path d="M16 24l8 7-8 7M32 38H49" stroke="currentColor" strokeWidth="3.5" />
    </>
  ),
};

export function LabDiagram({ labId }: { labId: string }) {
  return (
    <svg className="lab-diagram" aria-hidden="true" viewBox="0 0 72 54"
      stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {drawings[labId]}
    </svg>
  );
}
