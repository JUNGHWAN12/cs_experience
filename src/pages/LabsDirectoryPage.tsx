import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, Search } from 'lucide-react';
import { lessons } from '../labs/explore/lessons';
import { curriculum, curriculumStats, getSubjectById } from '../data/curriculum';
import { getPlannedLabs, getReadyLabs } from '../labs/registry';
import type { SubjectId } from '../types/curriculum';

// These two full labs already start with a classroom experiment.
const iotQuestions: Record<string, string> = {
  'iot-4stage': '인터넷이 끊겨도 물이 나올까?',
  'physical-pwm': '켜고 끄기만 해도 밝기가 달라질까?',
};

function questionFor(id: string) {
  return lessons[id]?.title ?? iotQuestions[id];
}

function normalize(text: string) {
  return text.toLowerCase().replace(/[\s·-]+/g, '');
}

export function LabsDirectoryPage() {
  const [search, setSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(
    'all',
  );

  const readyLabs = useMemo(() => getReadyLabs(), []);
  const plannedLabs = useMemo(() => getPlannedLabs(), []);

  const filteredReadyLabs = useMemo(() => {
    const query = normalize(search);
    return readyLabs.flatMap(lab => {
      if (selectedSubject !== 'all' && !lab.subjectIds.includes(selectedSubject)) return [];
      const presets = lab.presets.filter(preset => {
        const lesson = lessons[preset.id];
        return [
          lab.title, preset.label, questionFor(preset.id), lesson?.task, lesson?.concept,
          preset.missions[0]?.question,
        ].some(value => value && normalize(value).includes(query));
      });
      return presets.length ? [{ ...lab, presets }] : [];
    });
  }, [readyLabs, selectedSubject, search]);
  const count = filteredReadyLabs.reduce((sum, lab) => sum + lab.presets.length, 0);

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
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--p-line)] pb-5">
        <div>
          <h1 className="text-3xl font-medium tracking-[-0.04em] text-[var(--p-ink)]">
            인터랙티브 체험 랩
          </h1>
          <p className="mt-2 break-keep text-base text-[var(--p-muted)]">
            {curriculumStats.subjectCount}개 과목의 {readyLabs.length}개 랩에서 궁금한 질문을 골라 직접 실험해 보세요.
          </p>
        </div>
        <label className="flex min-h-[46px] w-full items-center gap-2 rounded-[var(--r-btn)] border border-[#708883] px-3 sm:max-w-sm">
          <Search size={18} className="shrink-0 text-[#375f55]" aria-hidden="true" />
          <span className="sr-only">체험 찾기</span>
          <input
            className="min-h-[44px] min-w-0 grow bg-transparent text-base"
            type="search"
            placeholder="질문, 개념 또는 랩 이름으로 찾기"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </label>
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
            어떤 일이 일어날까요?
          </h2>
          <span role="status" className="shrink-0 text-sm tabular-nums text-[var(--p-muted)]">
            질문 {count}개
          </span>
        </div>
        {!count && (
          <div className="flex flex-wrap items-center gap-3">
            <p>조건에 맞는 체험이 없어요.</p>
            <button
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] px-3.5 text-sm"
              type="button"
              onClick={() => { setSearch(''); setSelectedSubject('all'); }}
            >
              검색 조건 지우기
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredReadyLabs.map((lab) => (
            <article
              key={lab.id}
              className="taste-card flex min-w-0 flex-col justify-between p-4 sm:p-5"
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
                <div className="mt-3 grid gap-2">
                  {lab.presets.map(preset => (
                    <Link
                      key={preset.id}
                      to={`/lab/${lab.id}?preset=${encodeURIComponent(preset.id)}`}
                      className="group flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[#c5dad5] bg-[#f4faf7] px-3.5 py-2.5 text-[#0a5246] no-underline hover:border-[#006552] hover:bg-[#e6f4ec]"
                    >
                      <span className="break-keep">
                        <span className="block font-semibold group-hover:underline">{questionFor(preset.id) ?? preset.label}</span>
                        <span className="mt-0.5 block text-[13px] text-[#435d5b]">{preset.label}</span>
                      </span>
                      <ArrowUpRight className="size-5 shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
              <details className="group mt-2">
                <summary className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-sm text-[var(--p-muted)]">
                  랩 소개<ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="break-keep leading-relaxed text-[var(--p-muted)]">{lab.summary}</p>
              </details>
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
