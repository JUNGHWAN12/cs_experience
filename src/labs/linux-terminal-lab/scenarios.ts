import type { ScenarioId, TerminalState, Entry } from './engine';

// Practice-only value for the simulated login. It is shown on screen on purpose and is not a real credential.
export const STUDENT_PASSWORD = 'lab123'; // ggignore

export const scenarioLabels: Record<ScenarioId, string> = {
  'file-basics': '로그인과 파일·디렉터리 기본 명령',
  'users-permissions': '사용자·그룹과 파일 권한',
};

export function directory(owner: string, mode = 0o755): Entry {
  return { owner, group: owner, mode, kind: 'directory' };
}

export function initialState(id: ScenarioId): TerminalState {
  const basics = id === 'file-basics';
  const files: Record<string, Entry> = {
    '/': directory('root'),
    '/home': directory('root'),
    '/root': directory('root', 0o700),
    '/home/student': directory('student'),
  };
  if (basics) files['/home/student/docs'] = directory('student');
  files[basics ? '/home/student/notes.txt' : '/home/student/report.txt'] = {
    kind: 'file', owner: 'student', group: 'student', mode: 0o644,
    content: basics ? '오늘의 실습은 파일 복사와 이동입니다.' : '실습 보고서입니다.',
  };

  return {
    scenarioId: id, files, cwd: '/home/student', user: basics ? 'student' : 'root',
    loggedIn: !basics, rmNoticeShown: false,
    users: {
      student: { groups: ['student'], passwordSet: true },
      root: { groups: ['root'], passwordSet: false },
    },
    groups: ['root', 'student'],
  };
}
