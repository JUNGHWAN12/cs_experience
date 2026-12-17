import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import {
  curriculum,
  curriculumStats,
  searchConcepts,
} from '../data/curriculum';
import { hasPlannedLabConcepts, resolveConceptLab } from '../data/conceptLabMap';
import { getBookmarks, toggleBookmark } from '../lib/studyStorage';
import { ConceptRow } from '../components/ConceptRow';
import { STUDY_DATA_EVENT, notifyStudyDataChanged } from '../components/Layout';
import type {
  ConceptBasis,
  ConceptLevel,
  SubjectId,
} from '../types/curriculum';

type ExperienceFilter = 'all' | 'ready' | 'planned' | 'reading';

const INITIAL_VISIBLE_COUNT = 50;

export function CurriculumPage() {
  const [query, setQuery] = useState('');
  const [subjectId, setSubjectId] = useState<SubjectId | 'all'>('all');
  const [unitId, setUnitId] = useState<string | 'all'>('all');
  const [basis, setBasis] = useState<ConceptBasis | 'all'>('all');
  const [level, setLevel] = useState<ConceptLevel | 'all'>('all');
  const [experience, setExperience] = useState<ExperienceFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [bookmarks, setBookmarks] = useState<string[]>(() => getBookmarks());
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const showPlannedFilter = useMemo(hasPlannedLabConcepts, []);

  useEffect(() => {
    const sync = () => {
      setBookmarks(getBookmarks());
    };
    window.addEventListener(STUDY_DATA_EVENT, sync);
    return () => window.removeEventListener(STUDY_DATA_EVENT, sync);
  }, []);

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const availableUnits = useMemo(() => {
    if (subjectId === 'all') {
      return curriculum.subjects.flatMap((subject) =>
        subject.units.map((unit) => ({
          id: unit.id,
          label: `${subject.code} ${unit.number} ${unit.title}`,
        })),
      );
    }
    const selectedSubject = curriculum.subjects.find(
      (subject) => subject.id === subjectId,
    );
    return (selectedSubject?.units ?? []).map((unit) => ({
      id: unit.id,
      label: `${unit.number} ${unit.title}`,
    }));
  }, [subjectId]);

  const handleSubjectChange = (nextSubjectId: SubjectId | 'all') => {
    setSubjectId(nextSubjectId);
    if (nextSubjectId !== 'all' && unitId !== 'all') {
      const nextSubject = curriculum.subjects.find(
        (subject) => subject.id === nextSubjectId,
      );
      const belongs = nextSubject?.units.some((unit) => unit.id === unitId);
      if (!belongs) {
        setUnitId('all');
      }
    }
  };

  const filteredConcepts = useMemo(() => {
    const baseResults = searchConcepts(query, {
      subjectId,
      unitId,
      basis,
      level,
    });

    return baseResults.filter((concept) => {
      if (bookmarkedOnly && !bookmarkSet.has(concept.id)) {
        return false;
      }

      if (experience !== 'all') {
        const res = resolveConceptLab(concept);
        if (experience === 'ready') {
          return res.matchLevel !== 'none' && res.labStatus === 'ready';
        }
        if (experience === 'planned') {
          return res.matchLevel !== 'none' && res.labStatus === 'planned';
        }
        if (experience === 'reading') {
          return res.matchLevel === 'none';
        }
      }

      return true;
    });
  }, [query, subjectId, unitId, basis, level, experience, bookmarkedOnly, bookmarkSet]);

  const visibleConcepts = useMemo(
    () => filteredConcepts.slice(0, visibleCount),
    [filteredConcepts, visibleCount],
  );
  const remainingCount = filteredConcepts.length - visibleConcepts.length;

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, [query, subjectId, unitId, basis, level, experience, bookmarkedOnly]);

  const filterCount = [subjectId, unitId, basis, level, experience]
    .filter(value => value !== 'all').length;
  const hasActiveFilter = query.trim().length > 0 || filterCount > 0 || bookmarkedOnly;

  const handleToggleBookmark = useCallback((conceptId: string) => {
    const next = toggleBookmark(conceptId);
    setBookmarks(next);
    notifyStudyDataChanged();
  }, []);

  const handleResetFilters = () => {
    setQuery('');
    setSubjectId('all');
    setUnitId('all');
    setBasis('all');
    setLevel('all');
    setExperience('all');
    setBookmarkedOnly(false);
  };

  return (
    <div className="reading-page space-y-6">
      <header>
        <h1>정보과 전체 개념 백과</h1>
        <p className="mt-2 text-base text-[var(--p-muted)]">
          {curriculumStats.subjectCount}개 과목의 {curriculumStats.conceptCount}개 개념을 검색하고,
          더 알아보고 싶은 개념은 북마크에 담아 두세요.
        </p>
      </header>

      {/* Search & Filter Panel */}
      <section
        aria-label="필터 패널"
        className="catalog-search space-y-3"
      >
        <div>
          <label
            htmlFor="concept-search"
            className="mb-1.5 block text-[14px] font-medium text-[var(--p-ink)]"
          >
            개념 검색
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--p-muted)]"
              aria-hidden="true"
            />
            <input
              id="concept-search"
              name="q"
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="개념명, 설명, 성취기준 코드"
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] py-2 pl-10 pr-4 text-base text-[var(--p-ink)] placeholder:text-[var(--p-muted)]"
            />
          </div>
        </div>

        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="concept-filters"
          className="flex min-h-[44px] items-center gap-2 text-sm font-medium text-[var(--p-deep)] lg:hidden"
          onClick={() => setFiltersOpen(open => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          상세 필터 {filtersOpen ? '접기' : '열기'}{filterCount > 0 && ` (적용 ${filterCount}개)`}
        </button>

        <div
          id="concept-filters"
          className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-5`}
        >
          <div>
            <label
              htmlFor="filter-subject"
              className="mb-1 block text-[13px] font-medium text-[var(--p-muted)]"
            >
              과목
            </label>
            <select
              id="filter-subject"
              value={subjectId}
              onChange={(e) =>
                handleSubjectChange(e.target.value as SubjectId | 'all')
              }
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              <option value="all">전체 과목</option>
              {curriculum.subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.number} {subject.name} ({subject.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-unit"
              className="mb-1 block text-[13px] font-medium text-[var(--p-muted)]"
            >
              단원
            </label>
            <select
              id="filter-unit"
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              <option value="all">전체 단원</option>
              {availableUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-basis"
              className="mb-1 block text-[13px] font-medium text-[var(--p-muted)]"
            >
              근거
            </label>
            <select
              id="filter-basis"
              value={basis}
              onChange={(e) =>
                setBasis(e.target.value as ConceptBasis | 'all')
              }
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              <option value="all">전체 근거</option>
              <option value="명시">명시 (교육과정 원문)</option>
              <option value="확장">확장 (교과서·수업 확장)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-level"
              className="mb-1 block text-[13px] font-medium text-[var(--p-muted)]"
            >
              수준
            </label>
            <select
              id="filter-level"
              value={level}
              onChange={(e) =>
                setLevel(e.target.value as ConceptLevel | 'all')
              }
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              <option value="all">전체 수준</option>
              <option value="기본">기본</option>
              <option value="심화">심화</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-experience"
              className="mb-1 block text-[13px] font-medium text-[var(--p-muted)]"
            >
              체험 상태
            </label>
            <select
              id="filter-experience"
              value={experience}
              onChange={(e) =>
                setExperience(e.target.value as ExperienceFilter)
              }
              className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
            >
              <option value="all">전체 상태</option>
              <option value="ready">바로 체험</option>
              {showPlannedFilter && (
                <option value="planned">체험 추가 예정</option>
              )}
              <option value="reading">읽기·탐구 자료</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={bookmarkedOnly}
              onClick={() => setBookmarkedOnly((prev) => !prev)}
              className={[
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                bookmarkedOnly
                  ? 'border-[var(--p-accent)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:border-[rgba(17,17,17,0.3)]',
              ].join(' ')}
            >
              <Bookmark
                className="h-4 w-4"
                fill={bookmarkedOnly ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span className="tabular-nums">
                북마크만 보기 ({bookmarks.length})
              </span>
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] text-[var(--p-muted)] hover:text-[var(--p-ink)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>필터 초기화</span>
              </button>
            )}
          </div>

          <p
            data-testid="curriculum-result-count"
            aria-live="polite"
            className="tabular-nums text-[14px] text-[var(--p-muted)]"
          >
            전체 {curriculumStats.conceptCount}개 중{' '}
            <strong className="font-medium text-[var(--p-ink)]">
              {filteredConcepts.length}개
            </strong>{' '}
            표시
          </p>
        </div>
      </section>

      {/* Concept List */}
      {filteredConcepts.length === 0 ? (
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-8 text-center">
          <p className="text-base text-[var(--p-ink)]">
            선택한 조건에 해당하는 개념이 없습니다.
          </p>
          <p className="mt-1 text-[14px] text-[var(--p-muted)]">
            검색어나 필터 조건을 넓혀 다시 찾아보세요.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)]"
            >
              모든 필터 초기화
            </button>
          )}
        </div>
      ) : (
        <section
          aria-labelledby="curriculum-results-heading"
          data-testid="curriculum-concept-list"
          className="space-y-3"
        >
          <h2 id="curriculum-results-heading" className="sr-only">
            검색된 개념 목록
          </h2>
          {visibleConcepts.map((concept) => (
            <ConceptRow
              key={concept.id}
              concept={concept}
              showContext
              isBookmarked={bookmarkSet.has(concept.id)}
              onToggleBookmark={handleToggleBookmark}
            />
          ))}

          {remainingCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => prev + INITIAL_VISIBLE_COUNT)
                }
                className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-5 text-[14px] font-medium text-[var(--p-ink)] hover:bg-[var(--p-surface)]"
              >
                <span className="tabular-nums">
                  개념 더 보기 (남은 {remainingCount}개)
                </span>
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredConcepts.length)}
                className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] px-4 text-[14px] font-medium text-[var(--p-accent)] underline-offset-4 hover:underline"
              >
                전체 모두 보기
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default CurriculumPage;
