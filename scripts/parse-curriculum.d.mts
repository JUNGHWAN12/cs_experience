import type { ConceptIdLock, CurriculumData } from '../src/types/curriculum';

export const CURRICULUM_INVARIANTS: { subjects: number; units: number; standards: number };

export interface ParseCurriculumOptions {
  validateInvariants?: boolean;
}

export function parseCurriculumMarkdown(
  markdown: string,
  lockData?: ConceptIdLock,
  options?: ParseCurriculumOptions,
): { data: CurriculumData; nextLock: ConceptIdLock };
