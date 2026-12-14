import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { FileText, Folder, Power, Terminal } from 'lucide-react';
import {
  commandsFor, createScenario, login, permissionBits, POWER_OFF_MESSAGE, previewTree, prompt, runCommand, setPassword,
  type ScenarioId, type TerminalState,
} from '../engine';
import { STUDENT_PASSWORD } from '../scenarios';

const inputStyle = 'min-h-[44px] min-w-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-muted)] bg-white px-2 font-mono text-[var(--p-ink)]';
const actionStyle = 'min-h-[44px] min-w-[44px] shrink-0 rounded-[var(--r-btn)] bg-[var(--p-action)] px-3 font-medium text-white hover:underline';

function DirectoryPanel({ state }: { state: TerminalState }) {
  const [selected, setSelected] = useState('');
  const tree = previewTree(state);
  const current = tree.find(item => item.path === selected)
    ?? tree.find(item => item.entry.kind === 'file')
    ?? tree[0];
  const { mode, owner, group } = current?.entry ?? state.files[state.cwd];
  const octal = mode.toString(8).padStart(3, '0');
  const bits = permissionBits(mode);

  return (
    <div className="min-w-0 space-y-4">
      <section aria-label="디렉터리 트리" className="space-y-2">
        <h3 className="font-semibold">디렉터리 트리</h3>
        <p className="font-mono [overflow-wrap:anywhere]">{state.cwd}</p>
        {tree.length ? (
          <ul className="max-h-56 space-y-1 overflow-auto p-1">
            {tree.map(({ label, path, entry, depth }) => {
              const folder = entry.kind === 'directory';
              const Icon = folder ? Folder : FileText;
              return (
                <li key={path} style={{ paddingLeft: `${Math.min(depth, 6) * 0.85}rem` }}>
                  <button
                    type="button"
                    aria-pressed={path === current.path}
                    title={path}
                    onClick={() => setSelected(path)}
                    className="flex min-h-[44px] w-full min-w-[44px] items-center gap-2 rounded-[var(--r-sm)] border border-transparent px-2 text-left font-mono hover:underline aria-pressed:border-[var(--p-accent)] aria-pressed:bg-[var(--p-surface)] aria-pressed:font-bold"
                  >
                    <Icon size={17} aria-hidden="true" className="shrink-0" />
                    <span className="[overflow-wrap:anywhere]">{label}{folder && '/'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-[var(--p-muted)]">표시할 항목이 없습니다.</p>}
      </section>

      <section aria-label="권한 비트 풀이" className="space-y-2 border-t border-[var(--p-line)] pt-3">
        <h3 className="font-semibold">권한 비트 풀이</h3>
        <p className="font-mono [overflow-wrap:anywhere]">{current?.label ?? state.cwd}</p>
        <p className="font-mono font-bold text-[var(--p-accent)]">{bits} ↔ {octal}</p>
        <dl className="grid grid-cols-3 gap-1 text-center">
          {['소유자', '그룹', '기타'].map((label, i) => (
            <div key={label} className="rounded-[var(--r-sm)] bg-[var(--p-surface)] py-2">
              <dt>{label}</dt>
              <dd className="font-mono">{bits.slice(i * 3, i * 3 + 3)}<br />{octal[i]}</dd>
            </div>
          ))}
        </dl>
        <p className="[overflow-wrap:anywhere]">소유자 {owner} · 그룹 {group}</p>
        <p className="text-[var(--p-muted)]">
          읽기(r)는 4, 쓰기(w)는 2, 실행(x)은 1입니다. 각 칸에서 허용한 권한의 값을 더하세요.
        </p>
      </section>
    </div>
  );
}

interface TerminalProps {
  scenarioId: ScenarioId;
  presentationMode: boolean;
}

export default function TerminalPreset({ scenarioId, presentationMode }: TerminalProps) {
  const [state, setState] = useState(() => createScenario(scenarioId));
  const [lines, setLines] = useState<string[]>([]);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const history = useRef<string[]>([]);
  const cursor = useRef(0);
  const pending = state.pendingPassword;
  const poweredOff = state.power === 'off';
  const commandMode = state.loggedIn && !pending;
  const ready = commandMode && !poweredOff;
  const showFiles = state.loggedIn && !poweredOff;

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines]);

  useEffect(() => {
    if (poweredOff) return;
    if (state.loggedIn) input.current?.focus({ preventScroll: true });
    else if (scenarioId === 'admin-tasks') username.current?.focus();
  }, [state.loggedIn, pending, poweredOff, scenarioId]);

  function recall(event: KeyboardEvent<HTMLInputElement>) {
    if (!ready || event.nativeEvent.isComposing) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const delta = event.key === 'ArrowUp' ? -1 : 1;
    cursor.current = Math.max(0, Math.min(history.current.length, cursor.current + delta));
    event.currentTarget.value = history.current[cursor.current] ?? '';
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (poweredOff) return;
    const field = input.current!;
    const value = field.value;
    field.value = '';
    field.focus();

    // Password fields are uncontrolled. Only ordinary commands reach the log and history.
    if (!state.loggedIn) {
      const result = login(state, username.current!.value.trim(), value);
      setState(result.state);
      setLines(previous => [...previous, ...result.output]);
      return;
    }
    if (pending) {
      const result = setPassword(state, value);
      setState(result.state);
      setLines(previous => [...previous, ...(result.error ? [result.error] : result.output)]);
      return;
    }

    const line = value.trim();
    if (!line) return;
    const result = runCommand(state, line);
    setState(result.state);
    // Never echo a possible password mistakenly supplied as an extra argument.
    const display = /^passwd\s+\S+\s+/.test(line) ? 'passwd' : line;
    history.current.push(display);
    cursor.current = history.current.length;
    if (line === 'clear') {
      setLines([]);
      return;
    }
    const output = result.error ? [...result.output, '오류 · ' + result.error] : result.output;
    setLines(previous => [...previous, `${prompt(state)} ${display}`, ...output]);
  }

  return (
    <section
      aria-label="가상 리눅스 터미널"
      className={`no-print @container space-y-3 ${presentationMode ? 'text-lg' : 'text-sm'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Terminal size={20} aria-hidden="true" /> 가상 터미널
        </h2>
        <p className="text-[var(--p-muted)]">실제 파일은 바뀌지 않습니다. 초기화하면 실습 기록이 사라집니다.</p>
      </div>

      {ready && (
        <div role="group" aria-label="사용 가능한 명령" className="space-y-2">
          <p className="text-[var(--p-muted)]">사용 가능한 명령 · 버튼을 누르면 입력란에 명령어가 들어갑니다.</p>
          <div className="flex flex-wrap gap-1">
            {commandsFor(scenarioId).map(command => (
              <button
                key={command}
                type="button"
                className="min-h-[44px] min-w-[44px] rounded-[var(--r-sm)] border border-[var(--p-muted)] px-2 font-mono hover:bg-[var(--p-surface)] hover:underline"
                onClick={() => {
                  input.current!.value = command;
                  input.current!.focus();
                  cursor.current = history.current.length;
                }}
              >
                {command}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={showFiles ? 'grid items-start gap-4 @min-[36rem]:grid-cols-[minmax(0,3fr)_minmax(13rem,2fr)]' : ''}>
        <div className="min-w-0 space-y-3">
          {!state.loggedIn && (
            <p className="rounded-[var(--r-sm)] bg-[var(--p-surface)] p-3">
              사용자 이름 <strong>student</strong>와 실습용 비밀번호 <strong>{STUDENT_PASSWORD}</strong>로 로그인하세요.
            </p>
          )}
          <div
            role="log"
            aria-label="터미널 출력"
            aria-live="polite"
            tabIndex={0}
            ref={log}
            className={`overflow-auto whitespace-pre-wrap rounded-[var(--r-md)] bg-[var(--p-inv-bg)] px-3 py-2 font-mono leading-relaxed text-white [overflow-wrap:anywhere] ${state.loggedIn ? 'h-60' : 'max-h-32 empty:hidden'}`}
          >
            {lines.map((line, index) => <div key={index}>{line}</div>)}
          </div>
          {poweredOff && (
            <p role="status" className="flex items-center gap-2 rounded-[var(--r-sm)] bg-[var(--p-surface)] p-3 font-semibold">
              <Power size={20} className="shrink-0" aria-hidden="true" />
              {POWER_OFF_MESSAGE}
            </p>
          )}
          <form onSubmit={submit} autoComplete="off" className="space-y-2">
            {!state.loggedIn && (
              <label className="block">
                사용자 이름
                <input type="text" ref={username} className={inputStyle} autoCapitalize="none" spellCheck={false} />
              </label>
            )}
            {ready && <p className="font-mono font-bold [overflow-wrap:anywhere]">{prompt(state)}</p>}
            {pending && (
              <p className="[overflow-wrap:anywhere]">{pending.user} 계정의 모의 비밀번호입니다. 실제 비밀번호는 입력하지 마세요.</p>
            )}
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1">
                {commandMode ? '명령어 입력' : pending ? '새 비밀번호' : '실습용 비밀번호'}
                <input
                  key={commandMode ? 'command' : 'password'}
                  ref={input}
                  className={inputStyle}
                  disabled={poweredOff}
                  type={commandMode ? 'text' : 'password'}
                  autoComplete={commandMode ? 'off' : 'new-password'}
                  autoCapitalize="none"
                  spellCheck={false}
                  onKeyDown={recall}
                />
              </label>
              <button type="submit" disabled={poweredOff} className={`${actionStyle} disabled:bg-[var(--p-muted)]`}>
                {commandMode ? '실행' : pending ? '설정' : '로그인'}
              </button>
            </div>
          </form>
          {ready && (
            <p className="text-[var(--p-muted)]">Enter로 실행하고 ↑와 ↓로 이전 명령을 찾으세요. 사용법은 help로 확인할 수 있습니다.</p>
          )}
        </div>
        {showFiles && <DirectoryPanel state={state} />}
      </div>
    </section>
  );
}
