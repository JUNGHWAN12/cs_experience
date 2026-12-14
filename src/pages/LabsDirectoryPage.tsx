import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { curriculum, curriculumStats, getSubjectById } from '../data/curriculum';
import { getPlannedLabs, getReadyLabs } from '../labs/registry';
import type { SubjectId } from '../types/curriculum';

export function LabsDirectoryPage() {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(
    'all',
  );

  const readyLabs = useMemo(() => getReadyLabs(), []);
  const plannedLabs = useMemo(() => getPlannedLabs(), []);

  const filteredReadyLabs = useMemo(() => {
    if (selectedSubject === 'all') {
      return readyLabs;
    }
    return readyLabs.filter((lab) => lab.subjectIds.includes(selectedSubject));
  }, [readyLabs, selectedSubject]);

  const filteredPlannedLabs = useMemo(() => {
    if (selectedSubject === 'all') {
      return plannedLabs;
    }
    return plannedLabs.filter((lab) =>
      lab.subjectIds.includes(selectedSubject),
    );
  }, [plannedLabs, selectedSubject]);

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--p-line)] pb-6">
        <p className="font-mono text-[13px] text-[var(--p-muted)]">
          INTERACTIVE LABS
        </p>
        <h1 className="mt-1.5 text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)]">
          인터랙티브 체험 랩
        </h1>
        <p className="mt-2 text-base text-[var(--p-muted)]">
          현재 바로 실행할 수 있는{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {readyLabs.length}개 체험 랩
          </span>
          을 통해 {curriculumStats.subjectCount}개 과목의 핵심 원리를 브라우저에서 직접 실험해 보세요.
        </p>
      </header>

      {/* Subject filter pills */}
      <div
        role="group"
        aria-label="과목별 체험 랩 필터"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={selectedSubject === 'all'}
          onClick={() => setSelectedSubject('all')}
          className={[
            'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
            selectedSubject === 'all'
              ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
              : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
          ].join(' ')}
        >
          전체 과목
        </button>

        {curriculum.subjects.map((subject) => {
          const active = selectedSubject === subject.id;
          return (
            <button
              key={subject.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedSubject(subject.id)}
              className={[
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                active
                  ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
              ].join(' ')}
            >
              <span className="font-mono text-[13px] opacity-80">
                {subject.code}
              </span>
              <span>{subject.name}</span>
            </button>
          );
        })}
      </div>

      {/* Ready Labs (Always visible upfront) */}
      <section aria-labelledby="ready-labs-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id="ready-labs-heading"
            className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
          >
            바로 체험 가능한 랩
          </h2>
          <span className="tabular-nums text-[14px] text-[var(--p-muted)]">
            {filteredReadyLabs.length}개 표시
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredReadyLabs.map((lab) => (
            <article
              key={lab.id}
              className="taste-card flex flex-col justify-between p-5 sm:p-6"
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {lab.subjectIds.map((subjectId) => {
                    const subject = getSubjectById(subjectId);
                    if (!subject) {
                      return null;
                    }
                    return (
                      <span
                        key={subjectId}
                        className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-ink)]"
                      >
                        {subject.code} · {subject.name}
                      </span>
                    );
                  })}
                  <span className="tabular-nums ml-auto font-mono text-[13px] text-[var(--p-muted)]">
                    단원 {lab.unitIds.join(', ')}
                  </span>
                </div>

                <h3 className="mt-3 text-xl font-medium text-[var(--p-ink)]">
                  {lab.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
                  {lab.summary}
                </p>

                <div className="mt-4 space-y-1.5 border-t border-[var(--p-line)] pt-3">
                  <p className="text-[13px] font-medium text-[var(--p-muted)]">
                    포함 프리셋 ({lab.presets.length}개)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {lab.presets.map((preset) => (
                      <Link
                        key={preset.id}
                        to={`/lab/${lab.id}?preset=${encodeURIComponent(preset.id)}`}
                        className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[13px] text-[var(--p-ink)] no-underline hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
                      >
                        {preset.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-2">
                <Link
                  to={`/lab/${lab.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline hover:opacity-90"
                >
                  <span>체험 시작하기</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Planned Labs inside Collapsed <details> (hidden by default for students) */}
      {filteredPlannedLabs.length > 0 && (
        <details className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5">
          <summary className="flex min-h-[44px] list-none cursor-pointer items-center justify-between gap-2 text-base font-medium text-[var(--p-ink)] [&::-webkit-details-marker]:hidden">
            <span className="tabular-nums">
              앞으로 추가될 체험 랩 보기 ({filteredPlannedLabs.length}개)
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--p-muted)] transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[var(--p-line)] pt-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredPlannedLabs.map((lab) => (
              <article
                key={lab.id}
                className="flex flex-col justify-between rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {lab.subjectIds.map((subjectId) => {
                      const subject = getSubjectById(subjectId);
                      if (!subject) {
                        return null;
                      }
                      return (
                        <span
                          key={subjectId}
                          className="rounded-[6px] bg-[var(--p-surface)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]"
                        >
                          {subject.code}
                        </span>
                      );
                    })}
                  </div>
                  <h3 className="mt-2.5 text-[16px] font-medium text-[var(--p-ink)]">
                    {lab.title}
                  </h3>
                  <p className="mt-1.5 text-base leading-relaxed text-[var(--p-muted)]">
                    {lab.summary}
                  </p>
                </div>

                <div className="mt-3 pt-1">
                  <Link
                    to={`/lab/${lab.id}`}
                    className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-[var(--p-accent)] underline-offset-4 hover:underline"
                  >
                    예정 내용 보기 →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export default LabsDirectoryPage;
