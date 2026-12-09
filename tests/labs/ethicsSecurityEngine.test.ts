import { StrictMode, createElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ETHICS_DEID_DATASET } from '../../src/content/datasets';
import EthicsSecurityLab from '../../src/labs/ethics-security-lab';
import {
  BIAS_SYNTHETIC_SOURCE_LABEL,
  DEFAULT_BIAS_DEID_PARAMS,
  DEFAULT_ETHICS_CASES_PARAMS,
  ETHICS_SECURITY_SCENARIOS,
  SECURITY_DEFENSE_OPTIONS,
  SECURITY_THREAT_ITEMS,
  computeGroupMetrics,
  computeNextSeed,
  detectMatchingMaskingLevel,
  evaluateDeidentification,
  evaluateScenarioProgress,
  evaluateThreatMatching,
  formatPctPointGap,
  formatPercent,
  getFlagsForMaskingLevel,
  parseBiasDeidParams,
  parseEthicsCasesParams,
  safeAbsDiff,
  safeRate,
  simulateBiasExperiment,
  type EthicsScenarioId,
} from '../../src/labs/ethics-security-lab/engine';
import type { LabExperimentSummary } from '../../src/labs/types';

function assertUniqueSummaryLabels(summary: LabExperimentSummary): void {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

describe('ethics-security-lab pure engine', () => {
  it('runs deterministic seeded bias simulation and widens disparity under skewed minorityRatio and labelBias', () => {
    const runA = simulateBiasExperiment({
      minorityRatio: 0.15,
      labelBias: 0.2,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    const runB = simulateBiasExperiment({
      minorityRatio: 0.15,
      labelBias: 0.2,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    expect(runA).toEqual(runB);
    expect(runA.totalCount).toBe(400);
    expect(runA.minority.count).toBe(60);
    expect(runA.majority.count).toBe(340);

    // Balanced unbiased baseline vs skewed minorityRatio (with labelBias = 0)
    const balanced = simulateBiasExperiment({
      minorityRatio: 0.5,
      labelBias: 0,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    const skewedRatio = simulateBiasExperiment({
      minorityRatio: 0.1,
      labelBias: 0,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    expect(skewedRatio.disparity.fnrGap!).toBeGreaterThan(
      balanced.disparity.fnrGap!,
    );
    expect(skewedRatio.disparity.positiveRateGap!).toBeGreaterThan(
      balanced.disparity.positiveRateGap!,
    );

    // Increasing labelBias widens minority FNR & Positive Rate disparity
    const noLabelBias = simulateBiasExperiment({
      minorityRatio: 0.2,
      labelBias: 0,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    const highLabelBias = simulateBiasExperiment({
      minorityRatio: 0.2,
      labelBias: 0.35,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    expect(highLabelBias.disparity.fnrGap!).toBeGreaterThan(
      noLabelBias.disparity.fnrGap!,
    );
    expect(highLabelBias.disparity.positiveRateGap!).toBeGreaterThan(
      noLabelBias.disparity.positiveRateGap!,
    );

    // computeNextSeed produces a different deterministic positive seed
    const nextSeed = computeNextSeed(42);
    expect(nextSeed).not.toBe(42);
    expect(computeNextSeed(42)).toBe(nextSeed);
    expect(nextSeed).toBeGreaterThanOrEqual(1);
  });

  it('reduces fairness disparity gaps under both reweight and group-threshold mitigations', () => {
    const noneRes = simulateBiasExperiment({
      minorityRatio: 0.15,
      labelBias: 0.25,
      threshold: 0.5,
      mitigation: 'none',
      seed: 42,
    });
    const reweightRes = simulateBiasExperiment({
      minorityRatio: 0.15,
      labelBias: 0.25,
      threshold: 0.5,
      mitigation: 'reweight',
      seed: 42,
    });
    const groupThreshRes = simulateBiasExperiment({
      minorityRatio: 0.15,
      labelBias: 0.25,
      threshold: 0.5,
      mitigation: 'group-threshold',
      seed: 42,
    });

    expect(reweightRes.disparity.fnrGap!).toBeLessThan(
      noneRes.disparity.fnrGap!,
    );
    expect(reweightRes.disparity.positiveRateGap!).toBeLessThan(
      noneRes.disparity.positiveRateGap!,
    );
    expect(reweightRes.minority.accuracy!).toBeGreaterThan(
      noneRes.minority.accuracy!,
    );

    expect(groupThreshRes.minorityThreshold).toBeLessThan(
      groupThreshRes.majorityThreshold,
    );
    expect(groupThreshRes.disparity.fnrGap!).toBeLessThan(
      noneRes.disparity.fnrGap!,
    );
    expect(groupThreshRes.disparity.positiveRateGap!).toBeLessThan(
      noneRes.disparity.positiveRateGap!,
    );
  });

  it('returns null (never NaN or Infinity) on zero denominators and formats as 정의 불가', () => {
    expect(safeRate(0, 0)).toBeNull();
    expect(safeRate(5, 0)).toBeNull();
    expect(safeRate(5, -2)).toBeNull();
    expect(safeRate(Number.NaN, 10)).toBeNull();
    expect(safeRate(3, 6)).toBe(0.5);

    expect(safeAbsDiff(null, 0.5)).toBeNull();
    expect(safeAbsDiff(0.5, null)).toBeNull();
    expect(safeAbsDiff(0.2, 0.7)).toBeCloseTo(0.5, 10);

    expect(formatPercent(null)).toBe('정의 불가');
    expect(formatPercent(Number.NaN)).toBe('정의 불가');
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe('정의 불가');
    expect(formatPercent(0.256)).toBe('25.6%');

    expect(formatPctPointGap(null)).toBe('정의 불가');
    expect(formatPctPointGap(0.123)).toBe('12.3%p');

    // Empty sample array
    const empty = computeGroupMetrics([], 'minority', '빈 집단');
    expect(empty.accuracy).toBeNull();
    expect(empty.fpr).toBeNull();
    expect(empty.fnr).toBeNull();
    expect(empty.positiveRate).toBeNull();

    // All-positive samples -> FP + TN = 0 => fpr strictly null
    const allPos = computeGroupMetrics(
      [
        { actual: 1, predicted: 1 },
        { actual: 1, predicted: 0 },
      ],
      'minority',
      '전원 양성',
    );
    expect(allPos.fpr).toBeNull();
    expect(allPos.fnr).toBe(0.5);
    expect(allPos.accuracy).toBe(0.5);

    // All-negative samples -> FN + TP = 0 => fnr strictly null
    const allNeg = computeGroupMetrics(
      [
        { actual: 0, predicted: 0 },
        { actual: 0, predicted: 1 },
      ],
      'majority',
      '전원 음성',
    );
    expect(allNeg.fnr).toBeNull();
    expect(allNeg.fpr).toBe(0.5);
    expect(allNeg.accuracy).toBe(0.5);
  });

  it('never mutates ETHICS_DEID_DATASET and yields exact monotonic k-anonymity (1 -> 1[8 unique] -> 2 -> 6) and decreasing utility', () => {
    const beforeSnapshot = JSON.stringify(ETHICS_DEID_DATASET);

    const lvl0 = evaluateDeidentification(getFlagsForMaskingLevel(0));
    const lvl1 = evaluateDeidentification(getFlagsForMaskingLevel(1));
    const lvl2 = evaluateDeidentification(getFlagsForMaskingLevel(2));
    const lvl3 = evaluateDeidentification(getFlagsForMaskingLevel(3));

    // Level 0: raw direct identifiers exposed
    expect(lvl0.directIdentifierExposed).toBe(true);
    expect(lvl0.minK).toBe(1);
    expect(lvl0.uniqueRiskCount).toBe(12);
    expect(lvl0.equivalenceClassCount).toBe(12);
    expect(lvl0.matchedLevel).toBe(0);

    // Level 1: pseudonymized IDs, raw quasi-identifiers -> minK = 1, EXACTLY 8 unique risk rows
    expect(lvl1.directIdentifierExposed).toBe(false);
    expect(lvl1.rows[0].nameDisplay).toBe('참여자-01');
    expect(lvl1.rows[0].memberCodeDisplay).toBe('PID-01');
    expect(lvl1.minK).toBe(1);
    expect(lvl1.uniqueRiskCount).toBe(8);
    expect(lvl1.equivalenceClassCount).toBe(10);
    expect(lvl1.matchedLevel).toBe(1);

    // Level 2: masking + age/region generalization -> minK = 2, 0 unique rows
    expect(lvl2.directIdentifierExposed).toBe(false);
    expect(lvl2.rows[0].ageDisplay).toBe('10대 후반');
    expect(lvl2.rows[0].regionDisplay).toBe('북부');
    expect(lvl2.minK).toBe(2);
    expect(lvl2.uniqueRiskCount).toBe(0);
    expect(lvl2.equivalenceClassCount).toBe(4);
    expect(lvl2.matchedLevel).toBe(2);

    // Level 3: reinforced generalization + gender suppression -> minK = 6, 0 unique rows
    expect(lvl3.directIdentifierExposed).toBe(false);
    expect(lvl3.rows[0].genderDisplay).toBe('*');
    expect(lvl3.minK).toBe(6);
    expect(lvl3.uniqueRiskCount).toBe(0);
    expect(lvl3.equivalenceClassCount).toBe(2);
    expect(lvl3.matchedLevel).toBe(3);

    // Monotonic privacy (non-decreasing minK) & strictly decreasing utility tradeoff
    expect(lvl0.minK).toBeLessThanOrEqual(lvl1.minK);
    expect(lvl1.minK).toBeLessThan(lvl2.minK);
    expect(lvl2.minK).toBeLessThan(lvl3.minK);
    expect(lvl0.utilityPercent).toBeGreaterThan(lvl1.utilityPercent);
    expect(lvl1.utilityPercent).toBeGreaterThan(lvl2.utilityPercent);
    expect(lvl2.utilityPercent).toBeGreaterThan(lvl3.utilityPercent);

    // Partial masking pitfall: masking name alone leaves memberCode exposed
    const nameOnly = evaluateDeidentification({
      removeDirectId: false,
      pseudonymize: false,
      maskName: true,
      generalizeAge: true,
      generalizeRegion: true,
      suppressGender: false,
    });
    expect(nameOnly.directIdentifierExposed).toBe(true);
    expect(nameOnly.memberCodeExposed).toBe(true);
    expect(nameOnly.minK).toBe(1);
    expect(nameOnly.uniqueRiskCount).toBe(12);
    expect(detectMatchingMaskingLevel({
      removeDirectId: false,
      pseudonymize: false,
      maskName: true,
      generalizeAge: true,
      generalizeRegion: true,
      suppressGender: false,
    })).toBeNull();

    // Non-mutation check on deep-frozen dataset
    expect(JSON.stringify(ETHICS_DEID_DATASET)).toBe(beforeSnapshot);
  });

  it('evaluates all 4 ethics/security scenarios and 5 threat-defense matching items accurately', () => {
    const expectedIds: EthicsScenarioId[] = [
      'autonomous-dilemma',
      'recommender-bias',
      'phishing-triage',
      'ransomware-response',
    ];
    expect(ETHICS_SECURITY_SCENARIOS.map((s) => s.id)).toEqual(expectedIds);

    for (const scenario of ETHICS_SECURITY_SCENARIOS) {
      expect(scenario.stages.length).toBeGreaterThanOrEqual(2);
      const emptyEval = evaluateScenarioProgress(scenario.id, {});
      expect(emptyEval.completedStages).toBe(0);
      expect(emptyEval.stakeholderRows).toHaveLength(4);

      const balancedAnswers: Record<string, string> = {};
      for (const stage of scenario.stages) {
        expect(stage.choices).toHaveLength(3);
        const balancedChoice = stage.choices.find((c) => c.stance === 'balanced');
        expect(balancedChoice).toBeDefined();
        balancedAnswers[stage.id] = balancedChoice!.id;
      }

      const doneEval = evaluateScenarioProgress(scenario.id, balancedAnswers);
      expect(doneEval.completedStages).toBe(scenario.stages.length);
      expect(doneEval.balancedCount).toBe(scenario.stages.length);
      expect(doneEval.riskyCount).toBe(0);
      expect(doneEval.collectedTags.length).toBeGreaterThan(0);
    }

    // Threat-defense matching: 5 threats, 6 defense options including encryption
    expect(SECURITY_THREAT_ITEMS).toHaveLength(5);
    expect(SECURITY_DEFENSE_OPTIONS).toHaveLength(6);
    expect(
      SECURITY_DEFENSE_OPTIONS.some((opt) => opt.id === 'encryption'),
    ).toBe(true);

    const allCorrectAnswers: Record<string, string> = {};
    for (const threat of SECURITY_THREAT_ITEMS) {
      allCorrectAnswers[threat.id] = threat.recommendedDefenseId;
    }
    const perfect = evaluateThreatMatching(allCorrectAnswers);
    expect(perfect.answeredCount).toBe(5);
    expect(perfect.correctCount).toBe(5);
    expect(perfect.items.every((item) => item.status === 'correct')).toBe(true);

    const wrong = evaluateThreatMatching({
      phishing: 'encryption',
      ransomware: 'firewall-filtering',
    });
    expect(wrong.answeredCount).toBe(2);
    expect(wrong.correctCount).toBe(0);
    expect(wrong.items[0].status).toBe('review');
    expect(wrong.items[0].feedback).toContain('암호화');

    // Prototype-inherited keys are ignored in matching & progress evaluators
    const inheritedThreat = Object.create({ phishing: 'mfa' }) as Record<
      string,
      string
    >;
    expect(evaluateThreatMatching(inheritedThreat).answeredCount).toBe(0);

    const inheritedStage = Object.create({ 'auto-1': 'a' }) as Record<
      string,
      string
    >;
    expect(
      evaluateScenarioProgress('autonomous-dilemma', inheritedStage)
        .completedStages,
    ).toBe(0);
  });

  it('parses params safely against null, arrays, out-of-range values, and prototype pollution', () => {
    expect(parseBiasDeidParams(undefined)).toEqual(DEFAULT_BIAS_DEID_PARAMS);
    expect(parseBiasDeidParams(null)).toEqual(DEFAULT_BIAS_DEID_PARAMS);
    expect(parseBiasDeidParams([])).toEqual(DEFAULT_BIAS_DEID_PARAMS);
    expect(parseBiasDeidParams('invalid')).toEqual(DEFAULT_BIAS_DEID_PARAMS);

    // Preserves registry default keys { minorityRatio: 0.15, maskingLevel: 2 }
    expect(DEFAULT_BIAS_DEID_PARAMS.minorityRatio).toBe(0.15);
    expect(DEFAULT_BIAS_DEID_PARAMS.maskingLevel).toBe(2);
    expect(DEFAULT_ETHICS_CASES_PARAMS.scenarioId).toBe('autonomous-dilemma');

    const inheritedBias = Object.create({
      minorityRatio: 0.45,
      maskingLevel: 3,
      subMode: 'deid',
      labelBias: 0.35,
      threshold: 0.75,
      mitigation: 'reweight',
    }) as Record<string, unknown>;
    expect(parseBiasDeidParams(inheritedBias)).toEqual(DEFAULT_BIAS_DEID_PARAMS);

    expect(
      parseBiasDeidParams({
        minorityRatio: 0.01,
        maskingLevel: 99,
        subMode: 'deid',
        labelBias: 0.9,
        threshold: 0.1,
        mitigation: 'group-threshold',
      }),
    ).toEqual({
      minorityRatio: 0.05,
      maskingLevel: 3,
      subMode: 'deid',
      labelBias: 0.4,
      threshold: 0.2,
      mitigation: 'group-threshold',
    });

    expect(parseEthicsCasesParams(null)).toEqual(DEFAULT_ETHICS_CASES_PARAMS);
    expect(parseEthicsCasesParams([])).toEqual(DEFAULT_ETHICS_CASES_PARAMS);
    expect(parseEthicsCasesParams({ scenarioId: 'unknown' })).toEqual(
      DEFAULT_ETHICS_CASES_PARAMS,
    );
    const inheritedCase = Object.create({
      scenarioId: 'ransomware-response',
    }) as Record<string, unknown>;
    expect(parseEthicsCasesParams(inheritedCase)).toEqual(
      DEFAULT_ETHICS_CASES_PARAMS,
    );
    expect(parseEthicsCasesParams({ scenarioId: 'phishing-triage' })).toEqual({
      scenarioId: 'phishing-triage',
    });
  });
});

describe('EthicsSecurityLab component (StrictMode runtime & accessibility contract)', () => {
  it('renders bias-deid-sim in StrictMode, displays sourceLabels, updates de-id k-anonymity, handles new seed, and re-emits on resetSignal', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'bias-deid-sim',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="ethics-security-lab"][data-preset-id="bias-deid-sim"]',
    );
    expect(root).not.toBeNull();

    // Synthetic notice badge rendered in bias sub-mode
    expect(screen.getByText(BIAS_SYNTHETIC_SOURCE_LABEL)).toBeInTheDocument();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      DEFAULT_BIAS_DEID_PARAMS,
      42,
    ]);
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Finite SVG, no clickable <g>, no NaN/Infinity
    const biasSvgs = container.querySelectorAll('svg[role="img"]');
    expect(biasSvgs.length).toBeGreaterThanOrEqual(1);
    for (const svg of biasSvgs) {
      expect(svg.innerHTML).not.toContain('NaN');
      expect(svg.innerHTML).not.toContain('Infinity');
      expect(svg.querySelectorAll('g[role="button"]').length).toBe(0);
    }

    // "새 시드" button updates seed deterministically
    fireEvent.click(screen.getByRole('button', { name: '새 시드' }));
    const expectedNextSeed = computeNextSeed(42);
    expect(onParamsChange.mock.calls.slice(-1)[0][1]).toBe(expectedNextSeed);

    // Switch to deid sub-mode and verify ETHICS_DEID_DATASET.sourceLabel is visibly rendered
    fireEvent.click(
      screen.getByRole('button', { name: '개인정보 비식별 처리 · k-익명성' }),
    );
    expect(
      screen.getByText(ETHICS_DEID_DATASET.sourceLabel),
    ).toBeInTheDocument();

    // Default maskingLevel = 2 -> min k = 2 (KPI card + 2 table rows in size-2 class), 0 risk rows
    const minKCard = screen
      .getByText('최소 k-익명성 (min k)')
      .closest('article')!;
    expect(within(minKCard).getByText('k = 2')).toBeInTheDocument();
    expect(screen.getByText('0 / 12건')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getAllByText('k = 2')).toHaveLength(2);

    // Switch to level 1 -> 8 unique k = 1 risk rows
    fireEvent.click(screen.getByRole('button', { name: '1단계 가명처리' }));
    expect(within(minKCard).getByText('k = 1')).toBeInTheDocument();
    expect(screen.getByText('8 / 12건')).toBeInTheDocument();
    expect(within(table).getAllByText('k = 1 위험')).toHaveLength(8);

    // Switch to level 3 -> k = 6 across all 12 rows (2 groups of 6)
    fireEvent.click(
      screen.getByRole('button', { name: '3단계 강화 범주화·억제' }),
    );
    expect(within(minKCard).getByText('k = 6')).toBeInTheDocument();
    expect(within(table).getAllByText('k = 6')).toHaveLength(12);

    // Toggling an individual switch does NOT emit noisy onParamsChange
    onParamsChange.mockClear();
    const genderSwitch = screen.getByRole('switch', { name: /성별 억제/ });
    fireEvent.click(genderSwitch);
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(screen.getByText('사용자 지정 조합')).toBeInTheDocument();

    // Back/Forward restoration via resetSignal with initialParams
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'bias-deid-sim',
          presentationMode: false,
          resetSignal: 1,
          seed: 77,
          initialParams: {
            subMode: 'bias',
            minorityRatio: 0.35,
            labelBias: 0.1,
            threshold: 0.6,
            mitigation: 'reweight',
            maskingLevel: 1,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      {
        minorityRatio: 0.35,
        maskingLevel: 1,
        subMode: 'bias',
        labelBias: 0.1,
        threshold: 0.6,
        mitigation: 'reweight',
      },
      77,
    ]);

    // Repeated clean reset re-emits playback(null) & summary
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'bias-deid-sim',
          presentationMode: false,
          resetSignal: 2,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'bias-deid-sim',
          presentationMode: false,
          resetSignal: 3,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      DEFAULT_BIAS_DEID_PARAMS,
      42,
    ]);
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders ethics-security-cases in StrictMode, keeps rationale & choices out of onParamsChange while updating observationNote, and clears on resetSignal', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'ethics-security-cases',
          presentationMode: false,
          resetSignal: 0,
          seed: 10,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector(
      'section[data-lab-id="ethics-security-lab"][data-preset-id="ethics-security-cases"]',
    );
    expect(root).not.toBeNull();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { scenarioId: 'autonomous-dilemma' },
      10,
    ]);
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Clear spy before interacting with stage choice, threat matching, and rationale memo
    onParamsChange.mockClear();
    onSummaryChange.mockClear();

    // Select a choice in stage 1
    fireEvent.click(
      screen.getByRole('button', {
        name: /스쿨존 감속·안전거리 확장으로 딜레마 자체 예방/,
      }),
    );
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();

    // Match a security threat
    const phishingSelect = screen.getByLabelText(
      '피싱 · 스미싱 대응 보안 기술',
    ) as HTMLSelectElement;
    fireEvent.change(phishingSelect, { target: { value: 'mfa' } });
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(screen.getByText(/일치 1 \/ 5/)).toBeInTheDocument();

    // Type into rationale textarea -> MUST NOT call onParamsChange, MUST update observationNote
    onSummaryChange.mockClear();
    const memo = screen.getByLabelText(
      '윤리 및 보안 판단 근거 메모',
    ) as HTMLTextAreaElement;
    const myNote = '사전 예방과 투명성 공개가 핵심입니다.';
    fireEvent.change(memo, { target: { value: myNote } });
    expect(onParamsChange).not.toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    const latestSummary = onSummaryChange.mock.calls.slice(
      -1,
    )[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(latestSummary);
    expect(latestSummary.observationNote).toContain(myNote);

    // Switching scenario DOES emit durable { scenarioId } via onParamsChange
    fireEvent.click(
      screen.getByRole('button', { name: /랜섬웨어 감염 대응/ }),
    );
    expect(onParamsChange).toHaveBeenCalledWith(
      { scenarioId: 'ransomware-response' },
      10,
    );

    // Back/Forward restore via resetSignal resets choices, matching, and rationale memo
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'ethics-security-cases',
          presentationMode: false,
          resetSignal: 1,
          seed: 10,
          initialParams: { scenarioId: 'recommender-bias' },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { scenarioId: 'recommender-bias' },
      10,
    ]);
    expect(
      (
        screen.getByLabelText(
          '윤리 및 보안 판단 근거 메모',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('');
    expect(screen.getByText(/일치 0 \/ 5/)).toBeInTheDocument();

    // Repeated clean resets re-emit playback(null) & summary and return to default scenario
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'ethics-security-cases',
          presentationMode: false,
          resetSignal: 2,
          seed: 10,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'ethics-security-cases',
          presentationMode: false,
          resetSignal: 3,
          seed: 10,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.slice(-1)[0]).toEqual([
      { scenarioId: 'autonomous-dilemma' },
      10,
    ]);
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('falls back cleanly to bias-deid-sim for unknown presetId', () => {
    const { container } = render(
      createElement(
        StrictMode,
        null,
        createElement(EthicsSecurityLab, {
          presetId: 'unknown-preset',
          presentationMode: false,
          resetSignal: 0,
          seed: 1,
          onParamsChange: vi.fn(),
          onPlaybackChange: vi.fn(),
          onSummaryChange: vi.fn(),
        }),
      ),
    );
    expect(
      container.querySelector(
        'section[data-lab-id="ethics-security-lab"][data-preset-id="bias-deid-sim"]',
      ),
    ).not.toBeNull();
  });
});
