import { expect, it } from 'vitest';
import { getAllConcepts, getSubjectById } from '../src/data/curriculum';
import rawLock from '../src/data/concept-id-lock.json';
import type { ConceptIdLock } from '../src/types/curriculum';

it('every generated concept ID is recorded in the lock file', () => {
  const lock = rawLock as ConceptIdLock;
  for (const c of getAllConcepts()) {
    expect(lock.entries[c.id], c.id).toEqual({ unitId: c.unitId, title: c.title });
  }
});

it('computer-systems units have the official structure', () => {
  const subject = getSubjectById('computer-systems')!;
  expect(subject).toBeDefined();
  expect(subject.category).toBe('정보·통신 전문 교과 · 전공 일반 과목');
  expect(subject.units.map((u) => [u.id, u.standards.length])).toEqual([
    ['6-1', 3],
    ['6-2', 3],
    ['6-3', 6],
    ['6-4', 5],
  ]);
  expect(subject.conceptCount).toBeGreaterThanOrEqual(50);
  expect(subject.conceptCount).toBeLessThanOrEqual(80);
  const concepts = subject.units.flatMap((u) => u.groups.flatMap((g) => g.concepts));
  expect(concepts.every((c) => c.id.startsWith('sys-6-'))).toBe(true);
});
