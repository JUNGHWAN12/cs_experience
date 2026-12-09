import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ETHICS_SECURITY_SCENARIOS,
  LAB_ID,
  LAB_TITLE,
  PRESET_LABELS,
  SECURITY_DEFENSE_OPTIONS,
  evaluateScenarioProgress,
  evaluateThreatMatching,
  parseEthicsCasesParams,
  type ChoiceStance,
  type EthicsCasesParams,
  type EthicsScenarioId,
} from '../engine';

const SCENARIO_SOURCE_LABEL =
  '가상 교육용 시나리오 (수업 토론 · 의사결정 체험용)';
const MAX_RATIONALE_LENGTH = 400;

interface ScopedCasesState {
  scopeKey: string;
  resetSignal: number;
  params: EthicsCasesParams;
  selectionsByScenario: Partial<Record<EthicsScenarioId, Record<string, string>>>;
  threatAnswers: Record<string, string>;
  rationale: string;
}

function toDurableParamsRecord(
  params: EthicsCasesParams,
): Record<string, unknown> {
  return {
    scenarioId: params.scenarioId,
  };
}

function getStanceBadge(stance: ChoiceStance): {
  label: string;
  className: string;
} {
  if (stance === 'balanced') {
    return {
      label: '균형 · 권장 대응',
      className: 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]',
    };
  }
  if (stance === 'tradeoff') {
    return {
      label: '절충 · 트레이드오프',
      className: 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]',
    };
  }
  return {
    label: '고위험 · 재검토 필요',
    className: 'border-[#111111] bg-[#f4f4f4] text-[#111111]',
  };
}

export default function EthicsSecurityCasesPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const scopeKey = presetId;

  const [state, setState] = useState<ScopedCasesState>(() => ({
    scopeKey,
    resetSignal,
    params: parseEthicsCasesParams(initialParams),
    selectionsByScenario: {},
    threatAnswers: {},
    rationale: '',
  }));

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Post-render ref synchronization ONLY
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Re-hydrate on resetSignal or presetId change (supports clean reset & Back/Forward)
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey !== scopeKey || prev.resetSignal !== resetSignal) {
        return {
          scopeKey,
          resetSignal,
          params: parseEthicsCasesParams(nextInitial),
          selectionsByScenario: {},
          threatAnswers: {},
          rationale: '',
        };
      }
      return prev;
    });
  }, [scopeKey, resetSignal]);

  const isSynced =
    state.scopeKey === scopeKey && state.resetSignal === resetSignal;

  // Always emit null playback on mount, synced resetSignal, and unmount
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

  const { params, selectionsByScenario, threatAnswers, rationale } = state;

  // Decoupled durable URL emission: ONLY scenarioId (never rationale, choices, or matching)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toDurableParamsRecord(params), seed);
  }, [isSynced, scopeKey, resetSignal, params, seed]);

  const activeSelections = useMemo(
    () => selectionsByScenario[params.scenarioId] ?? {},
    [selectionsByScenario, params.scenarioId],
  );

  const progress = useMemo(
    () => evaluateScenarioProgress(params.scenarioId, activeSelections),
    [params.scenarioId, activeSelections],
  );

  const threatEval = useMemo(
    () => evaluateThreatMatching(threatAnswers),
    [threatAnswers],
  );

  const summary = useMemo<LabExperimentSummary>(() => {
    const choiceBriefs = progress.selectedStageEntries
      .map((entry) =>
        entry.choice
          ? `${entry.stage.stepNumber}단계: ${entry.choice.label}`
          : `${entry.stage.stepNumber}단계: 미선택`,
      )
      .join(' / ');

    const trimmedRationale = rationale.trim();
    const rationaleSnippet =
      trimmedRationale.length > 0
        ? ` | 나의 판단 근거: ${trimmedRationale}`
        : '';

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['ethics-security-cases'],
      seed,
      params: [
        { label: '선택 시나리오', value: progress.scenario.title },
        { label: '영역 구분', value: progress.scenario.categoryLabel },
      ],
      metrics: [
        {
          label: '의사결정 진행률',
          value: `${progress.completedStages} / ${progress.totalStages}단계`,
        },
        {
          label: '선택 성향 요약',
          value: `균형 ${progress.balancedCount} · 절충 ${progress.tradeoffCount} · 고위험 ${progress.riskyCount}`,
        },
        {
          label: '고려한 핵심 가치 · 단계',
          value:
            progress.collectedTags.length > 0
              ? progress.collectedTags.join(', ')
              : '선택 전',
        },
        {
          label: '보안 위협-기술 매칭',
          value: `${threatEval.correctCount} / ${threatEval.totalCount} 일치 (응답 ${threatEval.answeredCount}건)`,
        },
      ],
      observationNote: `[${progress.scenario.title}] ${choiceBriefs}${rationaleSnippet}`,
      reproduceUrl: '',
    };
  }, [progress, threatEval, rationale, seed]);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const handleSelectScenario = useCallback((scenarioId: EthicsScenarioId) => {
    setState((prev) => {
      if (prev.params.scenarioId === scenarioId) {
        return prev;
      }
      return {
        ...prev,
        params: { scenarioId },
      };
    });
  }, []);

  const handleSelectChoice = useCallback(
    (scenarioId: EthicsScenarioId, stageId: string, choiceId: string) => {
      setState((prev) => {
        const currentMap = prev.selectionsByScenario[scenarioId] ?? {};
        if (currentMap[stageId] === choiceId) {
          return prev;
        }
        return {
          ...prev,
          selectionsByScenario: {
            ...prev.selectionsByScenario,
            [scenarioId]: {
              ...currentMap,
              [stageId]: choiceId,
            },
          },
        };
      });
    },
    [],
  );

  const handleClearScenarioChoices = useCallback(
    (scenarioId: EthicsScenarioId) => {
      setState((prev) => {
        const nextMap = { ...prev.selectionsByScenario };
        delete nextMap[scenarioId];
        return {
          ...prev,
          selectionsByScenario: nextMap,
        };
      });
    },
    [],
  );

  const handleSelectThreatDefense = useCallback(
    (threatId: string, defenseId: string) => {
      setState((prev) => {
        const next = { ...prev.threatAnswers };
        if (defenseId === '') {
          delete next[threatId];
        } else {
          next[threatId] = defenseId;
        }
        return {
          ...prev,
          threatAnswers: next,
        };
      });
    },
    [],
  );

  const handleResetThreatMatching = useCallback(() => {
    setState((prev) => ({
      ...prev,
      threatAnswers: {},
    }));
  }, []);

  const handleRationaleChange = useCallback((nextText: string) => {
    setState((prev) => ({
      ...prev,
      rationale: nextText.slice(0, MAX_RATIONALE_LENGTH),
    }));
  }, []);

  const bodyClass = presentationMode
    ? 'text-lg leading-relaxed text-[var(--p-muted)] break-words'
    : 'text-base leading-relaxed text-[var(--p-muted)] break-words';
  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const { scenario } = progress;

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="AI 윤리 딜레마 및 보안 위협 진단 시나리오 랩"
      className="space-y-5"
    >
      {/* Top Scenario Selector */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#ffffff] px-3 py-1 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{SCENARIO_SOURCE_LABEL}</span>
          </span>
          <span className="tabular-nums text-[13px] font-medium text-[var(--p-muted)]">
            4개 핵심 시나리오 · 단계별 3지선다
          </span>
        </div>

        <div
          role="group"
          aria-label="시나리오 선택"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {ETHICS_SECURITY_SCENARIOS.map((item) => {
            const active = item.id === params.scenarioId;
            const answeredCount = Object.keys(
              selectionsByScenario[item.id] ?? {},
            ).length;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectScenario(item.id)}
                className={[
                  'flex min-h-[44px] flex-col items-start justify-between gap-1 rounded-[var(--r-btn)] border px-3.5 py-2.5 text-left transition-colors',
                  active
                    ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                ].join(' ')}
              >
                <span
                  className={[
                    'text-[13px] font-medium',
                    active ? 'text-[#dbe5ff]' : 'text-[#1a4be0]',
                  ].join(' ')}
                >
                  {item.categoryLabel}
                </span>
                <span className="text-[14px] font-medium">
                  {item.shortTitle}
                </span>
                <span
                  className={[
                    'tabular-nums text-[13px]',
                    active ? 'text-[#ffffff]' : 'text-[var(--p-muted)]',
                  ].join(' ')}
                >
                  {answeredCount} / {item.stages.length}단계 완료
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scenario Context Header */}
      <article className="space-y-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#1a4be0] bg-[#e9edf7] px-2.5 py-0.5 text-[13px] font-medium text-[#1a4be0]">
              {scenario.categoryLabel}
            </span>
            <h2 className={headingClass}>{scenario.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => handleClearScenarioChoices(scenario.id)}
            disabled={progress.completedStages === 0}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[#e9edf7] disabled:cursor-not-allowed disabled:opacity-50"
          >
            이 시나리오 선택 초기화
          </button>
        </div>
        <p className={bodyClass}>{scenario.context}</p>
      </article>

      {/* Progressive Decision Stages */}
      <div className="space-y-4">
        {progress.selectedStageEntries.map(({ stage, choice: selectedChoice }) => (
          <article
            key={stage.id}
            className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={headingClass}>{stage.title}</h3>
              <span className="rounded-full border border-[var(--p-line)] bg-[var(--p-surface)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--p-muted)]">
                {selectedChoice ? '선택 완료' : '선택 대기'}
              </span>
            </div>
            <p className={bodyClass}>{stage.prompt}</p>

            <div
              role="group"
              aria-label={`${stage.title} 선택지`}
              className="grid grid-cols-1 gap-2.5 lg:grid-cols-3"
            >
              {stage.choices.map((option) => {
                const isSelected = selectedChoice?.id === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      handleSelectChoice(scenario.id, stage.id, option.id)
                    }
                    className={[
                      'flex min-h-[44px] flex-col items-start justify-between gap-2 rounded-[var(--r-sm)] border p-3.5 text-left transition-colors',
                      isSelected
                        ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#f4f4f4]',
                    ].join(' ')}
                  >
                    <div className="space-y-1">
                      <span className="block text-[14px] font-medium text-[#111111]">
                        {option.id.toUpperCase()}. {option.label}
                      </span>
                      <span className="block text-[13px] leading-snug text-[#595959]">
                        {option.detail}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {option.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[var(--p-line)] bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium text-[#1a4be0]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedChoice ? (
              <div className="space-y-1.5 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={[
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[13px] font-medium',
                      getStanceBadge(selectedChoice.stance).className,
                    ].join(' ')}
                  >
                    {getStanceBadge(selectedChoice.stance).label}
                  </span>
                  <span className="text-[14px] font-medium text-[#111111]">
                    선택 {selectedChoice.id.toUpperCase()} 결과 분석
                  </span>
                </div>
                <p className="text-base leading-relaxed text-[#111111] break-words">
                  {selectedChoice.consequence}
                </p>
                <p className="text-[14px] leading-relaxed text-[#595959] break-words">
                  <strong>트레이드오프:</strong> {selectedChoice.tradeoff}
                </p>
              </div>
            ) : null}
          </article>
        ))}
      </div>

      {/* Stakeholder Impact Comparison Table + Synthesis */}
      <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>이해관계자 영향 비교 및 종합 점검</h2>
          <span className="tabular-nums text-[13px] font-medium text-[#1a4be0]">
            진행 {progress.completedStages} / {progress.totalStages}단계
          </span>
        </div>

        <aside className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3.5">
          <p className="text-base leading-relaxed text-[#111111] break-words">
            {progress.synthesisNote}
          </p>
          {progress.collectedTags.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-medium text-[var(--p-muted)]">
                반영된 핵심 가치 · 단계:
              </span>
              {progress.collectedTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[#1a4be0] bg-[#dbe5ff] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]"
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </aside>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[var(--p-muted)]">
                <th scope="col" className="w-36 px-3 py-2.5 font-medium">
                  이해관계자
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  초기 상황 핵심 쟁점
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  {progress.completedStages > 0
                    ? '최근 선택에 따른 예상 영향'
                    : '선택 후 예상 영향 (선택 대기)'}
                </th>
              </tr>
            </thead>
            <tbody>
              {progress.stakeholderRows.map((row) => (
                <tr key={row.groupLabel} className="border-b border-[var(--p-line)]">
                  <th
                    scope="row"
                    className="px-3 py-2.5 align-top font-medium text-[var(--p-ink)]"
                  >
                    {row.groupLabel}
                  </th>
                  <td className="px-3 py-2.5 align-top text-[var(--p-muted)]">
                    {row.summary}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--p-ink)]">
                    {row.latestDetail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {/* Interactive Threat <-> Defense Technology Matching */}
      <article className="space-y-3.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={headingClass}>
              보안 위협 ↔ 보안 기술 대응 매칭 점검
            </h2>
            <p className="mt-0.5 text-[14px] text-[var(--p-muted)]">
              5가지 대표 보안 위협에 가장 핵심이 되는 방어 기술을 연결하고 즉시
              피드백을 확인해 보세요.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums rounded-full border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-medium text-[#111111]">
              일치 {threatEval.correctCount} / {threatEval.totalCount} (응답{' '}
              {threatEval.answeredCount}건)
            </span>
            <button
              type="button"
              onClick={handleResetThreatMatching}
              disabled={threatEval.answeredCount === 0}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[13px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[#e9edf7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              매칭 초기화
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {threatEval.items.map((item) => (
            <div
              key={item.threat.id}
              className={[
                'space-y-2 rounded-[var(--r-sm)] border p-3.5',
                item.status === 'correct'
                  ? 'border-[#1a4be0] bg-[#e9edf7]'
                  : item.status === 'review'
                    ? 'border-[#111111] bg-[#f4f4f4]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)]',
              ].join(' ')}
            >
              <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-medium text-[var(--p-ink)]">
                      {item.threat.label}
                    </span>
                    {item.status === 'correct' ? (
                      <span className="rounded-full bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-medium text-[#ffffff]">
                        핵심 대응 일치
                      </span>
                    ) : item.status === 'review' ? (
                      <span className="rounded-full border border-[#111111] bg-[#ffffff] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]">
                        다시 점검
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[14px] text-[var(--p-muted)] break-words">
                    {item.threat.description}
                  </p>
                </div>

                <label className="flex shrink-0 flex-col gap-1 md:w-64">
                  <span className="text-[13px] font-medium text-[var(--p-ink)]">
                    대응 보안 기술
                  </span>
                  <select
                    aria-label={`${item.threat.label} 대응 보안 기술`}
                    value={item.selectedDefenseId ?? ''}
                    onChange={(event) =>
                      handleSelectThreatDefense(
                        item.threat.id,
                        event.target.value,
                      )
                    }
                    className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 text-[14px] text-[#111111]"
                  >
                    <option value="">-- 보안 기술 선택 --</option>
                    {SECURITY_DEFENSE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {item.status !== 'unanswered' ? (
                <p className="border-t border-[var(--p-line)] pt-2 text-[14px] leading-relaxed text-[#111111] break-words">
                  {item.feedback}
                </p>
              ) : null}
            </div>
          ))}
        </div>

        <details className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 py-1">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-[14px] font-medium text-[var(--p-ink)]">
            6대 핵심 보안 기술 역할 요약 보기 (암호화 포함)
          </summary>
          <ul className="space-y-1.5 border-t border-[var(--p-line)] py-3 text-[14px] text-[var(--p-muted)]">
            {SECURITY_DEFENSE_OPTIONS.map((opt) => (
              <li key={opt.id} className="break-words">
                <strong className="text-[var(--p-ink)]">{opt.label}:</strong>{' '}
                {opt.roleSummary}
              </li>
            ))}
          </ul>
        </details>
      </article>

      {/* Student Rationale Memo (local state only; feeds summary / print-sheet, NEVER URL) */}
      <article className="space-y-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <label
          htmlFor="ethics-rationale-memo"
          className="flex flex-wrap items-center justify-between gap-2 text-[15px] font-medium text-[var(--p-ink)]"
        >
          <span>나의 윤리 · 보안 판단 근거 메모 (활동지 인쇄 연동)</span>
          <span className="tabular-nums text-[13px] font-normal text-[var(--p-muted)]">
            {rationale.length} / {MAX_RATIONALE_LENGTH}자
          </span>
        </label>
        <p className="text-[14px] text-[var(--p-muted)]">
          작성한 메모는 공유 URL에 포함되지 않으며, 현재 기기의 실험 요약과
          인쇄용 탐구 활동지에만 반영됩니다.
        </p>
        <textarea
          id="ethics-rationale-memo"
          aria-label="윤리 및 보안 판단 근거 메모"
          rows={3}
          maxLength={MAX_RATIONALE_LENGTH}
          value={rationale}
          onChange={(event) => handleRationaleChange(event.target.value)}
          placeholder="예: 스쿨존 감속과 제3자 감사로 사전 예방을 강화하고, 트레이드오프인 운행 시간 증가는 배차 조정으로 보완해야 한다고 판단했습니다."
          className="min-h-[96px] w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-3 text-base leading-relaxed text-[#111111] placeholder:text-[#595959]"
        />
      </article>
    </section>
  );
}
