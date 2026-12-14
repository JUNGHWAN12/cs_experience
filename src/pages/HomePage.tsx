import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, FlaskConical } from 'lucide-react';
import {
  curriculum,
  curriculumStats,
  getSubjectById,
} from '../data/curriculum';
import { SUBJECT_META } from '../data/curriculumMeta';
import { getLabsBySubject, getReadyLabs } from '../labs/registry';

function firstSentence(text: string): string {
  const match = text.match(/^.+?[.!?](?:\s|$)/);
  return match ? match[0].trim() : text;
}

export function HomePage() {
  const readyLabs = getReadyLabs();

  return (
    <div className="space-y-12">
      {/* Editorial Hero Section */}
      <section className="border-b border-[var(--p-line)] pb-10 pt-2">
        <p className="font-mono text-[13px] text-[var(--p-muted)]">
          2022 개정 교육과정 · 고등학교 정보과
        </p>
        <h1 className="mt-3 max-w-4xl text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
          정보과 인터랙티브 개념 탐구실
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-[var(--p-muted)] sm:text-[17px]">
          고등학교 정보과{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {curriculumStats.subjectCount}개 과목
          </span>
          ,{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {curriculumStats.unitCount}개 단원
          </span>
          ,{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {curriculumStats.standardCount}개 성취기준
          </span>
          ,{' '}
          <span className="tabular-nums font-medium text-[var(--p-ink)]">
            {curriculumStats.conceptCount}개 세부 개념
          </span>
          을 교육과정 원문과 함께 살펴보고, 핵심 원리를 브라우저에서 직접 실험할 수 있습니다.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/curriculum"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] bg-[var(--p-action)] px-5 text-[15px] font-medium text-[var(--p-action-ink)] no-underline hover:opacity-90"
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>전체 개념 백과 탐색</span>
          </Link>

          <Link
            to="/labs"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-5 text-[15px] font-medium text-[var(--p-ink)] no-underline hover:border-[rgba(17,17,17,0.3)] hover:bg-[var(--p-surface)]"
          >
            <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              바로 체험 랩 ({readyLabs.length}개)
            </span>
          </Link>

          <Link
            to="/guide"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--r-btn)] px-3 text-[15px] font-medium text-[var(--p-accent)] underline-offset-4 hover:underline"
          >
            <span>일러두기 · 표기 기준</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {/* Dynamic KPI Strip */}
        <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <dt className="text-[13px] text-[var(--p-muted)]">개설 과목</dt>
            <dd className="tabular-nums mt-1 text-2xl font-medium text-[var(--p-ink)]">
              {curriculumStats.subjectCount}개
            </dd>
          </div>
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <dt className="text-[13px] text-[var(--p-muted)]">학습 단원</dt>
            <dd className="tabular-nums mt-1 text-2xl font-medium text-[var(--p-ink)]">
              {curriculumStats.unitCount}개
            </dd>
          </div>
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <dt className="text-[13px] text-[var(--p-muted)]">성취기준</dt>
            <dd className="tabular-nums mt-1 text-2xl font-medium text-[var(--p-ink)]">
              {curriculumStats.standardCount}개
            </dd>
          </div>
          <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <dt className="text-[13px] text-[var(--p-muted)]">세부 개념</dt>
            <dd className="tabular-nums mt-1 text-2xl font-medium text-[var(--p-ink)]">
              {curriculumStats.conceptCount}개
            </dd>
            <dd className="tabular-nums mt-0.5 text-[13px] text-[var(--p-muted)]">
              명시 {curriculumStats.basisCounts.명시} · 확장{' '}
              {curriculumStats.basisCounts.확장}
            </dd>
          </div>
        </dl>
      </section>

      {/* 5 Subjects Directory */}
      <section aria-labelledby="home-subjects-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="home-subjects-heading"
              className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
            >
              과목별 교육과정 탐색
            </h2>
            <p className="mt-1 text-base text-[var(--p-muted)]">
              과목별로 단원을 골라 성취기준과 관련 개념을 확인하세요.
            </p>
          </div>
          <Link
            to="/curriculum"
            className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--p-accent)] underline-offset-4 hover:underline"
          >
            <span>전체 개념 검색하기</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {curriculum.subjects.map((subject) => {
            const meta = SUBJECT_META[subject.id];
            const readyCount = getLabsBySubject(subject.id).filter(
              (l) => l.status === 'ready',
            ).length;
            return (
              <Link
                key={subject.id}
                to={`/subject/${subject.id}`}
                className="taste-card flex flex-col justify-between p-5 text-[var(--p-ink)] no-underline"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--p-line)] pb-3">
                    <span className="font-mono text-[13px] font-medium text-[var(--p-ink)]">
                      {subject.number} · {subject.code}
                    </span>
                    <span className="text-[13px] text-[var(--p-muted)]">
                      {subject.category}
                    </span>
                  </div>

                  <h3 className="mt-4 text-xl font-medium text-[var(--p-ink)]">
                    {subject.name}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-base leading-relaxed text-[var(--p-muted)]">
                    {firstSentence(meta.natureSummary)}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--p-line)] pt-3 text-[13px]">
                  <span className="tabular-nums text-[var(--p-muted)]">
                    단원 {subject.units.length} · 성취기준{' '}
                    {subject.standardCount} · 개념 {subject.conceptCount}
                  </span>
                  <span className="tabular-nums font-medium text-[var(--p-accent)]">
                    바로 체험 {readyCount}개 →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Ready Interactive Labs */}
      <section aria-labelledby="home-labs-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="home-labs-heading"
              className="text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)]"
            >
              지금 바로 체험할 수 있는 랩
            </h2>
            <p className="mt-1 text-base text-[var(--p-muted)]">
              {curriculumStats.subjectCount}개 과목의 핵심 원리를 브라우저에서 실험하고 탐구 미션을 수행해 보세요.
            </p>
          </div>
          <Link
            to="/labs"
            className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--p-accent)] underline-offset-4 hover:underline"
          >
            <span>전체 체험 랩 보기</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {readyLabs.map((lab) => (
            <article
              key={lab.id}
              className="taste-card flex flex-col justify-between p-5"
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
                        className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2 py-0.5 font-mono text-[13px] text-[var(--p-muted)]"
                      >
                        {subject.code}
                      </span>
                    );
                  })}
                  <span className="tabular-nums ml-auto text-[13px] text-[var(--p-muted)]">
                    프리셋 {lab.presets.length}개
                  </span>
                </div>

                <h3 className="mt-3 text-[18px] font-medium text-[var(--p-ink)]">
                  {lab.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
                  {lab.summary}
                </p>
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
    </div>
  );
}

export default HomePage;
