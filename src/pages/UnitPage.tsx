import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, Info } from 'lucide-react';
import {
  getSubjectById,
  getUnitById,
  resolveConceptId,
} from '../data/curriculum';
import { getCurriculumKind, getUnitMeta } from '../data/curriculumMeta';
import { loadSubjectCommentary } from '../data/pdfCommentary';
import { getLabsByUnit } from '../labs/registry';
import { getBookmarks, toggleBookmark } from '../lib/studyStorage';
import { ConceptRow } from '../components/ConceptRow';
import { STUDY_DATA_EVENT, notifyStudyDataChanged } from '../components/Layout';
import type { UnitOfficialCommentary } from '../types/curriculum';

export function UnitPage() {
  const { unitId } = useParams<{ unitId: string }>();
  const [searchParams] = useSearchParams();

  const unit = unitId ? getUnitById(unitId) : undefined;
  const subject = unit ? getSubjectById(unit.subjectId) : undefined;
  const unitMeta = unit ? getUnitMeta(unit.id) : undefined;
  const isVocational = getCurriculumKind(unitMeta) === 'vocational';
  const overviewItems = isVocational ? unitMeta?.learningElements : unitMeta?.coreIdeas;

  const rawFocus = searchParams.get('focus');
  const focusedConceptId = rawFocus ? resolveConceptId(rawFocus) : null;

  const [bookmarks, setBookmarks] = useState<string[]>(() => getBookmarks());
  const [commentary, setCommentary] = useState<{
    unitId: string;
    data: UnitOfficialCommentary | null;
  } | null>(null);
  const currentLoad = commentary?.unitId === unit?.id ? commentary : null;
  const loadingCommentary = unitMeta?.hasOfficialPdf && !currentLoad;
  const activeCommentary = currentLoad?.data;

  useEffect(() => {
    const sync = () => {
      setBookmarks(getBookmarks());
    };
    window.addEventListener(STUDY_DATA_EVENT, sync);
    return () => window.removeEventListener(STUDY_DATA_EVENT, sync);
  }, []);

  useEffect(() => {
    setCommentary(null);
    if (!unit || !subject || !unitMeta?.hasOfficialPdf) {
      return;
    }

    let cancelled = false;

    loadSubjectCommentary(subject.id)
      .then((commentaryMap) => {
        if (cancelled) {
          return;
        }
        setCommentary({
          unitId: unit.id,
          data: Object.hasOwn(commentaryMap, unit.id) ? commentaryMap[unit.id] : null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setCommentary({ unitId: unit.id, data: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [unit, subject, unitMeta?.hasOfficialPdf]);

  useEffect(() => {
    if (!focusedConceptId) {
      return;
    }
    const target = document.getElementById(focusedConceptId);
    if (target && typeof target.scrollIntoView === 'function') {
      try {
        const reducedMotion =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'center',
        });
      } catch {
        // Ignore in environments without scrollIntoView options support
      }
    }
  }, [focusedConceptId, unitId]);

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const handleToggleBookmark = useCallback((conceptId: string) => {
    const next = toggleBookmark(conceptId);
    setBookmarks(next);
    notifyStudyDataChanged();
  }, []);

  if (!unit || !subject) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-8 text-center">
        <h1 className="text-2xl font-medium text-[var(--p-ink)]">
          요청한 단원을 찾을 수 없습니다.
        </h1>
        <p className="text-base text-[var(--p-muted)]">
          단원 주소를 다시 확인하거나 전체 개념 백과에서 찾아보세요.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline"
          >
            홈으로 돌아가기
          </Link>
          <Link
            to="/curriculum"
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline"
          >
            전체 개념 백과
          </Link>
        </div>
      </div>
    );
  }

  const unitLabs = getLabsByUnit(unit.id);
  const readyUnitLabs = unitLabs.filter((lab) => lab.status === 'ready');
  const plannedUnitLabs = unitLabs.filter((lab) => lab.status === 'planned');

  const unitIndex = subject.units.findIndex((u) => u.id === unit.id);
  const prevUnit = unitIndex > 0 ? subject.units[unitIndex - 1] : undefined;
  const nextUnit =
    unitIndex >= 0 && unitIndex < subject.units.length - 1
      ? subject.units[unitIndex + 1]
      : undefined;

  return (
    <div className="space-y-10">
      {/* Breadcrumb */}
      <nav
        aria-label="현재 위치"
        className="flex flex-wrap items-center gap-2 text-[14px] text-[var(--p-muted)]"
      >
        <Link
          to="/"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1.5 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
        >
          홈
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={`/subject/${subject.id}`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1.5 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
        >
          {subject.number} {subject.name}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-[var(--p-ink)]">
          {unit.number} {unit.title}
        </span>
      </nav>

      {/* Unit Header */}
      <header className="border-b border-[var(--p-line)] pb-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[13px] text-[var(--p-muted)]">
          <span className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-surface)] px-2 py-0.5 font-medium text-[var(--p-ink)]">
            {subject.number} · {subject.code}
          </span>
          <span>단원 {unit.number}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            성취기준 {unit.standards.length}개 · 세부 개념 {unit.conceptCount}개
          </span>
        </div>

        <h1 className="mt-3 text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)] sm:text-4xl">
          {unit.number}. {unit.title}
        </h1>
      </header>

      {/* Official curriculum metadata */}
      {unitMeta && unitMeta.hasOfficialPdf ? (
        <section
          aria-labelledby="official-meta-heading"
          className="space-y-5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="official-meta-heading"
              className="text-xl font-medium text-[var(--p-ink)]"
            >
              {isVocational ? '학습 요소' : '핵심 아이디어 및 내용 요소'}
            </h2>
            <span className="text-[13px] text-[var(--p-muted)]">
              출처: {unitMeta.sourceCitation}
            </span>
          </div>

          <div className="space-y-2">
            {!isVocational && (
              <h3 className="text-[15px] font-medium text-[var(--p-ink)]">
                핵심 아이디어
              </h3>
            )}
            <ul className="space-y-2 text-base leading-relaxed text-[var(--p-ink)]">
              {overviewItems?.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 py-3"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {!isVocational && (
            <div className="grid grid-cols-1 gap-4 pt-1 md:grid-cols-3">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
                <h3 className="font-mono text-[13px] font-medium text-[var(--p-muted)]">
                  지식·이해
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-base text-[var(--p-ink)]">
                  {unitMeta.contentElements.knowledge.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
                <h3 className="font-mono text-[13px] font-medium text-[var(--p-muted)]">
                  과정·기능
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-base text-[var(--p-ink)]">
                  {unitMeta.contentElements.process.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
                <h3 className="font-mono text-[13px] font-medium text-[var(--p-muted)]">
                  가치·태도
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-base text-[var(--p-ink)]">
                  {unitMeta.contentElements.attitude.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      ) : unitMeta ? (
        <section
          aria-label="교육과정 원문 안내"
          className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5"
        >
          <div className="flex items-start gap-3">
            <Info
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--p-muted)]"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-[14px] font-medium text-[var(--p-ink)]">
                {unitMeta.sourceCitation}
              </p>
              {unitMeta.pdfNotice && (
                <p className="text-base leading-relaxed text-[var(--p-muted)]">
                  {unitMeta.pdfNotice}
                </p>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* Achievement Standards + Lazy Official PDF Commentary Accordion */}
      <section aria-labelledby="unit-standards-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="unit-standards-heading"
            className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
          >
            성취기준 ({unit.standards.length}개)
          </h2>
          {loadingCommentary && (
            <span
              role="status"
              aria-live="polite"
              className="text-[13px] text-[var(--p-muted)]"
            >
              {isVocational ? '교육과정 원문 불러오는 중…' : '공식 성취기준 해설 불러오는 중…'}
            </span>
          )}
        </div>

        <ol className="space-y-3">
          {unit.standards.map((standard) => {
            const officialExplanation =
              !isVocational &&
              activeCommentary?.hasOfficialPdf &&
              Object.hasOwn(activeCommentary.standards, standard.code)
                ? activeCommentary.standards[standard.code]
                : null;

            return (
              <li
                key={standard.code}
                className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-3">
                  <span className="shrink-0 font-mono text-[14px] font-medium text-[var(--p-ink)]">
                    [{standard.code}]
                  </span>
                  <p className="min-w-0 text-base leading-relaxed text-[var(--p-ink)]">
                    {standard.text}
                  </p>
                </div>

                {officialExplanation && (
                  <details className="group mt-3 border-t border-[var(--p-line)] pt-2">
                    <summary className="inline-flex min-h-[44px] list-none cursor-pointer items-center gap-1.5 text-[14px] font-medium text-[var(--p-accent)] [&::-webkit-details-marker]:hidden">
                      <span>[{standard.code}] 공식 성취기준 해설 보기</span>
                      <ChevronDown
                        className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="mt-2 rounded-[var(--r-sm)] bg-[var(--p-surface)] p-4 text-base leading-relaxed text-[var(--p-ink)]">
                      <p>{officialExplanation}</p>
                      {activeCommentary?.sourceCitation && (
                        <p className="mt-2 text-[13px] text-[var(--p-muted)]">
                          출처: {activeCommentary.sourceCitation}
                        </p>
                      )}
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ol>

        {isVocational && currentLoad && !activeCommentary && (
          <p role="alert" className="text-base text-[var(--p-muted)]">
            교육과정 원문 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
          </p>
        )}

        {isVocational && activeCommentary?.hasOfficialPdf && (
          <p className="text-base text-[var(--p-muted)]">
            {activeCommentary.considerations.length > 0
              ? '이 과목 원문에는 성취기준 해설이 없습니다.'
              : '이 과목 원문에는 이 단원의 성취기준 해설과 적용 시 고려 사항이 없습니다.'}
          </p>
        )}

        {activeCommentary?.hasOfficialPdf &&
          activeCommentary.considerations.length > 0 && (
          <details
            key={unit.id}
            className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4 sm:p-5"
          >
            <summary className="flex min-h-[44px] list-none cursor-pointer items-center justify-between gap-2 text-base font-medium text-[var(--p-ink)] [&::-webkit-details-marker]:hidden">
              <span className="tabular-nums">
                성취기준 적용 시 고려 사항 보기 ({activeCommentary.considerations.length}항목)
              </span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-[var(--p-muted)] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <ul className="mt-3 list-disc space-y-2.5 border-t border-[var(--p-line)] pl-5 pt-3 text-base leading-relaxed text-[var(--p-ink)]">
              {activeCommentary.considerations.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-[var(--p-muted)]">
              출처: {activeCommentary.sourceCitation}
            </p>
          </details>
        )}
      </section>

      {/* Public Curriculum Scope Notes */}
      {unit.notes.length > 0 && (
        <section
          aria-label="단원 범위 및 용어 안내"
          className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4 sm:p-5"
        >
          <h2 className="text-[16px] font-medium text-[var(--p-ink)]">
            범위 및 용어 안내
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base leading-relaxed text-[var(--p-muted)]">
            {unit.notes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Unit Interactive Labs (Ready upfront; Planned inside collapsed <details>) */}
      {(readyUnitLabs.length > 0 || plannedUnitLabs.length > 0) && (
        <section aria-labelledby="unit-labs-heading" className="space-y-4">
          <h2
            id="unit-labs-heading"
            className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
          >
            이 단원의 체험 랩
          </h2>

          {readyUnitLabs.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {readyUnitLabs.map((lab) => (
                <Link
                  key={lab.id}
                  to={`/lab/${lab.id}`}
                  className="taste-card flex flex-col justify-between p-5 text-[var(--p-ink)] no-underline"
                >
                  <div>
                    <h3 className="text-[18px] font-medium text-[var(--p-ink)]">
                      {lab.title}
                    </h3>
                    <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
                      {lab.summary}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--p-accent)]">
                    <span>체험 시작하기</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          )}

          {plannedUnitLabs.length > 0 && (
            <details className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4 sm:p-5">
              <summary className="flex min-h-[44px] list-none cursor-pointer items-center justify-between gap-2 text-base font-medium text-[var(--p-ink)] [&::-webkit-details-marker]:hidden">
                <span className="tabular-nums">
                  앞으로 추가될 체험 랩 보기 ({plannedUnitLabs.length}개)
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[var(--p-muted)] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--p-line)] pt-4 md:grid-cols-2">
                {plannedUnitLabs.map((lab) => (
                  <Link
                    key={lab.id}
                    to={`/lab/${lab.id}`}
                    className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 text-[var(--p-ink)] no-underline hover:border-[rgba(17,17,17,0.3)]"
                  >
                    <p className="text-[16px] font-medium text-[var(--p-ink)]">
                      {lab.title}
                    </p>
                    <p className="mt-1 text-base leading-relaxed text-[var(--p-muted)]">
                      {lab.summary}
                    </p>
                  </Link>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {/* Concept Groups */}
      <section aria-labelledby="unit-concepts-heading" className="space-y-8">
        <h2
          id="unit-concepts-heading"
          className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
        >
          세부 개념 ({unit.conceptCount}개)
        </h2>

        {unit.groups.map((group) => (
          <div key={group.code} className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-2 border-b border-[var(--p-line)] pb-2">
              <h3 className="text-xl font-medium text-[var(--p-ink)]">
                {group.code}. {group.title}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[13px] text-[var(--p-muted)]">
                {group.standardRefs.map((ref) => (
                  <span key={`${ref.code}-${ref.relation}`}>
                    [{ref.code}
                    {ref.relation === 'linked' ? ' 연계' : ''}]
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {group.concepts.map((concept) => (
                <ConceptRow
                  key={concept.id}
                  concept={concept}
                  isBookmarked={bookmarkSet.has(concept.id)}
                  onToggleBookmark={handleToggleBookmark}
                  highlighted={focusedConceptId === concept.id}
                />
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Previous / Next Unit Navigation */}
      <nav
        aria-label="이전 및 다음 단원"
        className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--p-line)] pt-6"
      >
        {prevUnit ? (
          <Link
            to={`/unit/${prevUnit.id}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>
              이전 단원: {prevUnit.number} {prevUnit.title}
            </span>
          </Link>
        ) : (
          <span />
        )}

        {nextUnit && (
          <Link
            to={`/unit/${nextUnit.id}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)]"
          >
            <span>
              다음 단원: {nextUnit.number} {nextUnit.title}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </div>
  );
}

export default UnitPage;
