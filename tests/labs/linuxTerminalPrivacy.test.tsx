import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import LinuxTerminalLab from '../../src/labs/linux-terminal-lab';
import { createScenario, login, runCommand, setPassword } from '../../src/labs/linux-terminal-lab/engine';
import { decodeUrlParams, encodeUrlParams } from '../../src/lib/prng';
import { LabWorkspacePage } from '../../src/pages/LabWorkspacePage';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function runtime(presetId = 'users-permissions') {
  return {
    presentationMode: false, seed: 73, resetSignal: 0, presetId,
    initialParams: { scenarioId: presetId, history: ['private-history'], files: 'private-file' },
    onParamsChange: vi.fn(), onSummaryChange: vi.fn(), onPlaybackChange: vi.fn(),
  };
}

const command = () => screen.getByLabelText('명령어 입력') as HTMLInputElement;

function submit(value: string, input = command()) {
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(input.form!);
}

it('명령 목록과 입력란, 이력, 출력 영역을 키보드로 사용할 수 있다', async () => {
  render(<LinuxTerminalLab {...runtime()} />);
  const log = await screen.findByRole('log');
  expect(log).toHaveAttribute('aria-live', 'polite');
  expect(command().labels).toHaveLength(1);
  expect(command()).toHaveAttribute('type', 'text');
  const buttons = within(screen.getByRole('group', { name: '사용 가능한 명령' }));
  fireEvent.click(buttons.getByRole('button', { name: 'pwd' }));
  expect(command()).toHaveFocus();
  expect(command()).toHaveValue('pwd');
  fireEvent.click(screen.getByRole('button', { name: '실행' }));
  expect(log).toHaveTextContent('/home/student');
  submit('whoami');
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('whoami');
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('pwd');
  submit('clear');
  expect(log).toBeEmptyDOMElement();
});

it('비밀번호는 가린 입력란에서만 받고 상태, 이력, DOM, 콜백, 저장소에 남기지 않는다', async () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const props = runtime();
  render(<LinuxTerminalLab {...props} />);
  await screen.findByRole('log');
  submit('touch private-note');
  submit('useradd kim');
  submit('passwd kim');
  const password = screen.getByLabelText('새 비밀번호') as HTMLInputElement;
  expect(password).toHaveAttribute('type', 'password');
  expect(screen.queryByLabelText('명령어 입력')).toBeNull();
  submit('', password);
  expect(screen.getByRole('log')).toHaveTextContent('빈 비밀번호');
  fireEvent.change(password, { target: { value: 'S3cret!' } });
  expect(document.body.innerHTML).not.toContain('S3cret!');
  fireEvent.submit(password.form!);
  expect(password).toHaveValue('');
  expect(document.body.textContent).not.toContain('S3cret!');
  expect(document.body.innerHTML).not.toContain('S3cret!');
  expect(command()).toHaveValue('');
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('passwd kim');
  const user = runCommand(createScenario('users-permissions'), 'useradd kim').state;
  const pending = runCommand(user, 'passwd kim').state;
  expect(setPassword(pending, 'S3cret!')).toEqual(setPassword(pending, 'different'));
  expect(JSON.stringify(setPassword(pending, 'S3cret!'))).not.toContain('S3cret!');
  expect(props.onParamsChange).toHaveBeenLastCalledWith({ scenarioId: props.presetId }, 73);
  expect(props.onPlaybackChange).toHaveBeenCalledWith(null);
  expect(props.onSummaryChange).toHaveBeenLastCalledWith({
    labTitle: '가상 리눅스 터미널 랩', presetLabel: '사용자·그룹과 파일 권한', seed: 73,
    params: [{ label: '시나리오', value: props.presetId }], metrics: [], reproduceUrl: '',
  });
  expect(JSON.stringify([props.onParamsChange.mock.calls, props.onSummaryChange.mock.calls]))
    .not.toMatch(/S3cret!|useradd|passwd|kim|private-|touch|report\.txt/);
  expect(writes).not.toHaveBeenCalled();
});

it('로그인 실패와 성공 모두 입력값을 지우고 초기화하면 로그인 전으로 돌아간다', async () => {
  const props = runtime('file-basics');
  const { rerender } = render(<LinuxTerminalLab {...props} />);
  const password = await screen.findByLabelText('실습용 비밀번호') as HTMLInputElement;
  expect(screen.getByText(/lab123/)).toBeInTheDocument();
  expect(password).toHaveAttribute('type', 'password');
  fireEvent.change(screen.getByLabelText('사용자 이름'), { target: { value: 'student' } });
  submit('wrong-secret', password);
  expect(password).toHaveValue('');
  expect(document.body.innerHTML).not.toContain('wrong-secret');
  submit('lab123', password);
  expect(password).toHaveValue('');
  expect(JSON.stringify(login(createScenario('file-basics'), 'student', 'lab123'))).not.toContain('lab123');
  submit('cp notes.txt copy.txt');
  submit('mv copy.txt docs/');
  const tree = screen.getByRole('region', { name: '디렉터리 트리' });
  expect(tree).toHaveTextContent('copy.txt');
  expect(tree).toHaveTextContent('notes.txt');
  expect(JSON.stringify([props.onParamsChange.mock.calls, props.onSummaryChange.mock.calls]))
    .not.toMatch(/wrong-secret|lab123|notes\.txt|copy\.txt/);
  rerender(<LinuxTerminalLab {...props} resetSignal={1} />);
  expect(screen.getByLabelText('실습용 비밀번호')).toHaveValue('');
  expect(screen.getByRole('log')).toBeEmptyDOMElement();
  expect(screen.queryByLabelText('명령어 입력')).toBeNull();
});

it('권한 풀이를 갱신하고 초기화하면 파일, 사용자, 입력과 이력을 비운다', async () => {
  const props = runtime();
  const { rerender } = render(<LinuxTerminalLab {...props} />);
  const bits = await screen.findByRole('region', { name: '권한 비트 풀이' });
  expect(bits).toHaveTextContent('rw-r--r--');
  expect(bits).toHaveTextContent('644');
  submit('chmod 600 /home/student/report.txt');
  expect(bits).toHaveTextContent('rw-------');
  expect(bits).toHaveTextContent('600');
  submit('useradd kim');
  submit('touch private-note');
  submit('passwd kim');
  fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: 'unsent-secret' } });
  rerender(<LinuxTerminalLab {...props} resetSignal={1} />);
  expect(screen.getByRole('log')).toBeEmptyDOMElement();
  expect(document.body.innerHTML).not.toMatch(/private-note|unsent-secret/);
  expect(screen.getByRole('region', { name: '권한 비트 풀이' })).toHaveTextContent('644');
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('');
  submit('su kim');
  expect(screen.getByRole('log')).toHaveTextContent('없는 사용자');
});

it('외부 명령과 스크립트를 실행하지 않고 오류를 텍스트로 표시한다', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const open = vi.spyOn(window, 'open');
  render(<LinuxTerminalLab {...runtime()} />);
  const log = await screen.findByRole('log');
  submit('sudo reboot');
  submit('fetch("https://example.invalid")');
  submit('<img src=x>');
  expect(log).toHaveTextContent('지원하지 않는 명령어');
  expect(log.querySelector('img')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
});

it('관리 작업을 종료하면 입력을 막고 초기화하면 새 세션을 연다', async () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const props = runtime('admin-tasks');
  const { rerender } = render(<LinuxTerminalLab {...props} presentationMode />);
  const log = await screen.findByRole('log');
  expect(command()).toHaveFocus();
  submit('apt install tree');
  expect(log).toHaveTextContent('권한이 없습니다');
  submit('sudo apt install vim');
  expect(log).toHaveTextContent('실습에서는 sudo 비밀번호를 묻지 않습니다');
  submit('sudo apt install tree');
  submit('which tree');
  expect(log).toHaveTextContent('/usr/bin/tree');
  submit('tar -cvf x.tar photos');
  expect(screen.getByRole('button', { name: 'x.tar' })).toBeInTheDocument();
  expect(props.onParamsChange).toHaveBeenLastCalledWith({ scenarioId: 'admin-tasks' }, 73);
  expect(props.onSummaryChange).toHaveBeenLastCalledWith({
    labTitle: '가상 리눅스 터미널 랩', presetLabel: '압축·검색·설치와 시스템 종료', seed: 73,
    params: [{ label: '시나리오', value: 'admin-tasks' }], metrics: [], reproduceUrl: '',
  });
  expect(props.onPlaybackChange).toHaveBeenCalledWith(null);
  submit('shutdown -h now');
  expect(command()).toBeEnabled();
  submit('sudo shutdown -h now');
  expect(command()).toBeDisabled();
  expect(screen.getByRole('button', { name: '실행' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('시스템이 종료되었습니다. 초기화하면 다시 시작합니다.');
  expect(screen.queryByRole('group', { name: '사용 가능한 명령' })).toBeNull();
  expect(screen.queryByLabelText('실습용 비밀번호')).toBeNull();
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('');
  rerender(<LinuxTerminalLab {...props} resetSignal={1} />);
  expect(command()).toBeEnabled();
  expect(screen.getByRole('log')).toBeEmptyDOMElement();
  expect(screen.queryByText('x.tar')).toBeNull();
  fireEvent.keyDown(command(), { key: 'ArrowUp' });
  expect(command()).toHaveValue('');
  submit('which tree');
  expect(screen.getByRole('log')).not.toHaveTextContent('/usr/bin/tree');
  expect(JSON.stringify([props.onParamsChange.mock.calls, props.onSummaryChange.mock.calls]))
    .not.toMatch(/sudo|apt install|tree|tar -cvf|x\.tar|photos|private-|shutdown|installed|history/);
  expect(writes).not.toHaveBeenCalled();
});

it('초기 매개변수로 관리 작업을 열고 재부팅한 뒤 재로그인해 묶음 파일을 확인한다', async () => {
  render(<LinuxTerminalLab {...runtime('admin-tasks')} presetId="" />);
  const log = await screen.findByRole('log');
  submit('tar -cvf photos.tar photos');
  submit('sudo reboot');
  expect(log).toHaveTextContent('시스템을 다시 시작했습니다');
  const username = screen.getByLabelText('사용자 이름');
  expect(username).toHaveFocus();
  fireEvent.change(username, { target: { value: 'student' } });
  submit('lab123', screen.getByLabelText('실습용 비밀번호') as HTMLInputElement);
  expect(command()).toHaveFocus();
  submit('clear');
  submit('tar -tvf photos.tar');
  expect(log).toHaveTextContent('photos/a.png');
  expect(log).not.toHaveTextContent('lab123');
});

function LocationProbe() {
  return <output data-testid="query">{useLocation().search}</output>;
}

function workspace(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes><Route path="/lab/:labId" element={<LabWorkspacePage />} /></Routes>
    </MemoryRouter>,
  );
}

it('관리 작업의 URL과 인쇄 활동지에 명령과 파일 상태를 남기지 않는다', async () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const params = { scenarioId: 'admin-tasks' };
  const incoming = encodeUrlParams({ ...params, power: 'off', installed: ['tree'], history: ['external-history'] });
  const { container, unmount } = workspace('/lab/linux-terminal-lab?p=' + incoming + '&preset=admin-tasks&seed=73');
  await screen.findByRole('log');
  const query = () => new URLSearchParams(screen.getByTestId('query').textContent!);
  await waitFor(() => expect(decodeUrlParams(query().get('p'))).toEqual(params));
  submit('sudo apt install tree');
  submit('tar -cvf x.tar photos');
  submit('sudo poweroff');
  expect(command()).toBeDisabled();
  expect(Object.fromEntries(query())).toEqual({ preset: params.scenarioId, seed: '73', p: encodeUrlParams(params) });
  const sheet = container.querySelector<HTMLElement>('.print-sheet')!;
  expect(screen.getByRole('log').closest('.no-print')).toBeTruthy();
  expect(sheet.textContent).not.toMatch(/sudo apt install tree|x\.tar|poweroff|external-history|\/usr\/bin/);
  const url = new URL(within(sheet).getByText(/#\/lab\/linux-terminal-lab/).textContent!);
  expect(Object.fromEntries(new URLSearchParams(url.hash.split('?')[1]))).toEqual(Object.fromEntries(query()));
  unmount();
  workspace(url.hash.slice(1));
  expect(await screen.findByLabelText('명령어 입력')).toBeEnabled();
  expect(screen.getByRole('log')).toBeEmptyDOMElement();
  expect(screen.queryByText('x.tar')).toBeNull();
  expect(writes).not.toHaveBeenCalled();
});

it('실제 공유 URL과 인쇄 활동지에는 시나리오와 시드만 전달하고 다시 열면 초기 상태다', async () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const params = { scenarioId: 'users-permissions' };
  const incoming = encodeUrlParams({ ...params, history: ['external-history'], files: ['external-file'] });
  const { container, unmount } = workspace('/lab/linux-terminal-lab?p=' + incoming + '&preset=users-permissions&seed=73');
  await screen.findByLabelText('명령어 입력');
  const query = () => new URLSearchParams(screen.getByTestId('query').textContent!);
  await waitFor(() => expect(decodeUrlParams(query().get('p'))).toEqual(params));
  submit('useradd kim');
  submit('touch private-note');
  submit('chmod 600 report.txt');
  submit('passwd kim');
  submit('S3cret!', screen.getByLabelText('새 비밀번호') as HTMLInputElement);
  fireEvent.change(command(), { target: { value: 'unsent-command' } });
  expect(Object.fromEntries(query())).toEqual({ preset: params.scenarioId, seed: '73', p: encodeUrlParams(params) });
  const sheet = container.querySelector('.print-sheet')!;
  expect(screen.getByRole('log').closest('.no-print')).toBeTruthy();
  expect(sheet.textContent).not.toMatch(/S3cret!|passwd|kim|useradd|touch|private-note|external-|unsent-command|chmod 600/);
  const url = new URL(within(sheet as HTMLElement).getByText(/#\/lab\/linux-terminal-lab/).textContent!);
  expect(Object.fromEntries(new URLSearchParams(url.hash.split('?')[1]))).toEqual(Object.fromEntries(query()));
  unmount();
  workspace(url.hash.slice(1));
  expect(await screen.findByRole('log')).toBeEmptyDOMElement();
  expect(screen.getByRole('region', { name: '권한 비트 풀이' })).toHaveTextContent('644');
  expect(command()).toHaveValue('');
  expect(document.body.textContent).not.toContain('private-note');
  expect(writes).not.toHaveBeenCalled();
});
