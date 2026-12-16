import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import Systems from '../../src/labs/explore/Systems';

function click(name: string) {
  fireEvent.click(screen.getByRole('button', {name}));
}
const result = () => screen.getByRole('status');

it('contrasts flipping the leading bit with the 8-bit representation of −5', () => {
  render(<Systems presetId="base-arithmetic" />);
  click('맨 앞 비트 바꾸기');
  expect(result()).toHaveTextContent('−123');
  click('−5 만들기');
  expect(result()).toHaveTextContent('11111011');
  click('맨 앞 비트 바꾸기');
  expect(result()).toHaveTextContent('123');
});

it('joins the four odd cells without losing their signal when gates disappear', () => {
  render(<Systems presetId="logic-circuit" />);
  click('네 칸 묶기');
  expect(result()).toHaveTextContent(/게이트 0개.*C/);
  click('C 바꾸기');
  expect(result()).toHaveTextContent('출력 0');
  click('A 바꾸기');
  expect(result()).toHaveTextContent('출력 0');
});

it.each([
  ['cpu-scheduling', '짧은 작업 먼저', /평균 대기 17/, /평균 대기 3/],
  ['disk-scheduling', '가까운 곳 먼저', /640칸/, /236칸/],
  ['deadlock', 'P1 종료하기', /P1.*P2/, /P2.*완료/],
  ['memory-placement', '426KB 요청', /959KB/, /실패.*300KB/],
])('changes a measurable outcome for %s', (presetId, button, before, after) => {
  render(<Systems presetId={presetId} />);
  expect(result()).toHaveTextContent(before);
  click(button);
  expect(result()).toHaveTextContent(after);
});

it('shows which of the three frames the same request would replace', () => {
  render(<Systems presetId="page-replacement" />);
  click('3번 불러오기');
  expect(result()).toHaveTextContent(/0번.*1번/);
  click('이전 상태 보기');
  expect(result()).not.toHaveTextContent('0번 대신');
});

it('copies and moves a real virtual file while preserving the original', () => {
  render(<Systems presetId="file-basics" />);
  click('사본 만들기');
  expect(screen.getByText('copy.txt')).toBeVisible();
  click('사본 옮기기');
  expect(screen.queryByText('copy.txt')).toBeNull();
  expect(screen.getByText('docs/copy.txt')).toBeVisible();
  expect(screen.getByText('notes.txt')).toBeVisible();
  expect(result()).toHaveTextContent('2개');
});

it('distinguishes owner, group, and other readers', () => {
  render(<Systems presetId="users-permissions" />);
  click('600으로 변경');
  expect(result()).toHaveTextContent('소유자만');
  click('640으로 변경');
  expect(result()).toHaveTextContent('그룹');
  expect(screen.getByText('rw-r-----')).toBeVisible();
});

it('distinguishes a rejected simulated install from a confirmed one', () => {
  render(<Systems presetId="admin-tasks" />);
  click('일반 사용자로 설치');
  expect(result()).toHaveTextContent('권한');
  expect(screen.queryByText('/usr/bin/tree')).toBeNull();
  click('관리자 권한으로 설치');
  expect(screen.getByText('/usr/bin/tree')).toBeVisible();
  expect(result()).toHaveTextContent('설치 완료');
});
