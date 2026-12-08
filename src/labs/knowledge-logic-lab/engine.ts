export const KNOWLEDGE_LOGIC_LAB_ID = 'knowledge-logic-lab';
export const KNOWLEDGE_LOGIC_LAB_TITLE = '지식 표현·추론 & 논리 랩';
export const MAX_INFERENCE_STEPS = 40;
export const TURING_OFFLINE_NOTICE =
  '사전 작성 교육용 대화 로그 · 외부 AI 연결 없음';

export type KnowledgeLogicPresetId = 'rule-inference' | 'turing-dialogue';

export const PRESET_LABELS: Readonly<Record<KnowledgeLogicPresetId, string>> = {
  'rule-inference': '사실 · 규칙 추론 & 명제 논리',
  'turing-dialogue': '사전 대화 로그 기반 튜링 테스트',
};

export function resolveKnowledgeLogicPresetId(
  presetId: string,
): KnowledgeLogicPresetId {
  if (presetId === 'turing-dialogue') {
    return 'turing-dialogue';
  }
  return 'rule-inference';
}

// ---------------------------------------------------------------------------
// Prototype-safe parameter helpers
// ---------------------------------------------------------------------------

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function getOwn(raw: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(raw, key) ? raw[key] : undefined;
}

// ---------------------------------------------------------------------------
// Part 1: Knowledge Bases & Rule-Based Inference (Forward / Backward)
// ---------------------------------------------------------------------------

export type InferenceDirection = 'forward' | 'backward';
export type KnowledgeBaseId = 'animal' | 'school-rain' | 'cycle-demo';
export type RuleInferenceSubView = 'inference' | 'logic';
export type FactTier = 'initial' | 'intermediate' | 'conclusion';

export interface FactDefinition {
  readonly id: string;
  readonly label: string;
  readonly shortLabel?: string;
  readonly tier: FactTier;
  readonly x: number;
  readonly y: number;
}

export interface InferenceRule {
  readonly id: string;
  readonly conditions: readonly string[];
  readonly conclusion: string;
  readonly isCycleRule?: boolean;
  readonly rx: number;
  readonly ry: number;
}

export interface KnowledgeBase {
  readonly id: KnowledgeBaseId;
  readonly title: string;
  readonly shortTitle: string;
  readonly summary: string;
  readonly svgWidth: number;
  readonly svgHeight: number;
  readonly facts: readonly FactDefinition[];
  readonly defaultInitialFacts: readonly string[];
  readonly rules: readonly InferenceRule[];
  readonly optionalCycleRule: InferenceRule | null;
  readonly goalOptions: readonly string[];
  readonly defaultGoal: string;
}

export const KNOWLEDGE_BASES: readonly KnowledgeBase[] = [
  {
    id: 'animal',
    title: '동물 분류 규칙 (포유류 · 조류)',
    shortTitle: '동물 분류',
    summary:
      '관찰된 신체·행동 사실에서 중간 분류(포유류·조류·육식동물)를 거쳐 구체적인 동물을 추론합니다.',
    svgWidth: 760,
    svgHeight: 410,
    facts: [
      { id: 'has_hair', label: '털이 있음', tier: 'initial', x: 18, y: 20 },
      { id: 'gives_milk', label: '젖을 먹임', tier: 'initial', x: 18, y: 74 },
      { id: 'eats_meat', label: '육식함', tier: 'initial', x: 18, y: 128 },
      { id: 'has_spots', label: '검은 점무늬', tier: 'initial', x: 18, y: 182 },
      { id: 'swims', label: '수영함', tier: 'initial', x: 18, y: 236 },
      { id: 'has_feathers', label: '깃털이 있음', tier: 'initial', x: 18, y: 290 },
      { id: 'can_fly', label: '날 수 있음', tier: 'initial', x: 18, y: 344 },

      { id: 'mammal', label: '포유류', tier: 'intermediate', x: 300, y: 66 },
      { id: 'carnivore', label: '육식동물', tier: 'intermediate', x: 300, y: 158 },
      { id: 'bird', label: '조류', tier: 'intermediate', x: 300, y: 300 },

      { id: 'cheetah', label: '치타', tier: 'conclusion', x: 598, y: 60 },
      { id: 'whale', label: '고래', tier: 'conclusion', x: 598, y: 156 },
      { id: 'penguin', label: '펭귄', tier: 'conclusion', x: 598, y: 256 },
      { id: 'eagle', label: '독수리', tier: 'conclusion', x: 598, y: 342 },
    ],
    defaultInitialFacts: ['has_hair', 'eats_meat', 'has_spots'],
    rules: [
      { id: 'R1', conditions: ['has_hair'], conclusion: 'mammal', rx: 214, ry: 48 },
      { id: 'R2', conditions: ['gives_milk'], conclusion: 'mammal', rx: 214, ry: 98 },
      { id: 'R3', conditions: ['has_feathers'], conclusion: 'bird', rx: 214, ry: 318 },
      { id: 'R4', conditions: ['mammal', 'eats_meat'], conclusion: 'carnivore', rx: 214, ry: 162 },
      { id: 'R5', conditions: ['carnivore', 'has_spots'], conclusion: 'cheetah', rx: 506, ry: 82 },
      { id: 'R6', conditions: ['mammal', 'swims'], conclusion: 'whale', rx: 506, ry: 176 },
      { id: 'R7', conditions: ['bird', 'swims'], conclusion: 'penguin', rx: 506, ry: 274 },
      { id: 'R8', conditions: ['bird', 'can_fly'], conclusion: 'eagle', rx: 506, ry: 356 },
    ],
    optionalCycleRule: {
      id: 'RC1',
      conditions: ['mammal'],
      conclusion: 'has_hair',
      isCycleRule: true,
      rx: 214,
      ry: 14,
    },
    goalOptions: [
      'cheetah',
      'whale',
      'penguin',
      'eagle',
      'carnivore',
      'mammal',
      'bird',
    ],
    defaultGoal: 'cheetah',
  },
  {
    id: 'school-rain',
    title: '학교 체육대회 우천 대응 규칙',
    shortTitle: '체육대회 우천 대응',
    summary:
      '기상·시설 상황 사실로부터 우천 대비 발령, 실내 전환, 일정 조정 및 안내 방송 여부를 추론합니다.',
    svgWidth: 760,
    svgHeight: 390,
    facts: [
      { id: 'rain_high', label: '강수확률 높음', tier: 'initial', x: 18, y: 34 },
      { id: 'tent_short', label: '야외 천막 부족', shortLabel: '천막 부족', tier: 'initial', x: 18, y: 102 },
      { id: 'wind_strong', label: '강풍 주의', tier: 'initial', x: 18, y: 170 },
      { id: 'ground_wet', label: '운동장 배수 불량', shortLabel: '배수 불량', tier: 'initial', x: 18, y: 238 },
      { id: 'gym_open', label: '실내 체육관 가용', shortLabel: '체육관 가용', tier: 'initial', x: 18, y: 306 },

      { id: 'rain_prep', label: '우천 대비 발령', shortLabel: '우천 대비', tier: 'intermediate', x: 300, y: 58 },
      { id: 'outdoor_risk', label: '야외 경기 위험', shortLabel: '야외 위험', tier: 'intermediate', x: 300, y: 168 },
      { id: 'move_indoor', label: '실내 전환 결정', shortLabel: '실내 전환', tier: 'intermediate', x: 300, y: 278 },

      { id: 'reschedule', label: '일정 조정 검토', shortLabel: '일정 조정', tier: 'conclusion', x: 598, y: 52 },
      { id: 'safety_check', label: '시설 안전 점검', shortLabel: '안전 점검', tier: 'conclusion', x: 598, y: 146 },
      { id: 'announce', label: '학생 안내 방송', shortLabel: '안내 방송', tier: 'conclusion', x: 598, y: 238 },
      { id: 'indoor_event', label: '체육관 종목 운영', shortLabel: '체육관 운영', tier: 'conclusion', x: 598, y: 326 },
    ],
    defaultInitialFacts: ['rain_high', 'tent_short', 'gym_open'],
    rules: [
      { id: 'S1', conditions: ['rain_high'], conclusion: 'rain_prep', rx: 214, ry: 62 },
      { id: 'S2', conditions: ['rain_high', 'tent_short'], conclusion: 'outdoor_risk', rx: 214, ry: 132 },
      { id: 'S3', conditions: ['wind_strong', 'ground_wet'], conclusion: 'outdoor_risk', rx: 214, ry: 204 },
      { id: 'S4', conditions: ['rain_prep', 'outdoor_risk'], conclusion: 'move_indoor', rx: 214, ry: 280 },
      { id: 'S5', conditions: ['move_indoor', 'gym_open'], conclusion: 'indoor_event', rx: 506, ry: 332 },
      { id: 'S6', conditions: ['move_indoor'], conclusion: 'announce', rx: 506, ry: 254 },
      { id: 'S7', conditions: ['outdoor_risk', 'wind_strong'], conclusion: 'safety_check', rx: 506, ry: 162 },
      { id: 'S8', conditions: ['rain_prep', 'ground_wet'], conclusion: 'reschedule', rx: 506, ry: 70 },
    ],
    optionalCycleRule: {
      id: 'SC1',
      conditions: ['rain_prep'],
      conclusion: 'rain_high',
      isCycleRule: true,
      rx: 214,
      ry: 18,
    },
    goalOptions: [
      'indoor_event',
      'announce',
      'safety_check',
      'reschedule',
      'move_indoor',
      'outdoor_risk',
      'rain_prep',
    ],
    defaultGoal: 'indoor_event',
  },
  {
    id: 'cycle-demo',
    title: '순환 규칙 안전 가드 체험 (A → B → C → A)',
    shortTitle: '순환 규칙 가드',
    summary:
      'A → B → C → A 순환 규칙에서 전방향 고정점 종료와 후방향 visited 집합 기반 무한 루프 차단을 확인합니다.',
    svgWidth: 760,
    svgHeight: 330,
    facts: [
      { id: 'fact_a', label: 'A: 알림 발생', tier: 'initial', x: 24, y: 124 },
      { id: 'fact_b', label: 'B: 재검토 요청', tier: 'intermediate', x: 300, y: 38 },
      { id: 'fact_c', label: 'C: 상태 초기화', tier: 'intermediate', x: 300, y: 190 },
      { id: 'fact_e', label: 'E: 담당자 승인', tier: 'initial', x: 300, y: 266 },
      { id: 'fact_d', label: 'D: 조치 완료', tier: 'conclusion', x: 588, y: 223 },
    ],
    defaultInitialFacts: ['fact_a'],
    rules: [
      { id: 'C1', conditions: ['fact_a'], conclusion: 'fact_b', isCycleRule: true, rx: 230, ry: 80 },
      { id: 'C2', conditions: ['fact_b'], conclusion: 'fact_c', isCycleRule: true, rx: 372, ry: 134 },
      { id: 'C3', conditions: ['fact_c'], conclusion: 'fact_a', isCycleRule: true, rx: 230, ry: 204 },
      { id: 'C4', conditions: ['fact_c', 'fact_e'], conclusion: 'fact_d', rx: 516, ry: 242 },
    ],
    optionalCycleRule: null,
    goalOptions: ['fact_d', 'fact_c', 'fact_b', 'fact_a'],
    defaultGoal: 'fact_d',
  },
];

export function getKnowledgeBase(kbId: KnowledgeBaseId): KnowledgeBase {
  return KNOWLEDGE_BASES.find((kb) => kb.id === kbId) ?? KNOWLEDGE_BASES[0];
}

export function getFactLabel(kb: KnowledgeBase, factId: string): string {
  return kb.facts.find((fact) => fact.id === factId)?.label ?? factId;
}

export function getActiveRules(
  kb: KnowledgeBase,
  includeCycleRule: boolean,
): readonly InferenceRule[] {
  if (includeCycleRule && kb.optionalCycleRule) {
    return [...kb.rules, kb.optionalCycleRule];
  }
  return kb.rules;
}

export function formatRuleExpression(
  kb: KnowledgeBase,
  rule: InferenceRule,
): string {
  const lhs = rule.conditions
    .map((cond) => getFactLabel(kb, cond))
    .join(' ∧ ');
  const rhs = getFactLabel(kb, rule.conclusion);
  return `IF ${lhs} THEN ${rhs}`;
}

// ---------------------------------------------------------------------------
// Forward Chaining (전방향 추론)
// ---------------------------------------------------------------------------

export type ForwardHaltedReason = 'goal-reached' | 'fixed-point' | 'max-steps';

export interface ForwardStep {
  readonly stepIndex: number;
  readonly code: string;
  readonly description: string;
  readonly workingMemory: readonly string[];
  readonly firedRule: InferenceRule | null;
  readonly newlyAddedFact: string | null;
  readonly skippedCycleRuleIds: readonly string[];
  readonly goalReached: boolean;
  readonly haltedReason: ForwardHaltedReason | null;
}

export interface ForwardChainingResult {
  readonly steps: readonly ForwardStep[];
  readonly initialFacts: readonly string[];
  readonly finalWorkingMemory: readonly string[];
  readonly derivedFacts: readonly string[];
  readonly firedRuleIds: readonly string[];
  readonly skippedCycleRuleIds: readonly string[];
  readonly goal: string | null;
  readonly goalReached: boolean;
  readonly haltedReason: ForwardHaltedReason;
  readonly iterationCount: number;
}

export function runForwardChaining(
  rules: readonly InferenceRule[],
  initialFacts: readonly string[],
  goal: string | null = null,
  labelOf: (factId: string) => string = (id) => id,
  maxSteps: number = MAX_INFERENCE_STEPS,
): ForwardChainingResult {
  const safeMaxSteps = Number.isFinite(maxSteps)
    ? Math.max(1, Math.min(MAX_INFERENCE_STEPS, Math.floor(maxSteps)))
    : MAX_INFERENCE_STEPS;

  const uniqueInitial: string[] = [];
  const wm = new Set<string>();
  for (const fact of initialFacts) {
    if (!wm.has(fact)) {
      wm.add(fact);
      uniqueInitial.push(fact);
    }
  }

  const normalizedGoal = goal && goal.length > 0 ? goal : null;
  const derivedFacts: string[] = [];
  const firedRuleIds: string[] = [];
  const firedRuleSet = new Set<string>();
  const skippedCycleSet = new Set<string>();
  const steps: ForwardStep[] = [];

  if (normalizedGoal && wm.has(normalizedGoal)) {
    steps.push({
      stepIndex: 0,
      code: 'GOAL',
      description: `목표 사실 "${labelOf(normalizedGoal)}"이(가) 초기 작업 기억에 이미 존재하여 즉시 종료했습니다.`,
      workingMemory: Array.from(wm),
      firedRule: null,
      newlyAddedFact: null,
      skippedCycleRuleIds: [],
      goalReached: true,
      haltedReason: 'goal-reached',
    });
    return {
      steps,
      initialFacts: uniqueInitial,
      finalWorkingMemory: Array.from(wm),
      derivedFacts,
      firedRuleIds,
      skippedCycleRuleIds: [],
      goal: normalizedGoal,
      goalReached: true,
      haltedReason: 'goal-reached',
      iterationCount: 0,
    };
  }

  steps.push({
    stepIndex: 0,
    code: 'INIT',
    description:
      uniqueInitial.length > 0
        ? `초기 사실 ${uniqueInitial.length}개(${uniqueInitial.map(labelOf).join(', ')})를 작업 기억에 적재했습니다.`
        : '초기 사실이 비어 있습니다. 적용 가능한 규칙을 검사합니다.',
    workingMemory: Array.from(wm),
    firedRule: null,
    newlyAddedFact: null,
    skippedCycleRuleIds: [],
    goalReached: false,
    haltedReason: null,
  });

  let iterationCount = 0;
  let haltedReason: ForwardHaltedReason = 'fixed-point';
  let goalReached = false;

  while (true) {
    let firedThisRound: InferenceRule | null = null;

    for (const rule of rules) {
      const conditionsMet = rule.conditions.every((cond) => wm.has(cond));
      if (!conditionsMet) {
        continue;
      }
      if (wm.has(rule.conclusion)) {
        if (!firedRuleSet.has(rule.id)) {
          skippedCycleSet.add(rule.id);
        }
        continue;
      }
      firedThisRound = rule;
      break;
    }

    if (!firedThisRound) {
      haltedReason = 'fixed-point';
      const skippedList = Array.from(skippedCycleSet);
      const skipNote =
        skippedList.length > 0
          ? ` (결론이 이미 존재하는 규칙 ${skippedList.join(', ')}은 중복·순환 방지로 생략)`
          : '';
      const haltDescription = `새로 도출할 수 있는 사실이 없어 고정점(fixed-point)에 도달했습니다.${skipNote}`;
      if (steps.length < safeMaxSteps) {
        steps.push({
          stepIndex: steps.length,
          code: 'FIXED',
          description: haltDescription,
          workingMemory: Array.from(wm),
          firedRule: null,
          newlyAddedFact: null,
          skippedCycleRuleIds: skippedList,
          goalReached: false,
          haltedReason: 'fixed-point',
        });
      } else {
        const last = steps[steps.length - 1];
        steps[steps.length - 1] = {
          ...last,
          skippedCycleRuleIds: skippedList,
          haltedReason: 'fixed-point',
        };
      }
      break;
    }

    if (steps.length >= safeMaxSteps) {
      haltedReason = 'max-steps';
      const last = steps[steps.length - 1];
      steps[steps.length - 1] = {
        ...last,
        code: 'LIMIT',
        description: `최대 추론 단계(${safeMaxSteps}단계) 상한에 도달하여 안전하게 중단했습니다.`,
        skippedCycleRuleIds: Array.from(skippedCycleSet),
        haltedReason: 'max-steps',
      };
      break;
    }

    iterationCount += 1;
    wm.add(firedThisRound.conclusion);
    derivedFacts.push(firedThisRound.conclusion);
    firedRuleIds.push(firedThisRound.id);
    firedRuleSet.add(firedThisRound.id);

    const reachedNow =
      normalizedGoal !== null && firedThisRound.conclusion === normalizedGoal;
    const hitLimitNow = !reachedNow && steps.length + 1 >= safeMaxSteps;

    // Also note any newly redundant cycle rules right after firing
    for (const rule of rules) {
      if (
        !firedRuleSet.has(rule.id) &&
        rule.conditions.every((cond) => wm.has(cond)) &&
        wm.has(rule.conclusion)
      ) {
        skippedCycleSet.add(rule.id);
      }
    }

    const condLabels = firedThisRound.conditions.map(labelOf).join(' ∧ ');
    const conclLabel = labelOf(firedThisRound.conclusion);

    if (reachedNow) {
      goalReached = true;
      haltedReason = 'goal-reached';
      steps.push({
        stepIndex: steps.length,
        code: firedThisRound.id,
        description: `규칙 ${firedThisRound.id} 발화 (${condLabels} → ${conclLabel}). 목표 사실에 도달하여 추론을 마칩니다.`,
        workingMemory: Array.from(wm),
        firedRule: firedThisRound,
        newlyAddedFact: firedThisRound.conclusion,
        skippedCycleRuleIds: Array.from(skippedCycleSet),
        goalReached: true,
        haltedReason: 'goal-reached',
      });
      break;
    }

    const hasMoreDerivable = rules.some(
      (rule) =>
        !wm.has(rule.conclusion) && rule.conditions.every((c) => wm.has(c)),
    );

    if (hitLimitNow && hasMoreDerivable) {
      haltedReason = 'max-steps';
      steps.push({
        stepIndex: steps.length,
        code: 'LIMIT',
        description: `규칙 ${firedThisRound.id} 발화 (${condLabels} → ${conclLabel}). 최대 단계(${safeMaxSteps})에 도달해 중단했습니다.`,
        workingMemory: Array.from(wm),
        firedRule: firedThisRound,
        newlyAddedFact: firedThisRound.conclusion,
        skippedCycleRuleIds: Array.from(skippedCycleSet),
        goalReached: false,
        haltedReason: 'max-steps',
      });
      break;
    }

    steps.push({
      stepIndex: steps.length,
      code: firedThisRound.id,
      description: `규칙 ${firedThisRound.id} 발화: ${condLabels} → 새 사실 "${conclLabel}" 추가.`,
      workingMemory: Array.from(wm),
      firedRule: firedThisRound,
      newlyAddedFact: firedThisRound.conclusion,
      skippedCycleRuleIds: Array.from(skippedCycleSet),
      goalReached: false,
      haltedReason: null,
    });
  }

  return {
    steps,
    initialFacts: uniqueInitial,
    finalWorkingMemory: Array.from(wm),
    derivedFacts,
    firedRuleIds,
    skippedCycleRuleIds: Array.from(skippedCycleSet),
    goal: normalizedGoal,
    goalReached,
    haltedReason,
    iterationCount,
  };
}

// ---------------------------------------------------------------------------
// Backward Chaining (후방향 추론) with strict visited cycle guard & step cap
// ---------------------------------------------------------------------------

export type BackwardNodeStatus =
  | 'proving'
  | 'fact-match'
  | 'proven'
  | 'failed'
  | 'cycle-blocked'
  | 'limit-reached';

export type BackwardHaltedReason =
  | 'proved'
  | 'failed'
  | 'cycle-blocked'
  | 'max-steps';

export interface BackwardStep {
  readonly stepIndex: number;
  readonly code: string;
  readonly description: string;
  readonly goalStack: readonly string[];
  readonly currentGoal: string;
  readonly matchedRule: InferenceRule | null;
  readonly status: BackwardNodeStatus;
  readonly cycleDetected: boolean;
  readonly provenFacts: readonly string[];
  readonly failedGoals: readonly string[];
  readonly cycleBlockedGoals: readonly string[];
  readonly visitedGoals: readonly string[];
}

export interface ProofTreeNode {
  readonly id: string;
  readonly goal: string;
  readonly ruleId: string | null;
  readonly status:
    | 'fact-match'
    | 'proven'
    | 'failed'
    | 'cycle-blocked'
    | 'limit-reached';
  readonly children: readonly ProofTreeNode[];
}

export interface BackwardChainingResult {
  readonly steps: readonly BackwardStep[];
  readonly goal: string;
  readonly proved: boolean;
  readonly cycleDetected: boolean;
  readonly cycleBlockedGoals: readonly string[];
  readonly haltedReason: BackwardHaltedReason;
  readonly provenFacts: readonly string[];
  readonly usedRuleIds: readonly string[];
  readonly proofTree: ProofTreeNode;
}

export function runBackwardChaining(
  rules: readonly InferenceRule[],
  initialFacts: readonly string[],
  goal: string,
  labelOf: (factId: string) => string = (id) => id,
  maxSteps: number = MAX_INFERENCE_STEPS,
): BackwardChainingResult {
  const safeMaxSteps = Number.isFinite(maxSteps)
    ? Math.max(1, Math.min(MAX_INFERENCE_STEPS, Math.floor(maxSteps)))
    : MAX_INFERENCE_STEPS;

  const initialSet = new Set<string>(initialFacts);
  const provenSet = new Set<string>(initialFacts);
  const failedSet = new Set<string>();
  const cycleBlockedSet = new Set<string>();
  const usedRuleSet = new Set<string>();
  const visited = new Set<string>();
  const steps: BackwardStep[] = [];

  let cycleDetected = false;
  let limitReached = false;
  let nodeSeq = 0;

  const nextNodeId = () => {
    nodeSeq += 1;
    return `node-${nodeSeq}`;
  };

  const pushStep = (entry: {
    code: string;
    description: string;
    goalStack: readonly string[];
    currentGoal: string;
    matchedRule: InferenceRule | null;
    status: BackwardNodeStatus;
  }) => {
    if (steps.length >= safeMaxSteps) {
      limitReached = true;
      return;
    }
    if (steps.length === safeMaxSteps - 1 && entry.status === 'proving') {
      limitReached = true;
      steps.push({
        stepIndex: steps.length,
        code: 'LIMIT',
        description: `최대 추론 단계(${safeMaxSteps}단계) 상한에 도달하여 후방향 탐색을 안전하게 중단했습니다.`,
        goalStack: entry.goalStack,
        currentGoal: entry.currentGoal,
        matchedRule: entry.matchedRule,
        status: 'limit-reached',
        cycleDetected,
        provenFacts: Array.from(provenSet),
        failedGoals: Array.from(failedSet),
        cycleBlockedGoals: Array.from(cycleBlockedSet),
        visitedGoals: Array.from(visited),
      });
      return;
    }
    steps.push({
      stepIndex: steps.length,
      code: entry.code,
      description: entry.description,
      goalStack: entry.goalStack,
      currentGoal: entry.currentGoal,
      matchedRule: entry.matchedRule,
      status: entry.status,
      cycleDetected,
      provenFacts: Array.from(provenSet),
      failedGoals: Array.from(failedSet),
      cycleBlockedGoals: Array.from(cycleBlockedSet),
      visitedGoals: Array.from(visited),
    });
  };

  function prove(
    targetGoal: string,
    stack: readonly string[],
  ): { ok: boolean; node: ProofTreeNode; sawCycle: boolean } {
    if (limitReached || stack.length >= safeMaxSteps) {
      limitReached = true;
      return {
        ok: false,
        sawCycle: false,
        node: {
          id: nextNodeId(),
          goal: targetGoal,
          ruleId: null,
          status: 'limit-reached',
          children: [],
        },
      };
    }

    const activeStack = [...stack, targetGoal];

    // Strict cycle detection via active visited set
    if (visited.has(targetGoal)) {
      cycleDetected = true;
      cycleBlockedSet.add(targetGoal);
      pushStep({
        code: 'CYCLE',
        description: `순환 탐지: "${labelOf(targetGoal)}"은(는) 이미 증명 중인 목표(visited)이므로 무한 루프를 차단했습니다.`,
        goalStack: activeStack,
        currentGoal: targetGoal,
        matchedRule: null,
        status: 'cycle-blocked',
      });
      return {
        ok: false,
        sawCycle: true,
        node: {
          id: nextNodeId(),
          goal: targetGoal,
          ruleId: null,
          status: 'cycle-blocked',
          children: [],
        },
      };
    }

    // Known initial or already-proven fact
    if (provenSet.has(targetGoal)) {
      const origin = initialSet.has(targetGoal) ? '초기 사실' : '이미 증명된 사실';
      pushStep({
        code: 'FACT',
        description: `"${labelOf(targetGoal)}"은(는) ${origin}과 일치하여 즉시 참으로 확인되었습니다.`,
        goalStack: activeStack,
        currentGoal: targetGoal,
        matchedRule: null,
        status: 'fact-match',
      });
      return {
        ok: true,
        sawCycle: false,
        node: {
          id: nextNodeId(),
          goal: targetGoal,
          ruleId: null,
          status: 'fact-match',
          children: [],
        },
      };
    }

    visited.add(targetGoal);

    const candidateRules = rules.filter(
      (rule) => rule.conclusion === targetGoal,
    );

    if (candidateRules.length === 0) {
      failedSet.add(targetGoal);
      pushStep({
        code: 'FAIL',
        description: `"${labelOf(targetGoal)}"을(를) 도출할 규칙도 초기 사실도 없어 증명에 실패했습니다.`,
        goalStack: activeStack,
        currentGoal: targetGoal,
        matchedRule: null,
        status: 'failed',
      });
      visited.delete(targetGoal);
      return {
        ok: false,
        sawCycle: false,
        node: {
          id: nextNodeId(),
          goal: targetGoal,
          ruleId: null,
          status: 'failed',
          children: [],
        },
      };
    }

    let lastChildren: ProofTreeNode[] = [];
    let lastRuleId: string | null = null;
    let sawCycleInAnyRule = false;

    for (const rule of candidateRules) {
      if (limitReached) {
        break;
      }
      const condText = rule.conditions.map(labelOf).join(', ');
      pushStep({
        code: rule.id,
        description: `목표 "${labelOf(targetGoal)}" 증명을 위해 규칙 ${rule.id} 선택 → 하위 목표 [${condText}] 확인.`,
        goalStack: activeStack,
        currentGoal: targetGoal,
        matchedRule: rule,
        status: 'proving',
      });

      if (limitReached) {
        break;
      }

      const ruleChildren: ProofTreeNode[] = [];
      let allMet = true;

      for (const cond of rule.conditions) {
        const sub = prove(cond, activeStack);
        ruleChildren.push(sub.node);
        if (sub.sawCycle) {
          sawCycleInAnyRule = true;
        }
        if (!sub.ok) {
          allMet = false;
          break;
        }
      }

      lastChildren = ruleChildren;
      lastRuleId = rule.id;

      if (allMet) {
        provenSet.add(targetGoal);
        usedRuleSet.add(rule.id);
        failedSet.delete(targetGoal);
        pushStep({
          code: `${rule.id}✓`,
          description: `규칙 ${rule.id}의 모든 하위 목표가 참이므로 "${labelOf(targetGoal)}" 증명에 성공했습니다.`,
          goalStack: activeStack,
          currentGoal: targetGoal,
          matchedRule: rule,
          status: 'proven',
        });
        visited.delete(targetGoal);
        return {
          ok: true,
          sawCycle: sawCycleInAnyRule,
          node: {
            id: nextNodeId(),
            goal: targetGoal,
            ruleId: rule.id,
            status: 'proven',
            children: ruleChildren,
          },
        };
      }
    }

    if (!limitReached) {
      failedSet.add(targetGoal);
      const reasonText = sawCycleInAnyRule
        ? '순환이 차단되어'
        : '후보 규칙의 조건이 충족되지 않아';
      pushStep({
        code: 'FAIL',
        description: `${reasonText} 목표 "${labelOf(targetGoal)}" 증명에 실패했습니다.`,
        goalStack: activeStack,
        currentGoal: targetGoal,
        matchedRule: null,
        status: 'failed',
      });
    }

    visited.delete(targetGoal);
    return {
      ok: false,
      sawCycle: sawCycleInAnyRule,
      node: {
        id: nextNodeId(),
        goal: targetGoal,
        ruleId: lastRuleId,
        status: limitReached
          ? 'limit-reached'
          : sawCycleInAnyRule
            ? 'cycle-blocked'
            : 'failed',
        children: lastChildren,
      },
    };
  }

  const root = prove(goal, []);

  const haltedReason: BackwardHaltedReason = root.ok
    ? 'proved'
    : limitReached
      ? 'max-steps'
      : cycleDetected
        ? 'cycle-blocked'
        : 'failed';

  return {
    steps,
    goal,
    proved: root.ok,
    cycleDetected,
    cycleBlockedGoals: Array.from(cycleBlockedSet),
    haltedReason,
    provenFacts: Array.from(provenSet),
    usedRuleIds: Array.from(usedRuleSet),
    proofTree: root.node,
  };
}

// ---------------------------------------------------------------------------
// Part 2: Safe Propositional Logic AST Parser & Truth Table Evaluator
// Pure recursive-descent AST evaluator without dynamic code execution
// ---------------------------------------------------------------------------

export type LogicVar = 'P' | 'Q' | 'R';
export type BinaryConnective = 'and' | 'or' | 'imp' | 'iff';
export type FormulaClassification =
  | 'tautology'
  | 'contradiction'
  | 'contingency';

export type LogicAst =
  | { readonly type: 'var'; readonly name: LogicVar }
  | { readonly type: 'not'; readonly operand: LogicAst }
  | {
      readonly type: 'bin';
      readonly op: BinaryConnective;
      readonly left: LogicAst;
      readonly right: LogicAst;
    };

export const CONNECTIVE_SYMBOL: Readonly<Record<BinaryConnective, string>> = {
  and: '∧',
  or: '∨',
  imp: '→',
  iff: '↔',
};

export const CONNECTIVE_LABEL: Readonly<Record<BinaryConnective, string>> = {
  and: '논리곱 (∧ · AND)',
  or: '논리합 (∨ · OR)',
  imp: '조건 (→ · IF-THEN)',
  iff: '쌍조건 (↔ · IFF)',
};

type Token =
  | { kind: 'var'; value: LogicVar }
  | { kind: 'not' }
  | { kind: 'op'; op: BinaryConnective }
  | { kind: 'lparen' }
  | { kind: 'rparen' };

function tokenizeFormula(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === 'P' || ch === 'Q' || ch === 'R') {
      tokens.push({ kind: 'var', value: ch });
      i += 1;
      continue;
    }
    if (ch === '¬' || ch === '!' || ch === '~') {
      tokens.push({ kind: 'not' });
      i += 1;
      continue;
    }
    if (ch === '∧' || ch === '&') {
      tokens.push({ kind: 'op', op: 'and' });
      i += 1;
      continue;
    }
    if (ch === '∨' || ch === '|') {
      tokens.push({ kind: 'op', op: 'or' });
      i += 1;
      continue;
    }
    if (ch === '→') {
      tokens.push({ kind: 'op', op: 'imp' });
      i += 1;
      continue;
    }
    if (ch === '-' && input[i + 1] === '>') {
      tokens.push({ kind: 'op', op: 'imp' });
      i += 2;
      continue;
    }
    if (ch === '↔') {
      tokens.push({ kind: 'op', op: 'iff' });
      i += 1;
      continue;
    }
    if (ch === '<' && input[i + 1] === '-' && input[i + 2] === '>') {
      tokens.push({ kind: 'op', op: 'iff' });
      i += 3;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported token in logic formula: "${ch}"`);
  }
  return tokens;
}

export function parseLogicFormula(expression: string): LogicAst {
  const tokens = tokenizeFormula(expression);
  if (tokens.length === 0) {
    throw new Error('Empty logic formula');
  }
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => {
    const tok = tokens[pos];
    pos += 1;
    return tok;
  };

  function parseIff(): LogicAst {
    let left = parseImp();
    while (true) {
      const next = peek();
      if (next && next.kind === 'op' && next.op === 'iff') {
        consume();
        const right = parseImp();
        left = { type: 'bin', op: 'iff', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseImp(): LogicAst {
    const left = parseOr();
    const next = peek();
    if (next && next.kind === 'op' && next.op === 'imp') {
      consume();
      const right = parseImp();
      return { type: 'bin', op: 'imp', left, right };
    }
    return left;
  }

  function parseOr(): LogicAst {
    let left = parseAnd();
    while (true) {
      const next = peek();
      if (next && next.kind === 'op' && next.op === 'or') {
        consume();
        const right = parseAnd();
        left = { type: 'bin', op: 'or', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseAnd(): LogicAst {
    let left = parseUnary();
    while (true) {
      const next = peek();
      if (next && next.kind === 'op' && next.op === 'and') {
        consume();
        const right = parseUnary();
        left = { type: 'bin', op: 'and', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): LogicAst {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of logic formula');
    }
    if (tok.kind === 'not') {
      consume();
      return { type: 'not', operand: parseUnary() };
    }
    if (tok.kind === 'lparen') {
      consume();
      const inner = parseIff();
      const closing = peek();
      if (!closing || closing.kind !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return inner;
    }
    if (tok.kind === 'var') {
      consume();
      return { type: 'var', name: tok.value };
    }
    throw new Error('Unexpected operator in logic formula');
  }

  const ast = parseIff();
  if (pos !== tokens.length) {
    throw new Error('Unexpected trailing tokens in logic formula');
  }
  return ast;
}

export function evalLogicAst(
  ast: LogicAst,
  env: Readonly<Record<LogicVar, boolean>>,
): boolean {
  if (ast.type === 'var') {
    return env[ast.name];
  }
  if (ast.type === 'not') {
    return !evalLogicAst(ast.operand, env);
  }
  const left = evalLogicAst(ast.left, env);
  const right = evalLogicAst(ast.right, env);
  if (ast.op === 'and') {
    return left && right;
  }
  if (ast.op === 'or') {
    return left || right;
  }
  if (ast.op === 'imp') {
    return !left || right;
  }
  return left === right;
}

export function formatLogicAst(ast: LogicAst, isRoot = true): string {
  if (ast.type === 'var') {
    return ast.name;
  }
  if (ast.type === 'not') {
    if (ast.operand.type === 'bin') {
      return `¬(${formatLogicAst(ast.operand, true)})`;
    }
    return `¬${formatLogicAst(ast.operand, false)}`;
  }
  const text = `${formatLogicAst(ast.left, false)} ${CONNECTIVE_SYMBOL[ast.op]} ${formatLogicAst(ast.right, false)}`;
  return isRoot ? text : `(${text})`;
}

export function collectLogicVariables(ast: LogicAst): readonly LogicVar[] {
  const found = new Set<LogicVar>();
  const walk = (node: LogicAst) => {
    if (node.type === 'var') {
      found.add(node.name);
      return;
    }
    if (node.type === 'not') {
      walk(node.operand);
      return;
    }
    walk(node.left);
    walk(node.right);
  };
  walk(ast);
  const order: readonly LogicVar[] = ['P', 'Q', 'R'];
  return order.filter((v) => found.has(v));
}

export interface SubExpressionColumn {
  readonly label: string;
  readonly ast: LogicAst;
  readonly isFinal: boolean;
}

export function collectSubExpressionColumns(
  root: LogicAst,
): readonly SubExpressionColumn[] {
  const seen = new Set<string>();
  const list: { label: string; ast: LogicAst }[] = [];

  const walk = (node: LogicAst) => {
    if (node.type === 'var') {
      return;
    }
    if (node.type === 'not') {
      walk(node.operand);
    } else {
      walk(node.left);
      walk(node.right);
    }
    const label = formatLogicAst(node, true);
    if (!seen.has(label)) {
      seen.add(label);
      list.push({ label, ast: node });
    }
  };

  walk(root);
  if (list.length === 0) {
    const label = formatLogicAst(root, true);
    list.push({ label, ast: root });
  }

  return list.map((item, idx) => ({
    label: item.label,
    ast: item.ast,
    isFinal: idx === list.length - 1,
  }));
}

export interface TruthTableRow {
  readonly env: Readonly<Record<LogicVar, boolean>>;
  readonly varValues: readonly boolean[];
  readonly subValues: readonly boolean[];
  readonly result: boolean;
}

export interface TruthTableResult {
  readonly formula: string;
  readonly variables: readonly LogicVar[];
  readonly columns: readonly SubExpressionColumn[];
  readonly rows: readonly TruthTableRow[];
  readonly trueCount: number;
  readonly falseCount: number;
  readonly classification: FormulaClassification;
}

function buildAssignments(
  variables: readonly LogicVar[],
): Readonly<Record<LogicVar, boolean>>[] {
  const rowCount = 1 << variables.length;
  const rows: Record<LogicVar, boolean>[] = [];
  for (let mask = 0; mask < rowCount; mask += 1) {
    const env: Record<LogicVar, boolean> = { P: false, Q: false, R: false };
    for (let vIdx = 0; vIdx < variables.length; vIdx += 1) {
      const bitPos = variables.length - 1 - vIdx;
      env[variables[vIdx]] = ((mask >> bitPos) & 1) === 0;
    }
    rows.push(env);
  }
  return rows;
}

export function evaluateTruthTable(
  expressionOrAst: string | LogicAst,
  forcedVariables?: readonly LogicVar[],
): TruthTableResult {
  const ast =
    typeof expressionOrAst === 'string'
      ? parseLogicFormula(expressionOrAst)
      : expressionOrAst;
  const detectedVars = collectLogicVariables(ast);
  const variables: readonly LogicVar[] =
    forcedVariables && forcedVariables.length > 0
      ? (['P', 'Q', 'R'] as const).filter(
          (v) => forcedVariables.includes(v) || detectedVars.includes(v),
        )
      : detectedVars;

  const columns = collectSubExpressionColumns(ast);
  const assignments = buildAssignments(variables);

  let trueCount = 0;
  const rows: TruthTableRow[] = assignments.map((env) => {
    const varValues = variables.map((v) => env[v]);
    const subValues = columns.map((col) => evalLogicAst(col.ast, env));
    const result = subValues[subValues.length - 1];
    if (result) {
      trueCount += 1;
    }
    return { env, varValues, subValues, result };
  });

  const falseCount = rows.length - trueCount;
  const classification: FormulaClassification =
    trueCount === rows.length
      ? 'tautology'
      : trueCount === 0
        ? 'contradiction'
        : 'contingency';

  return {
    formula: formatLogicAst(ast, true),
    variables,
    columns,
    rows,
    trueCount,
    falseCount,
    classification,
  };
}

export interface EquivalenceRow {
  readonly varValues: readonly boolean[];
  readonly leftValue: boolean;
  readonly rightValue: boolean;
  readonly matches: boolean;
}

export interface EquivalenceResult {
  readonly leftFormula: string;
  readonly rightFormula: string;
  readonly variables: readonly LogicVar[];
  readonly rows: readonly EquivalenceRow[];
  readonly isEquivalent: boolean;
  readonly mismatchCount: number;
}

export function compareFormulaEquivalence(
  leftInput: string | LogicAst,
  rightInput: string | LogicAst,
): EquivalenceResult {
  const leftAst =
    typeof leftInput === 'string' ? parseLogicFormula(leftInput) : leftInput;
  const rightAst =
    typeof rightInput === 'string' ? parseLogicFormula(rightInput) : rightInput;
  const leftVars = collectLogicVariables(leftAst);
  const rightVars = collectLogicVariables(rightAst);
  const variables = (['P', 'Q', 'R'] as const).filter(
    (v) => leftVars.includes(v) || rightVars.includes(v),
  );
  const assignments = buildAssignments(variables);

  let mismatchCount = 0;
  const rows: EquivalenceRow[] = assignments.map((env) => {
    const leftValue = evalLogicAst(leftAst, env);
    const rightValue = evalLogicAst(rightAst, env);
    const matches = leftValue === rightValue;
    if (!matches) {
      mismatchCount += 1;
    }
    return {
      varValues: variables.map((v) => env[v]),
      leftValue,
      rightValue,
      matches,
    };
  });

  return {
    leftFormula: formatLogicAst(leftAst, true),
    rightFormula: formatLogicAst(rightAst, true),
    variables,
    rows,
    isEquivalent: mismatchCount === 0,
    mismatchCount,
  };
}

export interface BuilderConfig {
  readonly outerNegate: boolean;
  readonly leftVar: 'P' | 'Q';
  readonly leftNegate: boolean;
  readonly op: BinaryConnective;
  readonly rightVar: 'P' | 'Q';
  readonly rightNegate: boolean;
}

export const DEFAULT_BUILDER_CONFIG: BuilderConfig = {
  outerNegate: false,
  leftVar: 'P',
  leftNegate: false,
  op: 'imp',
  rightVar: 'Q',
  rightNegate: false,
};

export function buildTwoVarAst(config: BuilderConfig): LogicAst {
  const leftBase: LogicAst = { type: 'var', name: config.leftVar };
  const rightBase: LogicAst = { type: 'var', name: config.rightVar };
  const left: LogicAst = config.leftNegate
    ? { type: 'not', operand: leftBase }
    : leftBase;
  const right: LogicAst = config.rightNegate
    ? { type: 'not', operand: rightBase }
    : rightBase;
  const core: LogicAst = { type: 'bin', op: config.op, left, right };
  return config.outerNegate ? { type: 'not', operand: core } : core;
}

export interface LogicFormulaPreset {
  readonly id: string;
  readonly label: string;
  readonly expression: string;
  readonly description: string;
  readonly varCount: 1 | 2 | 3;
  readonly equivalencePair?: {
    readonly left: string;
    readonly right: string;
    readonly note: string;
  };
}

export const LOGIC_FORMULA_PRESETS: readonly LogicFormulaPreset[] = [
  {
    id: 'not-p',
    label: '부정 (¬P)',
    expression: '¬P',
    description: '명제 P의 참·거짓을 반대로 뒤집습니다.',
    varCount: 1,
  },
  {
    id: 'and-pq',
    label: '논리곱 (P ∧ Q)',
    expression: 'P ∧ Q',
    description: 'P와 Q가 모두 참(T)일 때만 참이 됩니다.',
    varCount: 2,
  },
  {
    id: 'or-pq',
    label: '논리합 (P ∨ Q)',
    expression: 'P ∨ Q',
    description: 'P와 Q 중 하나 이상 참(T)이면 참이 됩니다.',
    varCount: 2,
  },
  {
    id: 'imp-pq',
    label: '조건 명제 (P → Q)',
    expression: 'P → Q',
    description:
      '전건 P가 참이고 후건 Q가 거짓일 때만 거짓(F)입니다. (¬P ∨ Q와 동치)',
    varCount: 2,
    equivalencePair: {
      left: 'P → Q',
      right: '¬P ∨ Q',
      note: '조건 명제 P → Q는 모든 진리값 조합에서 ¬P ∨ Q와 같은 결과를 냅니다.',
    },
  },
  {
    id: 'iff-pq',
    label: '쌍조건 (P ↔ Q)',
    expression: 'P ↔ Q',
    description: 'P와 Q의 진리값이 서로 같을 때만 참(T)이 됩니다.',
    varCount: 2,
    equivalencePair: {
      left: 'P ↔ Q',
      right: '(P → Q) ∧ (Q → P)',
      note: '쌍조건 명제는 양방향 조건 명제의 논리곱과 동치입니다.',
    },
  },
  {
    id: 'demorgan-and',
    label: '드모르간 법칙',
    expression: '¬(P ∧ Q) ↔ (¬P ∨ ¬Q)',
    description:
      '논리곱의 부정은 각 명제의 부정의 논리합과 항상 같은 진리값을 가집니다.',
    varCount: 2,
    equivalencePair: {
      left: '¬(P ∧ Q)',
      right: '¬P ∨ ¬Q',
      note: '드모르간 제1법칙: 4개 행 모두 일치하는 항진 동치입니다.',
    },
  },
  {
    id: 'contrapositive',
    label: '대우 동치',
    expression: '(P → Q) ↔ (¬Q → ¬P)',
    description: '원 명제 P → Q와 그 대우 ¬Q → ¬P는 논리적으로 항상 동치입니다.',
    varCount: 2,
    equivalencePair: {
      left: 'P → Q',
      right: '¬Q → ¬P',
      note: '대우는 동치이지만, 역(Q → P)과 이(¬P → ¬Q)는 항상 동치가 아닙니다.',
    },
  },
  {
    id: 'contradiction',
    label: '모순 명제 (P ∧ ¬P)',
    expression: 'P ∧ ¬P',
    description: '어떤 진리값을 대입해도 항상 거짓(F)이 되는 모순 명제입니다.',
    varCount: 1,
  },
  {
    id: 'syllogism',
    label: '삼단논법 (3변수 · 8행)',
    expression: '((P → Q) ∧ (Q → R)) → (P → R)',
    description:
      'P→Q와 Q→R이 참이면 P→R도 반드시 참이 되는 연역 추론 법칙(8행 항진)입니다.',
    varCount: 3,
  },
  {
    id: 'distributive',
    label: '분배 법칙 (3변수 · 8행)',
    expression: '(P ∧ (Q ∨ R)) ↔ ((P ∧ Q) ∨ (P ∧ R))',
    description: '논리곱이 논리합에 대해 분배됨을 8행 진리표로 확인합니다.',
    varCount: 3,
    equivalencePair: {
      left: 'P ∧ (Q ∨ R)',
      right: '(P ∧ Q) ∨ (P ∧ R)',
      note: '3변수 8개 진리값 조합 모두에서 좌변과 우변이 일치합니다.',
    },
  },
];

export function getLogicFormulaPreset(id: string): LogicFormulaPreset {
  return (
    LOGIC_FORMULA_PRESETS.find((preset) => preset.id === id) ??
    LOGIC_FORMULA_PRESETS.find((preset) => preset.id === 'demorgan-and') ??
    LOGIC_FORMULA_PRESETS[0]
  );
}

export function getClassificationLabel(
  classification: FormulaClassification,
): string {
  if (classification === 'tautology') {
    return '항진 명제 (Tautology)';
  }
  if (classification === 'contradiction') {
    return '모순 명제 (Contradiction)';
  }
  return '우연 명제 (Contingency)';
}

// ---------------------------------------------------------------------------
// Part 3: Other Knowledge Representations Comparison ([group 2-1-E])
// ---------------------------------------------------------------------------

export interface KnowledgeRepresentationItem {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly coreStructure: string;
  readonly example: string;
  readonly strength: string;
  readonly limitation: string;
}

export const KNOWLEDGE_REPRESENTATIONS: readonly KnowledgeRepresentationItem[] =
  [
    {
      id: 'semantic-network',
      name: '의미망',
      englishName: 'Semantic Network',
      coreStructure: '개념(노드)과 관계(방향 간선: is-a, has-a 등)의 그래프',
      example: '펭귄 —(is-a)→ 조류 —(has-a)→ 깃털',
      strength: '개념 간 연결과 속성 상속을 직관적으로 시각화할 수 있음',
      limitation: '예외(날지 못하는 새)나 복잡한 논리 조건 표현이 까다로움',
    },
    {
      id: 'frame',
      name: '프레임',
      englishName: 'Frame',
      coreStructure: '대상별 슬롯(속성)·값·기본값·절차를 묶은 구조화된 틀',
      example: '학생 프레임 { 학년: 2, 소속: 정보동아리, 기본값_출석: true }',
      strength: '정형화된 객체 정보와 기본값(default) 추론에 효율적임',
      limitation: '새로운 관계나 비정형 상황을 유연하게 확장하기 어려움',
    },
    {
      id: 'ontology',
      name: '온톨로지',
      englishName: 'Ontology',
      coreStructure: '특정 분야의 개념 계층·관계·제약(공리)을 정의한 공유 명세',
      example: '의료 지식 그래프에서 질병–증상–치료법 간 공식 관계와 제약 정의',
      strength: '기계가 의미를 해석·공유하고 일관성 검증 및 자동 추론 가능',
      limitation: '초기 설계 비용이 크고 전문가 합의 및 유지보수가 필요함',
    },
    {
      id: 'rule-based',
      name: '규칙 기반',
      englishName: 'Rule-Based (IF-THEN)',
      coreStructure: '사실(작업 기억) + 조건-결론 생성 규칙(지식 베이스)',
      example: 'IF 포유류 ∧ 수영함 THEN 고래',
      strength: '추론 근거(발화된 규칙)를 사람에게 투명하게 설명 가능',
      limitation: '규칙 수가 많아지면 충돌·순환 관리가 어렵고 예외에 취약함',
    },
    {
      id: 'logic',
      name: '논리 표현',
      englishName: 'Propositional / Predicate Logic',
      coreStructure: '명제·술어·논리 연산자(¬, ∧, ∨, →, ↔)와 형식 추론 규칙',
      example: '((P → Q) ∧ (Q → R)) → (P → R)',
      strength: '엄밀한 수학적 의미와 타당성(진리표·증명) 검증을 보장함',
      limitation: '불확실한 확률 정보나 모호한 일상 언어를 그대로 담기 어려움',
    },
  ];

// ---------------------------------------------------------------------------
// Part 4: Turing Test Blind Dialogue Cases (100% Server-Less, C5)
// ---------------------------------------------------------------------------

export type ParticipantLabel = 'A' | 'B';
export type TuringChoice = 'A' | 'B' | 'undecided';

export type ClueTagId =
  | 'keyword-echo'
  | 'context-drop'
  | 'common-sense'
  | 'natural-metaphor'
  | 'off-topic'
  | 'empathy';

export interface ClueTagDefinition {
  readonly id: ClueTagId;
  readonly label: string;
}

export const CLUE_TAGS: readonly ClueTagDefinition[] = [
  { id: 'keyword-echo', label: '키워드 반사' },
  { id: 'context-drop', label: '맥락 누락' },
  { id: 'common-sense', label: '상식 추론' },
  { id: 'natural-metaphor', label: '자연스러운 은유' },
  { id: 'off-topic', label: '동문서답' },
  { id: 'empathy', label: '감정 이해' },
];

export interface TuringTurnClue {
  readonly target: ParticipantLabel;
  readonly tag: ClueTagId;
  readonly note: string;
}

export interface TuringTurn {
  readonly turnNumber: number;
  readonly interrogator: string;
  readonly responseA: string;
  readonly responseB: string;
  readonly clue?: TuringTurnClue;
}

export interface TuringDialogueCase {
  readonly index: number;
  readonly id: string;
  readonly title: string;
  readonly focus: string;
  readonly promptSummary: string;
  readonly humanLabel: ParticipantLabel;
  readonly botLabel: ParticipantLabel;
  readonly botStrategy: string;
  readonly recommendedTags: readonly ClueTagId[];
  readonly explanation: string;
  readonly turns: readonly TuringTurn[];
}

export const TURING_DIALOGUE_CASES: readonly TuringDialogueCase[] = [
  {
    index: 0,
    id: 'idiom-metaphor',
    title: '사례 1 · 일상 은유와 관용 표현',
    focus: '비유적 의미 해석 vs 표면 단어(불·발등) 패턴 매칭',
    promptSummary: '"시험 전날 발등에 불이 떨어졌다"',
    humanLabel: 'B',
    botLabel: 'A',
    botStrategy: '위험 단어("불", "시험") 키워드 검출 + 고정 템플릿 응답',
    recommendedTags: ['keyword-echo', 'natural-metaphor'],
    explanation:
      '참여자 A는 "발등에 불이 떨어졌다"와 "벼락치기"를 글자 그대로의 화재·기상 현상으로 처리하거나 질문을 그대로 되묻는 규칙 기반 패턴을 보였습니다. 참여자 B는 시간이 촉박한 시험 전날의 상황과 공부 우선순위를 자연스럽게 이해했습니다.',
    turns: [
      {
        turnNumber: 1,
        interrogator: '내일이 정보 시험인데 지금 완전 발등에 불이 떨어졌어.',
        responseA: '발등에 불이 떨어지셨군요! 화상 위험이 있으니 즉시 찬물로 식히고 안전을 확인하세요.',
        responseB: '아이고, 밤샘 각이네. 범위 중에 제일 자신 없는 단원이 뭐야?',
        clue: {
          target: 'A',
          tag: 'keyword-echo',
          note: '"불"이라는 표면 키워드에 반응해 관용 표현을 실제 화재로 오인했습니다.',
        },
      },
      {
        turnNumber: 2,
        interrogator: '아니, 진짜 불이 난 게 아니라 시간이 너무 촉박해서 벼락치기 중이야.',
        responseA: '시간이 촉박해서 벼락치기 중이시라니, 왜 그렇게 느끼시나요?',
        responseB: '그럴 땐 교과서 전체 다 보기보다 선생님 프린트랑 기출 예제부터 훑는 게 낫더라.',
        clue: {
          target: 'A',
          tag: 'keyword-echo',
          note: '사용자 문장을 그대로 복사해 "왜 그렇게 느끼시나요?"로 되묻는 ELIZA식 반문입니다.',
        },
      },
      {
        turnNumber: 3,
        interrogator: '지금 새벽 1시인데 진리표까지 다 보고 자는 게 맞을까?',
        responseA: '새벽 1시와 진리표에 대해 더 자세히 말씀해 주시겠어요?',
        responseB: '진리표 기본 연산자 5개만 20분 정리하고 최소 4시간은 자. 졸리면 실수가 더 커.',
        clue: {
          target: 'B',
          tag: 'natural-metaphor',
          note: '시간 제약·수면·시험 전략을 종합해 현실적인 조언을 제시했습니다.',
        },
      },
      {
        turnNumber: 4,
        interrogator: '고마워, 이번엔 진짜 마음을 단단히 먹어야겠어.',
        responseA: '무엇을 드실 계획이신가요? 밤늦게 단단한 음식을 먹으면 소화에 부담이 됩니다.',
        responseB: '화이팅! 내일 끝나면 맛있는 거 먹고 푹 쉬어.',
        clue: {
          target: 'A',
          tag: 'off-topic',
          note: '"마음을 먹다"의 "먹다" 키워드만 보고 음식 섭취로 오인한 동문서답입니다.',
        },
      },
    ],
  },
  {
    index: 1,
    id: 'winograd-pronoun',
    title: '사례 2 · 모호한 지시어(대명사 해소)',
    focus: '위노그라드 스키마 스타일 문맥 추론 ("그것"이 가리키는 대상)',
    promptSummary: '"트로피가 가방에 안 들어갔다, 너무 커서 / 너무 작아서"',
    humanLabel: 'A',
    botLabel: 'B',
    botStrategy: '직전 명사("가방")를 무조건 대명사 선행사로 고정하는 단순 규칙',
    recommendedTags: ['common-sense', 'context-drop'],
    explanation:
      '문장 끝의 형용사 한 단어("커서" vs "작아서")만 바뀌어도 대명사가 가리키는 대상이 트로피에서 가방으로 달라집니다. 참여자 A는 공간 크기 상식으로 정확히 구분했지만, 참여자 B는 두 경우 모두 기계적으로 같은 명사를 지목했습니다.',
    turns: [
      {
        turnNumber: 1,
        interrogator: '"트로피가 가방에 안 들어갔다. 그것이 너무 컸기 때문이다." 여기서 "그것"은 뭐야?',
        responseA: '트로피지. 안에 넣으려는 물건이 가방보다 크니까 못 들어간 거잖아.',
        responseB: '문장에서 바로 앞에 나온 "가방"을 가리키는 것으로 보입니다.',
        clue: {
          target: 'B',
          tag: 'context-drop',
          note: '물리적 포함 관계를 이해하지 못하고 거리상 가장 가까운 명사("가방")만 선택했습니다.',
        },
      },
      {
        turnNumber: 2,
        interrogator: '그럼 "그것이 너무 작았기 때문이다"로 바꾸면?',
        responseA: '그때는 가방이야. 담는 통이 작아서 트로피를 못 넣은 셈이니까.',
        responseB: '네, 바뀐 문장에서도 앞의 핵심 명사인 "가방"을 가리킵니다. 흥미로운 문장이네요.',
        clue: {
          target: 'A',
          tag: 'common-sense',
          note: '형용사 변화에 따라 "담는 대상(가방)"과 "담기는 대상(트로피)"의 역할을 정확히 반전했습니다.',
        },
      },
      {
        turnNumber: 3,
        interrogator: '그럼 실제로 트로피를 집에 가져가려면 어떻게 하면 좋을까?',
        responseA: '가방 지퍼 안 닫혀도 튼튼한 에코백이나 종이쇼핑백에 뽁뽁이 감아서 들고 가야지.',
        responseB: '트로피를 가방에 넣는 문제에 대해 어떤 해결책을 원하시나요?',
        clue: {
          target: 'B',
          tag: 'keyword-echo',
          note: '실용적 해결책을 제시하지 못하고 질문을 되돌려 보냅니다.',
        },
      },
      {
        turnNumber: 4,
        interrogator: '비도 오는데 종이쇼핑백은 괜찮을까?',
        responseA: '아, 비 오면 젖어서 밑이 터질 수 있겠다. 비닐봉지 한 겹 씌우거나 우산 챙겨.',
        responseB: '종이쇼핑백은 가볍고 보관하기 좋은 도구입니다.',
        clue: {
          target: 'B',
          tag: 'context-drop',
          note: '"비"라는 새로운 조건이 종이 재질에 미치는 영향을 연결하지 못했습니다.',
        },
      },
    ],
  },
  {
    index: 2,
    id: 'context-memory',
    title: '사례 3 · 이전 대화 맥락 기억과 수정',
    focus: '약속 조건 변경(알레르기·시간 수정)의 누적 반영 여부',
    promptSummary: '동아리 간식 주문 조건이 대화 중 바뀌는 상황',
    humanLabel: 'B',
    botLabel: 'A',
    botStrategy: '상태 메모리 없는 1턴 단위 독립 응답(stateless pattern matching)',
    recommendedTags: ['context-drop', 'off-topic'],
    explanation:
      '참여자 A는 직전 턴에서 정정된 알레르기 정보(땅콩 제외)와 변경된 인원·시간을 기억하지 못하고 매 턴을 처음 대화처럼 처리했습니다. 참여자 B는 누적된 제약 조건을 모두 합쳐 모순 없는 결론을 유지했습니다.',
    turns: [
      {
        turnNumber: 1,
        interrogator: '우리 동아리 6명이 금요일 4시에 간식 먹으려는데 메뉴 추천해 줘.',
        responseA: '6명이라면 피자나 샌드위치, 또는 땅콩버터 쿠키 세트를 추천합니다.',
        responseB: '6명이면 김밥이랑 떡볶이 세트나, 먹기 편하게 샌드위치 박스가 깔끔하지.',
      },
      {
        turnNumber: 2,
        interrogator: '아 맞다, 부원 한 명이 견과류 알레르기가 있고 시간도 5시로 밀렸어.',
        responseA: '알레르기가 있으시군요. 건강 관리에 유의하시기 바랍니다.',
        responseB: '오, 중요하네. 그럼 견과류 들어간 빵이나 소스는 빼야겠다. 5시 도착으로 맞추면 되겠네.',
        clue: {
          target: 'A',
          tag: 'context-drop',
          note: '시간 변경(5시)과 메뉴 수정 요청을 놓치고 일반적인 인사말만 출력했습니다.',
        },
      },
      {
        turnNumber: 3,
        interrogator: '방금 한 명이 더 못 온대. 아까 정한 조건대로 다시 정리해 줄래?',
        responseA: '인원 변동이 있었군요. 모임 시간과 인원, 원하시는 메뉴를 알려 주시면 정리해 드리겠습니다.',
        responseB: '그럼 총 5명, 금요일 오후 5시, 견과류 완전 제외 조건으로 주문하면 되겠다!',
        clue: {
          target: 'A',
          tag: 'context-drop',
          note: '1~2턴의 대화 기록을 상태 변수로 유지하지 못해 이미 말한 정보를 다시 묻습니다.',
        },
      },
      {
        turnNumber: 4,
        interrogator: '디저트로 아몬드 브라우니는 추가해도 되겠지?',
        responseA: '브라우니는 인기 있는 달콤한 디저트입니다. 좋은 선택이에요!',
        responseB: '잠깐, 아몬드도 견과류잖아! 알레르기 있는 친구 때문에 플레인이나 과일 컵으로 바꾸자.',
        clue: {
          target: 'A',
          tag: 'off-topic',
          note: '앞서 언급된 견과류 알레르기 제약을 망각하고 위험한 메뉴를 찬성했습니다.',
        },
      },
    ],
  },
  {
    index: 3,
    id: 'physical-commonsense',
    title: '사례 4 · 물리적 상식 추론',
    focus: '일상 사물의 상태 변화(얼음·금속·종이컵) 인과 추론',
    promptSummary: '"얼음을 전자레인지에 3분 돌리면?"',
    humanLabel: 'A',
    botLabel: 'B',
    botStrategy: '조리 키워드 기반 백과사전 문장 조합 및 모호한 일반론',
    recommendedTags: ['common-sense', 'off-topic'],
    explanation:
      '참여자 A는 얼음의 녹음(고체→액체), 금속 포일의 스파크 위험, 넘침 등 물리적 인과관계를 구체적으로 설명했습니다. 참여자 B는 "전자레인지"·"얼음" 단어가 들어간 정형 안내문만 덧붙여 핵심 위험(금속 숟가락)을 놓쳤습니다.',
    turns: [
      {
        turnNumber: 1,
        interrogator: '얼음 한 컵을 전자레인지에 넣고 3분 돌리면 어떻게 돼?',
        responseA: '일단 녹아서 물이 되고, 양이 적으면 꽤 따뜻하거나 뜨거워지겠지. 다만 얼음 자체는 물보다 마이크로파를 덜 흡수해서 처음엔 생각보다 천천히 녹아.',
        responseB: '전자레인지는 음식을 빠르게 데우는 편리한 가전제품입니다. 3분 설정을 사용하셨네요.',
        clue: {
          target: 'B',
          tag: 'off-topic',
          note: '결과 예측 질문에 답하지 않고 기기 정의 문장만 출력했습니다.',
        },
      },
      {
        turnNumber: 2,
        interrogator: '빨리 저어 주려고 쇠숟가락을 꽂은 채로 돌려도 돼?',
        responseA: '절대 안 돼! 금속 넣으면 스파크 튀어서 전자레인지 고장 나거나 불날 수 있어.',
        responseB: '숟가락으로 잘 저어 주시면 내용물이 골고루 섞이는 데 도움이 됩니다.',
        clue: {
          target: 'B',
          tag: 'common-sense',
          note: '"젓다·숟가락" 키워드만 반응해 전자레인지 내부 금속 사용 위험을 전혀 추론하지 못했습니다.',
        },
      },
      {
        turnNumber: 3,
        interrogator: '그럼 종이컵에 뜨거운 물을 가득 담아 냉동실에 바로 넣으면 컵이 그대로 있을까?',
        responseA: '물이 얼면서 부피가 늘어나니까 위가 불룩 올라오거나 컵 옆면이 벌어질 수도 있어. 조금 비워 두는 게 안전해.',
        responseB: '냉동실은 영하의 온도를 유지합니다. 종이컵은 일회용품입니다.',
        clue: {
          target: 'A',
          tag: 'common-sense',
          note: '물의 결빙 시 부피 팽창이라는 일상 물리 상식을 컵 변형과 정확히 연결했습니다.',
        },
      },
      {
        turnNumber: 4,
        interrogator: '오, 아까 쇠숟가락 빼길 잘했네. 고마워!',
        responseA: '진짜 다행이다! 전자레인지 쓸 땐 도자기나 내열 유리인지 한 번씩 확인해.',
        responseB: '감사합니다. 또 다른 쇠숟가락에 대해 궁금한 점이 있으신가요?',
        clue: {
          target: 'B',
          tag: 'keyword-echo',
          note: '대화 마무리에 명사("쇠숟가락")를 슬롯에 그대로 끼워 넣은 부자연스러운 템플릿입니다.',
        },
      },
    ],
  },
  {
    index: 4,
    id: 'empathy-humor',
    title: '사례 5 · 미묘한 감정 공감과 유머',
    focus: '반어법("최고의 하루")과 속상함 뒤의 가벼운 농담 이해',
    promptSummary: '지각·우산 분실 후 "오늘 정말 최고의 하루네 ^^"',
    humanLabel: 'B',
    botLabel: 'A',
    botStrategy: '긍정 단어("최고", "^^") 감성 사전 점수 기반 축하 응답',
    recommendedTags: ['empathy', 'keyword-echo'],
    explanation:
      '참여자 A는 "최고"와 웃는 이모티콘 같은 표면 긍정 토큰만 보고 축하 메시지를 보냈습니다. 참여자 B는 앞선 불운한 사건들과 결합된 반어법임을 파악하고 진심 어린 공감과 가벼운 유머로 답했습니다.',
    turns: [
      {
        turnNumber: 1,
        interrogator: '아침에 버스 놓쳐서 지각하고, 아끼던 우산도 잃어버리고, 점심엔 셔츠에 국물까지 튀었어. 오늘 정말 최고의 하루네 ^^',
        responseA: '최고의 하루를 보내고 계시다니 정말 축하드립니다! 즐거운 일이 계속되길 바랍니다.',
        responseB: '헐… 그 정도면 오늘 하루 액땜 1년 치를 몰아서 한 거 아니야? 진짜 고생했다.',
        clue: {
          target: 'A',
          tag: 'keyword-echo',
          note: '"최고"와 "^^"만 긍정 단어로 분류해 반어법의 정반대 감정을 출력했습니다.',
        },
      },
      {
        turnNumber: 2,
        interrogator: '그나마 하교할 땐 비가 그쳤더라. 우산 없는데 다행이지 뭐.',
        responseA: '비가 그쳤군요. 내일 날씨도 확인해 보시는 것이 좋겠습니다.',
        responseB: '그거라도 다행이다! 하늘이 마지막엔 미안했나 보네.',
        clue: {
          target: 'B',
          tag: 'empathy',
          note: '상대의 기분을 가볍게 풀어 주는 자연스러운 공감과 의인화 유머를 사용했습니다.',
        },
      },
      {
        turnNumber: 3,
        interrogator: '이제 집에 가서 아무것도 안 하고 눕기만 할 거야.',
        responseA: '아무것도 안 하고 눕고 싶으신 특별한 이유가 있으신가요?',
        responseB: '찬성. 셔츠만 먼저 찬물에 살짝 담가 두고 따뜻한 거 마시면서 푹 쉬어.',
        clue: {
          target: 'B',
          tag: 'empathy',
          note: '1턴의 "셔츠에 국물" 맥락까지 챙기며 현실적인 배려를 더했습니다.',
        },
      },
      {
        turnNumber: 4,
        interrogator: '맞다, 국물 얼룩! 말해 줘서 살았다.',
        responseA: '살았다니 다행입니다. 어떤 점이 도움이 되셨나요?',
        responseB: 'ㅋㅋ 내일은 제발 평범하고 조용한 하루이길!',
        clue: {
          target: 'A',
          tag: 'keyword-echo',
          note: '"살았다"에 기계적 패턴을 맞추고 자신이 말하지도 않은 내용을 되묻습니다.',
        },
      },
    ],
  },
];

export interface TuringCaseJudgment {
  readonly choice: TuringChoice | null;
  readonly tags: readonly ClueTagId[];
  readonly revealed: boolean;
}

export interface TuringScoreSummary {
  readonly totalCases: number;
  readonly revealedCount: number;
  readonly decidedCount: number;
  readonly undecidedCount: number;
  readonly correctCount: number;
  readonly accuracyPercent: number | null;
}

export function computeTuringScore(
  judgments: Readonly<Record<number, TuringCaseJudgment>>,
): TuringScoreSummary {
  const totalCases = TURING_DIALOGUE_CASES.length;
  let revealedCount = 0;
  let decidedCount = 0;
  let undecidedCount = 0;
  let correctCount = 0;

  for (const item of TURING_DIALOGUE_CASES) {
    const entry = judgments[item.index];
    if (!entry || !entry.revealed) {
      continue;
    }
    revealedCount += 1;
    if (entry.choice === 'undecided' || entry.choice === null) {
      undecidedCount += 1;
    } else {
      decidedCount += 1;
      if (entry.choice === item.humanLabel) {
        correctCount += 1;
      }
    }
  }

  return {
    totalCases,
    revealedCount,
    decidedCount,
    undecidedCount,
    correctCount,
    accuracyPercent:
      decidedCount > 0 ? Math.round((correctCount / decidedCount) * 100) : null,
  };
}

export function getClueTagLabel(tagId: ClueTagId): string {
  return CLUE_TAGS.find((t) => t.id === tagId)?.label ?? tagId;
}

export function getTuringCase(caseIndex: number): TuringDialogueCase {
  const clamped = Math.max(
    0,
    Math.min(TURING_DIALOGUE_CASES.length - 1, Math.floor(caseIndex)),
  );
  return TURING_DIALOGUE_CASES[clamped];
}

// ---------------------------------------------------------------------------
// Part 5: Prototype-Safe URL / Initial Params Parsers
// ---------------------------------------------------------------------------

export interface RuleInferenceParams {
  readonly direction: InferenceDirection;
  readonly kbId: KnowledgeBaseId;
  readonly goal: string;
  readonly subView: RuleInferenceSubView;
  readonly formulaId: string;
}

export const DEFAULT_RULE_INFERENCE_PARAMS: RuleInferenceParams = {
  direction: 'forward',
  kbId: 'animal',
  goal: 'cheetah',
  subView: 'inference',
  formulaId: 'demorgan-and',
};

const VALID_KB_IDS = new Set<string>(['animal', 'school-rain', 'cycle-demo']);
const VALID_FORMULA_IDS = new Set<string>(
  LOGIC_FORMULA_PRESETS.map((preset) => preset.id),
);

export function parseRuleInferenceParams(raw: unknown): RuleInferenceParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_RULE_INFERENCE_PARAMS };
  }

  const rawDir = getOwn(raw, 'direction');
  const direction: InferenceDirection =
    rawDir === 'backward' ? 'backward' : 'forward';

  const rawKb = getOwn(raw, 'kbId');
  const kbId: KnowledgeBaseId =
    typeof rawKb === 'string' && VALID_KB_IDS.has(rawKb)
      ? (rawKb as KnowledgeBaseId)
      : DEFAULT_RULE_INFERENCE_PARAMS.kbId;

  const kb = getKnowledgeBase(kbId);
  const rawGoal = getOwn(raw, 'goal');
  let goal = kb.defaultGoal;
  if (typeof rawGoal === 'string') {
    if (rawGoal === '' && direction === 'forward') {
      goal = '';
    } else if (kb.goalOptions.includes(rawGoal)) {
      goal = rawGoal;
    }
  }

  const rawSubView = getOwn(raw, 'subView');
  const subView: RuleInferenceSubView =
    rawSubView === 'logic' ? 'logic' : 'inference';

  const rawFormula = getOwn(raw, 'formulaId');
  const formulaId =
    typeof rawFormula === 'string' && VALID_FORMULA_IDS.has(rawFormula)
      ? rawFormula
      : DEFAULT_RULE_INFERENCE_PARAMS.formulaId;

  return {
    direction,
    kbId,
    goal,
    subView,
    formulaId,
  };
}

export interface TuringDialogueParams {
  readonly caseIndex: number;
}

export const DEFAULT_TURING_DIALOGUE_PARAMS: TuringDialogueParams = {
  caseIndex: 0,
};

export function parseTuringDialogueParams(raw: unknown): TuringDialogueParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_TURING_DIALOGUE_PARAMS };
  }

  const rawIdx = getOwn(raw, 'caseIndex');
  let caseIndex = DEFAULT_TURING_DIALOGUE_PARAMS.caseIndex;
  if (typeof rawIdx === 'number' && Number.isFinite(rawIdx)) {
    caseIndex = Math.max(
      0,
      Math.min(TURING_DIALOGUE_CASES.length - 1, Math.trunc(rawIdx)),
    );
  } else if (typeof rawIdx === 'string' && /^\d+$/.test(rawIdx.trim())) {
    const parsed = Number.parseInt(rawIdx.trim(), 10);
    if (Number.isFinite(parsed)) {
      caseIndex = Math.max(
        0,
        Math.min(TURING_DIALOGUE_CASES.length - 1, parsed),
      );
    }
  }

  return { caseIndex };
}
