import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConceptRow } from '../src/components/ConceptRow';
import { getConceptById } from '../src/data/curriculum';

it('opens the floating-point ConceptRow link at types-and-arrays with the concept ID', () => {
  const concept = getConceptById('sys-6-1-silsu-pyohyeongwa-ocha')!;
  render(
    <MemoryRouter>
      <ConceptRow concept={concept} isBookmarked={false} onToggleBookmark={vi.fn()} />
    </MemoryRouter>,
  );

  const link = screen.getByRole('link', { name: '맞춤 체험' });
  const url = new URL(link.getAttribute('href')!, window.location.origin);
  expect(url.pathname).toBe('/lab/programming-basics-lab');
  expect(url.searchParams.get('preset')).toBe('types-and-arrays');
  expect(url.searchParams.get('concept')).toBe(concept.id);
});
