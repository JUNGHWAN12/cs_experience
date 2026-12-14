import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ALGORITHM_COMPLEXITY_TABLE,
  ALL_COMPLEXITY_CLASSES,
  COMPLEXITY_META,
  MAX_MAX_N,
  MAX_OPS,
  MIN_MAX_N,
  buildGrowthSeries,
  clampInt,
  evaluateComplexity,
  parseBigoGrowthParams,
  type BigoGrowthParams,
  type ComplexityClassId,
  type YScaleMode,
} from '../engine';

interface ScopedBigoState {
  resetSignal: number;
  params: BigoGrowthParams;
}

const SVG_WIDTH = 760;
const PAD_LEFT = 86;
const PAD_RIGHT = 126;
const PAD_TOP = 32;
const PAD_BOTTOM = 48;

const SUPERSCRIPTS: Readonly<Record<string, string>> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

function formatPower10(exp: number): string {
  const sup = String(exp)
    .split('')
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join('');
  return `10${sup}`;
}

function formatAxisCompact(value: number): string {
  if (!Number.isFinite(value)) {
    return '10¹²';
  }
  if (value >= 1e12) {
    const trillions = value / 1e12;
    return Number.isInteger(trillions)
      ? `${trillions}T`
      : `${trillions.toFixed(trillions >= 10 ? 0 : 1)}T`;
  }
  if (value >= 1e9) {
    return `${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  }
  if (value >= 1e6) {
    return `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M`;
  }
  if (value >= 1e4) {
    return `${Math.round(value / 1e3).toLocaleString('ko-KR')}K`;
  }
  return Math.round(value).toLocaleString('ko-KR');
}

function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 10) {
    return 10;
  }
  const clamped = Math.min(value, MAX_OPS);
  const exp = Math.floor(Math.log10(clamped));
  const base = Math.pow(10, exp);
  const norm = clamped / base;
  let step = 10;
  if (norm <= 1) step = 1;
  else if (norm <= 1.5) step = 1.5;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else if (norm <= 8) step = 8;
  return Math.min(MAX_OPS, Math.ceil(step * base));
}

function safeCoord(value: number, fallback: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : fallback;
}

function buildXTicks(maxN: number): number[] {
  const candidates = new Set<number>([1, maxN]);
  const intervals = 4;
  for (let i = 1; i < intervals; i += 1) {
    const raw = Math.round((maxN * i) / intervals);
    if (raw > 1 && raw < maxN) {
      candidates.add(raw);
    }
  }
  return [...candidates].sort((a, b) => a - b);
}

function toRecord(params: BigoGrowthParams): Record<string, unknown> {
  return {
    maxN: params.maxN,
    probeN: params.probeN,
    yScale: params.yScale,
    visibleClasses: [...params.visibleClasses],
  };
}

function buildBigoSummary(
  params: BigoGrowthParams,
  seed: number,
): LabExperimentSummary {
  const scaleLabel = params.yScale === 'log' ? '로그 (log₁₀)' : '선형 (Linear)';
  const probeMetrics = ALL_COMPLEXITY_CLASSES.map((id) => {
    const ev = evaluateComplexity(id, params.probeN);
    const meta = COMPLEXITY_META[id];
    return {
      label: `${meta.notation} 연산량`,
      value: ev.capped ? `${ev.display} (상한 10¹² 초과)` : `${ev.display}회`,
    };
  });

  const expEval = evaluateComplexity('O(2^n)', params.probeN);
  const logEval = evaluateComplexity('O(log n)', params.probeN);
  const quadEval = evaluateComplexity('O(n^2)', params.probeN);

  return {
    labTitle: '탐색 & 빅오(Big-O) 랩',
    presetLabel: 'Big-O 시간 복잡도 성장 곡선',
    seed,
    params: [
      { label: '최대 입력 크기 (maxN)', value: `${params.maxN}` },
      { label: '관찰 지점 (probeN)', value: `n = ${params.probeN}` },
      { label: 'Y축 스케일', value: scaleLabel },
      {
        label: '표시 복잡도',
        value: params.visibleClasses
          .map((id) => COMPLEXITY_META[id].notation)
          .join(', '),
      },
    ],
    metrics: probeMetrics,
    observationNote: `n = ${params.probeN}에서 O(log n)은 ${logEval.display}회, O(n²)은 ${quadEval.display}회, O(2ⁿ)은 ${expEval.display}${
      expEval.capped ? '(차트 상한 10¹² 초과)' : '회'
    }입니다.`,
    reproduceUrl: '',
  };
}

interface PlacedEndLabel {
  id: ComplexityClassId;
  notation: string;
  stroke: string;
  y: number;
}

function distributeEndLabels(
  items: readonly PlacedEndLabel[],
  minY: number,
  maxY: number,
  minGap: number,
): PlacedEndLabel[] {
  if (items.length === 0) {
    return [];
  }
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const placed = sorted.map((item) => ({
    ...item,
    y: Math.min(maxY, Math.max(minY, item.y)),
  }));

  for (let i = 1; i < placed.length; i += 1) {
    if (placed[i].y < placed[i - 1].y + minGap) {
      placed[i].y = placed[i - 1].y + minGap;
    }
  }

  const overflow = placed[placed.length - 1].y - maxY;
  if (overflow > 0) {
    placed[placed.length - 1].y = maxY;
    for (let i = placed.length - 2; i >= 0; i -= 1) {
      if (placed[i].y > placed[i + 1].y - minGap) {
        placed[i].y = Math.max(minY, placed[i + 1].y - minGap);
      }
    }
  }

  return placed;
}

export default function BigoGrowthPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedBigoState>(() => ({
    resetSignal,
    params: parseBigoGrowthParams(initialParams),
  }));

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
      prev.resetSignal === resetSignal
        ? prev
        : {
            resetSignal,
            params: parseBigoGrowthParams(nextInitial),
          },
    );
  }, [resetSignal]);

  useEffect(() => {
    if (state.resetSignal !== resetSignal) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [resetSignal, state.resetSignal]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const params = state.params;

  useEffect(() => {
    if (state.resetSignal !== resetSignal) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), seed);
    callbacksRef.current.onSummaryChange(buildBigoSummary(state.params, seed));
  }, [state, resetSignal, seed]);

  const updateParams = useCallback(
    (updater: (prev: BigoGrowthParams) => BigoGrowthParams) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params) {
          return prev;
        }
        return {
          resetSignal: prev.resetSignal,
          params: nextParams,
        };
      });
    },
    [],
  );

  const toggleClass = useCallback(
    (classId: ComplexityClassId) => {
      updateParams((prev) => {
        const has = prev.visibleClasses.includes(classId);
        if (has) {
          if (prev.visibleClasses.length <= 1) {
            return prev;
          }
          return {
            ...prev,
            visibleClasses: prev.visibleClasses.filter((id) => id !== classId),
          };
        }
        const nextSet = new Set<ComplexityClassId>([
          ...prev.visibleClasses,
          classId,
        ]);
        return {
          ...prev,
          visibleClasses: ALL_COMPLEXITY_CLASSES.filter((id) =>
            nextSet.has(id),
          ),
        };
      });
    },
    [updateParams],
  );

  const visibleSet = useMemo(
    () => new Set<ComplexityClassId>(params.visibleClasses),
    [params.visibleClasses],
  );

  const series = useMemo(
    () => buildGrowthSeries(params.maxN, params.visibleClasses),
    [params.maxN, params.visibleClasses],
  );

  const svgHeight = presentationMode ? 430 : 380;
  const plotWidth = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = svgHeight - PAD_TOP - PAD_BOTTOM;
  const plotBottom = PAD_TOP + plotHeight;

  const chartModel = useMemo(() => {
    const mapX = (n: number) =>
      safeCoord(
        PAD_LEFT + ((n - 1) / Math.max(1, params.maxN - 1)) * plotWidth,
        PAD_LEFT,
      );

    const xTicks = buildXTicks(params.maxN);

    if (params.yScale === 'log') {
      let maxVal = 10;
      for (const s of series) {
        for (const p of s.points) {
          if (p.value > maxVal) {
            maxVal = p.value;
          }
        }
      }
      const maxExp = Math.min(12, Math.max(1, Math.ceil(Math.log10(maxVal))));
      const mapY = (val: number) => {
        const clamped = Math.max(1, Math.min(val, MAX_OPS));
        const lv = Math.log10(clamped);
        return safeCoord(
          PAD_TOP + plotHeight * (1 - lv / maxExp),
          plotBottom,
        );
      };

      const stepExp = maxExp <= 4 ? 1 : maxExp <= 8 ? 2 : 3;
      const yTickExps = new Set<number>([0, maxExp]);
      for (let e = stepExp; e < maxExp; e += stepExp) {
        yTickExps.add(e);
      }
      const yTicks = [...yTickExps]
        .sort((a, b) => a - b)
        .map((exp) => ({
          y: mapY(Math.pow(10, exp)),
          label: formatPower10(exp),
        }));

      const rawEndLabels: PlacedEndLabel[] = [];
      let hasExpCapPlateau = false;

      const paths = series.map((s) => {
        const meta = COMPLEXITY_META[s.id];
        const uncappedPts: string[] = [];
        const cappedPts: string[] = [];

        for (const pt of s.points) {
          const coord = `${mapX(pt.n)},${mapY(pt.value)}`;
          if (pt.capped) {
            if (cappedPts.length === 0 && uncappedPts.length > 0) {
              cappedPts.push(uncappedPts[uncappedPts.length - 1]);
            }
            cappedPts.push(coord);
            hasExpCapPlateau = true;
          } else {
            uncappedPts.push(coord);
          }
        }

        const lastPt = s.points[s.points.length - 1];
        if (lastPt) {
          rawEndLabels.push({
            id: s.id,
            notation: lastPt.capped ? `${meta.notation} (상한)` : meta.notation,
            stroke: meta.stroke,
            y: mapY(lastPt.value),
          });
        }

        const probePt = s.points[Math.min(params.probeN - 1, s.points.length - 1)];
        return {
          id: s.id,
          meta,
          mainPoints: uncappedPts.join(' '),
          cappedPoints: cappedPts.join(' '),
          exitedTopX: null as number | null,
          probeDot: probePt
            ? {
                cx: mapX(probePt.n),
                cy: mapY(probePt.value),
                clipped: false,
              }
            : null,
        };
      });

      const endLabels = distributeEndLabels(
        rawEndLabels,
        PAD_TOP + 10,
        plotBottom - 4,
        19,
      );

      return {
        mapX,
        xTicks,
        yTicks,
        paths,
        endLabels,
        expExitedLinear: false,
        hasExpCapPlateau,
        linearCeiling: null as number | null,
      };
    }

    // Linear scale: choose polynomial ceiling when non-exp curves are visible so they remain crisp and readable
    const nonExpSeries = series.filter((s) => s.id !== 'O(2^n)');
    let yMax = 16;
    if (nonExpSeries.length > 0) {
      let maxNonExp = 1;
      for (const s of nonExpSeries) {
        const tail = s.points[s.points.length - 1];
        if (tail && tail.value > maxNonExp) {
          maxNonExp = tail.value;
        }
      }
      yMax = niceCeil(Math.max(16, maxNonExp * 1.12));
    } else {
      const onlyExpTail = series[0]?.points[series[0].points.length - 1];
      yMax = niceCeil(onlyExpTail ? onlyExpTail.value : 64);
    }

    const mapY = (val: number) => {
      const ratio = Math.min(1, Math.max(0, val / yMax));
      return safeCoord(PAD_TOP + plotHeight * (1 - ratio), plotBottom);
    };

    const yTickCount = 4;
    const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => {
      const value = (yMax * i) / yTickCount;
      return {
        y: mapY(value),
        label: formatAxisCompact(value),
      };
    });

    const rawEndLabels: PlacedEndLabel[] = [];
    let expExitedLinear = false;

    const paths = series.map((s) => {
      const meta = COMPLEXITY_META[s.id];
      const coords: string[] = [];
      let exitedTopX: number | null = null;

      for (let i = 0; i < s.points.length; i += 1) {
        const pt = s.points[i];
        if (pt.value <= yMax && !pt.capped) {
          coords.push(`${mapX(pt.n)},${mapY(pt.value)}`);
        } else {
          if (i > 0) {
            const prev = s.points[i - 1];
            const denom = Math.max(1e-9, pt.value - prev.value);
            const t = Math.min(1, Math.max(0, (yMax - prev.value) / denom));
            const crossX = mapX(prev.n + t * (pt.n - prev.n));
            coords.push(`${crossX},${PAD_TOP}`);
            exitedTopX = crossX;
          } else {
            const x = mapX(pt.n);
            coords.push(`${x},${PAD_TOP}`);
            exitedTopX = x;
          }
          if (s.id === 'O(2^n)') {
            expExitedLinear = true;
          }
          break;
        }
      }

      if (exitedTopX === null) {
        const lastPt = s.points[s.points.length - 1];
        if (lastPt) {
          rawEndLabels.push({
            id: s.id,
            notation: meta.notation,
            stroke: meta.stroke,
            y: mapY(lastPt.value),
          });
        }
      }

      const probePt = s.points[Math.min(params.probeN - 1, s.points.length - 1)];
      const probeClipped =
        probePt !== undefined && (probePt.capped || probePt.value > yMax);
      return {
        id: s.id,
        meta,
        mainPoints: coords.join(' '),
        cappedPoints: '',
        exitedTopX,
        probeDot: probePt
          ? {
              cx: mapX(probePt.n),
              cy: probeClipped ? PAD_TOP : mapY(probePt.value),
              clipped: probeClipped,
            }
          : null,
      };
    });

    const endLabels = distributeEndLabels(
      rawEndLabels,
      PAD_TOP + 8,
      plotBottom - 4,
      18,
    );

    return {
      mapX,
      xTicks,
      yTicks,
      paths,
      endLabels,
      expExitedLinear,
      hasExpCapPlateau: false,
      linearCeiling: yMax,
    };
  }, [params.maxN, params.probeN, params.yScale, plotBottom, plotHeight, plotWidth, series]);

  const probeX = chartModel.mapX(params.probeN);

  const probeEvaluations = useMemo(
    () =>
      ALL_COMPLEXITY_CLASSES.map((id) => ({
        id,
        meta: COMPLEXITY_META[id],
        visible: visibleSet.has(id),
        evaluation: evaluateComplexity(id, params.probeN),
        doubled: evaluateComplexity(id, params.probeN * 2),
      })),
    [params.probeN, visibleSet],
  );

  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  return (
    <section
      data-lab-id="search-bigo-lab"
      data-preset-id="bigo-growth"
      data-seed={seed}
      aria-label="Big-O 시간 복잡도 성장 곡선"
      className="space-y-5"
    >
      {/* Controls */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
            <span className="flex items-center justify-between gap-2">
              <span>최대 입력 크기 (maxN)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                {params.maxN}
              </span>
            </span>
            <input
              type="range"
              aria-label="최대 입력 크기"
              min={MIN_MAX_N}
              max={MAX_MAX_N}
              value={params.maxN}
              onChange={(event) => {
                const nextMax = clampInt(
                  Number(event.target.value),
                  MIN_MAX_N,
                  MAX_MAX_N,
                  params.maxN,
                );
                updateParams((prev) => ({
                  ...prev,
                  maxN: nextMax,
                  probeN: Math.min(prev.probeN, nextMax),
                }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
            <span className="flex items-center justify-between gap-2">
              <span>관찰 지점 (probeN)</span>
              <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                n = {params.probeN}
              </span>
            </span>
            <input
              type="range"
              aria-label="관찰 지점 n"
              min={1}
              max={params.maxN}
              value={params.probeN}
              onChange={(event) => {
                const nextProbe = clampInt(
                  Number(event.target.value),
                  1,
                  params.maxN,
                  params.probeN,
                );
                updateParams((prev) => ({ ...prev, probeN: nextProbe }));
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
            />
          </label>

          <div className="space-y-1.5 lg:col-span-4">
            <span className="block text-[14px] font-medium text-[var(--p-ink)]">
              Y축 스케일
            </span>
            <div
              role="group"
              aria-label="Y축 스케일"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { id: 'linear', label: '선형' },
                  { id: 'log', label: '로그 (log₁₀)' },
                ] as const satisfies readonly { id: YScaleMode; label: string }[]
              ).map((scaleOpt) => {
                const active = params.yScale === scaleOpt.id;
                return (
                  <button
                    key={scaleOpt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, yScale: scaleOpt.id }))
                    }
                    className={[
                      'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                      active
                        ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                        : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                    ].join(' ')}
                  >
                    {scaleOpt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Complexity toggle pills */}
        <div className="space-y-1.5 border-t border-[var(--p-line)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[var(--p-ink)]">
              표시할 복잡도 클래스 (최소 1개 유지)
            </span>
            <span className="tabular-nums text-[13px] text-[var(--p-muted)]">
              {params.visibleClasses.length} / {ALL_COMPLEXITY_CLASSES.length}개
              선택됨
            </span>
          </div>
          <div
            role="group"
            aria-label="표시할 복잡도 클래스"
            className="flex flex-wrap gap-2"
          >
            {ALL_COMPLEXITY_CLASSES.map((classId) => {
              const meta = COMPLEXITY_META[classId];
              const active = visibleSet.has(classId);
              const isOnlyOne = active && params.visibleClasses.length === 1;

              return (
                <button
                  key={classId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleClass(classId)}
                  title={
                    isOnlyOne
                      ? '최소 1개 복잡도 곡선은 표시해야 합니다.'
                      : `${meta.notation} (${meta.koreanName}) 표시 전환`
                  }
                  className={[
                    'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                    active
                      ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[#595959] hover:border-[#111111]',
                  ].join(' ')}
                >
                  <svg
                    width="22"
                    height="8"
                    viewBox="0 0 22 8"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="0"
                      y1="4"
                      x2="22"
                      y2="4"
                      stroke={active ? meta.stroke : '#595959'}
                      strokeWidth={meta.strokeWidth}
                      strokeDasharray={
                        meta.strokeDasharray === 'none'
                          ? undefined
                          : meta.strokeDasharray
                      }
                      opacity={active ? 1 : 0.4}
                    />
                  </svg>
                  <span className="font-mono">{meta.notation}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SVG Growth Curve Plot */}
      <article
        aria-label="시간 복잡도 성장 곡선 그래프"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>
            입력 크기 n에 따른 연산량 성장 곡선 (
            {params.yScale === 'log' ? '로그 log₁₀ 축' : '선형 축'})
          </h2>
          <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2.5 py-1 font-mono text-[13px] font-medium text-[#111111]">
            기준선 n = {params.probeN} / 최대 {params.maxN}
          </span>
        </div>

        {chartModel.expExitedLinear && chartModel.linearCeiling !== null && (
          <div className="rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2 text-[14px] text-[#111111]">
            {params.visibleClasses.length === 1 &&
            params.visibleClasses[0] === 'O(2^n)' ? (
              <>
                <strong>O(2ⁿ) 안전 상한 도달:</strong>{' '}
                <code className="font-mono">n ≥ 40</code>에서는{' '}
                <code className="font-mono">2ⁿ &gt; 10¹²</code>이므로 선형 축
                상한을 <code className="font-mono">10¹² (1T)</code>에
                맞췄습니다. 정확한 근사값은 아래 카드에서 확인하고, 전체 증가
                추세는 <strong>로그 (log₁₀)</strong> 스케일로 비교해 보세요.
              </>
            ) : (
              <>
                <strong>O(2ⁿ) 선형 축 상한 돌파:</strong> 다른 곡선을 비교할 수
                있도록 Y축을{' '}
                <code className="tabular-nums font-mono">
                  {chartModel.linearCeiling.toLocaleString('ko-KR')}
                </code>
                에 맞췄습니다. 전체 폭증 추세는 <strong>로그 (log₁₀)</strong>{' '}
                스케일로 전환해 확인해 보세요.
              </>
            )}
          </div>
        )}

        {chartModel.hasExpCapPlateau && (
          <div className="rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2 text-[14px] text-[#111111]">
            <strong>O(2ⁿ) 안전 상한 표시:</strong>{' '}
            <code className="font-mono">n ≥ 40</code>에서는{' '}
            <code className="font-mono">2ⁿ &gt; 10¹²</code>이므로 그래프 상한을{' '}
            <code className="font-mono">10¹²</code>(점선 구간)에 고정했습니다.
            정확한 근사값은 아래 카드에서 확인하세요.
          </div>
        )}

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
          <svg
            role="img"
            aria-label={`n=1부터 ${params.maxN}까지 ${params.visibleClasses.join(
              ', ',
            )} 연산량 성장 곡선 (${
              params.yScale === 'log' ? '로그' : '선형'
            } 스케일, 기준선 n=${params.probeN})`}
            viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
            className="h-auto w-full min-w-[540px] block"
          >
            {/* Horizontal grid lines + Y tick labels */}
            {chartModel.yTicks.map((tick) => (
              <g key={`${tick.label}-${tick.y}`}>
                <line
                  x1={PAD_LEFT}
                  y1={tick.y}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y2={tick.y}
                  stroke="rgba(17,17,17,0.12)"
                  strokeWidth={1}
                />
                <text
                  x={PAD_LEFT - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  fill="#595959"
                  fontSize="13"
                  fontFamily="var(--font-mono)"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Vertical grid lines + X tick labels */}
            {chartModel.xTicks.map((nTick) => {
              const x = chartModel.mapX(nTick);
              return (
                <g key={nTick}>
                  <line
                    x1={x}
                    y1={PAD_TOP}
                    x2={x}
                    y2={plotBottom}
                    stroke="rgba(17,17,17,0.08)"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={plotBottom + 20}
                    textAnchor="middle"
                    fill="#595959"
                    fontSize="13"
                    fontFamily="var(--font-mono)"
                  >
                    {nTick}
                  </text>
                </g>
              );
            })}

            {/* Axes */}
            <line
              x1={PAD_LEFT}
              y1={PAD_TOP}
              x2={PAD_LEFT}
              y2={plotBottom}
              stroke="#111111"
              strokeWidth={1.5}
            />
            <line
              x1={PAD_LEFT}
              y1={plotBottom}
              x2={SVG_WIDTH - PAD_RIGHT}
              y2={plotBottom}
              stroke="#111111"
              strokeWidth={1.5}
            />

            {/* Axis titles */}
            <text
              x={PAD_LEFT + plotWidth / 2}
              y={svgHeight - 8}
              textAnchor="middle"
              fill="#111111"
              fontSize="13"
              fontWeight="500"
            >
              입력 크기 (n)
            </text>
            <text
              x={20}
              y={PAD_TOP + plotHeight / 2}
              textAnchor="middle"
              fill="#111111"
              fontSize="13"
              fontWeight="500"
              transform={`rotate(-90 20 ${PAD_TOP + plotHeight / 2})`}
            >
              {params.yScale === 'log' ? '연산 횟수 (log₁₀)' : '연산 횟수'}
            </text>

            {/* Vertical dashed probe line */}
            <line
              x1={probeX}
              y1={PAD_TOP}
              x2={probeX}
              y2={plotBottom}
              stroke="#1a4be0"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <rect
              x={safeCoord(
                Math.min(
                  SVG_WIDTH - PAD_RIGHT - 56,
                  Math.max(PAD_LEFT, probeX - 28),
                ),
                PAD_LEFT,
              )}
              y={6}
              width={56}
              height={20}
              rx={4}
              fill="#e9edf7"
              stroke="#1a4be0"
              strokeWidth={1}
            />
            <text
              x={safeCoord(
                Math.min(
                  SVG_WIDTH - PAD_RIGHT - 28,
                  Math.max(PAD_LEFT + 28, probeX),
                ),
                PAD_LEFT + 28,
              )}
              y={20}
              textAnchor="middle"
              fill="#1a4be0"
              fontSize="13"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              n={params.probeN}
            </text>

            {/* Complexity polylines */}
            {chartModel.paths.map((item) => (
              <g key={item.id}>
                {item.mainPoints.length > 0 && (
                  <polyline
                    fill="none"
                    stroke={item.meta.stroke}
                    strokeWidth={item.meta.strokeWidth}
                    strokeDasharray={
                      item.meta.strokeDasharray === 'none'
                        ? undefined
                        : item.meta.strokeDasharray
                    }
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={item.mainPoints}
                  />
                )}
                {item.cappedPoints.length > 0 && (
                  <polyline
                    fill="none"
                    stroke={item.meta.stroke}
                    strokeWidth={item.meta.strokeWidth}
                    strokeDasharray="3 4"
                    opacity={0.75}
                    points={item.cappedPoints}
                  />
                )}
                {item.exitedTopX !== null && (
                  <text
                    x={safeCoord(
                      Math.min(SVG_WIDTH - PAD_RIGHT - 42, item.exitedTopX + 6),
                      PAD_LEFT + 6,
                    )}
                    y={PAD_TOP + 15}
                    fill={item.meta.stroke}
                    fontSize="13"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {item.meta.notation} ↑
                  </text>
                )}
                {item.probeDot && !item.probeDot.clipped && (
                  <circle
                    cx={item.probeDot.cx}
                    cy={item.probeDot.cy}
                    r={4}
                    fill="#ffffff"
                    stroke={item.meta.stroke}
                    strokeWidth={2.2}
                  />
                )}
              </g>
            ))}

            {/* Direct right-edge end labels */}
            {chartModel.endLabels.map((lbl) => (
              <text
                key={lbl.id}
                x={SVG_WIDTH - PAD_RIGHT + 8}
                y={lbl.y + 4}
                fill={lbl.stroke}
                fontSize="13"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {lbl.notation}
              </text>
            ))}
          </svg>
        </div>
      </article>

      {/* Probe N Readout Cards */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>
            n = {params.probeN}일 때 예상 연산량 &amp; 2배(n ={' '}
            {params.probeN * 2}) 변화
          </h2>
          <span className="text-[13px] text-[var(--p-muted)]">
            상수 계수와 낮은 차수는 제외한 대표 증가율 기준
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {probeEvaluations.map(({ id, meta, visible, evaluation, doubled }) => (
            <div
              key={id}
              className={[
                'rounded-[var(--r-md)] border p-3.5 transition-colors',
                visible
                  ? id === 'O(log n)' || id === 'O(2^n)'
                    ? 'border-[#1a4be0] bg-[#e9edf7]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)]'
                  : 'border-dashed border-[var(--p-muted)] bg-[var(--p-surface)]',
              ].join(' ')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[15px] font-semibold text-[#111111]">
                  {meta.notation}
                </span>
                {!visible && (
                  <span className="rounded bg-white px-2 py-0.5 text-[13px] text-[var(--p-muted)]">
                    곡선 숨김
                  </span>
                )}
                <span className="text-[13px] text-[#595959]">
                  {meta.koreanName}
                </span>
              </div>

              <div className="mt-2 tabular-nums font-mono text-[18px] font-semibold text-[#1a4be0] break-words">
                {evaluation.display}
                {!evaluation.capped && (
                  <span className="ml-1 text-[13px] font-normal text-[#595959]">
                    회
                  </span>
                )}
              </div>

              {evaluation.capped && (
                <div className="mt-1 inline-block rounded bg-[#ffffff] px-2 py-0.5 text-[13px] font-medium text-[#111111]">
                  차트 상한 10¹² 초과
                </div>
              )}

              <div className="mt-1.5 tabular-nums text-[13px] text-[#595959]">
                2배(n={params.probeN * 2}):{' '}
                <code className="font-mono text-[#111111]">
                  {doubled.display}
                </code>
                {!doubled.capped ? '회' : ''} · {meta.doublingHint}
              </div>
              <div className="mt-0.5 text-[13px] text-[#595959]">
                예: {meta.example}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Time & Space Complexity Comparison Table */}
      <article
        aria-label="주요 알고리즘 시간 및 공간 복잡도 비교표"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={headingClass}>
            주요 탐색 · 정렬 알고리즘의 시간(최선·평균·최악) &amp; 공간 복잡도
          </h2>
          <span className="text-[13px] text-[var(--p-muted)]">
            m = 해시 테이블 크기, α = n / m
          </span>
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead className="bg-[var(--p-surface)] text-[13px] font-semibold text-[#111111]">
              <tr>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  알고리즘
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  구분
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  최선 (Best)
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  평균 (Average)
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  최악 (Worst)
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  공간 복잡도
                </th>
                <th scope="col" className="border-b border-[var(--p-line)] px-3 py-2.5">
                  핵심 특징
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--p-line)] text-[14px] text-[#111111]">
              {ALGORITHM_COMPLEXITY_TABLE.map((row) => (
                <tr key={row.name} className="bg-[#ffffff] hover:bg-[#f4f4f4]">
                  <th
                    scope="row"
                    className="whitespace-nowrap px-3 py-2.5 font-medium text-[#111111]"
                  >
                    {row.name}
                  </th>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span className="rounded bg-[#e9edf7] px-2 py-0.5 text-[13px] font-medium text-[#111111]">
                      {row.category}
                    </span>
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[13px]">
                    {row.best}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[13px] font-semibold text-[#1a4be0]">
                    {row.average}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[13px]">
                    {row.worst}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[13px] text-[#595959]">
                    {row.space}
                  </td>
                  <td className="px-3 py-2.5 text-[14px] text-[#595959]">
                    {row.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {/* Core concepts summary */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <h3 className="text-[15px] font-medium text-[#111111]">
            시간 복잡도 vs 공간 복잡도
          </h3>
          <p className="mt-1.5 mb-0 text-base leading-relaxed text-[var(--p-muted)]">
            시간 복잡도는 입력 크기에 따른 연산 횟수, 공간 복잡도는 추가로
            사용하는 메모리 양을 뜻합니다. 해시 테이블이나 병합 정렬처럼 공간을
            더 써서 시간을 줄이는 트레이드오프가 자주 나타납니다.
          </p>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <h3 className="text-[15px] font-medium text-[#111111]">
            빅오(Big-O) 표기법
          </h3>
          <p className="mt-1.5 mb-0 text-base leading-relaxed text-[var(--p-muted)]">
            입력 <code className="font-mono text-[#111111]">n</code>이 아주 커질
            때 증가 속도를 지배하는 최고차항만 남기고 상수 계수를 생략해
            알고리즘 성능의 상한을 비교합니다.
          </p>
        </div>

        <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
          <h3 className="text-[15px] font-medium text-[#111111]">
            최선 · 평균 · 최악의 경우
          </h3>
          <p className="mt-1.5 mb-0 text-base leading-relaxed text-[var(--p-muted)]">
            같은 알고리즘도 입력 배치에 따라 속도가 달라집니다. 안정적 성능
            보장을 위해 보통 최악(Worst)과 평균(Average)을 함께 평가합니다.
          </p>
        </div>
      </div>
    </section>
  );
}
