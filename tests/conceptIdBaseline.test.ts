import { expect, it } from 'vitest';
import { getConceptById, resolveConceptId } from '../src/data/curriculum';
import baselineJson from './fixtures/concept-id-baseline.json';

const baseline: Record<string, { unitId: string; title: string }> = baselineJson;

it('keeps all 387 baseline concept IDs with the same unit and title', () => {
  expect(Object.keys(baseline)).toHaveLength(387);
  for (const [id, entry] of Object.entries(baseline)) {
    const concept = getConceptById(id);
    expect(concept, id).toBeDefined();
    expect(concept!.id).toBe(id);
    expect(concept!.unitId).toBe(entry.unitId);
    expect(concept!.title).toBe(entry.title);
  }
});

it('resolves baseline IDs unchanged for ?concept=, ?focus= and bookmarks', () => {
  for (const id of Object.keys(baseline)) {
    expect(resolveConceptId(id)).toBe(id);
  }
});
