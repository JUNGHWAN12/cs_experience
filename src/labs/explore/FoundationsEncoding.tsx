import { useState } from 'react';
import { inspectTextBits, quantizePixelGrid, rleEncode } from '../compression-lab/engine';
import { Activity, Options } from './Activity';

const samples = ['AAAAAAAA', 'ABCDEFGH'];

export function LetterRuns() {
  const [tried, setTried] = useState<string[]>([]);
  const current = tried.at(-1);
  const codes = current && rleEncode(current);
  return (
    <Activity
      controls={samples.map(text => (
        <button type="button" key={text} aria-pressed={current === text}
          onClick={() => setTried([...tried.filter(item => item !== text), text])}>
          {text} 압축
        </button>
      ))}
      result={codes
        ? <>{codes.runs.length}묶음 · {codes.originalBits / 8}바이트 → {codes.compressedBits / 8}바이트</>
        : '영문자와 숫자를 한 자에 1바이트씩 저장해요.'}
    >
      {samples.map(text => {
        const encoded = rleEncode(text);
        const show = tried.includes(text);
        return (
          <div key={text} className="grid gap-2 rounded-xl border border-emerald-900/15 bg-white p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <strong className="font-mono tracking-wider">{text}</strong>
              <span className="text-sm">{show
                ? <>{encoded.runs.length}묶음 · {encoded.compressedBits / 8}바이트</>
                : <>원본 {encoded.originalBits / 8}바이트</>}</span>
            </div>
            <div className="flex min-h-9 flex-wrap items-center gap-1">
              {show ? encoded.runs.map(({ char, count }, i) => (
                <span key={i} className="rounded-md bg-emerald-100 px-1 py-1 font-mono font-bold text-emerald-900">
                  {char}{count}
                </span>
              )) : <span className="text-sm text-slate-600">같은 글자가 몇 번 이어지는지 세어 보세요.</span>}
            </div>
          </div>
        );
      })}
    </Activity>
  );
}

// The two outlined sky pixels fall in adjacent bins at eight levels.
const picture = [
  [16, 24, 32, 40, 48, 56, 64, 72],
  [44, 52, 68, 80, 112, 120, 128, 136],
  [84, 96, 108, 120, 136, 246, 246, 160],
  [132, 144, 60, 168, 180, 246, 246, 204],
  [166, 52, 72, 92, 214, 226, 106, 242],
  [40, 64, 80, 104, 120, 66, 88, 108],
  [32, 48, 60, 78, 48, 56, 72, 84],
  [24, 32, 40, 46, 32, 40, 48, 56],
];

function Pixels({ grid, title }: { grid: number[][]; title: string }) {
  const [, , , a, b] = grid[1];
  return (
    <figure className="grid justify-items-center gap-2 text-sm">
      <strong>{title}</strong>
      <div className="grid aspect-square w-full max-w-40 grid-cols-8 grid-rows-8 overflow-hidden rounded-lg"
        role="img" aria-label={`산과 해 그림. 표시한 두 칸의 밝기는 ${a}, ${b}`}>
        {grid.map((row, y) => row.map((shade, x) => (
          <span key={y * row.length + x}
            style={{ backgroundColor: `rgb(${shade} ${shade} ${shade})` }}
            className={y === 1 && (x === 3 || x === 4) ? 'border-2 border-yellow-300' : ''} />
        )))}
      </div>
      <figcaption>밝기 {a} · {b}</figcaption>
    </figure>
  );
}

export function ImageLevels() {
  const [bits, setBits] = useState(8);
  const { quantized, levels } = quantizePixelGrid(picture, bits);
  const [, , , a, b] = quantized[1];
  return (
    <Activity
      controls={<Options label="표현할 밝기 단계" value={bits} onChange={setBits}
        choices={[3, 2, 1, 8].map(value => ({ value, label: 2 ** value + '단계' }))} />}
      result={<>노란 테두리 안의 밝기 {a} · {b} <br />{a === b ? '두 칸이 같아졌어요.' : '두 칸이 달라요.'}</>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Pixels grid={picture} title="원본 · 256단계" />
        <Pixels grid={quantized} title={'결과 · ' + levels + '단계'} />
      </div>
    </Activity>
  );
}

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ko') : null;

export function TextStorage() {
  const [text, setText] = useState('AI');
  // Group conjoining jamo visually, retaining the exact bytes that were entered.
  const letters = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
  const entries = letters.map(char => ({
    char,
    utf8Bytes: inspectTextBits(char).entries.flatMap(item => item.utf8Bytes),
  }));
  const totalBytes = entries.reduce((sum, entry) => sum + entry.utf8Bytes.length, 0);
  return (
    <Activity
      controls={<>
        <Options label="예시 입력" value={text} onChange={setText}
          choices={['정보', 'AI'].map(value => ({ value, label: value + ' 입력' }))} />
        <label className="grid gap-1">
          직접 입력하기
          <input type="text" value={text} maxLength={4} autoComplete="off" spellCheck={false}
            className="w-full rounded-lg border border-slate-500 bg-white px-3 text-lg"
            onChange={event => setText(event.target.value)} />
        </label>
      </>}
      result={<>{entries.length}글자 · {totalBytes}바이트</>}
    >
      <div className="grid grid-cols-[3rem_1fr] items-center gap-3 text-sm font-semibold">
        <span className="text-center">글자</span>
        <span>한 칸에 1바이트씩 저장한 값</span>
      </div>
      {entries.map(({ char, utf8Bytes }, i) => (
        <div key={i} className="grid grid-cols-[3rem_1fr] items-center gap-3">
          <strong className="rounded-xl border border-emerald-900/20 bg-white py-2 text-center text-xl">
            {char === ' ' ? '␣' : char}
          </strong>
          <div className="grid grid-cols-4 gap-1">
            {utf8Bytes.map((byte, j) => (
              <span key={j} className="rounded-lg bg-emerald-800 py-2 text-center font-mono text-white">
                {byte}
              </span>
            ))}
          </div>
        </div>
      ))}
      {!entries.length && <p className="text-center text-sm">저장한 글자가 없어요.</p>}
    </Activity>
  );
}
