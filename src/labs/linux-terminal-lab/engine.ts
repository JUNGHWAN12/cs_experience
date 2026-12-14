import { directory, initialState, STUDENT_PASSWORD } from './scenarios';

export type ScenarioId = 'file-basics' | 'users-permissions';
export type Entry = Readonly<{
  owner: string;
  group: string;
  mode: number;
} & ({ kind: 'file'; content: string } | { kind: 'directory' })>;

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

export function commandsFor(id: ScenarioId): readonly string[] {
  return id === 'file-basics' ? basicCommands : SUPPORTED_COMMANDS;
}

export function createScenario(id: ScenarioId): TerminalState {
  return initialState(id);
}

export function login(state: TerminalState, user: string, password: string) {
  if (state.loggedIn || user !== 'student' || password !== STUDENT_PASSWORD) {
    return { state, ok: false, output: ['사용자 이름과 실습용 비밀번호를 확인하세요.'] };
  }
  return { state: { ...state, loggedIn: true }, ok: true, output: ['student로 로그인했습니다.'] };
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

function longListing(entry: Entry, label: string) {
  const type = entry.kind === 'directory' ? 'd' : '-';
  const size = entry.kind === 'file' ? new TextEncoder().encode(entry.content).length : 0;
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
    const copy = target ? { ...target, content: entry.content } : { ...entry, owner: user, group: user };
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

function execute(state: TerminalState, command: string, args: string[]): Result {
  const { user, users, files, groups } = state;
  const root = user === 'root';
  const [a, b, c] = args;
  const result = (changes: Partial<TerminalState> = {}, output: string[] = []): Result =>
    ({ state: { ...state, ...changes }, output });
  const usage = (count: number, syntax: string) =>
    check(args.length === count, `사용법: ${command} ${syntax}`);
  const exists = (key: string) => Object.hasOwn(users, key);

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
  if (!state.loggedIn) return failure(state, '먼저 로그인하세요.');
  if (state.pendingPassword) return failure(state, '새 비밀번호를 입력하세요.');
  const [command, ...args] = line.trim().split(/\s+/);
  if (!command) return { state, output: [] };
  if (!commandsFor(state.scenarioId).includes(command)) {
    return failure(state, `이 실습에서 지원하지 않는 명령어입니다: ${command}. help로 사용할 수 있는 명령을 확인하세요.`);
  }
  try {
    return execute(state, command, args);
  } catch (error) {
    if (error instanceof CommandError) return failure(state, error.message);
    throw error;
  }
}
