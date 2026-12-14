import { beforeEach, expect, it } from 'vitest';
import {
  commandsFor, createScenario, gzipSize, login, MOCK_PACKAGES, runCommand, type TerminalState,
} from '../../src/labs/linux-terminal-lab/engine';

let s: TerminalState;

beforeEach(() => {
  s = createScenario('admin-tasks');
});

function run(line: string) {
  const result = runCommand(s, line);
  s = result.state;
  return result;
}

it('학생으로 로그인해 묶기부터 검색, 설치, 재부팅, 종료까지 실습한다', () => {
  expect(s).toMatchObject({ user: 'student', cwd: '/home/student', loggedIn: true, power: 'on' });
  expect(run('tar -cvf photos.tar photos').output).toEqual(['photos/', 'photos/a.png', 'photos/b.png']);
  expect(run('tar -tvf photos.tar').output.join('\n')).toMatch('photos/a.png');
  const before = s.files['/home/student/report.txt'];
  run('gzip report.txt');
  expect(s.files['/home/student/report.txt']).toBeUndefined();
  expect(run('ls -l report.txt.gz').output[0]).toMatch(new RegExp(` ${gzipSize(new TextEncoder().encode((before as { content: string }).content).length)} report\\.txt\\.gz$`));
  run('gunzip report.txt.gz');
  expect(s.files['/home/student/report.txt']).toEqual(before);
  expect(run("find /home/student -name '*.png'").output).toEqual(['/home/student/photos/a.png', '/home/student/photos/b.png']);
  expect(run('which ls').output).toEqual(['/usr/bin/ls']);
  expect(run('which tree').output).toEqual([]);
  const denied = run('apt install tree');
  expect(denied.error).toMatch('sudo');
  expect(s.installed).toEqual([]);
  expect(run('sudo apt install tree').error).toBeUndefined();
  expect(run('which tree').output).toEqual(['/usr/bin/tree']);
  expect(run('sudo apt install vim').error).toBeDefined();   // 목록 밖 패키지
  expect(run('reboot').error).toMatch('sudo');
  run('sudo reboot');
  expect(s.loggedIn).toBe(false);
  expect(s.files['/home/student/photos.tar']).toBeDefined();  // 파일 유지
  s = login(s, 'student', 'lab123').state;
  run('sudo shutdown -h now');
  expect(s.power).toBe('off');
  expect(run('ls').error).toBeDefined();
  expect(runCommand(createScenario('file-basics'), 'tar -tvf x').error).toMatch('지원하지 않는 명령어');
});

it('여러 경로를 묶고 압축한 뒤 원본을 지워도 지정한 디렉터리에 복원한다', () => {
  const original = s.files['/home/student/photos/a.png'];
  const size = (path: string) => Number(run('ls -l ' + path).output[0].split(' ')[3]);
  const bytes = size('photos/a.png') + size('photos/b.png') + size('report.txt');
  expect(run('tar -cvf work.tar photos report.txt').error).toBeUndefined();
  expect(size('work.tar')).toBe(bytes);
  expect(run('gzip work.tar').error).toBeUndefined();
  expect(size('work.tar.gz')).toBe(Math.ceil(bytes / 2) + 20);
  run('rm -r photos');
  run('gunzip work.tar.gz');
  run('mkdir copy');
  expect(run('tar -xvf work.tar -C copy').output).toEqual(['photos/', 'photos/a.png', 'photos/b.png', 'report.txt']);
  expect(s.files['/home/student/copy/photos/a.png']).toEqual(original);
  expect(run('tar -xvf work.tar').error).toBeUndefined();
  expect(s.files['/home/student/photos/a.png']).toEqual(original);
});

it('잘못된 묶기·압축·풀기 요청으로 파일을 바꾸지 않는다', () => {
  expect(run('tar -cvf x.tar photos').error).toBeUndefined();
  expect(run('touch notes.txt.gz').error).toBeUndefined();
  const before = s;
  for (const line of ['tar -cvf x.tar photos missing', 'tar -tvf report.txt', 'tar -xvf x.tar -C missing',
    'tar -xvf x.tar -C /root', 'gzip photos', 'gzip notes.txt', 'gunzip notes.txt.gz']) {
    expect(run(line).error, line).toBeDefined();
    expect(s).toEqual(before);
  }
});

it('파일 이름에서 *와 ?만 와일드카드로 해석하고 경로 순서대로 출력한다', () => {
  run('touch photos/ab.png');
  run('touch photos/aXpng');
  expect(run("find . -name '?.png'").output).toEqual(['/home/student/photos/a.png', '/home/student/photos/b.png']);
  expect(run('find photos -name a*.png').output).toEqual(['/home/student/photos/a.png', '/home/student/photos/ab.png']);
  expect(run('find . -name [ab].png').output).toEqual([]);
});

it('관리자 명령은 sudo가 없으면 상태를 그대로 두고 권한 오류를 반환한다', () => {
  const before = s;
  for (const line of ['apt install tree', 'apt remove htop', 'reboot', 'shutdown -h now', 'shutdown -r now', 'poweroff']) {
    expect(run(line).error).toBe('권한이 없습니다. 관리자 권한이 필요하면 명령 앞에 sudo를 붙이세요.');
    expect(s).toEqual(before);
  }
  const notice = '실습에서는 sudo 비밀번호를 묻지 않습니다';
  expect(run('sudo whoami').output.join(' ')).toContain(notice);
  expect(run('sudo whoami').output).toEqual(['root']);
  expect(run('whoami').output).toEqual(['student']);
  expect(run('sudo useradd kim').error).toMatch('지원하지 않는 명령어');
});

it('첫 sudo 명령이 실패해도 비밀번호 안내는 한 번만 표시하고 학생 권한으로 돌아온다', () => {
  const first = run('sudo apt install vim');
  expect(first.error).toBeDefined();
  expect(first.output.join(' ')).toContain('실습에서는 sudo 비밀번호를 묻지 않습니다');
  expect(s.installed).toEqual([]);
  expect(run('sudo whoami').output).toEqual(['root']);
  expect(run('whoami').output).toEqual(['student']);
});

it('설치와 제거에 따라 실행 파일과 which 결과, 실행 가능 여부를 함께 갱신한다', () => {
  expect(MOCK_PACKAGES).toEqual(['tree', 'htop']);
  for (const pkg of MOCK_PACKAGES) {
    expect(run('which ' + pkg).error).toBeDefined();
    expect(run(pkg).error).toBeDefined();
    expect(run('sudo apt install ' + pkg).output.join(' ')).toContain(pkg);
    expect(s.files['/usr/bin/' + pkg]).toBeDefined();
    expect(s.installed).toContain(pkg);
    expect(run(pkg).output.join(' ')).toContain(pkg === 'tree' ? 'a.png' : '모의 실습에서는 화면을 열지 않습니다');
    expect(run('sudo apt remove ' + pkg).error).toBeUndefined();
    expect(s.files['/usr/bin/' + pkg]).toBeUndefined();
    expect(s.installed).toEqual([]);
    expect(run('which ' + pkg).error).toBeDefined();
    expect(run(pkg).error).toBeDefined();
  }
});

it('로그아웃과 재부팅 후에는 재로그인하고 전원이 꺼지면 모든 입력을 거부한다', () => {
  for (const line of ['logout', 'exit', 'sudo reboot', 'sudo shutdown -r now']) {
    const result = run(line);
    if (line.startsWith('sudo')) expect(result.output.join(' ')).toContain('시스템을 다시 시작했습니다');
    expect(s.loggedIn).toBe(false);
    expect(run('ls').error).toBeDefined();
    s = login(s, 'student', 'lab123').state;
    expect(s.loggedIn).toBe(true);
  }
  run('sudo poweroff');
  expect(s.power).toBe('off');
  const off = s;
  for (const line of ['', 'ls', 'sudo reboot', 'touch file']) {
    expect(run(line).error).toBeDefined();
    expect(s).toEqual(off);
  }
  expect(login(s, 'student', 'lab123').ok).toBe(false);
});

it('관리 작업 명령은 관리자 작업 시나리오에서만 제공한다', () => {
  s = createScenario('file-basics');
  expect(run('unknown').error).toBe('먼저 로그인하세요.');
  const extra = ['tar', 'gzip', 'gunzip', 'find', 'which', 'sudo', 'apt', 'logout', 'exit', 'reboot', 'shutdown', 'poweroff', 'tree', 'htop'];
  expect(commandsFor('admin-tasks')).toEqual([...commandsFor('file-basics'), ...extra]);
  for (const state of [login(s, 'student', 'lab123').state, createScenario('users-permissions')]) {
    s = state;
    for (const name of extra) expect(run(name).error).toContain('지원하지 않는 명령어');
  }
});
