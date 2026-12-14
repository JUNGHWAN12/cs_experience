import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LabShell } from '../../src/components/LabShell';
import { getLabById } from '../../src/labs/registry';
import PathfindingLab from '../../src/labs/pathfinding-lab';
import tokens from '../../src/styles/tokens.css?raw';
import TypesAndArraysPreset from '../../src/labs/programming-basics-lab/presets/TypesAndArraysPreset';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('uses named desktop regions and preserves the selected mobile tab across resizes', () => {
  const query = Object.assign(new EventTarget(), { matches: true });
  const matchMedia = vi.fn(() => query);
  vi.stubGlobal('matchMedia', matchMedia);
  const lab = getLabById('sorting-lab')!;
  const { unmount } = render(
    <MemoryRouter>
      <LabShell
        lab={lab}
        preset={lab.presets[0]}
        presentationMode={false}
        onTogglePresentation={vi.fn()}
        onSelectPreset={vi.fn()}
        onReset={vi.fn()}
        playback={null}
        summary={null}
        shareUrl=""
      >
        <div />
      </LabShell>
    </MemoryRouter>,
  );
  expect(matchMedia).toHaveBeenCalledWith('(min-width: 64rem)');
  const sidebar = within(screen.getByRole('complementary'));
  const resize = (matches: boolean) => {
    query.matches = matches;
    act(() => { query.dispatchEvent(new Event('change')); });
  };
  expect(sidebar.queryByRole('tablist')).toBeNull();
  expect(sidebar.queryByRole('tabpanel', { hidden: true })).toBeNull();
  for (const name of ['현재 프리셋 안내', '탐구 미션', '관련 단원 · 개념']) {
    expect(sidebar.getByRole('region', { name })).not.toHaveAttribute('aria-labelledby');
  }

  resize(false);
  const missions = sidebar.getByRole('tab', { selected: true });
  fireEvent.keyDown(missions, { key: 'ArrowRight' });
  expect(sidebar.getByRole('tabpanel')).toHaveAccessibleName('관련 개념');
  resize(true);
  expect(sidebar.getAllByRole('region')).toHaveLength(3);
  resize(false);
  expect(sidebar.getByRole('tab', { selected: true })).toHaveAccessibleName('관련 개념');
  unmount();
});

const runtime = {
  presentationMode: false,
  seed: 7,
  resetSignal: 0,
  onParamsChange: vi.fn(),
  onSummaryChange: vi.fn(),
};

it('links all programming mode tabs and moves selection and focus together', () => {
  render(<TypesAndArraysPreset {...runtime} presetId="types-and-arrays" />);
  const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
  expect(tabs).toHaveLength(3);
  for (const tab of tabs) {
    const panel = document.getElementById(tab.getAttribute('aria-controls')!);
    expect(panel).toHaveAttribute('role', 'tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tab.id);
  }

  function checkActive(index: number) {
    expect(tabs.filter(tab => tab.tabIndex === 0)).toEqual([tabs[index]]);
    expect(screen.getByRole('tab', { selected: true })).toBe(tabs[index]);
    expect(screen.getByRole('tabpanel').id).toBe(tabs[index].getAttribute('aria-controls'));
  }

  checkActive(0);
  for (const [key, index] of [
    ['ArrowLeft', 2], ['ArrowRight', 0], ['ArrowRight', 1], ['End', 2], ['Home', 0],
  ] as const) {
    fireEvent.keyDown(screen.getByRole('tab', { selected: true }), { key });
    checkActive(index);
    expect(tabs[index]).toHaveFocus();
  }
  fireEvent.click(tabs[1]);
  checkActive(1);
});

it('allows swiping a touch maze without painting and fits 15 non-overlapping cells', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(any-pointer: coarse)' }));
  render(<PathfindingLab {...runtime} presetId="maze-compare" />);
  const grid = screen.getByTestId('pathfinding-grid');
  const scrollTool = screen.getByRole('button', { name: /화면 이동/ });
  const cell = screen.getByTestId('grid-cell-0-0');
  expect(grid.parentElement).toHaveClass('overflow-x-auto');
  expect(grid).toHaveClass('gap-[2px]', 'touch-auto');
  expect(grid.style.gridTemplateColumns).toBe('repeat(15, minmax(44px, 1fr))');
  expect(parseFloat(grid.style.minWidth)).toBeGreaterThanOrEqual(15 * 44 + 14 * 2);
  expect(cell).toHaveClass('min-h-[44px]');
  expect(scrollTool).toHaveAttribute('aria-pressed', 'true');
  const initial = cell.getAttribute('aria-label');
  expect(cell).toBeDisabled();
  expect(fireEvent.pointerDown(cell)).toBe(true);
  fireEvent.pointerMove(grid);
  fireEvent.pointerUp(grid);
  expect(cell).toHaveAttribute('aria-label', initial);

  fireEvent.click(screen.getByRole('button', { name: /가중치 \(비용 5\)/ }));
  expect(grid).toHaveClass('touch-canvas');
  expect(tokens).toMatch(/\.touch-canvas\s*\{\s*touch-action:\s*none;/);
  expect(cell).toBeEnabled();
  fireEvent.pointerDown(cell);
  fireEvent.pointerUp(grid);
  expect(cell).toHaveAttribute('aria-label', '격자 (0, 0) 가중치 5');
  fireEvent.click(scrollTool);
  expect(grid).not.toHaveClass('touch-canvas');
  expect(cell).toBeDisabled();
});
