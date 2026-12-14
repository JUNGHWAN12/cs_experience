import { describe, expect, it } from 'vitest';
import {
  createScenario, login, prompt, runCommand, setPassword, SUPPORTED_COMMANDS,
  type TerminalState,
} from '../../src/labs/linux-terminal-lab/engine';

function run(state: TerminalState, ...commands: string[]) {
  return commands.reduce((current, line) => {
    const result = runCommand(current, line);
    expect(result.error, line).toBeUndefined();
    return result.state;
  }, state);
}

function student() {
  return login(createScenario('file-basics'), 'student', 'lab123').state;
}

describe('로그인과 가상 파일', () => {
  it('로그인과 파일 실습의 기본 흐름을 재현한다', () => {
    let s = createScenario('file-basics');
    expect(runCommand(s, 'ls').error).toBeDefined();
    expect(login(s, 'student', 'wrong').ok).toBe(false);
    s = login(s, 'student', 'lab123').state;
    expect(runCommand(s, 'pwd').output).toEqual(['/home/student']);
    s = runCommand(s, 'mkdir work').state;
    s = runCommand(s, 'cp notes.txt work/').state;
    expect(runCommand(s, 'ls work').output).toEqual(['notes.txt']);
    expect(runCommand(s, 'rmdir work').error).toMatch('비어 있지 않습니다');
    expect(runCommand(s, 'cd /nope').error).toMatch('없는 디렉터리');
    const root = runCommand(runCommand(s, 'cd /').state, 'cd ..').state;
    expect(runCommand(root, 'pwd').output).toEqual(['/']);
    const rmResult = runCommand(s, 'rm notes.txt');
    expect(runCommand(rmResult.state, 'ls').output).not.toContain('notes.txt');
    expect(rmResult.output.join(' ')).toMatch('휴지통');
    expect(runCommand(s, 'sudo reboot').error).toMatch('지원하지 않는 명령어');
  });

  it('상대·절대 경로와 홈을 섞어도 일관되게 해석한다', () => {
    const s = run(student(), 'cd /home//student/./docs', 'touch ../.memo', 'cp ~/notes.txt ./copy',
      'mv copy ../docs/renamed', 'cd ..');
    expect(prompt(s)).toBe('student@lab:~$');
    expect(runCommand(s, 'ls').output).toEqual(['docs', 'notes.txt']);
    expect(runCommand(s, 'ls -a').output).toEqual(['.', '..', '.memo', 'docs', 'notes.txt']);
    expect(runCommand(s, 'cat docs/renamed').output).toEqual(runCommand(s, 'cat notes.txt').output);
    expect(runCommand(s, 'cd /nope').error).toBe('cd: 없는 디렉터리입니다: /nope');
    expect(runCommand(s, 'rmdir docs').error).toBe('rmdir: 디렉터리가 비어 있지 않습니다: docs');
    expect(runCommand(run(s, 'cd /', 'cd ~'), 'pwd').output).toEqual(['/home/student']);
    expect(runCommand(s, 'cd notes.txt').error).toBeDefined();
    expect(runCommand(s, 'touch missing/file').error).toBeDefined();
  });

  it('디렉터리를 통째로 이동하고 재귀 삭제하되 이전 상태는 남긴다', () => {
    const original = run(student(), 'mkdir docs/sub', 'touch docs/sub/a', 'mkdir empty', 'rmdir empty');
    const moved = run(original, 'mv docs work');
    expect(runCommand(moved, 'ls work/sub').output).toEqual(['a']);
    expect(runCommand(moved, 'mv work work/sub').error).toBeDefined();
    expect(runCommand(moved, 'rm work').error).toBeDefined();
    const deleted = runCommand(moved, 'rm -r work');
    expect(deleted.output.join(' ')).toContain('휴지통');
    expect(runCommand(deleted.state, 'ls').output).toEqual(['notes.txt']);
    expect(runCommand(deleted.state, 'rm notes.txt').output.join(' ')).not.toContain('휴지통');
    expect(runCommand(original, 'ls docs/sub').output).toEqual(['a']);
  });

  it('지원 목록을 시나리오에 맞춰 제한하고 잘못된 인수를 거부한다', () => {
    const s = student();
    const u = createScenario('users-permissions');
    expect(runCommand(s, 'help').output.join(' ')).not.toContain('passwd');
    for (const name of SUPPORTED_COMMANDS) expect(runCommand(u, 'help').output.join(' ')).toContain(name);
    expect(runCommand(s, 'sudo reboot').error).toBe(
      '이 실습에서 지원하지 않는 명령어입니다: sudo. help로 사용할 수 있는 명령을 확인하세요.',
    );
    for (const line of ['useradd kim', 'ls -z', 'cp', 'cat docs', 'mkdir docs', 'rm -r /', 'mv notes.txt nope/']) {
      expect(runCommand(s, line).error, line).toBeDefined();
    }
    expect(runCommand(s, 'whoami').output).toEqual(['student']);
    expect(runCommand(s, 'clear').output).toEqual([]);
  });
});

describe('사용자와 권한', () => {
  it('암호 값은 버리고 변경한 권한을 다음 명령에 반영한다', () => {
    let u = createScenario('users-permissions');
    u = runCommand(u, 'useradd kim').state;
    u = runCommand(u, 'passwd kim').state;
    expect(u.pendingPassword).toEqual({ user: 'kim' });
    expect(setPassword(u, '').error).toBeDefined();
    expect(runCommand(u, 'whoami').error).toBeDefined();
    u = setPassword(u, 'S3cret!').state;
    expect(u.pendingPassword).toBeUndefined();
    expect(u.users.kim.passwordSet).toBe(true);
    expect(JSON.stringify(u)).not.toContain('S3cret!');
    const chmodResult = runCommand(u, 'chmod 600 /home/student/report.txt');
    expect(chmodResult.error).toBeUndefined();
    u = chmodResult.state;
    expect(runCommand(u, 'ls -l /home/student').output[0]).toMatch(/^-rw------- .* student .* report\.txt$/);
    u = runCommand(u, 'su kim').state;
    expect(runCommand(u, 'cat /home/student/report.txt').error).toMatch('권한이 없습니다');
  });

  it('그룹에 추가하면 그룹 비트를 따르고 기호로 실행 권한을 바꾼다', () => {
    const s = run(createScenario('users-permissions'), 'cd /home/student', 'useradd kim',
      'groupadd class', 'chown student:class report.txt', 'chmod 640 report.txt', 'chmod u+x report.txt');
    expect(runCommand(s, 'ls -l').output).toEqual([expect.stringMatching(/^-rwxr----- student class \d+ report\.txt$/)]);
    expect(runCommand(run(s, 'su kim'), 'cat report.txt').error).toContain('권한이 없습니다');
    const member = run(s, 'usermod -aG class kim', 'su kim');
    expect(runCommand(member, 'cat report.txt').error).toBeUndefined();
    expect(runCommand(member, 'chmod 777 report.txt').error).toContain('권한이 없습니다');
    expect(runCommand(member, 'chown kim report.txt').error).toContain('권한이 없습니다');
    expect(runCommand(run(s, 'chown kim report.txt'), 'ls -l').output[0]).toContain('kim class');
  });

  it('파일의 쓰기 권한과 상위 디렉터리의 생성·삭제 권한을 구별한다', () => {
    const s = run(createScenario('users-permissions'), 'cd /home/student', 'chmod 777 report.txt',
      'chmod 555 .', 'touch root-only', 'rm root-only', 'su student');
    for (const line of ['touch new', 'mkdir tmp', 'rm report.txt', 'mv report.txt new', 'cp report.txt new']) {
      expect(runCommand(s, line).error, line).toContain('권한이 없습니다');
    }
    expect(runCommand(s, 'touch report.txt').error).toBeUndefined();
  });

  it('상위 경로 탐색 권한이 없으면 자식 경로에 접근하지 못한다', () => {
    const s = run(createScenario('users-permissions'), 'useradd kim', 'chmod 700 /home/student', 'su kim');
    for (const line of ['cd /home/student', 'ls /home/student', 'cat /home/student/report.txt']) {
      expect(runCommand(s, line).error).toContain('권한이 없습니다');
    }
  });

  it('잘못된 사용자·그룹과 권한 표기는 상태를 바꾸지 않는다', () => {
    const s = createScenario('users-permissions');
    for (const line of ['chmod 888 .', 'chmod u+z .', 'chown nobody .', 'su unknown', 'passwd unknown',
      'useradd student', 'groupadd root', 'usermod -aG unknown student', 'useradd ../bad']) {
      const result = runCommand(s, line);
      expect(result.error, line).toBeDefined();
      expect(result.state).toEqual(s);
    }
  });
});
