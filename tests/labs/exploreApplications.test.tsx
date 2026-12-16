import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Applications from '../../src/labs/explore/Applications';

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const result = () => screen.getByRole('status');

describe('시뮬레이션과 프로젝트 첫 실험', () => {
  it('생명 게임의 세 칸이 한 단계 후 세로, 두 단계 후 다시 가로로 놓인다', () => {
    render(<Applications presetId="ca-agent-sir" />);
    const grid = () => screen.getByRole('img');
    press('가로 세 칸 켜기');
    expect(grid()).toHaveAccessibleName(/가로.*3칸/);
    press('한 단계 진행');
    expect(grid()).toHaveAccessibleName(/세로.*3칸/);
    expect(result()).toHaveTextContent(/2칸.*2칸/);
    press('한 단계 진행');
    expect(grid()).toHaveAccessibleName(/가로.*3칸/);
    expect(result()).toHaveTextContent(/2단계/);
  });

  it('가상 자료 400건에서 B의 비중만 낮추면 두 집단이 놓친 비율의 차이가 커진다', () => {
    render(<Applications presetId="bias-deid-sim" />);
    const start = result().textContent;
    const gap = () => Number(result().textContent?.match(/([\d.]+)%p/)?.[1]);
    const initialGap = gap();
    press('B 10%');
    expect(screen.getByText('A 360건')).toBeVisible();
    expect(screen.getByText('B 40건')).toBeVisible();
    expect(gap()).toBeGreaterThan(initialGap);
    press('B 50%');
    expect(result().textContent).toBe(start);
  });

  it('두 사람이 다른 기준을 골라도 각자 고른 기준과 실제 추천 묶음을 유지한다', () => {
    render(<Applications presetId="ethics-security-cases" />);
    press('인기순');
    const rows = () => screen.getAllByRole('row');
    expect(rows()[1]).toHaveTextContent(/시청자.*과학 3편/);
    expect(rows()[2]).toHaveTextContent(/신인 제작자.*0편/);
    press('신인 제작자');
    expect(rows()[2]).toHaveTextContent(/신인 제작자.*신인 영상 0편.*신인 영상 2편/);
    expect(screen.getByRole('list', { name: '추천 영상' })).toHaveTextContent(/달의 뒷면.*바다의 색.*별의 탄생/);
    expect(screen.getByText(/시청자가 고른 인기순/)).toBeVisible();
    expect(button('인기순')).toHaveAttribute('aria-pressed', 'false');
    expect(result()).toHaveTextContent(/시청자.*인기순.*신인 제작자.*선택 전/);
    press('최신순');
    expect(rows()[1]).toHaveTextContent(/과학 1편/);
    expect(rows()[2]).toHaveTextContent(/신인 제작자.*2편/);
    expect(result()).toHaveTextContent(/시청자.*인기순.*신인 제작자.*최신순/);
    press('시청자');
    expect(button('인기순')).toHaveAttribute('aria-pressed', 'true');
    expect(rows()[1]).toHaveTextContent(/과학 3편/);
    press('신인 제작자');
    expect(button('최신순')).toHaveAttribute('aria-pressed', 'true');
    expect(rows()[2]).toHaveTextContent(/신인 영상 2편.*신인 영상 0편/);
  });

  it('메뉴 입력을 빼면 집계도 막히지만 배지만 빼면 영양 교사는 표를 볼 수 있다', () => {
    const before = Object.entries(window.localStorage);
    render(<Applications presetId="project-sdgs-mvp" />);
    const task = (text: string) => screen.getByText(text).closest('li');
    press('메뉴 입력 빼기');
    expect(task('잔반량 기록')).toHaveTextContent('가능');
    expect(task('메뉴별 집계표 확인')).toHaveTextContent('막힘');
    expect(result()).toHaveTextContent('메뉴');
    press('배지 빼기');
    expect(task('메뉴별 집계표 확인')).toHaveTextContent('가능');
    expect(task('참여 배지 받기')).toHaveTextContent('막힘');
    expect(result()).toHaveTextContent('배지');
    expect(result()).toHaveTextContent(/당근볶음.*3건/);
    press('집계표 빼기');
    expect(task('메뉴 이름 입력')).toHaveTextContent('가능');
    expect(task('메뉴별 집계표 확인')).toHaveTextContent('막힘');
    expect(result()).toHaveTextContent('직접');
    press('집계표 빼기');
    expect(task('메뉴별 집계표 확인')).toHaveTextContent('가능');
    expect(Object.entries(window.localStorage)).toEqual(before);
  });

  it('같은 항목 점수에 다른 비중을 적용해 종합 점수와 개선 우선순위를 다시 계산한다', () => {
    render(<Applications presetId="rubric-evaluation" />);
    const scores = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[0].textContent);
    const original = scores();
    press('기능 중심');
    expect(result()).toHaveTextContent(/3\.06.*테스트·예외 처리/);
    expect(screen.getByLabelText('개선 1순위')).toHaveTextContent('테스트·예외 처리');
    expect(scores()).toEqual(original);
    press('윤리 중심');
    expect(result()).toHaveTextContent(/3\.00.*데이터 편향 점검/);
    expect(screen.getByLabelText('개선 1순위')).toHaveTextContent('데이터 편향 점검');
    expect(scores()).toEqual(original);
  });
});

describe('자료구조와 알고리즘 첫 실험', () => {
  it('앞에서 뺀 번호를 맨 뒤에 넣을 때 돌아가는 줄만 첫 칸을 다시 쓴다', () => {
    render(<Applications presetId="stack-queue" />);
    const lines = screen.getAllByRole('list');
    const first = (i: number) => within(lines[i]).getAllByRole('listitem')[0];
    expect(button('맨 뒤에 넣기')).toBeDisabled();
    press('맨 앞에서 빼기');
    expect(first(0)).toHaveTextContent('빈칸');
    expect(first(1)).toHaveTextContent('빈칸');
    press('맨 뒤에 넣기');
    expect(first(0)).toHaveTextContent('빈칸');
    expect(first(1)).toHaveTextContent(/1.*뒤/);
    expect(result()).toHaveTextContent(/실패.*성공/);
  });

  it('방향 없는 연결을 더하거나 빼면 대칭 위치만 바뀐다', () => {
    render(<Applications presetId="tree-graph" />);
    const matrix = () => screen.getAllByRole('cell').map(cell => cell.textContent).join('');
    expect(matrix()).toBe('010101010');
    press('A와 C 잇기');
    expect(matrix()).toBe('011101110');
    expect(result()).toHaveTextContent(/A.*C.*C.*A/);
    press('A와 B 끊기');
    expect(matrix()).toBe('001001110');
  });

  it('세로와 대각선은 막고 더 둘 수 없으면 이전 줄로 돌아가 다른 해를 찾는다', () => {
    render(<Applications presetId="backtracking-bnb" />);
    press('1열');
    expect(button('1열')).toBeDisabled();
    expect(button('2열')).toBeDisabled();
    press('3열');
    for (const name of ['1열', '2열', '3열', '4열']) expect(button(name)).toBeDisabled();
    press('한 줄 되돌리기');
    press('한 줄 되돌리기');
    for (const name of ['2열', '4열', '1열', '3열']) press(name);
    expect(result()).toHaveTextContent(/퀸 4개.*성공/);
  });

  it('큰 동전부터 만든 8원과 직접 고른 8원을 비교하고 남은 금액을 넘지 않는다', () => {
    render(<Applications presetId="greedy-vs-dp" />);
    press('큰 동전부터 고르기');
    expect(result()).toHaveTextContent(/6 \+ 1 \+ 1.*3개/);
    press('4원');
    expect(button('6원')).toBeDisabled();
    press('4원');
    expect(result()).toHaveTextContent(/4 \+ 4.*2개/);
    expect(button('1원')).toBeDisabled();
    press('동전 하나 빼기');
    expect(button('4원')).toBeEnabled();
  });
});

describe('네트워크와 프로그래밍 첫 실험', () => {
  it('한 구간씩 이동하는 동안 목적지는 같고 다음 수신 장비와 이전 기록은 함께 바뀐다', () => {
    render(<Applications presetId="packet-routing" />);
    const rows = () => within(screen.getByRole('table')).getAllByRole('row');
    expect(rows()[2]).toHaveTextContent(/192\.0\.2\.10.*BB:01/);
    for (const [before, after] of [['BB:01', 'BB:02'], ['BB:02', 'BB:04'], ['BB:04', 'CC:20']]) {
      press('다음 구간');
      expect(rows()[1]).toHaveTextContent('192.0.2.10');
      expect(rows()[1]).toHaveTextContent(before);
      expect(rows()[2]).toHaveTextContent('192.0.2.10');
      expect(rows()[2]).toHaveTextContent(after);
      expect(result()).toHaveTextContent(after);
    }
    expect(button('다음 구간')).toBeDisabled();
    expect(result()).toHaveTextContent(/서버.*도착/);
  });

  it('92점에서는 80점 검사를 건너뛰고 78점과 55점에서는 검사 후 다른 줄에 도착한다', () => {
    render(<Applications presetId="control-flow-tracer" />);
    const line = (n: number) => screen.getAllByRole('listitem')[n - 1];
    expect(line(3)).toHaveTextContent(/"A".*실행/);
    expect(line(4)).toHaveTextContent('건너뜀');
    expect(line(10)).toHaveTextContent('print(f"점수 {score} → 등급 {grade}")');
    press('78점');
    expect(line(2)).toHaveTextContent('거짓');
    expect(line(3)).toHaveTextContent('건너뜀');
    expect(line(4)).toHaveTextContent('거짓');
    expect(line(7)).toHaveTextContent(/"C".*실행/);
    expect(result()).toHaveTextContent('점수 78 → 등급 C');
    press('55점');
    expect(line(9)).toHaveTextContent(/"D".*실행/);
    expect(result()).toHaveTextContent('등급 D');
    press('92점');
    expect(result()).toHaveTextContent('등급 A');
  });

  it('끝자리 차이를 반올림하지 않고 두 계산의 같음 검사 결과를 함께 남긴다', () => {
    render(<Applications presetId="types-and-arrays" />);
    expect(screen.queryByText(/0\.30000000000000004/)).not.toBeInTheDocument();
    press('0.1 + 0.2 계산');
    expect(result()).toHaveTextContent('다름');
    press('0.25 + 0.5 계산');
    expect(result()).toHaveTextContent('같음');
    const sums = screen.getAllByRole('listitem');
    expect(sums[0]).toHaveTextContent(/0\.30000000000000004.*다름/);
    expect(sums[1]).toHaveTextContent(/0\.75.*같음/);
  });

  it('A로 빌린 책은 두 이름이 같은 카드에 연결된 동안에만 B에서도 보인다', () => {
    render(<Applications presetId="oop-instances" />);
    press('A로 1권 빌리기');
    expect(result()).toHaveTextContent(/A 2권.*B 1권/);
    press('같은 카드로 연결');
    expect(result()).toHaveTextContent(/A 2권.*B 2권/);
    press('A로 1권 빌리기');
    expect(result()).toHaveTextContent(/A 3권.*B 3권/);
    expect(button('A로 1권 빌리기')).toBeDisabled();
    press('서로 다른 카드로 연결');
    expect(result()).toHaveTextContent(/A 3권.*B 1권/);
  });

  it('첫 호출은 0! 계산 때에도 대기하고 마지막에 120을 돌려준다', () => {
    render(<Applications presetId="call-stack-trace" />);
    const next = button('한 단계 진행');
    for (let i = 0; i < 6; i++) fireEvent.click(next);
    expect(screen.getByText('첫 호출').closest('li')).toHaveTextContent(/5!.*대기/);
    expect(result()).toHaveTextContent(/0!.*1/);
    for (let i = 0; i < 6; i++) fireEvent.click(next);
    expect(result()).toHaveTextContent(/5!.*120/);
    expect(next).toBeDisabled();
  });

  it('이전 결과를 저장하면 4번째 값을 다시 구할 때 새 계산을 만들지 않는다', () => {
    render(<Applications presetId="recursion-vs-iteration" />);
    expect(result()).toHaveTextContent(/8.*전체 호출 25회.*새로 계산 25회.*저장한 값 읽기 0회/);
    const calculations = screen.getByRole('meter', { name: '새로 계산' });
    expect(calculations).toHaveAttribute('aria-valuemax', '25');
    press('결과 저장하기');
    expect(result()).toHaveTextContent(/8.*전체 호출 11회.*새로 계산 7회.*저장한 값 읽기 4회/);
    expect(calculations).toHaveAttribute('aria-valuemax', '25');
    expect(calculations).toHaveAttribute('aria-valuenow', '7');
    expect(screen.getByRole('meter', { name: '저장한 값 읽기' })).toHaveAttribute('aria-valuenow', '4');
    expect(screen.getByText(/저장한 3을 읽음/)).toBeVisible();
    press('매번 다시 계산');
    expect(result()).toHaveTextContent(/8.*전체 호출 25회/);
  });
});
