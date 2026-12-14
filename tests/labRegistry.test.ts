import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum, getAllConcepts, getConceptById, getRelatedConcepts } from '../src/data/curriculum';
import {
  DIRECT_CONCEPT_MAP,
  GROUP_LAB_MAP,
  getConceptBadgeMeta,
  getMappingStats,
  resolveConceptLab,
  resolvePresetForLab,
} from '../src/data/conceptLabMap';
import {
  BASKET_DATASETS,
  CLASSIFICATION_SCORE_DATASETS,
  DATASETS,
  ETHICS_DEID_DATASET,
  HIERARCHICAL_SAMPLE_DATASET,
  JOIN_DATASET_PAIR,
  ML_CLASSIFICATION_DATASETS,
  ML_CLUSTERING_DATASETS,
  ML_REGRESSION_DATASETS,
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
  PROJECT_DRAFT_STORAGE_KEY,
  STUDY_STORAGE_KEY,
  clearProjectDraft,
  clearStudyData,
  getBookmarks,
  getCompletedMissions,
  getProjectDraft,
  saveProjectDraft,
  toggleBookmark,
  toggleMission,
} from '../src/lib/studyStorage';
import { deepFreeze } from '../src/lib/deepFreeze';
import type { Concept, SubjectId } from '../src/types/curriculum';

const EXPECTED_READY_IDS = [
  'iot-physical-lab',
  'sorting-lab',
  'compression-lab',
  'pathfinding-lab',
  'data-prep-viz-lab',
  'search-bigo-lab',
  'crypto-lab',
  'network-lab',
  'programming-basics-lab',
  'recursion-stack-lab',
  'data-structures-lab',
  'paradigm-algo-lab',
  'regression-lab',
  'classification-lab',
  'clustering-lab',
  'association-lab',
  'reinforcement-lab',
  'neural-net-lab',
  'knowledge-logic-lab',
  'creative-art-lab',
  'simulation-lab',
  'ethics-security-lab',
  'project-canvas-lab',
  'number-logic-lab',
  'os-resource-lab',
  'linux-terminal-lab',
] as const;

const ALL_SUBJECT_IDS: readonly SubjectId[] = [
  'info',
  'ai-basics',
  'data-science',
  'sw-life',
  'info-science',
  'computer-systems',
];

const PHASE_TWO_MAPPINGS = [
  ['sys-6-1-suui-chegye', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-jinbeop-byeonhwan', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-2jinsuwa-8jinsu-16jinsu', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-ijinsu-deotsem', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-ijinsu-ppaelsem', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-ijinsu-gopsem', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-ijinsu-nanutsem', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-yangsuwa-eumsuui-pyohyeon', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-1-2ui-bosu', 'number-logic-lab', 'base-arithmetic'],
  ['sys-6-2-nonri-daesuui-gibon-beopchik', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-2-nonri-yeonsan', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-2-jinripyo', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-2-nonrisik-ganryakhwa', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-2-kareuno-maep', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-2-nonri-hoero-seolgye', 'number-logic-lab', 'logic-circuit'],
  ['sys-6-3-peuroseseuui-sangtae-byeonhwa', 'os-resource-lab', 'cpu-scheduling'],
  ['sys-6-3-jawon-jeomyuwa-cpu-seukejulring', 'os-resource-lab', 'cpu-scheduling'],
  ['sys-6-3-cpu-seukejulring-gibeop', 'os-resource-lab', 'cpu-scheduling'],
  ['sys-6-3-fcfs', 'os-resource-lab', 'disk-scheduling'],
  ['sys-6-3-sstf', 'os-resource-lab', 'disk-scheduling'],
  ['sys-6-3-scan', 'os-resource-lab', 'disk-scheduling'],
  ['sys-6-3-c-scan', 'os-resource-lab', 'disk-scheduling'],
  ['sys-6-4-rogeuin-gwajeong', 'linux-terminal-lab', 'file-basics'],
  ['sys-6-4-mokrokgwa-hyeonjae-gyeongro-hwakin', 'linux-terminal-lab', 'file-basics'],
  ['sys-6-4-direkteori-saengseong-idong-sakje', 'linux-terminal-lab', 'file-basics'],
  ['sys-6-4-pail-boksa-ireum-byeongyeong-sakje', 'linux-terminal-lab', 'file-basics'],
  ['sys-6-4-gibon-myeongryeongeoui-ye', 'linux-terminal-lab', 'file-basics'],
  ['sys-6-4-sayongjawa-geurup-gwanri', 'linux-terminal-lab', 'users-permissions'],
  ['sys-6-4-sayongja-bimilbeonho-gwanri', 'linux-terminal-lab', 'users-permissions'],
  ['sys-6-4-pail-yuhyeonggwa-soyugwon', 'linux-terminal-lab', 'users-permissions'],
  ['sys-6-4-pail-heogagwon', 'linux-terminal-lab', 'users-permissions'],
  ['sys-6-4-gwanri-myeongryeongeoui-ye', 'linux-terminal-lab', 'users-permissions'],
] as const;

const SYSTEMS_MAPPINGS = [
  ['sys-6-1-silsu-pyohyeongwa-ocha', 'programming-basics-lab', 'types-and-arrays'],
  ['sys-6-1-munjaui-dijiteol-pyohyeon', 'compression-lab', 'digital-bits'],
  ['sys-6-1-geurimui-dijiteol-pyohyeon', 'compression-lab', 'digital-bits'],
  ['sys-6-1-soriui-dijiteol-pyohyeon', 'compression-lab', 'lossless-vs-lossy'],
  ['sys-6-2-neteuwokeu-guseong-yoso', 'network-lab', 'wired-wireless'],
  ['sys-6-2-yuseongwa-museon-yeongyeol', 'network-lab', 'wired-wireless'],
  ['sys-6-2-protocol', 'network-lab', 'packet-routing'],
  ['sys-6-2-deiteo-songsusin', 'network-lab', 'packet-routing'],
  ['sys-6-2-paekitgwa-rauting', 'network-lab', 'packet-routing'],
  ...PHASE_TWO_MAPPINGS,
  ['sys-6-3-gyochak-sangtae', 'os-resource-lab', 'deadlock'],
  ['sys-6-3-baechi-jeonryak', 'os-resource-lab', 'memory-placement'],
  ['sys-6-3-danpyeonhwa', 'os-resource-lab', 'memory-placement'],
  ['sys-6-3-peiji-gyoche-algorijeum', 'os-resource-lab', 'page-replacement'],
  ['sys-6-3-gasanggieok-jangchi', 'os-resource-lab', 'page-replacement'],
  ['sys-6-3-banip-gibeopgwa-gyoche-jeonryak', 'os-resource-lab', 'page-replacement'],
  ['sys-6-4-pail-apchukgwa-mukgi', 'linux-terminal-lab', 'admin-tasks'],
  ['sys-6-4-peurogeuraem-seolchiwa-pail-wichi-geomsaek', 'linux-terminal-lab', 'admin-tasks'],
  ['sys-6-4-rogeuaut-jongryo-jaebuting', 'linux-terminal-lab', 'admin-tasks'],
] as const;

describe('26-lab plugin registry, content separation, honest mapping & study storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('registers 26 unique ready labs with lazy loaders and core missions, and 0 planned labs', async () => {
    expect(LAB_REGISTRY).toHaveLength(26);

    const uniqueIds = new Set(LAB_REGISTRY.map((lab) => lab.id));
    expect(uniqueIds.size).toBe(26);

    const validUnitIds = new Set(
      curriculum.subjects.flatMap((s) => s.units.map((u) => u.id)),
    );
    const validSubjectIds = new Set<SubjectId>(ALL_SUBJECT_IDS);

    const readyLabs = getReadyLabs();
    const plannedLabs = getPlannedLabs();

    expect(readyLabs).toHaveLength(26);
    expect(plannedLabs).toHaveLength(0);
    expect(readyLabs.map((l) => l.id)).toEqual([...EXPECTED_READY_IDS]);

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
      expect(['M1', 'M2', 'M3', 'M4', 'M5']).toContain(readyLab.milestone);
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
      expect(['M4']).toContain(plannedLab.milestone);
      expect(plannedLab.load).toBeUndefined();
      expect(plannedLab.presets.length).toBeGreaterThanOrEqual(1);
    }

    // Lookup helpers & prototype safety
    expect(getLabById('sorting-lab')?.status).toBe('ready');
    expect(getLabById('network-lab')?.status).toBe('ready');
    expect(getLabById('regression-lab')?.status).toBe('ready');
    expect(getLabById('neural-net-lab')?.status).toBe('ready');
    expect(getLabById('project-canvas-lab')?.status).toBe('ready');
    expect(getLabById('nonexistent')).toBeUndefined();
    for (const protoKey of ['toString', 'constructor', '__proto__']) {
      expect(getLabById(protoKey)).toBeUndefined();
    }
    expect(getLabsByUnit('1-2').map((l) => l.id)).toContain('compression-lab');
    expect(getLabsByUnit('1-2').map((l) => l.id)).toContain('data-prep-viz-lab');

    // Defensive copies: mutating returned arrays must not affect registry queries
    const readyCopy = getReadyLabs();
    readyCopy.pop();
    expect(getReadyLabs()).toHaveLength(26);
    const subjectCopy = getLabsBySubject('info');
    const originalInfoCount = subjectCopy.length;
    subjectCopy.length = 0;
    expect(getLabsBySubject('info')).toHaveLength(originalInfoCount);
  });

  it('deep-freezes all exported registry, mission, dataset, and mapping singletons without mutability leaks', () => {
    // Registry nested immutability (including nested arrays like defaultParams.board)
    expect(Object.isFrozen(LAB_REGISTRY)).toBe(true);
    const pathfinding = getLabById('pathfinding-lab')!;
    expect(Object.isFrozen(pathfinding)).toBe(true);
    expect(Object.isFrozen(pathfinding.unitIds)).toBe(true);
    expect(Object.isFrozen(pathfinding.subjectIds)).toBe(true);
    expect(Object.isFrozen(pathfinding.presets)).toBe(true);
    expect(Object.isFrozen(pathfinding.presets[2])).toBe(true);
    expect(Object.isFrozen(pathfinding.presets[2].defaultParams)).toBe(true);
    expect(Object.isFrozen(pathfinding.presets[2].defaultParams.board)).toBe(true);
    expect(Object.isFrozen(pathfinding.presets[2].missions)).toBe(true);
    expect(Object.isFrozen(pathfinding.presets[2].missions[0])).toBe(true);
    expect(() => {
      (pathfinding.presets[2].defaultParams.board as number[]).push(9);
    }).toThrow(TypeError);

    // Datasets nested immutability
    expect(Object.isFrozen(DATASETS)).toBe(true);
    expect(Object.isFrozen(DATASETS[0])).toBe(true);
    expect(Object.isFrozen(DATASETS[0].columns)).toBe(true);
    expect(Object.isFrozen(DATASETS[0].columns[0])).toBe(true);
    expect(Object.isFrozen(DATASETS[0].numericColumns)).toBe(true);
    expect(Object.isFrozen(DATASETS[0].rows)).toBe(true);
    expect(Object.isFrozen(DATASETS[0].rows[0])).toBe(true);
    expect(() => {
      DATASETS[0].rows[0].temperature = 999;
    }).toThrow(TypeError);

    expect(Object.isFrozen(JOIN_DATASET_PAIR)).toBe(true);
    expect(Object.isFrozen(JOIN_DATASET_PAIR.leftTable)).toBe(true);
    expect(Object.isFrozen(JOIN_DATASET_PAIR.leftTable.rows)).toBe(true);
    expect(Object.isFrozen(JOIN_DATASET_PAIR.leftTable.rows[0])).toBe(true);
    expect(Object.isFrozen(JOIN_DATASET_PAIR.rightTable.rows[0])).toBe(true);

    expect(Object.isFrozen(SIMPSON_DATASET)).toBe(true);
    expect(Object.isFrozen(SIMPSON_DATASET.records)).toBe(true);
    expect(Object.isFrozen(SIMPSON_DATASET.records[0])).toBe(true);

    // M3 ML / modeling datasets nested immutability & source metadata (S5)
    for (const ds of ML_REGRESSION_DATASETS) {
      expect(Object.isFrozen(ds)).toBe(true);
      expect(Object.isFrozen(ds.points)).toBe(true);
      expect(Object.isFrozen(ds.points[0])).toBe(true);
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
    }
    for (const ds of ML_CLASSIFICATION_DATASETS) {
      expect(Object.isFrozen(ds)).toBe(true);
      expect(Object.isFrozen(ds.points[0])).toBe(true);
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
    }
    for (const ds of CLASSIFICATION_SCORE_DATASETS) {
      expect(Object.isFrozen(ds)).toBe(true);
      expect(Object.isFrozen(ds.samples[0])).toBe(true);
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
    }
    for (const ds of ML_CLUSTERING_DATASETS) {
      expect(Object.isFrozen(ds)).toBe(true);
      expect(Object.isFrozen(ds.points[0])).toBe(true);
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
    }
    expect(Object.isFrozen(HIERARCHICAL_SAMPLE_DATASET)).toBe(true);
    expect(Object.isFrozen(HIERARCHICAL_SAMPLE_DATASET.points[0])).toBe(true);
    expect(HIERARCHICAL_SAMPLE_DATASET.sourceLabel.trim().length).toBeGreaterThan(0);
    for (const ds of BASKET_DATASETS) {
      expect(Object.isFrozen(ds)).toBe(true);
      expect(Object.isFrozen(ds.transactions[0].items)).toBe(true);
      expect(['public', 'synthetic']).toContain(ds.sourceType);
      expect(ds.sourceLabel.trim().length).toBeGreaterThan(0);
    }

    // M4 synthetic de-identification dataset immutability & S5 metadata
    expect(Object.isFrozen(ETHICS_DEID_DATASET)).toBe(true);
    expect(Object.isFrozen(ETHICS_DEID_DATASET.records)).toBe(true);
    expect(Object.isFrozen(ETHICS_DEID_DATASET.records[0])).toBe(true);
    expect(ETHICS_DEID_DATASET.sourceType).toBe('synthetic');
    expect(ETHICS_DEID_DATASET.sourceLabel).toContain('가상');
    expect(ETHICS_DEID_DATASET.records).toHaveLength(12);
    expect(() => {
      (ETHICS_DEID_DATASET.records[0] as { name: string }).name = 'MUTATED';
    }).toThrow(TypeError);

    // Missions & concept mapping tables nested immutability
    expect(Object.isFrozen(LAB_MISSIONS)).toBe(true);
    expect(Object.isFrozen(LAB_MISSIONS['sorting-lab'])).toBe(true);
    expect(Object.isFrozen(LAB_MISSIONS['sorting-lab']['basic-compare'])).toBe(true);
    expect(Object.isFrozen(LAB_MISSIONS['sorting-lab']['basic-compare'][0])).toBe(
      true,
    );

    expect(Object.isFrozen(DIRECT_CONCEPT_MAP)).toBe(true);
    expect(Object.isFrozen(DIRECT_CONCEPT_MAP['info-1-3-quick-sort'])).toBe(true);
    expect(Object.isFrozen(GROUP_LAB_MAP)).toBe(true);
    expect(Object.isFrozen(GROUP_LAB_MAP['1-3-B'])).toBe(true);

    // deepFreeze handles cyclic graphs and preserves functions safely
    const cyclic: { fn: () => number; self?: unknown } = { fn: () => 42 };
    cyclic.self = cyclic;
    const frozenCyclic = deepFreeze(cyclic);
    expect(Object.isFrozen(frozenCyclic)).toBe(true);
    expect(frozenCyclic.fn()).toBe(42);
  });

  it('covers every subject with at least 1 ready lab (S3)', () => {
    expect(curriculum.subjects.map((s) => s.id)).toEqual(ALL_SUBJECT_IDS);
    for (const subjectId of ALL_SUBJECT_IDS) {
      const subjectLabs = getLabsBySubject(subjectId);
      const readyInSubject = subjectLabs.filter((lab) => lab.status === 'ready');
      expect(
        readyInSubject.length,
        `Subject ${subjectId} must have >= 1 ready lab`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(SYSTEMS_MAPPINGS)('maps %s directly to %s / %s', (id, labId, presetId) => {
    expect(resolveConceptLab(getConceptById(id)!)).toMatchObject({
      matchLevel: 'direct',
      labStatus: 'ready',
      labId,
      presetId,
    });
  });

  it('maps exactly the 32 phase-2 concepts to the six phase-2 presets', () => {
    const expectedIds = new Set(PHASE_TWO_MAPPINGS.map(([id]) => id));
    expect(expectedIds.size).toBe(32);
    const mappedIds = getAllConcepts()
      .filter((concept) => {
        const match = resolveConceptLab(concept);
        return PHASE_TWO_MAPPINGS.some(
          ([, labId, presetId]) => labId === match.labId && presetId === match.presetId,
        );
      })
      .map((concept) => concept.id);
    expect(new Set(mappedIds)).toEqual(expectedIds);
  });

  it('adds the 4 phase-3 extended presets', () => {
    const ids = (labId: string) => getLabById(labId)!.presets.map((p) => [p.id, p.tier]);
    expect(ids('os-resource-lab')).toEqual([
      ['cpu-scheduling', 'core'], ['disk-scheduling', 'core'],
      ['deadlock', 'extended'], ['memory-placement', 'extended'], ['page-replacement', 'extended'],
    ]);
    expect(ids('linux-terminal-lab')).toEqual([
      ['file-basics', 'core'], ['users-permissions', 'core'], ['admin-tasks', 'extended'],
    ]);
  });

  it('maps exactly 50 of the 71 computer-systems concepts', () => {
    const sys = getAllConcepts().filter((c) => c.subjectId === 'computer-systems');
    expect(sys).toHaveLength(71);
    expect(sys.filter((c) => resolveConceptLab(c).matchLevel !== 'none')).toHaveLength(50);
  });

  it('leaves all other computer-systems concepts unmapped', () => {
    const supported = new Set<string>(SYSTEMS_MAPPINGS.map(([id]) => id));
    for (const concept of getAllConcepts()) {
      if (concept.subjectId !== 'computer-systems' || supported.has(concept.id)) continue;
      expect(resolveConceptLab(concept).matchLevel, concept.title).toBe('none');
    }
  });

  it('new labs belong only to computer-systems and their units', () => {
    for (const [labId, unitIds] of [
      ['number-logic-lab', ['6-1', '6-2']],
      ['os-resource-lab', ['6-3']],
      ['linux-terminal-lab', ['6-4']],
    ] as const) {
      const lab = getLabById(labId)!;
      expect(lab).toMatchObject({
        category: 'system',
        milestone: 'M5',
        subjectIds: ['computer-systems'],
        unitIds,
      });
      expect(lab.presets.filter((preset) => preset.tier === 'core')).toHaveLength(2);
      for (const preset of lab.presets) {
        expect(preset.missions.map((mission) => mission.id)).toEqual([
          `${preset.id}-m1`,
          `${preset.id}-m2`,
        ]);
      }
    }
    expect(getLabsByUnit('6-3').map((lab) => lab.id)).toContain('os-resource-lab');
    expect(getLabsByUnit('6-4').map((lab) => lab.id)).toEqual(['linux-terminal-lab']);
  });

  it('lists computer-systems labs only for the subject and units their concepts map to', () => {
    const expectedLabs = new Set(SYSTEMS_MAPPINGS.map(([, labId]) => labId));
    expect(new Set(getLabsBySubject('computer-systems').map((lab) => lab.id))).toEqual(expectedLabs);
    for (const unit of curriculum.subjects.find((s) => s.id === 'computer-systems')!.units) {
      const unitLabs = SYSTEMS_MAPPINGS
        .filter(([id]) => getConceptById(id)!.unitId === unit.id)
        .map(([, labId]) => labId);
      expect(new Set(getLabsByUnit(unit.id).map((lab) => lab.id))).toEqual(new Set(unitLabs));
    }
  });

  it('links overlapping concepts without associating base conversion or binary arithmetic with 1-2', () => {
    for (const [systemsId, relatedId] of [
      ['sys-6-2-neteuwokeu-guseong-yoso', 'info-1-1-neteuwokeuui-gaenyeomgwa-guseongyoso'],
      ['sys-6-2-yuseongwa-museon-yeongyeol', 'info-1-1-yuseon-tongsin'],
      ['sys-6-2-yuseongwa-museon-yeongyeol', 'info-1-1-museon-tongsin'],
      ['sys-6-2-protocol', 'info-1-1-peurotokolgwa-gyecheung-gujo'],
      ['sys-6-2-paekitgwa-rauting', 'info-1-1-paekit-gyohwangwa-rauting'],
      ['sys-6-1-munjaui-dijiteol-pyohyeon', 'info-1-2-munja-pyohyeon'],
      ['sys-6-1-geurimui-dijiteol-pyohyeon', 'info-1-2-imiji-pyohyeon'],
      ['sys-6-1-soriui-dijiteol-pyohyeon', 'info-1-2-sori-pyohyeon'],
      ['sys-6-1-silsu-pyohyeongwa-ocha', 'info-1-3-silsu-pyohyeonui-ocha'],
      ['sys-6-2-nonri-yeonsan', 'ai-2-1-myeongje-nonri'],
    ]) {
      expect(getRelatedConcepts(systemsId).map((c) => c.id)).toContain(relatedId);
      expect(getRelatedConcepts(relatedId).map((c) => c.id)).toContain(systemsId);
    }
    for (const concept of getAllConcepts()) {
      if (concept.unitId !== '6-1' || !['A', 'B'].includes(concept.groupCode)) continue;
      expect(getRelatedConcepts(concept.id).map((c) => c.unitId)).not.toContain('1-2');
    }
  });

  it('separates teacher-editable missions and labeled synthetic/public datasets without prototype or mutation leaks (S5)', () => {
    expect(Object.keys(LAB_MISSIONS)).toHaveLength(26);
    const totalMissions = Object.values(LAB_MISSIONS).reduce(
      (sum, presets) =>
        sum +
        Object.values(presets).reduce((pSum, list) => pSum + list.length, 0),
      0,
    );
    expect(totalMissions).toBe(112);
    const uniqueMissionIds = new Set(
      Object.values(LAB_MISSIONS).flatMap((presets) =>
        Object.values(presets).flatMap((list) => list.map((m) => m.id)),
      ),
    );
    expect(uniqueMissionIds.size).toBe(112);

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
    expect(stats.readyDirectOrGroup + stats.none).toBe(allConcepts.length);
    expect(stats.plannedDirectOrGroup).toBe(0);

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
      labId: 'neural-net-lab',
      presetId: 'perceptron-mlp',
      labStatus: 'planned',
      labTitle: '퍼셉트론·인공신경망 & 딥러닝 랩',
      presetLabel: '단층 퍼셉트론 · 다층 신경망 XOR',
    });
    expect(directPlanned).toEqual({
      label: '체험 추가 예정',
      tone: 'muted',
      actionable: true,
    });

    const groupPlanned = getConceptBadgeMeta({
      matchLevel: 'group',
      labId: 'neural-net-lab',
      presetId: 'perceptron-mlp',
      labStatus: 'planned',
      labTitle: '퍼셉트론·인공신경망 & 딥러닝 랩',
      presetLabel: '단층 퍼셉트론 · 다층 신경망 XOR',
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
      expect(badge.label).not.toMatch(/\bM[1-5]\b/);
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

  it('sanitizes prototype-pollution & malformed JSON payloads on read, persists cleanup, and ignores empty/whitespace IDs', () => {
    // 1) Empty / whitespace-only IDs are strict no-ops and do not pollute storage
    expect(toggleBookmark('')).toEqual([]);
    expect(toggleBookmark('   ')).toEqual([]);
    expect(toggleMission('', 'basic-compare', 'm1')).toEqual([]);
    expect(toggleMission('   ', 'basic-compare', 'm1')).toEqual([]);
    expect(toggleMission('sorting-lab', '', 'm1')).toEqual([]);
    expect(toggleMission('sorting-lab', '   ', 'm1')).toEqual([]);
    expect(toggleMission('sorting-lab', 'basic-compare', '')).toEqual([]);
    expect(toggleMission('sorting-lab', 'basic-compare', '   ')).toEqual([]);
    expect(toggleMission('__proto__', 'basic-compare', 'm1')).toEqual([]);
    expect(toggleMission('sorting-lab', 'constructor', 'm1')).toEqual([]);
    expect(window.localStorage.getItem(STUDY_STORAGE_KEY)).toBeNull();

    // Whitespace around valid IDs trims cleanly
    expect(toggleBookmark('  info-1-3-quick-sort  ')).toEqual([
      'info-1-3-quick-sort',
    ]);
    expect(toggleBookmark('   ')).toEqual(['info-1-3-quick-sort']);
    expect(toggleMission(' sorting-lab ', ' basic-compare ', ' m1 ')).toEqual([
      'm1',
    ]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual(['m1']);
    expect(toggleMission('sorting-lab', 'basic-compare', '   ')).toEqual(['m1']);
    expect(getCompletedMissions('', 'basic-compare')).toEqual([]);
    expect(getCompletedMissions('sorting-lab', '   ')).toEqual([]);

    // 2) Malicious JSON payload with __proto__, constructor, prototype, and malformed entries
    const maliciousJson =
      '{"version":1,"bookmarks":["  info-1-3-quick-sort  ","",123,"   ","info-1-3-quick-sort"],"completedMissions":{"__proto__":["polluted"],"constructor":["bad"],"prototype":["bad2"],"bad-no-sep":["m0"],"::":["m0"],"sorting-lab::basic-compare":["m1",42,"   ","m1"],"sorting-lab::divide-conquer":"not-an-array","compression-lab::digital-bits":[]}}';
    window.localStorage.setItem(STUDY_STORAGE_KEY, maliciousJson);

    expect(getBookmarks()).toEqual(['info-1-3-quick-sort']);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual(['m1']);
    expect(getCompletedMissions('sorting-lab', 'divide-conquer')).toEqual([]);
    expect(getCompletedMissions('compression-lab', 'digital-bits')).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Verify readState persisted the sanitized payload back to localStorage
    const persistedRaw = window.localStorage.getItem(STUDY_STORAGE_KEY)!;
    expect(persistedRaw).not.toContain('__proto__');
    expect(persistedRaw).not.toContain('constructor');
    expect(persistedRaw).not.toContain('prototype');
    expect(JSON.parse(persistedRaw)).toEqual({
      version: 1,
      bookmarks: ['info-1-3-quick-sort'],
      completedMissions: {
        'sorting-lab::basic-compare': ['m1'],
      },
    });

    // 3) Malformed bookmarks (non-array) and completedMissions (array/null) recover and persist clean shape
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        bookmarks: { not: 'an-array' },
        completedMissions: ['not-an-object'],
      }),
    );
    expect(getBookmarks()).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem(STUDY_STORAGE_KEY)!)).toEqual({
      version: 1,
      bookmarks: [],
      completedMissions: {},
    });
  });

  it('persists sanitized project drafts under a dedicated key, resists prototype pollution/SecurityError, and clears with clearStudyData()', () => {
    expect(getProjectDraft('project-canvas-sdgs-ai')).toBeNull();
    expect(saveProjectDraft('__proto__', { title: 'bad' })).toBe(false);
    expect(saveProjectDraft('bad key with spaces', { title: 'bad' })).toBe(false);
    expect(window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).toBeNull();

    // Save & read valid draft (returns defensive copy)
    expect(
      saveProjectDraft('project-canvas-sdgs-ai', {
        title: '교내 잔반 줄이기 AI',
        problem: '급식 잔반량 예측 부족',
      }),
    ).toBe(true);
    const loaded = getProjectDraft('project-canvas-sdgs-ai')!;
    expect(loaded).toEqual({
      title: '교내 잔반 줄이기 AI',
      problem: '급식 잔반량 예측 부족',
    });
    loaded.title = 'MUTATED';
    expect(getProjectDraft('project-canvas-sdgs-ai')?.title).toBe(
      '교내 잔반 줄이기 AI',
    );

    // Malicious JSON payload cleanup
    window.localStorage.setItem(
      PROJECT_DRAFT_STORAGE_KEY,
      '{"version":1,"drafts":{"__proto__":{"polluted":"yes"},"constructor":{"x":"y"},"project-rubric-eval":{"__proto__":"no","title":"루브릭","badNum":123}}}',
    );
    expect(getProjectDraft('project-rubric-eval')).toEqual({ title: '루브릭' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const cleanedRaw = window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)!;
    expect(cleanedRaw).not.toContain('__proto__');
    expect(cleanedRaw).not.toContain('constructor');

    // clearProjectDraft removes only target draft and drops empty root key
    clearProjectDraft('project-rubric-eval');
    expect(window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).toBeNull();

    // clearStudyData wipes both cs_exp_study_v1 and cs_exp_project_drafts_v1
    toggleBookmark('info-1-3-quick-sort');
    saveProjectDraft('project-canvas-sdgs-ai', { title: '초안' });
    expect(window.localStorage.getItem(STUDY_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).not.toBeNull();
    clearStudyData();
    expect(window.localStorage.getItem(STUDY_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).toBeNull();

    // SecurityError safety on project draft helpers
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
    expect(getProjectDraft('project-canvas-sdgs-ai')).toBeNull();
    expect(saveProjectDraft('project-canvas-sdgs-ai', { title: 'x' })).toBe(false);
    expect(() => clearProjectDraft('project-canvas-sdgs-ai')).not.toThrow();
    expect(() => clearStudyData()).not.toThrow();
  });
});
