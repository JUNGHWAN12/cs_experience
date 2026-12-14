import rawCurriculum from './generated/curriculum.json';
import { RELATED_CONCEPT_GROUPS } from './relatedConcepts';
import type {
  Concept,
  ConceptBasis,
  ConceptLevel,
  CurriculumData,
  CurriculumStats,
  Standard,
  Subject,
  SubjectId,
  Unit,
} from '../types/curriculum';

export interface ConceptSearchFilters {
  subjectId?: SubjectId | 'all';
  unitId?: string | 'all';
  basis?: ConceptBasis | 'all';
  level?: ConceptLevel | 'all';
  standardCode?: string;
}

export const curriculum: CurriculumData = rawCurriculum as CurriculumData;
export const curriculumStats: CurriculumStats = curriculum.stats;

const subjectMap = new Map<string, Subject>();
const unitMap = new Map<string, Unit>();
const conceptMap = new Map<string, Concept>();
const standardMap = new Map<string, Standard>();
const allConceptsList: Concept[] = [];

for (const subject of curriculum.subjects) {
  subjectMap.set(subject.id, subject);
  for (const unit of subject.units) {
    unitMap.set(unit.id, unit);
    for (const standard of unit.standards) {
      standardMap.set(standard.code, standard);
    }
    for (const group of unit.groups) {
      for (const concept of group.concepts) {
        conceptMap.set(concept.id, concept);
        allConceptsList.push(concept);
      }
    }
  }
}

const relatedIndex = new Map<string, string[]>();
for (const group of RELATED_CONCEPT_GROUPS) {
  for (const id of group) {
    const others = group.filter((otherId) => otherId !== id);
    const existing = relatedIndex.get(id) ?? [];
    for (const otherId of others) {
      if (!existing.includes(otherId)) {
        existing.push(otherId);
      }
    }
    relatedIndex.set(id, existing);
  }
}

export function resolveConceptId(
  idOrAlias: string,
  aliasMap: Record<string, string> = curriculum.aliases,
): string {
  let current = idOrAlias;
  const visited = new Set<string>();
  while (
    Object.hasOwn(aliasMap, current) &&
    typeof aliasMap[current] === 'string' &&
    aliasMap[current].length > 0 &&
    !visited.has(current)
  ) {
    visited.add(current);
    current = aliasMap[current];
  }
  return current;
}

export function getSubjectById(id: string): Subject | undefined {
  return subjectMap.get(id);
}

export function getUnitById(id: string): Unit | undefined {
  return unitMap.get(id);
}

export function getStandardByCode(code: string): Standard | undefined {
  return standardMap.get(code);
}

export function getConceptById(idOrAlias: string): Concept | undefined {
  const canonicalId = resolveConceptId(idOrAlias);
  return conceptMap.get(canonicalId);
}

export function getAllConcepts(): Concept[] {
  return [...allConceptsList];
}

export function getRelatedConcepts(conceptId: string): Concept[] {
  const canonicalId = resolveConceptId(conceptId);
  const relatedIds = relatedIndex.get(canonicalId);
  if (!relatedIds || relatedIds.length === 0) {
    return [];
  }
  const results: Concept[] = [];
  for (const id of relatedIds) {
    const found = getConceptById(id);
    if (found) {
      results.push(found);
    }
  }
  return results;
}

export function compactStandardCode(code: string): string {
  return code.replace(/\s+/g, '');
}

export function searchConcepts(
  query: string,
  filters?: ConceptSearchFilters,
): Concept[] {
  const normalizedQuery = query.trim().toLowerCase();
  const codeQuery = compactStandardCode(normalizedQuery);
  const standardCode = filters?.standardCode && compactStandardCode(filters.standardCode);

  return allConceptsList.filter((concept) => {
    if (
      filters?.subjectId &&
      filters.subjectId !== 'all' &&
      concept.subjectId !== filters.subjectId
    ) {
      return false;
    }
    if (
      filters?.unitId &&
      filters.unitId !== 'all' &&
      concept.unitId !== filters.unitId
    ) {
      return false;
    }
    if (
      filters?.basis &&
      filters.basis !== 'all' &&
      concept.basis !== filters.basis
    ) {
      return false;
    }
    if (
      filters?.level &&
      filters.level !== 'all' &&
      concept.level !== filters.level
    ) {
      return false;
    }
    if (
      standardCode &&
      !concept.standardRefs.some((ref) => compactStandardCode(ref.code) === standardCode)
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const unit = unitMap.get(concept.unitId);
    const subject = subjectMap.get(concept.subjectId);
    const haystack = [
      concept.title,
      concept.summary,
      concept.groupTitle,
      ...concept.standardRefs.map((r) => r.code),
      unit?.title ?? '',
      unit?.number ?? '',
      subject?.name ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery) || concept.standardRefs.some(
      (ref) => compactStandardCode(ref.code).toLowerCase().includes(codeQuery),
    );
  });
}
