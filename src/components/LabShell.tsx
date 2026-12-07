import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Printer,
  RotateCcw,
} from 'lucide-react';
import {
  getAllConcepts,
  getSubjectById,
  getUnitById,
} from '../data/curriculum';
import { resolveConceptLab } from '../data/conceptLabMap';
import {
  getCompletedMissions,
  toggleMission,
} from '../lib/studyStorage';
import { STUDY_DATA_EVENT, notifyStudyDataChanged } from './Layout';
import type {
  LabExperimentSummary,
  LabModuleMeta,
  LabPreset,
  StepPlaybackState,
} from '../labs/types';
import type { Concept } from '../types/curriculum';

export interface LabShellProps {
  lab: LabModuleMeta;
  preset: LabPreset;
  concept?: Concept;
  presentationMode: boolean;
  onTogglePresentation: () => void;
  onSelectPreset: (id: string) => void;
  onReset: () => void;
  playback: StepPlaybackState | null;
  summary: LabExperimentSummary | null;
  shareUrl: string;
  children: React.ReactNode;
}

type SidePanelTab = 'controls' | 'missions' | 'concepts';

const SIDE_TABS: readonly { id: SidePanelTab; label: string }[] = [
  { id: 'controls', label: '안내 · 요약' },
  { id: 'missions', label: '탐구 미션' },
  { id: 'concepts', label: '관련 개념' },
];

const SPEED_OPTIONS = [
  { ms: 1000, label: '느리게 (1.0초)' },
  { ms: 600, label: '보통 (0.6초)' },
  { ms: 300, label: '빠르게 (0.3초)' },
  { ms: 120, label: '매우 빠르게 (0.12초)' },
] as const;

export function formatExperimentSummary(
  summary: LabExperimentSummary | null,
  lab: LabModuleMeta,
  preset: LabPreset,
  shareUrl: string,
): string {
  const title = summary?.labTitle ?? lab.title;
  const presetLabel = summary?.presetLabel ?? preset.label;
  const reproduceUrl = summary?.reproduceUrl || shareUrl;

  const lines: string[] = [
    `# [실험 요약] ${title}`,
    `- 프리셋: ${presetLabel}`,
  ];

  if (summary?.seed !== undefined) {
    lines.push(`- 시드(Seed): ${summary.seed}`);
  }

  if (summary && summary.params.length > 0) {
    lines.push('- 매개변수:');
    for (const p of summary.params) {
      lines.push(`  - ${p.label}: ${p.value}`);
    }
  }

  if (summary && summary.metrics.length > 0) {
    lines.push('- 관찰 수치:');
    for (const m of summary.metrics) {
      lines.push(`  - ${m.label}: ${m.value}`);
    }
  }

  if (summary?.observationNote) {
    lines.push(`- 관찰 메모: ${summary.observationNote}`);
  }

  lines.push(`- 재현 링크: ${reproduceUrl}`);
  return lines.join('\n');
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok =
      typeof document.execCommand === 'function'
        ? document.execCommand('copy')
        : false;
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function LabShell({
  lab,
  preset,
  concept,
  presentationMode,
  onTogglePresentation,
  onSelectPreset,
  onReset,
  playback,
  summary,
  shareUrl,
  children,
}: LabShellProps) {
  const tabBaseId = useId();
  const [activeTab, setActiveTab] = useState<SidePanelTab>('missions');
  const tabRefs = useRef<Record<SidePanelTab, HTMLButtonElement | null>>({
    controls: null,
    missions: null,
    concepts: null,
  });
  const [completedMissionIds, setCompletedMissionIds] = useState<string[]>(() =>
    getCompletedMissions(lab.id, preset.id),
  );
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % SIDE_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + SIDE_TABS.length) % SIDE_TABS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = SIDE_TABS.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTabId = SIDE_TABS[nextIndex].id;
      setActiveTab(nextTabId);
      tabRefs.current[nextTabId]?.focus();
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setCompletedMissionIds(getCompletedMissions(lab.id, preset.id));
  }, [lab.id, preset.id]);

  useEffect(() => {
    const handleStudySync = () => {
      setCompletedMissionIds(getCompletedMissions(lab.id, preset.id));
    };
    window.addEventListener(STUDY_DATA_EVENT, handleStudySync);
    return () => window.removeEventListener(STUDY_DATA_EVENT, handleStudySync);
  }, [lab.id, preset.id]);

  useEffect(() => {
    if (!statusFeedback) {
      return;
    }
    const timer = window.setTimeout(() => {
      setStatusFeedback(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [statusFeedback]);

  const primarySubject = getSubjectById(
    concept?.subjectId ?? lab.subjectIds[0],
  );
  const primaryUnit = getUnitById(concept?.unitId ?? lab.unitIds[0]);

  const corePresets = useMemo(
    () => lab.presets.filter((p) => p.tier === 'core'),
    [lab.presets],
  );
  const extendedPresets = useMemo(
    () => lab.presets.filter((p) => p.tier === 'extended'),
    [lab.presets],
  );

  const relatedConcepts = useMemo(() => {
    return getAllConcepts().filter((c) => {
      const res = resolveConceptLab(c);
      return res.labId === lab.id;
    });
  }, [lab.id]);

  const completedSet = useMemo(
    () => new Set(completedMissionIds),
    [completedMissionIds],
  );

  const handleToggleMission = (missionId: string) => {
    const next = toggleMission(lab.id, preset.id, missionId);
    setCompletedMissionIds(next);
    notifyStudyDataChanged();
  };

  const handleCopyShareUrl = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (mountedRef.current) {
      setStatusFeedback(
        ok
          ? '공유 링크를 클립보드에 복사했습니다.'
          : '클립보드 복사를 지원하지 않는 환경입니다.',
      );
    }
  };

  const handleCopySummary = async () => {
    const text = formatExperimentSummary(summary, lab, preset, shareUrl);
    const ok = await copyTextToClipboard(text);
    if (mountedRef.current) {
      setStatusFeedback(
        ok
          ? '실험 요약을 클립보드에 복사했습니다.'
          : '클립보드 복사를 지원하지 않는 환경입니다.',
      );
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const effectiveReproduceUrl = summary?.reproduceUrl || shareUrl;

  const speedOptions = useMemo(() => {
    if (!playback) {
      return SPEED_OPTIONS;
    }
    const exists = SPEED_OPTIONS.some((opt) => opt.ms === playback.speedMs);
    if (exists) {
      return SPEED_OPTIONS;
    }
    return [
      ...SPEED_OPTIONS,
      { ms: playback.speedMs, label: `사용자 지정 (${playback.speedMs}ms)` },
    ];
  }, [playback]);

  return (
    <div className="space-y-3">
      {/* Narrow mobile advisory banner (< 768px) */}
      <div className="no-print rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 py-2.5 text-[13px] text-[var(--p-muted)] md:hidden">
        태블릿·크롬북 가로 화면 권장 — 넓은 화면에서 캔버스와 탐구 미션을 나란히 보며 실험할 수 있습니다.
      </div>

      {/* Compact Top Workspace Toolbar (min-h 56px, safe for 1366x768) */}
      <div className="no-print border-b border-[var(--p-line)] pb-2.5">
        <div className="flex min-h-[56px] flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 space-y-1">
            <nav
              aria-label="체험 랩 경로"
              className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-[var(--p-muted)]"
            >
              {primarySubject && (
                <>
                  <Link
                    to={`/subject/${primarySubject.id}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
                  >
                    {primarySubject.number} {primarySubject.name}
                  </Link>
                  <span aria-hidden="true">/</span>
                </>
              )}
              {primaryUnit && (
                <>
                  <Link
                    to={`/unit/${primaryUnit.id}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-1 text-[var(--p-muted)] underline-offset-4 hover:text-[var(--p-accent)] hover:underline"
                  >
                    {primaryUnit.number} {primaryUnit.title}
                  </Link>
                  <span aria-hidden="true">/</span>
                </>
              )}
              <span className="font-medium text-[var(--p-ink)]">
                {lab.shortTitle}
              </span>
            </nav>

            <h1
              className={
                presentationMode
                  ? 'text-xl font-medium tracking-[-0.035em] text-[var(--p-ink)] sm:text-2xl'
                  : 'text-2xl font-medium tracking-[-0.035em] text-[var(--p-ink)] sm:text-[26px]'
              }
            >
              {lab.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onTogglePresentation}
              aria-pressed={presentationMode}
              className={[
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                presentationMode
                  ? 'border-[var(--p-accent)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                  : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
              ].join(' ')}
            >
              {presentationMode ? (
                <>
                  <Minimize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>일반 보기</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>시연 확대</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>초기화</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)]"
            >
              <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>공유 링크 복사</span>
            </button>

            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)]"
            >
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>실험 요약 복사</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[var(--p-surface)]"
            >
              <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>활동지 인쇄</span>
            </button>
          </div>
        </div>

        {/* Preset switcher tabs (core first, extended clearly separated) */}
        <div
          role="group"
          aria-label="체험 프리셋 선택"
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          {corePresets.map((item) => {
            const active = item.id === preset.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(item.id)}
                className={[
                  'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                  active
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-ink)] hover:border-[rgba(17,17,17,0.3)]',
                ].join(' ')}
              >
                {item.label}
              </button>
            );
          })}

          {extendedPresets.length > 0 && (
            <>
              <span
                aria-hidden="true"
                className="mx-1 hidden h-6 w-px bg-[var(--p-line)] sm:inline-block"
              />
              {extendedPresets.map((item) => {
                const active = item.id === preset.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectPreset(item.id)}
                    className={[
                      'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[var(--p-surface)]',
                    ].join(' ')}
                  >
                    <span>{item.label}</span>
                    <span
                      className={
                        active
                          ? 'rounded px-1.5 py-0.5 text-[13px] opacity-90'
                          : 'rounded bg-[var(--p-surface)] px-1.5 py-0.5 text-[13px] text-[var(--p-muted)]'
                      }
                    >
                      심화
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        {statusFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--p-ink)]"
          >
            <Check className="h-4 w-4 text-[var(--p-accent)]" aria-hidden="true" />
            <span>{statusFeedback}</span>
          </div>
        )}
      </div>

      {/* Connected Concept Banner */}
      {concept && (
        <section
          aria-label="연계 개념 안내"
          className="no-print rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="font-medium text-[var(--p-accent)]">
                  연계 개념
                </span>
                {concept.standardRefs.map((ref) => (
                  <span
                    key={`${ref.code}-${ref.relation}`}
                    className="font-mono text-[var(--p-muted)]"
                  >
                    [{ref.code}
                    {ref.relation === 'linked' ? ' 연계' : ''}]
                  </span>
                ))}
              </div>
              <h2 className="text-[17px] font-medium text-[var(--p-ink)]">
                {concept.title}
              </h2>
              <p className="text-base leading-relaxed text-[var(--p-muted)]">
                {concept.summary}
              </p>
            </div>
            <Link
              to={`/unit/${concept.unitId}?focus=${encodeURIComponent(concept.id)}`}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] no-underline hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
            >
              단원으로 돌아가기
            </Link>
          </div>
        </section>
      )}

      {/* Main 4-Breakpoint Workspace Grid */}
      <div
        className={[
          'no-print grid grid-cols-1 gap-5',
          presentationMode
            ? 'lg:grid-cols-[minmax(0,72fr)_minmax(0,28fr)]'
            : 'lg:grid-cols-[minmax(0,60fr)_minmax(0,40fr)] xl:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]',
        ].join(' ')}
      >
        {/* Left/Top Stage + Common Playback Bar */}
        <div className="min-w-0 space-y-3">
          <div
            className={[
              'rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 sm:p-5',
              presentationMode ? 'text-[17px]' : '',
            ].join(' ')}
          >
            {children}
          </div>

          {playback !== null && (
            <section
              aria-label="단계별 재생 제어"
              className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => playback.onStepDelta(-1)}
                  disabled={playback.currentStep <= 0}
                  aria-label="이전 단계"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[14px] text-[var(--p-ink)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={playback.onPlayPause}
                  disabled={playback.totalSteps <= 1}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] disabled:opacity-40"
                >
                  {playback.isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span>일시정지</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>재생</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => playback.onStepDelta(1)}
                  disabled={
                    playback.totalSteps === 0 ||
                    playback.currentStep >= playback.totalSteps - 1
                  }
                  aria-label="다음 단계"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[14px] text-[var(--p-ink)] disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="flex min-w-[160px] flex-1 items-center gap-3 px-1">
                  <input
                    type="range"
                    aria-label="단계 이동"
                    min={0}
                    max={Math.max(0, playback.totalSteps - 1)}
                    value={playback.currentStep}
                    disabled={playback.totalSteps <= 1}
                    onChange={(e) => playback.onSeek(Number(e.target.value))}
                    className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)] disabled:cursor-not-allowed disabled:opacity-40"
                  />
                  <span className="tabular-nums shrink-0 font-mono text-[13px] font-medium text-[var(--p-ink)]">
                    {playback.totalSteps > 0 ? playback.currentStep + 1 : 0} /{' '}
                    {playback.totalSteps}
                  </span>
                </div>

                <label className="flex items-center gap-1.5 text-[13px] text-[var(--p-muted)]">
                  <span className="sr-only">재생 속도</span>
                  <select
                    aria-label="재생 속도"
                    value={playback.speedMs}
                    onChange={(e) =>
                      playback.onSpeedChange(Number(e.target.value))
                    }
                    className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 text-[13px] text-[var(--p-ink)]"
                  >
                    {speedOptions.map((opt) => (
                      <option key={opt.ms} value={opt.ms}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {playback.stepLabel && (
                <p className="mt-2 border-t border-[var(--p-line)] pt-2 text-base text-[var(--p-ink)]">
                  {playback.stepLabel}
                </p>
              )}
            </section>
          )}
        </div>

        {/* Right/Bottom Side Panel (Tablet portrait tabbed: 안내 · 요약 / 탐구 미션 / 관련 개념; Desktop stacked) */}
        <aside className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="탐구 패널 전환"
            className="flex gap-1.5 border-b border-[var(--p-line)] pb-2 lg:hidden"
          >
            {SIDE_TABS.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`${tabBaseId}-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${tabBaseId}-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={[
                    'min-h-[44px] flex-1 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                    selected
                      ? 'border-[var(--p-accent)] bg-[var(--p-surface)] text-[var(--p-accent)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-muted)]',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Panel 1: 안내 · 실험 요약 */}
          <section
            role="tabpanel"
            id={`${tabBaseId}-panel-controls`}
            aria-labelledby={`${tabBaseId}-tab-controls`}
            className={[
              'rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4',
              activeTab === 'controls' ? 'block' : 'hidden lg:block',
            ].join(' ')}
          >
            <h2 className="text-[16px] font-medium text-[var(--p-ink)]">
              현재 프리셋 안내
            </h2>
            <p className="mt-1.5 text-base leading-relaxed text-[var(--p-muted)]">
              {preset.description}
            </p>

            {summary && (
              <div className="mt-3 space-y-2 border-t border-[var(--p-line)] pt-3 text-[13px]">
                {summary.seed !== undefined && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--p-muted)]">재현 시드</span>
                    <span className="tabular-nums font-mono font-medium text-[var(--p-ink)]">
                      {summary.seed}
                    </span>
                  </div>
                )}
                {summary.metrics.length > 0 && (
                  <dl className="space-y-1.5 pt-1">
                    {summary.metrics.map((metric, idx) => (
                      <div
                        key={`${metric.label}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <dt className="text-[var(--p-muted)]">{metric.label}</dt>
                        <dd className="tabular-nums font-mono font-medium text-[var(--p-ink)]">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </section>

          {/* Panel 2: 탐구 미션 */}
          <section
            role="tabpanel"
            id={`${tabBaseId}-panel-missions`}
            aria-labelledby={`${tabBaseId}-tab-missions`}
            className={[
              'rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4',
              activeTab === 'missions' ? 'block' : 'hidden lg:block',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--p-line)] pb-2.5">
              <h2 className="text-[16px] font-medium text-[var(--p-ink)]">
                탐구 미션
              </h2>
              <span className="tabular-nums font-mono text-[13px] text-[var(--p-muted)]">
                {completedMissionIds.filter((id) =>
                  preset.missions.some((m) => m.id === id),
                ).length}{' '}
                / {preset.missions.length} 완료
              </span>
            </div>

            <ul className="mt-3 space-y-3">
              {preset.missions.map((mission) => {
                const checked = completedSet.has(mission.id);
                return (
                  <li
                    key={mission.id}
                    className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3"
                  >
                    <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleMission(mission.id)}
                        className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[var(--p-accent)]"
                      />
                      <span
                        className={[
                          'text-base leading-relaxed',
                          checked
                            ? 'text-[var(--p-muted)] line-through'
                            : 'text-[var(--p-ink)]',
                        ].join(' ')}
                      >
                        {mission.question}
                      </span>
                    </label>

                    <details className="group mt-2 border-t border-[var(--p-line)] pt-1.5">
                      <summary className="inline-flex min-h-[44px] list-none cursor-pointer items-center gap-1.5 text-[14px] font-medium text-[var(--p-accent)] [&::-webkit-details-marker]:hidden">
                        <span>힌트 보기</span>
                        <ChevronDown
                          className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>
                      <p className="pb-1 text-base leading-relaxed text-[var(--p-muted)]">
                        {mission.hint}
                      </p>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Panel 3: 관련 개념 & 단원 */}
          <section
            role="tabpanel"
            id={`${tabBaseId}-panel-concepts`}
            aria-labelledby={`${tabBaseId}-tab-concepts`}
            className={[
              'rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4',
              activeTab === 'concepts' ? 'block' : 'hidden lg:block',
            ].join(' ')}
          >
            <h2 className="text-[16px] font-medium text-[var(--p-ink)]">
              관련 단원 · 개념
            </h2>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {lab.unitIds.map((unitId) => {
                const unit = getUnitById(unitId);
                return (
                  <Link
                    key={unitId}
                    to={`/unit/${unitId}`}
                    className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[13px] font-medium text-[var(--p-ink)] no-underline hover:border-[var(--p-accent)] hover:text-[var(--p-accent)]"
                  >
                    {unit ? `${unit.number} ${unit.title}` : unitId}
                  </Link>
                );
              })}
            </div>

            {relatedConcepts.length > 0 && (
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto border-t border-[var(--p-line)] pt-2.5">
                {relatedConcepts.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/unit/${item.unitId}?focus=${encodeURIComponent(item.id)}`}
                      className="flex min-h-[44px] items-center justify-between gap-2 rounded-[6px] px-2 text-[14px] text-[var(--p-ink)] no-underline hover:bg-[var(--p-surface)] hover:text-[var(--p-accent)]"
                    >
                      <span className="truncate">{item.title}</span>
                      <span className="shrink-0 font-mono text-[13px] text-[var(--p-muted)]">
                        {item.unitId}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Print-only activity sheet (.print-sheet) */}
      <section
        className="print-sheet hidden print:block"
        aria-hidden="true"
      >
        <div className="space-y-5 border border-[var(--p-line)] p-6">
          <div className="border-b border-[var(--p-line)] pb-4">
            <p className="font-mono text-[13px] text-[var(--p-muted)]">
              2022 개정 정보과 인터랙티브 개념 탐구실 · 실험 활동지
            </p>
            <h2 className="mt-1 text-2xl font-medium text-[var(--p-ink)]">
              {summary?.labTitle ?? lab.title}
            </h2>
            <p className="mt-1 text-[15px] text-[var(--p-muted)]">
              프리셋: {summary?.presetLabel ?? preset.label}
            </p>
            <p className="mt-3 text-[14px] text-[var(--p-ink)]">
              학번: ___________________ &nbsp;&nbsp; 이름: ___________________ &nbsp;&nbsp; 날짜: ___________________
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-[14px]">
            <div>
              <h3 className="font-medium text-[var(--p-ink)]">실험 설정 (매개변수 · 시드)</h3>
              <dl className="mt-2 space-y-1">
                {summary?.seed !== undefined && (
                  <div className="flex justify-between border-b border-[var(--p-line)] py-1">
                    <dt>시드(Seed)</dt>
                    <dd className="tabular-nums font-mono">{summary.seed}</dd>
                  </div>
                )}
                {(summary?.params ?? []).map((p, idx) => (
                  <div
                    key={`${p.label}-${idx}`}
                    className="flex justify-between border-b border-[var(--p-line)] py-1"
                  >
                    <dt>{p.label}</dt>
                    <dd className="tabular-nums font-mono">{p.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h3 className="font-medium text-[var(--p-ink)]">관찰 수치</h3>
              {(summary?.metrics ?? []).length > 0 ? (
                <dl className="mt-2 space-y-1">
                  {(summary?.metrics ?? []).map((metric, idx) => (
                    <div
                      key={`${metric.label}-${idx}`}
                      className="flex justify-between border-b border-[var(--p-line)] py-1"
                    >
                      <dt>{metric.label}</dt>
                      <dd className="tabular-nums font-mono">{metric.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 py-1 text-[var(--p-muted)]">
                  실험 실행 후 관찰 수치를 기록하세요.
                </p>
              )}
            </div>
          </div>

          {summary?.observationNote && (
            <div className="text-[14px]">
              <h3 className="font-medium text-[var(--p-ink)]">관찰 메모</h3>
              <p className="mt-1 text-[var(--p-ink)]">{summary.observationNote}</p>
            </div>
          )}

          <div className="text-[13px]">
            <p className="font-medium text-[var(--p-ink)]">재현 URL</p>
            <p className="mt-0.5 break-all font-mono text-[var(--p-muted)]">
              {effectiveReproduceUrl}
            </p>
          </div>

          <div className="space-y-4 border-t border-[var(--p-line)] pt-4">
            <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
              탐구 질문 및 정리
            </h3>
            <ol className="space-y-4 text-[14px]">
              {preset.missions.map((mission, idx) => (
                <li key={mission.id} className="space-y-2">
                  <p className="font-medium text-[var(--p-ink)]">
                    {idx + 1}. {mission.question}
                  </p>
                  <div className="h-16 rounded-[6px] border border-[var(--p-line)]" />
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}

export default LabShell;
