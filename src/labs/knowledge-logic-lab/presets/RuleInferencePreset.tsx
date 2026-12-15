import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  CONNECTIVE_LABEL,
  CONNECTIVE_SYMBOL,
  DEFAULT_BUILDER_CONFIG,
  KNOWLEDGE_BASES,
  KNOWLEDGE_LOGIC_LAB_ID,
  KNOWLEDGE_LOGIC_LAB_TITLE,
  KNOWLEDGE_REPRESENTATIONS,
  LOGIC_FORMULA_PRESETS,
  MAX_INFERENCE_STEPS,
  PRESET_LABELS,
  buildTwoVarAst,
  compareFormulaEquivalence,
  evaluateTruthTable,
  formatLogicAst,
  formatRuleExpression,
  getActiveRules,
  getClassificationLabel,
  getFactLabel,
  getKnowledgeBase,
  getLogicFormulaPreset,
  parseRuleInferenceParams,
  runBackwardChaining,
  runForwardChaining,
  type BackwardChainingResult,
  type BackwardStep,
  type BinaryConnective,
  type BuilderConfig,
  type EquivalenceResult,
  type FactDefinition,
  type ForwardChainingResult,
  type ForwardStep,
  type InferenceDirection,
  type InferenceRule,
  type KnowledgeBase,
  type KnowledgeBaseId,
  type ProofTreeNode,
  type RuleInferenceParams,
  type RuleInferenceSubView,
  type TruthTableResult,
} from '../engine';

const FACT_W = 144;
const FACT_H = 38;
const RULE_W = 48;
const RULE_H = 26;

const EQUIVALENCE_CANDIDATES: readonly {
  readonly id: string;
  readonly label: string;
  readonly expression: string;
}[] = [
  { id: 'imp', label: '원 명제 (P → Q)', expression: 'P → Q' },
  { id: 'contrapositive', label: '대우 (¬Q → ¬P)', expression: '¬Q → ¬P' },
  { id: 'converse', label: '역 (Q → P)', expression: 'Q → P' },
  { id: 'inverse', label: '이 (¬P → ¬Q)', expression: '¬P → ¬Q' },
  { id: 'or-equiv', label: '¬P ∨ Q', expression: '¬P ∨ Q' },
  { id: 'dm-left', label: '¬(P ∧ Q)', expression: '¬(P ∧ Q)' },
  { id: 'dm-right', label: '¬P ∨ ¬Q', expression: '¬P ∨ ¬Q' },
  { id: 'dm2-left', label: '¬(P ∨ Q)', expression: '¬(P ∨ Q)' },
  { id: 'dm2-right', label: '¬P ∧ ¬Q', expression: '¬P ∧ ¬Q' },
];

const CONNECTIVE_OPTIONS: readonly BinaryConnective[] = [
  'and',
  'or',
  'imp',
  'iff',
];

interface ScopedRuleState {
  scopeKey: string;
  params: RuleInferenceParams;
  initialFacts: readonly string[];
  includeCycleRule: boolean;
  useBuilder: boolean;
  builder: BuilderConfig;
  showEquivalence: boolean;
  compareExprId: string;
}

function createInitialState(
  scopeKey: string,
  rawInitial: unknown,
): ScopedRuleState {
  const params = parseRuleInferenceParams(rawInitial);
  const kb = getKnowledgeBase(params.kbId);
  return {
    scopeKey,
    params,
    initialFacts: [...kb.defaultInitialFacts],
    includeCycleRule: false,
    useBuilder: false,
    builder: { ...DEFAULT_BUILDER_CONFIG },
    showEquivalence: false,
    compareExprId: 'contrapositive',
  };
}

function toParamsRecord(params: RuleInferenceParams): Record<string, unknown> {
  return {
    direction: params.direction,
    kbId: params.kbId,
    goal: params.goal,
    subView: params.subView,
    formulaId: params.formulaId,
  };
}

function getFactAnchor(
  fact: FactDefinition,
  targetX: number,
  targetY: number,
): { x: number; y: number } {
  const cx = fact.x + FACT_W / 2;
  const cy = fact.y + FACT_H / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
    return { x: dx >= 0 ? fact.x + FACT_W : fact.x, y: cy };
  }
  return { x: cx, y: dy >= 0 ? fact.y + FACT_H : fact.y };
}

function getRuleAnchor(
  rule: InferenceRule,
  targetX: number,
  targetY: number,
): { x: number; y: number } {
  const dx = targetX - rule.rx;
  const dy = targetY - rule.ry;
  if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
    return { x: dx >= 0 ? rule.rx + RULE_W / 2 : rule.rx - RULE_W / 2, y: rule.ry };
  }
  return { x: rule.rx, y: dy >= 0 ? rule.ry + RULE_H / 2 : rule.ry - RULE_H / 2 };
}

function buildCurvePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend: number,
): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  if (bend === 0) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * bend;
  const ny = (dx / len) * bend;
  return `M ${x1} ${y1} Q ${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${x2} ${y2}`;
}

function getForwardHaltLabel(
  reason: ForwardChainingResult['haltedReason'],
): string {
  if (reason === 'goal-reached') {
    return '목표 도달 종료';
  }
  if (reason === 'max-steps') {
    return `단계 상한 중단 (${MAX_INFERENCE_STEPS})`;
  }
  return '고정점 종료 (더 이상 새 사실 없음)';
}

function getBackwardHaltLabel(
  reason: BackwardChainingResult['haltedReason'],
): string {
  if (reason === 'proved') {
    return '목표 증명 성공';
  }
  if (reason === 'cycle-blocked') {
    return '순환 차단 후 증명 실패';
  }
  if (reason === 'max-steps') {
    return `단계 상한 중단 (${MAX_INFERENCE_STEPS})`;
  }
  return '증명 실패 (사실 부족)';
}

function getBackwardStatusBadge(
  status: BackwardStep['status'],
): { label: string; className: string } {
  if (status === 'proven') {
    return {
      label: '증명 완료',
      className: 'bg-[#1a4be0] text-[#ffffff] border border-[#1a4be0]',
    };
  }
  if (status === 'fact-match') {
    return {
      label: '사실 일치',
      className: 'bg-[#dbe5ff] text-[#111111] border border-[#1a4be0]',
    };
  }
  if (status === 'proving') {
    return {
      label: '하위 목표 탐색',
      className: 'bg-[#e9edf7] text-[#111111] border border-[#1a4be0]',
    };
  }
  if (status === 'cycle-blocked') {
    return {
      label: '순환 차단',
      className:
        'bg-[#ffffff] text-[#111111] border border-dashed border-[#111111]',
    };
  }
  if (status === 'limit-reached') {
    return {
      label: '단계 상한',
      className:
        'bg-[#ffffff] text-[#111111] border border-dashed border-[#111111]',
    };
  }
  return {
    label: '실패',
    className:
      'bg-[#f4f4f4] text-[#595959] border border-dashed border-[#595959]',
  };
}

function ProofTreeBranch({
  node,
  kb,
  depth = 0,
}: {
  node: ProofTreeNode;
  kb: KnowledgeBase;
  depth?: number;
}) {
  const badge = getBackwardStatusBadge(node.status);
  return (
    <li className={depth > 0 ? 'mt-2 border-l border-[rgba(17,17,17,0.12)] pl-3' : ''}>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2">
        <span className="text-sm font-semibold text-[#111111]">
          {getFactLabel(kb, node.goal)}
        </span>
        {node.ruleId && (
          <span className="rounded bg-[#f4f4f4] px-2 py-0.5 text-[13px] font-medium tabular-nums text-[#595959]">
            규칙 {node.ruleId}
          </span>
        )}
        <span
          className={`rounded-full px-2.5 py-0.5 text-[13px] font-medium ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>
      {node.children.length > 0 && (
        <ul className="mt-1">
          {node.children.map((child) => (
            <ProofTreeBranch
              key={child.id}
              node={child}
              kb={kb}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function buildSummary(args: {
  params: RuleInferenceParams;
  kb: KnowledgeBase;
  seed: number;
  initialFacts: readonly string[];
  includeCycleRule: boolean;
  forwardResult: ForwardChainingResult;
  backwardResult: BackwardChainingResult;
  currentStep: number;
  useBuilder: boolean;
  truthTable: TruthTableResult;
  equivalence: EquivalenceResult | null;
  showEquivalence: boolean;
}): LabExperimentSummary {
  const {
    params,
    kb,
    seed,
    initialFacts,
    includeCycleRule,
    forwardResult,
    backwardResult,
    currentStep,
    useBuilder,
    truthTable,
    equivalence,
    showEquivalence,
  } = args;

  if (params.subView === 'logic') {
    const preset = getLogicFormulaPreset(params.formulaId);
    const classLabel = getClassificationLabel(truthTable.classification);
    const equivMetric =
      showEquivalence && equivalence
        ? equivalence.isEquivalent
          ? `동치 (${equivalence.rows.length}/${equivalence.rows.length}행 일치)`
          : `비동치 (${equivalence.mismatchCount}행 불일치)`
        : '꺼짐';

    return {
      labTitle: KNOWLEDGE_LOGIC_LAB_TITLE,
      presetLabel: PRESET_LABELS['rule-inference'],
      seed,
      params: [
        { label: '보기 모드', value: '명제 논리 진리표' },
        {
          label: '논리식 출처',
          value: useBuilder ? '2변수 직접 조합기' : preset.label,
        },
        { label: '활성 논리식', value: truthTable.formula },
        { label: '동치 비교 표시', value: showEquivalence ? '켜짐' : '꺼짐' },
      ],
      metrics: [
        {
          label: '변수 / 행 수',
          value: `${truthTable.variables.length}변수 · ${truthTable.rows.length}행`,
        },
        { label: '명제 분류', value: classLabel },
        {
          label: '참(T) / 거짓(F) 행',
          value: `T ${truthTable.trueCount}행 / F ${truthTable.falseCount}행`,
        },
        { label: '중간 부분식 열 수', value: `${truthTable.columns.length}열` },
        { label: '동치 검증 결과', value: equivMetric },
      ],
      observationNote: `${truthTable.formula}은(는) ${truthTable.rows.length}개 진리값 조합 중 ${truthTable.trueCount}개가 참이므로 ${classLabel}입니다.`,
      reproduceUrl: '',
    };
  }

  const goalLabel =
    params.goal.length > 0
      ? getFactLabel(kb, params.goal)
      : '목표 없음 (전체 도출)';

  if (params.direction === 'forward') {
    const clampedIdx = Math.min(
      currentStep,
      Math.max(0, forwardResult.steps.length - 1),
    );
    const step = forwardResult.steps[clampedIdx];
    const cycleLabel =
      kb.id === 'cycle-demo'
        ? '내장 순환 (C1→C2→C3)'
        : includeCycleRule && kb.optionalCycleRule
          ? `추가됨 (${kb.optionalCycleRule.id})`
          : '없음';

    return {
      labTitle: KNOWLEDGE_LOGIC_LAB_TITLE,
      presetLabel: PRESET_LABELS['rule-inference'],
      seed,
      params: [
        { label: '보기 모드', value: '규칙 기반 추론' },
        { label: '지식 베이스', value: kb.shortTitle },
        { label: '추론 방향', value: '전방향 추론 (Forward)' },
        { label: '목표 사실', value: goalLabel },
        { label: '순환 규칙', value: cycleLabel },
      ],
      metrics: [
        { label: '초기 사실 수', value: `${initialFacts.length}개` },
        {
          label: '도출된 사실 수',
          value: `${forwardResult.derivedFacts.length}개`,
        },
        {
          label: '최종 작업 기억 크기',
          value: `${forwardResult.finalWorkingMemory.length}개`,
        },
        {
          label: '발화 규칙 수',
          value: `${forwardResult.firedRuleIds.length}회`,
        },
        {
          label: '중복·순환 생략 규칙',
          value:
            forwardResult.skippedCycleRuleIds.length > 0
              ? forwardResult.skippedCycleRuleIds.join(', ')
              : '없음',
        },
        {
          label: '종료 상태',
          value: getForwardHaltLabel(forwardResult.haltedReason),
        },
        {
          label: '진행 단계',
          value: `${clampedIdx + 1} / ${forwardResult.steps.length}${step ? ` (${step.code})` : ''}`,
        },
      ],
      observationNote: step?.description,
      reproduceUrl: '',
    };
  }

  const clampedIdx = Math.min(
    currentStep,
    Math.max(0, backwardResult.steps.length - 1),
  );
  const step = backwardResult.steps[clampedIdx];
  const cycleLabel =
    kb.id === 'cycle-demo'
      ? '내장 순환 (C1→C2→C3)'
      : includeCycleRule && kb.optionalCycleRule
        ? `추가됨 (${kb.optionalCycleRule.id})`
        : '없음';

  return {
    labTitle: KNOWLEDGE_LOGIC_LAB_TITLE,
    presetLabel: PRESET_LABELS['rule-inference'],
    seed,
    params: [
      { label: '보기 모드', value: '규칙 기반 추론' },
      { label: '지식 베이스', value: kb.shortTitle },
      { label: '추론 방향', value: '후방향 추론 (Backward)' },
      { label: '목표 사실', value: getFactLabel(kb, backwardResult.goal) },
      { label: '순환 규칙', value: cycleLabel },
    ],
    metrics: [
      { label: '초기 사실 수', value: `${initialFacts.length}개` },
      {
        label: '목표 증명 결과',
        value: backwardResult.proved ? '참 (증명 성공)' : '미증명 (실패)',
      },
      {
        label: '순환 탐지 (visited)',
        value: backwardResult.cycleDetected
          ? `차단됨 (${backwardResult.cycleBlockedGoals.map((g) => getFactLabel(kb, g)).join(', ')})`
          : '없음',
      },
      {
        label: '증명에 사용된 규칙',
        value:
          backwardResult.usedRuleIds.length > 0
            ? backwardResult.usedRuleIds.join(', ')
            : '없음',
      },
      {
        label: '종료 상태',
        value: getBackwardHaltLabel(backwardResult.haltedReason),
      },
      {
        label: '진행 단계',
        value: `${clampedIdx + 1} / ${backwardResult.steps.length}${step ? ` (${step.code})` : ''}`,
      },
    ],
    observationNote: step?.description,
    reproduceUrl: '',
  };
}

export default function RuleInferencePreset({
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
    presetId === 'rule-inference' ? 'rule-inference' : 'rule-inference';
  const scopeKey = `${activePreset}:${resetSignal}`;
  const goalSelectId = useId();
  const compareSelectId = useId();
  const arrowMarkerId = useId().replace(/:/g, '');

  const [state, setState] = useState<ScopedRuleState>(() =>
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
  const {
    params,
    initialFacts,
    includeCycleRule,
    useBuilder,
    builder,
    showEquivalence,
    compareExprId,
  } = state;

  const kb = useMemo(() => getKnowledgeBase(params.kbId), [params.kbId]);
  const activeRules = useMemo(
    () => getActiveRules(kb, includeCycleRule),
    [kb, includeCycleRule],
  );

  const labelOf = useMemo(
    () => (factId: string) => getFactLabel(kb, factId),
    [kb],
  );

  const forwardResult = useMemo(
    () =>
      runForwardChaining(
        activeRules,
        initialFacts,
        params.goal.length > 0 ? params.goal : null,
        labelOf,
        MAX_INFERENCE_STEPS,
      ),
    [activeRules, initialFacts, params.goal, labelOf],
  );

  const effectiveBackwardGoal =
    params.goal.length > 0 && kb.goalOptions.includes(params.goal)
      ? params.goal
      : kb.defaultGoal;

  const backwardResult = useMemo(
    () =>
      runBackwardChaining(
        activeRules,
        initialFacts,
        effectiveBackwardGoal,
        labelOf,
        MAX_INFERENCE_STEPS,
      ),
    [activeRules, initialFacts, effectiveBackwardGoal, labelOf],
  );

  const totalInferenceSteps =
    params.direction === 'forward'
      ? forwardResult.steps.length
      : backwardResult.steps.length;

  const player = useStepPlayer(
    params.subView === 'inference' ? totalInferenceSteps : 0,
    800,
  );
  const resetPlayer = player.reset;

  const factsSig = initialFacts.join(',');
  const playbackResetKey = `${scopeKey}:${params.subView}:${params.kbId}:${params.direction}:${params.goal}:${includeCycleRule}:${factsSig}`;

  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const activeForwardStep: ForwardStep | undefined =
    forwardResult.steps[
      Math.min(player.currentStep, Math.max(0, forwardResult.steps.length - 1))
    ];
  const activeBackwardStep: BackwardStep | undefined =
    backwardResult.steps[
      Math.min(player.currentStep, Math.max(0, backwardResult.steps.length - 1))
    ];

  // Logic sub-view calculations
  const activeFormulaPreset = useMemo(
    () => getLogicFormulaPreset(params.formulaId),
    [params.formulaId],
  );
  const builderAst = useMemo(() => buildTwoVarAst(builder), [builder]);
  const truthTable = useMemo<TruthTableResult>(() => {
    if (useBuilder) {
      return evaluateTruthTable(builderAst, ['P', 'Q']);
    }
    return evaluateTruthTable(activeFormulaPreset.expression);
  }, [useBuilder, builderAst, activeFormulaPreset.expression]);

  const equivalence = useMemo<EquivalenceResult | null>(() => {
    if (!showEquivalence) {
      return null;
    }
    if (!useBuilder && activeFormulaPreset.equivalencePair) {
      return compareFormulaEquivalence(
        activeFormulaPreset.equivalencePair.left,
        activeFormulaPreset.equivalencePair.right,
      );
    }
    const target =
      EQUIVALENCE_CANDIDATES.find((item) => item.id === compareExprId) ??
      EQUIVALENCE_CANDIDATES[0];
    return compareFormulaEquivalence(
      useBuilder ? builderAst : activeFormulaPreset.expression,
      target.expression,
    );
  }, [
    showEquivalence,
    useBuilder,
    activeFormulaPreset,
    compareExprId,
    builderAst,
  ]);

  const stepPlayback = useMemo<StepPlaybackState | null>(() => {
    if (params.subView !== 'inference') {
      return null;
    }
    const stepCode =
      params.direction === 'forward'
        ? activeForwardStep?.code
        : activeBackwardStep?.code;
    return {
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: stepCode
        ? `${player.currentStep + 1} / ${player.totalSteps} · ${stepCode}`
        : `${player.currentStep + 1} / ${player.totalSteps}`,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    };
  }, [
    params.subView,
    params.direction,
    activeForwardStep,
    activeBackwardStep,
    player.currentStep,
    player.totalSteps,
    player.isPlaying,
    player.speedMs,
    player.onPlayPause,
    player.onStepDelta,
    player.onSeek,
    player.onSpeedChange,
  ]);

  // Re-emit playback on resetSignal (including null in logic sub-view!)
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

  // URL params strictly decoupled from player.currentStep
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), seed);
  }, [params, seed, scopeKey, resetSignal, isSynced]);

  // Re-emit summary on resetSignal even at step 0
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(
      buildSummary({
        params,
        kb,
        seed,
        initialFacts,
        includeCycleRule,
        forwardResult,
        backwardResult,
        currentStep: player.currentStep,
        useBuilder,
        truthTable,
        equivalence,
        showEquivalence,
      }),
    );
  }, [
    params,
    kb,
    seed,
    initialFacts,
    includeCycleRule,
    forwardResult,
    backwardResult,
    player.currentStep,
    useBuilder,
    truthTable,
    equivalence,
    showEquivalence,
    scopeKey,
    resetSignal,
    isSynced,
  ]);

  // Derived SVG highlight sets for active step
  const graphState = useMemo(() => {
    const initialSet = new Set(initialFacts);
    const derivedSet = new Set<string>();
    const activeFactSet = new Set<string>();
    const stackSet = new Set<string>();
    const failedSet = new Set<string>();
    const cycleBlockedSet = new Set<string>();
    const firedRuleSet = new Set<string>();
    const activeRuleId =
      params.direction === 'forward'
        ? activeForwardStep?.firedRule?.id ?? null
        : activeBackwardStep?.matchedRule?.id ?? null;
    const skippedRuleSet = new Set<string>();

    if (params.direction === 'forward' && activeForwardStep) {
      for (const f of activeForwardStep.workingMemory) {
        if (!initialSet.has(f)) {
          derivedSet.add(f);
        }
      }
      if (activeForwardStep.newlyAddedFact) {
        activeFactSet.add(activeForwardStep.newlyAddedFact);
      }
      for (let i = 0; i <= player.currentStep; i += 1) {
        const s = forwardResult.steps[i];
        if (s?.firedRule) {
          firedRuleSet.add(s.firedRule.id);
        }
      }
      for (const rId of activeForwardStep.skippedCycleRuleIds) {
        skippedRuleSet.add(rId);
      }
    } else if (params.direction === 'backward' && activeBackwardStep) {
      for (const f of activeBackwardStep.provenFacts) {
        if (!initialSet.has(f)) {
          derivedSet.add(f);
        }
      }
      for (const f of activeBackwardStep.goalStack) {
        stackSet.add(f);
      }
      for (const f of activeBackwardStep.failedGoals) {
        failedSet.add(f);
      }
      for (const f of activeBackwardStep.cycleBlockedGoals) {
        cycleBlockedSet.add(f);
      }
      activeFactSet.add(activeBackwardStep.currentGoal);
      for (let i = 0; i <= player.currentStep; i += 1) {
        const s = backwardResult.steps[i];
        if (s?.matchedRule && s.status === 'proven') {
          firedRuleSet.add(s.matchedRule.id);
        }
      }
    }

    return {
      initialSet,
      derivedSet,
      activeFactSet,
      stackSet,
      failedSet,
      cycleBlockedSet,
      firedRuleSet,
      activeRuleId,
      skippedRuleSet,
    };
  }, [
    initialFacts,
    params.direction,
    activeForwardStep,
    activeBackwardStep,
    player.currentStep,
    forwardResult.steps,
    backwardResult.steps,
  ]);

  const factById = useMemo(() => {
    const map = new Map<string, FactDefinition>();
    for (const fact of kb.facts) {
      map.set(fact.id, fact);
    }
    return map;
  }, [kb.facts]);

  // Handlers (all pure setState updaters)
  const handleSubViewChange = (nextView: RuleInferenceSubView) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, subView: nextView },
    }));
  };

  const handleKbChange = (nextKbId: KnowledgeBaseId) => {
    const nextKb = getKnowledgeBase(nextKbId);
    setState((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        kbId: nextKbId,
        goal: nextKb.defaultGoal,
      },
      initialFacts: [...nextKb.defaultInitialFacts],
      includeCycleRule: false,
    }));
  };

  const handleDirectionChange = (nextDir: InferenceDirection) => {
    setState((prev) => {
      const currentKb = getKnowledgeBase(prev.params.kbId);
      const nextGoal =
        nextDir === 'backward' && prev.params.goal === ''
          ? currentKb.defaultGoal
          : prev.params.goal;
      return {
        ...prev,
        params: {
          ...prev.params,
          direction: nextDir,
          goal: nextGoal,
        },
      };
    });
  };

  const handleGoalChange = (nextGoal: string) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, goal: nextGoal },
    }));
  };

  const handleToggleFact = (factId: string) => {
    setState((prev) => {
      const exists = prev.initialFacts.includes(factId);
      const nextFacts = exists
        ? prev.initialFacts.filter((id) => id !== factId)
        : [...prev.initialFacts, factId];
      return { ...prev, initialFacts: nextFacts };
    });
  };

  const handleRestoreFacts = () => {
    setState((prev) => {
      const currentKb = getKnowledgeBase(prev.params.kbId);
      return { ...prev, initialFacts: [...currentKb.defaultInitialFacts] };
    });
  };

  const handleApplyCycleQuickCase = (
    nextFacts: readonly string[],
    nextDir: InferenceDirection,
    nextGoal: string,
  ) => {
    setState((prev) => ({
      ...prev,
      initialFacts: [...nextFacts],
      params: {
        ...prev.params,
        direction: nextDir,
        goal: nextGoal,
      },
    }));
  };

  const initialCandidateFacts = useMemo(
    () => kb.facts.filter((fact) => fact.tier === 'initial'),
    [kb.facts],
  );

  const headingSize = presentationMode ? 'text-xl' : 'text-lg';
  const bodyTextSize = presentationMode ? 'text-[17px]' : 'text-base';

  return (
    <section
      data-lab-id={KNOWLEDGE_LOGIC_LAB_ID}
      data-preset-id={activePreset}
      className="space-y-5 text-[#111111]"
    >
      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3 sm:p-4">
        <div
          role="group"
          aria-label="세부 실험 보기 전환"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={params.subView === 'inference'}
            onClick={() => handleSubViewChange('inference')}
            className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-4 py-2 text-sm font-semibold transition-colors ${
              params.subView === 'inference'
                ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
            }`}
          >
            규칙 기반 추론 (전방향 · 후방향)
          </button>
          <button
            type="button"
            aria-pressed={params.subView === 'logic'}
            onClick={() => handleSubViewChange('logic')}
            className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-4 py-2 text-sm font-semibold transition-colors ${
              params.subView === 'logic'
                ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
            }`}
          >
            명제 논리 진리표 · 동치 검증
          </button>
        </div>
        <span className="rounded-full border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium tabular-nums text-[#595959]">
          {params.subView === 'inference'
            ? `안전 가드: 최대 ${MAX_INFERENCE_STEPS}단계 · visited 순환 차단`
            : '안전 AST 평가기 · 진리표 최대 8행'}
        </span>
      </div>

      {params.subView === 'inference' ? (
        <div className="space-y-5">
          {/* Controls Panel */}
          <div className="space-y-4 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* KB selector */}
              <div className="min-w-0 space-y-2 lg:col-span-2">
                <p className="text-[13px] font-semibold text-[#595959]">
                  1. 지식 베이스 선택
                </p>
                <div
                  role="group"
                  aria-label="지식 베이스 선택"
                  className="flex flex-wrap gap-2"
                >
                  {KNOWLEDGE_BASES.map((item) => {
                    const selected = item.id === params.kbId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleKbChange(item.id)}
                        className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3.5 py-2 text-sm font-semibold transition-colors ${
                          selected
                            ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                            : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                        }`}
                      >
                        {item.shortTitle}
                      </button>
                    );
                  })}
                </div>
                <p className={`${bodyTextSize} leading-relaxed text-[#595959]`}>
                  {kb.summary}
                </p>
              </div>

              {/* Direction & Goal */}
              <div className="min-w-0 space-y-3">
                <div className="space-y-1.5">
                  <p className="text-[13px] font-semibold text-[#595959]">
                    2. 추론 방향
                  </p>
                  <div
                    role="group"
                    aria-label="추론 방향 선택"
                    className="flex flex-wrap gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={params.direction === 'forward'}
                      onClick={() => handleDirectionChange('forward')}
                      className={`min-h-[44px] flex-1 rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-semibold ${
                        params.direction === 'forward'
                          ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                          : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                      }`}
                    >
                      전방향 (사실→결론)
                    </button>
                    <button
                      type="button"
                      aria-pressed={params.direction === 'backward'}
                      onClick={() => handleDirectionChange('backward')}
                      className={`min-h-[44px] flex-1 rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-semibold ${
                        params.direction === 'backward'
                          ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                          : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                      }`}
                    >
                      후방향 (목표→사실)
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={goalSelectId}
                    className="block text-[13px] font-semibold text-[#595959]"
                  >
                    3. 목표 사실 (Goal)
                  </label>
                  <select
                    id={goalSelectId}
                    value={
                      params.direction === 'backward'
                        ? effectiveBackwardGoal
                        : params.goal
                    }
                    onChange={(event) => handleGoalChange(event.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#111111]"
                  >
                    {params.direction === 'forward' && (
                      <option value="">목표 없음 (고정점까지 전체 도출)</option>
                    )}
                    {kb.goalOptions.map((goalId) => (
                      <option key={goalId} value={goalId}>
                        {getFactLabel(kb, goalId)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Initial facts group */}
            <div className="space-y-2 border-t border-[rgba(17,17,17,0.12)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#595959]">
                  4. 초기 사실 토글 (선택됨:{' '}
                  <span className="tabular-nums text-[#111111]">
                    {initialFacts.length}
                  </span>
                  /{initialCandidateFacts.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {kb.optionalCycleRule && (
                    <button
                      type="button"
                      aria-pressed={includeCycleRule}
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          includeCycleRule: !prev.includeCycleRule,
                        }))
                      }
                      className={`min-h-[44px] rounded-lg border border-dashed border-[#111111] px-3 py-1.5 text-[13px] font-semibold ${
                        includeCycleRule
                          ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                          : 'bg-[#ffffff] text-[#111111] hover:bg-[#f4f4f4]'
                      }`}
                    >
                      순환 규칙 {kb.optionalCycleRule.id}{' '}
                      {includeCycleRule ? '포함됨' : '추가 테스트'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRestoreFacts}
                    className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1.5 text-[13px] font-medium text-[#111111] hover:bg-[#e9edf7]"
                  >
                    기본 사실 복원
                  </button>
                </div>
              </div>

              <div
                role="group"
                aria-label="초기 사실 선택"
                className="flex flex-wrap gap-2"
              >
                {initialCandidateFacts.map((fact) => {
                  const active = initialFacts.includes(fact.id);
                  return (
                    <button
                      key={fact.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleFact(fact.id)}
                      className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3.5 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                          : 'bg-[#f4f4f4] text-[#595959] hover:bg-[#e9edf7] hover:text-[#111111]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {fact.label}
                    </button>
                  );
                })}
              </div>

              {kb.id === 'cycle-demo' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[13px] font-semibold text-[#595959]">
                    빠른 실험:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyCycleQuickCase(['fact_a'], 'forward', 'fact_d')
                    }
                    className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1.5 text-[13px] font-medium text-[#111111] hover:bg-[#e9edf7]"
                  >
                    전방향 고정점 (A만 참)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyCycleQuickCase(
                        ['fact_e'],
                        'backward',
                        'fact_d',
                      )
                    }
                    className="min-h-[44px] rounded-lg border border-dashed border-[#111111] bg-[#ffffff] px-3 py-1.5 text-[13px] font-medium text-[#111111] hover:bg-[#e9edf7]"
                  >
                    후방향 순환 차단 (A 제외 · D 증명)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyCycleQuickCase(
                        ['fact_a', 'fact_e'],
                        'backward',
                        'fact_d',
                      )
                    }
                    className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1.5 text-[13px] font-medium text-[#111111] hover:bg-[#e9edf7]"
                  >
                    D 증명 성공 (A·E 모두 참)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Active Step Status Banner */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] p-4"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#1a4be0] px-2.5 py-0.5 text-[13px] font-semibold tabular-nums text-[#ffffff]">
                  단계 {player.currentStep + 1} / {totalInferenceSteps}
                </span>
                {params.direction === 'forward' ? (
                  <span className="rounded-md border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-2.5 py-0.5 text-[13px] font-semibold text-[#111111]">
                    {getForwardHaltLabel(forwardResult.haltedReason)}
                  </span>
                ) : (
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-[13px] font-semibold ${
                      backwardResult.cycleDetected
                        ? 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                        : 'border border-[rgba(17,17,17,0.12)] bg-[#ffffff] text-[#111111]'
                    }`}
                  >
                    {getBackwardHaltLabel(backwardResult.haltedReason)}
                  </span>
                )}
              </div>
              <p className={`${bodyTextSize} font-medium leading-relaxed text-[#111111]`}>
                {params.direction === 'forward'
                  ? activeForwardStep?.description
                  : activeBackwardStep?.description}
              </p>
            </div>
          </div>

          {/* Inference Graph SVG */}
          <div className="space-y-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={`${headingSize} font-bold text-[#111111]`}>
                추론 그래프 (사실 → 규칙 → 도출 결론)
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded border border-[#111111] bg-[#f4f4f4]" />
                  초기 사실
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded border border-[#1a4be0] bg-[#dbe5ff]" />
                  도출 · 증명
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded bg-[#1a4be0]" />
                  현재 단계
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded border border-dashed border-[#111111] bg-[#ffffff]" />
                  순환 차단 · 생략
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                role="img"
                aria-label={`${kb.title} ${params.direction === 'forward' ? '전방향' : '후방향'} 추론 그래프, 현재 ${player.currentStep + 1}단계`}
                viewBox={`0 0 ${kb.svgWidth} ${kb.svgHeight}`}
                className="block h-auto w-full min-w-[660px]"
              >
                <defs>
                  {(
                    [
                      ['muted', '#8a8a8a'],
                      ['blue', '#1a4be0'],
                      ['ink', '#111111'],
                    ] as const
                  ).map(([key, color]) => (
                    <marker
                      key={key}
                      id={`${arrowMarkerId}-${key}`}
                      viewBox="0 0 8 8"
                      refX="7"
                      refY="4"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 7 4 L 0 7 z" fill={color} />
                    </marker>
                  ))}
                </defs>

                {/* Column guide backdrop labels */}
                {kb.id !== 'cycle-demo' && (
                  <g>
                    <text
                      x={18}
                      y={12}
                      fontSize={13}
                      fontWeight={600}
                      fill="#595959"
                    >
                      초기 사실
                    </text>
                    <text
                      x={300}
                      y={12}
                      fontSize={13}
                      fontWeight={600}
                      fill="#595959"
                    >
                      중간 사실
                    </text>
                    <text
                      x={598}
                      y={12}
                      fontSize={13}
                      fontWeight={600}
                      fill="#595959"
                    >
                      최종 결론
                    </text>
                  </g>
                )}

                {/* Rule edges */}
                {activeRules.map((rule) => {
                  const isActiveRule = graphState.activeRuleId === rule.id;
                  const isFired = graphState.firedRuleSet.has(rule.id);
                  const isSkipped = graphState.skippedRuleSet.has(rule.id);
                  const strokeColor =
                    isActiveRule || isFired
                      ? '#1a4be0'
                      : isSkipped || rule.isCycleRule
                        ? '#111111'
                        : '#8a8a8a';
                  const markerId =
                    isActiveRule || isFired
                      ? `url(#${arrowMarkerId}-blue)`
                      : isSkipped || rule.isCycleRule
                        ? `url(#${arrowMarkerId}-ink)`
                        : `url(#${arrowMarkerId}-muted)`;
                  const strokeW = isActiveRule ? 2.5 : isFired ? 2 : 1.4;
                  const dash =
                    rule.isCycleRule || isSkipped ? '6 4' : undefined;
                  const bend =
                    rule.isCycleRule && kb.id !== 'cycle-demo'
                      ? -16
                      : rule.id === 'C3'
                        ? 14
                        : 0;

                  const conclFact = factById.get(rule.conclusion);
                  const conclStart = conclFact
                    ? getRuleAnchor(
                        rule,
                        conclFact.x + FACT_W / 2,
                        conclFact.y + FACT_H / 2,
                      )
                    : null;
                  const conclEnd = conclFact
                    ? getFactAnchor(conclFact, rule.rx, rule.ry)
                    : null;

                  return (
                    <g key={`edges-${rule.id}`}>
                      {rule.conditions.map((condId) => {
                        const condFact = factById.get(condId);
                        if (!condFact) {
                          return null;
                        }
                        const start = getFactAnchor(
                          condFact,
                          rule.rx,
                          rule.ry,
                        );
                        const end = getRuleAnchor(
                          rule,
                          condFact.x + FACT_W / 2,
                          condFact.y + FACT_H / 2,
                        );
                        return (
                          <path
                            key={`${rule.id}-in-${condId}`}
                            d={buildCurvePath(
                              start.x,
                              start.y,
                              end.x,
                              end.y,
                              bend,
                            )}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={strokeW}
                            strokeDasharray={dash}
                          />
                        );
                      })}
                      {conclStart && conclEnd && (
                        <path
                          d={buildCurvePath(
                            conclStart.x,
                            conclStart.y,
                            conclEnd.x,
                            conclEnd.y,
                            bend,
                          )}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeW}
                          strokeDasharray={dash}
                          markerEnd={markerId}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Rule pill nodes */}
                {activeRules.map((rule) => {
                  const isActiveRule = graphState.activeRuleId === rule.id;
                  const isFired = graphState.firedRuleSet.has(rule.id);
                  const isSkipped = graphState.skippedRuleSet.has(rule.id);
                  const fill = isActiveRule
                    ? '#1a4be0'
                    : isFired
                      ? '#dbe5ff'
                      : '#ffffff';
                  const stroke =
                    isActiveRule || isFired
                      ? '#1a4be0'
                      : isSkipped || rule.isCycleRule
                        ? '#111111'
                        : '#8a8a8a';
                  const textFill = isActiveRule ? '#ffffff' : '#111111';
                  const dash =
                    rule.isCycleRule || isSkipped ? '4 3' : undefined;

                  return (
                    <g key={`rule-${rule.id}`}>
                      <rect
                        x={rule.rx - RULE_W / 2}
                        y={rule.ry - RULE_H / 2}
                        width={RULE_W}
                        height={RULE_H}
                        rx={13}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isActiveRule ? 2.2 : 1.5}
                        strokeDasharray={dash}
                      />
                      <text
                        x={rule.rx}
                        y={rule.ry + 4.5}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={700}
                        fill={textFill}
                      >
                        {rule.id}
                      </text>
                    </g>
                  );
                })}

                {/* Fact nodes */}
                {kb.facts.map((fact) => {
                  const isInitial = graphState.initialSet.has(fact.id);
                  const isDerived = graphState.derivedSet.has(fact.id);
                  const isActive = graphState.activeFactSet.has(fact.id);
                  const isInStack = graphState.stackSet.has(fact.id);
                  const isCycleBlocked = graphState.cycleBlockedSet.has(
                    fact.id,
                  );
                  const isFailed =
                    graphState.failedSet.has(fact.id) &&
                    !isDerived &&
                    !isInitial;
                  const isGoal =
                    (params.direction === 'backward'
                      ? effectiveBackwardGoal
                      : params.goal) === fact.id;

                  let fill = '#ffffff';
                  let stroke = 'rgba(17,17,17,0.12)';
                  let strokeWidth = 1.5;
                  let strokeDasharray: string | undefined;
                  let textColor = '#595959';

                  if (isInitial) {
                    fill = '#f4f4f4';
                    stroke = '#111111';
                    strokeWidth = 1.8;
                    textColor = '#111111';
                  }
                  if (isDerived) {
                    fill = '#dbe5ff';
                    stroke = '#1a4be0';
                    strokeWidth = 2;
                    textColor = '#111111';
                  }
                  if (isInStack && !isDerived && !isInitial) {
                    fill = '#e9edf7';
                    stroke = '#1a4be0';
                    strokeWidth = 1.8;
                    textColor = '#111111';
                  }
                  if (isFailed) {
                    fill = '#f4f4f4';
                    stroke = '#595959';
                    strokeDasharray = '5 3';
                    textColor = '#595959';
                  }
                  if (isCycleBlocked) {
                    fill = '#ffffff';
                    stroke = '#111111';
                    strokeWidth = 2.2;
                    strokeDasharray = '5 3';
                    textColor = '#111111';
                  }
                  if (isActive && !isCycleBlocked && !isFailed) {
                    fill = '#1a4be0';
                    stroke = '#1a4be0';
                    strokeWidth = 2.4;
                    textColor = '#ffffff';
                  }

                  return (
                    <g key={`fact-${fact.id}`}>
                      {isGoal && (
                        <rect
                          x={fact.x - 4}
                          y={fact.y - 4}
                          width={FACT_W + 8}
                          height={FACT_H + 8}
                          rx={10}
                          fill="none"
                          stroke="#1a4be0"
                          strokeWidth={1.6}
                          strokeDasharray="3 3"
                        />
                      )}
                      <rect
                        x={fact.x}
                        y={fact.y}
                        width={FACT_W}
                        height={FACT_H}
                        rx={7}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeDasharray={strokeDasharray}
                      />
                      <text
                        x={fact.x + FACT_W / 2}
                        y={fact.y + FACT_H / 2 + 4.5}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={
                          isInitial || isDerived || isActive || isGoal
                            ? 700
                            : 500
                        }
                        fill={textColor}
                      >
                        {fact.shortLabel ?? fact.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Working Memory / Rules + Step Trace */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left column: Memory & Rule Base */}
            <div className="min-w-0 space-y-4">
              <div className="space-y-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                <h4 className="text-base font-bold text-[#111111]">
                  {params.direction === 'forward'
                    ? '현재 작업 기억 (Working Memory)'
                    : '현재 목표 스택 & visited 집합'}
                </h4>
                {params.direction === 'forward' ? (
                  <div className="flex flex-wrap gap-2">
                    {(activeForwardStep?.workingMemory ?? []).length === 0 ? (
                      <span className="text-sm text-[#595959]">
                        비어 있음 — 위에서 초기 사실을 선택해 보세요.
                      </span>
                    ) : (
                      (activeForwardStep?.workingMemory ?? []).map((factId) => {
                        const isNew =
                          activeForwardStep?.newlyAddedFact === factId;
                        const isInit = initialFacts.includes(factId);
                        return (
                          <span
                            key={factId}
                            className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
                              isNew
                                ? 'bg-[#1a4be0] text-[#ffffff]'
                                : isInit
                                  ? 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
                                  : 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                            }`}
                          >
                            {getFactLabel(kb, factId)}
                            {isNew ? ' (신규)' : isInit ? ' (초기)' : ' (도출)'}
                          </span>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#595959]">
                        목표 스택 (Goal Stack)
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(activeBackwardStep?.goalStack ?? []).map(
                          (goalId, idx) => (
                            <span
                              key={`${goalId}-${idx}`}
                              className="inline-flex items-center gap-1.5 text-[13px]"
                            >
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="text-[#595959]"
                                >
                                  →
                                </span>
                              )}
                              <span
                                className={`rounded-md px-2.5 py-1 font-semibold ${
                                  activeBackwardStep?.status ===
                                    'cycle-blocked' &&
                                  idx ===
                                    activeBackwardStep.goalStack.length - 1
                                    ? 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                                    : 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                                }`}
                              >
                                {getFactLabel(kb, goalId)}
                              </span>
                            </span>
                          ),
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#595959]">
                        활성 방문 집합 (visited · 순환 방지)
                      </p>
                      <p className="text-sm text-[#111111]">
                        {(activeBackwardStep?.visitedGoals ?? []).length > 0
                          ? (activeBackwardStep?.visitedGoals ?? [])
                              .map((g) => getFactLabel(kb, g))
                              .join(', ')
                          : '없음 (현재 재귀 경로 비어 있음)'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                <h4 className="text-base font-bold text-[#111111]">
                  IF-THEN 규칙 목록 ({activeRules.length}개)
                </h4>
                <ul className="space-y-2">
                  {activeRules.map((rule) => {
                    const isActive = graphState.activeRuleId === rule.id;
                    const isFired = graphState.firedRuleSet.has(rule.id);
                    const isSkipped = graphState.skippedRuleSet.has(rule.id);
                    return (
                      <li
                        key={rule.id}
                        className={`rounded-lg px-3 py-2 text-sm ${
                          isActive
                            ? 'border border-[#1a4be0] bg-[#dbe5ff] font-semibold text-[#111111]'
                            : isFired
                              ? 'border border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                              : isSkipped
                                ? 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                                : 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold tabular-nums">
                            {rule.id}
                          </span>
                          <span className="text-[13px] text-[#595959]">
                            {isActive
                              ? '현재 단계'
                              : isFired
                                ? '발화·증명됨'
                                : isSkipped
                                  ? '순환·중복 생략'
                                  : rule.isCycleRule
                                    ? '순환 규칙'
                                    : '대기'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[14px] leading-snug text-[#111111]">
                          {formatRuleExpression(kb, rule)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* Right column: Trace Table (+ Proof Tree in backward mode) */}
            <div className="min-w-0 space-y-4">
              <div className="space-y-2.5 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                <h4 className="text-base font-bold text-[#111111]">
                  단계별 추론 로그 (행 클릭으로 이동)
                </h4>
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-semibold text-[#111111]">
                        <th className="px-2.5 py-2">단계</th>
                        <th className="px-2.5 py-2">구분</th>
                        <th className="px-2.5 py-2">설명</th>
                      </tr>
                    </thead>
                    <tbody>
                      {params.direction === 'forward'
                        ? forwardResult.steps.map((step) => {
                            const selected =
                              step.stepIndex === player.currentStep;
                            return (
                              <tr
                                key={step.stepIndex}
                                className={`border-b border-[rgba(17,17,17,0.12)] ${
                                  selected ? 'bg-[#e9edf7]' : 'bg-[#ffffff]'
                                }`}
                              >
                                <td className="px-2 py-1.5 align-top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      player.onSeek(step.stepIndex)
                                    }
                                    aria-label={`${step.stepIndex + 1}단계로 이동`}
                                    aria-pressed={selected}
                                    className={`min-h-[44px] min-w-[44px] rounded-md px-2 text-[13px] font-semibold tabular-nums ${
                                      selected
                                        ? 'bg-[#1a4be0] text-[#ffffff]'
                                        : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#dbe5ff]'
                                    }`}
                                  >
                                    {step.stepIndex + 1}
                                  </button>
                                </td>
                                <td className="px-2.5 py-2 align-top text-[13px] font-semibold tabular-nums text-[#111111]">
                                  {step.code}
                                </td>
                                <td className="px-2.5 py-2 align-top text-[14px] leading-snug text-[#111111]">
                                  {step.description}
                                </td>
                              </tr>
                            );
                          })
                        : backwardResult.steps.map((step) => {
                            const selected =
                              step.stepIndex === player.currentStep;
                            const badge = getBackwardStatusBadge(step.status);
                            return (
                              <tr
                                key={step.stepIndex}
                                className={`border-b border-[rgba(17,17,17,0.12)] ${
                                  selected ? 'bg-[#e9edf7]' : 'bg-[#ffffff]'
                                }`}
                              >
                                <td className="px-2 py-1.5 align-top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      player.onSeek(step.stepIndex)
                                    }
                                    aria-label={`${step.stepIndex + 1}단계로 이동`}
                                    aria-pressed={selected}
                                    className={`min-h-[44px] min-w-[44px] rounded-md px-2 text-[13px] font-semibold tabular-nums ${
                                      selected
                                        ? 'bg-[#1a4be0] text-[#ffffff]'
                                        : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#dbe5ff]'
                                    }`}
                                  >
                                    {step.stepIndex + 1}
                                  </button>
                                </td>
                                <td className="px-2.5 py-2 align-top">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[13px] font-medium ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                </td>
                                <td className="px-2.5 py-2 align-top text-[14px] leading-snug text-[#111111]">
                                  {step.description}
                                </td>
                              </tr>
                            );
                          })}
                    </tbody>
                  </table>
                </div>
              </div>

              {params.direction === 'backward' && (
                <div className="space-y-2.5 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
                  <h4 className="text-base font-bold text-[#111111]">
                    목표 증명 트리 (Proof Tree)
                  </h4>
                  <ul>
                    <ProofTreeBranch node={backwardResult.proofTree} kb={kb} />
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Propositional Logic Sub-view */
        <div className="space-y-5">
          <div className="space-y-4 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-[#595959]">
                1. 추천 명제 논리식 프리셋 (2변수 4행 · 3변수 8행)
              </p>
              <div
                role="group"
                aria-label="명제 논리식 프리셋"
                className="flex flex-wrap gap-2"
              >
                {LOGIC_FORMULA_PRESETS.map((preset) => {
                  const active = !useBuilder && params.formulaId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          useBuilder: false,
                          params: { ...prev.params, formulaId: preset.id },
                        }))
                      }
                      className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-medium ${
                        active
                          ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                          : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive 2-variable connective builder */}
            <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#595959]">
                  2. 2변수 논리식 직접 조합기 (P, Q)
                </p>
                <button
                  type="button"
                  aria-pressed={useBuilder}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: !prev.useBuilder,
                    }))
                  }
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3.5 py-2 text-sm font-semibold ${
                    useBuilder
                      ? 'bg-[#1a4be0] text-[#ffffff] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                  }`}
                >
                  {useBuilder
                    ? `조합식 적용 중: ${formatLogicAst(builderAst)}`
                    : `조합식으로 보기 (${formatLogicAst(builderAst)})`}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={builder.outerNegate}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: true,
                      builder: {
                        ...prev.builder,
                        outerNegate: !prev.builder.outerNegate,
                      },
                    }))
                  }
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-semibold ${
                    builder.outerNegate
                      ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111]'
                  }`}
                >
                  전체 부정 ¬( )
                </button>
                <button
                  type="button"
                  aria-pressed={builder.leftNegate}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: true,
                      builder: {
                        ...prev.builder,
                        leftNegate: !prev.builder.leftNegate,
                      },
                    }))
                  }
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-semibold ${
                    builder.leftNegate
                      ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111]'
                  }`}
                >
                  좌항 ¬
                </button>
                <button
                  type="button"
                  aria-label={`좌항 명제 변수 전환, 현재 ${builder.leftVar}`}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: true,
                      builder: {
                        ...prev.builder,
                        leftVar: prev.builder.leftVar === 'P' ? 'Q' : 'P',
                      },
                    }))
                  }
                  className="min-h-[44px] min-w-[48px] rounded-lg border border-[#737373] bg-[#ffffff] px-3 py-2 text-sm font-bold text-[#111111]"
                >
                  {builder.leftVar}
                </button>

                <div
                  role="group"
                  aria-label="논리 연산자 선택"
                  className="flex flex-wrap gap-2"
                >
                  {CONNECTIVE_OPTIONS.map((op) => (
                    <button
                      key={op}
                      type="button"
                      aria-label={CONNECTIVE_LABEL[op]}
                      aria-pressed={builder.op === op}
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          useBuilder: true,
                          builder: { ...prev.builder, op },
                        }))
                      }
                      className={`min-h-[44px] min-w-[48px] rounded-lg border px-3 py-2 text-base font-bold ${
                        builder.op === op
                          ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff] underline underline-offset-4'
                          : 'border-[#737373] bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                      }`}
                    >
                      {CONNECTIVE_SYMBOL[op]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  aria-pressed={builder.rightNegate}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: true,
                      builder: {
                        ...prev.builder,
                        rightNegate: !prev.builder.rightNegate,
                      },
                    }))
                  }
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-3 py-2 text-sm font-semibold ${
                    builder.rightNegate
                      ? 'bg-[#dbe5ff] text-[#111111] ring-2 ring-inset ring-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#111111]'
                  }`}
                >
                  우항 ¬
                </button>
                <button
                  type="button"
                  aria-label={`우항 명제 변수 전환, 현재 ${builder.rightVar}`}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      useBuilder: true,
                      builder: {
                        ...prev.builder,
                        rightVar: prev.builder.rightVar === 'Q' ? 'P' : 'Q',
                      },
                    }))
                  }
                  className="min-h-[44px] min-w-[48px] rounded-lg border border-[#737373] bg-[#ffffff] px-3 py-2 text-sm font-bold text-[#111111]"
                >
                  {builder.rightVar}
                </button>
              </div>
            </div>
          </div>

          {/* Truth Table Card */}
          <div className="space-y-4 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className={`${headingSize} font-bold text-[#111111]`}>
                  {truthTable.formula}
                </h3>
                <p className={`${bodyTextSize} text-[#595959]`}>
                  {useBuilder
                    ? '직접 조합한 2변수 명제식의 모든 진리값 조합(4행)과 중간 계산 열입니다.'
                    : activeFormulaPreset.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-[13px] font-bold ${
                    truthTable.classification === 'tautology'
                      ? 'bg-[#1a4be0] text-[#ffffff]'
                      : truthTable.classification === 'contradiction'
                        ? 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                        : 'border border-[rgba(17,17,17,0.12)] bg-[#e9edf7] text-[#111111]'
                  }`}
                >
                  {getClassificationLabel(truthTable.classification)}
                </span>
                <span className="rounded-full border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium tabular-nums text-[#111111]">
                  T {truthTable.trueCount} / F {truthTable.falseCount} (총{' '}
                  {truthTable.rows.length}행)
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[360px] border-collapse text-center text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-bold text-[#111111]">
                    {truthTable.variables.map((v) => (
                      <th key={v} className="px-3 py-2.5">
                        {v}
                      </th>
                    ))}
                    {truthTable.columns.map((col) => (
                      <th
                        key={col.label}
                        className={`px-3 py-2.5 ${
                          col.isFinal
                            ? 'bg-[#dbe5ff] text-[#111111]'
                            : 'text-[#595959]'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {truthTable.rows.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className="border-b border-[rgba(17,17,17,0.12)]"
                    >
                      {row.varValues.map((val, vIdx) => (
                        <td
                          key={truthTable.variables[vIdx]}
                          className="bg-[#ffffff] px-3 py-2.5 font-semibold text-[#111111]"
                        >
                          {val ? 'T' : 'F'}
                        </td>
                      ))}
                      {row.subValues.map((val, cIdx) => {
                        const isFinal = truthTable.columns[cIdx].isFinal;
                        return (
                          <td
                            key={truthTable.columns[cIdx].label}
                            className={`px-3 py-2.5 font-semibold ${
                              isFinal
                                ? val
                                  ? 'bg-[#dbe5ff] text-[#111111]'
                                  : 'bg-[#f4f4f4] text-[#595959]'
                                : val
                                  ? 'bg-[#e9edf7] text-[#111111]'
                                  : 'bg-[#ffffff] text-[#595959]'
                            }`}
                          >
                            {val ? 'T (참)' : 'F (거짓)'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Equivalence comparison toggle */}
            <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  aria-pressed={showEquivalence}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      showEquivalence: !prev.showEquivalence,
                    }))
                  }
                  className={`min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] px-4 py-2 text-sm font-semibold ${
                    showEquivalence
                      ? 'bg-[#1a4be0] text-[#ffffff]'
                      : 'bg-[#f4f4f4] text-[#111111] hover:bg-[#e9edf7]'
                  }`}
                >
                  {showEquivalence
                    ? '논리적 동치 비교 닫기'
                    : '논리적 동치 검증 비교 열기'}
                </button>

                {showEquivalence &&
                  (useBuilder || !activeFormulaPreset.equivalencePair) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={compareSelectId}
                        className="text-[13px] font-semibold text-[#595959]"
                      >
                        비교 대상 식
                      </label>
                      <select
                        id={compareSelectId}
                        value={compareExprId}
                        onChange={(event) =>
                          setState((prev) => ({
                            ...prev,
                            compareExprId: event.target.value,
                          }))
                        }
                        className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#111111]"
                      >
                        {EQUIVALENCE_CANDIDATES.map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
              </div>

              {showEquivalence && equivalence && (
                <div className="space-y-3 rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#111111]">
                      비교: {equivalence.leftFormula} vs{' '}
                      {equivalence.rightFormula}
                    </p>
                    <span
                      className={`rounded-full px-3 py-1 text-[13px] font-bold ${
                        equivalence.isEquivalent
                          ? 'bg-[#1a4be0] text-[#ffffff]'
                          : 'border border-dashed border-[#111111] bg-[#ffffff] text-[#111111]'
                      }`}
                    >
                      {equivalence.isEquivalent
                        ? '논리적 동치 (모든 행 일치)'
                        : `동치 아님 (${equivalence.mismatchCount}행 불일치)`}
                    </span>
                  </div>
                  {!useBuilder && activeFormulaPreset.equivalencePair && (
                    <p className="text-[14px] text-[#595959]">
                      {activeFormulaPreset.equivalencePair.note}
                    </p>
                  )}
                  <div className="w-full overflow-x-auto">
                    <table className="w-full min-w-[340px] border-collapse bg-[#ffffff] text-center text-sm tabular-nums">
                      <thead>
                        <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#e9edf7] text-[13px] font-bold text-[#111111]">
                          {equivalence.variables.map((v) => (
                            <th key={v} className="px-2.5 py-2">
                              {v}
                            </th>
                          ))}
                          <th className="px-2.5 py-2">
                            {equivalence.leftFormula}
                          </th>
                          <th className="px-2.5 py-2">
                            {equivalence.rightFormula}
                          </th>
                          <th className="px-2.5 py-2">일치 여부</th>
                        </tr>
                      </thead>
                      <tbody>
                        {equivalence.rows.map((row, idx) => (
                          <tr
                            key={idx}
                            className="border-b border-[rgba(17,17,17,0.12)]"
                          >
                            {row.varValues.map((val, vIdx) => (
                              <td
                                key={equivalence.variables[vIdx]}
                                className="px-2.5 py-2 font-semibold"
                              >
                                {val ? 'T' : 'F'}
                              </td>
                            ))}
                            <td className="px-2.5 py-2">
                              {row.leftValue ? 'T' : 'F'}
                            </td>
                            <td className="px-2.5 py-2">
                              {row.rightValue ? 'T' : 'F'}
                            </td>
                            <td
                              className={`px-2.5 py-2 text-[13px] font-semibold ${
                                row.matches
                                  ? 'bg-[#dbe5ff] text-[#111111]'
                                  : 'bg-[#f4f4f4] text-[#111111]'
                              }`}
                            >
                              {row.matches ? '일치' : '불일치'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Knowledge Representations Comparison ([group 2-1-E]) */}
      <details className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-base font-bold text-[#111111] hover:bg-[#f4f4f4]">
          <span>
            그 밖의 지식 표현 비교 (의미망 · 프레임 · 온톨로지 · 규칙 기반 · 논리)
          </span>
          <span className="text-[13px] font-medium text-[#595959]">
            펼치기 / 접기
          </span>
        </summary>
        <div className="space-y-3 border-t border-[rgba(17,17,17,0.12)] p-4">
          <p className={`${bodyTextSize} leading-relaxed text-[#595959]`}>
            인공지능이 문제 해결을 위해 지식을 컴퓨터가 다룰 수 있는 구조로
            옮기는 방법은 목적에 따라 다양합니다.
          </p>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] font-bold text-[#111111]">
                  <th className="px-3 py-2.5">표현 방식</th>
                  <th className="px-3 py-2.5">핵심 구조</th>
                  <th className="px-3 py-2.5">예시</th>
                  <th className="px-3 py-2.5">강점</th>
                  <th className="px-3 py-2.5">한계</th>
                </tr>
              </thead>
              <tbody>
                {KNOWLEDGE_REPRESENTATIONS.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-[rgba(17,17,17,0.12)] align-top"
                  >
                    <td className="px-3 py-2.5">
                      <span className="block font-bold text-[#111111]">
                        {item.name}
                      </span>
                      <span className="text-[13px] text-[#595959]">
                        {item.englishName}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[#111111]">
                      {item.coreStructure}
                    </td>
                    <td className="px-3 py-2.5 text-[#111111]">
                      {item.example}
                    </td>
                    <td className="px-3 py-2.5 text-[#111111]">
                      {item.strength}
                    </td>
                    <td className="px-3 py-2.5 text-[#595959]">
                      {item.limitation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  );
}
