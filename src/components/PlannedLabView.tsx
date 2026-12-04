import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Clock } from 'lucide-react';
import { getSubjectById, getUnitById } from '../data/curriculum';
import { getReadyLabs } from '../labs/registry';
import type { LabModuleMeta, LabPreset } from '../labs/types';
import type { Concept } from '../types/curriculum';

export interface PlannedLabViewProps {
  lab: LabModuleMeta;
  preset: LabPreset;
  concept?: Concept;
}

export function PlannedLabView({ lab, preset, concept }: PlannedLabViewProps) {
  const readyLabs = getReadyLabs();
  const primarySubject = getSubjectById(
    concept?.subjectId ?? lab.subjectIds[0],
  );

  return (
    <div className="space-y-8">
      <nav
        aria-label="현재 위치"
        className="flex flex-wrap items-center gap-2 text-[14px] text-[var(--p-muted)]"
      >
        <Link
          to="/labs"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1.5 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
        >
          체험 랩
        </Link>
        {primarySubject && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              to={`/subject/${primarySubject.id}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1.5 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
            >
              {primarySubject.number} {primarySubject.name}
            </Link>
          </>
        )}
        <span aria-hidden="true">/</span>
        <span className="font-medium text-[var(--p-ink)]">
          {lab.shortTitle}
        </span>
      </nav>

      <section className="rounded-[var(--r-lg)] border border-[var(--p-line)] bg-[var(--p-surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 text-[13px] font-medium text-[var(--p-muted)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            체험 추가 예정
          </span>
          {lab.subjectIds.map((subjectId) => {
            const subject = getSubjectById(subjectId);
            if (!subject) {
              return null;
            }
            return (
              <span
                key={subjectId}
                className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 font-mono text-[13px] text-[var(--p-ink)]"
              >
                {subject.code} · {subject.name}
              </span>
            );
          })}
        </div>

        <h1 className="mt-4 text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)] sm:text-3xl">
          {lab.title}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--p-ink)]">
          {lab.summary}
        </p>

        <div className="mt-5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 text-base leading-relaxed text-[var(--p-muted)]">
          이 체험 랩은 현재 제작 준비 중입니다. 아래 예정된 활동 구성과 관련 단원 개념을 먼저 살펴보고, 지금 바로 체험할 수 있는 다른 랩도 함께 탐구해 보세요.
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/labs"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:border-[rgba(17,17,17,0.3)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>체험 랩 목록으로</span>
          </Link>
          <Link
            to="/curriculum"
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline hover:opacity-90"
          >
            전체 개념 백과 보기
          </Link>
        </div>
      </section>

      {concept && (
        <section className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <p className="text-[13px] font-medium text-[var(--p-accent)]">
                연계 개념
              </p>
              <h2 className="text-lg font-medium text-[var(--p-ink)]">
                {concept.title}
              </h2>
              <p className="text-base text-[var(--p-ink)]">{concept.summary}</p>
            </div>
            <Link
              to={`/unit/${concept.unitId}?focus=${encodeURIComponent(concept.id)}`}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--r-btn)] border border-[var(--p-line)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)]"
            >
              단원으로 돌아가기
            </Link>
          </div>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="planned-presets-heading">
        <h2
          id="planned-presets-heading"
          className="text-xl font-medium text-[var(--p-ink)]"
        >
          예정된 탐구 활동 구성
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {lab.presets.map((item) => {
            const isSelected = item.id === preset.id;
            return (
              <div
                key={item.id}
                className={[
                  'rounded-[var(--r-md)] border p-5',
                  isSelected
                    ? 'border-[var(--p-accent)] bg-[var(--p-bg)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)]',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[17px] font-medium text-[var(--p-ink)]">
                    {item.label}
                  </h3>
                  {item.tier === 'extended' && (
                    <span className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2 py-0.5 text-[13px] text-[var(--p-muted)]">
                      확장 활동
                    </span>
                  )}
                </div>
                <p className="mt-2 text-base leading-relaxed text-[var(--p-muted)]">
                  {item.description}
                </p>
                {item.missions.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1.5 border-t border-[var(--p-line)] pl-5 pt-3 text-base text-[var(--p-ink)]">
                    {item.missions.map((mission) => (
                      <li key={mission.id} className="leading-relaxed">
                        {mission.question}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="planned-units-heading">
        <h2
          id="planned-units-heading"
          className="text-xl font-medium text-[var(--p-ink)]"
        >
          관련 교육과정 단원
        </h2>
        <div className="flex flex-wrap gap-2">
          {lab.unitIds.map((unitId) => {
            const unit = getUnitById(unitId);
            const subject = unit ? getSubjectById(unit.subjectId) : undefined;
            return (
              <Link
                key={unitId}
                to={`/unit/${unitId}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
              >
                <span className="font-mono text-[13px] text-[var(--p-muted)]">
                  {subject?.code ?? ''} {unit?.number ?? unitId}
                </span>
                <span>{unit?.title ?? unitId}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 border-t border-[var(--p-line)] pt-8">
        <h2 className="text-xl font-medium text-[var(--p-ink)]">
          지금 바로 체험할 수 있는 랩
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {readyLabs.map((readyLab) => (
            <Link
              key={readyLab.id}
              to={`/lab/${readyLab.id}`}
              className="taste-card flex flex-col justify-between p-4 text-[var(--p-ink)] no-underline"
            >
              <div>
                <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
                  {readyLab.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-base text-[var(--p-muted)]">
                  {readyLab.summary}
                </p>
              </div>
              <span className="mt-3 inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--p-accent)]">
                체험 시작하기
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default PlannedLabView;
