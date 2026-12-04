import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App';
import { LabShell } from '../src/components/LabShell';
import { curriculumStats, getConceptById } from '../src/data/curriculum';
import { getUnitMeta } from '../src/data/curriculumMeta';
import { getLabById, getPlannedLabs, getReadyLabs } from '../src/labs/registry';
import {
  clearStudyData,
  getBookmarks,
  getCompletedMissions,
  toggleBookmark,
  toggleMission,
} from '../src/lib/studyStorage';
import type { LabExperimentSummary, StepPlaybackState } from '../src/labs/types';

function renderApp(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <App />
    </MemoryRouter>,
  );
}

describe('Task 4: App Shell, Guide, Encyclopedia, Official PDF Accordion & LabShell', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders HomePage (/) with all 5 subjects, dynamic conceptCount, 5 ready labs, and zero internal milestone codes', async () => {
    renderApp(['/']);

    expect(document.querySelector('main#top')).toBeInTheDocument();
    expect(screen.getByText('본문으로 건너뛰기')).toBeInTheDocument();

    await screen.findByRole('heading', {
      name: '정보과 인터랙티브 개념 탐구실',
    });

    // All 5 subjects rendered
    for (const subjectName of [
      '정보',
      '인공지능 기초',
      '데이터 과학',
      '소프트웨어와 생활',
      '정보과학',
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

    // All 5 ready labs rendered
    for (const lab of getReadyLabs()) {
      expect(screen.getByText(lab.title)).toBeInTheDocument();
    }

    // No internal milestone codes in student UI
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/\bM[1-4]\b/);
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

    expect(screen.getAllByText(/명시/).length).toBeGreaterThanOrEqual(1);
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

    expect(getBookmarks()).toEqual([]);
    expect(getCompletedMissions('sorting-lab', 'basic-compare')).toEqual([]);
    expect(within(main).getByRole('status')).toHaveTextContent(/초기화/);

    // Also verify header reset clears study data cleanly
    toggleBookmark('info-1-2-huffman-coding');
    expect(getBookmarks()).toEqual(['info-1-2-huffman-coding']);
    const header = document.querySelector('header') as HTMLElement;
    fireEvent.click(
      within(header).getByRole('button', { name: /내 기록 초기화/ }),
    );
    await waitFor(() => {
      expect(getBookmarks()).toEqual([]);
      expect(within(header).getByRole('status')).toHaveTextContent(/초기화/);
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

    // 3) Clear search and test combined filters: subject + level (심화) + basis (명시)
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.change(subjectSelect, { target: { value: 'ai-basics' } });
    fireEvent.change(levelSelect, { target: { value: '심화' } });
    fireEvent.change(basisSelect, { target: { value: '명시' } });
    const resultSummary = screen.getByTestId('curriculum-result-count');
    expect(resultSummary.textContent).toMatch(/개/);

    // Reset subject/level/basis and filter by experience state: 바로 체험 vs 읽기·탐구 자료
    fireEvent.change(subjectSelect, { target: { value: 'all' } });
    fireEvent.change(levelSelect, { target: { value: 'all' } });
    fireEvent.change(basisSelect, { target: { value: 'all' } });

    fireEvent.change(experienceSelect, { target: { value: 'ready' } });
    const readyList = screen.getByTestId('curriculum-concept-list');
    expect(within(readyList).queryByText('읽기·탐구 자료')).not.toBeInTheDocument();
    expect(
      within(readyList).getAllByRole('link', { name: /맞춤 체험|관련 랩 체험/ })
        .length,
    ).toBeGreaterThan(0);

    fireEvent.change(experienceSelect, { target: { value: 'reading' } });
    const readingList = screen.getByTestId('curriculum-concept-list');
    expect(
      within(readingList).queryByRole('link', { name: /맞춤 체험|관련 랩 체험/ }),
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

  it('renders /unit/1-1 with official PDF coreIdeas, contentElements, async commentary accordion ([12정01-01]), and clean /unit/5-1 notice', async () => {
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
    expect(document.body.textContent ?? '').not.toMatch(/\bM[1-4]\b/);

    // Asynchronously loads and expands official 성취기준 해설 ([12정01-01])
    const summaryEl = await screen.findByText(/\[12정01-01\].*해설/);
    const detailsEl = summaryEl.closest('details') as HTMLDetailsElement;
    expect(detailsEl).toBeTruthy();
    expect(detailsEl.open).toBe(false);

    fireEvent.click(summaryEl);
    await waitFor(() => {
      expect(
        screen.getByText(
          /네트워크의 개념과 구성요소, 유·무선 통신의 특성 등을 구체적인 예를 들어 설명/,
        ),
      ).toBeInTheDocument();
    });

    unmount();

    // /unit/5-1 renders official PDF pending notice cleanly without broken accordions
    renderApp(['/unit/5-1']);
    await screen.findByRole('heading', { name: /5-1\. 프로그래밍/ });
    expect(screen.getAllByText(/별책 20/).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/공식 성취기준 해설 보기/)).not.toBeInTheDocument();
  });

  it('renders /labs with 5 ready labs upfront and 18 planned labs inside a collapsed <details> without M1~M4 codes', async () => {
    renderApp(['/labs']);

    await screen.findByRole('heading', { name: '인터랙티브 체험 랩' });

    const readyLabs = getReadyLabs();
    const plannedLabs = getPlannedLabs();

    // 5 ready labs shown upfront (not inside details)
    for (const lab of readyLabs) {
      const heading = screen.getByText(lab.title);
      expect(heading.closest('details')).toBeNull();
    }

    // 18 planned labs inside a collapsed <details>
    const plannedSummary = screen.getByText(/앞으로 추가될 체험 랩 보기/);
    const details = plannedSummary.closest('details') as HTMLDetailsElement;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);

    for (const lab of plannedLabs) {
      expect(within(details).getByText(lab.title)).toBeInTheDocument();
    }

    // Zero internal milestone codes
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/\bM[1-4]\b/);
  });

  it('recovers cleanly on malformed /lab URL params, renders PlannedLabView for planned labs, and supports SubjectPage & 404 fallback', async () => {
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

    // Planned lab renders PlannedLabView without M2~M4 codes
    const plannedRender = renderApp(['/lab/network-lab']);
    expect(
      await screen.findByRole('heading', { name: '네트워크 & 패킷 라우팅 랩' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/체험 추가 예정/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(document.body.textContent ?? '').not.toMatch(/\bM[1-4]\b/);
    plannedRender.unmount();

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

  it('supports LabShell presentation toggle, persisted mission checkboxes, hint expansion, playback bar, summary copy, and print sheet', async () => {
    clearStudyData();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const lab = getLabById('sorting-lab')!;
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

    const { unmount } = render(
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

    // Presentation mode toggle
    fireEvent.click(screen.getByRole('button', { name: /시연 확대/ }));
    expect(onTogglePresentation).toHaveBeenCalledTimes(1);

    // Playback bar controls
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

    // Expand mission hint
    const hintSummaries = screen.getAllByText('힌트 보기');
    const hintDetails = hintSummaries[0].closest('details') as HTMLDetailsElement;
    expect(hintDetails.open).toBe(false);
    fireEvent.click(hintSummaries[0]);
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
});
