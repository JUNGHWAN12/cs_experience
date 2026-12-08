import { StrictMode, createElement } from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import KnowledgeLogicLab from '../../src/labs/knowledge-logic-lab';
import {
  CLUE_TAGS,
  DEFAULT_RULE_INFERENCE_PARAMS,
  DEFAULT_TURING_DIALOGUE_PARAMS,
  KNOWLEDGE_REPRESENTATIONS,
  LOGIC_FORMULA_PRESETS,
  MAX_INFERENCE_STEPS,
  TURING_DIALOGUE_CASES,
  TURING_OFFLINE_NOTICE,
  buildTwoVarAst,
  compareFormulaEquivalence,
  computeTuringScore,
  evaluateTruthTable,
  formatLogicAst,
  getActiveRules,
  getFactLabel,
  getKnowledgeBase,
  parseLogicFormula,
  parseRuleInferenceParams,
  parseTuringDialogueParams,
  resolveKnowledgeLogicPresetId,
  runBackwardChaining,
  runForwardChaining,
  type InferenceRule,
} from '../../src/labs/knowledge-logic-lab/engine';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';

function assertUniqueLabels(summary: LabExperimentSummary) {
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  expect(summary.reproduceUrl).toBe('');
}

describe('knowledge-logic-lab rule inference engine', () => {
  it('derives cheetah and penguin via forward chaining on animal KB', () => {
    const kb = getKnowledgeBase('animal');
    const labelOf = (id: string) => getFactLabel(kb, id);

    const cheetahRun = runForwardChaining(
      kb.rules,
      ['has_hair', 'eats_meat', 'has_spots'],
      'cheetah',
      labelOf,
    );
    expect(cheetahRun.goalReached).toBe(true);
    expect(cheetahRun.haltedReason).toBe('goal-reached');
    expect(cheetahRun.firedRuleIds).toEqual(['R1', 'R4', 'R5']);
    expect(cheetahRun.derivedFacts).toEqual([
      'mammal',
      'carnivore',
      'cheetah',
    ]);
    expect(cheetahRun.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);

    const penguinRun = runForwardChaining(
      kb.rules,
      ['has_feathers', 'swims'],
      null,
      labelOf,
    );
    expect(penguinRun.haltedReason).toBe('fixed-point');
    expect(penguinRun.firedRuleIds).toEqual(['R3', 'R7']);
    expect(penguinRun.finalWorkingMemory).toContain('bird');
    expect(penguinRun.finalWorkingMemory).toContain('penguin');
    expect(penguinRun.finalWorkingMemory).not.toContain('eagle');
  });

  it('derives indoor response and safety actions on school-rain KB', () => {
    const kb = getKnowledgeBase('school-rain');
    const labelOf = (id: string) => getFactLabel(kb, id);

    const indoorGoal = runForwardChaining(
      kb.rules,
      kb.defaultInitialFacts,
      'indoor_event',
      labelOf,
    );
    expect(indoorGoal.goalReached).toBe(true);
    expect(indoorGoal.haltedReason).toBe('goal-reached');
    expect(indoorGoal.derivedFacts).toEqual([
      'rain_prep',
      'outdoor_risk',
      'move_indoor',
      'indoor_event',
    ]);

    const fullRun = runForwardChaining(
      kb.rules,
      ['wind_strong', 'ground_wet', 'rain_high'],
      null,
      labelOf,
    );
    expect(fullRun.haltedReason).toBe('fixed-point');
    expect(fullRun.finalWorkingMemory).toContain('safety_check');
    expect(fullRun.finalWorkingMemory).toContain('reschedule');
    expect(fullRun.finalWorkingMemory).toContain('announce');
  });

  it('proves reachable goals and fails cleanly on missing facts in backward chaining', () => {
    const animal = getKnowledgeBase('animal');
    const labelAnimal = (id: string) => getFactLabel(animal, id);

    const success = runBackwardChaining(
      animal.rules,
      ['has_hair', 'eats_meat', 'has_spots'],
      'cheetah',
      labelAnimal,
    );
    expect(success.proved).toBe(true);
    expect(success.haltedReason).toBe('proved');
    expect(success.cycleDetected).toBe(false);
    expect(success.usedRuleIds).toEqual(['R1', 'R4', 'R5']);
    expect(success.proofTree.status).toBe('proven');

    const fail = runBackwardChaining(
      animal.rules,
      ['has_hair', 'eats_meat'],
      'penguin',
      labelAnimal,
    );
    expect(fail.proved).toBe(false);
    expect(fail.haltedReason).toBe('failed');
    expect(fail.cycleDetected).toBe(false);
    expect(fail.proofTree.status).toBe('failed');
  });

  it('terminates safely on A → B → C → A cycles in both forward and backward chaining', () => {
    const cycleKb = getKnowledgeBase('cycle-demo');
    const labelCycle = (id: string) => getFactLabel(cycleKb, id);

    // Forward chaining hits fixed-point and skips redundant cycle rule C3
    const fwd = runForwardChaining(
      cycleKb.rules,
      ['fact_a'],
      'fact_d',
      labelCycle,
    );
    expect(fwd.goalReached).toBe(false);
    expect(fwd.haltedReason).toBe('fixed-point');
    expect(fwd.derivedFacts).toEqual(['fact_b', 'fact_c']);
    expect(fwd.skippedCycleRuleIds).toContain('C3');
    expect(fwd.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);

    // Backward chaining with A absent blocks cycle via visited set
    const bwdD = runBackwardChaining(
      cycleKb.rules,
      ['fact_e'],
      'fact_d',
      labelCycle,
    );
    expect(bwdD.proved).toBe(false);
    expect(bwdD.cycleDetected).toBe(true);
    expect(bwdD.haltedReason).toBe('cycle-blocked');
    expect(bwdD.cycleBlockedGoals).toContain('fact_c');
    expect(bwdD.steps.some((s) => s.status === 'cycle-blocked')).toBe(true);
    expect(bwdD.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);

    const bwdA = runBackwardChaining(cycleKb.rules, [], 'fact_a', labelCycle);
    expect(bwdA.proved).toBe(false);
    expect(bwdA.cycleDetected).toBe(true);
    expect(bwdA.cycleBlockedGoals).toContain('fact_a');
    expect(bwdA.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);

    // Backward chaining succeeds when A and E are provided
    const bwdOk = runBackwardChaining(
      cycleKb.rules,
      ['fact_a', 'fact_e'],
      'fact_d',
      labelCycle,
    );
    expect(bwdOk.proved).toBe(true);
    expect(bwdOk.cycleDetected).toBe(false);

    // Optional cycle rule injected into animal KB
    const animal = getKnowledgeBase('animal');
    const animalWithCycle = getActiveRules(animal, true);
    const mammalCycle = runBackwardChaining(animalWithCycle, [], 'mammal');
    expect(mammalCycle.proved).toBe(false);
    expect(mammalCycle.cycleDetected).toBe(true);
    expect(mammalCycle.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);
  });

  it('enforces MAX_INFERENCE_STEPS cap on chains longer than 40 rules', () => {
    const longChain: InferenceRule[] = [];
    for (let i = 0; i < 55; i += 1) {
      longChain.push({
        id: `L${i + 1}`,
        conditions: [`f${i}`],
        conclusion: `f${i + 1}`,
        rx: 0,
        ry: 0,
      });
    }

    const fwd = runForwardChaining(longChain, ['f0'], 'f55');
    expect(fwd.haltedReason).toBe('max-steps');
    expect(fwd.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);
    expect(fwd.iterationCount).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);

    const bwd = runBackwardChaining(longChain, ['f0'], 'f55');
    expect(bwd.haltedReason).toBe('max-steps');
    expect(bwd.proved).toBe(false);
    expect(bwd.steps.length).toBeLessThanOrEqual(MAX_INFERENCE_STEPS);
  });
});

describe('knowledge-logic-lab propositional logic AST evaluator', () => {
  it('evaluates 2-var connectives (4 rows), 3-var syllogism (8 rows), and contradiction', () => {
    const imp = evaluateTruthTable('P → Q');
    expect(imp.variables).toEqual(['P', 'Q']);
    expect(imp.rows).toHaveLength(4);
    expect(imp.rows.map((r) => r.result)).toEqual([true, false, true, true]);
    expect(imp.classification).toBe('contingency');

    const andRes = evaluateTruthTable('P ∧ Q');
    expect(andRes.rows.map((r) => r.result)).toEqual([
      true,
      false,
      false,
      false,
    ]);

    const orRes = evaluateTruthTable('P ∨ Q');
    expect(orRes.rows.map((r) => r.result)).toEqual([true, true, true, false]);

    const iffRes = evaluateTruthTable('P ↔ Q');
    expect(iffRes.rows.map((r) => r.result)).toEqual([
      true,
      false,
      false,
      true,
    ]);

    const syllogism = evaluateTruthTable('((P → Q) ∧ (Q → R)) → (P → R)');
    expect(syllogism.variables).toEqual(['P', 'Q', 'R']);
    expect(syllogism.rows).toHaveLength(8);
    expect(syllogism.trueCount).toBe(8);
    expect(syllogism.falseCount).toBe(0);
    expect(syllogism.classification).toBe('tautology');

    const contradiction = evaluateTruthTable('P ∧ ¬P');
    expect(contradiction.rows).toHaveLength(2);
    expect(contradiction.trueCount).toBe(0);
    expect(contradiction.classification).toBe('contradiction');

    // Every curated preset parses & evaluates without error
    for (const preset of LOGIC_FORMULA_PRESETS) {
      const table = evaluateTruthTable(preset.expression);
      expect(table.rows.length).toBe(1 << preset.varCount);
    }
  });

  it('verifies De Morgan equivalence, contrapositive equivalence, and converse non-equivalence', () => {
    const deMorgan = compareFormulaEquivalence('¬(P ∧ Q)', '¬P ∨ ¬Q');
    expect(deMorgan.isEquivalent).toBe(true);
    expect(deMorgan.mismatchCount).toBe(0);
    expect(deMorgan.rows).toHaveLength(4);

    const contrapositive = compareFormulaEquivalence('P → Q', '¬Q → ¬P');
    expect(contrapositive.isEquivalent).toBe(true);
    expect(contrapositive.mismatchCount).toBe(0);

    const converse = compareFormulaEquivalence('P → Q', 'Q → P');
    expect(converse.isEquivalent).toBe(false);
    expect(converse.mismatchCount).toBe(2);

    const built = buildTwoVarAst({
      outerNegate: true,
      leftVar: 'P',
      leftNegate: false,
      op: 'and',
      rightVar: 'Q',
      rightNegate: false,
    });
    expect(formatLogicAst(built)).toBe('¬(P ∧ Q)');
    expect(compareFormulaEquivalence(built, '¬P ∨ ¬Q').isEquivalent).toBe(true);
  });

  it('rejects unsupported tokens safely without code execution', () => {
    expect(() => parseLogicFormula('window.alert(1)')).toThrow();
    expect(() => parseLogicFormula('')).toThrow();
    expect(() => parseLogicFormula('(P ∧ Q')).toThrow();
  });

  it('includes all required knowledge representation methods for group 2-1-E', () => {
    const names = KNOWLEDGE_REPRESENTATIONS.map((item) => item.name);
    expect(names).toEqual([
      '의미망',
      '프레임',
      '온톨로지',
      '규칙 기반',
      '논리 표현',
    ]);
  });
});

describe('knowledge-logic-lab Turing dialogue cases (server-less C5)', () => {
  it('provides 5 complete blind cases with alternating human labels and zero external URLs', () => {
    expect(TURING_DIALOGUE_CASES).toHaveLength(5);
    expect(TURING_OFFLINE_NOTICE).toContain('외부 AI 연결 없음');

    const validTagIds = new Set(CLUE_TAGS.map((t) => t.id));
    const humanLabels = new Set<string>();

    TURING_DIALOGUE_CASES.forEach((item, idx) => {
      expect(item.index).toBe(idx);
      expect(item.humanLabel).not.toBe(item.botLabel);
      humanLabels.add(item.humanLabel);
      expect(item.turns.length).toBeGreaterThanOrEqual(4);
      expect(item.turns.some((t) => t.clue !== undefined)).toBe(true);

      const serialized = JSON.stringify(item);
      expect(serialized).not.toMatch(/https?:\/\//i);

      for (const tag of item.recommendedTags) {
        expect(validTagIds.has(tag)).toBe(true);
      }
      for (const turn of item.turns) {
        expect(turn.interrogator.length).toBeGreaterThan(0);
        expect(turn.responseA.length).toBeGreaterThan(0);
        expect(turn.responseB.length).toBeGreaterThan(0);
        if (turn.clue) {
          expect(validTagIds.has(turn.clue.tag)).toBe(true);
        }
      }
    });

    // Must alternate (not always A or always B)
    expect(humanLabels.has('A')).toBe(true);
    expect(humanLabels.has('B')).toBe(true);
  });

  it('computes cumulative scores accurately across decided and undecided cases', () => {
    const score = computeTuringScore({
      0: { choice: TURING_DIALOGUE_CASES[0].humanLabel, tags: ['keyword-echo'], revealed: true },
      1: { choice: TURING_DIALOGUE_CASES[1].botLabel, tags: [], revealed: true },
      2: { choice: 'undecided', tags: ['context-drop'], revealed: true },
      3: { choice: 'A', tags: [], revealed: false },
    });
    expect(score).toEqual({
      totalCases: 5,
      revealedCount: 3,
      decidedCount: 2,
      undecidedCount: 1,
      correctCount: 1,
      accuracyPercent: 50,
    });
  });
});

describe('knowledge-logic-lab prototype-safe parsers', () => {
  it('resolves preset ids and ignores invalid/inherited prototype keys', () => {
    expect(resolveKnowledgeLogicPresetId('rule-inference')).toBe(
      'rule-inference',
    );
    expect(resolveKnowledgeLogicPresetId('turing-dialogue')).toBe(
      'turing-dialogue',
    );
    expect(resolveKnowledgeLogicPresetId('unknown')).toBe('rule-inference');

    expect(parseRuleInferenceParams(null)).toEqual(
      DEFAULT_RULE_INFERENCE_PARAMS,
    );
    expect(parseRuleInferenceParams(['backward'])).toEqual(
      DEFAULT_RULE_INFERENCE_PARAMS,
    );

    const inheritedRule = Object.create({
      direction: 'backward',
      kbId: 'cycle-demo',
      goal: 'fact_a',
      subView: 'logic',
      formulaId: 'syllogism',
    });
    expect(parseRuleInferenceParams(inheritedRule)).toEqual(
      DEFAULT_RULE_INFERENCE_PARAMS,
    );

    const protoPolluted = JSON.parse(
      '{"__proto__":{"direction":"backward","caseIndex":4}}',
    );
    expect(parseRuleInferenceParams(protoPolluted)).toEqual(
      DEFAULT_RULE_INFERENCE_PARAMS,
    );
    expect(parseTuringDialogueParams(protoPolluted)).toEqual(
      DEFAULT_TURING_DIALOGUE_PARAMS,
    );

    expect(parseRuleInferenceParams({ kbId: 'school-rain' })).toEqual({
      direction: 'forward',
      kbId: 'school-rain',
      goal: 'indoor_event',
      subView: 'inference',
      formulaId: 'demorgan-and',
    });

    const inheritedTuring = Object.create({ caseIndex: 3 });
    expect(parseTuringDialogueParams(inheritedTuring)).toEqual({
      caseIndex: 0,
    });
    expect(parseTuringDialogueParams({ caseIndex: 99 })).toEqual({
      caseIndex: 4,
    });
    expect(parseTuringDialogueParams({ caseIndex: -5 })).toEqual({
      caseIndex: 0,
    });
    expect(parseTuringDialogueParams({ caseIndex: Number.NaN })).toEqual({
      caseIndex: 0,
    });
    expect(parseTuringDialogueParams({ caseIndex: 2 })).toEqual({
      caseIndex: 2,
    });
  });
});

describe('knowledge-logic-lab React StrictMode runtime contract', () => {
  it('renders RuleInferencePreset, decouples onParamsChange from playback step, emits null in logic sub-view, and re-emits on resetSignal', () => {
    let latestPlayback: StepPlaybackState | null = null;
    let latestSummary: LabExperimentSummary | null = null;

    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });
    const onSummaryChange = vi.fn((summary: LabExperimentSummary) => {
      latestSummary = summary;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(KnowledgeLogicLab, {
          presetId: 'rule-inference',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
          initialParams: { direction: 'forward' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section');
    expect(root).toHaveAttribute('data-lab-id', 'knowledge-logic-lab');
    expect(root).toHaveAttribute('data-preset-id', 'rule-inference');

    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestSummary).not.toBeNull();
    assertUniqueLabels(latestSummary!);

    // Advancing playback step MUST NOT invoke onParamsChange
    onParamsChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(latestPlayback!.currentStep).toBe(1);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Reset back to step 0 and confirm subsequent step-0 resetSignal STILL re-emits playback & summary
    act(() => {
      latestPlayback!.onSeek(0);
    });
    expect(latestPlayback!.currentStep).toBe(0);
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(KnowledgeLogicLab, {
          presetId: 'rule-inference',
          presentationMode: false,
          resetSignal: 2,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // Switch to logic sub-view -> onPlaybackChange(null)
    onPlaybackChange.mockClear();
    fireEvent.click(
      screen.getByRole('button', { name: '명제 논리 진리표 · 동치 검증' }),
    );
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    assertUniqueLabels(latestSummary!);

    // Pick 3-var syllogism preset (8 rows) & toggle equivalence check
    fireEvent.click(
      screen.getByRole('button', { name: '삼단논법 (3변수 · 8행)' }),
    );
    expect(screen.getByText('항진 명제 (Tautology)')).toBeInTheDocument();
    expect(screen.getByText(/총 8행/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: '논리적 동치 검증 비교 열기' }),
    );
    expect(screen.getByText(/비교:/)).toBeInTheDocument();

    // Back/Forward initialParams restore on resetSignal
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(KnowledgeLogicLab, {
          presetId: 'rule-inference',
          presentationMode: false,
          resetSignal: 3,
          seed: 19,
          initialParams: {
            direction: 'backward',
            kbId: 'cycle-demo',
            goal: 'fact_d',
            subView: 'inference',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(
      screen.getByRole('button', { name: '순환 규칙 가드' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: '후방향 (목표→사실)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    assertUniqueLabels(latestSummary!);

    // Quick-trigger backward cycle detection in cycle-demo
    fireEvent.click(
      screen.getByRole('button', { name: '후방향 순환 차단 (A 제외 · D 증명)' }),
    );
    expect(
      screen.getAllByText(/순환 차단 후 증명 실패/).length,
    ).toBeGreaterThanOrEqual(1);

    // Unmount emits null
    onPlaybackChange.mockClear();
    unmount();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
  });

  it('renders TuringDialoguePreset offline, supports judging + reveal + resetSignal restore, and decouples playback', () => {
    let latestPlayback: StepPlaybackState | null = null;
    let latestSummary: LabExperimentSummary | null = null;

    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });
    const onSummaryChange = vi.fn((summary: LabExperimentSummary) => {
      latestSummary = summary;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(KnowledgeLogicLab, {
          presetId: 'turing-dialogue',
          presentationMode: false,
          resetSignal: 1,
          seed: 3,
          initialParams: { caseIndex: 0 },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section');
    expect(root).toHaveAttribute('data-lab-id', 'knowledge-logic-lab');
    expect(root).toHaveAttribute('data-preset-id', 'turing-dialogue');
    expect(screen.getByText(TURING_OFFLINE_NOTICE)).toBeInTheDocument();
    assertUniqueLabels(latestSummary!);

    // Starts with turn 1 revealed
    const turnList = screen.getByRole('list', { name: '대화 턴 목록' });
    expect(within(turnList).getAllByRole('listitem')).toHaveLength(1);

    // Stepping playback does NOT call onParamsChange
    onParamsChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(within(turnList).getAllByRole('listitem')).toHaveLength(2);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Judge case 0 (human is B)
    const revealBtn = screen.getByRole('button', { name: '정답 및 단서 확인' });
    expect(revealBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'B가 사람' }));
    fireEvent.click(screen.getByRole('button', { name: /\+ 키워드 반사/ }));
    expect(revealBtn).toBeEnabled();
    fireEvent.click(revealBtn);

    expect(screen.getByText('정답입니다')).toBeInTheDocument();
    expect(within(turnList).getAllByRole('listitem')).toHaveLength(
      TURING_DIALOGUE_CASES[0].turns.length,
    );
    expect(
      latestSummary!.metrics.find((m) => m.label.includes('누적 점수'))?.value,
    ).toContain('1 / 1 / 5 (100%)');
    assertUniqueLabels(latestSummary!);

    // Step-0 resetSignal re-emission & Back/Forward restore to caseIndex 3
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(KnowledgeLogicLab, {
          presetId: 'turing-dialogue',
          presentationMode: false,
          resetSignal: 2,
          seed: 12,
          initialParams: { caseIndex: 3 },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(screen.getByText(/물리적 상식 추론/)).toBeInTheDocument();
    expect(latestPlayback!.currentStep).toBe(0);

    // Unmount emits null
    onPlaybackChange.mockClear();
    unmount();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
  });
});
