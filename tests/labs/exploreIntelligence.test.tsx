import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Intelligence from '../../src/labs/explore/Intelligence';

function start(presetId: string) {
  render(<Intelligence presetId={presetId} />);
}
const button = (name: string) => screen.getByRole('button', { name });
const choose = (name: string) => fireEvent.click(button(name));
const result = () => screen.getByRole('status');
function setSlider(name: string, value: number) {
  fireEvent.change(screen.getByRole('slider', { name }), { target: { value } });
}

describe('student experiments 29–42', () => {
  it('refits on 18 records while the full line stays fixed and 6 held-out errors change', () => {
    start('stat-vs-ml-regression');
    expect(result()).toHaveTextContent(/시험 오차 1.91점/);
    expect(screen.getByText(/7.16/)).toBeVisible();
    choose('훈련용과 시험용 다시 나누기');
    expect(result()).toHaveTextContent(/시험 오차 2.48점/);
    expect(result()).toHaveTextContent('직전 1.91점');
    expect(screen.getByText(/7.16/)).toBeVisible();
    expect(screen.getByRole('img')).toHaveAccessibleName(/훈련용 18.*시험용 6/);
  });

  it('restarts each descent at the same loss and shows overshooting for large steps', () => {
    start('gradient-descent-poly');
    expect(result()).toHaveTextContent('6.73 → 0.13');
    choose('아주 크게');
    expect(result()).toHaveTextContent('6.73 → 10.72');
    choose('작게');
    expect(result()).toHaveTextContent('6.73 → 0.13');
  });

  it('locates different errors in the same two moons for all three boundaries', () => {
    start('decision-boundaries');
    for (const [model, correct, wrong] of [['직선', 26, 6], ['가까운 세 점', 30, 2], ['두 번 나누기', 28, 4]] as const) {
      choose(model);
      expect(result()).toHaveTextContent(`${correct}/32`);
      expect(screen.getByRole('img')).toHaveAccessibleName(new RegExp(`틀린 점 ${wrong}개`));
    }
  });

  it('reveals the missing rare positives alongside total correct predictions', () => {
    start('confusion-metrics');
    expect(result()).toHaveTextContent(/44\/50.*찾은 불량품 3\/5.*놓친 불량품 2\/5/);
    choose('95점으로 높이기');
    expect(result()).toHaveTextContent(/45\/50.*찾은 불량품 0\/5.*놓친 불량품 5\/5/);
    setSlider('판정 기준', 80);
    expect(result()).toHaveTextContent(/47\/50.*찾은 불량품 2\/5.*놓친 불량품 3\/5/);
  });

  it('reassigns points after each move and stops when memberships stabilize', () => {
    start('kmeans-dendrogram');
    for (const count of [6, 9, 0]) {
      choose('중심 한 번 옮기기');
      expect(result()).toHaveTextContent(`소속이 바뀐 점 ${count}개`);
    }
    expect(button('중심 한 번 옮기기')).toBeDisabled();
  });

  it('shows an isolated point joining as a border point before becoming a core point', () => {
    start('dbscan-pca');
    expect(result()).toHaveTextContent(/이웃 0개.*혼자/);
    choose('반경 넓히기');
    expect(result()).toHaveTextContent(/이웃 2개.*가장자리/);
    setSlider('원의 반경', 20);
    expect(result()).toHaveTextContent(/이웃 4개.*핵심점.*무리 2개/);
    setSlider('원의 반경', 26);
    expect(result()).toHaveTextContent(/이웃 5개.*핵심점.*무리 1개/);
    expect(button('반경 넓히기')).toBeDisabled();
  });

  it('counts the canteen receipts again after reversing the condition', () => {
    start('apriori-basket');
    expect(screen.getAllByRole('listitem')).toHaveLength(12);
    choose('컵라면을 산 거래');
    expect(result()).toHaveTextContent(/5\/5.*100%/);
    choose('삼각김밥을 산 거래');
    expect(result()).toHaveTextContent(/5\/6.*83.3%/);
    expect(screen.getAllByRole('listitem')).toHaveLength(12);
  });

  it('requires a separate move to carry future reward back one cell, retaining both action values', () => {
    start('gridworld-qlearning');
    expect(button('앞 칸에서 한 칸 이동')).toBeDisabled();
    expect(result()).not.toHaveTextContent('2.15');
    choose('목표로 한 칸 이동');
    expect(result()).toHaveTextContent(/0 → 5/);
    expect(result()).not.toHaveTextContent('2.15');
    expect(screen.getByRole('img')).toHaveAccessibleName(/현재 위치는 목표/);
    expect(button('목표로 한 칸 이동')).toBeDisabled();
    choose('앞 칸에서 한 칸 이동');
    expect(result()).toHaveTextContent(/0 → 5.*0 → 2.15/);
    expect(screen.getByRole('img')).toHaveAccessibleName(/현재 위치는 A/);
    expect(screen.getByText(/이동 점수 −0.2점/)).toBeVisible();
  });

  it('moves and turns one line, allowing a perfect split only in the grouped layout', () => {
    start('perceptron-mlp');
    expect(result()).toHaveTextContent('틀린 점 0개');
    choose('대각선 배치');
    expect(result()).toHaveTextContent('틀린 점 2개');
    setSlider('선의 기울기', 45);
    setSlider('선의 위치', -35);
    expect(result()).toHaveTextContent('틀린 점 1개');
    setSlider('선의 위치', 35);
    expect(result()).toHaveTextContent('틀린 점 3개');
  });

  it('locates horizontal and vertical edges on the matching sides of the same square', () => {
    start('cnn-filter');
    expect(result()).toHaveTextContent(/2행.*5행.*4칸/);
    choose('세로선 찾기');
    expect(result()).toHaveTextContent(/2열.*5열.*4칸/);
    choose('가로선 찾기');
    expect(result()).toHaveTextContent(/2행.*5행.*4칸/);
  });

  it('traces the first rule checked for a gym event from each direction', () => {
    start('rule-inference');
    choose('사실부터');
    expect(result()).toHaveTextContent('S1 → S2 → S4 → S5');
    choose('다음 규칙 짚기');
    expect(result()).toHaveTextContent('2번째 S2');
    choose('결론부터');
    expect(result()).toHaveTextContent('S5 → S4 → S1 → S2');
    expect(result()).toHaveTextContent('1번째 S5');
  });

  it('allows revised judgments and preserves the chosen utterance as more turns open', () => {
    start('turing-dialogue');
    expect(screen.queryByRole('button', { name: '2번 답변' })).toBeNull();
    choose('사람 같아요');
    choose('한 줄 더 보기');
    choose('봇 같아요');
    choose('2번 답변');
    choose('한 줄 더 보기');
    expect(result()).toHaveTextContent(/사람.*봇.*2번/);
    expect(button('2번 답변')).toHaveAttribute('aria-pressed', 'true');
    expect(button('한 줄 더 보기')).toBeDisabled();
  });

  it('repeats a fixed motif around the same origin with the correct angle', () => {
    start('interactive-canvas');
    expect(result()).toHaveTextContent(/4조각.*90°/);
    choose('8번');
    expect(result()).toHaveTextContent(/8조각.*45°/);
    choose('12번');
    expect(result()).toHaveTextContent(/12조각.*30°/);
  });

  it('records five independent estimates per action and retains the other sample size for comparison', () => {
    start('monte-carlo-physics');
    choose('100개씩 5회');
    expect(result()).toHaveTextContent('0.3200');
    choose('5,000개씩 5회');
    expect(result()).toHaveTextContent(/0.3200.*0.0512/);
    choose('100개씩 5회');
    expect(result()).toHaveTextContent(/0.4400.*0.0512/);
  });

  it('shows a paired example where more points reduce spread but increase the last absolute error', () => {
    start('monte-carlo-physics');
    choose('5,000개씩 5회');
    choose('100개씩 5회');
    expect(result()).toHaveTextContent(/π ≈ 3\.1416/);
    expect(screen.getByRole('row', { name: /마지막 추정값/ })).toHaveTextContent(/3\.1600.*3\.1720/);
    expect(screen.getByRole('row', { name: /절대 오차/ })).toHaveTextContent(/0\.0184.*0\.0304/);
    choose('100개씩 5회');
    expect(screen.getByRole('row', { name: /마지막 추정값/ })).toHaveTextContent(/3\.3600.*3\.1720/);
  });
});
