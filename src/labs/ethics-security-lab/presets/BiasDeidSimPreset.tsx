import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ETHICS_DEID_DATASET } from '../../../content/datasets';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  BIAS_SYNTHETIC_SOURCE_LABEL,
  LAB_ID,
  LAB_TITLE,
  LABEL_BIAS_STEP,
  MASKING_LEVEL_META,
  MAX_LABEL_BIAS,
  MAX_MINORITY_RATIO,
  MAX_THRESHOLD,
  MIN_LABEL_BIAS,
  MIN_MINORITY_RATIO,
  MIN_THRESHOLD,
  MINORITY_RATIO_STEP,
  MITIGATION_LABELS,
  PRESET_LABELS,
  SIMULATION_SAMPLE_SIZE,
  THRESHOLD_STEP,
  computeNextSeed,
  evaluateDeidentification,
  formatPctPointGap,
  formatPercent,
  getFlagsForMaskingLevel,
  normalizeLabelBias,
  normalizeMinorityRatio,
  normalizeThreshold,
  parseBiasDeidParams,
  simulateBiasExperiment,
  type BiasDeidParams,
  type BiasDeidSubMode,
  type BiasMitigation,
  type DeidTechniqueFlags,
  type MaskingLevel,
} from '../engine';

interface ScopedBiasDeidState {
  scopeKey: string;
  resetSignal: number;
  propSeed: number;
  effectiveSeed: number;
  params: BiasDeidParams;
  deidFlags: DeidTechniqueFlags;
}

const SUBMODE_OPTIONS: readonly { id: BiasDeidSubMode; label: string }[] = [
  { id: 'bias', label: '표본 · 알고리즘 편향 시뮬레이션' },
  { id: 'deid', label: '개인정보 비식별 처리 · k-익명성' },
];

const MITIGATION_OPTIONS: readonly {
  id: BiasMitigation;
  label: string;
  hint: string;
}[] = [
  { id: 'none', label: '완화 없음', hint: '편향된 학습 상태 그대로 평가' },
  {
    id: 'reweight',
    label: '가중치 보정 · 리샘플링',
    hint: '소수 집단 표본 가중치 강화 및 편향 보정',
  },
  {
    id: 'group-threshold',
    label: '집단별 공정 임계값 점검',
    hint: '소수 집단 판정 기준을 보정해 격차 완화',
  },
];

const MASKING_LEVELS: readonly MaskingLevel[] = [0, 1, 2, 3];

const DEID_TOGGLE_ITEMS: readonly {
  key: keyof DeidTechniqueFlags;
  label: string;
  detail: string;
}[] = [
  {
    key: 'removeDirectId',
    label: '직접 식별자 삭제',
    detail: '회원번호 삭제 (이름 미처리 시 이름도 삭제)',
  },
  {
    key: 'pseudonymize',
    label: '가명처리',
    detail: '참여자-01 · PID-01 형태로 일련 가명 치환',
  },
  {
    key: 'maskName',
    label: '이름 마스킹',
    detail: '가상 이름을 "김**" 형태로 부분 가림',
  },
  {
    key: 'generalizeAge',
    label: '나이 범주화',
    detail: '16~18세를 "10대 후반" 구간으로 일반화',
  },
  {
    key: 'generalizeRegion',
    label: '거주지 범주화',
    detail: '행정동(청솔동 등)을 "북부 · 남부" 권역으로 묶음',
  },
  {
    key: 'suppressGender',
    label: '성별 억제 (*)',
    detail: '성별 속성을 "*"로 억제해 동질 집단 확대',
  },
];

const BAR_SVG_W = 680;
const BAR_SVG_H = 296;
const BAR_LABEL_W = 148;
const BAR_PLOT_X = BAR_LABEL_W + 12;
const BAR_PLOT_W = 350;
const BAR_BADGE_X = BAR_PLOT_X + BAR_PLOT_W + 18;
const BAR_BADGE_W = 136;

const TRADEOFF_SVG_W = 620;
const TRADEOFF_SVG_H = 128;

function toDurableParamsRecord(
  params: BiasDeidParams,
): Record<string, unknown> {
  return {
    minorityRatio: params.minorityRatio,
    maskingLevel: params.maskingLevel,
    subMode: params.subMode,
    labelBias: params.labelBias,
    threshold: params.threshold,
    mitigation: params.mitigation,
  };
}

function pillButtonClass(active: boolean): string {
  return [
    'inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border px-3.5 py-2 text-[14px] font-medium transition-colors',
    active
      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
  ].join(' ');
}

export default function BiasDeidSimPreset({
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

  const [state, setState] = useState<ScopedBiasDeidState>(() => {
    const parsed = parseBiasDeidParams(initialParams);
    return {
      scopeKey,
      resetSignal,
      propSeed: seed,
      effectiveSeed: seed,
      params: parsed,
      deidFlags: getFlagsForMaskingLevel(parsed.maskingLevel),
    };
  });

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

  // Re-hydrate on presetId, resetSignal, or external seed changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey !== scopeKey || prev.resetSignal !== resetSignal) {
        const parsed = parseBiasDeidParams(nextInitial);
        return {
          scopeKey,
          resetSignal,
          propSeed: seed,
          effectiveSeed: seed,
          params: parsed,
          deidFlags: getFlagsForMaskingLevel(parsed.maskingLevel),
        };
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          propSeed: seed,
          effectiveSeed: seed,
        };
      }
      return prev;
    });
  }, [scopeKey, resetSignal, seed]);

  const isSynced =
    state.scopeKey === scopeKey &&
    state.resetSignal === resetSignal &&
    state.propSeed === seed;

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

  const { params, effectiveSeed, deidFlags } = state;

  const biasResult = useMemo(
    () =>
      simulateBiasExperiment({
        minorityRatio: params.minorityRatio,
        labelBias: params.labelBias,
        threshold: params.threshold,
        mitigation: params.mitigation,
        seed: effectiveSeed,
        sampleSize: SIMULATION_SAMPLE_SIZE,
      }),
    [
      params.minorityRatio,
      params.labelBias,
      params.threshold,
      params.mitigation,
      effectiveSeed,
    ],
  );

  const baselineBiasResult = useMemo(
    () =>
      simulateBiasExperiment({
        minorityRatio: params.minorityRatio,
        labelBias: params.labelBias,
        threshold: params.threshold,
        mitigation: 'none',
        seed: effectiveSeed,
        sampleSize: SIMULATION_SAMPLE_SIZE,
      }),
    [params.minorityRatio, params.labelBias, params.threshold, effectiveSeed],
  );

  const deidResult = useMemo(
    () => evaluateDeidentification(deidFlags, ETHICS_DEID_DATASET.records),
    [deidFlags],
  );

  // Emit durable URL params only
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(
      toDurableParamsRecord(params),
      effectiveSeed,
    );
  }, [isSynced, scopeKey, resetSignal, params, effectiveSeed]);

  const summary = useMemo<LabExperimentSummary>(() => {
    if (params.subMode === 'deid') {
      const levelText =
        deidResult.matchedLevel !== null
          ? MASKING_LEVEL_META[deidResult.matchedLevel].label
          : `사용자 지정 (기준 ${MASKING_LEVEL_META[params.maskingLevel].shortLabel})`;
      const enabledNames = DEID_TOGGLE_ITEMS.filter(
        (item) => deidFlags[item.key],
      ).map((item) => item.label);

      return {
        labTitle: LAB_TITLE,
        presetLabel: PRESET_LABELS['bias-deid-sim'],
        seed: effectiveSeed,
        params: [
          { label: '체험 모드', value: '개인정보 비식별 처리 · k-익명성' },
          { label: '비식별 단계', value: levelText },
          {
            label: '적용 기법',
            value: enabledNames.length > 0 ? enabledNames.join(', ') : '없음 (원본)',
          },
        ],
        metrics: [
          {
            label: '최소 k-익명성 (min k)',
            value: `k = ${deidResult.minK}`,
          },
          {
            label: '재식별 위험 행 (k=1)',
            value: `${deidResult.uniqueRiskCount} / ${deidResult.totalRows}건`,
          },
          {
            label: '동질 집단 수',
            value: `${deidResult.equivalenceClassCount}개`,
          },
          {
            label: '정보 유용성 (Utility)',
            value: `${deidResult.utilityPercent}%`,
          },
          {
            label: '프라이버시 진단',
            value: deidResult.privacyGradeLabel,
          },
        ],
        observationNote: `${levelText} 적용 결과 min k=${deidResult.minK}, 재식별 위험 ${deidResult.uniqueRiskCount}건, 정보 유용성 ${deidResult.utilityPercent}%입니다. (${ETHICS_DEID_DATASET.sourceLabel})`,
        reproduceUrl: '',
      };
    }

    const thresholdNote =
      params.mitigation === 'group-threshold'
        ? `다수 ${biasResult.majorityThreshold.toFixed(2)} / 소수 ${biasResult.minorityThreshold.toFixed(2)}`
        : `${biasResult.majorityThreshold.toFixed(2)}`;

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['bias-deid-sim'],
      seed: effectiveSeed,
      params: [
        { label: '체험 모드', value: '표본 · 알고리즘 편향 시뮬레이션' },
        {
          label: '소수 집단 표본 비율',
          value: `${Math.round(params.minorityRatio * 100)}% (${biasResult.minority.count}/${biasResult.totalCount}명)`,
        },
        { label: '과거 라벨 편향 강도', value: params.labelBias.toFixed(2) },
        { label: '판정 임계값', value: thresholdNote },
        { label: '편향 완화 기법', value: MITIGATION_LABELS[params.mitigation] },
      ],
      metrics: [
        {
          label: '다수 집단 정확도 (Group A)',
          value: formatPercent(biasResult.majority.accuracy),
        },
        {
          label: '소수 집단 정확도 (Group B)',
          value: formatPercent(biasResult.minority.accuracy),
        },
        {
          label: '오탐률 격차 |FPR_A − FPR_B|',
          value: formatPctPointGap(biasResult.disparity.fprGap),
        },
        {
          label: '미탐률 격차 |FNR_A − FNR_B|',
          value: formatPctPointGap(biasResult.disparity.fnrGap),
        },
        {
          label: '양성 예측률 격차 |PR_A − PR_B|',
          value: formatPctPointGap(biasResult.disparity.positiveRateGap),
        },
      ],
      observationNote: `표본 ${biasResult.totalCount}명(소수 ${Math.round(params.minorityRatio * 100)}%), 라벨 편향 ${params.labelBias.toFixed(2)}, ${MITIGATION_LABELS[params.mitigation]} 조건에서 미탐률 격차는 ${formatPctPointGap(biasResult.disparity.fnrGap)}, 양성 예측률 격차는 ${formatPctPointGap(biasResult.disparity.positiveRateGap)}입니다. (${BIAS_SYNTHETIC_SOURCE_LABEL})`,
      reproduceUrl: '',
    };
  }, [params, effectiveSeed, biasResult, deidResult, deidFlags]);

  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const updateParams = useCallback(
    (updater: (prev: BiasDeidParams) => BiasDeidParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return { ...prev, params: nextParams };
      });
    },
    [],
  );

  const handleSelectMaskingLevel = useCallback((level: MaskingLevel) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, maskingLevel: level },
      deidFlags: getFlagsForMaskingLevel(level),
    }));
  }, []);

  const handleToggleDeidFlag = useCallback((key: keyof DeidTechniqueFlags) => {
    setState((prev) => ({
      ...prev,
      deidFlags: {
        ...prev.deidFlags,
        [key]: !prev.deidFlags[key],
      },
    }));
  }, []);

  const handleNewSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
  }, []);

  const bodyClass = presentationMode
    ? 'text-lg leading-relaxed text-[var(--p-muted)] break-words'
    : 'text-base leading-relaxed text-[var(--p-muted)] break-words';
  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const barMetrics = useMemo(
    () => [
      {
        id: 'accuracy',
        label: '정확도 (Acc)',
        maj: biasResult.majority.accuracy,
        min: biasResult.minority.accuracy,
        gap: biasResult.disparity.accuracyGap,
      },
      {
        id: 'fpr',
        label: '오탐률 (FPR)',
        maj: biasResult.majority.fpr,
        min: biasResult.minority.fpr,
        gap: biasResult.disparity.fprGap,
      },
      {
        id: 'fnr',
        label: '미탐률 (FNR)',
        maj: biasResult.majority.fnr,
        min: biasResult.minority.fnr,
        gap: biasResult.disparity.fnrGap,
      },
      {
        id: 'pr',
        label: '양성 예측률 (PR)',
        maj: biasResult.majority.positiveRate,
        min: biasResult.minority.positiveRate,
        gap: biasResult.disparity.positiveRateGap,
      },
    ],
    [biasResult],
  );

  const mitigationDeltaNote = useMemo(() => {
    if (params.mitigation === 'none') {
      return '완화 기법을 선택하면 소수 집단 미탐률(FNR)과 양성 예측률 격차가 얼마나 줄어드는지 바로 비교할 수 있습니다.';
    }
    const baseGap = baselineBiasResult.disparity.fnrGap;
    const currGap = biasResult.disparity.fnrGap;
    if (baseGap === null || currGap === null) {
      return `${MITIGATION_LABELS[params.mitigation]} 적용 중입니다.`;
    }
    const reduction = (baseGap - currGap) * 100;
    const reductionText =
      reduction >= 0
        ? `미탐률 격차가 완화 없음 대비 ${reduction.toFixed(1)}%p 감소했습니다.`
        : `현재 임계값에서는 격차가 ${Math.abs(reduction).toFixed(1)}%p 변동했습니다.`;
    if (params.mitigation === 'group-threshold') {
      return `${reductionText} (다수 집단 임계값 ${biasResult.majorityThreshold.toFixed(2)} vs 소수 집단 보정 임계값 ${biasResult.minorityThreshold.toFixed(2)})`;
    }
    return reductionText;
  }, [params.mitigation, baselineBiasResult, biasResult]);

  const privacyScorePct = deidResult.directIdentifierExposed
    ? 8
    : Math.min(100, Math.round((deidResult.minK / 6) * 100));

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      data-seed={effectiveSeed}
      aria-label="표본 편향 분류 실험 및 개인정보 비식별 처리 랩"
      className="space-y-5"
    >
      {/* Top Sub-mode Switcher */}
      <div
        role="group"
        aria-label="실습 영역 전환"
        className="flex flex-wrap gap-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3"
      >
        {SUBMODE_OPTIONS.map((opt) => {
          const active = params.subMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() =>
                updateParams((prev) => ({ ...prev, subMode: opt.id }))
              }
              className={`${pillButtonClass(active)} flex-1`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {params.subMode === 'bias' ? (
        <div className="space-y-5">
          {/* Synthetic Source Notice + Seed Bar */}
          <div className="space-y-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
                />
                <span>{BIAS_SYNTHETIC_SOURCE_LABEL}</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums text-[13px] font-medium text-[var(--p-muted)]">
                  표본 N = {biasResult.totalCount}명 · 시드 #{effectiveSeed}
                </span>
                <button
                  type="button"
                  onClick={handleNewSeed}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3.5 text-[14px] font-medium text-[var(--p-ink)] transition-colors hover:bg-[#e9edf7]"
                >
                  새 시드
                </button>
              </div>
            </div>
            <p className={bodyClass}>
              다수 집단(Group A)과 소수 집단(Group B)의 실제 역량 분포는 완전히
              동일하게 설정된 가상 장학·지원 적격 추천 모델입니다. 수집 표본
              비율과 과거 라벨 편향이 알고리즘의 집단별 오탐(FPR)·미탐(FNR)
              격차로 어떻게 이어지는지 실험해 보세요.
            </p>
          </div>

          {/* Controls */}
          <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <span>소수 집단 표본 비율</span>
                  <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2 py-0.5 font-mono text-[14px] text-[#1a4be0]">
                    {Math.round(params.minorityRatio * 100)}% (
                    {biasResult.minority.count}명)
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="소수 집단 표본 비율"
                  min={MIN_MINORITY_RATIO}
                  max={MAX_MINORITY_RATIO}
                  step={MINORITY_RATIO_STEP}
                  value={params.minorityRatio}
                  onChange={(event) => {
                    const next = normalizeMinorityRatio(
                      Number(event.target.value),
                      params.minorityRatio,
                    );
                    updateParams((prev) => ({ ...prev, minorityRatio: next }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
                />
                <span className="tabular-nums text-[13px] font-normal text-[var(--p-muted)]">
                  다수 집단 {biasResult.majority.count}명 · 소수 집단{' '}
                  {biasResult.minority.count}명
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <span>과거 라벨 · 측정 편향</span>
                  <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2 py-0.5 font-mono text-[14px] text-[#1a4be0]">
                    {params.labelBias.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="과거 라벨 편향 강도"
                  min={MIN_LABEL_BIAS}
                  max={MAX_LABEL_BIAS}
                  step={LABEL_BIAS_STEP}
                  value={params.labelBias}
                  onChange={(event) => {
                    const next = normalizeLabelBias(
                      Number(event.target.value),
                      params.labelBias,
                    );
                    updateParams((prev) => ({ ...prev, labelBias: next }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
                />
                <span className="text-[13px] font-normal text-[var(--p-muted)]">
                  0.00(없음) → 0.40(과거 과소평가 심화)
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <span>판정 임계값 (Threshold)</span>
                  <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2 py-0.5 font-mono text-[14px] text-[#1a4be0]">
                    t = {params.threshold.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="판정 임계값"
                  min={MIN_THRESHOLD}
                  max={MAX_THRESHOLD}
                  step={THRESHOLD_STEP}
                  value={params.threshold}
                  onChange={(event) => {
                    const next = normalizeThreshold(
                      Number(event.target.value),
                      params.threshold,
                    );
                    updateParams((prev) => ({ ...prev, threshold: next }));
                  }}
                  className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
                />
                <span className="tabular-nums text-[13px] font-normal text-[var(--p-muted)]">
                  {params.mitigation === 'group-threshold'
                    ? `다수 ${biasResult.majorityThreshold.toFixed(2)} · 소수 자동 보정 ${biasResult.minorityThreshold.toFixed(2)}`
                    : '점수 ≥ 임계값이면 양성(선발) 예측'}
                </span>
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                편향 점검 · 완화 전략
              </span>
              <div
                role="group"
                aria-label="편향 완화 전략 선택"
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {MITIGATION_OPTIONS.map((opt) => {
                  const active = params.mitigation === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateParams((prev) => ({
                          ...prev,
                          mitigation: opt.id,
                        }))
                      }
                      className={[
                        'flex min-h-[44px] flex-col items-start justify-center rounded-[var(--r-btn)] border px-3.5 py-2 text-left transition-colors',
                        active
                          ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                          : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                      ].join(' ')}
                    >
                      <span className="text-[14px] font-medium">
                        {opt.label}
                      </span>
                      <span
                        className={[
                          'text-[13px]',
                          active ? 'text-[#dbe5ff]' : 'text-[var(--p-muted)]',
                        ].join(' ')}
                      >
                        {opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4-Stage Pipeline Cards: Data Collection -> Training -> Algorithm -> Audit/Mitigation */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>
              편향 전파 흐름: 데이터 수집 → 학습 → 알고리즘 → 점검 · 완화
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                <div className="text-[13px] font-medium text-[#1a4be0]">
                  1단계 · 데이터 수집 편향
                </div>
                <div className="mt-1 tabular-nums text-[15px] font-medium text-[var(--p-ink)]">
                  소수 집단 {Math.round(params.minorityRatio * 100)}% (
                  {biasResult.minority.count}명)
                </div>
                <p className="mt-1 text-[13px] leading-snug text-[var(--p-muted)]">
                  특정 집단 표본이 적게 모이면 모델이 소수 집단의 특성을 충분히
                  학습하지 못합니다.
                </p>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                <div className="text-[13px] font-medium text-[#1a4be0]">
                  2단계 · 학습 편향
                </div>
                <div className="mt-1 tabular-nums text-[15px] font-medium text-[var(--p-ink)]">
                  라벨 편향 {params.labelBias.toFixed(2)}
                </div>
                <p className="mt-1 text-[13px] leading-snug text-[var(--p-muted)]">
                  과거의 불공정한 평가 라벨이 훈련 데이터에 남으면 모델이
                  편견을 패턴으로 학습합니다.
                </p>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                <div className="text-[13px] font-medium text-[#1a4be0]">
                  3단계 · 알고리즘 편향
                </div>
                <div className="mt-1 tabular-nums text-[15px] font-medium text-[var(--p-ink)]">
                  미탐 격차 {formatPctPointGap(biasResult.disparity.fnrGap)}
                </div>
                <p className="mt-1 text-[13px] leading-snug text-[var(--p-muted)]">
                  실제 자격이 같아도 소수 집단이 더 자주 탈락(FNR↑)하거나
                  오판(FPR) 격차가 벌어집니다.
                </p>
              </div>
              <div
                className={[
                  'rounded-[var(--r-sm)] border p-3',
                  params.mitigation === 'none'
                    ? 'border-[var(--p-line)] bg-[var(--p-surface)]'
                    : 'border-[#1a4be0] bg-[#e9edf7]',
                ].join(' ')}
              >
                <div className="text-[13px] font-medium text-[#1a4be0]">
                  4단계 · 편향 점검 · 완화
                </div>
                <div className="mt-1 text-[15px] font-medium text-[#111111]">
                  {MITIGATION_LABELS[params.mitigation]}
                </div>
                <p className="mt-1 text-[13px] leading-snug text-[#595959]">
                  집단별 지표를 분리 점검하고 데이터 보정·임계값 검증으로
                  격차를 줄입니다.
                </p>
              </div>
            </div>
          </article>

          {/* Mitigation diagnostic callout */}
          <aside
            aria-label="편향 완화 분석"
            className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4"
          >
            <p className="text-base leading-relaxed text-[#111111] break-words">
              <strong>편향 점검 요약:</strong> {mitigationDeltaNote}
            </p>
          </aside>

          {/* 4 Disparity KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                id: 'acc-gap',
                title: '정확도 격차 |Acc_A − Acc_B|',
                value: formatPctPointGap(biasResult.disparity.accuracyGap),
                detail: `A ${formatPercent(biasResult.majority.accuracy)} vs B ${formatPercent(biasResult.minority.accuracy)}`,
              },
              {
                id: 'fpr-gap',
                title: '오탐률 격차 |FPR_A − FPR_B|',
                value: formatPctPointGap(biasResult.disparity.fprGap),
                detail: `A ${formatPercent(biasResult.majority.fpr)} vs B ${formatPercent(biasResult.minority.fpr)}`,
              },
              {
                id: 'fnr-gap',
                title: '미탐률 격차 |FNR_A − FNR_B|',
                value: formatPctPointGap(biasResult.disparity.fnrGap),
                detail: `A ${formatPercent(biasResult.majority.fnr)} vs B ${formatPercent(biasResult.minority.fnr)}`,
              },
              {
                id: 'pr-gap',
                title: '양성 예측률 격차 |PR_A − PR_B|',
                value: formatPctPointGap(biasResult.disparity.positiveRateGap),
                detail: `A ${formatPercent(biasResult.majority.positiveRate)} vs B ${formatPercent(biasResult.minority.positiveRate)}`,
              },
            ].map((card) => (
              <article
                key={card.id}
                className="flex flex-col justify-between gap-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
              >
                <div>
                  <h3 className="text-[13px] font-medium text-[var(--p-muted)]">
                    {card.title}
                  </h3>
                  <p className="mt-1 tabular-nums text-2xl font-medium text-[#1a4be0]">
                    {card.value}
                  </p>
                </div>
                <p className="tabular-nums border-t border-[var(--p-line)] pt-2 text-[13px] text-[var(--p-ink)]">
                  {card.detail}
                </p>
              </article>
            ))}
          </div>

          {/* Grouped Horizontal Bar Chart SVG */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                집단별 성능 · 오류율 비교 차트 (Group A vs Group B)
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-ink)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-[2px] bg-[#111111]"
                  />
                  <span>다수 집단 (Group A)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-[2px] bg-[#1a4be0]"
                  />
                  <span>소수 집단 (Group B)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-[2px] border border-[#1a4be0] bg-[#e9edf7]"
                  />
                  <span>격차 배지 (%p)</span>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-2">
              <svg
                role="img"
                aria-label={`다수 집단과 소수 집단의 정확도·오탐률·미탐률·양성 예측률 비교 막대 그래프. 미탐률 격차 ${formatPctPointGap(biasResult.disparity.fnrGap)}, 양성 예측률 격차 ${formatPctPointGap(biasResult.disparity.positiveRateGap)}.`}
                viewBox={`0 0 ${BAR_SVG_W} ${BAR_SVG_H}`}
                className="block h-auto w-full min-w-[540px]"
              >
                <defs>
                  <pattern
                    id="bias-gap-hatch"
                    width="8"
                    height="8"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <rect width="8" height="8" fill="#e9edf7" />
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="8"
                      stroke="#1a4be0"
                      strokeWidth="1.2"
                      strokeOpacity="0.35"
                    />
                  </pattern>
                </defs>

                {/* Vertical gridlines 0%, 25%, 50%, 75%, 100% */}
                {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                  const x = Number((BAR_PLOT_X + tick * BAR_PLOT_W).toFixed(2));
                  return (
                    <g key={tick}>
                      <line
                        x1={x}
                        y1={16}
                        x2={x}
                        y2={BAR_SVG_H - 36}
                        stroke="rgba(17,17,17,0.12)"
                        strokeDasharray={tick === 0 ? undefined : '4 4'}
                      />
                      <text
                        x={x}
                        y={BAR_SVG_H - 14}
                        textAnchor="middle"
                        fontSize={13}
                        fill="#595959"
                      >
                        {Math.round(tick * 100)}%
                      </text>
                    </g>
                  );
                })}

                {barMetrics.map((row, index) => {
                  const rowY = 24 + index * 60;
                  const majW =
                    row.maj !== null
                      ? Number((Math.max(0, Math.min(1, row.maj)) * BAR_PLOT_W).toFixed(2))
                      : 0;
                  const minW =
                    row.min !== null
                      ? Number((Math.max(0, Math.min(1, row.min)) * BAR_PLOT_W).toFixed(2))
                      : 0;
                  const gapHighlight = row.gap !== null && row.gap >= 0.1;

                  return (
                    <g key={row.id}>
                      <text
                        x={BAR_LABEL_W}
                        y={rowY + 24}
                        textAnchor="end"
                        fontSize={13}
                        fontWeight={600}
                        fill="#111111"
                      >
                        {row.label}
                      </text>

                      {/* Majority bar */}
                      <rect
                        x={BAR_PLOT_X}
                        y={rowY}
                        width={BAR_PLOT_W}
                        height={18}
                        rx={3}
                        fill="#f4f4f4"
                      />
                      <rect
                        x={BAR_PLOT_X}
                        y={rowY}
                        width={majW}
                        height={18}
                        rx={3}
                        fill="#111111"
                      />
                      <text
                        x={Number(
                          (majW > BAR_PLOT_W - 64
                            ? BAR_PLOT_X + majW - 6
                            : BAR_PLOT_X + majW + 6
                          ).toFixed(2),
                        )}
                        y={rowY + 13}
                        textAnchor={majW > BAR_PLOT_W - 64 ? 'end' : 'start'}
                        fontSize={13}
                        fill={majW > BAR_PLOT_W - 64 ? '#ffffff' : '#111111'}
                      >
                        {formatPercent(row.maj)}
                      </text>

                      {/* Minority bar */}
                      <rect
                        x={BAR_PLOT_X}
                        y={rowY + 22}
                        width={BAR_PLOT_W}
                        height={18}
                        rx={3}
                        fill="#f4f4f4"
                      />
                      <rect
                        x={BAR_PLOT_X}
                        y={rowY + 22}
                        width={minW}
                        height={18}
                        rx={3}
                        fill="#1a4be0"
                      />
                      <text
                        x={Number(
                          (minW > BAR_PLOT_W - 64
                            ? BAR_PLOT_X + minW - 6
                            : BAR_PLOT_X + minW + 6
                          ).toFixed(2),
                        )}
                        y={rowY + 35}
                        textAnchor={minW > BAR_PLOT_W - 64 ? 'end' : 'start'}
                        fontSize={13}
                        fill={minW > BAR_PLOT_W - 64 ? '#ffffff' : '#1a4be0'}
                      >
                        {formatPercent(row.min)}
                      </text>

                      {/* Disparity badge */}
                      <rect
                        x={BAR_BADGE_X}
                        y={rowY + 4}
                        width={BAR_BADGE_W}
                        height={32}
                        rx={6}
                        fill={gapHighlight ? 'url(#bias-gap-hatch)' : '#f4f4f4'}
                        stroke={gapHighlight ? '#1a4be0' : 'rgba(17,17,17,0.12)'}
                        strokeWidth={gapHighlight ? 1.5 : 1}
                      />
                      <text
                        x={BAR_BADGE_X + BAR_BADGE_W / 2}
                        y={rowY + 25}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={600}
                        fill={gapHighlight ? '#1a4be0' : '#111111'}
                      >
                        격차 {formatPctPointGap(row.gap)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </article>

          {/* Per-Group Detailed Table */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>집단별 세부 판정 지표표</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[var(--p-muted)]">
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      집단
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      표본 수
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      정확도
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      오탐률 (FPR)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      미탐률 (FNR)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      양성 예측률
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      TP · FP · FN · TN
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    biasResult.majority,
                    biasResult.minority,
                    biasResult.overall,
                  ].map((group) => (
                    <tr
                      key={group.groupLabel}
                      className="border-b border-[var(--p-line)]"
                    >
                      <th
                        scope="row"
                        className="px-3 py-2.5 font-medium text-[var(--p-ink)]"
                      >
                        {group.groupLabel}
                      </th>
                      <td className="tabular-nums px-3 py-2.5">
                        {group.count}명
                      </td>
                      <td className="tabular-nums px-3 py-2.5">
                        {formatPercent(group.accuracy)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5">
                        {formatPercent(group.fpr)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5">
                        {formatPercent(group.fnr)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5">
                        {formatPercent(group.positiveRate)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-mono text-[13px] text-[var(--p-muted)]">
                        {group.tp} · {group.fp} · {group.fn} · {group.tn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      ) : (
        /* Sub-mode 2: Personal Data De-identification & k-Anonymity */
        <div className="space-y-5">
          {/* Mandatory Synthetic Source Label Notice (S5 Guardrail) */}
          <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-medium text-[#111111]">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
                />
                <span>{ETHICS_DEID_DATASET.sourceLabel}</span>
              </span>
              <span className="tabular-nums text-[13px] font-medium text-[var(--p-muted)]">
                {ETHICS_DEID_DATASET.title}
              </span>
            </div>
            <p className={bodyClass}>{ETHICS_DEID_DATASET.description}</p>
          </div>

          {/* Masking Level Presets + Individual Technique Toggles */}
          <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-[var(--p-ink)]">
                  비식별 처리 단계 프리셋
                </span>
                {deidResult.matchedLevel === null ? (
                  <span className="rounded-full border border-[#1a4be0] bg-[#dbe5ff] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]">
                    사용자 지정 조합
                  </span>
                ) : (
                  <span className="text-[13px] text-[var(--p-muted)]">
                    {MASKING_LEVEL_META[deidResult.matchedLevel].label}
                  </span>
                )}
              </div>
              <div
                role="group"
                aria-label="비식별 처리 단계 선택"
                className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
              >
                {MASKING_LEVELS.map((level) => {
                  const active = deidResult.matchedLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectMaskingLevel(level)}
                      className={pillButtonClass(active)}
                    >
                      {MASKING_LEVEL_META[level].shortLabel}
                    </button>
                  );
                })}
              </div>
              {deidResult.matchedLevel !== null ? (
                <p className="text-[14px] text-[var(--p-muted)]">
                  {MASKING_LEVEL_META[deidResult.matchedLevel].description}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-[var(--p-line)] pt-3">
              <span className="block text-[14px] font-medium text-[var(--p-ink)]">
                개별 비식별 기법 조합 실험 (부분 마스킹 함정 점검)
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {DEID_TOGGLE_ITEMS.map((item) => {
                  const checked = deidFlags[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => handleToggleDeidFlag(item.key)}
                      className={[
                        'flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--r-sm)] border px-3 py-2 text-left transition-colors',
                        checked
                          ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                          : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#f4f4f4]',
                      ].join(' ')}
                    >
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium">
                          {item.label}
                        </span>
                        <span className="block text-[13px] text-[var(--p-muted)]">
                          {item.detail}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={[
                          'shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-medium',
                          checked
                            ? 'bg-[#1a4be0] text-[#ffffff]'
                            : 'bg-[#f4f4f4] text-[#595959]',
                        ].join(' ')}
                      >
                        {checked ? '적용' : '해제'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pitfall / Re-identification Diagnostic Callout */}
          {deidResult.pitfallWarning ? (
            <aside
              aria-label="재식별 위험 점검 안내"
              className="rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4"
            >
              <p className="text-base leading-relaxed text-[#111111] break-words">
                <strong>재식별 위험 점검:</strong> {deidResult.pitfallWarning}
              </p>
            </aside>
          ) : null}

          {/* k-Anonymity & Utility KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h3 className="text-[13px] font-medium text-[var(--p-muted)]">
                최소 k-익명성 (min k)
              </h3>
              <p className="mt-1 tabular-nums text-2xl font-medium text-[#1a4be0]">
                k = {deidResult.minK}
              </p>
              <p className="mt-1 text-[13px] text-[var(--p-muted)]">
                {deidResult.privacyGradeLabel}
              </p>
            </article>
            <article className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h3 className="text-[13px] font-medium text-[var(--p-muted)]">
                재식별 위험 행 (k = 1)
              </h3>
              <p className="mt-1 tabular-nums text-2xl font-medium text-[#111111]">
                {deidResult.uniqueRiskCount} / {deidResult.totalRows}건
              </p>
              <p className="mt-1 text-[13px] text-[var(--p-muted)]">
                유일한 조합은 외부 정보 결합에 취약
              </p>
            </article>
            <article className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h3 className="text-[13px] font-medium text-[var(--p-muted)]">
                동질 집단 수
              </h3>
              <p className="mt-1 tabular-nums text-2xl font-medium text-[#111111]">
                {deidResult.equivalenceClassCount}개
              </p>
              <p className="mt-1 tabular-nums text-[13px] text-[var(--p-muted)]">
                최대 동질 집단 크기 k = {deidResult.maxK}
              </p>
            </article>
            <article className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
              <h3 className="text-[13px] font-medium text-[var(--p-muted)]">
                정보 유용성 (Utility)
              </h3>
              <p className="mt-1 tabular-nums text-2xl font-medium text-[#1a4be0]">
                {deidResult.utilityPercent}%
              </p>
              <p className="mt-1 text-[13px] text-[var(--p-muted)]">
                분석에 활용 가능한 속성 세부도
              </p>
            </article>
          </div>

          {/* Privacy vs Utility Trade-off SVG */}
          <article className="space-y-2.5 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>
              프라이버시 (k-익명성) ↔ 데이터 유용성 트레이드오프
            </h2>
            <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-2">
              <svg
                role="img"
                aria-label={`프라이버시 보호 수준 ${privacyScorePct}% (최소 k=${deidResult.minK}), 정보 유용성 ${deidResult.utilityPercent}% 비교 막대`}
                viewBox={`0 0 ${TRADEOFF_SVG_W} ${TRADEOFF_SVG_H}`}
                className="block h-auto w-full min-w-[460px]"
              >
                <text
                  x={12}
                  y={36}
                  fontSize={13}
                  fontWeight={600}
                  fill="#1a4be0"
                >
                  프라이버시 보호 (min k = {deidResult.minK})
                </text>
                <rect
                  x={216}
                  y={20}
                  width={320}
                  height={22}
                  rx={4}
                  fill="#f4f4f4"
                />
                <rect
                  x={216}
                  y={20}
                  width={Number(((privacyScorePct / 100) * 320).toFixed(2))}
                  height={22}
                  rx={4}
                  fill="#1a4be0"
                />
                <text
                  x={548}
                  y={36}
                  fontSize={13}
                  fontWeight={600}
                  fill="#1a4be0"
                >
                  {privacyScorePct}%
                </text>

                <text
                  x={12}
                  y={84}
                  fontSize={13}
                  fontWeight={600}
                  fill="#111111"
                >
                  데이터 유용성 (분석 정밀도)
                </text>
                <rect
                  x={216}
                  y={68}
                  width={320}
                  height={22}
                  rx={4}
                  fill="#f4f4f4"
                />
                <rect
                  x={216}
                  y={68}
                  width={Number(
                    ((deidResult.utilityPercent / 100) * 320).toFixed(2),
                  )}
                  height={22}
                  rx={4}
                  fill="#111111"
                />
                <text
                  x={548}
                  y={84}
                  fontSize={13}
                  fontWeight={600}
                  fill="#111111"
                >
                  {deidResult.utilityPercent}%
                </text>

                <text x={12} y={114} fontSize={13} fill="#595959">
                  범주화·억제를 강하게 적용할수록 k는 커지지만 세부 집단별 분석
                  정밀도(유용성)는 낮아집니다.
                </text>
              </svg>
            </div>
          </article>

          {/* Transformed Records Table */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={headingClass}>
                비식별 처리 결과 테이블 (동질 집단 크기 k 점검)
              </h2>
              <span className="text-[13px] text-[var(--p-muted)]">
                준식별자: 나이 · 거주지 · 성별
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-surface)] text-[13px] text-[var(--p-muted)]">
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      ID
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      이름 (직접)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      회원번호 (직접)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      나이 (준식별)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      거주지 (준식별)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      성별 (준식별)
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      선호 분야
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      월 방문
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      동질 집단 크기 (k)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {deidResult.rows.map((row) => (
                    <tr
                      key={row.id}
                      className={[
                        'border-b border-[var(--p-line)]',
                        row.reidRisk ? 'bg-[#e9edf7]' : 'bg-[var(--p-bg)]',
                      ].join(' ')}
                    >
                      <th
                        scope="row"
                        className="tabular-nums px-3 py-2.5 font-mono text-[13px] font-medium text-[var(--p-muted)]"
                      >
                        {row.id}
                      </th>
                      <td className="px-3 py-2.5 text-[var(--p-ink)]">
                        {row.nameDisplay}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-mono text-[13px] text-[var(--p-ink)]">
                        {row.memberCodeDisplay}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[var(--p-ink)]">
                        {row.ageDisplay}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--p-ink)]">
                        {row.regionDisplay}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--p-ink)]">
                        {row.genderDisplay}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--p-muted)]">
                        {row.bookCategory}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[var(--p-muted)]">
                        {row.visitsPerMonth}회
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={[
                            'inline-flex items-center rounded-full border px-2.5 py-0.5 tabular-nums text-[13px] font-medium',
                            row.reidRisk
                              ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                              : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#111111]',
                          ].join(' ')}
                        >
                          {row.reidRisk ? `k = ${row.kSize} 위험` : `k = ${row.kSize}`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
