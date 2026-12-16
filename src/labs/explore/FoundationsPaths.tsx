import { useState } from 'react';
import {
  EIGHT_PUZZLE_PRESETS,
  WEIGHT_TILE_COST,
  evaluateEightPuzzle,
  posKey,
  runGridSearch,
  solveEightPuzzleAStar,
  type EightPuzzleHeuristic,
  type GridCellType,
  type GridSearchResult,
} from '../pathfinding-lab/engine';
import { Activity, Options } from './Activity';

const grid: GridCellType[][] = [
  ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'],
  ['empty', 'wall', 'wall', 'wall', 'wall', 'wall', 'empty'],
  ['empty', 'weight', 'weight', 'weight', 'empty', 'empty', 'empty'],
];
const start = { row: 2, col: 0 };
const goal = { row: 2, col: 6 };
const maze = { grid, start, goal };

const candidates = [
  { name: 'A', key: posKey({ row: 2, col: 1 }) },
  { name: 'B', key: posKey({ row: 1, col: 0 }) },
];

function Maze({ route, predict = false }: { route?: GridSearchResult; predict?: boolean }) {
  const path = route?.path.map(posKey) ?? [];
  const mapDescription = '왼쪽 아래에서 오른쪽 아래로 가요. 바로 가면 비싼 칸 3개를 지나고 위로 돌아가면 보통 칸만 지나요.';
  return (
    <div className="grid grid-cols-7 gap-1" role="img"
      aria-label={mapDescription + (predict ? ' 오른쪽이 A, 위쪽이 B예요.' : '')}>
      {grid.map((row, r) => row.map((cell, c) => {
        const key = posKey({ row: r, col: c });
        const endpoint = key === posKey(start) ? '출발' : key === posKey(goal) ? '도착' : undefined;
        const candidate = predict ? candidates.find(item => item.key === key) : undefined;
        const tone = endpoint ? 'bg-emerald-900 text-white' : cell === 'wall' ? 'bg-slate-500'
          : cell === 'weight' ? 'bg-amber-200 text-amber-950' : 'bg-white text-slate-700';
        const mark = path.includes(key) && !endpoint
          ? 'ring-inset ring-[3px] ring-emerald-700'
          : candidate ? 'ring-inset ring-2 ring-blue-700' : '';
        const cost = cell === 'weight' ? WEIGHT_TILE_COST : 1;
        return (
          <div key={key}
            className={`grid h-10 place-items-center rounded-md font-bold ${tone} ${mark} ${endpoint ? 'text-xs' : ''}`}>
            {endpoint ?? candidate?.name ?? (cell === 'wall' ? '' : cost)}
          </div>
        );
      }))}
    </div>
  );
}

const routes = [
  { label: '적게 걷는 길', run: runGridSearch({ ...maze, algorithm: 'bfs' }) },
  { label: '적게 쓰는 길', run: runGridSearch({ ...maze, algorithm: 'ucs' }) },
];

function metrics({ path, pathCost }: GridSearchResult) {
  return `${path.length - 1}칸 · 비용 ${pathCost}`;
}

export function CompareRoutes() {
  const [selected, setSelected] = useState(-1);
  const [seen, setSeen] = useState<boolean[]>([]);
  const route = routes[selected];
  return (
    <Activity
      controls={<Options label="길을 찾는 기준" value={selected}
        choices={routes.map(({ label }, value) => ({ value, label }))}
        onChange={value => {
          setSelected(value);
          setSeen(routes.map((_, i) => i === value || seen[i]));
        }} />}
      result={route ? <>{route.label} · {metrics(route.run)}</> : '출발은 0, 도착 칸에 들어가면 비용이 1 들어요.'}
    >
      <div className="text-sm font-medium">숫자는 한 칸의 비용이에요. 회색은 벽이에요.</div>
      <Maze route={route?.run} />
      <div className="grid grid-cols-2 gap-2">
        {routes.map(({ label, run }, i) => (
          <div key={label} className={`rounded-lg border p-2 text-center text-sm ${
            selected === i ? 'border-emerald-700 bg-emerald-100' : 'border-emerald-900/15 bg-white'
          }`}>
            <strong>{label}</strong>
            <div>{seen[i] ? metrics(run) : '—'}</div>
          </div>
        ))}
      </div>
    </Activity>
  );
}

const [origin, next] = runGridSearch({ ...maze, algorithm: 'astar' }).steps;
const nextName = candidates.find(({ key }) => key === posKey(next.current))!.name;

export function PredictCell() {
  const [picked, setPicked] = useState('');
  return (
    <Activity
      controls={<Options label="먼저 검사할 칸" value={picked} onChange={setPicked}
        choices={candidates.map(({ name }) => ({ label: name + ' 먼저', value: name }))} />}
      result={picked
        ? <>내 선택 {picked} · 다음 검사 {nextName}</>
        : '남은 거리는 벽을 무시하고 가로와 세로로 센 칸 수예요.'}
    >
      <Maze predict />
      <div className="grid grid-cols-2 gap-2">
        {candidates.map(({ name, key }) => (
          <div key={key} className="grid gap-1 rounded-xl border border-emerald-900/15 bg-white p-2 text-center text-sm">
            <strong>{name}{picked && name === nextName && ' · 다음 검사'}</strong>
            <div>쓴 비용 {origin.gScores[key]} · 거리 {origin.hScores[key]}</div>
            {picked && <strong className="text-emerald-800">
              {origin.gScores[key]} + {origin.hScores[key]} = {origin.fScores[key]}
            </strong>}
          </div>
        ))}
      </div>
    </Activity>
  );
}

const board = EIGHT_PUZZLE_PRESETS.find(preset => preset.id === 'medium-6')!.board;
const initialClues = evaluateEightPuzzle(board);
const clues = [
  { key: 'misplaced', label: '어긋난 타일 수', button: '어긋난 타일 수로 풀기' },
  { key: 'manhattan', label: '제자리까지 거리', button: '제자리까지 거리로 풀기' },
] as const;
type Solution = ReturnType<typeof solveEightPuzzleAStar>;

export function ComparePuzzleClues() {
  const [runs, setRuns] = useState<Partial<Record<EightPuzzleHeuristic, Solution>>>({});
  const [active, setActive] = useState<EightPuzzleHeuristic>('misplaced');
  const [step, setStep] = useState(0);
  const run = runs[active];
  const current = run?.states[step] ?? board;

  function solve(key: EightPuzzleHeuristic) {
    const solution = solveEightPuzzleAStar(board, 5000, key);
    setRuns({ ...runs, [key]: solution });
    setActive(key);
    setStep(solution.moves);
  }

  return (
    <Activity
      controls={<>
        {clues.map(({ key, button }) => (
          <button key={key} type="button" aria-pressed={active === key && !!run}
            onClick={() => solve(key)}>{button}</button>
        ))}
        {run && <label>
          풀이 되짚기 · {step} / {run.moves}수
          <input type="range" min={0} max={run.moves} value={step}
            onChange={event => setStep(Number(event.target.value))} />
        </label>}
      </>}
      result={run
        ? <>빈칸으로 타일을 {run.moves}번 옮기는 풀이를 찾기까지 배치 {run.expanded}개를 살펴봤어요.</>
        : '타일을 1부터 8까지 줄마다 순서대로 놓고 마지막 한 칸을 비워요.'}
    >
      <div className="mx-auto grid w-full max-w-36 grid-cols-3 gap-1 rounded-xl bg-emerald-900/15 p-1.5"
        role="img" aria-label={`${step}수 · ${current.map(tile => tile || '빈칸').join(' ')}`}>
        {current.map((tile, index) => (
          <div key={tile} className={`grid aspect-square place-items-center rounded-lg text-lg font-bold ${
            !tile ? '' : tile === index + 1 ? 'bg-white shadow-sm' : 'bg-amber-200 shadow-sm'
          }`}>{tile || ''}</div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        {clues.map(({ key, label }) => {
          const solution = runs[key];
          return (
            <div key={key} className="rounded-lg bg-white p-2">
              <strong>{label}</strong>
              <div>{solution
                ? <>{solution.moves}수 · {solution.expanded}개 살펴봄</>
                : <>처음 {initialClues[key]}{key === 'misplaced' ? '개' : '칸'}</>}</div>
            </div>
          );
        })}
      </div>
    </Activity>
  );
}
