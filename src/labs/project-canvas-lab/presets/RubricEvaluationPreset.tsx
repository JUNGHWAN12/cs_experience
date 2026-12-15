import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  HardDrive,
  Printer,
  Sparkles,
} from 'lucide-react';
import { ConfirmActionButton } from '../../../components/ConfirmActionButton';
import {
  STUDY_DATA_EVENT,
  notifyStudyDataChanged,
} from '../../../components/Layout';
import {
  clearProjectDraft,
  getProjectDraft,
  saveProjectDraft,
} from '../../../lib/studyStorage';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  LAB_ID,
  LAB_TITLE,
  LOCAL_STORAGE_NOTICE,
  MAX_DRAFT_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  PRESET_LABELS,
  RUBRIC_CRITERIA,
  RUBRIC_DRAFT_KEY,
  RUBRIC_FOCUS_OPTIONS,
  RUBRIC_PERSPECTIVES,
  RUBRIC_RATING_LEVELS,
  buildRubricMarkdown,
  computeRadarGeometry,
  createEmptyRubricDraft,
  createExampleRubricDraft,
  deserializeRubricDraft,
  evaluateRubric,
  getRubricFocusMeta,
  isRubricDraftEmpty,
  parseRubricEvaluationParams,
  serializeRubricDraft,
  toRubricParamsRecord,
  type ProjectCanvasPresetId,
  type RubricCriterionId,
  type RubricDraft,
  type RubricEvaluationParams,
  type RubricEvaluationResult,
  type RubricFocusId,
  type RubricPerspectiveId,
  type RubricScoreValue,
} from '../engine';

interface RubricEvaluationPresetProps extends LabRuntimeProps {
  presetId: ProjectCanvasPresetId;
}

interface ScopedRubricState {
  scopeKey: string;
  params: RubricEvaluationParams;
  draft: RubricDraft;
  saveRevision: number;
}

const RADAR_CX = 180;
const RADAR_CY = 158;
const RADAR_RADIUS = 92;

function truncateExcerpt(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, maxLen - 1)}…`;
}

function loadSavedRubricDraft(): RubricDraft {
  return deserializeRubricDraft(getProjectDraft(RUBRIC_DRAFT_KEY));
}

function buildRubricSummary(
  focus: RubricFocusId,
  draft: RubricDraft,
  evaluation: RubricEvaluationResult,
): LabExperimentSummary {
  const focusMeta = getRubricFocusMeta(focus);
  const titleText = draft.projectTitle.trim();

  let observationNote: string;
  if (evaluation.ratedCount === 0 && isRubricDraftEmpty(draft)) {
    observationNote = `${focusMeta.label}(${focusMeta.ratioText}) 기준에서 아직 평가 항목이 선택되지 않았습니다. 기능·사회·윤리 12개 항목의 점수를 선택하거나 "예시 채우기"로 비교 차트를 확인해 보세요.`;
  } else {
    const parts: string[] = [
      `${titleText ? `[${truncateExcerpt(titleText, 36)}] ` : ''}${focusMeta.label} 종합 ${evaluation.weightedScore.toFixed(2)}/4.00(${evaluation.percentage}%, ${evaluation.gradeLabel})`,
    ];
    if (evaluation.suggestions.length > 0) {
      const topItems = evaluation.suggestions
        .slice(0, 2)
        .map((s) => `${s.title}(${s.score}/4)`)
        .join(', ');
      parts.push(`우선 보완: ${topItems}`);
    } else if (evaluation.ratedCount > 0) {
      parts.push('평가된 모든 항목이 탁월(4/4) 수준');
    }
    const notePreview = RUBRIC_PERSPECTIVES.map((p) => {
      const text = draft.notes[p.id].trim();
      return text.length > 0
        ? `${p.shortLabel}: ${truncateExcerpt(text, 45)}`
        : '';
    })
      .filter((entry) => entry.length > 0)
      .join(' / ');
    if (notePreview.length > 0) {
      parts.push(`메모: ${notePreview}`);
    }
    observationNote = parts.join(' | ');
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['rubric-evaluation'],
    params: [
      {
        label: '가중치 초점',
        value: `${focusMeta.label} (${focusMeta.ratioText})`,
      },
      {
        label: '평가 대상 프로젝트',
        value: titleText.length > 0 ? truncateExcerpt(titleText, 36) : '미입력',
      },
    ],
    metrics: [
      {
        label: '가중 종합 점수',
        value:
          evaluation.ratedCount > 0
            ? `${evaluation.weightedScore.toFixed(2)} / 4.00 (${evaluation.percentage}%)`
            : '미평가 (0/12)',
      },
      {
        label: '기능적 관점 평균',
        value: `${evaluation.perspectives.functional.average.toFixed(2)} / 4.00`,
      },
      {
        label: '사회적 관점 평균',
        value: `${evaluation.perspectives.social.average.toFixed(2)} / 4.00`,
      },
      {
        label: '윤리적 관점 평균',
        value: `${evaluation.perspectives.ethical.average.toFixed(2)} / 4.00`,
      },
      {
        label: '평가 완료 항목',
        value: `${evaluation.ratedCount} / ${evaluation.totalCriteria}항목`,
      },
    ],
    observationNote,
    reproduceUrl: '',
  };
}

async function copyMarkdownToClipboard(text: string): Promise<boolean> {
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

  if (typeof document === 'undefined') {
    return false;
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

function downloadMarkdownFile(filename: string, content: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  let objectUrl: string | null = null;
  try {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export default function RubricEvaluationPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: RubricEvaluationPresetProps) {
  const baseId = useId();
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedRubricState>(() => ({
    scopeKey,
    params: parseRubricEvaluationParams(initialParams),
    draft: loadSavedRubricDraft(),
    saveRevision: 0,
  }));

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Post-render ref sync only (zero render-time ref mutations)
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Re-hydrate cleanly on resetSignal / preset scope changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    const nextParams = parseRubricEvaluationParams(nextInitial);
    const nextDraft = loadSavedRubricDraft();
    setState((prev) => {
      if (prev.scopeKey === scopeKey) {
        return prev;
      }
      return {
        scopeKey,
        params: nextParams,
        draft: nextDraft,
        saveRevision: 0,
      };
    });
    setStatusMessage(null);
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;

  // Always emit onPlaybackChange(null) on mount, resetSignal, and unmount
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [isSynced, scopeKey, resetSignal]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Emit ONLY compact URL-safe { focus } — NEVER user notes or scores
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toRubricParamsRecord({ focus: state.params.focus }),
      seed,
    );
  }, [isSynced, scopeKey, resetSignal, state.params.focus, seed]);

  // Auto-save rubric draft to local-only studyStorage
  useEffect(() => {
    if (!isSynced || state.saveRevision === 0) {
      return;
    }
    if (isRubricDraftEmpty(state.draft)) {
      clearProjectDraft(RUBRIC_DRAFT_KEY);
    } else {
      saveProjectDraft(RUBRIC_DRAFT_KEY, serializeRubricDraft(state.draft));
    }
  }, [isSynced, state.saveRevision, state.draft]);

  // Subscribe to STUDY_DATA_EVENT so global "내 기록 초기화" immediately clears scores & notes
  useEffect(() => {
    const handleStudyDataChanged = () => {
      const saved = getProjectDraft(RUBRIC_DRAFT_KEY);
      const nextDraft =
        saved === null
          ? createEmptyRubricDraft()
          : deserializeRubricDraft(saved);
      setState((prev) => ({
        ...prev,
        draft: nextDraft,
        saveRevision: 0,
      }));
    };
    window.addEventListener(STUDY_DATA_EVENT, handleStudyDataChanged);
    return () => {
      window.removeEventListener(STUDY_DATA_EVENT, handleStudyDataChanged);
    };
  }, []);

  // Auto-dismiss transient status message
  useEffect(() => {
    if (!statusMessage) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (mountedRef.current) {
        setStatusMessage(null);
      }
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const focusMeta = useMemo(
    () => getRubricFocusMeta(state.params.focus),
    [state.params.focus],
  );

  const evaluation = useMemo(
    () => evaluateRubric(state.draft.scores, state.params.focus),
    [state.draft.scores, state.params.focus],
  );

  const radar = useMemo(
    () =>
      computeRadarGeometry(
        {
          functional: evaluation.perspectives.functional.average,
          social: evaluation.perspectives.social.average,
          ethical: evaluation.perspectives.ethical.average,
        },
        RADAR_CX,
        RADAR_CY,
        RADAR_RADIUS,
      ),
    [
      evaluation.perspectives.functional.average,
      evaluation.perspectives.social.average,
      evaluation.perspectives.ethical.average,
    ],
  );

  const markdownOutput = useMemo(
    () =>
      buildRubricMarkdown(
        state.params.focus,
        state.draft.scores,
        state.draft.notes,
        state.draft.projectTitle,
      ),
    [
      state.params.focus,
      state.draft.scores,
      state.draft.notes,
      state.draft.projectTitle,
    ],
  );

  const summary = useMemo(
    () => buildRubricSummary(state.params.focus, state.draft, evaluation),
    [state.params.focus, state.draft, evaluation],
  );

  // Emit structured summary for LabShell sidebar & A4 .print-sheet
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const handleSelectFocus = useCallback((nextFocus: RubricFocusId) => {
    setState((prev) => {
      if (prev.params.focus === nextFocus) {
        return prev;
      }
      return {
        ...prev,
        params: { focus: nextFocus },
      };
    });
  }, []);

  const handleProjectTitleChange = useCallback((value: string) => {
    const clamped =
      value.length > MAX_TITLE_LENGTH ? value.slice(0, MAX_TITLE_LENGTH) : value;
    setState((prev) => ({
      ...prev,
      draft: {
        ...prev.draft,
        projectTitle: clamped,
      },
      saveRevision: prev.saveRevision + 1,
    }));
  }, []);

  const handleSetScore = useCallback(
    (criterionId: RubricCriterionId, level: 1 | 2 | 3 | 4) => {
      setState((prev) => {
        const current = prev.draft.scores[criterionId];
        const nextScore: RubricScoreValue = current === level ? 0 : level;
        return {
          ...prev,
          draft: {
            ...prev.draft,
            scores: {
              ...prev.draft.scores,
              [criterionId]: nextScore,
            },
          },
          saveRevision: prev.saveRevision + 1,
        };
      });
    },
    [],
  );

  const handleNoteChange = useCallback(
    (perspectiveId: RubricPerspectiveId, value: string) => {
      const clamped =
        value.length > MAX_DRAFT_TEXT_LENGTH
          ? value.slice(0, MAX_DRAFT_TEXT_LENGTH)
          : value;
      setState((prev) => ({
        ...prev,
        draft: {
          ...prev.draft,
          notes: {
            ...prev.draft.notes,
            [perspectiveId]: clamped,
          },
        },
        saveRevision: prev.saveRevision + 1,
      }));
    },
    [],
  );

  const handleFillExample = useCallback(() => {
    setState((prev) => ({
      ...prev,
      draft: createExampleRubricDraft(),
      saveRevision: prev.saveRevision + 1,
    }));
    setStatusMessage(
      '예시 루브릭 점수와 근거 메모를 채웠습니다. 가중치 초점을 바꿔 종합 점수 변화를 비교해 보세요.',
    );
  }, []);

  const handleClearDraft = useCallback(() => {
    setStatusMessage(null);
    if (!clearProjectDraft(RUBRIC_DRAFT_KEY)) return false;
    setState((prev) => ({
      ...prev,
      draft: createEmptyRubricDraft(),
      saveRevision: 0,
    }));
    notifyStudyDataChanged();
    return true;
  }, []);

  const handleCopyMarkdown = useCallback(async () => {
    const ok = await copyMarkdownToClipboard(markdownOutput);
    if (!mountedRef.current) {
      return;
    }
    setStatusMessage(
      ok
        ? '평가 보고서 Markdown을 클립보드에 복사했습니다.'
        : '클립보드 복사가 제한된 환경입니다. 아래 보고서 미리보기에서 직접 복사하거나 .md 파일로 저장해 주세요.',
    );
  }, [markdownOutput]);

  const handleDownloadMarkdown = useCallback(() => {
    const filename = `project-rubric-${state.params.focus}.md`;
    const ok = downloadMarkdownFile(filename, markdownOutput);
    setStatusMessage(
      ok
        ? `평가 보고서 파일을 저장했습니다: ${filename}`
        : '현재 환경에서는 파일 다운로드를 지원하지 않습니다. Markdown 복사를 이용해 주세요.',
    );
  }, [markdownOutput, state.params.focus]);

  const handlePrint = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
        return;
      }
      setStatusMessage('현재 환경에서는 인쇄 기능을 지원하지 않습니다.');
    } catch {
      setStatusMessage('인쇄 창을 열지 못했습니다. 브라우저 인쇄 메뉴를 이용해 주세요.');
    }
  }, []);

  const radarAriaLabel = `기능적 관점 ${evaluation.perspectives.functional.average.toFixed(2)}점, 사회적 관점 ${evaluation.perspectives.social.average.toFixed(2)}점, 윤리적 관점 ${evaluation.perspectives.ethical.average.toFixed(2)}점 (4점 만점, ${focusMeta.label} 가중 종합 ${evaluation.weightedScore.toFixed(2)}점)`;

  const hasUnratedPerspective =
    evaluation.ratedCount > 0 &&
    RUBRIC_PERSPECTIVES.some(
      (p) => evaluation.perspectives[p.id].ratedCount === 0,
    );
  const hasPartialUnrated =
    evaluation.ratedCount > 0 &&
    evaluation.ratedCount < evaluation.totalCriteria;

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      aria-label={PRESET_LABELS['rubric-evaluation']}
      className={[
        'min-w-0 space-y-5 text-[#111111]',
        presentationMode ? 'text-[17px]' : 'text-base',
      ].join(' ')}
    >
      {/* Privacy Notice & Action Toolbar */}
      <div className="space-y-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex min-w-0 items-center gap-2 rounded-[8px] bg-[#e9edf7] px-3 py-1.5 text-[13px] font-medium text-[#1a4be0]">
            <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="break-words">{LOCAL_STORAGE_NOTICE}</span>
          </div>
          <span className="text-[13px] text-[#595959]">
            공유 PC에서는 마친 뒤 초안 비우기 또는 상단 기록 초기화를 누르세요.
          </span>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="루브릭 작업 도구"
        >
          <button
            type="button"
            onClick={handleFillExample}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#1a4be0] ring-1 ring-inset ring-[#1a4be0] hover:bg-[#e9edf7]"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>예시 채우기</span>
          </button>

          <ConfirmActionButton
            key={scopeKey}
            label="초안 비우기"
            confirmLabel="한 번 더 누르면 초안이 지워집니다"
            onConfirm={handleClearDraft}
            toolbarMessage={statusMessage}
            errorMessage="초안을 지우지 못했습니다. 브라우저 저장소 설정을 확인한 뒤 다시 시도하세요."
            successMessage="루브릭 평가 초안을 비웠습니다."
            icon={<Eraser className="h-4 w-4 shrink-0" aria-hidden="true" />}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#858585] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#111111] hover:bg-[#e9edf7]"
          />

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#1a4be0] px-3.5 text-[14px] font-medium text-[#ffffff] hover:bg-[#111111]"
          >
            <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Markdown 복사</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Markdown (.md) 저장</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>A4 인쇄</span>
          </button>
        </div>

        {statusMessage && (
          <div
            className="flex items-start gap-2 rounded-[8px] bg-[#ffffff] px-3 py-2 text-[14px] text-[#111111] ring-1 ring-inset ring-[#1a4be0]"
          >
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-[#1a4be0]"
              aria-hidden="true"
            />
            <span className="break-words">{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Weight Focus Selector & Optional Project Title */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[17px] font-medium text-[#111111]">
            평가 가중치 초점 선택
          </h3>
          <span className="text-[13px] text-[#595959]">
            초점을 바꿔도 입력한 점수·메모는 유지됩니다
          </span>
        </div>

        <div
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          role="group"
          aria-label="평가 가중치 초점 선택"
        >
          {RUBRIC_FOCUS_OPTIONS.map((option) => {
            const active = option.id === state.params.focus;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectFocus(option.id)}
                className={[
                  'flex min-h-[44px] min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-[10px] px-3.5 py-2.5 text-left transition-colors',
                  active
                    ? 'bg-[#e9edf7] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                    : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#f4f4f4]',
                ].join(' ')}
              >
                <span className="text-[15px] font-medium text-[#111111]">
                  {option.label}
                </span>
                <span
                  className={[
                    'tabular-nums font-mono text-[13px]',
                    active ? 'text-[#1a4be0]' : 'text-[#595959]',
                  ].join(' ')}
                >
                  {option.ratioText}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-base leading-relaxed text-[#595959]">
          {focusMeta.description}
        </p>

        <div>
          <label
            htmlFor={`${baseId}-project-title`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            평가 대상 프로젝트명 (선택)
          </label>
          <input
            id={`${baseId}-project-title`}
            type="text"
            maxLength={MAX_TITLE_LENGTH}
            value={state.draft.projectTitle}
            onChange={(e) => handleProjectTitleChange(e.target.value)}
            placeholder="예: 급식 잔반 이미지 분류 AI 도우미"
            className="mt-1.5 block min-h-[44px] w-full min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2 text-base text-[#111111] placeholder:text-[#595959] focus:border-[#1a4be0] focus:outline-none focus:ring-2 focus:ring-[#1a4be0]"
          />
        </div>
      </div>

      {/* 3-Axis Comparison SVG + Weighted Score Bars */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
          <h3 className="text-[16px] font-medium text-[#111111]">
            3관점 균형 레이더 비교
          </h3>
          <p className="mt-0.5 text-[13px] text-[#595959]">
            눈금 1(미흡) ~ 4(탁월) 기준 · 현재 가중치 표시
          </p>

          <svg
            role="img"
            aria-label={radarAriaLabel}
            viewBox="0 0 360 288"
            className="mx-auto mt-2 h-auto w-full max-w-[360px]"
          >
            <title>기능적·사회적·윤리적 관점 3축 레이더 차트</title>

            {/* Concentric triangle grid levels 1..4 */}
            {radar.gridPolygons.map((ring) => (
              <polygon
                key={ring.level}
                points={ring.pointsAttr}
                fill={ring.level === 4 ? '#f4f4f4' : 'none'}
                fillOpacity={ring.level === 4 ? 0.5 : 0}
                stroke="rgba(17,17,17,0.12)"
                strokeWidth={ring.level === 4 ? 1.4 : 1}
              />
            ))}

            {/* 3 Radial axes */}
            {RUBRIC_PERSPECTIVES.map((perspective) => {
              const end = radar.axisEndpoints[perspective.id];
              return (
                <line
                  key={perspective.id}
                  x1={RADAR_CX}
                  y1={RADAR_CY}
                  x2={end.x}
                  y2={end.y}
                  stroke="rgba(17,17,17,0.12)"
                  strokeWidth={1.2}
                />
              );
            })}

            {/* Scale labels along vertical top axis */}
            {[1, 2, 3, 4].map((level) => {
              const y = RADAR_CY - (RADAR_RADIUS * level) / 4;
              return (
                <text
                  key={level}
                  x={RADAR_CX + 8}
                  y={y + 4}
                  fill="#595959"
                  fontSize={13}
                  fontFamily="var(--font-mono)"
                >
                  {level}
                </text>
              );
            })}

            {/* Data polygon */}
            {evaluation.ratedCount > 0 && (
              <polygon
                points={radar.dataPolygonPoints}
                fill="#dbe5ff"
                fillOpacity={0.82}
                stroke="#1a4be0"
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
            )}

            {/* Vertex markers */}
            {RUBRIC_PERSPECTIVES.map((perspective) => {
              const score = evaluation.perspectives[perspective.id];
              const pt = radar.dataVertices[perspective.id];
              if (score.ratedCount === 0) {
                return null;
              }
              return (
                <circle
                  key={perspective.id}
                  cx={pt.x}
                  cy={pt.y}
                  r={5}
                  fill="#1a4be0"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              );
            })}

            {/* Axis Labels */}
            <text
              x={180}
              y={26}
              textAnchor="middle"
              fill="#111111"
              fontSize={14}
              fontWeight={600}
            >
              기능적 ({evaluation.perspectives.functional.weightPercent}%)
            </text>
            <text
              x={180}
              y={45}
              textAnchor="middle"
              fill="#1a4be0"
              fontSize={13}
              fontFamily="var(--font-mono)"
            >
              {evaluation.perspectives.functional.average.toFixed(2)} / 4.00
            </text>

            <text
              x={278}
              y={236}
              textAnchor="middle"
              fill="#111111"
              fontSize={14}
              fontWeight={600}
            >
              사회적 ({evaluation.perspectives.social.weightPercent}%)
            </text>
            <text
              x={278}
              y={255}
              textAnchor="middle"
              fill="#1a4be0"
              fontSize={13}
              fontFamily="var(--font-mono)"
            >
              {evaluation.perspectives.social.average.toFixed(2)} / 4.00
            </text>

            <text
              x={82}
              y={236}
              textAnchor="middle"
              fill="#111111"
              fontSize={14}
              fontWeight={600}
            >
              윤리적 ({evaluation.perspectives.ethical.weightPercent}%)
            </text>
            <text
              x={82}
              y={255}
              textAnchor="middle"
              fill="#1a4be0"
              fontSize={13}
              fontFamily="var(--font-mono)"
            >
              {evaluation.perspectives.ethical.average.toFixed(2)} / 4.00
            </text>
          </svg>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-medium text-[#595959]">
                가중 종합 점수 ({focusMeta.label})
              </p>
              <span
                className={[
                  'rounded-[6px] px-2.5 py-1 text-[13px] font-medium',
                  evaluation.ratedCount > 0
                    ? 'bg-[#dbe5ff] text-[#1a4be0]'
                    : 'bg-[#ffffff] text-[#595959]',
                ].join(' ')}
              >
                {evaluation.gradeLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <p
                data-testid="rubric-weighted-score"
                className="tabular-nums text-[30px] font-medium tracking-tight text-[#111111]"
              >
                {evaluation.weightedScore.toFixed(2)}
                <span className="ml-1 text-[16px] text-[#595959]">/ 4.00</span>
              </p>
              <span className="tabular-nums font-mono text-[16px] font-medium text-[#1a4be0]">
                {evaluation.percentage}%
              </span>
            </div>

            <p className="tabular-nums text-[13px] text-[#595959]">
              평가 완료 {evaluation.ratedCount} / {evaluation.totalCriteria}항목
              {hasUnratedPerspective
                ? ' · 미평가 관점은 0.00점으로 합산됩니다.'
                : hasPartialUnrated
                  ? ' · 평가된 항목만으로 관점 평균을 계산합니다.'
                  : ''}
            </p>
          </div>

          <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] pt-3.5">
            {RUBRIC_PERSPECTIVES.map((perspective) => {
              const pSummary = evaluation.perspectives[perspective.id];
              const widthPct = Math.round((pSummary.average / 4) * 100);
              const isWeakest =
                evaluation.weakestPerspective === perspective.id &&
                evaluation.ratedCount > 0;
              return (
                <div key={perspective.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-1 text-[14px]">
                    <span className="font-medium text-[#111111]">
                      {perspective.label}{' '}
                      <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                        ({pSummary.weightPercent}%)
                      </span>
                      {isWeakest && (
                        <span className="ml-1.5 rounded-[4px] bg-[#e9edf7] px-1.5 py-0.5 text-[13px] font-medium text-[#1a4be0]">
                          최저 관점
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums font-mono text-[13px] font-medium text-[#111111]">
                      {pSummary.average.toFixed(2)} / 4.00 ({pSummary.ratedCount}
                      /{pSummary.totalCount})
                    </span>
                  </div>
                  <div
                    className="h-3 w-full overflow-hidden rounded-full bg-[#ffffff] ring-1 ring-inset ring-[rgba(17,17,17,0.12)]"
                    aria-hidden="true"
                  >
                    <div
                      className={[
                        'h-full transition-all',
                        isWeakest ? 'bg-[#111111]' : 'bg-[#1a4be0]',
                      ].join(' ')}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Automatic Prioritized Improvement Suggestions */}
      <section
        aria-labelledby={`${baseId}-suggestions-heading`}
        className="min-w-0 space-y-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id={`${baseId}-suggestions-heading`}
            className="text-[17px] font-medium text-[#111111]"
          >
            자동 우선 개선 제안
          </h3>
          <span className="text-[13px] text-[#595959]">
            낮은 점수 + 높은 가중치 관점 우선 정렬
          </span>
        </div>

        {evaluation.ratedCount === 0 ? (
          <p className="text-base leading-relaxed text-[#595959]">
            아래 12개 루브릭 항목에서 점수를 선택하거나{' '}
            <strong className="font-medium text-[#111111]">예시 채우기</strong>를
            누르면 보완이 시급한 항목과 구체적인 개선 방향이 자동으로 정리됩니다.
          </p>
        ) : evaluation.suggestions.length === 0 ? (
          <p className="text-base leading-relaxed text-[#111111]">
            현재 평가된 모든 항목이{' '}
            <strong className="font-medium text-[#1a4be0]">탁월 (4 / 4)</strong>
            입니다. 자기평가의 낙관 편향을 줄이기 위해 동료 모둠 교차 검증과
            실제 사용자 테스트 근거를 아래 메모에 남겨 보세요.
          </p>
        ) : (
          <ol className="space-y-2.5">
            {evaluation.suggestions.map((suggestion, idx) => (
              <li
                key={suggestion.criterionId}
                className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={[
                      'rounded-[6px] px-2 py-0.5 text-[13px] font-medium',
                      suggestion.score <= 2
                        ? 'bg-[#111111] text-[#ffffff]'
                        : 'bg-[#dbe5ff] text-[#1a4be0]',
                    ].join(' ')}
                  >
                    {idx + 1}. {suggestion.priority}
                  </span>
                  <span className="text-[14px] font-medium text-[#111111]">
                    {suggestion.perspectiveLabel} · {suggestion.title}
                  </span>
                  <span className="tabular-nums ml-auto font-mono text-[13px] font-medium text-[#1a4be0]">
                    {suggestion.score} / 4점
                  </span>
                </div>
                <p className="mt-1.5 text-base leading-relaxed text-[#595959]">
                  {suggestion.actionTip}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* 3 Perspectives × 4 Criteria + Evidence & Improvement Note */}
      {RUBRIC_PERSPECTIVES.map((perspective, pIndex) => {
        const items = RUBRIC_CRITERIA.filter(
          (criterion) => criterion.perspective === perspective.id,
        );
        const pSummary = evaluation.perspectives[perspective.id];
        return (
          <section
            key={perspective.id}
            aria-labelledby={`${baseId}-p-${perspective.id}`}
            className="min-w-0 space-y-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[rgba(17,17,17,0.12)] pb-3">
              <div className="min-w-0 space-y-0.5">
                <h3
                  id={`${baseId}-p-${perspective.id}`}
                  className="text-[18px] font-medium text-[#111111]"
                >
                  {pIndex + 1}. {perspective.label}{' '}
                  <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                    가중치 {pSummary.weightPercent}%
                  </span>
                </h3>
                <p className="text-[14px] text-[#595959]">
                  {perspective.description}
                </p>
              </div>
              <span className="tabular-nums shrink-0 rounded-[6px] bg-[#f4f4f4] px-2.5 py-1 font-mono text-[13px] font-medium text-[#111111]">
                평균 {pSummary.average.toFixed(2)} / 4.00
              </span>
            </div>

            <ul className="space-y-3">
              {items.map((criterion) => {
                const currentScore = state.draft.scores[criterion.id];
                return (
                  <li
                    key={criterion.id}
                    className="min-w-0 space-y-2.5 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[15px] font-medium text-[#111111]">
                        {criterion.title}
                      </p>
                      <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                        {currentScore > 0 ? `${currentScore} / 4점` : '미평가'}
                      </span>
                    </div>
                    <p className="text-base leading-relaxed text-[#595959]">
                      {criterion.question}
                    </p>
                    <div
                      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                      role="group"
                      aria-label={`${criterion.title} 점수 선택`}
                    >
                      {RUBRIC_RATING_LEVELS.map((level) => {
                        const selected = currentScore === level.value;
                        return (
                          <button
                            key={level.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              handleSetScore(criterion.id, level.value)
                            }
                            className={[
                              'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3 text-[14px] font-medium transition-colors',
                              selected
                                ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                                : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]',
                            ].join(' ')}
                          >
                            <span className="tabular-nums font-mono">
                              {level.value}
                            </span>
                            <span>{level.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div>
              <label
                htmlFor={`${baseId}-note-${perspective.id}`}
                className="block text-[14px] font-medium text-[#111111]"
              >
                {perspective.label} 근거 및 개선 메모
              </label>
              <textarea
                id={`${baseId}-note-${perspective.id}`}
                rows={3}
                maxLength={MAX_DRAFT_TEXT_LENGTH}
                value={state.draft.notes[perspective.id]}
                onChange={(e) =>
                  handleNoteChange(perspective.id, e.target.value)
                }
                placeholder={perspective.notePlaceholder}
                className="mt-1.5 block w-full min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2.5 text-base leading-relaxed text-[#111111] placeholder:text-[#595959] focus:border-[#1a4be0] focus:outline-none focus:ring-2 focus:ring-[#1a4be0]"
              />
            </div>
          </section>
        );
      })}

      {/* Structured Report & Markdown Preview */}
      <details className="group min-w-0 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-medium text-[#111111] [&::-webkit-details-marker]:hidden">
          <span>평가 보고서 미리보기 (Markdown · A4 인쇄 요약)</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[#595959] transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="mt-3 space-y-3 border-t border-[rgba(17,17,17,0.12)] pt-3">
          <p className="text-[14px] leading-relaxed text-[#595959]">
            상단의 <strong className="font-medium text-[#111111]">A4 인쇄</strong>를
            누르면 가중치 초점·관점별 평균·가중 종합 점수·우선 보완 항목이 인쇄용
            활동지에 자동 반영됩니다. 세부 루브릭과 메모 전체는 아래 Markdown으로
            복사하거나 <code>.md</code> 파일로 저장할 수 있습니다.
          </p>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5 font-mono text-[13px] leading-relaxed text-[#111111]">
            {markdownOutput}
          </pre>
        </div>
      </details>
    </section>
  );
}
