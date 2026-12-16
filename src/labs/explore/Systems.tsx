import { useState } from 'react';
import { Activity } from './Activity';
import { gateCount, simplifyKMap, toTwosComplement, truthTable } from '../number-logic-lab/engine';
import { CpuQueue, DiskPath, LockedJobs, MemoryHoles, PageSlots } from './SystemsResources';
import { FileMoves, FileModes, PackageInstall } from './SystemsTerminal';

export default function Systems({ presetId }: { presetId: string }) {
  switch (presetId) {
    case 'base-arithmetic': return <SignedBits />;
    case 'logic-circuit': return <SignalMap />;
    case 'cpu-scheduling': return <CpuQueue />;
    case 'disk-scheduling': return <DiskPath />;
    case 'deadlock': return <LockedJobs />;
    case 'memory-placement': return <MemoryHoles />;
    case 'page-replacement': return <PageSlots />;
    case 'file-basics': return <FileMoves />;
    case 'users-permissions': return <FileModes />;
    case 'admin-tasks': return <PackageInstall />;
    default: return null;
  }
}

function bitString(n: number) {
  const word = toTwosComplement(n, 8);
  if (!word.ok) throw new RangeError(word.error);
  return word.value;
}

function SignedBits() {
  const [bits, setBits] = useState(bitString(5));
  const value = parseInt(bits, 2) - (bits[0] === '1' ? 256 : 0);
  const number = String(value).replace('-', '−');
  return (
    <Activity controls={
      <>
        <button type="button" className="primary" onClick={() => setBits((bits[0] === '1' ? '0' : '1') + bits.slice(1))}>
          맨 앞 비트 바꾸기
        </button>
        <div className="trial-options">
          <button type="button" onClick={() => setBits(bitString(-5))}>−5 만들기</button>
          <button type="button" onClick={() => setBits(bitString(5))}>5로 돌아가기</button>
        </div>
      </>
    } result={<>부호 있는 8비트로 읽으면 <span className="font-mono">{bits}</span>의 값은 {number}입니다.</>}>
      <p className="text-sm font-semibold">처음 숫자 5</p>
      {[bitString(5), bits].map((word, row) => (
        <div key={row} className="grid grid-cols-8 gap-1 text-center font-mono">
          {[...word].map((digit, column) => (
            <div key={column}>
              <div className={`rounded-md border py-1 text-xl font-medium ${row && digit !== bitString(5)[column] ? 'border-[#006552] bg-[#006552] text-white underline' : 'border-[#a5c4b8] bg-white'}`}>
                {digit}
              </div>
              {row === 1 && <div className="mt-1 text-[11px] sm:text-[13px]">{column === 0 ? '−128' : 2 ** (7 - column)}</div>}
            </div>
          ))}
        </div>
      ))}
      <p className="text-sm">아래 줄에서 바뀐 자리에 밑줄이 생겨요. 1이 있는 자리의 값을 더해 보세요.</p>
    </Activity>
  );
}

const cells = [1, 3, 5, 7];
const original = "A'B'C + A'BC + AB'C + ABC";
const simplified = simplifyKMap(cells, 3).expression;

function SignalMap() {
  const [grouped, setGrouped] = useState(false);
  const [input, setInput] = useState(1);
  const expr = grouped ? simplified : original;
  const table = truthTable(expr, 3);
  if (!table.ok) throw new Error(table.error);
  const output = table.value.outputs[input];
  return (
    <Activity controls={
      <>
        <button type="button" className="primary" onClick={() => setGrouped(!grouped)}>
          {grouped ? '묶음 풀기' : '네 칸 묶기'}
        </button>
        <div role="group" aria-label="입력 변경" className="trial-options">
          {['A', 'B', 'C'].map((name, i) => (
            <button key={name} type="button" onClick={() => setInput(input ^ (4 >> i))}>{name} 바꾸기</button>
          ))}
        </div>
      </>
    } result={<>게이트 {gateCount(expr)}개 · {grouped ? 'C와 직접 연결' : '네 조건을 합친 회로'} · 출력 {output}</>}>
      <div className="grid grid-cols-4 gap-2">
        {[0, 1].map(a => (
          <div key={a} className="col-span-4 grid grid-cols-4 gap-2">
            {[0, 1, 3, 2].map(bc => {
              const n = a * 4 + bc;
              const lit = table.value.outputs[n] === 1;
              return (
                <div key={n} className={`rounded-lg p-1.5 text-center ${lit ? grouped ? 'bg-[#006552] text-white' : 'bg-[#c9e6db]' : 'bg-white'} ${input === n ? 'outline-2 outline-offset-1 outline-[#234dba]' : ''}`}>
                  <span className="text-[13px]">{n}번</span>
                  <div className="font-mono text-lg">{n.toString(2).padStart(3, '0')}</div>
                  <b className="text-[13px]">{lit ? '켜짐' : '꺼짐'}</b>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="text-sm">세 자리는 A, B, C예요. 이웃한 칸끼리 한 자리만 달라지도록 놓았어요.</p>
      <p className="rounded-md bg-white p-2 text-center font-semibold">
        현재 {input}번 &nbsp; {grouped ? `C → 출력 ${output}` : `회로 → 출력 ${output}`}
      </p>
    </Activity>
  );
}
