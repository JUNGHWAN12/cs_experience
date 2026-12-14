import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LabShell } from '../../src/components/LabShell';
import { getLabById } from '../../src/labs/registry';
import DataPrepVizLab from '../../src/labs/data-prep-viz-lab';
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

it('keeps 44px scatter targets when scaled and synchronizes pointer and list selections', () => {
  let resize: (width: number) => void;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) {
      resize = (width) => callback(
        [{ contentRect: { width } } as ResizeObserverEntry],
        this as ResizeObserver,
      );
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  render(<DataPrepVizLab {...runtime} presetId="viz-distortion-corr" />);
  const plot = screen.getByRole('group', { name: '상관관계 산점도' });
  const points = within(plot).getAllByRole('button');
  const picker = screen.getByRole('combobox', { name: '산점도 지점 선택' });
  expect(picker).toHaveClass('min-w-[44px]', 'min-h-[44px]');
  expect(within(picker).getAllByRole('option')).toHaveLength(points.length + 1);
  for (const width of [500, 240]) {
    act(() => resize(width));
    for (const point of points) {
      const hit = point.querySelector('circle[fill="transparent"]')!;
      expect(Number(hit.getAttribute('r')) * 2 * width / 480).toBeGreaterThanOrEqual(44);
    }
  }

  fireEvent.change(picker, { target: { value: '1' } });
  expect(points[1]).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/선택 지점:/)).toHaveTextContent('7/02');

  // Even if a later hit circle receives the click, use the closest point.
  plot.getBoundingClientRect = () => new DOMRect(0, 0, 240, 130);
  const first = points[0].querySelector('circle')!;
  fireEvent.click(points[1], {
    detail: 1,
    clientX: Number(first.getAttribute('cx')) / 2,
    clientY: Number(first.getAttribute('cy')) / 2,
  });
  expect(picker).toHaveValue('0');
  expect(points[0]).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/선택 지점:/)).toHaveTextContent('7/01');
});
