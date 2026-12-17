import { SectionLinks } from '../components/SectionLinks';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { curriculumStats, getSubjectById } from '../data/curriculum';
import { SUBJECT_META, getCurriculumKind, getUnitMeta } from '../data/curriculumMeta';
import { getLabsBySubject, getLabsByUnit } from '../labs/registry';

export function SubjectPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const subject = subjectId ? getSubjectById(subjectId) : undefined;

  if (!subject) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-8 text-center">
        <h1 className="text-2xl font-medium text-[var(--p-ink)]">
          요청한 과목을 찾을 수 없습니다.
        </h1>
        <p className="text-base text-[var(--p-muted)]">
          주소를 다시 확인하거나 홈에서 {curriculumStats.subjectCount}개 과목 중 하나를 선택해 주세요.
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

  const meta = SUBJECT_META[subject.id];
  const subjectLabs = getLabsBySubject(subject.id);
  const readyLabs = subjectLabs.filter((l) => l.status === 'ready');
  const plannedLabs = subjectLabs.filter((l) => l.status === 'planned');

  return (
    <div className="reading-page space-y-10" data-subject={subject.id}>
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
        <span className="font-medium text-[var(--p-ink)]">
          {subject.number} {subject.name}
        </span>
      </nav>

      {/* Subject Header */}
      <header className="border-b border-[var(--p-line)] pb-6">
        <h1 className="text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)] sm:text-4xl">
          {subject.name}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-[var(--p-muted)]">
          <span className="subject-marker">
            {subject.number} · {subject.code}
          </span>
          <span>{subject.category}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            단원 {subject.units.length}개 · 성취기준 {subject.standardCount}개 · 세부 개념 {subject.conceptCount}개
          </span>
        </div>
        <SectionLinks
          items={[
            ['subject-units-heading', '단원 찾기'],
            readyLabs.length > 0 && ['subject-labs-heading', '체험 랩 보기'],
            ['subject-overview-heading', '과목 목표 읽기'],
          ]}
        />
      </header>

      {/* Units Grid */}
      <section aria-labelledby="subject-units-heading" className="space-y-4">
        <h2
          id="subject-units-heading"
          tabIndex={-1}
          className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
        >
          단원별 개념 및 성취기준 ({subject.units.length}개 단원)
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {subject.units.map((unit) => {
            const unitMeta = getUnitMeta(unit.id);
            const isVocational = getCurriculumKind(unitMeta) === 'vocational';
            const summary = isVocational
              ? unitMeta?.learningElements?.join(' · ')
              : unitMeta?.coreIdeas[0];
            const readyInUnit = getLabsByUnit(unit.id).filter(
              (l) => l.status === 'ready',
            ).length;
            return (
              <Link
                key={unit.id}
                to={`/unit/${unit.id}`}
                className="taste-card flex flex-col justify-between p-5 text-[var(--p-ink)] no-underline"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className="font-mono font-medium text-[var(--p-ink)]">
                      단원 {unit.number}
                    </span>
                    <span className="tabular-nums text-[var(--p-muted)]">
                      성취기준 {unit.standards.length} · 개념 {unit.conceptCount}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-xl font-medium text-[var(--p-ink)]">
                    {unit.title}
                  </h3>

                  {summary && (
                    <p className="mt-2 line-clamp-2 text-base leading-relaxed text-[var(--p-muted)]">
                      {summary}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--p-line)] pt-3 text-[14px]">
                  <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
                    {isVocational
                      ? '개념 백과 · 학습 요소'
                      : readyInUnit > 0
                        ? `바로 체험 랩 ${readyInUnit}개 연결`
                        : '개념 백과 · 공식 해설'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--p-accent)]">
                    <span>단원 탐구</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Ready Labs for this Subject */}
      {readyLabs.length > 0 && (
        <section aria-labelledby="subject-labs-heading" className="space-y-4">
          <h2
            id="subject-labs-heading"
            tabIndex={-1}
            className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
          >
            이 과목의 바로 체험 랩
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {readyLabs.map((lab) => (
              <Link
                key={lab.id}
                to={`/lab/${lab.id}`}
                className="taste-card flex flex-col justify-between p-5 text-[var(--p-ink)] no-underline"
              >
                <div>
                  <h3 className="text-[17px] font-medium text-[var(--p-ink)]">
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
        </section>
      )}

      {/* Collapsed planned labs toggle (S3) */}
      {plannedLabs.length > 0 && (
        <details className="group rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5">
          <summary className="flex min-h-[44px] list-none cursor-pointer items-center justify-between gap-2 text-base font-medium text-[var(--p-ink)] [&::-webkit-details-marker]:hidden">
            <span className="tabular-nums">
              앞으로 추가될 체험 랩 보기 ({plannedLabs.length}개)
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--p-muted)] transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--p-line)] pt-4 md:grid-cols-2">
            {plannedLabs.map((lab) => (
              <Link
                key={lab.id}
                to={`/lab/${lab.id}`}
                className="flex flex-col justify-between rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 text-[var(--p-ink)] no-underline hover:border-[rgba(17,17,17,0.3)]"
              >
                <div>
                  <p className="text-[16px] font-medium text-[var(--p-ink)]">
                    {lab.title}
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-[var(--p-muted)]">
                    {lab.summary}
                  </p>
                </div>
                <span className="mt-2 text-[13px] font-medium text-[var(--p-muted)]">
                  예정 내용 보기 →
                </span>
              </Link>
            ))}
          </div>
        </details>
      )}

      {/* Official Subject Nature & Goals */}
      <section
        aria-labelledby="subject-overview-heading"
        className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="subject-overview-heading"
            tabIndex={-1}
            className="text-xl font-medium text-[var(--p-ink)]"
          >
            과목의 성격과 목표
          </h2>
          <span className="text-[13px] text-[var(--p-muted)]">
            출처: {meta.sourceCitation}
          </span>
        </div>

        <p className="text-base leading-relaxed text-[var(--p-ink)]">
          {meta.natureSummary}
        </p>

        <div className="border-t border-[var(--p-line)] pt-4">
          <h3 className="text-base font-medium text-[var(--p-ink)]">
            과목 목표
          </h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-base leading-relaxed text-[var(--p-ink)]">
            {meta.goals.map((goal, idx) => (
              <li key={idx}>{goal}</li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

export default SubjectPage;
