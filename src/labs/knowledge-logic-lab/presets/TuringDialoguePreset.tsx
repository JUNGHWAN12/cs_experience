import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CLUE_TAGS,
  KNOWLEDGE_LOGIC_LAB_ID,
  KNOWLEDGE_LOGIC_LAB_TITLE,
  PRESET_LABELS,
  TURING_DIALOGUE_CASES,
  TURING_OFFLINE_NOTICE,
  computeTuringScore,
  getClueTagLabel,
  getTuringCase,
  parseTuringDialogueParams,
  type ClueTagId,
  type TuringCaseJudgment,
  type TuringChoice,
  type TuringDialogueCase,
  type TuringDialogueParams,
  type TuringScoreSummary,
} from '../engine';

interface ScopedTuringState {
  scopeKey: string;
  params: TuringDialogueParams;
  judgments: Readonly<Record<number, TuringCaseJudgment>>;
}

const EMPTY_JUDGMENT: TuringCaseJudgment = {
  choice: null,
  tags: [],
  revealed: false,
};

function createInitialState(
  scopeKey: string,
  rawInitial: unknown,
): ScopedTuringState {
  return {
    scopeKey,
    params: parseTuringDialogueParams(rawInitial),
    judgments: {},
  };
}

function toParamsRecord(params: TuringDialogueParams): Record<string, unknown> {
  return {
    caseIndex: params.caseIndex,
  };
}

function formatChoiceLabel(choice: TuringChoice | null): string {
  if (choice === 'A') {
    return '참여자 A가 사람';
  }
  if (choice === 'B') {
    return '참여자 B가 사람';
  }
  if (choice === 'undecided') {
    return '판단 유보';
  }
  return '미선택';
}

function buildSummary(args: {
  activeCase: TuringDialogueCase;
  judgment: TuringCaseJudgment;
  score: TuringScoreSummary;
  currentStep: number;
  seed: number;
}): LabExperimentSummary {
  const { activeCase, judgment, score, currentStep, seed } = args;
  const revealedTurns = Math.min(currentStep + 1, activeCase.turns.length);
  const verdictText = !judgment.revealed
    ? '정답 미확인'
    : judgment.choice === 'undecided'
      ? `판단 유보 (실제 사람: ${activeCase.humanLabel})`
      : judgment.choice === activeCase.humanLabel
        ? `정답 (실제 사람: ${activeCase.humanLabel})`
        : `오답 (실제 사람: ${activeCase.humanLabel})`;

  return {
    labTitle: KNOWLEDGE_LOGIC_LAB_TITLE,
    presetLabel: PRESET_LABELS['turing-dialogue'],
    seed,
    params: [
      { label: '현재 사례', value: activeCase.title },
      { label: '평가 초점', value: activeCase.focus },
      { label: '실행 환경', value: TURING_OFFLINE_NOTICE },
    ],
    metrics: [
      {
        label: '공개된 대화 턴',
        value: `${revealedTurns} / ${activeCase.turns.length}턴`,
      },
      { label: '내 판별 선택', value: formatChoiceLabel(judgment.choice) },
      { label: '현재 사례 결과', value: verdictText },
      {
        label: '선택 근거 태그',
        value:
          judgment.tags.length > 0
            ? judgment.tags.map(getClueTagLabel).join(', ')
            : '없음',
      },
      {
        label: '누적 점수 (정답 / 판별 완료 / 전체)',
        value: `${score.correctCount} / ${score.revealedCount} / ${score.totalCases}${score.accuracyPercent !== null ? ` (${score.accuracyPercent}%)` : ''}`,
      },
    ],
    observationNote: judgment.revealed
      ? activeCase.explanation
      : `${activeCase.title}: 참여자 A와 B의 응답을 비교해 사람이라고 판단되는 쪽을 선택하세요.`,
    reproduceUrl: '',
  };
}

export default function TuringDialoguePreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const activePreset =
    presetId === 'turing-dialogue' ? 'turing-dialogue' : 'turing-dialogue';
  const scopeKey = `${activePreset}:${resetSignal}`;

  const [state, setState] = useState<ScopedTuringState>(() =>
    createInitialState(scopeKey, initialParams),
  );

  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) =>
      prev.scopeKey === scopeKey
        ? prev
        : createInitialState(scopeKey, nextInitial),
    );
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;
  const { params, judgments } = state;

  const activeCase = useMemo(
    () => getTuringCase(params.caseIndex),
    [params.caseIndex],
  );
  const currentJudgment = judgments[activeCase.index] ?? EMPTY_JUDGMENT;
  const score = useMemo(() => computeTuringScore(judgments), [judgments]);

  const player = useStepPlayer(activeCase.turns.length, 1300);
  const resetPlayer = player.reset;

  const playbackResetKey = `${scopeKey}:${params.caseIndex}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const visibleTurnCount = Math.min(
    player.currentStep + 1,
    activeCase.turns.length,
  );
  const visibleTurns = activeCase.turns.slice(0, visibleTurnCount);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `턴 ${player.currentStep + 1} / ${player.totalSteps}`,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    }),
    [
      player.currentStep,
      player.totalSteps,
      player.isPlaying,
      player.speedMs,
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [stepPlayback, scopeKey, resetSignal, isSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Strictly decoupled from player.currentStep
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), seed);
  }, [params, seed, scopeKey, resetSignal, isSynced]);

  // Always re-emits summary on resetSignal even at step 0
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary({
        activeCase,
        judgment: currentJudgment,
        score,
        currentStep: player.currentStep,
        seed,
      }),
    );
  }, [
    activeCase,
    currentJudgment,
    score,
    player.currentStep,
    seed,
    scopeKey,
    resetSignal,
    isSynced,
  ]);

  const handleSelectCase = (nextIndex: number) => {
    setState((prev) => ({
      ...prev,
      params: { caseIndex: nextIndex },
    }));
  };

  const handleSelectChoice = (choice: TuringChoice) => {
    setState((prev) => {
      const idx = prev.params.caseIndex;
      const existing = prev.judgments[idx] ?? EMPTY_JUDGMENT;
      if (existing.revealed) {
        return prev;
      }
      return {
        ...prev,
        judgments: {
          ...prev.judgments,
          [idx]: { ...existing, choice },
        },
      };
    });
  };

  const handleToggleTag = (tagId: ClueTagId) => {
    setState((prev) => {
      const idx = prev.params.caseIndex;
      const existing = prev.judgments[idx] ?? EMPTY_JUDGMENT;
      const hasTag = existing.tags.includes(tagId);
      const nextTags = hasTag
        ? existing.tags.filter((t) => t !== tagId)
        : [...existing.tags, tagId];
      return {
        ...prev,
        judgments: {
          ...prev.judgments,
          [idx]: { ...existing, tags: nextTags },
        },
      };
    });
  };

  const handleRevealAnswer = () => {
    setState((prev) => {
      const idx = prev.params.caseIndex;
      const existing = prev.judgments[idx] ?? EMPTY_JUDGMENT;
      if (!existing.choice) {
        return prev;
      }
      return {
        ...prev,
        judgments: {
          ...prev.judgments,
          [idx]: { ...existing, revealed: true },
        },
      };
    });
    player.onSeek(activeCase.turns.length - 1);
  };

  const handleRetryCase = () => {
    setState((prev) => {
      const next = { ...prev.judgments };
      delete next[prev.params.caseIndex];
      return { ...prev, judgments: next };
    });
  };

  const handleResetAllJudgments = () => {
    setState((prev) => ({ ...prev, judgments: {} }));
  };

  const headingSize = presentationMode ? 'text-xl' : 'text-lg';
  const bodyTextSize = presentationMode ? 'text-[17px]' : 'text-base';

  return (
    <section
      data-lab-id={KNOWLEDGE_LOGIC_LAB_ID}
      data-preset-id={activePreset}
      className="space-y-5 text-[#111111]"
    >
      {/* Server-less Guardrail Notice & Score Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-4">
        <div className="min-w-0 space-y-1">
          <span className="inline-block rounded-full border border-[#1a4be0] bg-[#ffffff] px-3 py-1 text-[13px] font-bold text-[#1a4be0]">
            {TURING_OFFLINE_NOTICE}
          </span>
          <p className="text-base leading-relaxed text-[#111111]">
            모든 대화 로그는 브라우저 안에 내장되어 있습니다. 참여자 A와 B 중
            한쪽은 사람, 다른 쪽은 규칙 기반 패턴 매칭 봇입니다(사례마다 위치가
            달라집니다).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            aria-label="누적 튜링 테스트 점수"
            className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 py-2 text-right tabular-nums"
          >
            <p className="text-[13px] font-semibold text-[#595959]">
              정답 / 판별 완료 / 전체
            </p>
            <p className="text-base font-bold text-[#111111]">
              {score.correctCount} / {score.revealedCount} / {score.totalCases}
              {score.accuracyPercent !== null && (
                <span className="ml-1.5 text-[13px] font-semibold text-[#1a4be0]">
                  ({score.accuracyPercent}%)
                </span>
              )}
            </p>
          </div>
          {score.revealedCount > 0 && (
            <button
              type="button"
              onClick={handleResetAllJudgments}
              className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2 text-[13px] font-semibold text-[#111111] hover:bg-[#f4f4f4]"
            >
              전체 기록 초기화
            </button>
          )}
        </div>
      </div>

      {/* Case Selector */}
      <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
        <p className="mb-2 text-[13px] font-semibold text-[#595959]">
          블라인드 대화 사례 선택 (총 {TURING_DIALOGUE_CASES.length}개)
        </p>
        <div
          role="group"
          aria-label="튜링 테스트 사례 선택"
          className="flex flex-wrap gap-2"
        >
          {TURING_DIALOGUE_CASES.map((item) => {
            const selected = item.index === activeCase.index;
            const entry = judgments[item.index];
            let statusText = '미판별';
            if (entry?.revealed) {
              if (entry.choice === 'undecided') {
                statusText = '유보';
              } else if (entry.choice === item.humanLabel) {
                statusText = '정답';
              } else {
                statusText = '오답';
              }
            }
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleSelectCase(item.index)}
                className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3.5 py-2 text-sm font-semibold tabular-nums ${
                  selected
                    ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                    : entry?.revealed
                      ? 'bg-[#dbe5ff] text-[#111111] hover:bg-[#e9edf7]'
                      : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                }`}
              >
                사례 {item.index + 1} · {statusText}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Dialogue Case */}
      <div className="space-y-4 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(17,17,17,0.12)] pb-3">
          <div className="min-w-0 space-y-1">
            <h3 className={`${headingSize} font-bold text-[#111111]`}>
              {activeCase.title}
            </h3>
            <p className="text-sm text-[#595959]">
              관찰 포인트: {activeCase.focus} · 주제: {activeCase.promptSummary}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#f4f4f4] px-3 py-1 text-[13px] font-semibold tabular-nums text-[#111111]">
              공개 턴 {visibleTurnCount} / {activeCase.turns.length}
            </span>
            {visibleTurnCount < activeCase.turns.length && (
              <>
                <button
                  type="button"
                  onClick={() => player.onStepDelta(1)}
                  className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-2 text-[13px] font-semibold text-[#111111] hover:bg-[#e9edf7]"
                >
                  다음 턴 보기
                </button>
                <button
                  type="button"
                  onClick={() => player.onSeek(activeCase.turns.length - 1)}
                  className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#dbe5ff] px-3 py-2 text-[13px] font-semibold text-[#111111] hover:bg-[#e9edf7]"
                >
                  전체 대화 한 번에 보기
                </button>
              </>
            )}
          </div>
        </div>

        {/* Progressive Turns */}
        <ol className="space-y-4" aria-label="대화 턴 목록">
          {visibleTurns.map((turn) => (
              <li key={turn.turnNumber} className="space-y-2.5">
                <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-4 py-3">
                  <p className="text-[13px] font-bold tabular-nums text-[#595959]">
                    질문자 · 턴 {turn.turnNumber}
                  </p>
                  <p className={`${bodyTextSize} mt-1 font-medium text-[#111111]`}>
                    {turn.interrogator}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(['A', 'B'] as const).map((label) => {
                    const isHuman = activeCase.humanLabel === label;
                    const response =
                      label === 'A' ? turn.responseA : turn.responseB;
                    const showClue =
                      currentJudgment.revealed && turn.clue?.target === label;
                    return (
                      <div
                        key={label}
                        className={`min-w-0 rounded-lg p-3.5 ${
                          currentJudgment.revealed
                            ? isHuman
                              ? 'border border-[#1a4be0] bg-[#e9edf7]'
                              : 'border border-dashed border-[#111111] bg-[#ffffff]'
                            : 'border border-[rgba(17,17,17,0.12)] bg-[#ffffff]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-[#111111]">
                            참여자 {label}
                          </span>
                          {currentJudgment.revealed && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${
                                isHuman
                                  ? 'bg-[#1a4be0] text-[#ffffff]'
                                  : 'border border-dashed border-[#111111] bg-[#f4f4f4] text-[#111111]'
                              }`}
                            >
                              {isHuman ? '사람 (Human)' : '규칙 기반 봇'}
                            </span>
                          )}
                        </div>
                        <p
                          className={`${bodyTextSize} mt-1.5 leading-relaxed text-[#111111]`}
                        >
                          {response}
                        </p>
                        {showClue && turn.clue && (
                          <div className="mt-2.5 rounded-md border border-[#1a4be0] bg-[#dbe5ff] px-3 py-2 text-[13px] text-[#111111]">
                            <span className="font-bold">
                              단서 [{getClueTagLabel(turn.clue.tag)}]:{' '}
                            </span>
                            {turn.clue.note}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
          ))}
        </ol>
      </div>

      {/* Judging & Evidence Tags */}
      <div className="space-y-4 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-[#595959]">
            1. 어느 참여자가 사람인가요? (어느 턴에서든 판별 가능)
          </p>
          <div
            role="group"
            aria-label="사람 참여자 판별 선택"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: 'A', label: 'A가 사람' },
                { id: 'B', label: 'B가 사람' },
                { id: 'undecided', label: '판단 유보' },
              ] as const
            ).map((opt) => {
              const selected = currentJudgment.choice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={currentJudgment.revealed}
                  aria-pressed={selected}
                  onClick={() => handleSelectChoice(opt.id)}
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-4 py-2 text-sm font-semibold ${
                    selected
                      ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                  } ${currentJudgment.revealed ? 'opacity-75' : ''}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-[#595959]">
            2. 판단 근거 태그 선택 (복수 선택 가능)
          </p>
          <div
            role="group"
            aria-label="판단 근거 태그"
            className="flex flex-wrap gap-2"
          >
            {CLUE_TAGS.map((tag) => {
              const selected = currentJudgment.tags.includes(tag.id);
              const isRecommended =
                currentJudgment.revealed &&
                activeCase.recommendedTags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleToggleTag(tag.id)}
                  className={`min-h-[44px] rounded-full border border-[rgba(17,17,17,0.12)] px-3.5 py-1.5 text-[13px] font-medium ${
                    selected
                      ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                  }`}
                >
                  {selected ? '✓ ' : '+ '}
                  {tag.label}
                  {isRecommended ? ' ★' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!currentJudgment.revealed ? (
            <button
              type="button"
              disabled={currentJudgment.choice === null}
              onClick={handleRevealAnswer}
              className={`min-h-[44px] rounded-lg px-5 py-2 text-sm font-bold ${
                currentJudgment.choice !== null
                  ? 'bg-[#1a4be0] text-[#ffffff] hover:bg-[#111111]'
                  : 'cursor-not-allowed border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#595959]'
              }`}
            >
              정답 및 단서 확인
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRetryCase}
                className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-4 py-2 text-sm font-semibold text-[#111111] hover:bg-[#e9edf7]"
              >
                이 사례 다시 풀기
              </button>
              {activeCase.index < TURING_DIALOGUE_CASES.length - 1 && (
                <button
                  type="button"
                  onClick={() => handleSelectCase(activeCase.index + 1)}
                  className="min-h-[44px] rounded-lg bg-[#1a4be0] px-4 py-2 text-sm font-bold text-[#ffffff]"
                >
                  다음 사례 (사례 {activeCase.index + 2}) →
                </button>
              )}
            </>
          )}
        </div>

        {currentJudgment.revealed && (
          <div
            aria-live="polite"
            className="space-y-2.5 rounded-xl border border-[#1a4be0] bg-[#e9edf7] p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-[13px] font-bold ${
                  currentJudgment.choice === activeCase.humanLabel
                    ? 'bg-[#1a4be0] text-[#ffffff]'
                    : 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                }`}
              >
                {currentJudgment.choice === 'undecided'
                  ? '판단 유보'
                  : currentJudgment.choice === activeCase.humanLabel
                    ? '정답입니다'
                    : '오답입니다'}
              </span>
              <span className="text-sm font-bold text-[#111111]">
                사람: 참여자 {activeCase.humanLabel} · 규칙 기반 봇: 참여자{' '}
                {activeCase.botLabel}
              </span>
            </div>
            <p className={`${bodyTextSize} leading-relaxed text-[#111111]`}>
              {activeCase.explanation}
            </p>
            <p className="text-sm text-[#595959]">
              <strong className="text-[#111111]">봇의 응답 규칙:</strong>{' '}
              {activeCase.botStrategy}
            </p>
            <p className="text-sm text-[#595959]">
              <strong className="text-[#111111]">핵심 단서 태그:</strong>{' '}
              {activeCase.recommendedTags.map(getClueTagLabel).join(', ')}
            </p>
          </div>
        )}
      </div>

      {/* Reflection Panel: Meaning & Limits of the Turing Test */}
      <details className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-base font-bold text-[#111111] hover:bg-[#f4f4f4]">
          <span>
            생각해 보기 · 튜링 테스트의 의의와 한계 (존 설의 중국어 방)
          </span>
          <span className="text-[13px] font-medium text-[#595959]">
            펼치기 / 접기
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-[rgba(17,17,17,0.12)] p-4 md:grid-cols-3">
          <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
            <h4 className="text-sm font-bold text-[#111111]">
              튜링 테스트의 의의 (1950)
            </h4>
            <p className="mt-1.5 text-base leading-relaxed text-[#111111]">
              앨런 튜링은 “기계가 생각할 수 있는가?”라는 모호한 질문 대신,
              대화만으로 질문자가 사람과 기계를 구별할 수 있는지 살펴보는
              조작적·행동주의적 평가 기준(모방 게임)을 제안했습니다.
            </p>
          </div>
          <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
            <h4 className="text-sm font-bold text-[#111111]">
              존 설의 중국어 방 사고실험 (1980)
            </h4>
            <p className="mt-1.5 text-base leading-relaxed text-[#111111]">
              중국어를 모르는 사람이 완벽한 규칙서만 보고 기호를 조합해 자연스런
              답을 건네도 의미를 이해한 것은 아닙니다. 형식적 기호 모방(구문론)과
              진정한 이해(의미론)를 구분해야 한다는 반론입니다.
            </p>
          </div>
          <div className="rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
            <h4 className="text-sm font-bold text-[#111111]">
              모방 vs 이해, 현대 AI 평가
            </h4>
            <p className="mt-1.5 text-base leading-relaxed text-[#111111]">
              겉으로 유창하게 답하더라도 상식·사실성·논리 추론·책임감이 보장되지
              않을 수 있습니다. 따라서 현대 인공지능은 대화 모방뿐 아니라
              추론·사실 검증·안전성·윤리 기준을 함께 평가합니다.
            </p>
          </div>
        </div>
      </details>
    </section>
  );
}
