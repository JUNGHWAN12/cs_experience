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
  MAX_SELECTED_SDGS,
  MAX_TITLE_LENGTH,
  PRESET_LABELS,
  PROJECT_DRAFT_KEYS,
  PROJECT_TEMPLATES,
  SUITABILITY_CRITERIA,
  UN_SDGS,
  buildProjectMarkdown,
  computeCanvasProgress,
  createEmptyProjectDraft,
  createExampleProjectDraft,
  deserializeProjectDraft,
  formatSdgLabel,
  getProjectTemplateMeta,
  isProjectDraftEmpty,
  parseProjectSdgsMvpParams,
  serializeProjectDraft,
  toProjectParamsRecord,
  toggleSdgSelection,
  type CanvasProgress,
  type ProjectCanvasPresetId,
  type ProjectDraft,
  type ProjectSdgsMvpParams,
  type ProjectTemplateId,
  type ProjectTextFieldKey,
  type SuitabilityKey,
  type SuitabilityStatus,
} from '../engine';

interface ProjectSdgsMvpPresetProps extends LabRuntimeProps {
  presetId: ProjectCanvasPresetId;
}

interface ScopedProjectState {
  scopeKey: string;
  params: ProjectSdgsMvpParams;
  draft: ProjectDraft;
  saveRevision: number;
}

function truncateExcerpt(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, maxLen - 1)}…`;
}

function loadSavedProjectDraft(templateId: ProjectTemplateId): ProjectDraft {
  return deserializeProjectDraft(
    getProjectDraft(PROJECT_DRAFT_KEYS[templateId]),
  );
}

function buildProjectSummary(
  templateId: ProjectTemplateId,
  draft: ProjectDraft,
  progress: CanvasProgress,
): LabExperimentSummary {
  const meta = getProjectTemplateMeta(templateId);
  const titleText = draft.title.trim();
  const sdgSummary =
    draft.sdgs.length > 0
      ? `SDG ${draft.sdgs.join('·')}`
      : '미선택';

  let observationNote: string;
  if (isProjectDraftEmpty(draft)) {
    observationNote = `${meta.shortLabel} 초안이 아직 비어 있습니다. 연계 SDGs(최대 3개), 문제 상황, 주제 적합성, MVP 핵심 기능을 입력하거나 "예시 채우기"로 구조를 먼저 살펴보세요.`;
  } else {
    const parts: string[] = [
      `[${meta.shortLabel}] ${titleText || '제목 미입력'}`,
    ];
    if (draft.sdgs.length > 0) {
      parts.push(
        `연계 목표: ${draft.sdgs.map((id) => formatSdgLabel(id)).join(', ')}`,
      );
    }
    if (draft.problem.trim().length > 0) {
      parts.push(`문제: ${truncateExcerpt(draft.problem, 80)}`);
    }
    if (draft.mvpMustHave.trim().length > 0) {
      parts.push(`핵심 MVP: ${truncateExcerpt(draft.mvpMustHave, 80)}`);
    }
    parts.push(
      `적합성 ${progress.suitabilityScore}/4점, 작성 완료도 ${progress.completedSections}/${progress.totalSections}단계(${progress.percentage}%).`,
    );
    observationNote = parts.join(' | ');
  }

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['project-sdgs-mvp'],
    params: [
      { label: '프로젝트 템플릿', value: meta.label },
      { label: '연계 SDGs', value: sdgSummary },
    ],
    metrics: [
      {
        label: '프로젝트 제목',
        value: titleText.length > 0 ? truncateExcerpt(titleText, 36) : '미입력',
      },
      {
        label: '작성 완료도',
        value: `${progress.completedSections}/${progress.totalSections}단계 (${progress.percentage}%)`,
      },
      {
        label: '세부 항목 작성',
        value: `${progress.filledItems}/${progress.totalItems}항목`,
      },
      {
        label: '주제 적합성 점수',
        value: `${progress.suitabilityScore}/4점 (점검 ${progress.suitabilityChecked}/4)`,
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
    // Fallback to execCommand below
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

export default function ProjectSdgsMvpPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: ProjectSdgsMvpPresetProps) {
  const baseId = useId();
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedProjectState>(() => {
    const parsed = parseProjectSdgsMvpParams(initialParams);
    return {
      scopeKey,
      params: parsed,
      draft: loadSavedProjectDraft(parsed.template),
      saveRevision: 0,
    };
  });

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
    const nextParams = parseProjectSdgsMvpParams(nextInitial);
    const nextDraft = loadSavedProjectDraft(nextParams.template);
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

  // Emit ONLY compact URL-safe { template } — NEVER free-text draft fields
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toProjectParamsRecord({ template: state.params.template }),
      seed,
    );
  }, [isSynced, scopeKey, resetSignal, state.params.template, seed]);

  // Auto-save user edits to local-only studyStorage
  useEffect(() => {
    if (!isSynced || state.saveRevision === 0) {
      return;
    }
    const draftKey = PROJECT_DRAFT_KEYS[state.params.template];
    if (isProjectDraftEmpty(state.draft)) {
      clearProjectDraft(draftKey);
    } else {
      saveProjectDraft(draftKey, serializeProjectDraft(state.draft));
    }
  }, [isSynced, state.saveRevision, state.params.template, state.draft]);

  // Subscribe to STUDY_DATA_EVENT so global "내 기록 초기화" immediately wipes visible fields
  useEffect(() => {
    const activeTemplate = state.params.template;
    const handleStudyDataChanged = () => {
      const saved = getProjectDraft(PROJECT_DRAFT_KEYS[activeTemplate]);
      const nextDraft =
        saved === null
          ? createEmptyProjectDraft()
          : deserializeProjectDraft(saved);
      setState((prev) => {
        if (prev.params.template !== activeTemplate) {
          return prev;
        }
        return {
          ...prev,
          draft: nextDraft,
          saveRevision: 0,
        };
      });
    };
    window.addEventListener(STUDY_DATA_EVENT, handleStudyDataChanged);
    return () => {
      window.removeEventListener(STUDY_DATA_EVENT, handleStudyDataChanged);
    };
  }, [state.params.template]);

  // Auto-dismiss transient status toast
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

  const templateMeta = useMemo(
    () => getProjectTemplateMeta(state.params.template),
    [state.params.template],
  );

  const progress = useMemo(
    () => computeCanvasProgress(state.draft),
    [state.draft],
  );

  const markdownOutput = useMemo(
    () => buildProjectMarkdown(state.params.template, state.draft),
    [state.params.template, state.draft],
  );

  const summary = useMemo(
    () => buildProjectSummary(state.params.template, state.draft, progress),
    [state.params.template, state.draft, progress],
  );

  // Emit structured summary for LabShell sidebar & A4 .print-sheet
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const handleSelectTemplate = useCallback((nextTemplate: ProjectTemplateId) => {
    const loadedDraft = loadSavedProjectDraft(nextTemplate);
    setState((prev) => {
      if (prev.params.template === nextTemplate) {
        return prev;
      }
      return {
        ...prev,
        params: { template: nextTemplate },
        draft: loadedDraft,
        saveRevision: 0,
      };
    });
    setStatusMessage(null);
  }, []);

  const handleToggleSdg = useCallback(
    (sdgId: number) => {
      const check = toggleSdgSelection(state.draft.sdgs, sdgId);
      if (check.limitReached) {
        setStatusMessage(
          `SDGs는 최대 ${MAX_SELECTED_SDGS}개까지 선택할 수 있습니다. 기존 목표를 해제한 뒤 다시 선택해 주세요.`,
        );
        return;
      }
      setState((prev) => {
        const result = toggleSdgSelection(prev.draft.sdgs, sdgId);
        if (result.limitReached) {
          return prev;
        }
        return {
          ...prev,
          draft: {
            ...prev.draft,
            sdgs: result.next,
          },
          saveRevision: prev.saveRevision + 1,
        };
      });
    },
    [state.draft.sdgs],
  );

  const handleTextChange = useCallback(
    (field: ProjectTextFieldKey, value: string) => {
      const limit = field === 'title' ? MAX_TITLE_LENGTH : MAX_DRAFT_TEXT_LENGTH;
      const clamped = value.length > limit ? value.slice(0, limit) : value;
      setState((prev) => ({
        ...prev,
        draft: {
          ...prev.draft,
          [field]: clamped,
        },
        saveRevision: prev.saveRevision + 1,
      }));
    },
    [],
  );

  const handleSetSuitability = useCallback(
    (key: SuitabilityKey, target: Exclude<SuitabilityStatus, 'unset'>) => {
      setState((prev) => {
        const current = prev.draft.suitability[key];
        const nextStatus: SuitabilityStatus =
          current === target ? 'unset' : target;
        return {
          ...prev,
          draft: {
            ...prev.draft,
            suitability: {
              ...prev.draft.suitability,
              [key]: nextStatus,
            },
          },
          saveRevision: prev.saveRevision + 1,
        };
      });
    },
    [],
  );

  const handleFillExample = useCallback(() => {
    setState((prev) => ({
      ...prev,
      draft: createExampleProjectDraft(prev.params.template),
      saveRevision: prev.saveRevision + 1,
    }));
    setStatusMessage(
      `${templateMeta.shortLabel} 예시 초안을 채웠습니다. 우리 모둠 주제로 자유롭게 수정해 보세요.`,
    );
  }, [templateMeta.shortLabel]);

  const handleClearDraft = useCallback(() => {
    const draftKey = PROJECT_DRAFT_KEYS[state.params.template];
    setStatusMessage(null);
    if (!clearProjectDraft(draftKey)) return false;
    setState((prev) => ({
      ...prev,
      draft: createEmptyProjectDraft(),
      saveRevision: 0,
    }));
    notifyStudyDataChanged();
    return true;
  }, [state.params.template]);

  const handleCopyMarkdown = useCallback(async () => {
    const ok = await copyMarkdownToClipboard(markdownOutput);
    if (!mountedRef.current) {
      return;
    }
    setStatusMessage(
      ok
        ? 'Markdown 보고서를 클립보드에 복사했습니다.'
        : '클립보드 복사가 제한된 환경입니다. 아래 보고서 미리보기에서 직접 복사하거나 .md 파일로 저장해 주세요.',
    );
  }, [markdownOutput]);

  const handleDownloadMarkdown = useCallback(() => {
    const filename = `project-canvas-${state.params.template}.md`;
    const ok = downloadMarkdownFile(filename, markdownOutput);
    setStatusMessage(
      ok
        ? `Markdown 파일을 저장했습니다: ${filename}`
        : '현재 환경에서는 파일 다운로드를 지원하지 않습니다. Markdown 복사를 이용해 주세요.',
    );
  }, [markdownOutput, state.params.template]);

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

  const inputBaseClass =
    'mt-1.5 block w-full min-w-0 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2.5 text-base leading-relaxed text-[#111111] placeholder:text-[#595959] focus:border-[#1a4be0] focus:outline-none focus:ring-2 focus:ring-[#1a4be0]';

  const sectionStatusBadge = (index: number) => {
    const sec = progress.sections[index];
    if (!sec) {
      return null;
    }
    return (
      <span
        className={[
          'tabular-nums shrink-0 rounded-[6px] px-2.5 py-1 text-[13px] font-medium',
          sec.completed
            ? 'bg-[#dbe5ff] text-[#1a4be0]'
            : 'bg-[#f4f4f4] text-[#595959]',
        ].join(' ')}
      >
        {sec.completed ? '완료' : `${sec.filledCount}/${sec.totalCount}`}
      </span>
    );
  };

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      aria-label={PRESET_LABELS['project-sdgs-mvp']}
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
          aria-label="캔버스 작업 도구"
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
            key={`${scopeKey}:${state.params.template}`}
            label="초안 비우기"
            confirmLabel="한 번 더 누르면 초안이 지워집니다"
            onConfirm={handleClearDraft}
            toolbarMessage={statusMessage}
            errorMessage="초안을 지우지 못했습니다. 브라우저 저장소 설정을 확인한 뒤 다시 시도하세요."
            successMessage="현재 템플릿의 로컬 초안을 비웠습니다."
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

      {/* Curriculum Template Selector */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[17px] font-medium text-[#111111]">
            교과 프로젝트 템플릿
          </h3>
          <span className="text-[13px] text-[#595959]">
            템플릿마다 초안이 따로 자동 저장됩니다
          </span>
        </div>
        <div
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          role="group"
          aria-label="프로젝트 템플릿 선택"
        >
          {PROJECT_TEMPLATES.map((item) => {
            const active = item.id === state.params.template;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTemplate(item.id)}
                className={[
                  'flex min-h-[44px] min-w-0 cursor-pointer flex-col items-start gap-1 rounded-[10px] px-3.5 py-3 text-left transition-colors',
                  active
                    ? 'bg-[#e9edf7] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                    : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#f4f4f4]',
                ].join(' ')}
              >
                <span
                  className={[
                    'font-mono text-[13px] font-medium',
                    active ? 'text-[#1a4be0]' : 'text-[#595959]',
                  ].join(' ')}
                >
                  {item.subjectUnit}
                </span>
                <span className="break-words text-[15px] font-medium leading-snug text-[#111111]">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-base leading-relaxed text-[#595959]">
          {templateMeta.description}
        </p>
      </div>

      {/* Live Progress KPI Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
          <p className="text-[13px] font-medium text-[#595959]">설계 완료도</p>
          <p className="tabular-nums mt-1 text-[20px] font-medium text-[#111111]">
            {progress.completedSections}/{progress.totalSections}단계{' '}
            <span className="text-[15px] text-[#1a4be0]">
              ({progress.percentage}%)
            </span>
          </p>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ffffff] ring-1 ring-inset ring-[rgba(17,17,17,0.12)]"
            aria-hidden="true"
          >
            <div
              className="h-full bg-[#1a4be0] transition-all"
              style={{ width: `${progress.itemPercentage}%` }}
            />
          </div>
          <p className="tabular-nums mt-1.5 text-[13px] text-[#595959]">
            세부 항목 {progress.filledItems}/{progress.totalItems} 작성
          </p>
        </div>

        <div className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
          <p className="text-[13px] font-medium text-[#595959]">
            주제 적합성 점수
          </p>
          <p className="tabular-nums mt-1 text-[20px] font-medium text-[#111111]">
            {progress.suitabilityScore} / 4
          </p>
          <p className="tabular-nums mt-2 text-[13px] text-[#595959]">
            충족 {progress.suitabilityScore} · 보완 필요{' '}
            {progress.suitabilityNeedsWork} · 미점검{' '}
            {4 - progress.suitabilityChecked}
          </p>
        </div>

        <div className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
          <p className="text-[13px] font-medium text-[#595959]">연계 SDGs</p>
          <p className="tabular-nums mt-1 text-[20px] font-medium text-[#111111]">
            {progress.sdgCount} / {MAX_SELECTED_SDGS}개
          </p>
          <p className="mt-2 break-words text-[13px] text-[#595959]">
            {state.draft.sdgs.length > 0
              ? state.draft.sdgs.map((id) => `SDG ${id}`).join(', ')
              : '최대 3개 목표를 선택하세요'}
          </p>
        </div>
      </div>

      {/* UN 17 SDGs Selector */}
      <section
        aria-labelledby={`${baseId}-sdgs-heading`}
        className="min-w-0 space-y-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id={`${baseId}-sdgs-heading`}
            className="text-[17px] font-medium text-[#111111]"
          >
            UN 지속가능발전목표(SDGs) 17개 선택
          </h3>
          <span
            className={[
              'tabular-nums rounded-[6px] px-2.5 py-1 text-[13px] font-medium',
              state.draft.sdgs.length > 0
                ? 'bg-[#dbe5ff] text-[#1a4be0]'
                : 'bg-[#f4f4f4] text-[#595959]',
            ].join(' ')}
          >
            {state.draft.sdgs.length} / {MAX_SELECTED_SDGS} 선택됨
          </span>
        </div>
        <p className="text-base leading-relaxed text-[#595959]">
          우리 프로젝트가 해결하려는 문제와 가장 밀접한 지속가능발전목표를 최대{' '}
          {MAX_SELECTED_SDGS}개까지 선택하세요.
        </p>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="UN 지속가능발전목표 17개 선택 목록"
        >
          {UN_SDGS.map((goal) => {
            const selected = state.draft.sdgs.includes(goal.id);
            const atLimit =
              !selected && state.draft.sdgs.length >= MAX_SELECTED_SDGS;
            return (
              <button
                key={goal.id}
                type="button"
                aria-pressed={selected}
                aria-disabled={atLimit || undefined}
                onClick={() => handleToggleSdg(goal.id)}
                className={[
                  'inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-1.5 rounded-[8px] px-3 py-2 text-left text-[13px] leading-snug transition-colors',
                  selected
                    ? 'bg-[#1a4be0] font-medium text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                    : atLimit
                      ? 'bg-[#f4f4f4] text-[#595959] opacity-65 ring-1 ring-inset ring-[rgba(17,17,17,0.12)]'
                      : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]',
                ].join(' ')}
              >
                <span
                  className={[
                    'tabular-nums shrink-0 font-mono text-[13px] font-medium',
                    selected ? 'text-[#dbe5ff]' : 'text-[#1a4be0]',
                  ].join(' ')}
                >
                  {goal.id}
                </span>
                <span className="break-words">{goal.title}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: 문제 발견 & 주제 도출 */}
      <section
        aria-labelledby={`${baseId}-sec1`}
        className="min-w-0 space-y-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec1`}
            className="text-[17px] font-medium text-[#111111]"
          >
            1. 문제 발견 &amp; 주제 도출
          </h3>
          {sectionStatusBadge(0)}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-title`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            프로젝트 제목
          </label>
          <input
            id={`${baseId}-title`}
            type="text"
            maxLength={MAX_TITLE_LENGTH}
            value={state.draft.title}
            onChange={(e) => handleTextChange('title', e.target.value)}
            placeholder={templateMeta.placeholders.title}
            className={`${inputBaseClass} min-h-[44px]`}
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-problem`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            발견한 문제 상황
          </label>
          <textarea
            id={`${baseId}-problem`}
            rows={3}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.problem}
            onChange={(e) => handleTextChange('problem', e.target.value)}
            placeholder={templateMeta.placeholders.problem}
            className={inputBaseClass}
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-users`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            목표 대상 (사용자)
          </label>
          <textarea
            id={`${baseId}-users`}
            rows={2}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.targetUsers}
            onChange={(e) => handleTextChange('targetUsers', e.target.value)}
            placeholder={templateMeta.placeholders.targetUsers}
            className={inputBaseClass}
          />
        </div>
      </section>

      {/* Section 2: 주제 적합성 4요소 자가 점검 */}
      <section
        aria-labelledby={`${baseId}-sec2`}
        className="min-w-0 space-y-3.5 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec2`}
            className="text-[17px] font-medium text-[#111111]"
          >
            2. 주제 적합성 4요소 자가 점검
          </h3>
          <div className="flex items-center gap-2">
            <span className="tabular-nums rounded-[6px] bg-[#e9edf7] px-2.5 py-1 text-[13px] font-medium text-[#1a4be0]">
              적합성 {progress.suitabilityScore} / 4
            </span>
            {sectionStatusBadge(1)}
          </div>
        </div>

        <ul className="space-y-2.5">
          {SUITABILITY_CRITERIA.map((criterion) => {
            const status = state.draft.suitability[criterion.key];
            return (
              <li
                key={criterion.key}
                className="flex flex-col gap-3 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[15px] font-medium text-[#111111]">
                    {criterion.label}
                  </p>
                  <p className="text-base leading-relaxed text-[#595959]">
                    {criterion.question}
                  </p>
                </div>
                <div
                  className="grid shrink-0 grid-cols-2 gap-2 sm:flex"
                  role="group"
                  aria-label={`${criterion.label} 판정`}
                >
                  <button
                    type="button"
                    aria-pressed={status === 'met'}
                    onClick={() => handleSetSuitability(criterion.key, 'met')}
                    className={[
                      'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] px-3.5 text-[14px] font-medium transition-colors',
                      status === 'met'
                        ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                        : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    충족
                  </button>
                  <button
                    type="button"
                    aria-pressed={status === 'needs-work'}
                    onClick={() =>
                      handleSetSuitability(criterion.key, 'needs-work')
                    }
                    className={[
                      'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] px-3.5 text-[14px] font-medium transition-colors',
                      status === 'needs-work'
                        ? 'bg-[#111111] text-[#ffffff] ring-2 ring-inset ring-[#111111]'
                        : 'bg-[#ffffff] text-[#111111] ring-1 ring-inset ring-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    보완 필요
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Section 3: 사용자 요구 분석 */}
      <section
        aria-labelledby={`${baseId}-sec3`}
        className="min-w-0 space-y-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec3`}
            className="text-[17px] font-medium text-[#111111]"
          >
            3. 사용자 요구 분석
          </h3>
          {sectionStatusBadge(2)}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor={`${baseId}-pain`}
              className="block text-[14px] font-medium text-[#111111]"
            >
              핵심 불편 사항 (Pain Point)
            </label>
            <textarea
              id={`${baseId}-pain`}
              rows={3}
              maxLength={MAX_DRAFT_TEXT_LENGTH}
              value={state.draft.painPoint}
              onChange={(e) => handleTextChange('painPoint', e.target.value)}
              placeholder={templateMeta.placeholders.painPoint}
              className={inputBaseClass}
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor={`${baseId}-value`}
              className="block text-[14px] font-medium text-[#111111]"
            >
              사용자가 얻는 핵심 가치 (Value Proposition)
            </label>
            <textarea
              id={`${baseId}-value`}
              rows={3}
              maxLength={MAX_DRAFT_TEXT_LENGTH}
              value={state.draft.valueProposition}
              onChange={(e) =>
                handleTextChange('valueProposition', e.target.value)
              }
              placeholder={templateMeta.placeholders.valueProposition}
              className={inputBaseClass}
            />
          </div>
        </div>
      </section>

      {/* Section 4: AI / SW 문제 해결 과정 설계 */}
      <section
        aria-labelledby={`${baseId}-sec4`}
        className="min-w-0 space-y-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec4`}
            className="text-[17px] font-medium text-[#111111]"
          >
            4. AI / SW 문제 해결 과정 설계
          </h3>
          {sectionStatusBadge(3)}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-data`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            데이터·입력 설계
          </label>
          <textarea
            id={`${baseId}-data`}
            rows={2}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.dataInput}
            onChange={(e) => handleTextChange('dataInput', e.target.value)}
            placeholder={templateMeta.placeholders.dataInput}
            className={inputBaseClass}
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-algo`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            핵심 알고리즘·모델 아이디어
          </label>
          <textarea
            id={`${baseId}-algo`}
            rows={3}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.algorithmIdea}
            onChange={(e) => handleTextChange('algorithmIdea', e.target.value)}
            placeholder={templateMeta.placeholders.algorithmIdea}
            className={inputBaseClass}
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-validation`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            검증 방법
          </label>
          <textarea
            id={`${baseId}-validation`}
            rows={2}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.validationPlan}
            onChange={(e) => handleTextChange('validationPlan', e.target.value)}
            placeholder={templateMeta.placeholders.validationPlan}
            className={inputBaseClass}
          />
        </div>
      </section>

      {/* Section 5: 최소 기능 제품 (MVP) 범위 분리 */}
      <section
        aria-labelledby={`${baseId}-sec5`}
        className="min-w-0 space-y-3.5 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec5`}
            className="text-[17px] font-medium text-[#111111]"
          >
            5. 최소 기능 제품 (MVP) 범위 분리
          </h3>
          {sectionStatusBadge(4)}
        </div>
        <p className="text-base leading-relaxed text-[#595959]">
          모든 기능을 한 번에 만들기보다, 핵심 가설을 빠르게 검증할 필수 기능과
          추후 확장 기능을 명확히 구분하세요.
        </p>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-3.5">
            <label
              htmlFor={`${baseId}-mvp-must`}
              className="block text-[14px] font-medium text-[#1a4be0]"
            >
              꼭 구현할 핵심 기능 (Must-Have MVP)
            </label>
            <textarea
              id={`${baseId}-mvp-must`}
              rows={4}
              maxLength={MAX_DRAFT_TEXT_LENGTH}
              value={state.draft.mvpMustHave}
              onChange={(e) => handleTextChange('mvpMustHave', e.target.value)}
              placeholder={templateMeta.placeholders.mvpMustHave}
              className={inputBaseClass}
            />
          </div>

          <div className="min-w-0 rounded-[10px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
            <label
              htmlFor={`${baseId}-mvp-later`}
              className="block text-[14px] font-medium text-[#111111]"
            >
              추후 확장 기능 (Later / v2)
            </label>
            <textarea
              id={`${baseId}-mvp-later`}
              rows={4}
              maxLength={MAX_DRAFT_TEXT_LENGTH}
              value={state.draft.mvpLater}
              onChange={(e) => handleTextChange('mvpLater', e.target.value)}
              placeholder={templateMeta.placeholders.mvpLater}
              className={inputBaseClass}
            />
          </div>
        </div>
      </section>

      {/* Section 6: 수행 일정·역할 요약 */}
      <section
        aria-labelledby={`${baseId}-sec6`}
        className="min-w-0 space-y-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id={`${baseId}-sec6`}
            className="text-[17px] font-medium text-[#111111]"
          >
            6. 수행 일정·역할 요약
          </h3>
          {sectionStatusBadge(5)}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-schedule`}
            className="block text-[14px] font-medium text-[#111111]"
          >
            주차별·단계별 계획 메모
          </label>
          <textarea
            id={`${baseId}-schedule`}
            rows={3}
            maxLength={MAX_DRAFT_TEXT_LENGTH}
            value={state.draft.scheduleRoles}
            onChange={(e) => handleTextChange('scheduleRoles', e.target.value)}
            placeholder={templateMeta.placeholders.scheduleRoles}
            className={inputBaseClass}
          />
        </div>
      </section>

      {/* Structured Report & Markdown Preview */}
      <details className="group min-w-0 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-medium text-[#111111] [&::-webkit-details-marker]:hidden">
          <span>보고서 미리보기 (Markdown · A4 인쇄 요약)</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[#595959] transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="mt-3 space-y-3 border-t border-[rgba(17,17,17,0.12)] pt-3">
          <p className="text-[14px] leading-relaxed text-[#595959]">
            상단의 <strong className="font-medium text-[#111111]">A4 인쇄</strong>를
            누르면 현재 작성 제목·SDGs·완료도·적합성 점수·핵심 요약이 인쇄용
            활동지에 자동 반영됩니다. 전체 본문은 아래 Markdown으로 복사하거나{' '}
            <code>.md</code> 파일로 저장할 수 있습니다.
          </p>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3.5 font-mono text-[13px] leading-relaxed text-[#111111]">
            {markdownOutput}
          </pre>
        </div>
      </details>
    </section>
  );
}
