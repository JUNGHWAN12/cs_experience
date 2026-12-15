import { StrictMode, createElement } from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STUDY_DATA_EVENT } from '../../src/components/Layout';
import ProjectCanvasLab from '../../src/labs/project-canvas-lab';
import {
  DEFAULT_PROJECT_PARAMS,
  DEFAULT_RUBRIC_PARAMS,
  LAB_ID,
  LOCAL_STORAGE_NOTICE,
  MAX_SELECTED_SDGS,
  PROJECT_DRAFT_KEYS,
  PROJECT_TEMPLATE_IDS,
  RUBRIC_CRITERIA,
  RUBRIC_DRAFT_KEY,
  UN_SDGS,
  buildProjectMarkdown,
  buildRubricMarkdown,
  computeCanvasProgress,
  computeRadarGeometry,
  createEmptyProjectDraft,
  createEmptyRubricDraft,
  createEmptyRubricNotes,
  createEmptyRubricScores,
  createExampleProjectDraft,
  createExampleRubricDraft,
  deserializeProjectDraft,
  deserializeRubricDraft,
  evaluateRubric,
  parseProjectSdgsMvpParams,
  parseRubricEvaluationParams,
  sanitizeSdgSelection,
  serializeProjectDraft,
  serializeRubricDraft,
  toProjectParamsRecord,
  toRubricParamsRecord,
  toggleSdgSelection,
  type RubricScores,
} from '../../src/labs/project-canvas-lab/engine';
import type { LabExperimentSummary } from '../../src/labs/types';
import {
  PROJECT_DRAFT_STORAGE_KEY,
  clearStudyData,
  getProjectDraft,
} from '../../src/lib/studyStorage';

function assertUniqueSummary(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  for (const label of paramLabels) {
    expect(metricLabels).not.toContain(label);
  }
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('project-canvas-lab engine: project-sdgs-mvp', () => {
  it('defines all 17 UN SDGs in order with Korean titles', () => {
    expect(UN_SDGS).toHaveLength(17);
    expect(UN_SDGS.map((g) => g.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);
    for (const goal of UN_SDGS) {
      expect(goal.title.trim().length).toBeGreaterThan(0);
    }
  });

  it('computes 0% progress for an empty draft', () => {
    const empty = createEmptyProjectDraft();
    const progress = computeCanvasProgress(empty);
    expect(progress.completedSections).toBe(0);
    expect(progress.totalSections).toBe(6);
    expect(progress.percentage).toBe(0);
    expect(progress.filledItems).toBe(0);
    expect(progress.itemPercentage).toBe(0);
    expect(progress.suitabilityScore).toBe(0);
    expect(progress.suitabilityNeedsWork).toBe(0);
    expect(progress.suitabilityChecked).toBe(0);
    expect(progress.sdgCount).toBe(0);
  });

  it('computes 100% progress for all 4 curriculum template examples', () => {
    for (const templateId of PROJECT_TEMPLATE_IDS) {
      const example = createExampleProjectDraft(templateId);
      const progress = computeCanvasProgress(example);
      expect(progress.completedSections).toBe(6);
      expect(progress.totalSections).toBe(6);
      expect(progress.percentage).toBe(100);
      expect(progress.filledItems).toBe(progress.totalItems);
      expect(progress.itemPercentage).toBe(100);
      expect(progress.suitabilityScore).toBeGreaterThanOrEqual(0);
      expect(progress.suitabilityScore).toBeLessThanOrEqual(4);
      expect(progress.suitabilityChecked).toBe(4);
      expect(progress.sdgCount).toBeGreaterThanOrEqual(1);
      expect(progress.sdgCount).toBeLessThanOrEqual(MAX_SELECTED_SDGS);
    }
  });

  it('tracks suitability scores across 0..4 accurately', () => {
    const draft = createEmptyProjectDraft();
    draft.suitability = {
      data: 'met',
      tech: 'needs-work',
      ethics: 'met',
      social: 'unset',
    };
    const progress = computeCanvasProgress(draft);
    expect(progress.suitabilityScore).toBe(2);
    expect(progress.suitabilityNeedsWork).toBe(1);
    expect(progress.suitabilityChecked).toBe(3);

    draft.suitability.tech = 'met';
    draft.suitability.social = 'met';
    expect(computeCanvasProgress(draft).suitabilityScore).toBe(4);
  });

  it('enforces max 3 SDGs cap and rejects out-of-range ids', () => {
    expect(sanitizeSdgSelection([0, 18, 13, 2, 12, 5, 2])).toEqual([2, 12, 13]);

    const first = toggleSdgSelection([], 12);
    expect(first).toEqual({ next: [12], limitReached: false });

    const fourth = toggleSdgSelection([2, 12, 13], 4);
    expect(fourth).toEqual({ next: [2, 12, 13], limitReached: true });

    const removed = toggleSdgSelection([2, 12, 13], 12);
    expect(removed).toEqual({ next: [2, 13], limitReached: false });

    const invalid = toggleSdgSelection([3], 99);
    expect(invalid).toEqual({ next: [3], limitReached: false });
  });

  it('round-trips project draft serialization safely without prototype leakage', () => {
    const example = createExampleProjectDraft('startup-mvp');
    const serialized = serializeProjectDraft(example);
    const restored = deserializeProjectDraft(serialized);
    expect(restored).toEqual(example);

    const inherited = Object.create({ title: 'INJECTED', sdgs: '1,2,3' }) as Record<
      string,
      string
    >;
    const safe = deserializeProjectDraft(inherited);
    expect(safe.title).toBe('');
    expect(safe.sdgs).toEqual([]);
  });

  it('builds structured Markdown containing headings, SDGs, suitability, and MVP split', () => {
    const example = createExampleProjectDraft('sdgs-ai');
    const md = buildProjectMarkdown('sdgs-ai', example);
    expect(md).toContain('# [프로젝트 설계 캔버스]');
    expect(md).toContain(example.title);
    expect(md).toContain('SDG 2. 기아 종식');
    expect(md).toContain('SDG 12. 지속가능한 소비와 생산');
    expect(md).toContain('SDG 13. 기후변화 대응');
    expect(md).toContain('## 1. 문제 발견 & 주제 도출');
    expect(md).toContain('## 2. 주제 적합성 4요소 자가 점검');
    expect(md).toContain('## 3. 사용자 요구 분석');
    expect(md).toContain('## 4. AI / SW 문제 해결 과정 설계');
    expect(md).toContain('## 5. 최소 기능 제품 (MVP) 범위 분리');
    expect(md).toContain('Must-Have MVP');
    expect(md).toContain('Later / v2');
    expect(md).toContain('## 6. 수행 일정·역할 요약');
  });
});

describe('project-canvas-lab engine: rubric-evaluation', () => {
  it('returns zeroed evaluation and no suggestions when all scores are unset', () => {
    const result = evaluateRubric(createEmptyRubricScores(), 'balanced');
    expect(result.ratedCount).toBe(0);
    expect(result.totalCriteria).toBe(12);
    expect(result.weightedScore).toBe(0);
    expect(result.percentage).toBe(0);
    expect(result.gradeLabel).toBe('미평가');
    expect(result.weakestPerspective).toBeNull();
    expect(result.suggestions).toEqual([]);
  });

  it('computes exact weighted averages across all 4 focus modes', () => {
    // functional avg = 4.0, social avg = 2.0, ethical avg = 1.0
    const scores: RubricScores = {
      func_accuracy: 4,
      func_usability: 4,
      func_efficiency: 4,
      func_testing: 4,
      soc_impact: 2,
      soc_sdgs: 2,
      soc_sustainability: 2,
      soc_inclusion: 2,
      eth_bias: 1,
      eth_privacy: 1,
      eth_transparency: 1,
      eth_accountability: 1,
    };

    const balanced = evaluateRubric(scores, 'balanced');
    expect(balanced.weightedScore).toBeCloseTo(4 * 0.33 + 2 * 0.33 + 1 * 0.34, 6);
    expect(balanced.weakestPerspective).toBe('ethical');

    const functional = evaluateRubric(scores, 'functional');
    expect(functional.weightedScore).toBeCloseTo(4 * 0.5 + 2 * 0.25 + 1 * 0.25, 6);

    const social = evaluateRubric(scores, 'social');
    expect(social.weightedScore).toBeCloseTo(4 * 0.25 + 2 * 0.5 + 1 * 0.25, 6);

    const ethical = evaluateRubric(scores, 'ethical');
    expect(ethical.weightedScore).toBeCloseTo(4 * 0.25 + 2 * 0.25 + 1 * 0.5, 6);

    expect(functional.weightedScore).toBeGreaterThan(balanced.weightedScore);
    expect(balanced.weightedScore).toBeGreaterThan(ethical.weightedScore);
  });

  it('prioritizes lowest-scoring criteria and breaks ties by active focus weight', () => {
    const scores: RubricScores = {
      func_accuracy: 2,
      func_usability: 4,
      func_efficiency: 4,
      func_testing: 3,
      soc_impact: 4,
      soc_sdgs: 4,
      soc_sustainability: 4,
      soc_inclusion: 4,
      eth_bias: 2,
      eth_privacy: 4,
      eth_transparency: 1,
      eth_accountability: 4,
    };

    const ethicalEval = evaluateRubric(scores, 'ethical');
    expect(ethicalEval.suggestions[0].criterionId).toBe('eth_transparency');
    expect(ethicalEval.suggestions[0].priority).toBe('긴급 보완');
    // Tie at score 2: eth_bias beats func_accuracy under ethical focus
    expect(ethicalEval.suggestions[1].criterionId).toBe('eth_bias');
    expect(ethicalEval.suggestions[1].priority).toBe('우선 개선');
    expect(ethicalEval.suggestions[2].criterionId).toBe('func_accuracy');
    expect(ethicalEval.suggestions[3].criterionId).toBe('func_testing');
    expect(ethicalEval.suggestions[3].priority).toBe('심화 권장');

    const functionalEval = evaluateRubric(scores, 'functional');
    expect(functionalEval.suggestions[0].criterionId).toBe('eth_transparency');
    // Tie at score 2: func_accuracy beats eth_bias under functional focus
    expect(functionalEval.suggestions[1].criterionId).toBe('func_accuracy');
    expect(functionalEval.suggestions[2].criterionId).toBe('eth_bias');
  });

  it('returns 0 suggestions when every criterion is 4/4', () => {
    const perfect = createEmptyRubricScores();
    for (const criterion of RUBRIC_CRITERIA) {
      perfect[criterion.id] = 4;
    }
    const result = evaluateRubric(perfect, 'balanced');
    expect(result.weightedScore).toBeCloseTo(4, 6);
    expect(result.percentage).toBe(100);
    expect(result.gradeLabel).toBe('탁월');
    expect(result.suggestions).toEqual([]);
  });

  it('computes finite radar geometry coordinates', () => {
    const geom = computeRadarGeometry(
      { functional: 3.25, social: 3.5, ethical: 2.75 },
      180,
      158,
      92,
    );
    expect(geom.gridPolygons).toHaveLength(4);
    for (const pt of Object.values(geom.dataVertices)) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
    }
    expect(geom.dataPolygonPoints.split(' ')).toHaveLength(3);
  });

  it('round-trips rubric draft serialization safely and builds Markdown report', () => {
    const example = createExampleRubricDraft();
    const restored = deserializeRubricDraft(serializeRubricDraft(example));
    expect(restored).toEqual(example);

    const md = buildRubricMarkdown('ethical', example.scores, example.notes);
    expect(md).toContain('# [소프트웨어 가치 평가 루브릭 보고서]');
    expect(md).toContain('윤리적 강조');
    expect(md).toContain('## 기능적 관점 세부 평가');
    expect(md).toContain('## 사회적 관점 세부 평가');
    expect(md).toContain('## 윤리적 관점 세부 평가');
    expect(md).toContain('## 우선 개선 제안');
    expect(md).toContain(example.notes.ethical);

    const emptyMd = buildRubricMarkdown(
      'balanced',
      createEmptyRubricScores(),
      createEmptyRubricNotes(),
    );
    expect(emptyMd).toContain('아직 평가된 항목이 없습니다');
  });
});

describe('project-canvas-lab prototype-safe param parsers', () => {
  it('validates and strips unknown or inherited properties', () => {
    expect(parseProjectSdgsMvpParams(undefined)).toEqual(DEFAULT_PROJECT_PARAMS);
    expect(parseProjectSdgsMvpParams(null)).toEqual(DEFAULT_PROJECT_PARAMS);
    expect(parseProjectSdgsMvpParams(['startup-mvp'])).toEqual(
      DEFAULT_PROJECT_PARAMS,
    );
    expect(parseProjectSdgsMvpParams({ template: 'unknown' })).toEqual(
      DEFAULT_PROJECT_PARAMS,
    );
    const inheritedTemplate = Object.create({ template: 'startup-mvp' });
    expect(parseProjectSdgsMvpParams(inheritedTemplate)).toEqual(
      DEFAULT_PROJECT_PARAMS,
    );
    const pollutedProject = JSON.parse(
      '{"__proto__":{"template":"cs-research"},"template":"data-inquiry","title":"secret"}',
    );
    const parsedProject = parseProjectSdgsMvpParams(pollutedProject);
    expect(parsedProject).toEqual({ template: 'data-inquiry' });
    expect(Object.keys(toProjectParamsRecord(parsedProject))).toEqual([
      'template',
    ]);

    expect(parseRubricEvaluationParams(undefined)).toEqual(DEFAULT_RUBRIC_PARAMS);
    expect(parseRubricEvaluationParams({ focus: 'invalid' })).toEqual(
      DEFAULT_RUBRIC_PARAMS,
    );
    const inheritedFocus = Object.create({ focus: 'ethical' });
    expect(parseRubricEvaluationParams(inheritedFocus)).toEqual(
      DEFAULT_RUBRIC_PARAMS,
    );
    const parsedRubric = parseRubricEvaluationParams({
      focus: 'social',
      note: 'private-note',
    });
    expect(parsedRubric).toEqual({ focus: 'social' });
    expect(Object.keys(toRubricParamsRecord(parsedRubric))).toEqual(['focus']);
  });
});

describe('project-canvas-lab React StrictMode integration', () => {
  it('persists drafts, blocks URL text leakage, and clears immediately on STUDY_DATA_EVENT (project-sdgs-mvp)', async () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { rerender } = render(
      createElement(
        StrictMode,
        null,
        createElement(ProjectCanvasLab, {
          presetId: 'project-sdgs-mvp',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = document.querySelector(
      `section[data-lab-id="${LAB_ID}"][data-preset-id="project-sdgs-mvp"]`,
    );
    expect(root).not.toBeNull();
    expect(screen.getByText(LOCAL_STORAGE_NOTICE)).toBeInTheDocument();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);

    const lastInitialSummary = onSummaryChange.mock.calls.at(-1)?.[0] as
      | LabExperimentSummary
      | undefined;
    expect(lastInitialSummary).toBeDefined();
    if (lastInitialSummary) {
      assertUniqueSummary(lastInitialSummary);
    }

    // Clear call history before user typing
    onParamsChange.mockClear();
    onSummaryChange.mockClear();

    const titleInput = screen.getByLabelText('프로젝트 제목') as HTMLInputElement;
    const problemArea = screen.getByLabelText(
      '발견한 문제 상황',
    ) as HTMLTextAreaElement;

    fireEvent.change(titleInput, { target: { value: '교내 에너지 절약 AI' } });
    fireEvent.change(problemArea, {
      target: { value: '빈 교실 냉난방기가 점심시간에 계속 켜져 있다.' },
    });

    // CRITICAL: Typing free text MUST NOT trigger onParamsChange!
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    const updatedSummary = onSummaryChange.mock.calls.at(-1)?.[0] as LabExperimentSummary;
    assertUniqueSummary(updatedSummary);
    expect(updatedSummary.observationNote).toContain('교내 에너지 절약 AI');

    // Auto-saved in PROJECT_DRAFT_STORAGE_KEY
    const rawStorage = window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY);
    expect(rawStorage).not.toBeNull();
    expect(rawStorage).toContain('교내 에너지 절약 AI');

    // SDG selection enforces max 3 cap in the live UI
    const sdgGroup = screen.getByRole('group', {
      name: 'UN 지속가능발전목표 17개 선택 목록',
    });
    const sdgButtons = within(sdgGroup).getAllByRole('button');
    expect(sdgButtons).toHaveLength(17);
    fireEvent.click(sdgButtons[0]);
    fireEvent.click(sdgButtons[1]);
    fireEvent.click(sdgButtons[2]);
    fireEvent.click(sdgButtons[3]);
    expect(sdgButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(sdgButtons[1]).toHaveAttribute('aria-pressed', 'true');
    expect(sdgButtons[2]).toHaveAttribute('aria-pressed', 'true');
    expect(sdgButtons[3]).toHaveAttribute('aria-pressed', 'false');
    expect(onParamsChange).not.toHaveBeenCalled();

    // Global "내 기록 초기화": clearStudyData() + STUDY_DATA_EVENT immediately wipes screen
    act(() => {
      clearStudyData();
      window.dispatchEvent(new Event(STUDY_DATA_EVENT));
    });

    expect(titleInput.value).toBe('');
    expect(problemArea.value).toBe('');
    expect(sdgButtons[0]).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem(PROJECT_DRAFT_STORAGE_KEY)).toBeNull();

    // Switch template to startup-mvp & fill example
    fireEvent.click(screen.getByRole('button', { name: /SW 스타트업 MVP/ }));
    expect(onParamsChange).toHaveBeenLastCalledWith(
      { template: 'startup-mvp' },
      42,
    );
    fireEvent.click(screen.getByRole('button', { name: '예시 채우기' }));
    expect(titleInput.value).toContain('찾아줌');
    expect(getProjectDraft(PROJECT_DRAFT_KEYS['startup-mvp'])).not.toBeNull();

    // Test clipboard copy, .md download revokeObjectURL, and window.print
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Markdown 복사' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('찾아줌');

    const createObjectURL = vi.fn().mockReturnValue('blob:mock-md');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    fireEvent.click(
      screen.getByRole('button', { name: 'Markdown (.md) 저장' }),
    );
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-md');

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'A4 인쇄' }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Clean resetSignal (initialParams = undefined) resets template to sdgs-ai WITHOUT wiping startup-mvp draft
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ProjectCanvasLab, {
          presetId: 'project-sdgs-mvp',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          initialParams: undefined,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange).toHaveBeenLastCalledWith({ template: 'sdgs-ai' }, 42);
    expect(getProjectDraft(PROJECT_DRAFT_KEYS['startup-mvp'])).not.toBeNull();

    // Back/Forward restore via resetSignal with initialParams restores startup-mvp AND its saved draft
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ProjectCanvasLab, {
          presetId: 'project-sdgs-mvp',
          presentationMode: false,
          resetSignal: 2,
          seed: 42,
          initialParams: { template: 'startup-mvp' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(
      (screen.getByLabelText('프로젝트 제목') as HTMLInputElement).value,
    ).toContain('찾아줌');

    // Explicit "초안 비우기" removes current template draft from localStorage
    fireEvent.click(screen.getByRole('button', { name: '초안 비우기' }));
    expect(getProjectDraft(PROJECT_DRAFT_KEYS['startup-mvp'])).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '한 번 더 누르면 초안이 지워집니다' }));
    expect(
      (screen.getByLabelText('프로젝트 제목') as HTMLInputElement).value,
    ).toBe('');
    expect(getProjectDraft(PROJECT_DRAFT_KEYS['startup-mvp'])).toBeNull();
  });

  it('persists rubric scores/notes, avoids onParamsChange on edits, and clears on STUDY_DATA_EVENT (rubric-evaluation)', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { rerender } = render(
      createElement(
        StrictMode,
        null,
        createElement(ProjectCanvasLab, {
          presetId: 'rubric-evaluation',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = document.querySelector(
      `section[data-lab-id="${LAB_ID}"][data-preset-id="rubric-evaluation"]`,
    );
    expect(root).not.toBeNull();
    expect(screen.getByText(LOCAL_STORAGE_NOTICE)).toBeInTheDocument();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(screen.getByTestId('rubric-weighted-score')).toHaveTextContent('0.00');

    onParamsChange.mockClear();
    onSummaryChange.mockClear();

    // Fill example scores & notes — MUST NOT emit onParamsChange
    fireEvent.click(screen.getByRole('button', { name: '예시 채우기' }));
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(getProjectDraft(RUBRIC_DRAFT_KEY)).not.toBeNull();

    const balancedScoreText =
      screen.getByTestId('rubric-weighted-score').textContent ?? '';
    expect(balancedScoreText).not.toContain('0.00');

    // Typing in ethical evidence note MUST NOT emit onParamsChange
    const ethicalNote = screen.getByLabelText(
      '윤리적 관점 근거 및 개선 메모',
    ) as HTMLTextAreaElement;
    fireEvent.change(ethicalNote, {
      target: { value: '특별식 식판 데이터를 50장 추가 수집할 예정입니다.' },
    });
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(getProjectDraft(RUBRIC_DRAFT_KEY)?.note_ethical).toContain(
      '특별식 식판 데이터',
    );

    const latestSummary = onSummaryChange.mock.calls.at(-1)?.[0] as LabExperimentSummary;
    assertUniqueSummary(latestSummary);

    // Switching focus mode DOES emit { focus: 'social' } and keeps notes intact
    fireEvent.click(screen.getByRole('button', { name: /사회적 강조/ }));
    expect(onParamsChange).toHaveBeenLastCalledWith({ focus: 'social' }, 7);
    expect(ethicalNote.value).toContain('특별식 식판 데이터');

    // Global clearStudyData() + STUDY_DATA_EVENT immediately resets live scores & notes
    act(() => {
      clearStudyData();
      window.dispatchEvent(new Event(STUDY_DATA_EVENT));
    });

    expect(screen.getByTestId('rubric-weighted-score')).toHaveTextContent('0.00');
    expect(ethicalNote.value).toBe('');
    const accuracyGroup = screen.getByRole('group', {
      name: '정확성·완성도 점수 선택',
    });
    for (const btn of within(accuracyGroup).getAllByRole('button')) {
      expect(btn).toHaveAttribute('aria-pressed', 'false');
    }

    // Re-populate one score and test explicit "초안 비우기"
    fireEvent.click(within(accuracyGroup).getByRole('button', { name: /4/ }));
    expect(getProjectDraft(RUBRIC_DRAFT_KEY)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '초안 비우기' }));
    expect(getProjectDraft(RUBRIC_DRAFT_KEY)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '한 번 더 누르면 초안이 지워집니다' }));
    expect(getProjectDraft(RUBRIC_DRAFT_KEY)).toBeNull();
    expect(screen.getByTestId('rubric-weighted-score')).toHaveTextContent('0.00');

    // Back/Forward restore via resetSignal re-emits playback(null) & summary
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(ProjectCanvasLab, {
          presetId: 'rubric-evaluation',
          presentationMode: false,
          resetSignal: 3,
          seed: 7,
          initialParams: { focus: 'ethical' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange).toHaveBeenLastCalledWith({ focus: 'ethical' }, 7);
    expect(createEmptyRubricDraft().projectTitle).toBe('');
  });
});
