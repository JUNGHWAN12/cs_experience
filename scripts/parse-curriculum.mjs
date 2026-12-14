import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SUBJECT_DEFS = {
  '1': { id: 'info', number: '01', code: 'INFO', short: 'info' },
  '2': { id: 'ai-basics', number: '02', code: 'AI', short: 'ai' },
  '3': { id: 'data-science', number: '03', code: 'DATA', short: 'data' },
  '4': { id: 'sw-life', number: '04', code: 'SW', short: 'sw' },
  '5': { id: 'info-science', number: '05', code: 'CS', short: 'cs' },
  '6': { id: 'computer-systems', number: '06', code: 'SYS', short: 'sys' },
};

export const CURRICULUM_INVARIANTS = { subjects: 6, units: 26, standards: 115 };

const VALID_BASES = new Set(['명시', '확장']);
const VALID_LEVELS = new Set(['기본', '심화']);
const FORBIDDEN_PRIVATE_PHRASES = ['첨부하신', '2026학년도 2학기'];

const CHOSEONG = [
  'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp',
  's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h',
];
const JUNGSEONG = [
  'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye',
  'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we',
  'wi', 'yu', 'eu', 'ui', 'i',
];
const JONGSEONG = [
  '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k',
  'm', 'p', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't',
  't', 'ng', 't', 't', 'k', 't', 'p', 't',
];

function romanizeHangul(text) {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const cho = Math.floor(offset / 588);
      const jung = Math.floor((offset % 588) / 28);
      const jong = offset % 28;
      out += CHOSEONG[cho] + JUNGSEONG[jung] + JONGSEONG[jong];
    } else {
      out += ch;
    }
  }
  return out;
}

function toAsciiSlug(raw) {
  const romanized = romanizeHangul(raw)
    .replace(/\*/g, ' star ')
    .replace(/['’]/g, '')
    .toLowerCase();

  return romanized
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function slugifyConceptTitle(title) {
  // Prefer pure-ASCII parenthetical English term when present (e.g., "퀵 정렬 (Quick Sort)" -> "quick-sort")
  const asciiParenMatch = title.match(/\(([A-Za-z0-9][A-Za-z0-9\s\-_./'*·⋅&]*)\)/);
  if (asciiParenMatch) {
    const candidate = toAsciiSlug(asciiParenMatch[1]);
    if (candidate.length >= 2) {
      return candidate;
    }
  }
  const fallback = toAsciiSlug(title);
  return fallback || 'concept';
}

function parseStandardRefs(rawBracketContent, unitStandardCodes, unitId, groupLabel) {
  const parts = rawBracketContent
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error(`Empty standard references in unit ${unitId} group "${groupLabel}"`);
  }

  return parts.map((token) => {
    const match = token.match(/^(.+?)(?:\s+(연계))?$/);
    if (!match) {
      throw new Error(
        `Invalid standard reference "${token}" in unit ${unitId} group "${groupLabel}"`,
      );
    }
    const code = match[1];
    const relation = match[2] === '연계' ? 'linked' : 'direct';

    if (!unitStandardCodes.has(code)) {
      throw new Error(
        `Unknown standard code "${code}" referenced in unit ${unitId} group "${groupLabel}"`,
      );
    }
    return { code, relation };
  });
}

function normalizeLockData(lockData) {
  if (!lockData || typeof lockData !== 'object') {
    return { version: 1, entries: {}, aliases: {} };
  }
  return {
    version: 1,
    entries: { ...(lockData.entries ?? {}) },
    aliases: { ...(lockData.aliases ?? {}) },
  };
}

/**
 * Parse curriculum markdown into structured CurriculumData and updated ConceptIdLock.
 *
 * @param {string} markdown
 * @param {{ version: 1, entries: Record<string, { unitId: string, title: string }>, aliases: Record<string, string> }} [lockData]
 * @param {{ validateInvariants?: boolean }} [options]
 */
export function parseCurriculumMarkdown(markdown, lockData, options = {}) {
  const { validateInvariants = true } = options;

  if (typeof markdown !== 'string' || markdown.trim().length === 0) {
    throw new Error('Curriculum markdown input must be a non-empty string');
  }

  for (const forbidden of FORBIDDEN_PRIVATE_PHRASES) {
    if (markdown.includes(forbidden)) {
      throw new Error(
        `Private assessment phrase "${forbidden}" detected in curriculum markdown`,
      );
    }
  }

  const normalizedLock = normalizeLockData(lockData);
  const lockLookup = new Map();
  const usedIds = new Set();

  for (const [id, entry] of Object.entries(normalizedLock.entries)) {
    usedIds.add(id);
    if (entry && entry.unitId && entry.title) {
      lockLookup.set(`${entry.unitId}::${entry.title}`, id);
    }
  }
  for (const oldId of Object.keys(normalizedLock.aliases)) {
    usedIds.add(oldId);
  }

  const nextLock = {
    version: 1,
    entries: { ...normalizedLock.entries },
    aliases: { ...normalizedLock.aliases },
  };

  const lines = markdown.split(/\r?\n/);
  const subjects = [];
  const globalStandardCodes = new Set();

  let currentSubject = null;
  let currentSubjectShort = '';
  let awaitingSubjectCategory = false;
  let currentUnit = null;
  let currentUnitStandardCodes = new Set();
  let currentUnitConceptTitles = new Set();
  let currentSection = null; // 'standards' | 'concepts' | null
  let currentGroup = null;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (line.length === 0 || line === '---') {
      continue;
    }

    // Subject heading: ## 1. 정보
    if (line.startsWith('## ')) {
      const subjectMatch = line.match(/^##\s+(\d+)\.\s+(.+)$/);
      if (subjectMatch) {
        const rawNum = subjectMatch[1];
        const def = SUBJECT_DEFS[rawNum];
        if (!def) {
          throw new Error(`Unsupported subject number "${rawNum}" at line ${i + 1}`);
        }
        currentSubject = {
          id: def.id,
          number: def.number,
          code: def.code,
          name: subjectMatch[2].trim(),
          category: '',
          units: [],
          standardCount: 0,
          conceptCount: 0,
        };
        currentSubjectShort = def.short;
        awaitingSubjectCategory = true;
        currentUnit = null;
        currentSection = null;
        currentGroup = null;
        subjects.push(currentSubject);
      } else {
        // Non-subject H2 (일러두기, 전체 구성, 참고한 자료)
        currentSubject = null;
        awaitingSubjectCategory = false;
        currentUnit = null;
        currentSection = null;
        currentGroup = null;
      }
      continue;
    }

    if (!currentSubject) {
      continue;
    }

    // Subject summary subtitle line right under ## N. Name
    if (awaitingSubjectCategory && !line.startsWith('#')) {
      currentSubject.category = line.replace(/\s*·\s*단원\s*\d+개.*$/, '').trim();
      awaitingSubjectCategory = false;
      continue;
    }

    // Unit heading: ### 1-1. 컴퓨팅 시스템
    if (line.startsWith('### ')) {
      awaitingSubjectCategory = false;
      const unitMatch = line.match(/^###\s+(\d+-\d+)\.\s+(.+)$/);
      if (!unitMatch) {
        throw new Error(`Invalid unit heading "${line}" at line ${i + 1}`);
      }
      currentUnit = {
        id: unitMatch[1],
        number: unitMatch[1],
        title: unitMatch[2].trim(),
        subjectId: currentSubject.id,
        standards: [],
        notes: [],
        groups: [],
        conceptCount: 0,
      };
      currentUnitStandardCodes = new Set();
      currentUnitConceptTitles = new Set();
      currentSection = null;
      currentGroup = null;
      currentSubject.units.push(currentUnit);
      continue;
    }

    if (!currentUnit) {
      continue;
    }

    // Unit subsections
    if (line === '#### 성취기준') {
      currentSection = 'standards';
      currentGroup = null;
      continue;
    }
    if (line === '#### 세부 개념') {
      currentSection = 'concepts';
      currentGroup = null;
      continue;
    }

    // Unit curriculum scope note: > ※ ...
    if (line.startsWith('>')) {
      const noteMatch = line.match(/^>\s*(?:※\s*)?(.+)$/);
      if (noteMatch) {
        const noteText = noteMatch[1].trim();
        if (noteText.length > 0) {
          currentUnit.notes.push(noteText);
        }
      }
      continue;
    }

    // Standard bullet item
    if (currentSection === 'standards' && line.startsWith('-')) {
      const stdMatch = line.match(/^-\s+\*\*\[([^\]]+)\]\*\*\s+(.+)$/);
      if (!stdMatch) {
        throw new Error(`Invalid standard entry "${line}" at line ${i + 1}`);
      }
      const code = stdMatch[1].trim();
      const text = stdMatch[2].trim();
      if (globalStandardCodes.has(code)) {
        throw new Error(`Duplicate standard code "${code}" at line ${i + 1}`);
      }
      globalStandardCodes.add(code);
      currentUnitStandardCodes.add(code);
      currentUnit.standards.push({
        code,
        text,
        unitId: currentUnit.id,
        subjectId: currentSubject.id,
      });
      continue;
    }

    // Concept group heading: ##### A. 네트워크 [12정01-01]
    if (currentSection === 'concepts' && line.startsWith('##### ')) {
      const groupMatch = line.match(/^#####\s+([A-Z])\.\s+(.+?)\s*\[([^\]]+)\]\s*$/);
      if (!groupMatch) {
        throw new Error(`Invalid concept group heading "${line}" at line ${i + 1}`);
      }
      const groupCode = groupMatch[1];
      const groupTitle = groupMatch[2].trim();
      const standardRefs = parseStandardRefs(
        groupMatch[3],
        currentUnitStandardCodes,
        currentUnit.id,
        `${groupCode}. ${groupTitle}`,
      );

      currentGroup = {
        code: groupCode,
        title: groupTitle,
        unitId: currentUnit.id,
        standardRefs,
        concepts: [],
      };
      currentUnit.groups.push(currentGroup);
      continue;
    }

    // Concept table row
    if (currentSection === 'concepts' && line.startsWith('|')) {
      if (!currentGroup) {
        throw new Error(
          `Concept table row found before any concept group heading in unit ${currentUnit.id} at line ${i + 1}`,
        );
      }
      if (
        line.startsWith('| 세부 개념 |') ||
        /^\|[\s:|-]+\|$/.test(line)
      ) {
        continue;
      }

      const rawCells = line.split('|');
      if (rawCells.length < 6) {
        throw new Error(
          `Malformed concept table row "${line}" at line ${i + 1}`,
        );
      }
      const cells = rawCells.slice(1, -1).map((cell) => cell.trim());
      if (cells.length !== 4) {
        throw new Error(
          `Expected 4 columns in concept row "${line}" at line ${i + 1}, got ${cells.length}`,
        );
      }

      const [title, summary, basis, level] = cells;
      if (!title || !summary) {
        throw new Error(
          `Empty concept title or summary in unit ${currentUnit.id} at line ${i + 1}`,
        );
      }
      if (!VALID_BASES.has(basis)) {
        throw new Error(
          `Invalid 근거 "${basis}" for concept "${title}" in unit ${currentUnit.id} at line ${i + 1}`,
        );
      }
      if (!VALID_LEVELS.has(level)) {
        throw new Error(
          `Invalid 수준 "${level}" for concept "${title}" in unit ${currentUnit.id} at line ${i + 1}`,
        );
      }
      if (currentUnitConceptTitles.has(title)) {
        throw new Error(
          `Duplicate concept title "${title}" within unit ${currentUnit.id} at line ${i + 1}`,
        );
      }
      currentUnitConceptTitles.add(title);

      const lockKey = `${currentUnit.id}::${title}`;
      let conceptId = lockLookup.get(lockKey);
      if (!conceptId) {
        const baseId = `${currentSubjectShort}-${currentUnit.id}-${slugifyConceptTitle(title)}`;
        conceptId = baseId;
        let suffix = 2;
        while (usedIds.has(conceptId)) {
          conceptId = `${baseId}-${suffix}`;
          suffix += 1;
        }
        usedIds.add(conceptId);
        lockLookup.set(lockKey, conceptId);
      }

      nextLock.entries[conceptId] = {
        unitId: currentUnit.id,
        title,
      };

      currentGroup.concepts.push({
        id: conceptId,
        title,
        summary,
        basis,
        level,
        unitId: currentUnit.id,
        subjectId: currentSubject.id,
        groupCode: currentGroup.code,
        groupTitle: currentGroup.title,
        standardRefs: currentGroup.standardRefs.map((ref) => ({ ...ref })),
      });
    }
  }

  // Compute dynamic counts and structural totals
  let unitCount = 0;
  let standardCount = 0;
  let groupCount = 0;
  let conceptCount = 0;
  const basisCounts = { 명시: 0, 확장: 0 };
  const levelCounts = { 기본: 0, 심화: 0 };

  for (const subject of subjects) {
    let subjectStandards = 0;
    let subjectConcepts = 0;

    for (const unit of subject.units) {
      unitCount += 1;
      subjectStandards += unit.standards.length;
      standardCount += unit.standards.length;

      let unitConcepts = 0;
      for (const group of unit.groups) {
        groupCount += 1;
        if (group.concepts.length === 0) {
          throw new Error(
            `Concept group ${group.code} ("${group.title}") in unit ${unit.id} has no concepts`,
          );
        }
        for (const concept of group.concepts) {
          unitConcepts += 1;
          conceptCount += 1;
          basisCounts[concept.basis] += 1;
          levelCounts[concept.level] += 1;
        }
      }

      if (unit.standards.length === 0) {
        throw new Error(`Unit ${unit.id} ("${unit.title}") has no standards`);
      }
      if (unit.groups.length === 0) {
        throw new Error(`Unit ${unit.id} ("${unit.title}") has no concept groups`);
      }

      unit.conceptCount = unitConcepts;
      subjectConcepts += unitConcepts;
    }

    subject.standardCount = subjectStandards;
    subject.conceptCount = subjectConcepts;
  }

  const stats = {
    subjectCount: subjects.length,
    unitCount,
    standardCount,
    conceptCount,
    basisCounts,
    levelCounts,
    groupCount,
  };

  if (validateInvariants) {
    const { subjects, units, standards } = CURRICULUM_INVARIANTS;
    if (stats.subjectCount !== subjects) {
      throw new Error(`Expected ${subjects} subjects, parsed ${stats.subjectCount}`);
    }
    if (stats.unitCount !== units) {
      throw new Error(`Expected ${units} units, parsed ${stats.unitCount}`);
    }
    if (stats.standardCount !== standards) {
      throw new Error(`Expected ${standards} standards, parsed ${stats.standardCount}`);
    }
  }

  const data = {
    subjects,
    stats,
    aliases: { ...nextLock.aliases },
  };

  // Final defense-in-depth check on serialized output
  const serialized = JSON.stringify(data);
  for (const forbidden of FORBIDDEN_PRIVATE_PHRASES) {
    if (serialized.includes(forbidden)) {
      throw new Error(
        `Private assessment phrase "${forbidden}" leaked into generated curriculum data`,
      );
    }
  }

  return { data, nextLock };
}

function runCli() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(scriptDir, '..');
  const mdPath = path.join(rootDir, 'docs', '정보과_과목별_단원별_주요개념_정리.md');
  const lockPath = path.join(rootDir, 'src', 'data', 'concept-id-lock.json');
  const generatedDir = path.join(rootDir, 'src', 'data', 'generated');
  const curriculumOutPath = path.join(generatedDir, 'curriculum.json');
  const statsOutPath = path.join(generatedDir, 'curriculum-stats.json');

  const updateLockFlag = process.argv.includes('--update-lock');
  const lockExists = fs.existsSync(lockPath);
  const existingLock = lockExists
    ? JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    : undefined;

  const markdown = fs.readFileSync(mdPath, 'utf8');
  const { data, nextLock } = parseCurriculumMarkdown(markdown, existingLock);

  fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(curriculumOutPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.writeFileSync(statsOutPath, `${JSON.stringify(data.stats, null, 2)}\n`, 'utf8');

  if (updateLockFlag || !lockExists) {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.writeFileSync(lockPath, `${JSON.stringify(nextLock, null, 2)}\n`, 'utf8');
  }
}

if (
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])
) {
  runCli();
}
