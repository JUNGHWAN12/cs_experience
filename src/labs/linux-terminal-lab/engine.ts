import { directory, initialState, STUDENT_PASSWORD } from './scenarios';

export type ScenarioId = 'file-basics' | 'users-permissions' | 'admin-tasks';
type ArchiveItem = { readonly path: string; readonly entry: Entry };
type PackedData =
  | { readonly format: 'tar'; readonly size: number; readonly items: readonly ArchiveItem[] }
  | { readonly format: 'gzip'; readonly size: number; readonly original: Entry };

export type Entry = Readonly<{
  owner: string;
  group: string;
  mode: number;
} & ({ kind: 'file'; content: string; packed?: PackedData } | { kind: 'directory' })>;

interface User {
  readonly groups: readonly string[];
  readonly passwordSet: boolean;
}

export interface TerminalState {
  readonly scenarioId: ScenarioId;
  readonly files: Readonly<Record<string, Entry>>;
  readonly users: Readonly<Record<string, User>>;
  readonly groups: readonly string[];
  readonly user: string;
  readonly cwd: string;
  readonly loggedIn: boolean;
  readonly power: 'on' | 'off';
  readonly installed: readonly string[];
  readonly sudoNoticeShown: boolean;
  readonly rmNoticeShown: boolean;
  readonly pendingPassword?: { readonly user: string };
}

interface Result {
  state: TerminalState;
  output: string[];
  error?: string;
}

const basicCommands = [
  'help', 'pwd', 'ls', 'cd', 'mkdir', 'rmdir', 'touch', 'cat', 'cp', 'mv', 'rm', 'whoami', 'clear',
];
export const SUPPORTED_COMMANDS: readonly string[] = [
  ...basicCommands, 'useradd', 'passwd', 'groupadd', 'usermod', 'chmod', 'chown', 'su',
];
const adminOnly = [
  'tar', 'gzip', 'gunzip', 'find', 'which', 'sudo', 'apt', 'logout', 'exit',
  'reboot', 'shutdown', 'poweroff', 'tree', 'htop',
];
const adminCommands = [...basicCommands, ...adminOnly];
export const MOCK_PACKAGES: readonly string[] = ['tree', 'htop'];
export const POWER_OFF_MESSAGE = '시스템이 종료되었습니다. 초기화하면 다시 시작합니다.';

export function gzipSize(bytes: number): number {
  return Math.ceil(bytes / 2) + 20;
}

export function commandsFor(id: ScenarioId): readonly string[] {
  if (id === 'admin-tasks') return adminCommands;
  return id === 'file-basics' ? basicCommands : SUPPORTED_COMMANDS;
}

export function createScenario(id: ScenarioId): TerminalState {
  return initialState(id);
}

export function login(state: TerminalState, user: string, password: string) {
  if (state.power === 'off') return { state, ok: false, output: [POWER_OFF_MESSAGE] };
  if (state.loggedIn || user !== 'student' || password !== STUDENT_PASSWORD) {
    return { state, ok: false, output: ['사용자 이름과 실습용 비밀번호를 확인하세요.'] };
  }
  const cwd = state.files[home(user)]?.kind === 'directory' ? home(user) : '/';
  return { state: { ...state, loggedIn: true, cwd }, ok: true, output: ['student로 로그인했습니다.'] };
}

function failure(state: TerminalState, error: string): Result {
  return { state, error, output: [] };
}

export function setPassword(state: TerminalState, value: string): Result {
  if (!state.pendingPassword) return failure(state, '먼저 passwd 명령을 입력하세요.');
  if (!value) return failure(state, '빈 비밀번호는 사용할 수 없습니다.');
  const { pendingPassword: { user }, ...rest } = state;
  const users = { ...state.users, [user]: { ...state.users[user], passwordSet: true } };
  return { state: { ...rest, users }, output: ['비밀번호 설정을 마쳤습니다. 입력값은 저장하지 않습니다.'] };
}

function home(user: string) {
  return user === 'root' ? '/root' : `/home/${user}`;
}

export function prompt(state: TerminalState): string {
  const { user, cwd } = state;
  const base = home(user);
  const label = cwd === base || cwd.startsWith(base + '/') ? '~' + cwd.slice(base.length) : cwd;
  return `${user}@lab:${label}${user === 'root' ? '#' : '$'}`;
}

function parent(path: string) {
  return path.slice(0, path.lastIndexOf('/')) || '/';
}

function name(path: string) {
  return path.slice(path.lastIndexOf('/') + 1);
}

function child(path: string, part: string) {
  return path === '/' ? '/' + part : path + '/' + part;
}

function allowed(state: TerminalState, entry: Entry, mask: number) {
  if (state.user === 'root') return true;
  const shift = state.user === entry.owner ? 6
    : state.users[state.user].groups.includes(entry.group) ? 3 : 0;
  return ((entry.mode >> shift) & mask) === mask;
}

class CommandError extends Error {}

function check(condition: unknown, message = '권한이 없습니다'): asserts condition {
  if (!condition) throw new CommandError(message);
}

// Resolve each component before moving on, so ".." cannot bypass an inaccessible parent.
function resolve(state: TerminalState, input: string, command: string) {
  const expanded = input === '~' || input.startsWith('~/') ? home(state.user) + input.slice(1) : input;
  let path = expanded.startsWith('/') ? '/' : state.cwd;
  for (const part of expanded.split('/')) {
    if (!part) continue;
    const entry = state.files[path];
    check(entry?.kind === 'directory', `${command}: 없는 디렉터리입니다: ${input}`);
    check(allowed(state, entry, 1));
    if (part !== '.') path = part === '..' ? parent(path) : child(path, part);
  }
  if (input.endsWith('/') && command !== 'mkdir') {
    check(state.files[path]?.kind === 'directory', `${command}: 없는 디렉터리입니다: ${input}`);
  }
  return path;
}

export function permissionBits(mode: number) {
  return [...'rwxrwxrwx'].map((letter, i) => (mode & (1 << (8 - i))) ? letter : '-').join('');
}

function fileSize(entry: Entry): number {
  if (entry.kind === 'directory') return 0;
  return entry.packed?.size ?? new TextEncoder().encode(entry.content).length;
}

function longListing(entry: Entry, label: string) {
  const type = entry.kind === 'directory' ? 'd' : '-';
  const size = fileSize(entry);
  return `${type}${permissionBits(entry.mode)} ${entry.owner} ${entry.group} ${size} ${label}`;
}

function children(state: TerminalState, path: string) {
  return Object.keys(state.files).filter(p => p !== '/' && parent(p) === path).sort();
}

export function previewTree(state: TerminalState) {
  const { files, cwd } = state;
  if (!state.loggedIn || !allowed(state, files[cwd], 5)) return [];
  const prefix = child(cwd, '');
  return Object.keys(files).sort().filter(path => {
    if (path === cwd || !path.startsWith(prefix)) return false;
    for (let p = parent(path); p !== cwd; p = parent(p)) {
      if (!allowed(state, files[p], 5)) return false;
    }
    return true;
  }).map(path => ({ path, label: name(path), entry: files[path], depth: path.slice(prefix.length).split('/').length - 1 }));
}

function parseMode(mode: string, previous: number) {
  if (/^[0-7]{3}$/.test(mode)) return parseInt(mode, 8);
  const match = /^([ugoa]*)([+=-])([rwx]+)$/.exec(mode);
  check(match, '권한을 644 또는 u+x처럼 입력하세요.');
  const [, who, op, letters] = match;
  let result = previous;
  const bits = (letters.includes('r') ? 4 : 0) | (letters.includes('w') ? 2 : 0) | (letters.includes('x') ? 1 : 0);
  for (const [i, role] of [...'ugo'].entries()) {
    if (who && !who.includes('a') && !who.includes(role)) continue;
    const shift = 6 - i * 3;
    if (op === '=') result &= ~(7 << shift);
    if (op === '-') result &= ~(bits << shift);
    else result |= bits << shift;
  }
  return result;
}

function list(state: TerminalState, args: string[]) {
  const flags = args.filter(arg => arg.startsWith('-'));
  const paths = args.filter(arg => !arg.startsWith('-'));
  check(paths.length <= 1 && flags.every(flag => /^-[la]+$/.test(flag)), '사용법: ls [-l] [-a] [경로]');
  const path = resolve(state, paths[0] ?? '.', 'ls');
  const entry = state.files[path];
  check(entry, 'ls: 없는 경로입니다: ' + paths[0]);
  const options = flags.join('');
  const format = (p: string, label = name(p)) => options.includes('l') ? longListing(state.files[p], label) : label;
  if (entry.kind === 'file') return [format(path)];
  check(allowed(state, entry, options.includes('l') ? 5 : 4));
  const all = options.includes('a');
  const rows = all ? [format(path, '.'), format(parent(path), '..')] : [];
  for (const p of children(state, path)) {
    if (all || !name(p).startsWith('.')) rows.push(format(p));
  }
  return rows;
}

function transfer(state: TerminalState, command: string, from: string, to: string): TerminalState {
  const { files, cwd, user } = state;
  const src = resolve(state, from, command);
  const entry = files[src];
  check(entry, `${command}: 없는 경로입니다: ${from}`);
  let dest = resolve(state, to, command);
  if (files[dest]?.kind === 'directory') {
    check(allowed(state, files[dest], 1));
    dest = child(dest, name(src));
  }
  check(src !== '/' && dest !== src && !dest.startsWith(src + '/'), '복사하거나 옮길 경로를 확인하세요.');
  const target = files[dest];
  check(target?.kind !== 'directory', '같은 이름의 디렉터리가 있습니다.');
  if (command === 'cp') {
    check(entry.kind === 'file', 'cp: 파일을 지정하세요.');
    check(allowed(state, entry, 4));
    check(target ? allowed(state, target, 2) : allowed(state, files[parent(dest)], 3));
    const copy = target
      ? { ...entry, owner: target.owner, group: target.group, mode: target.mode }
      : { ...entry, owner: user, group: user };
    return { ...state, files: { ...files, [dest]: copy } };
  }

  check(!target || entry.kind === 'file', '디렉터리를 파일 위로 옮길 수 없습니다.');
  check(allowed(state, files[parent(src)], 3) && allowed(state, files[parent(dest)], 3));
  const moved = { ...files };
  for (const p of Object.keys(files)) {
    if (p === src || p.startsWith(src + '/')) {
      moved[dest + p.slice(src.length)] = files[p];
      delete moved[p];
    }
  }
  const nextCwd = cwd === src || cwd.startsWith(src + '/') ? dest + cwd.slice(src.length) : cwd;
  return { ...state, files: moved, cwd: nextCwd };
}

function remove(state: TerminalState, command: string, input: string, recursive: boolean): Result {
  const path = resolve(state, input, command);
  const entry = state.files[path];
  check(entry, `${command}: 없는 경로입니다: ${input}`);
  check(path !== '/' && state.cwd !== path && !state.cwd.startsWith(path + '/'), '현재 경로나 상위 디렉터리는 지울 수 없습니다.');
  check(allowed(state, state.files[parent(path)], 3));
  if (command === 'rmdir') {
    check(entry.kind === 'directory', 'rmdir: 디렉터리가 아닙니다: ' + input);
    check(!children(state, path).length, 'rmdir: 디렉터리가 비어 있지 않습니다: ' + input);
  } else {
    check(entry.kind === 'file' || recursive, 'rm: 디렉터리를 지우려면 -r 옵션을 쓰세요.');
  }
  const files = { ...state.files };
  for (const p of Object.keys(files)) {
    if (p !== path && !p.startsWith(path + '/')) continue;
    if (p !== path) check(allowed(state, state.files[parent(p)], 7));
    delete files[p];
  }
  const notice = command === 'rm' && !state.rmNoticeShown;
  return {
    state: { ...state, files, rmNoticeShown: state.rmNoticeShown || notice },
    output: notice ? ['리눅스의 rm은 휴지통 없이 바로 삭제합니다.'] : [],
  };
}

function archive(state: TerminalState, args: string[]): Result {
  const [flag, file, ...paths] = args;
  const usage = '사용법: tar -cvf 이름.tar 경로... | tar -tvf 파일 | tar -xvf 파일 [-C 디렉터리]';
  check(file, usage);
  const path = resolve(state, file, 'tar');
  const target = state.files[path];
  const files = { ...state.files };
  const labels = (items: readonly ArchiveItem[]) =>
    items.map(item => item.path + (item.entry.kind === 'directory' ? '/' : ''));

  if (flag === '-cvf') {
    check(file.endsWith('.tar') && paths.length > 0, usage);
    check(!target || target.kind === 'file', 'tar: 묶음 파일 이름을 확인하세요.');
    check(target ? allowed(state, target, 2) : allowed(state, files[parent(path)], 3));
    const items: ArchiveItem[] = [];
    const sorted = Object.keys(files).sort();
    const prefix = child(state.cwd, '');
    for (const input of paths) {
      const source = resolve(state, input, 'tar');
      check(files[source] && source !== path, 'tar: 묶을 경로를 확인하세요: ' + input);
      // Store only normalized relative names so extraction cannot escape its destination.
      const offset = source === state.cwd || source.startsWith(prefix) ? prefix.length : 1;
      const descendants = child(source, '');
      for (const key of sorted) {
        if (key === path || (key !== source && !key.startsWith(descendants))) continue;
        const entry = files[key];
        check(allowed(state, entry, entry.kind === 'directory' ? 5 : 4));
        const relative = key.slice(offset);
        if (relative) items.push({ path: relative, entry });
      }
    }
    const size = items.reduce((sum, item) => sum + fileSize(item.entry), 0);
    files[path] = {
      kind: 'file', content: '', owner: target?.owner ?? state.user, group: target?.group ?? state.user,
      mode: target?.mode ?? 0o644, packed: { format: 'tar', size, items },
    };
    return { state: { ...state, files }, output: labels(items) };
  }

  check(flag === '-tvf' || flag === '-xvf', usage);
  check(target?.kind === 'file' && target.packed?.format === 'tar', 'tar: 묶음 파일을 확인하세요.');
  check(allowed(state, target, 4));
  const { items } = target.packed;
  if (flag === '-tvf') {
    check(paths.length === 0, usage);
    return { state, output: labels(items) };
  }
  check(!paths.length || (paths.length === 2 && paths[0] === '-C'), usage);
  const destination = resolve(state, paths[1] ?? '.', 'tar');
  check(files[destination]?.kind === 'directory', 'tar: 풀어 놓을 디렉터리를 확인하세요.');
  for (const item of items) {
    const parts = item.path.split('/');
    let dir = destination;
    for (const part of parts.slice(0, -1)) {
      const next = child(dir, part);
      if (!files[next]) {
        check(allowed(state, files[dir], 3));
        files[next] = directory(state.user);
      }
      check(files[next].kind === 'directory' && allowed(state, files[dir], 1));
      dir = next;
    }
    const dest = child(dir, name(item.path));
    const previous = files[dest];
    check(!previous || previous.kind === item.entry.kind, 'tar: 같은 이름의 파일이나 디렉터리가 있습니다.');
    check(allowed(state, files[dir], 3));
    if (previous?.kind === 'directory') continue;
    check(!previous || allowed(state, previous, 2));
    files[dest] = state.user === 'root' ? item.entry : { ...item.entry, owner: state.user, group: state.user };
  }
  return { state: { ...state, files }, output: labels(items) };
}

function compress(state: TerminalState, command: string, input: string): Result {
  const path = resolve(state, input, command);
  const entry = state.files[path];
  check(entry?.kind === 'file', command + ': 파일을 지정하세요.');
  check(allowed(state, entry, 4) && allowed(state, state.files[parent(path)], 3));
  const gzip = command === 'gzip';
  const dest = gzip ? path + '.gz' : path.slice(0, -3);
  const files = { ...state.files };
  if (gzip) {
    check(!path.endsWith('.gz'), 'gzip: 이미 압축된 파일입니다.');
    files[dest] = {
      ...entry, content: '', packed: { format: 'gzip', size: gzipSize(fileSize(entry)), original: entry },
    };
  } else {
    check(path.endsWith('.gz') && !['', '.', '..'].includes(name(dest)) && entry.packed?.format === 'gzip',
      'gunzip: 압축 파일을 확인하세요.');
    files[dest] = entry.packed.original;
  }
  check(!state.files[dest], command + ': 같은 이름의 파일이 있습니다.');
  delete files[path];
  return { state: { ...state, files }, output: [] };
}

// Only * and ? are special. Never evaluate a student's pattern as a regular expression.
function matchesName(value: string, pattern: string) {
  let i = 0, j = 0, star = -1, retry = 0;
  while (i < value.length) {
    if (pattern[j] === '*') {
      star = j++;
      retry = i;
    } else if (pattern[j] === '?' || pattern[j] === value[i]) {
      i++;
      j++;
    } else if (star >= 0) {
      j = star + 1;
      i = ++retry;
    } else return false;
  }
  return /^\**$/.test(pattern.slice(j));
}

function execute(state: TerminalState, command: string, args: string[]): Result {
  const { user, users, files, groups } = state;
  const root = user === 'root';
  const [a, b, c] = args;
  const result = (changes: Partial<TerminalState> = {}, output: string[] = []): Result =>
    ({ state: { ...state, ...changes }, output });
  const usage = (count: number, syntax: string) =>
    check(args.length === count, `사용법: ${command} ${syntax}`);
  const exists = (key: string) => Object.hasOwn(users, key);

  if (['apt', 'reboot', 'shutdown', 'poweroff'].includes(command)) {
    check(root, '권한이 없습니다. 관리자 권한이 필요하면 명령 앞에 sudo를 붙이세요.');
  }
  switch (command) {
    case 'help':
    case 'pwd':
    case 'whoami':
    case 'clear': {
      usage(0, '');
      if (command === 'clear') return result();
      if (command === 'pwd') return result({}, [state.cwd]);
      if (command === 'whoami') return result({}, [user]);
      return result({}, [
        commandsFor(state.scenarioId).join(' '),
        '목록 보기  ls -l · ls -a   |   이동  cd 경로',
        '복사  cp 원본 대상   |   옮기기  mv 원본 대상   |   디렉터리 삭제  rm -r 경로',
        ...(state.scenarioId === 'users-permissions'
          ? ['그룹에 추가  usermod -aG 그룹 사용자', '권한  chmod 640 파일   |   소유자  chown 사용자:그룹 파일']
          : []),
        ...(state.scenarioId === 'admin-tasks' ? [
          '묶기  tar -cvf photos.tar photos   |   목록  tar -tvf photos.tar   |   풀기  tar -xvf photos.tar',
          '압축  gzip report.txt   |   압축 풀기  gunzip report.txt.gz',
          "검색  find . -name '*.png'   |   실행 파일 위치  which tree",
          '모의 패키지  tree, htop   |   설치  sudo apt install tree   |   제거  sudo apt remove tree',
          '로그아웃  logout   |   재부팅  sudo reboot   |   종료  sudo shutdown -h now',
        ] : []),
      ]);
    }
    case 'ls':
      return result({}, list(state, args));
    case 'cd': {
      check(args.length <= 1, '사용법: cd [경로]');
      const cwd = resolve(state, a ?? '~', command);
      check(files[cwd], 'cd: 없는 디렉터리입니다: ' + (a ?? '~'));
      check(files[cwd].kind === 'directory', 'cd: 디렉터리가 아닙니다: ' + a);
      check(allowed(state, files[cwd], 1));
      return result({ cwd });
    }
    case 'mkdir':
    case 'touch': {
      usage(1, '경로');
      const path = resolve(state, a, command);
      if (files[path]) {
        check(command === 'touch', 'mkdir: 이미 있는 경로입니다: ' + a);
        check(allowed(state, files[path], 2));
        return result();
      }
      check(allowed(state, files[parent(path)], 3));
      const entry: Entry = command === 'mkdir' ? directory(user)
        : { kind: 'file', content: '', owner: user, group: user, mode: 0o644 };
      return result({ files: { ...files, [path]: entry } });
    }
    case 'cat': {
      usage(1, '파일');
      const entry = files[resolve(state, a, command)];
      check(entry?.kind === 'file', 'cat: 파일을 찾을 수 없습니다: ' + a);
      check(allowed(state, entry, 4));
      return result({}, [entry.content]);
    }
    case 'cp':
    case 'mv':
      usage(2, '원본 대상');
      return { state: transfer(state, command, a, b), output: [] };
    case 'rm':
    case 'rmdir': {
      const recursive = command === 'rm' && a === '-r';
      usage(recursive ? 2 : 1, command === 'rm' ? '[-r] 경로' : '경로');
      return remove(state, command, recursive ? b : a, recursive);
    }
    case 'tar':
      return archive(state, args);
    case 'gzip':
    case 'gunzip':
      usage(1, command === 'gzip' ? '파일' : '파일.gz');
      return compress(state, command, a);
    case 'find': {
      check(args.length === 3 && b === '-name', "사용법: find 디렉터리 -name '패턴'");
      const dir = resolve(state, a, command);
      check(files[dir]?.kind === 'directory', 'find: 디렉터리를 확인하세요.');
      check(allowed(state, files[dir], 5));
      const pattern = c.replace(/^(['"])(.*)\1$/, '$2');
      const paths = [dir, ...previewTree({ ...state, cwd: dir }).map(item => item.path)];
      return result({}, paths.filter(path => matchesName(name(path), pattern)));
    }
    case 'which':
      usage(1, '명령');
      check(commandsFor(state.scenarioId).includes(a) && (!MOCK_PACKAGES.includes(a) || state.installed.includes(a)),
        'which: 실행 파일을 찾을 수 없습니다.');
      return result({}, ['/usr/bin/' + a]);
    case 'apt': {
      check(args.length === 2 && (a === 'install' || a === 'remove'), '사용법: sudo apt install 패키지 | sudo apt remove 패키지');
      check(MOCK_PACKAGES.includes(b), '모의 실습에서 사용할 수 있는 패키지는 tree와 htop입니다.');
      check(files['/usr/bin']?.kind === 'directory', 'apt: /usr/bin 디렉터리가 없습니다.');
      const install = a === 'install';
      if (install === state.installed.includes(b)) {
        return result({}, [b + (install ? ' 패키지가 이미 설치되어 있습니다.' : ' 패키지가 설치되어 있지 않습니다.')]);
      }
      const next = { ...files };
      const path = '/usr/bin/' + b;
      check(next[path]?.kind !== 'directory', 'apt: 같은 이름의 디렉터리가 있습니다.');
      if (install) next[path] = { kind: 'file', content: '', owner: 'root', group: 'root', mode: 0o755 };
      else delete next[path];
      const installed = install ? [...state.installed, b] : state.installed.filter(pkg => pkg !== b);
      const action = install ? '설치' : '제거';
      return result({ files: next, installed }, ['패키지 목록을 읽고 있습니다.', b + ' ' + action + ' 중…', b + ' ' + action + ' 완료']);
    }
    case 'tree':
    case 'htop': {
      usage(0, '');
      check(state.installed.includes(command), command + ': 먼저 sudo apt install ' + command + ' 명령으로 설치하세요.');
      if (command === 'htop') return result({}, ['모의 실습에서는 화면을 열지 않습니다.']);
      const rows = previewTree(state).map(({ label, depth, entry }) =>
        '  '.repeat(depth) + '└─ ' + label + (entry.kind === 'directory' ? '/' : ''));
      return result({}, ['.', ...rows]);
    }
    case 'logout':
    case 'exit':
      usage(0, '');
      return result({ loggedIn: false }, ['로그아웃했습니다.']);
    case 'reboot':
    case 'shutdown':
    case 'poweroff':
      if (command === 'shutdown') {
        check(args.length === 2 && (a === '-h' || a === '-r') && b === 'now', '사용법: sudo shutdown -h now | sudo shutdown -r now');
      } else usage(0, '');
      if (command === 'reboot' || a === '-r') return result({ loggedIn: false }, ['시스템을 다시 시작했습니다.']);
      return result({ power: 'off' });
    case 'useradd':
    case 'groupadd': {
      usage(1, '이름');
      check(root);
      check(/^[a-z_][a-z0-9_-]*$/i.test(a), '이름은 영문자나 밑줄로 시작하고 공백 없이 입력하세요.');
      check(!groups.includes(a), '이미 있는 사용자 또는 그룹입니다.');
      if (command === 'groupadd') return result({ groups: [...groups, a] });
      check(!files[home(a)] && files['/home']?.kind === 'directory', '홈 디렉터리를 만들 수 없습니다.');
      return result({
        groups: [...groups, a],
        users: { ...users, [a]: { groups: [a], passwordSet: false } },
        files: { ...files, [home(a)]: directory(a) },
      });
    }
    case 'su':
    case 'passwd':
      usage(1, '사용자');
      check(exists(a), '없는 사용자입니다.');
      if (command === 'su') return result({ user: a });
      check(root || user === a);
      return result({ pendingPassword: { user: a } });
    case 'usermod': {
      check(args.length === 3 && a === '-aG', '사용법: usermod -aG 그룹 사용자');
      check(root);
      check(exists(c) && groups.includes(b), '사용자 또는 그룹이 없습니다.');
      const member = users[c];
      const next = { ...member, groups: [...new Set([...member.groups, b])] };
      return result({ users: { ...users, [c]: next } });
    }
    case 'chmod':
    case 'chown': {
      usage(2, command === 'chmod' ? '권한 경로' : '사용자[:그룹] 경로');
      const path = resolve(state, b, command);
      const entry = files[path];
      check(entry, `${command}: 없는 경로입니다: ${b}`);
      if (command === 'chmod') {
        check(root || user === entry.owner);
        const mode = parseMode(a, entry.mode);
        return result({ files: { ...files, [path]: { ...entry, mode } } });
      }
      check(root);
      const [owner, group = entry.group, extra] = a.split(':');
      check(extra === undefined && exists(owner) && groups.includes(group), '사용자 또는 그룹이 없습니다.');
      return result({ files: { ...files, [path]: { ...entry, owner, group } } });
    }
    default:
      throw new CommandError('명령어를 확인하세요.');
  }
}

export function runCommand(state: TerminalState, line: string): Result {
  if (state.power === 'off') return failure(state, POWER_OFF_MESSAGE);
  if (state.pendingPassword) return failure(state, '새 비밀번호를 입력하세요.');
  const words = line.trim().split(/\s+/);
  // The file lesson rejects admin commands even at its initial login screen.
  if (!state.loggedIn && !(state.scenarioId === 'file-basics' && adminOnly.includes(words[0]))) {
    return failure(state, '먼저 로그인하세요.');
  }
  const sudo = state.scenarioId === 'admin-tasks' && words[0] === 'sudo';
  const [command, ...args] = sudo ? words.slice(1) : words;
  if (!command) return sudo ? failure(state, '사용법: sudo 명령') : { state, output: [] };
  let result: Result;
  try {
    check(command !== 'sudo' && commandsFor(state.scenarioId).includes(command),
      `이 실습에서 지원하지 않는 명령어입니다: ${command}. help로 사용할 수 있는 명령을 확인하세요.`);
    result = execute(sudo ? { ...state, user: 'root' } : state, command, args);
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    result = failure(state, error.message);
  }
  if (!sudo) return result;
  if (!state.sudoNoticeShown) result.output.unshift('실습에서는 sudo 비밀번호를 묻지 않습니다.');
  return { ...result, state: { ...result.state, user: state.user, sudoNoticeShown: true } };
}
