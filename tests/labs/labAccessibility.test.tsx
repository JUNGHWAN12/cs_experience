import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LabShell } from '../../src/components/LabShell';
import { getLabById } from '../../src/labs/registry';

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
