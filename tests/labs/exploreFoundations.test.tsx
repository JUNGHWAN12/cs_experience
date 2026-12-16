import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Foundations from '../../src/labs/explore/Foundations';

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function result() {
  return screen.getByRole('status');
}

describe('sorting and encoding activities', () => {
  it('traces comparisons separately from exchanges on the same nearly sorted cards', () => {
    render(<Foundations presetId="basic-compare" />);
    press('두 방법으로 정리하기');
    expect(screen.getByText('비교 28회 · 교환 2회')).toBeVisible();
    expect(screen.getByText('비교 9회 · 교환 2회')).toBeVisible();
    const timeline = screen.getByRole('slider');
    fireEvent.change(timeline, { target: { value: '1' } });
    expect(screen.getAllByText('비교 1회 · 교환 0회')).toHaveLength(2);
  });

  it('partitions once around the reference and preserves order when cutting in half', () => {
    render(<Foundations presetId="divide-conquer" />);
    press('3을 기준으로 나누기');
    expect(screen.getByText(/왼쪽 2장 · 오른쪽 5장/)).toBeVisible();
    expect(screen.getByRole('img', { name: /1 2 3 6 4 7 5 8/ })).toBeVisible();
    press('절반으로 나누기');
    expect(screen.getByText(/왼쪽 4장 · 오른쪽 4장/)).toBeVisible();
    expect(screen.getByRole('img', { name: /8 4 1 6.*2 7 5 3/ })).toBeVisible();
  });

  it('includes the repeat counts in the stored length, even for runs of one', () => {
    render(<Foundations presetId="lossless-rle-huffman" />);
    press('AAAAAAAA 압축');
    expect(result()).toHaveTextContent('1묶음 · 8바이트 → 2바이트');
    press('ABCDEFGH 압축');
    expect(result()).toHaveTextContent('8묶음 · 8바이트 → 16바이트');
    expect(screen.getByText('A8')).toBeVisible();
    expect(screen.getByText('H1')).toBeVisible();
  });

  it('keeps two tones distinct at eight levels and merges them at four', () => {
    render(<Foundations presetId="lossless-vs-lossy" />);
    expect(result()).toHaveTextContent(/80.*112/);
    press('8단계');
    expect(result()).toHaveTextContent(/73.*109/);
    press('4단계');
    expect(result()).toHaveTextContent(/85.*85/);
  });

  it('counts UTF-8 bytes from the typed text as well as the two examples', () => {
    render(<Foundations presetId="digital-bits" />);
    expect(result()).toHaveTextContent('2글자 · 2바이트');
    press('정보 입력');
    expect(result()).toHaveTextContent('2글자 · 6바이트');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'A한' } });
    expect(result()).toHaveTextContent('2글자 · 4바이트');
    // One visible Hangul syllable written as two conjoining jamo.
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '\u1100\u1161' } });
    expect(result()).toHaveTextContent('1글자 · 6바이트');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    expect(result()).toHaveTextContent('0글자 · 0바이트');
  });
});

describe('pathfinding activities', () => {
  it('retains both the short, costly route and the cheap detour', () => {
    render(<Foundations presetId="maze-compare" />);
    press('적게 걷는 길');
    expect(result()).toHaveTextContent('6칸 · 비용 18');
    press('적게 쓰는 길');
    expect(result()).toHaveTextContent('10칸 · 비용 10');
    expect(screen.getByText('6칸 · 비용 18')).toBeVisible();
  });

  it('compares the student prediction against the actual next expansion', () => {
    render(<Foundations presetId="astar-heuristic" />);
    press('A 먼저');
    expect(result()).toHaveTextContent(/내 선택 A.*다음 검사 B/);
    expect(screen.getByText('5 + 5 = 10')).toBeVisible();
    expect(screen.getByText('1 + 7 = 8')).toBeVisible();
    press('B 먼저');
    expect(result()).toHaveTextContent(/내 선택 B.*다음 검사 B/);
  });

  it('solves the corrected board with each clue and replays the path', () => {
    render(<Foundations presetId="eight-puzzle" />);
    press('어긋난 타일 수로 풀기');
    expect(screen.getByText('6수 · 12개 살펴봄')).toBeVisible();
    expect(screen.getByText('처음 6칸')).toBeVisible();
    press('제자리까지 거리로 풀기');
    expect(screen.getByText('6수 · 6개 살펴봄')).toBeVisible();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
    expect(screen.getByRole('img', { name: /1 3 6 4 빈칸 2 7 5 8/ })).toBeVisible();
  });
});

describe('data and growth activities', () => {
  it('removes and restores one night while the median stays fixed', () => {
    render(<Foundations presetId="preprocess-iqr" />);
    expect(result()).toHaveTextContent(/평균 9시간.*중앙값 7시간/);
    press('21시간 빼기');
    expect(result()).toHaveTextContent(/평균 7시간.*중앙값 7시간/);
    press('21시간 넣기');
    expect(result()).toHaveTextContent(/평균 9시간.*중앙값 7시간/);
  });

  it('changes the bar height ratio without changing the data', () => {
    render(<Foundations presetId="viz-distortion-corr" />);
    const chart = within(screen.getByRole('img'));
    expect(chart.getByText('80점')).toBeVisible();
    expect(chart.getByText('85점')).toBeVisible();
    press('75부터 보기');
    expect(result()).toHaveTextContent(/2배.*5점/);
    expect(chart.getByText('80점')).toBeVisible();
    expect(chart.getByText('85점')).toBeVisible();
    press('0부터 보기');
    expect(result()).toHaveTextContent(/1.06배.*5점/);
  });

  it('tracks the chosen unmatched student through both join rules', () => {
    render(<Foundations presetId="table-join" />);
    press('하준');
    press('두 명단에 있는 학생만');
    const joined = within(screen.getByRole('table', { name: '합친 명단' }));
    expect(joined.queryByText('하준')).not.toBeInTheDocument();
    expect(joined.getByText('민지')).toBeVisible();
    press('학생 전원 남기기');
    expect(joined.getByRole('row', { name: /하준.*빈칸/ })).toBeVisible();
    press('민지');
    expect(joined.getByRole('row', { name: /민지.*빈칸/ })).toBeVisible();
    expect(joined.queryByRole('row', { name: /하준.*빈칸/ })).not.toBeInTheDocument();
  });

  it('searches for the same absent value as the card count doubles', () => {
    render(<Foundations presetId="search-compare" />);
    press('16장에서 찾기');
    expect(result()).toHaveTextContent(/15.*16장.*4장/);
    press('32장에서 찾기');
    expect(result()).toHaveTextContent(/15.*32장.*5장/);
    expect(screen.getByText('32 → 16 → 8 → 12 → 14')).toBeVisible();
    expect(screen.getByRole('row', { name: /16장.*16장.*4장/ })).toBeVisible();
    expect(screen.getByRole('row', { name: /32장.*32장.*5장/ })).toBeVisible();
  });

  it('reports how three operation counts grow when the input doubles', () => {
    render(<Foundations presetId="bigo-growth" />);
    press('16개로 늘리기');
    expect(result()).toHaveTextContent(/1배.*2배.*4배/);
    expect(screen.getByText('256회')).toBeVisible();
    press('8개로 줄이기');
    expect(screen.getByText('64회')).toBeVisible();
  });
});

describe('messages and media activities', () => {
  it('moves the most frequent letter while preserving its count', () => {
    render(<Foundations presetId="classical-ciphers" />);
    press('3칸 이동');
    expect(result()).toHaveTextContent(/E 4회.*H 4회/);
    press('7칸 이동');
    expect(result()).toHaveTextContent(/E 4회.*L 4회/);
  });

  it('keeps the private key at the receiver while allowing the public copy to travel', () => {
    render(<Foundations presetId="modern-crypto-hash" />);
    press('같은 열쇠 미리 나누기');
    press('암호문 보내기');
    const sender = within(screen.getByRole('group', { name: '보내는 사람' }));
    const route = within(screen.getByRole('group', { name: '전달 경로' }));
    const receiver = within(screen.getByRole('group', { name: '받는 사람' }));
    expect(sender.getByText('같은 열쇠')).toBeVisible();
    expect(receiver.getByText('같은 열쇠')).toBeVisible();
    expect(route.getByText('암호문')).toBeVisible();
    expect(route.getByText('61')).toBeVisible();
    expect(receiver.getByText('복원 42')).toBeVisible();
    press('열쇠 두 종류');
    expect(sender.queryByText('같은 열쇠')).not.toBeInTheDocument();
    expect(route.queryByText('암호문')).not.toBeInTheDocument();
    press('공개 열쇠 전달하기');
    expect(sender.getByText('공개 열쇠')).toBeVisible();
    expect(route.getByText('공개 열쇠')).toBeVisible();
    press('암호문 보내기');
    expect(route.getByText('암호문')).toBeVisible();
    expect(route.getByText('15')).toBeVisible();
    expect(receiver.getByText('복원 42')).toBeVisible();
    expect(receiver.getByText('개인 열쇠')).toBeVisible();
    expect(route.queryByText('개인 열쇠')).not.toBeInTheDocument();
  });

  it('isolates the effect of walls at 15 m and retains the measurements across media', () => {
    render(<Foundations presetId="wired-wireless" />);
    expect(result()).toHaveTextContent(/2\.4%/);
    press('벽 3개 세우기');
    expect(result()).toHaveTextContent(/25\.4%/);
    press('유선으로 바꾸기');
    expect(result()).toHaveTextContent(/벽 3개.*0%/);
    press('벽 치우기');
    expect(result()).toHaveTextContent(/벽 0개.*0%/);
    expect(screen.getByRole('row', { name: /와이파이.*2\.4%.*25\.4%/ })).toBeVisible();
    expect(screen.getByRole('row', { name: /유선.*0%.*0%/ })).toBeVisible();
  });
});
