import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUp, ChevronDown, RotateCcw, Search, X } from 'lucide-react';
import { LabDiagram } from '../components/LabDiagram';
import type { LabModuleMeta } from '../labs/types';
import { lessons } from '../labs/explore/lessons';
import { curriculum, curriculumStats, getSubjectById } from '../data/curriculum';
import { getPlannedLabs, getReadyLabs } from '../labs/registry';
import './directory.css';

// These two full labs already start with a classroom experiment.
const iotQuestions: Record<string, string> = {
  'iot-4stage': '인터넷이 끊겨도 물이 나올까?',
  'physical-pwm': '켜고 끄기만 해도 밝기가 달라질까?',
};

function questionFor(id: string) {
  return lessons[id]?.title ?? iotQuestions[id];
}

const searchCharacter = /[^\s·-]/g;

function normalize(text: string) {
  return (text.match(searchCharacter) ?? []).join('').toLowerCase();
}

function highlight(text: string, query: string) {
  if (!query) return text;
  const index = normalize(text).indexOf(query);
  if (index < 0) return text;

  // Map the match back to the label so “knn” highlights “k-NN”, punctuation included.
  const offsets = Array.from(text.matchAll(searchCharacter), match => match.index);
  const start = offsets[index];
  const end = offsets[index + query.length - 1] + 1;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

function LabCard({ lab, subject, query }: {
  lab: LabModuleMeta;
  subject: string;
  query: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const titleId = `title-${lab.id}`;
  const introId = `intro-${lab.id}`;
  return (
    <article data-subject={subject} aria-labelledby={titleId}>
      <div className="lab-card-heading">
        <LabDiagram labId={lab.id} />
        <div>
          <h3 id={titleId}>{highlight(lab.title, query)}</h3>
          <div className="map-subjects">
            {lab.subjectIds.map(id => (
              <span key={id} data-subject={id}>
                <span className="subject-dot" />{getSubjectById(id)?.name}
              </span>
            ))}
          </div>
        </div>
        <button type="button" aria-label={`${lab.title} 소개`}
          aria-controls={introId} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          소개 <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="lab-card-intro" id={introId} hidden={!expanded}>
        <p>{lab.summary}</p>
        <p>관련 단원 {lab.unitIds.join(', ')}</p>
      </div>
      <ul>
        {lab.presets.map(preset => (
          <li key={preset.id}>
            <Link to={`/lab/${lab.id}?preset=${encodeURIComponent(preset.id)}`}>
              <span>
                <strong>{highlight(questionFor(preset.id) ?? preset.label, query)}</strong>
                <small>{highlight(preset.label, query)}</small>
              </span>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function LabsDirectoryPage() {
  const [params, setParams] = useSearchParams();
  const navigation = useNavigationType();
  // Typing can outpace the router transition. Update both fields immediately,
  // and restore the URL values on links, Back and Forward.
  const [filters, setFilters] = useState(params);
  useEffect(() => {
    if (navigation !== 'REPLACE') setFilters(params);
  }, [params, navigation]);
  const search = filters.get('q') ?? '';
  const selectedSubject = curriculum.subjects.find(s => s.id === filters.get('subject'))?.id ?? 'all';
  const input = useRef<HTMLInputElement>(null);
  const location = useLocation();
  useEffect(() => {
    if (location.state?.focusSearch) input.current?.focus();
  }, [location.key, location.state]);

  function filter(q: string, subject: string) {
    const next = new URLSearchParams(filters);
    if (q) next.set('q', q); else next.delete('q');
    if (subject !== 'all') next.set('subject', subject); else next.delete('subject');
    setFilters(next);
    setParams(next, { replace: true });
  }

  const readyLabs = useMemo(() => getReadyLabs(), []);
  const plannedLabs = useMemo(() => getPlannedLabs(), []);

  const query = normalize(search);
  const filteredReadyLabs = useMemo(() => {
    return readyLabs.flatMap(lab => {
      if (selectedSubject !== 'all' && !lab.subjectIds.includes(selectedSubject)) return [];
      const presets = lab.presets.filter(preset => {
        const lesson = lessons[preset.id];
        return [
          lab.title, lab.shortTitle, preset.label, questionFor(preset.id), lesson?.task, lesson?.concept,
          preset.missions[0]?.question,
        ].some(value => value && normalize(value).includes(query));
      });
      return presets.length ? [{ ...lab, presets }] : [];
    });
  }, [readyLabs, selectedSubject, query]);
  const count = filteredReadyLabs.reduce((sum, lab) => sum + lab.presets.length, 0);

  const filteredPlannedLabs = useMemo(() => {
    if (selectedSubject === 'all') {
      return plannedLabs;
    }
    return plannedLabs.filter((lab) =>
      lab.subjectIds.includes(selectedSubject),
    );
  }, [plannedLabs, selectedSubject]);

  const subjects = [{ id: 'all', name: '전체 과목' }, ...curriculum.subjects];
  const totals = subjects.map(s => readyLabs.reduce((sum, lab) =>
    sum + (s.id === 'all' || lab.subjectIds.some(id => id === s.id) ? lab.presets.length : 0), 0));

  function clearFilters() {
    filter('', 'all');
    input.current?.focus();
  }

  function clearSearch() {
    filter('', selectedSubject);
    input.current?.focus();
  }

  function backToSearch() {
    input.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
  }

  return (
    <div className="directory">
      <header className="directory-header">
        <div className="directory-title">
          <h1>인터랙티브 체험 랩</h1>
          <div className="directory-count">
            <p role="status" aria-atomic="true">
              질문 <b>{count}</b>개 <span>·</span> 랩 <b>{filteredReadyLabs.length}</b>개
            </p>
            {(search || selectedSubject !== 'all') && (
              <button type="button" className="page-link" onClick={clearFilters}>
                <RotateCcw size={16} aria-hidden="true" />검색 조건 지우기
              </button>
            )}
          </div>
          <p className="directory-hint">{curriculumStats.subjectCount}개 과목에서 궁금한 질문을 골라 바로 실험해 보세요.</p>
        </div>
        <div className="directory-search">
          <Search size={20} aria-hidden="true" />
          <input
            id="find-lab" type="search" aria-label="체험 찾기" ref={input} autoComplete="off"
            placeholder="질문, 개념, 랩 이름으로 찾기" value={search}
            onChange={event => filter(event.target.value, selectedSubject)}
            onKeyDown={event => {
              if (event.key === 'Escape' && !event.nativeEvent.isComposing && search) {
                event.preventDefault();
                clearSearch();
              }
            }}
          />
          {search && (
            <button type="button" aria-label="검색어 지우기" onClick={clearSearch}>
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <div className="directory-filter" role="group" aria-label="과목별 체험 랩 필터">
        {subjects.map((s, i) => (
          <button key={s.id} type="button" data-subject={s.id}
            aria-pressed={selectedSubject === s.id} onClick={() => filter(search, s.id)}>
            {s.id !== 'all' && <span className="subject-dot" />}
            {s.name}
            <span className="tabular-nums" aria-hidden="true">{totals[i]}</span>
          </button>
        ))}
      </div>
      <label className="directory-picker">
        과목
        <select className="subject-picker" aria-label="과목별 체험 랩 필터" value={selectedSubject}
          onChange={event => filter(search, event.target.value)}>
          {subjects.map((s, i) => <option key={s.id} value={s.id}>{s.name} · 질문 {totals[i]}개</option>)}
        </select>
      </label>

      <section aria-labelledby="ready-labs-heading">
        <h2 id="ready-labs-heading" className="sr-only">실험 질문</h2>
        {count === 0 ? (
          <div className="directory-empty">
            <h3>조건에 맞는 체험이 없어요</h3>
            <p>다른 낱말을 입력하거나 전체 과목에서 찾아보세요.</p>
            <button type="button" onClick={clearFilters}>전체 질문 보기</button>
          </div>
        ) : (
          <div className="question-map">
            {filteredReadyLabs.map(lab => (
              <LabCard key={lab.id} lab={lab} query={query}
                subject={selectedSubject === 'all' ? lab.subjectIds[0] : selectedSubject} />
            ))}
          </div>
        )}
        {filteredReadyLabs.length >= 4 && (
          <div className="directory-end">
            <button type="button" className="page-link" onClick={backToSearch}>
              목록 처음으로 <ArrowUp size={18} aria-hidden="true" />
            </button>
          </div>
        )}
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
