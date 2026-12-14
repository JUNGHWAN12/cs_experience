export type SubjectId =
  | 'info'
  | 'ai-basics'
  | 'data-science'
  | 'sw-life'
  | 'info-science'
  | 'computer-systems';

export type SubjectCode = 'INFO' | 'AI' | 'DATA' | 'SW' | 'CS' | 'SYS';

export type ConceptBasis = '명시' | '확장';

export type ConceptLevel = '기본' | '심화';

export interface StandardRef {
  code: string;
  relation: 'direct' | 'linked';
}

export interface Standard {
  code: string;
  text: string;
  unitId: string;
  subjectId: SubjectId;
}

export interface Concept {
  id: string;
  title: string;
  summary: string;
  basis: ConceptBasis;
  level: ConceptLevel;
  unitId: string;
  subjectId: SubjectId;
  groupCode: string;
  groupTitle: string;
  standardRefs: StandardRef[];
}

export interface ConceptGroup {
  code: string;
  title: string;
  unitId: string;
  standardRefs: StandardRef[];
  concepts: Concept[];
}

export interface Unit {
  id: string;
  number: string;
  title: string;
  subjectId: SubjectId;
  standards: Standard[];
  notes: string[];
  groups: ConceptGroup[];
  conceptCount: number;
}

export interface Subject {
  id: SubjectId;
  number: string;
  code: SubjectCode;
  name: string;
  category: string;
  units: Unit[];
  standardCount: number;
  conceptCount: number;
}

export interface CurriculumStats {
  subjectCount: number;
  unitCount: number;
  standardCount: number;
  conceptCount: number;
  basisCounts: Record<ConceptBasis, number>;
  levelCounts: Record<ConceptLevel, number>;
  groupCount: number;
}

export interface CurriculumData {
  subjects: Subject[];
  stats: CurriculumStats;
  aliases: Record<string, string>;
}

export interface ConceptIdLockEntry {
  unitId: string;
  title: string;
}

export interface ConceptIdLock {
  version: 1;
  entries: Record<string, ConceptIdLockEntry>;
  aliases: Record<string, string>;
}

export interface ContentElements {
  knowledge: string[];
  process: string[];
  attitude: string[];
}

export type CurriculumKind = 'general' | 'vocational';

export interface UnitCurriculumMeta {
  unitId: string;
  kind?: CurriculumKind;
  learningElements?: string[];
  hasOfficialPdf: boolean;
  coreIdeas: string[];
  contentElements: ContentElements;
  sourceCitation: string;
  pdfNotice?: string;
}

export interface SubjectMeta {
  subjectId: SubjectId;
  kind?: CurriculumKind;
  natureSummary: string;
  goals: string[];
  hasOfficialPdf: boolean;
  sourceCitation: string;
}

export interface UnitOfficialCommentary {
  unitId: string;
  kind?: CurriculumKind;
  hasOfficialPdf: boolean;
  sourceCitation: string;
  pdfNotice?: string;
  standards: Record<string, string>;
  considerations: string[];
}
