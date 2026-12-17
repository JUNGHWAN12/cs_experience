import { useEffect, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  HashRouter,
  MemoryRouter,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import App from '../src/App';
import { LabShell } from '../src/components/LabShell';
import { PlannedLabView } from '../src/components/PlannedLabView';
import {
  compactStandardCode,
  curriculum,
  curriculumStats,
  getConceptById,
  searchConcepts,
} from '../src/data/curriculum';
import { getUnitMeta } from '../src/data/curriculumMeta';
import * as pdfCommentary from '../src/data/pdfCommentary';
import * as registry from '../src/labs/registry';
import { decodeUrlParams, encodeUrlParams } from '../src/lib/prng';
import {
  clearStudyData,
  getBookmarks,
  getCompletedMissions,
  toggleBookmark,
  toggleMission,
} from '../src/lib/studyStorage';
import type {
  LabExperimentSummary,
  LabModuleMeta,
  LabRuntimeProps,
  StepPlaybackState,
} from '../src/labs/types';

// Controlled probe lab for testing LabWorkspacePage onParamsChange, Back, and Reset
const probeStats = {
  renderCount: 0,
  initialParamsChangeCount: 0,
  snapshots: [] as {
    resetSignal: number;
    seed: number;
    initialParams: Record<string, unknown> | undefined;
  }[],
};

vi.mock('../src/labs/compression-lab', () => {
  function CompressionProbeLab({
    presetId,
    seed,
    resetSignal,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  }: LabRuntimeProps) {
    probeStats.renderCount += 1;
    probeStats.snapshots.push({ resetSignal, seed, initialParams });

    const prevInitialRef = useRef<Record<string, unknown> | undefined>(
      initialParams,
    );
    useEffect(() => {
      if (prevInitialRef.current !== initialParams) {
        probeStats.initialParamsChangeCount += 1;
        prevInitialRef.current = initialParams;
      }
    }, [initialParams]);

    return (
      <section
        data-lab-id="compression-lab"
        data-preset-id={presetId}
        data-seed={seed}
        data-reset-signal={resetSignal}
        data-initial-params={JSON.stringify(initialParams ?? null)}
      >
        <button
          type="button"
          onClick={() => onParamsChange({ text: 'HELLO_WORLD', step: 3 }, 99)}
        >
          Emit Params
        </button>
        <button
          type="button"
          onClick={() =>
            onPlaybackChange?.({
              currentStep: 1,
              totalSteps: 4,
              isPlaying: false,
              speedMs: 600,
              stepLabel: '탐구 단계 2',
              onPlayPause: () => undefined,
              onStepDelta: () => undefined,
              onSeek: () => undefined,
              onSpeedChange: () => undefined,
            })
          }
        >
          Emit Playback
        </button>
        <button
          type="button"
          onClick={() =>
            onSummaryChange({
              labTitle: '디지털 표현 & 데이터 압축 랩',
              presetLabel: '무손실 압축 (RLE · 허프만 트리)',
              seed,
              params: [{ label: '입력 문자열', value: 'HELLO_WORLD' }],
              metrics: [{ label: '압축률', value: '62%' }],
              reproduceUrl: '',
            })
          }
        >
          Emit Summary
        </button>
      </section>
    );
  }

  return { default: CompressionProbeLab };
});

// Effect-driven probe lab mimicking real M1 labs that emit params/playback/summary
// inside useEffect([presetId, resetSignal]) on mount, preset change, and reset.
const autoProbeStats = {
  resetSignalsObserved: [] as number[],
  effectRunCount: 0,
};

vi.mock('../src/labs/iot-physical-lab', () => {
  function AutoSyncIotProbeLab({
    presetId,
    seed,
    resetSignal,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  }: LabRuntimeProps) {
    autoProbeStats.resetSignalsObserved.push(resetSignal);
    const latestRef = useRef({
      seed,
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    });
    latestRef.current = {
      seed,
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };

    useEffect(() => {
      autoProbeStats.effectRunCount += 1;
      const {
        seed: currentSeed,
        initialParams: currentInitial,
        onParamsChange: emitParams,
        onPlaybackChange: emitPlayback,
        onSummaryChange: emitSummary,
      } = latestRef.current;

      const defaults =
        presetId === 'physical-pwm'
          ? { mode: 'physical-pwm', duty: 50 }
          : { mode: 'iot-4stage', threshold: 40 };
      const effective = currentInitial
        ? { ...defaults, ...currentInitial }
        : defaults;

      emitParams(effective, currentSeed);
      emitPlayback?.({
        currentStep: 0,
        totalSteps: 3,
        isPlaying: false,
        speedMs: 600,
        stepLabel:
          presetId === 'physical-pwm'
            ? `PWM 단계 ${resetSignal}`
            : `IoT 단계 ${resetSignal}`,
        onPlayPause: () => undefined,
        onStepDelta: () => undefined,
        onSeek: () => undefined,
        onSpeedChange: () => undefined,
      });
      emitSummary({
        labTitle: '가상 피지컬 & IoT 시스템 랩',
        presetLabel: presetId,
        seed: currentSeed,
        params: [{ label: '모드', value: String(effective.mode) }],
        metrics: [
          {
            label: '상태',
            value:
              presetId === 'physical-pwm'
                ? `PWM-${resetSignal}`
                : `IOT-${resetSignal}`,
          },
        ],
        reproduceUrl: '',
      });
    }, [presetId, resetSignal]);

    return (
      <section
        data-lab-id="iot-physical-lab"
        data-preset-id={presetId}
        data-seed={seed}
        data-reset-signal={resetSignal}
        data-initial-params={JSON.stringify(initialParams ?? null)}
      >
        <button
          type="button"
          onClick={() =>
            onParamsChange({ mode: presetId, custom: 'EDITED' }, 88)
          }
        >
          Edit Auto Params
        </button>
      </section>
    );
  }

  return { default: AutoSyncIotProbeLab };
});

function renderApp(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <App />
    </MemoryRouter>,
  );
}

function mockPlannedLab(id: string) {
  const lab: LabModuleMeta = {
    ...registry.getLabById('network-lab')!,
    id,
    status: 'planned',
    load: undefined,
  };
  const ready = registry.getReadyLabs().filter((item) => item.id !== id);
  const labs = [...ready, lab];
  vi.spyOn(registry, 'getReadyLabs').mockReturnValue(ready);
  vi.spyOn(registry, 'getPlannedLabs').mockReturnValue([lab]);
  vi.spyOn(registry, 'getLabById').mockImplementation((labId) =>
    labs.find((item) => item.id === labId),
  );
  return lab;
}

describe('Task 4: App Shell, Guide, Encyclopedia, Official PDF Accordion & LabShell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = '';
    probeStats.renderCount = 0;
    probeStats.initialParamsChangeCount = 0;
    probeStats.snapshots = [];
    autoProbeStats.resetSignalsObserved = [];
    autoProbeStats.effectRunCount = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.location.hash = '';
  });

  it('renders HomePage (/) with all 6 subjects, dynamic counts, all 26 ready labs, and zero internal milestone codes', async () => {
    renderApp(['/']);

    expect(document.querySelector('main#top')).toBeInTheDocument();
    expect(screen.getByText('본문으로 건너뛰기')).toBeInTheDocument();

    await screen.findByRole('heading', {
      name: '정보과 인터랙티브 개념 탐구실',
    });

    expect(screen.getByText(curriculumStats.subjectCount + '개 과목')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '지금 바로 체험할 수 있는 랩' }))
      .toHaveTextContent(curriculumStats.subjectCount + '개 과목');
    expect(document.body).not.toHaveTextContent('5개 과목');
    for (const subjectName of [
      '정보',
      '인공지능 기초',
      '데이터 과학',
      '소프트웨어와 생활',
      '정보과학',
      '컴퓨터 시스템 일반',
    ]) {
      expect(
        screen.getAllByText(subjectName, { exact: false }).length,
      ).toBeGreaterThanOrEqual(1);
    }

    // Dynamic curriculumStats.conceptCount
    expect(
      screen.getAllByText(new RegExp(String(curriculumStats.conceptCount)))
        .length,
    ).toBeGreaterThanOrEqual(1);

    // All 26 ready labs rendered
    expect(registry.getReadyLabs()).toHaveLength(26);
    for (const lab of registry.getReadyLabs()) {
      expect(screen.getByText(lab.title)).toBeInTheDocument();
    }

    // No internal milestone codes in student UI
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/\bM[1-5]\b/);
  });

  it('keeps the introduction, curriculum and filtered lab links separate on each subject card', async () => {
    renderApp(['/']);
    const subjects = within(await screen.findByRole('region', { name: '과목별 교육과정 탐색' }));
    expect(subjects.getAllByRole('article')).toHaveLength(curriculumStats.subjectCount);
    for (const { id, name } of curriculum.subjects) {
      const card = within(subjects.getByRole('article', { name }));
      expect(card.getByRole('link', { name })).toHaveAttribute('href', `/subject/${id}`);
      const summary = card.getByText('과목 소개');
      expect(summary.closest('details')).not.toHaveAttribute('open');
      fireEvent.click(summary);
      expect(summary.closest('details')).toHaveAttribute('open');
      expect(card.getByRole('link', { name: `${name} 체험 랩` }))
        .toHaveAttribute('href', `/labs?subject=${id}`);
    }
  });

  it('focuses main#top when clicking the skip link under HashRouter without navigating to 404', async () => {
    window.location.hash = '#/guide';

    render(
      <HashRouter>
        <App />
      </HashRouter>,
    );

    await screen.findByRole('heading', { name: '일러두기' });

    const skipLink = screen.getByRole('link', { name: '본문으로 건너뛰기' });
    fireEvent.click(skipLink);

    const main = document.getElementById('top');
    expect(main).toBeInTheDocument();
    expect(document.activeElement).toBe(main);
    expect(window.location.hash).toBe('#/guide');
    expect(screen.queryByText(/찾을 수 없습니다/)).not.toBeInTheDocument();
  });

  it('renders GuidePage (/guide) with basis/level/citation docs and clears bookmarks on public-device reset', async () => {
    toggleBookmark('info-1-3-quick-sort');
    toggleMission('sorting-lab', 'basic-compare', 'basic-compare-m1');
    expect(getBookmarks()).toEqual(['info-1-3-quick-sort']);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([
      'basic-compare-m1',
    ]);

    renderApp(['/guide']);

    await screen.findByRole('heading', { name: '일러두기' });

    expect(screen.queryByText('체험 추가 예정')).not.toBeInTheDocument();
    expect(screen.queryByText(/향후 공개될 체험 랩/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/명시/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/학습 요소\(전문교과\)/)).toBeInTheDocument();
    expect(screen.getByText(/운영 체제.*리눅스.*읽기/)).toBeInTheDocument();
    expect(screen.getAllByText(/확장/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/기본/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/심화/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/교육부 고시 제2022-33호 별책 10/).length,
    ).toBeGreaterThanOrEqual(1);

    // Click public-device reset inside main guide content
    const main = document.querySelector('main#top') as HTMLElement;
    const resetBtn = within(main).getByRole('button', {
      name: /내 기록 초기화/,
    });
    fireEvent.click(resetBtn);
    expect(getBookmarks()).toEqual(['info-1-3-quick-sort']);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([
      'basic-compare-m1',
    ]);
    expect(resetBtn).toHaveAccessibleName('한 번 더 누르면 북마크·미션·프로젝트 초안이 모두 지워집니다');
    fireEvent.click(resetBtn);

    expect(getBookmarks()).toEqual([]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);
    expect(within(main).getByRole('status')).toHaveTextContent('북마크·미션 기록·프로젝트 초안을 모두 지웠습니다');

    // Also verify header reset clears study data cleanly
    toggleBookmark('info-1-2-huffman-coding');
    expect(getBookmarks()).toEqual(['info-1-2-huffman-coding']);
    const header = document.querySelector('header') as HTMLElement;
    const headerReset = within(header).getByRole('button', { name: '내 기록 초기화' });
    fireEvent.click(headerReset);
    expect(getBookmarks()).toEqual(['info-1-2-huffman-coding']);
    expect(headerReset).toHaveAccessibleName('모두 삭제. 한 번 더 누르면 북마크·미션·프로젝트 초안이 모두 지워집니다');
    fireEvent.click(headerReset);
    await waitFor(() => {
      expect(getBookmarks()).toEqual([]);
      expect(within(header).getByRole('status')).toHaveTextContent('북마크·미션 기록·프로젝트 초안을 모두 지웠습니다');
    });
  });

  it('supports subject, level, basis, experience state, bookmark toggle, and keyword search (허프만, k-평균) on /curriculum', async () => {
    renderApp(['/curriculum']);

    const searchInput = await screen.findByLabelText(
      '개념 검색',
      {},
      { timeout: 5000 },
    );
    const subjectSelect = screen.getByLabelText(/^과목/);
    const basisSelect = screen.getByLabelText(/^근거/);
    const levelSelect = screen.getByLabelText(/^수준/);
    const experienceSelect = screen.getByLabelText(/^체험 상태/);

    // 1) Search '허프만'
    fireEvent.change(searchInput, { target: { value: '허프만' } });
    expect(screen.getByText(/허프만 부호화/)).toBeInTheDocument();
    expect(screen.getAllByText(/1-2/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /맞춤 체험/ })).toBeInTheDocument();

    // Bookmark toggle on 허프만
    const bookmarkBtn = screen.getByRole('button', {
      name: /허프만.*북마크/,
    });
    fireEvent.click(bookmarkBtn);
    expect(getBookmarks()).toContain('info-1-2-huffman-coding');

    // 2) Search 'k-평균' -> shows subject+unit labels and cross-unit links
    fireEvent.change(searchInput, { target: { value: 'k-평균' } });
    const kmeansHeadings = screen.getAllByText(/k-평균 \(k-Means\)/);
    expect(kmeansHeadings.length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/2-2/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/3-3/).length).toBeGreaterThanOrEqual(1);
    // Cross-unit links exist for k-평균
    const crossLinks = screen.getAllByRole('link', {
      name: /데이터 모델링과 평가|인공지능과 학습/,
    });
    expect(crossLinks.length).toBeGreaterThanOrEqual(2);

    // 3) Clear search and verify EXACT combined filter: ai-basics + 심화 + 명시
    const expectedAiAdvancedExplicit = searchConcepts('', {
      subjectId: 'ai-basics',
      level: '심화',
      basis: '명시',
    });
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.change(subjectSelect, { target: { value: 'ai-basics' } });
    fireEvent.change(levelSelect, { target: { value: '심화' } });
    fireEvent.change(basisSelect, { target: { value: '명시' } });

    const resultSummary = screen.getByTestId('curriculum-result-count');
    expect(resultSummary).toHaveTextContent(
      `${expectedAiAdvancedExplicit.length}개 표시`,
    );
    if (expectedAiAdvancedExplicit.length > 0) {
      const combinedList = screen.getByTestId('curriculum-concept-list');
      const articles = within(combinedList).getAllByRole('article');
      expect(articles).toHaveLength(expectedAiAdvancedExplicit.length);
      for (const expectedConcept of expectedAiAdvancedExplicit) {
        expect(
          within(combinedList).getByText(expectedConcept.title),
        ).toBeInTheDocument();
      }
      for (const article of articles) {
        expect(article).toHaveTextContent('인공지능 기초');
        expect(article).toHaveTextContent('심화');
        expect(article).toHaveTextContent('명시');
      }
    }

    // Also verify a guaranteed non-empty combined filter: info + 심화 + 확장
    const expectedInfoAdvancedExtended = searchConcepts('', {
      subjectId: 'info',
      level: '심화',
      basis: '확장',
    });
    expect(expectedInfoAdvancedExtended.length).toBeGreaterThan(0);
    fireEvent.change(subjectSelect, { target: { value: 'info' } });
    fireEvent.change(basisSelect, { target: { value: '확장' } });
    expect(screen.getByTestId('curriculum-result-count')).toHaveTextContent(
      `${expectedInfoAdvancedExtended.length}개 표시`,
    );
    const infoList = screen.getByTestId('curriculum-concept-list');
    expect(within(infoList).getAllByRole('article')).toHaveLength(
      expectedInfoAdvancedExtended.length,
    );
    expect(within(infoList).getByText('퀵 정렬 (Quick Sort)')).toBeInTheDocument();

    // Reset subject/level/basis and filter by experience state: 바로 체험 vs 읽기·탐구 자료
    fireEvent.change(subjectSelect, { target: { value: 'all' } });
    fireEvent.change(levelSelect, { target: { value: 'all' } });
    fireEvent.change(basisSelect, { target: { value: 'all' } });

    fireEvent.change(experienceSelect, { target: { value: 'ready' } });
    const readyList = screen.getByTestId('curriculum-concept-list');
    expect(
      within(readyList).queryByText('읽기·탐구 자료'),
    ).not.toBeInTheDocument();
    expect(
      within(readyList).getAllByRole('link', { name: /맞춤 체험|관련 랩 체험/ })
        .length,
    ).toBeGreaterThan(0);

    fireEvent.change(experienceSelect, { target: { value: 'reading' } });
    const readingList = screen.getByTestId('curriculum-concept-list');
    expect(
      within(readingList).queryByRole('link', {
        name: /맞춤 체험|관련 랩 체험/,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(readingList).getAllByText('읽기·탐구 자료').length,
    ).toBeGreaterThan(0);

    // 4) Bookmark-only filter shows only the bookmarked 허프만 concept
    fireEvent.change(experienceSelect, { target: { value: 'all' } });
    const bookmarkFilterBtn = screen.getByRole('button', {
      name: /북마크만 보기/,
    });
    fireEvent.click(bookmarkFilterBtn);
    expect(screen.getByText(/허프만 부호화/)).toBeInTheDocument();
    expect(screen.queryByText(/k-평균 \(k-Means\)/)).not.toBeInTheDocument();
  });

  it('supports cascading unit filter (단원) and resets unitId on incompatible subject change or filter reset on /curriculum', async () => {
    renderApp(['/curriculum']);

    const subjectSelect = (await screen.findByLabelText(
      /^과목/,
      {},
      { timeout: 5000 },
    )) as HTMLSelectElement;
    const unitSelect = screen.getByLabelText(/^단원/) as HTMLSelectElement;

    // All units + "전체 단원" when subjectId is 'all'
    expect(curriculumStats.unitCount).toBe(26);
    expect(unitSelect.options).toHaveLength(curriculumStats.unitCount + 1);
    expect(unitSelect.value).toBe('all');

    // Selecting 'info' restricts unit options to 1-1..1-5
    fireEvent.change(subjectSelect, { target: { value: 'info' } });
    const infoUnitValues = Array.from(unitSelect.options).map((opt) => opt.value);
    expect(infoUnitValues).toEqual(['all', '1-1', '1-2', '1-3', '1-4', '1-5']);

    // Selecting '1-2' narrows results to exact searchConcepts count
    const expectedUnit12 = searchConcepts('', {
      subjectId: 'info',
      unitId: '1-2',
    });
    expect(expectedUnit12.length).toBeGreaterThan(0);
    fireEvent.change(unitSelect, { target: { value: '1-2' } });
    expect(unitSelect.value).toBe('1-2');
    expect(screen.getByTestId('curriculum-result-count')).toHaveTextContent(
      `${expectedUnit12.length}개 표시`,
    );

    // Switching subject to 'ai-basics' resets incompatible unitId '1-2' back to 'all'
    fireEvent.change(subjectSelect, { target: { value: 'ai-basics' } });
    expect(unitSelect.value).toBe('all');

    // Selecting '2-1' then clicking '필터 초기화' resets unitId and subjectId
    fireEvent.change(unitSelect, { target: { value: '2-1' } });
    expect(unitSelect.value).toBe('2-1');
    fireEvent.click(screen.getByRole('button', { name: '필터 초기화' }));
    expect(subjectSelect.value).toBe('all');
    expect(unitSelect.value).toBe('all');
    expect(unitSelect.options).toHaveLength(curriculumStats.unitCount + 1);
  });

  it('finds the same concepts for 컴시01-01 and 컴시 01-01 without changing the displayed code', () => {
    const expected = searchConcepts('컴시 01-01');
    expect(expected.length).toBeGreaterThan(0);
    expect(searchConcepts('컴시01-01')).toEqual(expected);
    expect(searchConcepts('', { standardCode: '컴시01-01' })).toEqual(expected);
    expect(searchConcepts('컴시\t01-01')).toEqual(expected);
    expect(compactStandardCode(' 컴시 01-\t01\n')).toBe('컴시01-01');
    expect(expected[0].standardRefs).toContainEqual(expect.objectContaining({ code: '컴시 01-01' }));
  });

  it('uses learning elements on every computer systems subject card', async () => {
    renderApp(['/subject/computer-systems']);
    await screen.findByRole('heading', { name: '컴퓨터 시스템 일반' });
    expect(screen.getByText(/‘컴퓨터 시스템 일반’은 특성화 고등학교/)).toBeInTheDocument();
    expect(screen.getByText(/첫째, 수의 체계와 디지털 정보의 연산/)).toBeInTheDocument();
    for (const id of ['6-1', '6-2', '6-3', '6-4']) {
      const card = screen.getByRole('link', { name: new RegExp('단원 ' + id) });
      expect(card).toHaveTextContent(getUnitMeta(id)!.learningElements![0]);
      expect(card).toHaveTextContent('개념 백과 · 학습 요소');
      expect(card).not.toHaveTextContent('공식 해설');
    }
  });

  it.each(['6-1', '6-3'])('shows learning elements and the no-commentary notice on /unit/%s', async (id) => {
    renderApp(['/unit/' + id]);
    const section = await screen.findByRole('region', { name: '학습 요소' });
    const items = within(section).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(getUnitMeta(id)!.learningElements);
    if (id === '6-1') {
      expect(items).toHaveLength(3);
      const standards = screen.getByRole('region', { name: /^성취기준 \(/ });
      expect(within(standards).getByText('[컴시 01-01]')).toBeInTheDocument();
    }
    expect(await screen.findByText('이 과목 원문에는 이 단원의 성취기준 해설과 적용 시 고려 사항이 없습니다.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /핵심 아이디어|내용 요소/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/공식 성취기준 해설|고려 사항 보기/)).not.toBeInTheDocument();
  });

  it.each([
    ['6-2', ['[컴시 02-02]', '[컴시 02-03]']],
    ['6-4', ['[컴시 04-01]']],
  ] as const)('shows only the available considerations and no standard commentary on /unit/%s', async (id, codes) => {
    renderApp(['/unit/' + id]);
    expect(await screen.findByText('이 과목 원문에는 성취기준 해설이 없습니다.')).toBeVisible();
    expect(screen.queryByText(/공식 성취기준 해설/)).not.toBeInTheDocument();
    const summary = screen.getByText(/성취기준 적용 시 고려 사항 보기/);
    fireEvent.click(summary);
    const notes = within(summary.closest('details')!).getAllByRole('listitem');
    expect(notes).toHaveLength(codes.length);
    notes.forEach((note, i) => expect(note.textContent?.startsWith(codes[i])).toBe(true));
  });

  it('distinguishes a failed vocational commentary load from missing source material', async () => {
    vi.spyOn(pdfCommentary, 'loadSubjectCommentary').mockRejectedValueOnce(new Error('offline'));
    renderApp(['/unit/6-2']);
    expect(await screen.findByRole('alert')).toHaveTextContent(/불러오지 못했습니다/);
    expect(screen.queryByText(/이 과목 원문에는/)).not.toBeInTheDocument();
  });

  it('renders /unit/1-1 with official PDF coreIdeas, contentElements, async commentary accordion ([12정01-01]), and /unit/5-1 commentary', async () => {
    const unit11Meta = getUnitMeta('1-1')!;
    const { unmount } = renderApp(['/unit/1-1']);

    await screen.findByRole('heading', { name: /1-1\. 컴퓨팅 시스템/ });

    // Official PDF coreIdeas & contentElements
    expect(screen.getByText(unit11Meta.coreIdeas[0])).toBeInTheDocument();
    expect(
      screen.getByText(unit11Meta.contentElements.knowledge[0]),
    ).toBeInTheDocument();
    expect(
      screen.getByText(unit11Meta.contentElements.process[0]),
    ).toBeInTheDocument();
    expect(
      screen.getByText(unit11Meta.contentElements.attitude[0]),
    ).toBeInTheDocument();

    // Private assessment text and internal milestone codes must never appear
    expect(document.body.textContent ?? '').not.toContain('첨부하신 2026학년도');
    expect(document.body.textContent ?? '').not.toMatch(/\bM[1-5]\b/);

    // Asynchronously loads and expands official 성취기준 해설 ([12정01-01])
    const summaryEl = await screen.findByText(/\[12정01-01\].*해설/);
    const detailsEl = summaryEl.closest('details') as HTMLDetailsElement;
    expect(detailsEl).toBeTruthy();
    expect(detailsEl.open).toBe(false);

    fireEvent.click(summaryEl);
    expect(detailsEl.open).toBe(true);
    expect(
      screen.getByText(
        /네트워크의 개념과 구성요소, 유·무선 통신의 특성 등을 구체적인 예를 들어 설명/,
      ),
    ).toBeInTheDocument();

    unmount();

    renderApp(['/unit/5-1']);
    await screen.findByRole('heading', { name: /5-1\. 프로그래밍/ });
    expect(screen.getAllByText(/별책 20/).length).toBeGreaterThanOrEqual(1);
    const explanation = await screen.findByText(/\[12정과01-02\].*해설/);
    fireEvent.click(explanation);
    expect(screen.getByText(/많은 알고리즘의 코드가 재귀적으로 구성되어/)).toBeVisible();
    const notes = screen.getByText(/성취기준 적용 시 고려 사항 보기 \(2항목\)/);
    fireEvent.click(notes);
    expect(screen.getByText(/수학적 귀납법을 적용할 때/)).toBeVisible();
  });

  it('clears previous unit official commentary immediately when navigating from /unit/1-1 to /unit/5-1 without stale content', async () => {
    let routerNavigate: ReturnType<typeof useNavigate> | null = null;

    function NavProbe() {
      routerNavigate = useNavigate();
      return null;
    }

    render(
      <MemoryRouter initialEntries={['/unit/1-1']}>
        <NavProbe />
        <App />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: /1-1\. 컴퓨팅 시스템/ });
    await screen.findByText(/\[12정01-01\].*해설/);
    expect(
      screen.getByText(/성취기준 적용 시 고려 사항 보기/),
    ).toBeInTheDocument();

    // Navigate directly inside the same mounted UnitPage from /unit/1-1 to /unit/5-1
    act(() => {
      routerNavigate!('/unit/5-1');
    });

    await screen.findByRole('heading', { name: /5-1\. 프로그래밍/ });
    expect(screen.queryByText(/\[12정01-01\].*해설/)).not.toBeInTheDocument();
    expect(await screen.findByText(/\[12정과01-02\].*해설/)).toBeInTheDocument();
    expect(screen.getByText(/성취기준 적용 시 고려 사항 보기 \(2항목\)/)).toBeInTheDocument();
    expect(
      screen.queryByText(
        /네트워크의 개념과 구성요소, 유·무선 통신의 특성 등을 구체적인 예를 들어 설명/,
      ),
    ).not.toBeInTheDocument();
  });

  it('renders /labs with all 26 ready labs upfront and omits the planned <details> section without M1~M5 codes', async () => {
    renderApp(['/labs']);

    const title = await screen.findByRole('heading', { name: '인터랙티브 체험 랩' });
    expect(title.closest('header')).toHaveTextContent(curriculumStats.subjectCount + '개 과목');
    expect(document.body).not.toHaveTextContent('5개 과목');

    const readyLabs = registry.getReadyLabs();
    const plannedLabs = registry.getPlannedLabs();
    expect(readyLabs).toHaveLength(26);
    expect(plannedLabs).toHaveLength(0);

    // All 26 ready labs shown upfront (not inside details)
    for (const lab of readyLabs) {
      const heading = screen.getByText(lab.title);
      expect(heading.closest('details')).toBeNull();
    }

    // No collapsed planned <details> section when 0 planned labs remain
    expect(
      screen.queryByText(/앞으로 추가될 체험 랩 보기/),
    ).not.toBeInTheDocument();

    // Zero internal milestone codes
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/\bM[1-5]\b/);
  });

  it('keeps the lab introductions separate from the visible questions', async () => {
    renderApp(['/labs']);
    await screen.findByRole('searchbox', { name: '체험 찾기' });
    const cards = screen.getAllByRole('article');
    const ready = registry.getReadyLabs();
    expect(cards).toHaveLength(ready.length);
    for (const [i, card] of cards.entries()) {
      expect(card).toHaveAccessibleName(ready[i].title);
      expect(card.querySelector('svg.lab-diagram[aria-hidden="true"]')?.childElementCount).toBeGreaterThan(0);
      const links = within(card).getAllByRole('link');
      expect(links.map(link => link.getAttribute('href'))).toEqual(
        ready[i].presets.map(preset => `/lab/${ready[i].id}?preset=${preset.id}`),
      );
    }
    const first = within(cards[0]);
    const toggle = first.getByRole('button', { name: `${ready[0].title} 소개` });
    const intro = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(intro).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(intro).toBeVisible();
    expect(intro).toHaveTextContent(ready[0].summary);
    expect(intro).toHaveTextContent(ready[0].unitIds.join(', '));
    expect(first.getAllByRole('link')).toHaveLength(2);
    fireEvent.click(toggle);
    expect(intro).not.toBeVisible();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('clears just the search term with the button or Escape and keeps the subject', async () => {
    renderApp(['/labs?subject=info']);
    const search = await screen.findByRole('searchbox', { name: '체험 찾기' });
    const picker = screen.getByRole('combobox', { name: '과목별 체험 랩 필터' });
    const selected = screen.getByRole('button', { name: '정보', pressed: true });
    const total = document.querySelectorAll('article a').length;
    fireEvent.change(search, { target: { value: '스마트 팜' } });
    expect(document.querySelectorAll('article a')).toHaveLength(1);
    expect(document.querySelector('article mark')).toHaveTextContent('스마트 팜');
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
    expect(document.querySelectorAll('article a')).toHaveLength(total);

    fireEvent.change(search, { target: { value: '인터넷이 끊겨도' } });
    fireEvent.keyDown(search, { key: 'Escape', isComposing: true });
    expect(search).toHaveValue('인터넷이 끊겨도');
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search).toHaveValue('');
    expect(picker).toHaveValue('info');
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelectorAll('article a')).toHaveLength(total);
    document.documentElement.scrollTop = 1500;
    fireEvent.click(screen.getByRole('button', { name: '목록 처음으로' }));
    expect(search).toHaveFocus();
    expect(document.documentElement.scrollTop).toBe(0);
  });

  it('highlights the original spelling when a query skips spaces, dots or hyphens', async () => {
    renderApp(['/labs']);
    const search = await screen.findByRole('searchbox', { name: '체험 찾기' });
    for (const [term, original] of [
      ['두초승달', '두 초승달'],
      ['knn', 'k-NN'],
      ['Knn결정트리', 'k-NN · 결정 트리'],
    ]) {
      fireEvent.change(search, { target: { value: term } });
      const result = document.querySelector('a[href*="preset=decision-boundaries"]');
      expect(result?.querySelector('mark')?.textContent).toBe(original);
      expect(result).toHaveTextContent('두 초승달을 직선 하나로 나눌 수 있을까?');
    }
    fireEvent.change(search, { target: { value: ' ·- ' } });
    expect(document.querySelector('article mark')).toBeNull();
    expect(document.querySelectorAll('article a')).toHaveLength(57);
  });

  it('recovers from an empty result without losing the search focus', async () => {
    renderApp(['/labs?subject=info&q=unmatched%20word']);
    const all = await screen.findByRole('button', { name: '전체 질문 보기' });
    fireEvent.click(all);
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expect(screen.getByRole('combobox')).toHaveValue('all');
    expect(document.querySelectorAll('article a')).toHaveLength(57);
  });

  it('restores a filtered question map from the URL and clears both filters', async () => {
    renderApp(['/labs?subject=info&q=스마트%20팜']);
    const search = await screen.findByRole('searchbox', { name: '체험 찾기' });
    expect(search).toHaveValue('스마트 팜');
    const subject = screen.getByRole('combobox', { name: '과목별 체험 랩 필터' });
    expect(subject).toHaveValue('info');
    expect(screen.getByRole('link', { name: /인터넷이 끊겨도/ })).toHaveAttribute(
      'href', '/lab/iot-physical-lab?preset=iot-4stage',
    );
    fireEvent.click(screen.getByRole('button', { name: '검색 조건 지우기' }));
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(subject).toHaveValue('all');
    expect(document.querySelectorAll('article a[href*="preset="]')).toHaveLength(57);
  });

  it('opens experiments by question and narrows the directory by question or concept', async () => {
    renderApp(['/labs']);
    const search = await screen.findByRole('searchbox', { name: '체험 찾기' });
    const questions = () => Array.from(document.querySelectorAll('article a[href*="preset="]'));
    expect(questions()).toHaveLength(57);
    expect(new Set(questions().map(item => item.getAttribute('href'))).size).toBe(57);
    expect(questions().every(item => item.textContent?.includes('?'))).toBe(true);
    fireEvent.change(search, { target: { value: '컵라면' } });
    expect(questions()).toHaveLength(1);
    expect(questions()[0].textContent).toContain('같이 산 건수');
    fireEvent.change(search, { target: { value: '없는 체험 제목' } });
    expect(screen.getByText(/조건에 맞는 체험이 없어요/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '검색 조건 지우기' }));
    expect(questions()).toHaveLength(57);
    fireEvent.change(search, { target: { value: 'Q 학습' } });
    const link = screen.getByRole('link', { name: /목표에 닿기 전/ });
    expect(link).toHaveAttribute('href', '/lab/reinforcement-lab?preset=gridworld-qlearning');
    fireEvent.click(link);
    // The workspace route and the first experiment load in separate lazy imports.
    const move = await screen.findByRole(
      'button',
      { name: '목표로 한 칸 이동' },
      { timeout: 5000 },
    );
    expect(move).toBeInTheDocument();
  });

  it('shows the directory preview, guide badge and curriculum links for a mapped planned lab', async () => {
    const lab = mockPlannedLab('network-lab');
    const directory = renderApp(['/labs']);
    const summary = await screen.findByText('앞으로 추가될 체험 랩 보기 (1개)');
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    expect(within(details).getByText(lab.title)).toBeInTheDocument();
    expect(details).not.toHaveTextContent(/\bM[1-5]\b/);
    directory.unmount();

    const guide = renderApp(['/guide']);
    expect(await screen.findByText('체험 추가 예정')).toBeInTheDocument();
    expect(screen.getByText(/향후 공개될 체험 랩/)).toBeInTheDocument();
    guide.unmount();

    renderApp(['/curriculum']);
    const filter = await screen.findByLabelText('체험 상태');
    expect(within(filter).getByText('체험 추가 예정')).toHaveValue('planned');
    fireEvent.change(filter, { target: { value: 'planned' } });
    const links = screen.getAllByRole('link', { name: '체험 추가 예정' });
    expect(links).toHaveLength(screen.getAllByRole('article').length);
    fireEvent.click(links[0]);
    expect(
      await screen.findByRole('heading', { name: lab.title }),
    ).toBeInTheDocument();
    expect(screen.getByText('체험 추가 예정')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/\bM[1-5]\b/);
  });

  it('omits the curriculum option when the only planned lab has no concept mapping', async () => {
    mockPlannedLab('future-lab');
    const guide = renderApp(['/guide']);
    expect(await screen.findByText('체험 추가 예정')).toBeInTheDocument();
    guide.unmount();

    renderApp(['/curriculum']);
    const filter = await screen.findByLabelText('체험 상태');
    expect(within(filter).queryByText('체험 추가 예정')).not.toBeInTheDocument();
  });

  it('recovers cleanly on malformed /lab URL params, renders activated M4 labs & synthetic PlannedLabView, hides empty planned filter, and supports SubjectPage & 404 fallback', async () => {
    // Malformed query params recover cleanly without crashing
    const { unmount } = renderApp([
      '/lab/sorting-lab?preset=bad&seed=abc&p=invalid&concept=nonexistent',
    ]);

    const labSection = await waitFor(() => {
      const el = document.querySelector('[data-lab-id="sorting-lab"]');
      expect(el).toBeInTheDocument();
      return el as HTMLElement;
    });

    expect(labSection.getAttribute('data-preset-id')).toBe('basic-compare');
    expect(Number(labSection.getAttribute('data-seed'))).toBeGreaterThan(0);

    // Presentation mode hides global header & footer while preserving main#top
    expect(document.querySelector('header')).toBeInTheDocument();
    const presentToggle = screen.getByRole('button', { name: /시연 확대/ });
    fireEvent.click(presentToggle);
    await waitFor(() => {
      expect(document.querySelector('header')).not.toBeInTheDocument();
      expect(document.querySelector('main#top')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /일반 보기/ }));
    await waitFor(() => {
      expect(document.querySelector('header')).toBeInTheDocument();
    });

    unmount();

    // Activated M4 lab loads live without M1~M5 codes
    const readyM4Render = renderApp(['/lab/neural-net-lab']);
    await waitFor(() => {
      expect(
        document.querySelector('[data-lab-id="neural-net-lab"]'),
      ).toBeInTheDocument();
    });
    expect(document.body.textContent ?? '').not.toMatch(/\bM[1-5]\b/);
    readyM4Render.unmount();

    // Keep PlannedLabView covered for future planned labs
    const syntheticPlannedLab: LabModuleMeta = {
      id: 'future-quantum-lab',
      title: '미래 확장 체험 랩',
      shortTitle: '미래 확장 랩',
      summary: '향후 추가될 예정 랩의 안내 화면 확장성을 검증하기 위한 합성 메타데이터입니다.',
      category: 'ai',
      status: 'planned',
      milestone: 'M4',
      subjectIds: ['ai-basics'],
      unitIds: ['2-2'],
      presets: [
        {
          id: 'preview-core',
          label: '핵심 활동 미리보기',
          description: '예정 활동 설명입니다.',
          tier: 'core',
          defaultParams: {},
          missions: [
            {
              id: 'future-m1',
              question: '예정 탐구 질문 예시입니다.',
              hint: '예정 힌트 예시입니다.',
            },
          ],
        },
      ],
    };
    const plannedRender = render(
      <MemoryRouter initialEntries={['/lab/future-quantum-lab']}>
        <PlannedLabView
          lab={syntheticPlannedLab}
          preset={syntheticPlannedLab.presets[0]}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('heading', { name: '미래 확장 체험 랩' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/체험 추가 예정/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(document.body.textContent ?? '').not.toMatch(/\bM[1-5]\b/);
    plannedRender.unmount();

    // CurriculumPage hides empty 'planned' experience option when 0 planned labs exist
    const currRender = renderApp(['/curriculum']);
    const expSelect = (await screen.findByLabelText(
      '체험 상태',
    )) as HTMLSelectElement;
    const optionValues = Array.from(expSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['all', 'ready', 'reading']);
    currRender.unmount();

    // Subject page renders nature, goals, units
    const subjectRender = renderApp(['/subject/info']);
    expect(
      await screen.findByRole('heading', { name: '정보' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '컴퓨팅 시스템' }),
    ).toBeInTheDocument();
    subjectRender.unmount();

    // 404 fallback renders clean navigation links
    renderApp(['/no-such-page-xyz']);
    expect(await screen.findByText(/찾을 수 없습니다/)).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /홈/ }).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('connects each sorting starter to the correct preset and moves keyboard focus to the full lab', async () => {
    renderApp(['/lab/sorting-lab?preset=basic-compare']);
    const lab = registry.getLabById('sorting-lab')!;
    const first = await screen.findByRole('button', { name: '두 방법으로 정리하기' });
    fireEvent.click(first);
    const sheet = document.querySelector('.print-sheet')!;
    expect(sheet).toHaveTextContent('같은 카드 줄을 두 방법으로 정리하고');
    expect(sheet).toHaveTextContent(lab.presets[0].missions[0].question);
    expect(sheet).not.toHaveTextContent('개념과 연결하기');
    const utilities = screen.getByRole('button', { name: '수업 도구' });
    expect(utilities).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(utilities);
    expect(utilities).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: '본 실험으로 이동' }));
    expect(screen.getByRole('heading', { name: '본 실험' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: '첫 실험으로 이동' }));
    expect(screen.getByRole('region', { name: /거의 정리된 카드/ })).toContainElement(document.activeElement as HTMLElement);
    fireEvent.click(within(screen.getByRole('group', { name: '체험 프리셋 선택' })).getByText(lab.presets[1].label));
    expect(await screen.findByRole('button', { name: '3을 기준으로 나누기' })).toBeInTheDocument();
    expect(first).not.toBeInTheDocument();
    const compact = screen.getByRole('combobox', { name: '체험 고르기' });
    expect(compact).toHaveValue('divide-conquer');
    expect(sheet).toHaveTextContent('3을 기준으로 나눈 다음');
    fireEvent.change(compact, { target: { value: 'basic-compare' } });
    expect(await screen.findByRole('button', { name: '두 방법으로 정리하기' })).toBeInTheDocument();
  });

  it('supports LabShell presentation toggle, WAI-ARIA tabs keyboard navigation, persisted mission checkboxes, hint expansion, playback bar, summary copy, and print sheet', async () => {
    clearStudyData();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const lab = registry.getLabById('sorting-lab')!;
    const preset = lab.presets[0];
    const concept = getConceptById('info-1-3-selection-sort')!;
    const onTogglePresentation = vi.fn();
    const onSelectPreset = vi.fn();
    const onReset = vi.fn();
    const onPlayPause = vi.fn();
    const onStepDelta = vi.fn();
    const onSeek = vi.fn();
    const onSpeedChange = vi.fn();

    const playback: StepPlaybackState = {
      currentStep: 2,
      totalSteps: 10,
      isPlaying: false,
      speedMs: 600,
      stepLabel: '최솟값 비교',
      onPlayPause,
      onStepDelta,
      onSeek,
      onSpeedChange,
    };

    const shareUrl =
      'https://example.edu/#/lab/sorting-lab?preset=basic-compare&seed=77';
    const summary: LabExperimentSummary = {
      labTitle: lab.title,
      presetLabel: preset.label,
      seed: 77,
      params: [
        { label: '배열 크기', value: '16' },
        { label: '입력 상태', value: '거의 정렬됨' },
      ],
      metrics: [
        { label: '선택 정렬 비교', value: '120회' },
        { label: '삽입 정렬 비교', value: '19회' },
      ],
      observationNote: '거의 정렬된 배열에서는 삽입 정렬의 비교가 크게 감소함',
      reproduceUrl: shareUrl,
    };

    const { rerender, unmount } = render(
      <MemoryRouter>
        <LabShell
          lab={lab}
          preset={preset}
          concept={concept}
          presentationMode={false}
          onTogglePresentation={onTogglePresentation}
          onSelectPreset={onSelectPreset}
          onReset={onReset}
          playback={playback}
          summary={summary}
          shareUrl={shareUrl}
        >
          <div data-testid="mock-canvas">Canvas Stage</div>
        </LabShell>
      </MemoryRouter>,
    );

    // Connected concept banner
    const conceptBanner = screen.getByLabelText('연계 개념 안내');
    expect(within(conceptBanner).getByText(concept.title)).toBeInTheDocument();

    // WAI-ARIA Tabs linkage and keyboard navigation (ArrowRight, ArrowLeft, Home, End)
    const controlsTab = screen.getByRole('tab', { name: '안내 · 요약' });
    const missionsTab = screen.getByRole('tab', { name: '탐구 미션' });
    const conceptsTab = screen.getByRole('tab', { name: '관련 개념' });

    const controlsPanelId = controlsTab.getAttribute('aria-controls');
    const missionsPanelId = missionsTab.getAttribute('aria-controls');
    const conceptsPanelId = conceptsTab.getAttribute('aria-controls');
    expect(controlsPanelId).toBeTruthy();
    expect(missionsPanelId).toBeTruthy();
    expect(conceptsPanelId).toBeTruthy();
    expect(document.getElementById(missionsPanelId!)?.getAttribute('role')).toBe(
      'tabpanel',
    );
    expect(
      document.getElementById(missionsPanelId!)?.getAttribute('aria-labelledby'),
    ).toBe(missionsTab.id);

    expect(missionsTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(missionsTab, { key: 'ArrowRight' });
    expect(conceptsTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(conceptsTab);
    fireEvent.keyDown(conceptsTab, { key: 'Home' });
    expect(controlsTab).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(controlsTab);
    fireEvent.keyDown(controlsTab, { key: 'End' });
    expect(conceptsTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(conceptsTab, { key: 'ArrowLeft' });
    expect(missionsTab).toHaveAttribute('aria-selected', 'true');

    // Presentation mode toggle
    fireEvent.click(screen.getByRole('button', { name: /시연 확대/ }));
    expect(onTogglePresentation).toHaveBeenCalledTimes(1);

    // Playback bar controls
    const seekSlider = screen.getByRole('slider', { name: '단계 이동' });
    expect(seekSlider).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /재생/ }));
    expect(onPlayPause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /다음 단계/ }));
    expect(onStepDelta).toHaveBeenCalledWith(1);

    // Mission checkbox toggles and persists to studyStorage
    const firstMission = preset.missions[0];
    const missionCheckbox = screen.getByRole('checkbox', {
      name: new RegExp(firstMission.question.slice(0, 15)),
    }) as HTMLInputElement;
    expect(missionCheckbox.checked).toBe(false);
    fireEvent.click(missionCheckbox);
    expect(missionCheckbox.checked).toBe(true);
    expect(getCompletedMissions(lab.id, preset.id)).toContain(firstMission.id);

    // Expand mission hint and assert details.open === true
    const hintSummaries = screen.getAllByText('힌트 보기');
    const hintDetails = hintSummaries[0].closest('details') as HTMLDetailsElement;
    expect(hintDetails.open).toBe(false);
    fireEvent.click(hintSummaries[0]);
    expect(hintDetails.open).toBe(true);
    expect(screen.getByText(firstMission.hint)).toBeInTheDocument();

    // Copy formatted summary containing seed and reproduce URL
    fireEvent.click(screen.getByRole('button', { name: /실험 요약 복사/ }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    const copiedText = writeTextMock.mock.calls[0][0] as string;
    expect(copiedText).toContain(lab.title);
    expect(copiedText).toContain('77');
    expect(copiedText).toContain(shareUrl);
    expect(copiedText).toContain('120회');

    // Print sheet exists and contains summary fields
    const printSheet = document.querySelector('.print-sheet') as HTMLElement;
    expect(printSheet).toBeInTheDocument();
    expect(printSheet.textContent).toContain('77');
    expect(printSheet.textContent).toContain(shareUrl);
    expect(printSheet.textContent).toContain('배열 크기');
    expect(printSheet.textContent).toContain(firstMission.question);

    // Seek slider disables when totalSteps <= 1
    rerender(
      <MemoryRouter>
        <LabShell
          lab={lab}
          preset={preset}
          concept={concept}
          presentationMode={false}
          onTogglePresentation={onTogglePresentation}
          onSelectPreset={onSelectPreset}
          onReset={onReset}
          playback={{ ...playback, currentStep: 0, totalSteps: 1 }}
          summary={summary}
          shareUrl={shareUrl}
        >
          <div data-testid="mock-canvas">Canvas Stage</div>
        </LabShell>
      </MemoryRouter>,
    );
    expect(screen.getByRole('slider', { name: '단계 이동' })).toBeDisabled();

    // Remount preserves mission checked state from studyStorage
    unmount();
    render(
      <MemoryRouter>
        <LabShell
          lab={lab}
          preset={preset}
          presentationMode={false}
          onTogglePresentation={onTogglePresentation}
          onSelectPreset={onSelectPreset}
          onReset={onReset}
          playback={null}
          summary={summary}
          shareUrl={shareUrl}
        >
          <div>Canvas Stage</div>
        </LabShell>
      </MemoryRouter>,
    );
    const remountedCheckbox = screen.getByRole('checkbox', {
      name: new RegExp(firstMission.question.slice(0, 15)),
    }) as HTMLInputElement;
    expect(remountedCheckbox.checked).toBe(true);
  });

  it('wires preset switching, connected concept banner, seed preservation, and summary copy inside /lab/:labId', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    renderApp([
      '/lab/sorting-lab?preset=divide-conquer&seed=314&concept=info-1-3-quick-sort',
    ]);

    const labEl = await waitFor(
      () => {
        const el = document.querySelector('[data-lab-id="sorting-lab"]');
        expect(el).toBeInTheDocument();
        return el as HTMLElement;
      },
      { timeout: 4000 },
    );
    expect(labEl.getAttribute('data-preset-id')).toBe('divide-conquer');
    expect(labEl.getAttribute('data-seed')).toBe('314');

    // Connected concept banner displays quick sort and unit back-link
    const banner = screen.getByLabelText('연계 개념 안내');
    expect(within(banner).getByText('퀵 정렬 (Quick Sort)')).toBeInTheDocument();
    expect(
      within(banner).getByRole('link', { name: '단원으로 돌아가기' }),
    ).toHaveAttribute('href', '/unit/1-3?focus=info-1-3-quick-sort');

    // Summary copy from full LabWorkspacePage includes seed 314 and reproduce URL
    fireEvent.click(screen.getByRole('button', { name: /실험 요약 복사/ }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    const copied = writeTextMock.mock.calls[0][0] as string;
    expect(copied).toContain('314');
    expect(copied).toContain('#/lab/sorting-lab?preset=divide-conquer&seed=314');

    // Switching preset updates rendered lab preset without crashing
    fireEvent.click(
      screen.getByRole('button', { name: '선택·버블·삽입 정렬 비교' }),
    );
    await waitFor(() => {
      expect(
        document
          .querySelector('[data-lab-id="sorting-lab"]')
          ?.getAttribute('data-preset-id'),
      ).toBe('basic-compare');
    });
  });

  it('syncs onParamsChange to ?p=/?seed= without loops, supports browser Back to empty ?p=, and cleanly resets params/seed/playback', async () => {
    const encodedHistoryEntry = encodeUrlParams({ text: 'FROM_HISTORY', step: 7 });
    let currentSearch = '';
    let routerNavigate: ReturnType<typeof useNavigate> | null = null;

    function RouterProbe() {
      const loc = useLocation();
      const nav = useNavigate();
      currentSearch = loc.search;
      routerNavigate = nav;
      return null;
    }

    render(
      <MemoryRouter
        initialEntries={[
          '/lab/compression-lab',
          `/lab/compression-lab?p=${encodedHistoryEntry}&seed=200`,
        ]}
        initialIndex={0}
      >
        <RouterProbe />
        <App />
      </MemoryRouter>,
    );

    const probeEl = await waitFor(
      () => {
        const el = document.querySelector('[data-lab-id="compression-lab"]');
        expect(el).toBeInTheDocument();
        return el as HTMLElement;
      },
      { timeout: 4000 },
    );

    expect(probeEl.getAttribute('data-seed')).toBe('42');
    expect(probeEl.getAttribute('data-initial-params')).toBe('null');

    // 1) Emit params -> updates ?p= and ?seed=99 without churning initialParams or looping
    fireEvent.click(screen.getByRole('button', { name: 'Emit Params' }));
    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(sp.get('seed')).toBe('99');
      expect(decodeUrlParams(sp.get('p'))).toEqual({
        text: 'HELLO_WORLD',
        step: 3,
      });
    });
    expect(probeStats.initialParamsChangeCount).toBe(0);
    const rendersAfterFirstEmit = probeStats.renderCount;
    expect(rendersAfterFirstEmit).toBeLessThan(8);

    // 2) Emitting identical params is deduped before state updates (zero redundant renders)
    fireEvent.click(screen.getByRole('button', { name: 'Emit Params' }));
    expect(probeStats.renderCount).toBe(rendersAfterFirstEmit);

    // 3) Emit playback & summary, then click Reset -> immediately passes clean initialParams/seed and clears URL
    fireEvent.click(screen.getByRole('button', { name: 'Emit Playback' }));
    fireEvent.click(screen.getByRole('button', { name: 'Emit Summary' }));
    expect(screen.getByText('탐구 단계 2')).toBeInTheDocument();
    expect(screen.getAllByText('62%').length).toBeGreaterThanOrEqual(1);

    const snapshotsBeforeReset = probeStats.snapshots.length;
    fireEvent.click(screen.getByRole('button', { name: '초기화' }));

    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(sp.get('p')).toBeNull();
      expect(sp.get('seed')).toBeNull();
    });

    // Verify the very first render after Reset already had clean seed=42 & initialParams=undefined (no race!)
    const postResetSnapshots = probeStats.snapshots.slice(snapshotsBeforeReset);
    expect(postResetSnapshots.length).toBeGreaterThanOrEqual(1);
    expect(postResetSnapshots[0].resetSignal).toBe(1);
    expect(postResetSnapshots[0].seed).toBe(42);
    expect(postResetSnapshots[0].initialParams).toBeUndefined();
    expect(screen.queryByText('탐구 단계 2')).not.toBeInTheDocument();
    expect(screen.queryByText('62%')).not.toBeInTheDocument();

    // 4) Navigate forward to history entry with ?p=FROM_HISTORY&seed=200, then Back to clean URL
    act(() => {
      routerNavigate!(1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="compression-lab"]');
      expect(el?.getAttribute('data-seed')).toBe('200');
      expect(el?.getAttribute('data-initial-params')).toBe(
        JSON.stringify({ text: 'FROM_HISTORY', step: 7 }),
      );
    });

    // Emit live params on entry 1, then navigate Back to clean entry 0 (empty ?p=)
    fireEvent.click(screen.getByRole('button', { name: 'Emit Params' }));
    await waitFor(() => {
      expect(new URLSearchParams(currentSearch).get('seed')).toBe('99');
    });

    act(() => {
      routerNavigate!(-1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="compression-lab"]');
      expect(el?.getAttribute('data-seed')).toBe('42');
      expect(el?.getAttribute('data-initial-params')).toBe('null');
    });
    // Ensure stale liveParams ('HELLO_WORLD') did NOT stick into print-sheet/summary after Back
    const printSheet = document.querySelector('.print-sheet') as HTMLElement;
    expect(printSheet.textContent).not.toContain('HELLO_WORLD');
  });

  it('preserves child useEffect([presetId, resetSignal]) emissions across preset switch, Reset, and browser Back without double-reset', async () => {
    const encodedHistory = encodeUrlParams({ mode: 'iot-4stage', threshold: 75 });
    let currentSearch = '';
    let routerNavigate: ReturnType<typeof useNavigate> | null = null;

    function RouterProbe() {
      const loc = useLocation();
      const nav = useNavigate();
      currentSearch = loc.search;
      routerNavigate = nav;
      return null;
    }

    render(
      <MemoryRouter
        initialEntries={[
          '/lab/iot-physical-lab',
          `/lab/iot-physical-lab?p=${encodedHistory}&seed=123`,
        ]}
        initialIndex={0}
      >
        <RouterProbe />
        <App />
      </MemoryRouter>,
    );

    // Initial mount emits defaults, playback, and summary cleanly
    await waitFor(
      () => {
        const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
        expect(el).toBeInTheDocument();
        expect(screen.getByText('IoT 단계 0')).toBeInTheDocument();
        expect(screen.getAllByText('IOT-0').length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 4000 },
    );
    expect(
      decodeUrlParams(new URLSearchParams(currentSearch).get('p')),
    ).toEqual({ mode: 'iot-4stage', threshold: 40 });
    expect(
      document
        .querySelector('[data-lab-id="iot-physical-lab"]')
        ?.getAttribute('data-reset-signal'),
    ).toBe('0');

    // (a1) Click Reset immediately after mount (while URL already holds default params/seed),
    //      and click Reset a SECOND time consecutively — resetSignal must increment strictly once per click!
    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-reset-signal')).toBe('1');
      expect(screen.getByText('IoT 단계 1')).toBeInTheDocument();
      expect(screen.getAllByText('IOT-1').length).toBeGreaterThanOrEqual(1);
    });
    expect(
      decodeUrlParams(new URLSearchParams(currentSearch).get('p')),
    ).toEqual({ mode: 'iot-4stage', threshold: 40 });
    expect(
      document
        .querySelector('[data-lab-id="iot-physical-lab"]')
        ?.getAttribute('data-initial-params'),
    ).toBe('null');
    expect(Math.max(...autoProbeStats.resetSignalsObserved)).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-reset-signal')).toBe('2');
      expect(screen.getByText('IoT 단계 2')).toBeInTheDocument();
      expect(screen.getAllByText('IOT-2').length).toBeGreaterThanOrEqual(1);
    });
    expect(
      decodeUrlParams(new URLSearchParams(currentSearch).get('p')),
    ).toEqual({ mode: 'iot-4stage', threshold: 40 });
    expect(
      document
        .querySelector('[data-lab-id="iot-physical-lab"]')
        ?.getAttribute('data-initial-params'),
    ).toBe('null');
    expect(Math.max(...autoProbeStats.resetSignalsObserved)).toBe(2);

    // (a2) Edit params, then click Reset -> child effect emits defaults/playback/summary
    //      and LabWorkspacePage must NOT wipe them or double-increment resetSignal!
    fireEvent.click(screen.getByRole('button', { name: 'Edit Auto Params' }));
    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(sp.get('seed')).toBe('88');
      expect(decodeUrlParams(sp.get('p'))).toEqual({
        mode: 'iot-4stage',
        custom: 'EDITED',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(sp.get('seed')).toBe('42');
      expect(decodeUrlParams(sp.get('p'))).toEqual({
        mode: 'iot-4stage',
        threshold: 40,
      });
    });

    const afterResetEl = document.querySelector(
      '[data-lab-id="iot-physical-lab"]',
    );
    expect(afterResetEl?.getAttribute('data-reset-signal')).toBe('3');
    expect(afterResetEl?.getAttribute('data-initial-params')).toBe('null');
    expect(Math.max(...autoProbeStats.resetSignalsObserved)).toBe(3);
    expect(screen.getByText('IoT 단계 3')).toBeInTheDocument();
    expect(screen.getAllByText('IOT-3').length).toBeGreaterThanOrEqual(1);

    // (b) Switch preset -> child effect emits new preset's params/playback/summary
    //     without wiping them or spuriously incrementing resetSignal!
    fireEvent.click(
      screen.getByRole('button', { name: '교실 조명과 PWM' }),
    );
    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(sp.get('preset')).toBe('physical-pwm');
      expect(decodeUrlParams(sp.get('p'))).toEqual({
        mode: 'physical-pwm',
        duty: 50,
      });
    });

    const afterPresetEl = document.querySelector(
      '[data-lab-id="iot-physical-lab"]',
    );
    expect(afterPresetEl?.getAttribute('data-preset-id')).toBe('physical-pwm');
    expect(afterPresetEl?.getAttribute('data-reset-signal')).toBe('0');
    expect(screen.getByText('PWM 단계 0')).toBeInTheDocument();
    expect(screen.getAllByText('PWM-0').length).toBeGreaterThanOrEqual(1);

    // (c) Navigate forward to history entry with ?p=threshold:75&seed=123,
    //     edit params, then Back -> stale EDITED params must not stick;
    //     then external navigation to empty ?p= cleanly restores defaults!
    act(() => {
      routerNavigate!(1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('iot-4stage');
      expect(el?.getAttribute('data-seed')).toBe('123');
      expect(el?.getAttribute('data-initial-params')).toBe(
        JSON.stringify({ mode: 'iot-4stage', threshold: 75 }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Auto Params' }));
    await waitFor(() => {
      expect(new URLSearchParams(currentSearch).get('seed')).toBe('88');
    });

    act(() => {
      routerNavigate!(-1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('physical-pwm');
      expect(el?.getAttribute('data-seed')).toBe('42');
    });
    expect(
      (document.querySelector('.print-sheet') as HTMLElement).textContent,
    ).not.toContain('EDITED');

    // External navigation back to clean empty ?p= clears liveParams & restores default seed
    act(() => {
      routerNavigate!('/lab/iot-physical-lab');
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('iot-4stage');
      expect(el?.getAttribute('data-seed')).toBe('42');
      expect(el?.getAttribute('data-initial-params')).toBe('null');
    });
    expect(
      (document.querySelector('.print-sheet') as HTMLElement).textContent,
    ).not.toContain('EDITED');
  });

  it('handles same-scope browser Back to empty ?p= on an effect-driven lab without double-reset or stale params', async () => {
    const encodedModified = encodeUrlParams({
      mode: 'iot-4stage',
      threshold: 75,
    });
    let currentSearch = '';
    let routerNavigate: ReturnType<typeof useNavigate> | null = null;

    function RouterProbe() {
      const loc = useLocation();
      const nav = useNavigate();
      currentSearch = loc.search;
      routerNavigate = nav;
      return null;
    }

    render(
      <MemoryRouter
        initialEntries={[
          '/lab/iot-physical-lab',
          `/lab/iot-physical-lab?p=${encodedModified}&seed=123`,
        ]}
        initialIndex={1}
      >
        <RouterProbe />
        <App />
      </MemoryRouter>,
    );

    await waitFor(
      () => {
        const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
        expect(el?.getAttribute('data-seed')).toBe('123');
        expect(el?.getAttribute('data-initial-params')).toBe(
          JSON.stringify({ mode: 'iot-4stage', threshold: 75 }),
        );
      },
      { timeout: 4000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit Auto Params' }));
    await waitFor(() => {
      expect(new URLSearchParams(currentSearch).get('seed')).toBe('88');
    });

    // Browser Back to untouched empty ?p= on the SAME scope (iot-4stage)
    act(() => {
      routerNavigate!(-1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="iot-physical-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('iot-4stage');
      expect(el?.getAttribute('data-seed')).toBe('42');
      expect(el?.getAttribute('data-initial-params')).toBe('null');
      expect(el?.getAttribute('data-reset-signal')).toBe('1');
      expect(screen.getByText('IoT 단계 1')).toBeInTheDocument();
      expect(screen.getAllByText('IOT-1').length).toBeGreaterThanOrEqual(1);
    });
    expect(Math.max(...autoProbeStats.resetSignalsObserved)).toBe(1);
    expect(
      decodeUrlParams(new URLSearchParams(currentSearch).get('p')),
    ).toEqual({ mode: 'iot-4stage', threshold: 40 });
    expect(
      (document.querySelector('.print-sheet') as HTMLElement).textContent,
    ).not.toContain('EDITED');
  });

  it('remounts real data-prep-viz-lab across preset switches so revisiting Preset A via Back or external URL restores custom ?p= and ?seed= without stale clobbering', async () => {
    const customHistoryParams = {
      datasetId: 'school-energy-usage',
      column: 'kwh',
      missingStrategy: 'mean',
      removeOutliers: false,
      normalization: 'minmax',
    };
    const encodedHistoryCustom = encodeUrlParams(customHistoryParams);

    const customExternalParams = {
      datasetId: 'temp-icecream',
      column: 'poolVisitors',
      missingStrategy: 'drop',
      removeOutliers: true,
      normalization: 'zscore',
    };
    const encodedExternalCustom = encodeUrlParams(customExternalParams);

    let currentSearch = '';
    let routerNavigate: ReturnType<typeof useNavigate> | null = null;

    function RouterProbe() {
      const loc = useLocation();
      const nav = useNavigate();
      currentSearch = loc.search;
      routerNavigate = nav;
      return null;
    }

    render(
      <MemoryRouter
        initialEntries={[
          `/lab/data-prep-viz-lab?preset=preprocess-iqr&p=${encodedHistoryCustom}&seed=99`,
          '/lab/data-prep-viz-lab?preset=preprocess-iqr',
        ]}
        initialIndex={1}
      >
        <RouterProbe />
        <App />
      </MemoryRouter>,
    );

    // 1) Mount on Preset A (preprocess-iqr) and edit a parameter (toggle IQR outlier removal)
    await waitFor(
      () => {
        const el = document.querySelector('[data-lab-id="data-prep-viz-lab"]');
        expect(el).toBeInTheDocument();
        expect(el?.getAttribute('data-preset-id')).toBe('preprocess-iqr');
      },
      { timeout: 4000 },
    );

    const outlierBtn = screen.getByRole('button', { name: /IQR 이상치 제거/ });
    fireEvent.click(outlierBtn);
    expect(outlierBtn).toHaveAttribute('aria-pressed', 'true');

    await waitFor(() => {
      const sp = new URLSearchParams(currentSearch);
      expect(decodeUrlParams(sp.get('p'))).toMatchObject({
        datasetId: 'student-sleep-score',
        removeOutliers: true,
      });
    });

    // 2) Switch to Preset B (table-join)
    const presetGroup = screen.getByRole('group', { name: '체험 프리셋 선택' });
    fireEvent.click(
      within(presetGroup).getByRole('button', { name: /두 테이블 통합/ }),
    );
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="data-prep-viz-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('table-join');
    });

    // 3) Browser Back to history entry Preset A?p=<custom>&seed=99 -> must restore custom params & seed=99
    act(() => {
      routerNavigate!(-1);
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="data-prep-viz-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('preprocess-iqr');
      expect(
        (screen.getByLabelText('데이터셋 선택') as HTMLSelectElement).value,
      ).toBe('school-energy-usage');
    });

    expect(
      (screen.getByLabelText('분석 열 선택') as HTMLSelectElement).value,
    ).toBe('kwh');
    expect(
      screen.getByRole('button', { name: /IQR 이상치 제거/ }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /Min-Max/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const backSearch = new URLSearchParams(currentSearch);
    expect(backSearch.get('seed')).toBe('99');
    expect(decodeUrlParams(backSearch.get('p'))).toEqual(customHistoryParams);

    // 4) Switch to Preset B again, then external navigation to Preset A?p=<custom2>&seed=105
    fireEvent.click(
      within(presetGroup).getByRole('button', { name: /두 테이블 통합/ }),
    );
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="data-prep-viz-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('table-join');
    });

    act(() => {
      routerNavigate!(
        `/lab/data-prep-viz-lab?preset=preprocess-iqr&p=${encodedExternalCustom}&seed=105`,
      );
    });
    await waitFor(() => {
      const el = document.querySelector('[data-lab-id="data-prep-viz-lab"]');
      expect(el?.getAttribute('data-preset-id')).toBe('preprocess-iqr');
      expect(
        (screen.getByLabelText('데이터셋 선택') as HTMLSelectElement).value,
      ).toBe('temp-icecream');
    });

    expect(
      (screen.getByLabelText('분석 열 선택') as HTMLSelectElement).value,
    ).toBe('poolVisitors');
    expect(
      screen.getByRole('button', { name: /IQR 이상치 제거/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Z-점수/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const extSearch = new URLSearchParams(currentSearch);
    expect(extSearch.get('seed')).toBe('105');
    expect(decodeUrlParams(extSearch.get('p'))).toEqual(customExternalParams);
  });
});
