import { useState, type ReactNode } from 'react';
import { FileText, Folder } from 'lucide-react';
import { Activity, Options } from './Activity';
import { createScenario, login, permissionBits, runCommand, type TerminalState } from '../linux-terminal-lab/engine';
import { STUDENT_PASSWORD } from '../linux-terminal-lab/scenarios';

function Console({ command, children }: { command: string; children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-[#102d38] p-4 text-white">
      <p className="mb-3 border-b border-white/30 pb-2 text-sm text-[#bcd7df]">가상 터미널</p>
      <code className="block min-h-12 break-all font-mono text-sm text-[#95efc9]" dir="ltr">{command || '명령을 골라 보세요.'}</code>
      {children}
    </div>
  );
}

function startFiles() {
  return login(createScenario('file-basics'), 'student', STUDENT_PASSWORD).state;
}

export function FileMoves() {
  const [state, setState] = useState(startFiles);
  const [command, setCommand] = useState('');
  const files = Object.entries(state.files)
    .filter(([, data]) => data.kind === 'file')
    .map(([path]) => path.slice(state.cwd.length + 1));
  const copied = files.includes('copy.txt');
  const moved = files.includes('docs/copy.txt');
  function run(cmd: string) {
    setState(runCommand(state, cmd).state);
    setCommand(cmd);
  }
  return (
    <Activity controls={
      <>
        <button type="button" disabled={copied || moved} onClick={() => run('cp notes.txt copy.txt')}>사본 만들기</button>
        <button type="button" disabled={!copied} onClick={() => run('mv copy.txt docs/copy.txt')}>사본 옮기기</button>
        <button type="button" disabled={!command} onClick={() => {setState(startFiles()); setCommand('');}}>처음 폴더로</button>
      </>
    } result={`파일 ${files.length}개 · ${moved ? '사본이 docs 폴더에 있어요.' : copied ? '원본 바로 옆에 사본이 생겼어요.' : '아직 원본만 있어요.'}`}>
      <Console command={command}>
        <div className="flex items-center gap-2"><Folder size={18} aria-hidden />내 폴더</div>
        {files.map(path => (
          <div key={path} className="ml-3 mt-2 flex items-center gap-2 border-l border-white/30 pl-4">
            <FileText size={16} aria-hidden />
            <span className="font-mono text-sm">{path}</span>
          </div>
        ))}
        {!moved && <div className="ml-3 mt-2 flex items-center gap-2 border-l border-white/30 pl-4"><Folder size={16} aria-hidden />docs (비어 있음)</div>}
      </Console>
    </Activity>
  );
}

const permissions = createScenario('users-permissions');
const report = '/home/student/report.txt';

export function FileModes() {
  const [mode, setMode] = useState(644);
  const command = `chmod ${mode} ${report}`;
  const { state } = runCommand(permissions, command);
  const bits = permissionBits(state.files[report].mode);
  const canRead = ['소유자', '그룹', '그 밖의 사용자'].filter((_, index) => bits[index * 3] === 'r');
  return (
    <Activity controls={
      <Options label="보고서 권한" value={mode} onChange={setMode}
        choices={[644, 600, 640].map(value => ({ value, label: value + '으로 변경' }))} />
    } result={canRead.length === 1 ? '소유자만 읽을 수 있어요.' : `읽을 수 있는 사람 · ${canRead.join(', ')}`}>
      <Console command={command}>
        <p className="mb-3 font-mono"><b>{bits}</b> &nbsp; report.txt</p>
        {['소유자', '그룹', '그 밖의 사용자'].map((name, i) => (
          <div key={name} className="flex flex-wrap justify-between gap-2 border-t border-white/20 py-1 text-sm">
            <span>{name}</span><b>{bits[i * 3] === 'r' ? '읽기 가능' : '읽기 불가'}</b>
          </div>
        ))}
      </Console>
    </Activity>
  );
}

interface Attempt {
  state: TerminalState;
  command: string;
  feedback: string;
}

export function PackageInstall() {
  const [attempt, setAttempt] = useState<Attempt>(() => ({
    state: createScenario('admin-tasks'), command: '', feedback: '아직 프로그램이 없어요.',
  }));
  function install(asAdmin: boolean) {
    const command = (asAdmin ? 'sudo ' : '') + 'apt install tree';
    const { state, error } = runCommand(attempt.state, command);
    setAttempt({ state, command, feedback: error ? '설치할 권한이 없어 중단됐어요.' : '설치 완료 · 실행 파일이 생겼어요.' });
  }
  const path = runCommand(attempt.state, 'which tree').output[0];
  return (
    <Activity controls={
      <>
        <button type="button" disabled={!!path} onClick={() => install(false)}>일반 사용자로 설치</button>
        <button type="button" disabled={!attempt.command || !!path} onClick={() => install(true)}>관리자 권한으로 설치</button>
      </>
    } result={attempt.feedback}>
      <Console command={attempt.command}>
        <p className="font-mono text-sm text-[#95efc9]">which tree</p>
        <p className="mt-1 font-mono text-base">{path ?? '실행 파일을 찾을 수 없음'}</p>
      </Console>
      <p className="text-sm">가상 환경에서만 실행해요. 실제 컴퓨터에는 설치되지 않아요.</p>
    </Activity>
  );
}
