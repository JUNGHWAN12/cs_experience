import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum, getAllConcepts, getConceptById } from '../src/data/curriculum';
import {
  DIRECT_CONCEPT_MAP,
  GROUP_LAB_MAP,
  getConceptBadgeMeta,
  getMappingStats,
  resolveConceptLab,
  resolvePresetForLab,
} from '../src/data/conceptLabMap';
import {
  DATASETS,
  JOIN_DATASET_PAIR,
  SIMPSON_DATASET,
} from '../src/content/datasets';
import { LAB_MISSIONS, getMissionsForPreset } from '../src/content/labMissions';
import {
  LAB_REGISTRY,
  getLabById,
  getLabsBySubject,
  getLabsByUnit,
  getPlannedLabs,
  getReadyLabs,
} from '../src/labs/registry';
import {
  STUDY_STORAGE_KEY,
  clearStudyData,
  getBookmarks,
  getCompletedMissions,
  toggleBookmark,
  toggleMission,
} from '../src/lib/studyStorage';
import type { Concept, SubjectId } from '../src/types/curriculum';

const EXPECTED_M1_READY_IDS = [
  'iot-physical-lab',
  'sorting-lab',
  'compression-lab',
  'pathfinding-lab',
  'data-prep-viz-lab',
] as const;

const ALL_SUBJECT_IDS: readonly SubjectId[] = [
  'info',
  'ai-basics',
  'data-science',
  'sw-life',
  'info-science',
];

describe('23-lab plugin registry, content separation, honest mapping & study storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('registers exactly 23 unique labs: 5 M1 ready labs with lazy loaders & core missions, plus 18 planned labs', async () => {
    expect(LAB_REGISTRY).toHaveLength(23);

    const uniqueIds = new Set(LAB_REGISTRY.map((lab) => lab.id));
    expect(uniqueIds.size).toBe(23);

    const validUnitIds = new Set(
      curriculum.subjects.flatMap((s) => s.units.map((u) => u.id)),
    );
    const validSubjectIds = new Set<SubjectId>(ALL_SUBJECT_IDS);

    const readyLabs = getReadyLabs();
    const plannedLabs = getPlannedLabs();

    expect(readyLabs).toHaveLength(5);
    expect(plannedLabs).toHaveLength(18);
    expect(readyLabs.map((l) => l.id)).toEqual([...EXPECTED_M1_READY_IDS]);

    for (const lab of LAB_REGISTRY) {
      expect(lab.title.length).toBeGreaterThan(0);
      expect(lab.shortTitle.length).toBeGreaterThan(0);
      expect(lab.summary.length).toBeGreaterThan(0);
      expect(lab.unitIds.length).toBeGreaterThan(0);
      expect(lab.subjectIds.length).toBeGreaterThan(0);
      expect(lab.presets.length).toBeGreaterThanOrEqual(1);

      for (const unitId of lab.unitIds) {
        expect(validUnitIds.has(unitId), `Invalid unitId ${unitId} in ${lab.id}`).toBe(true);
      }
      for (const subjectId of lab.subjectIds) {
        expect(
          validSubjectIds.has(subjectId),
          `Invalid subjectId ${subjectId} in ${lab.id}`,
        ).toBe(true);
      }

      // subjectIds must match the exact subjects owning unitIds
      const derivedSubjects = new Set(
        curriculum.subjects
          .filter((s) => s.units.some((u) => lab.unitIds.includes(u.id)))
          .map((s) => s.id),
      );
      expect(new Set(lab.subjectIds)).toEqual(derivedSubjects);

      const presetIds = new Set(lab.presets.map((p) => p.id));
      expect(presetIds.size, `Duplicate preset IDs in ${lab.id}`).toBe(lab.presets.length);
    }

    for (const readyLab of readyLabs) {
      expect(readyLab.milestone).toBe('M1');
      expect(typeof readyLab.load).toBe('function');

      const loadedModule = await readyLab.load!();
      expect(typeof loadedModule.default).toBe('function');

      const corePresets = readyLab.presets.filter((p) => p.tier === 'core');
      expect(corePresets.length).toBeGreaterThanOrEqual(1);

      for (const preset of readyLab.presets) {
        expect(
          preset.missions.length,
          `Missing missions for ${readyLab.id}/${preset.id}`,
        ).toBeGreaterThanOrEqual(1);
        for (const mission of preset.missions) {
          expect(mission.id.length).toBeGreaterThan(0);
          expect(mission.question.trim().length).toBeGreaterThan(5);
          expect(mission.hint.trim().length).toBeGreaterThan(5);
        }
      }
    }

    for (const plannedLab of plannedLabs) {
      expect(['M2', 'M3', 'M4']).toContain(plannedLab.milestone);
      expect(plannedLab.load).toBeUndefined();
      expect(plannedLab.presets.length).toBeGreaterThanOrEqual(1);
    }

    // Lookup helpers & prototype safety
    expect(getLabById('sorting-lab')?.status).toBe('ready');
    expect(getLabById('network-lab')?.status).toBe('planned');
    expect(getLabById('nonexistent')).toBeUndefined();
    for (const protoKey of ['toString', 'constructor', '__proto__']) {
      expect(getLabById(protoKey)).toBeUndefined();
    }
    expect(getLabsByUnit('1-2').map((l) => l.id)).toContain('compression-lab');
    expect(getLabsByUnit('1-2').map((l) => l.id)).toContain('data-prep-viz-lab');

    // Defensive copies: mutating returned arrays must not affect registry queries
    const readyCopy = getReadyLabs();
    readyCopy.pop();
    expect(getReadyLabs()).toHaveLength(5);
    const subjectCopy = getLabsBySubject('info');
    const originalInfoCount = subjectCopy.length;
    subjectCopy.length = 0;
    expect(getLabsBySubject('info')).toHaveLength(originalInfoCount);
  });

  it('covers all 5 subjects with at least 1 M1 ready lab (S3)', () => {
    for (const subjectId of ALL_SUBJECT_IDS) {
      const subjectLabs = getLabsBySubject(subjectId);
      const readyInSubject = subjectLabs.filter((lab) => lab.status === 'ready');
      expect(
        readyInSubject.length,
        `Subject ${subjectId} must have >= 1 ready lab in M1`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it('separates teacher-editable missions and labeled synthetic/public datasets without prototype or mutation leaks (S5)', () => {
    expect(Object.keys(LAB_MISSIONS).length).toBeGreaterThanOrEqual(5);

    const sortMissions = getMissionsForPreset('sorting-lab', 'basic-compare');
    expect(sortMissions.length).toBeGreaterThanOrEqual(1);

    // Mutating returned mission array/objects must not corrupt LAB_MISSIONS
    const originalQuestion = sortMissions[0].question;
    sortMissions[0].question = 'MUTATED';
    sortMissions.push({ id: 'injected', question: 'x', hint: 'y' });
    expect(getMissionsForPreset('sorting-lab', 'basic-compare')[0].question).toBe(
      originalQuestion,
    );
    expect(getMissionsForPreset('sorting-lab', 'basic-compare')).toHaveLength(
      sortMissions.length - 1,
    );

    // Prototype safety on getMissionsForPreset
    for (const protoKey of ['toString', 'constructor', '__proto__']) {
      expect(getMissionsForPreset(protoKey, 'basic-compare')).toEqual([]);
      expect(getMissionsForPreset('sorting-lab', protoKey)).toEqual([]);
    }

    // Datasets metadata checks
    expect(DATASETS.length).toBeGreaterThanOrEqual(3);
    for (const ds of DATASETS) {
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
      expect(ds.rows.length).toBeGreaterThanOrEqual(6);
      expect(ds.numericColumns.length).toBeGreaterThanOrEqual(1);
    }

    expect(['public', 'synthetic']).toContain(JOIN_DATASET_PAIR.sourceType);
    expect(JOIN_DATASET_PAIR.sourceLabel.trim().length).toBeGreaterThan(0);
    expect(JOIN_DATASET_PAIR.leftTable.rows.length).toBeGreaterThan(0);
    expect(JOIN_DATASET_PAIR.rightTable.rows.length).toBeGreaterThan(0);

    expect(['public', 'synthetic']).toContain(SIMPSON_DATASET.sourceType);
    expect(SIMPSON_DATASET.sourceLabel.trim().length).toBeGreaterThan(0);
    expect(SIMPSON_DATASET.records.length).toBeGreaterThanOrEqual(4);

    // Verify Simpson's Paradox mathematically holds on SIMPSON_DATASET
    const groups = [...new Set(SIMPSON_DATASET.records.map((r) => r.group))];
    const subgroups = [...new Set(SIMPSON_DATASET.records.map((r) => r.subgroup))];
    expect(groups).toHaveLength(2);
    expect(subgroups.length).toBeGreaterThanOrEqual(2);

    const [groupA, groupB] = groups;
    const totalRate = (g: string) => {
      const rows = SIMPSON_DATASET.records.filter((r) => r.group === g);
      const admitted = rows.reduce((acc, r) => acc + r.admitted, 0);
      const applicants = rows.reduce((acc, r) => acc + r.applicants, 0);
      return admitted / applicants;
    };
    const overallAHigher = totalRate(groupA) > totalRate(groupB);

    for (const sg of subgroups) {
      const rowA = SIMPSON_DATASET.records.find(
        (r) => r.subgroup === sg && r.group === groupA,
      )!;
      const rowB = SIMPSON_DATASET.records.find(
        (r) => r.subgroup === sg && r.group === groupB,
      )!;
      const subAHigher = rowA.admitted / rowA.applicants > rowB.admitted / rowB.applicants;
      // Overall trend must be opposite of every subgroup trend
      expect(subAHigher).toBe(!overallAHigher);
    }
  });

  it('has zero orphan concept/group/lab/preset mappings and honestly classifies non-interactive concepts as none (S1, S2)', () => {
    const allConcepts = getAllConcepts();
    const conceptIdSet = new Set(allConcepts.map((c) => c.id));
    const groupKeySet = new Set(
      curriculum.subjects.flatMap((s) =>
        s.units.flatMap((u) => u.groups.map((g) => `${u.id}-${g.code}`)),
      ),
    );

    // Every DIRECT_CONCEPT_MAP key exists in curriculum and points to a valid (labId, presetId)
    expect(Object.keys(DIRECT_CONCEPT_MAP).length).toBeGreaterThan(0);
    for (const [conceptId, target] of Object.entries(DIRECT_CONCEPT_MAP)) {
      expect(
        conceptIdSet.has(conceptId),
        `Orphan DIRECT_CONCEPT_MAP conceptId: ${conceptId}`,
      ).toBe(true);
      const lab = getLabById(target.labId);
      expect(lab, `Unknown labId ${target.labId} for ${conceptId}`).toBeDefined();
      expect(
        lab!.presets.some((p) => p.id === target.presetId),
        `Unknown presetId ${target.presetId} in ${target.labId} for ${conceptId}`,
      ).toBe(true);
    }

    // Every GROUP_LAB_MAP key exists in curriculum and points to a valid (labId, presetId)
    expect(Object.keys(GROUP_LAB_MAP).length).toBeGreaterThan(0);
    for (const [groupKey, target] of Object.entries(GROUP_LAB_MAP)) {
      expect(
        groupKeySet.has(groupKey),
        `Orphan GROUP_LAB_MAP key: ${groupKey}`,
      ).toBe(true);
      const lab = getLabById(target.labId);
      expect(lab, `Unknown labId ${target.labId} for group ${groupKey}`).toBeDefined();
      expect(
        lab!.presets.some((p) => p.id === target.presetId),
        `Unknown presetId ${target.presetId} in ${target.labId} for group ${groupKey}`,
      ).toBe(true);
    }

    // Every registered lab should be reachable from at least one curriculum concept
    const mappedLabIds = new Set<string>();
    for (const concept of allConcepts) {
      const res = resolveConceptLab(concept);
      if (res.labId) {
        mappedLabIds.add(res.labId);
      }
    }
    for (const lab of LAB_REGISTRY) {
      expect(
        mappedLabIds.has(lab.id),
        `Lab ${lab.id} is registered but never mapped to any concept`,
      ).toBe(true);
    }

    // Honest 'none' classification for career, copyright, digital ethics, reflection concepts
    const expectedNoneIds = [
      'info-1-5-jinro-seolgye', // 진로 설계
      'info-1-5-jeojakgwongwa-iyong-heorak', // 저작권과 이용 허락
      'info-1-5-dijiteol-yunri', // 디지털 윤리
      'ai-2-3-ingongjineung-gwanryeon-jinro', // 인공지능 관련 진로
      'data-3-1-deiteo-gwanryeon-jinro', // 데이터 관련 진로
      'data-3-4-gwajeong-seongchal', // 과정 성찰
      'cs-5-4-opeunsoseu-raiseonseu', // 오픈소스 라이선스
    ];
    for (const id of expectedNoneIds) {
      const concept = getConceptById(id);
      expect(concept, `Expected concept ${id} to exist`).toBeDefined();
      expect(resolveConceptLab(concept!)).toEqual({
        matchLevel: 'none',
        labId: null,
        presetId: null,
        labStatus: null,
        labTitle: null,
        presetLabel: null,
      });
    }

    // Direct M1 ready resolutions
    const quickSort = getConceptById('info-1-3-quick-sort')!;
    const quickSortRes = resolveConceptLab(quickSort);
    expect(quickSortRes.matchLevel).toBe('direct');
    expect(quickSortRes.labId).toBe('sorting-lab');
    expect(quickSortRes.presetId).toBe('divide-conquer');
    expect(quickSortRes.labStatus).toBe('ready');

    // Group resolution (LZ compression belongs to 1-2-B group, not directly implemented in M1)
    const lzConcept = getConceptById('info-1-2-sajeon-giban-apchuk-lz-gyeyeol')!;
    const lzRes = resolveConceptLab(lzConcept);
    expect(lzRes.matchLevel).toBe('group');
    expect(lzRes.labId).toBe('compression-lab');
    expect(lzRes.labStatus).toBe('ready');

    // Mapping stats dynamically match total concepts with no silent unit fallback
    const stats = getMappingStats();
    expect(stats.total).toBe(curriculum.stats.conceptCount);
    expect(stats.direct + stats.group + stats.none).toBe(stats.total);
    expect(stats.direct).toBeGreaterThan(0);
    expect(stats.group).toBeGreaterThan(0);
    expect(stats.none).toBeGreaterThan(0);
    expect(stats.readyDirectOrGroup + stats.plannedDirectOrGroup).toBe(
      stats.direct + stats.group,
    );

    // Prototype safety in resolveConceptLab
    const protoConcept: Concept = {
      id: 'toString',
      title: 'proto',
      summary: 'proto',
      basis: '명시',
      level: '기본',
      unitId: 'constructor',
      subjectId: 'info',
      groupCode: '__proto__',
      groupTitle: 'proto',
      standardRefs: [],
    };
    expect(resolveConceptLab(protoConcept).matchLevel).toBe('none');
  });

  it('returns exact badge metadata for all 4 combinations and falls back safely on invalid presetId (S1, S6)', () => {
    const directReady = getConceptBadgeMeta({
      matchLevel: 'direct',
      labId: 'sorting-lab',
      presetId: 'basic-compare',
      labStatus: 'ready',
      labTitle: '정렬 알고리즘 비교 랩',
      presetLabel: '선택·버블·삽입 정렬 비교',
    });
    expect(directReady).toEqual({
      label: '맞춤 체험',
      tone: 'primary',
      actionable: true,
    });

    const groupReady = getConceptBadgeMeta({
      matchLevel: 'group',
      labId: 'compression-lab',
      presetId: 'lossless-rle-huffman',
      labStatus: 'ready',
      labTitle: '디지털 표현 & 데이터 압축 랩',
      presetLabel: '무손실 압축 (RLE·허프만)',
    });
    expect(groupReady).toEqual({
      label: '관련 랩 체험',
      tone: 'outline',
      actionable: true,
    });

    const directPlanned = getConceptBadgeMeta({
      matchLevel: 'direct',
      labId: 'network-lab',
      presetId: 'packet-routing',
      labStatus: 'planned',
      labTitle: '네트워크 & 패킷 라우팅 랩',
      presetLabel: '패킷 분할·라우팅',
    });
    expect(directPlanned).toEqual({
      label: '체험 추가 예정',
      tone: 'muted',
      actionable: true,
    });

    const groupPlanned = getConceptBadgeMeta({
      matchLevel: 'group',
      labId: 'network-lab',
      presetId: 'packet-routing',
      labStatus: 'planned',
      labTitle: '네트워크 & 패킷 라우팅 랩',
      presetLabel: '패킷 분할·라우팅',
    });
    expect(groupPlanned).toEqual({
      label: '체험 추가 예정',
      tone: 'muted',
      actionable: true,
    });

    const noneBadge = getConceptBadgeMeta({
      matchLevel: 'none',
      labId: null,
      presetId: null,
      labStatus: null,
      labTitle: null,
      presetLabel: null,
    });
    expect(noneBadge).toEqual({
      label: '읽기·탐구 자료',
      tone: 'neutral',
      actionable: false,
    });

    // No internal milestone codes in student badge text
    for (const badge of [directReady, groupReady, directPlanned, groupPlanned, noneBadge]) {
      expect(badge.label).not.toMatch(/M[1-4]/);
    }

    // Preset fallback
    expect(resolvePresetForLab('sorting-lab', 'divide-conquer')?.id).toBe(
      'divide-conquer',
    );
    expect(resolvePresetForLab('sorting-lab', 'invalid')?.id).toBe('basic-compare');
    expect(resolvePresetForLab('sorting-lab', null)?.id).toBe('basic-compare');
    expect(resolvePresetForLab('sorting-lab')?.id).toBe('basic-compare');
    expect(resolvePresetForLab('unknown-lab', 'basic-compare')).toBeUndefined();
    expect(resolvePresetForLab('toString', 'basic-compare')).toBeUndefined();
  });

  it('persists bookmarks & missions under cs_exp_study_v1, migrates aliases on read, and survives corrupted JSON and SecurityError (S2, E4)', () => {
    expect(STUDY_STORAGE_KEY).toBe('cs_exp_study_v1');

    // Bookmarks CRUD
    expect(getBookmarks()).toEqual([]);
    expect(toggleBookmark('info-1-3-quick-sort')).toEqual(['info-1-3-quick-sort']);
    expect(toggleBookmark('info-1-2-huffman-coding')).toEqual([
      'info-1-3-quick-sort',
      'info-1-2-huffman-coding',
    ]);
    expect(getBookmarks()).toEqual([
      'info-1-3-quick-sort',
      'info-1-2-huffman-coding',
    ]);

    // Verify stored schema version 1
    const rawStored = JSON.parse(
      window.localStorage.getItem(STUDY_STORAGE_KEY)!,
    ) as Record<string, unknown>;
    expect(rawStored.version).toBe(1);

    // Toggle off
    expect(toggleBookmark('info-1-3-quick-sort')).toEqual(['info-1-2-huffman-coding']);

    // Missions CRUD
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);
    expect(toggleMission('sorting-lab', 'basic-compare', 'm1')).toEqual(['m1']);
    expect(toggleMission('sorting-lab', 'basic-compare', 'm2')).toEqual(['m1', 'm2']);
    expect(getCompletedMissions('sorting-lab', 'divide-conquer')).toEqual([]);
    expect(toggleMission('sorting-lab', 'basic-compare', 'm1')).toEqual(['m2']);

    // Clear wipes storage
    clearStudyData();
    expect(getBookmarks()).toEqual([]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);

    // Alias migration on read (including deduplication)
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        bookmarks: ['legacy-quick-sort', 'info-1-3-quick-sort', 'legacy-huffman'],
        completedMissions: {},
      }),
    );
    const aliasMap = {
      'legacy-quick-sort': 'info-1-3-quick-sort',
      'legacy-huffman': 'info-1-2-huffman-coding',
    };
    const migrated = getBookmarks(aliasMap);
    expect(migrated).toEqual(['info-1-3-quick-sort', 'info-1-2-huffman-coding']);
    // Persisted migrated values back to storage
    const afterMigration = JSON.parse(
      window.localStorage.getItem(STUDY_STORAGE_KEY)!,
    ) as { bookmarks: string[] };
    expect(afterMigration.bookmarks).toEqual([
      'info-1-3-quick-sort',
      'info-1-2-huffman-coding',
    ]);

    // Corrupted JSON recovers cleanly
    window.localStorage.setItem(STUDY_STORAGE_KEY, '{not-valid-json');
    expect(getBookmarks()).toEqual([]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);

    // Wrong version or malformed payload recovers cleanly
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({ version: 99, bookmarks: ['x'], completedMissions: {} }),
    );
    expect(getBookmarks()).toEqual([]);

    // SecurityError on localStorage operations must never throw
    const securityError = new DOMException('Access denied', 'SecurityError');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw securityError;
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw securityError;
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw securityError;
    });

    expect(() => getBookmarks()).not.toThrow();
    expect(getBookmarks()).toEqual([]);
    expect(() => toggleBookmark('info-1-3-quick-sort')).not.toThrow();
    expect(() => getCompletedMissions('sorting-lab', 'basic-compare')).not.toThrow();
    expect(() => toggleMission('sorting-lab', 'basic-compare', 'm1')).not.toThrow();
    expect(() => clearStudyData()).not.toThrow();

    // Even throwing from window.localStorage getter itself must not crash
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw securityError;
    });
    expect(getBookmarks()).toEqual([]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);
    expect(() => toggleBookmark('info-1-3-quick-sort')).not.toThrow();
    expect(() => clearStudyData()).not.toThrow();
  });
});
