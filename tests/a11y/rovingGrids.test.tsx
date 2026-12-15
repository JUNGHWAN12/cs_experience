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
  expect(cells[1]).toHaveAccessibleName('격자 (0, 1) 빈 칸');
  activate(cells[1], 'Enter');
  expect(cells[1]).toHaveAccessibleName('격자 (0, 1) 벽');
  expect(screen.getByRole('status')).toHaveTextContent(/0, 1.*벽/);
  move('ArrowLeft', cells[0]);
  activate(cells[0], ' ');
  expect(cells[0]).toHaveAccessibleName('격자 (0, 0) 벽');
  fireEvent.pointerDown(cells[2]);
  fireEvent.pointerUp(cells[2]);
  expect(cells[2]).toHaveAccessibleName('격자 (0, 2) 벽');
  expect(screen.getByRole('status')).not.toHaveTextContent(/0, 2/);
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

it('handles 64 buttons and leaves vertical keys free on a single row', () => {
  function Row() {
    const buttonProps = useRovingFocus(64);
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
