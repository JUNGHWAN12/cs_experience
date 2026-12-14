import { useEffect, useState } from 'react';
import type { LabRuntimeProps } from '../../types';
import { gateCount, simplifyKMap, truthTable, type VarCount } from '../engine';
import GateCircuit from './GateCircuit';
import { field, heading, panel, toggle, useReport } from './shared';

type Params = { variables: VarCount; minterms: number[]; input: number };

function parseParams(raw: Record<string, unknown> = {}): Params {
  const variables = raw.variables === 2 || raw.variables === 4 ? raw.variables : 3;
  const valid = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 2 ** variables;
  const terms = Array.isArray(raw.minterms) ? raw.minterms : [1, 3, 5, 7];
  return {
    variables,
    minterms: [...new Set(terms.filter(valid))].sort((a, b) => a - b),
    input: valid(raw.input) ? raw.input : 0,
  };
}

function binary(n: number, width: number) {
  return n.toString(2).padStart(width, '0');
}

function grayCodes(width: number) {
  return width === 1 ? ['0', '1'] : ['00', '01', '11', '10'];
}

function KMap({ params, onToggle }: { params: Params; onToggle: (n: number) => void }) {
  const { variables, minterms } = params;
  const names = 'ABCD'.slice(0, variables);
  const split = Math.floor(variables / 2);
  const columns = grayCodes(variables - split);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-center font-mono">
        <caption className="sr-only">카르노 맵</caption>
        <thead>
          <tr>
            <th scope="col">{names.slice(0, split)}＼{names.slice(split)}</th>
            {columns.map(col => <th scope="col" key={col}>{col}</th>)}
          </tr>
        </thead>
        <tbody>
          {grayCodes(split).map(row => (
            <tr key={row}>
              <th scope="row">{row}</th>
              {columns.map(col => {
                const n = parseInt(row + col, 2);
                const active = minterms.includes(n);
                return (
                  <td key={col}>
                    <button type="button" aria-label={`${n}번 칸, ${names} 입력 ${row + col}`}
                      aria-pressed={active} className={toggle + ' w-full py-1'}
                      onClick={() => onToggle(n)}
                      onKeyDown={event => {
                        if (event.key === ' ' || event.key === 'Enter') {
                          event.preventDefault();
                          if (!event.repeat) onToggle(n);
                        }
                      }}>
                      <span className="block text-[0.82em]">{n}번</span>
                      <strong className="block text-[1.2em]">{Number(active)}</strong>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LogicCircuitPreset(props: LabRuntimeProps) {
  const [params, setParams] = useState(() => parseParams(props.initialParams));
  const { variables, minterms, input } = params;
  const names = [...'ABCD'].slice(0, variables);
  const bits = binary(input, variables);
  const original = minterms.map(n => {
    const row = binary(n, variables);
    return names.map((name, i) => row[i] === '1' ? name : name + "'").join('');
  }).join(' + ') || '0';
  const { expression, groups } = simplifyKMap(minterms, variables);
  const before = gateCount(original);
  const after = gateCount(expression);
  const table = truthTable(expression, variables);
  const outputs = table.ok ? table.value.outputs : [];
  const matches = outputs.filter((out, row) => out === Number(minterms.includes(row))).length;

  const { onPlaybackChange } = props;
  useEffect(() => { onPlaybackChange?.(null); }, [onPlaybackChange]);
  useReport(props, params, {
    presetLabel: '논리식 간략화와 게이트 회로',
    params: [
      { label: '변수 수', value: String(variables) },
      { label: '선택한 칸', value: minterms.join(', ') || '없음' },
      { label: '회로 입력', value: bits },
    ],
    metrics: [
      { label: '간략화 식', value: expression },
      { label: '간략화 전 게이트 수', value: String(before) },
      { label: '간략화 후 게이트 수', value: String(after) },
      { label: '출력이 같은 행', value: `${matches}/${outputs.length}` },
      { label: '회로 출력', value: String(outputs[input]) },
    ],
  });

  function toggleCell(n: number) {
    const next = minterms.includes(n) ? minterms.filter(m => m !== n) : [...minterms, n];
    setParams({ ...params, minterms: next.sort((a, b) => a - b) });
  }

  return (
    <div className={props.presentationMode ? 'space-y-5 text-xl' : 'space-y-4'}>
      <section className={panel} aria-label="카르노 맵으로 간략화하기">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={heading}>카르노 맵</h2>
          <label className="flex items-center gap-2 whitespace-nowrap">변수 수
            <select className={field} value={variables}
              onChange={e => setParams(parseParams({ ...params, variables: Number(e.target.value) }))}>
              {[2, 3, 4].map(n => <option key={n} value={n}>{n}개</option>)}
            </select>
          </label>
        </div>
        <p className="text-[#595959]">칸을 누르면 출력이 0과 1로 바뀝니다. 맨 끝과 처음도 이웃한 칸입니다.</p>
        <KMap params={params} onToggle={toggleCell} />
        <div className="space-y-2 rounded bg-white p-3 break-words">
          <p>원래 식 <code>{original}</code></p>
          <ul className="text-[#595959]">
            {groups.map((group, i) => (
              <li key={i}>묶음 {i + 1} · {group.join(', ')}번 → <code>{expression.split(' + ')[i]}</code></li>
            ))}
          </ul>
          <div aria-live="polite">
            <strong className="text-[1.1em] text-[#1a4be0]">간략화 식 {expression}</strong>
            <p>게이트 수 · 간략화 전 {before}개 → 간략화 후 {after}개</p>
          </div>
        </div>
        <p className="text-[#595959]">′는 NOT, 붙여 쓴 변수 사이는 AND, +는 OR입니다. AND와 OR는 두 입력씩 연결해 세고, NOT은 나타날 때마다 셉니다.</p>
      </section>

      <section className={panel} aria-label="게이트 회로 실험">
        <h2 className={heading}>게이트 회로</h2>
        <div className="flex flex-wrap items-center gap-2">
          {names.map((name, i) => (
            <button type="button" className={toggle} key={name}
              aria-label={`입력 ${name}`} aria-pressed={bits[i] === '1'}
              onClick={() => setParams({ ...params, input: input ^ (1 << (variables - 1 - i)) })}>
              {name} = {bits[i]}
            </button>
          ))}
          <strong aria-live="polite">→ 출력 {outputs[input]}</strong>
        </div>
        <GateCircuit expression={expression} input={bits} />
        <p className="text-[#595959]">실선은 1, 점선은 0입니다. 입력을 바꾸고 진리표에서 같은 입력을 찾아보세요.</p>
      </section>

      <section className={panel} aria-label="진리표 비교">
        <h2 className={heading}>진리표</h2>
        <p>입력 {outputs.length}개 중 {matches}개에서 간략화 전후의 출력이 같습니다.</p>
        <div className="overflow-x-auto">
          <table className="w-full bg-white text-center tabular-nums">
            <caption className="sr-only">간략화 전후 진리표</caption>
            <thead>
              <tr>
                {['번호', ...names, '간략화 전', '간략화 후'].map(label =>
                  <th className="p-2 whitespace-nowrap" key={label} scope="col">{label}</th>,
                )}
              </tr>
            </thead>
            <tbody>
              {outputs.map((out, row) => (
                <tr key={row} className="border-t border-[var(--p-line)] aria-[current=true]:bg-[#e9edf7] aria-[current=true]:font-bold"
                  aria-current={input === row}>
                  <th scope="row" className="py-1">{input === row && '▶ '}{row}</th>
                  {[...binary(row, variables)].map((bit, i) => <td key={i}>{bit}</td>)}
                  <td>{Number(minterms.includes(row))}</td>
                  <td>{out}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
