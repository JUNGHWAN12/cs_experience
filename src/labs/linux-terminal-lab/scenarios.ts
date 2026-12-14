import type { ScenarioId, TerminalState, Entry } from './engine';

export const STUDENT_PASSWORD = 'lab123';

export const scenarioLabels: Record<ScenarioId, string> = {
  'file-basics': '로그인과 파일·디렉터리 기본 명령',
  'users-permissions': '사용자·그룹과 파일 권한',
  'admin-tasks': '압축·검색·설치와 시스템 종료',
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
  if (id === 'admin-tasks') {
    files['/usr'] = directory('root');
    files['/usr/bin'] = directory('root');
    files['/home/student/photos'] = directory('student');
    files['/home/student/projects'] = directory('student');
    const contents = {
      'notes.txt': '보고서와 사진을 한 파일로 묶어 보세요.',
      'photos/a.png': '모의 사진 A',
      'photos/b.png': '모의 사진 B',
      'projects/app.py': 'print("안녕하세요")',
    };
    for (const [path, content] of Object.entries(contents)) {
      files['/home/student/' + path] = { kind: 'file', owner: 'student', group: 'student', mode: 0o644, content };
    }
  }

  return {
    scenarioId: id, files, cwd: '/home/student', user: id === 'users-permissions' ? 'root' : 'student',
    power: 'on', installed: [], sudoNoticeShown: false,
    loggedIn: !basics, rmNoticeShown: false,
    users: {
      student: { groups: ['student'], passwordSet: true },
      root: { groups: ['root'], passwordSet: false },
    },
    groups: ['root', 'student'],
  };
}
