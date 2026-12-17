import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bookmark } from 'lucide-react';
import {
  getRelatedConcepts,
  getSubjectById,
  getUnitById,
} from '../data/curriculum';
import { getConceptBadgeMeta, resolveConceptLab } from '../data/conceptLabMap';
import type { Concept } from '../types/curriculum';

export interface ConceptRowProps {
  concept: Concept;
  showContext?: boolean;
  isBookmarked: boolean;
  onToggleBookmark: (conceptId: string) => void;
  highlighted?: boolean;
}

export const ConceptRow = memo(function ConceptRow({
  concept,
  showContext = false,
  isBookmarked,
  onToggleBookmark,
  highlighted = false,
}: ConceptRowProps) {
  const resolution = resolveConceptLab(concept);
  const badge = getConceptBadgeMeta(resolution);
  const related = getRelatedConcepts(concept.id);
  const subject = showContext ? getSubjectById(concept.subjectId) : undefined;
  const unit = showContext ? getUnitById(concept.unitId) : undefined;

  const labHref =
    resolution.labId && resolution.presetId
      ? `/lab/${resolution.labId}?preset=${encodeURIComponent(
          resolution.presetId,
        )}&concept=${encodeURIComponent(concept.id)}`
      : null;

  return (
    <article
      id={concept.id}
      data-subject={concept.subjectId}
      className={[
        'rounded-[var(--r-md)] border bg-[var(--p-bg)] p-4 sm:p-5 transition-colors',
        highlighted
          ? 'border-[var(--p-accent)] ring-1 ring-[var(--p-accent)]'
          : 'border-[var(--p-line)]',
      ].join(' ')}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          {showContext && subject && unit && (
            <div className="-my-1 flex flex-wrap items-center gap-x-2 text-[13px] text-[var(--p-muted)]">
              <span className="subject-marker">
                {subject.number} · {subject.code}
              </span>
              <Link
                to={`/subject/${subject.id}`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
              >
                {subject.name}
              </Link>
              <span aria-hidden="true">/</span>
              <Link
                to={`/unit/${unit.id}`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1 font-medium text-[var(--p-ink)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
              >
                {unit.number} {unit.title}
              </Link>
              <span aria-hidden="true">·</span>
              <span>
                {concept.groupCode}. {concept.groupTitle}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[19px] font-medium text-[var(--p-ink)]">
              {concept.title}
            </h3>

            <span
              className={
                concept.basis === '명시'
                  ? 'inline-flex items-center rounded-[6px] border border-[var(--p-ink)] px-2 py-0.5 text-[13px] font-medium text-[var(--p-ink)]'
                  : 'inline-flex items-center rounded-[6px] border border-[var(--p-line)] bg-[var(--p-surface)] px-2 py-0.5 text-[13px] text-[var(--p-muted)]'
              }
            >
              {concept.basis}
            </span>

            <span
              className={
                concept.level === '심화'
                  ? 'inline-flex items-center rounded-[6px] border border-[var(--p-accent)] px-2 py-0.5 text-[13px] font-medium text-[var(--p-accent)]'
                  : 'inline-flex items-center rounded-[6px] bg-[var(--p-surface)] px-2 py-0.5 text-[13px] text-[var(--p-muted)]'
              }
            >
              {concept.level}
            </span>

            {concept.standardRefs.map((ref) => (
              <span
                key={`${ref.code}-${ref.relation}`}
                className="font-mono text-[13px] text-[var(--p-muted)]"
              >
                [{ref.code}
                {ref.relation === 'linked' ? ' 연계' : ''}]
              </span>
            ))}
          </div>

          <p className="text-base leading-relaxed text-[var(--p-ink)]">
            {concept.summary}
          </p>

          {related.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[13px] text-[var(--p-muted)]">
              <span className="font-medium text-[var(--p-ink)]">
                연계 단원에서도 다룸:
              </span>
              {related.map((rel) => {
                const relSubject = getSubjectById(rel.subjectId);
                const relUnit = getUnitById(rel.unitId);
                return (
                  <Link
                    key={rel.id}
                    to={`/unit/${rel.unitId}?focus=${encodeURIComponent(rel.id)}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center rounded-[6px] px-1.5 text-[13px] font-medium text-[var(--p-accent)] underline underline-offset-4"
                  >
                    {relSubject ? `${relSubject.name} ` : ''}
                    {relUnit ? `${relUnit.number} ${relUnit.title}` : rel.unitId}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {badge.actionable && labHref ? (
            <Link
              to={labHref}
              className={[
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] px-3.5 text-[14px] font-medium no-underline transition-colors',
                badge.tone === 'primary'
                  ? 'bg-[var(--p-action)] text-[var(--p-action-ink)] hover:opacity-90'
                  : badge.tone === 'outline'
                    ? 'border border-[var(--p-accent)] bg-[var(--p-bg)] text-[var(--p-accent)] hover:bg-[var(--p-surface)]'
                    : 'border border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)] hover:border-[rgba(17,17,17,0.3)] hover:text-[var(--p-ink)]',
              ].join(' ')}
              title={
                resolution.labTitle
                  ? `${resolution.labTitle}${resolution.presetLabel ? ` · ${resolution.presetLabel}` : ''}`
                  : undefined
              }
            >
              <span>{badge.label}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          ) : (
            <span className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 text-[13px] text-[var(--p-muted)]">
              {badge.label}
            </span>
          )}

          <button
            type="button"
            onClick={() => onToggleBookmark(concept.id)}
            aria-pressed={isBookmarked}
            aria-label={`${concept.title} 북마크 ${isBookmarked ? '해제' : '추가'}`}
            className={[
              'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] border transition-colors',
              isBookmarked
                ? 'border-[var(--p-accent)] bg-[var(--p-surface)] text-[var(--p-accent)]'
                : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-muted)] hover:border-[rgba(17,17,17,0.3)] hover:text-[var(--p-ink)]',
            ].join(' ')}
          >
            <Bookmark
              className="h-4 w-4"
              fill={isBookmarked ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </article>
  );
});

export default ConceptRow;
