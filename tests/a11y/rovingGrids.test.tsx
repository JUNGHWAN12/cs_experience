import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PathfindingLab from '../../src/labs/pathfinding-lab';
import { MAX_ARRAY_SIZE } from '../../src/labs/search-bigo-lab/engine';
import SearchComparePreset from '../../src/labs/search-bigo-lab/presets/SearchComparePreset';
import { useRovingFocus } from '../../src/lib/rovingFocus';

const runtime = {
  presentationMode: false,
  seed: 7,
  resetSignal: 0,
  onParamsChange: vi.fn(),
  onSummaryChange: vi.fn(),
};

function expectTabStop(buttons: HTMLElement[], index: number) {
  expect(buttons.map(button => button.tabIndex)).toEqual(
    buttons.map((_, i) => i === index ? 0 : -1),
  );
}

function move(key: string, destination: HTMLElement, ctrlKey = false) {
  expect(fireEvent.keyDown(document.activeElement!, { key, ctrlKey })).toBe(false);
  expect(destination).toHaveFocus();
  expect(destination.tabIndex).toBe(0);
}

// jsdom does not dispatch a native button's default click for keyboard events.
function activate(button: HTMLElement, key: 'Enter' | ' ') {
  expect(button).toHaveFocus();
  expect(fireEvent.keyDown(button, { key })).toBe(true);
  if (key === ' ') expect(fireEvent.keyUp(button, { key })).toBe(true);
  fireEvent.click(button, { detail: 0 });
}

it('M-04 roves one maze stop without wrapping', () => {
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  expect(screen.getByText('그리기 도구 선택 후 방향키로 이동 · Space 또는 Enter로 적용')).toHaveClass('break-keep');
  const grid = within(screen.getByRole('grid', { name: /미로 격자/ }));
  const cells = grid.getAllByRole('button');
  expect(grid.getAllByRole('row')).toHaveLength(11);
  expect(grid.getAllByRole('gridcell')).toHaveLength(165);
  expect(cells).toHaveLength(165);
  expectTabStop(cells, 0);

  act(() => cells[0].focus());
  move('ArrowLeft', cells[0]);
  move('ArrowUp', cells[0]);
  move('ArrowRight', cells[1]);
  expectTabStop(cells, 1);
  move('ArrowDown', cells[16]);
  move('Home', cells[15]);
  move('ArrowLeft', cells[15]);
  move('End', cells[29]);
  move('ArrowRight', cells[29]);
  move('End', cells[164], true);
  move('ArrowDown', cells[164]);
  move('Home', cells[0], true);
  act(() => cells[24].focus());
  act(() => cells[24].blur());
  expectTabStop(cells, 24);
});

it('M-04 paints with Enter and Space', () => {
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  const cells = within(screen.getByRole('grid')).getAllByRole('button');
  act(() => cells[0].focus());
  move('ArrowRight', cells[1]);
  expect(cells[1]).toHaveAccessibleName('1행 2열, 빈 칸');
  activate(cells[1], 'Enter');
  expect(cells[1]).toHaveAccessibleName('1행 2열, 벽');
  expect(screen.getByRole('status')).toHaveTextContent('1행 2열, 벽');
  move('ArrowLeft', cells[0]);
  activate(cells[0], ' ');
  expect(cells[0]).toHaveAccessibleName('1행 1열, 벽');
  fireEvent.pointerDown(cells[2]);
  fireEvent.pointerUp(cells[2]);
  expect(cells[2]).toHaveAccessibleName('1행 3열, 벽');
  expect(screen.getByRole('status')).not.toHaveTextContent('1행 3열');
});

it('M-04 resumes keyboard painting at the last pointer cell', () => {
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  // The default maze already has a wall at (2, 5).
  const clear = screen.getByRole('button', { name: '빈 격자 만들기' });
  act(() => clear.focus());
  fireEvent.click(clear);
  const cells = within(screen.getByRole('grid')).getAllByRole('button');
  fireEvent.pointerDown(cells[3]);
  fireEvent.pointerUp(cells[3]);
  expectTabStop(cells, 3);
  expect(clear).toHaveFocus();
  act(() => cells[1].focus());
  fireEvent.pointerDown(cells[34]);
  fireEvent.pointerUp(cells[34]);
  expectTabStop(cells, 34);
  expect(cells[34]).toHaveFocus();
  expect(cells[34]).toHaveAccessibleName('3행 5열, 벽');
  expect(cells[35]).toHaveAccessibleName('3행 6열, 빈 칸');
  move('ArrowRight', cells[35]);
  activate(cells[35], ' ');
  expect(cells[35]).toHaveAccessibleName('3행 6열, 벽');
  expect(cells[2]).toHaveAccessibleName('1행 3열, 빈 칸');
  fireEvent.pointerDown(cells[36]);
  fireEvent.pointerEnter(cells[37]);
  fireEvent.pointerUp(cells[37]);
  expectTabStop(cells, 37);
  expect(cells[37]).toHaveFocus();
});

it('M-04 keeps one status for edits and path transitions with the warning below the maze', () => {
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  const grid = screen.getByRole('grid');
  const status = screen.getByRole('status');
  expect(status).toHaveAttribute('aria-atomic', 'true');
  expect(status).toBeEmptyDOMElement();
  // Enclose the start at (5, 2), completing the wall by keyboard.
  for (const id of ['4-2', '6-2', '5-1']) {
    const cell = screen.getByTestId(`grid-cell-${id}`);
    fireEvent.pointerDown(cell);
    fireEvent.pointerUp(cell);
  }
  expect(status).toBeEmptyDOMElement();
  const lastWall = screen.getByTestId('grid-cell-5-3');
  act(() => lastWall.focus());
  activate(lastWall, ' ');
  const warning = screen.getByText(/도달할 수 있는 경로가 없습니다/);
  expect(grid.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('6행 4열, 벽');
  expect(status).toHaveTextContent('경로가 막혔습니다');
  const next = screen.getByTestId('grid-cell-5-4');
  move('ArrowRight', next);
  activate(next, 'Enter');
  expect(status).toHaveTextContent(/^6행 5열, 벽$/);
  expect(warning).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '지우개' }));
  act(() => lastWall.focus());
  activate(lastWall, ' ');
  expect(warning).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('6행 4열, 빈 칸');
  expect(status).toHaveTextContent('경로가 다시 열렸습니다');

  // Pointer-only drawing shows the warning without announcing each drag.
  fireEvent.click(screen.getByRole('button', { name: '벽 그리기' }));
  fireEvent.pointerDown(lastWall);
  fireEvent.pointerUp(lastWall);
  expect(screen.getByText(/도달할 수 있는 경로가 없습니다/)).toBeInTheDocument();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).not.toHaveTextContent('경로가 막혔습니다');
});

it('M-04 displays the same one-based coordinates in playback, A* inspector and grid', () => {
  const onPlaybackChange = vi.fn();
  render(<PathfindingLab {...runtime} presetId="astar-heuristic" onPlaybackChange={onPlaybackChange} />);
  expect(screen.getByText(/현재 단계/)).toHaveTextContent('6행 3열');
  expect(screen.getByTestId('grid-cell-5-2')).toHaveAccessibleName('6행 3열, 시작점');
  expect(onPlaybackChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ stepLabel: expect.stringContaining('6행 3열') }),
  );
});

function renderArrays() {
  render(
    <SearchComparePreset
      {...runtime}
      presetId="search-compare"
      initialParams={{ size: MAX_ARRAY_SIZE, targetIndex: 10 }}
    />,
  );
  return [/선형 탐색 정렬 배열/, /이진 탐색 정렬 배열/].map(name =>
    within(screen.getByRole('group', { name })).getAllByRole('button'),
  );
}

it('M-05 keeps independent array stops across resizing', () => {
  const [linear, binary] = renderArrays();
  const hints = screen.getAllByText('좌우 방향키로 이동 · Space 또는 Enter로 목표 선택');
  expect(hints).toHaveLength(2);
  for (const hint of hints) expect(hint).toHaveClass('break-keep');
  const last = MAX_ARRAY_SIZE - 1;
  for (const tiles of [linear, binary]) {
    expect(tiles).toHaveLength(MAX_ARRAY_SIZE);
    expectTabStop(tiles, 0);
    act(() => tiles[0].focus());
    move('ArrowLeft', tiles[0]);
    move('ArrowRight', tiles[1]);
    expectTabStop(tiles, 1);
    move('End', tiles[last]);
    move('ArrowRight', tiles[last]);
  }
  move('Home', binary[0]);
  move('ArrowRight', binary[1]);
  expectTabStop(linear, last);
  expectTabStop(binary, 1);
  fireEvent.change(screen.getByRole('slider', { name: '배열 크기' }), { target: { value: '8' } });
  expectTabStop(linear.slice(0, 8), 7);
  expectTabStop(binary.slice(0, 8), 1);
});

function checkShortcuts(buttons: HTMLElement[]) {
  act(() => buttons[1].focus());
  for (const shortcut of [
    { key: 'ArrowLeft', altKey: true },
    { key: 'ArrowRight', metaKey: true },
    { key: 'ArrowRight', ctrlKey: true },
    { key: 'Home', altKey: true, ctrlKey: true },
  ]) {
    expect(fireEvent.keyDown(buttons[1], shortcut)).toBe(true);
    expect(buttons[1]).toHaveFocus();
    expectTabStop(buttons, 1);
  }
  move('End', buttons[buttons.length - 1], true);
  move('Home', buttons[0], true);
}

it('M-04 leaves modified maze arrows to the browser', () => {
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  checkShortcuts(within(screen.getByRole('grid')).getAllByRole('button'));
});

it('M-05 leaves modified search arrows to the browser', () => {
  for (const row of renderArrays()) checkShortcuts(row);
});

it('handles 64 buttons and leaves vertical keys free on a single row', () => {
  function Row() {
    const { buttonProps } = useRovingFocus(64);
    return Array.from({ length: 64 }, (_, i) => (
      <button key={i} {...buttonProps(i)}>{i}</button>
    ));
  }
  render(<Row />);
  const buttons = screen.getAllByRole('button');
  act(() => buttons[0].focus());
  move('End', buttons[63]);
  expectTabStop(buttons, 63);
  for (const key of ['ArrowUp', 'ArrowDown', 'Tab']) {
    expect(fireEvent.keyDown(buttons[63], { key })).toBe(true);
  }
});

it('M-05 selects targets with Enter and Space', () => {
  const [linear, binary] = renderArrays();
  act(() => linear[0].focus());
  move('ArrowRight', linear[1]);
  expect(linear[10]).toHaveAttribute('aria-pressed', 'true');
  activate(linear[1], 'Enter');
  expect(screen.getByRole('status')).toHaveTextContent(/목표.*인덱스 1,/);
  for (const row of [linear, binary]) {
    expect(row[1]).toHaveAttribute('aria-pressed', 'true');
    expect(row[10]).toHaveAttribute('aria-pressed', 'false');
  }
  act(() => binary[3].focus());
  activate(binary[3], ' ');
  expect(linear[3]).toHaveAttribute('aria-pressed', 'true');
  expect(binary[3]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(linear[2], { detail: 1 });
  expect(binary[2]).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).not.toHaveTextContent(/인덱스 2,/);
});
