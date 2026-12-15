import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ACTIVATION_META,
  BOUNDARY_GRID_RES,
  DOMAIN_MAX,
  DOMAIN_MIN,
  HIDDEN_ACTIVATION_IDS,
  LAB_ID,
  LAB_TITLE,
  LEARNING_RATE_MAX,
  LEARNING_RATE_MIN,
  LOGIC_GATES,
  LOGIC_GATE_IDS,
  MLP_TOTAL_EPOCHS,
  PLOT_ACTIVATION_IDS,
  PRESET_LABELS,
  WEIGHT_MAX,
  WEIGHT_MIN,
  applyActivation,
  clampNumber,
  computeMlpBoundaryGrid,
  computeSingleBoundaryGrid,
  evaluateSinglePerceptron,
  formatPlain,
  formatSigned,
  forwardMlpPoint,
  parsePerceptronMlpParams,
  predictSinglePerceptron,
  roundTo,
  trainMlpGate,
  type ActivationId,
  type GateSample,
  type LogicGateId,
  type MlpEpochSnapshot,
  type MlpLossPoint,
  type NetworkArchId,
  type PerceptronMlpParams,
  type PlotActivationId,
} from '../engine';

interface ScopedNeuralState {
  readonly scopeKey: string;
  readonly propSeed: number;
  readonly effectiveSeed: number;
  readonly params: PerceptronMlpParams;
}

interface ProbePoint {
  readonly x1: number;
  readonly x2: number;
}

const CANVAS_SIZE = 380;
const PAD_LEFT = 46;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 42;
const PLOT_W = CANVAS_SIZE - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CANVAS_SIZE - PAD_TOP - PAD_BOTTOM;
const DOMAIN_SPAN = DOMAIN_MAX - DOMAIN_MIN;

const HIDDEN_UNIT_OPTIONS: readonly number[] = [2, 3, 4];

const ARCH_OPTIONS: readonly { id: NetworkArchId; label: string }[] = [
  { id: 'single', label: '단층 퍼셉트론' },
  { id: 'mlp', label: '다층 신경망 (MLP)' },
];

const QUICK_PROBES: readonly { label: string; x1: number; x2: number }[] = [
  { label: '(0, 0)', x1: 0, x2: 0 },
  { label: '(0, 1)', x1: 0, x2: 1 },
  { label: '(1, 0)', x1: 1, x2: 0 },
  { label: '(1, 1)', x1: 1, x2: 1 },
  { label: '(0.5, 0.5)', x1: 0.5, x2: 0.5 },
];

function createScopedState(
  scopeKey: string,
  seed: number,
  rawInitial: unknown,
): ScopedNeuralState {
  return {
    scopeKey,
    propSeed: seed,
    effectiveSeed: seed,
    params: parsePerceptronMlpParams(rawInitial),
  };
}

function toParamsRecord(params: PerceptronMlpParams): Record<string, unknown> {
  return {
    gate: params.gate,
    hiddenUnits: params.hiddenUnits,
    arch: params.arch,
    activation: params.activation,
    learningRate: params.learningRate,
    w1: params.w1,
    w2: params.w2,
    bias: params.bias,
  };
}

function toCanvasX(x1: number): number {
  return PAD_LEFT + ((x1 - DOMAIN_MIN) / DOMAIN_SPAN) * PLOT_W;
}

function toCanvasY(x2: number): number {
  return PAD_TOP + ((DOMAIN_MAX - x2) / DOMAIN_SPAN) * PLOT_H;
}

function clipLineInDomain(
  w1: number,
  w2: number,
  bias: number,
): [{ x1: number; x2: number }, { x1: number; x2: number }] | null {
  const eps = 1e-8;
  const hits: { x1: number; x2: number }[] = [];

  const pushUnique = (x1: number, x2: number) => {
    if (
      x1 < DOMAIN_MIN - 1e-5 ||
      x1 > DOMAIN_MAX + 1e-5 ||
      x2 < DOMAIN_MIN - 1e-5 ||
      x2 > DOMAIN_MAX + 1e-5
    ) {
      return;
    }
    const cx = clampNumber(x1, DOMAIN_MIN, DOMAIN_MAX);
    const cy = clampNumber(x2, DOMAIN_MIN, DOMAIN_MAX);
    if (!hits.some((h) => Math.hypot(h.x1 - cx, h.x2 - cy) < 1e-4)) {
      hits.push({ x1: cx, x2: cy });
    }
  };

  if (Math.abs(w2) > eps) {
    pushUnique(DOMAIN_MIN, -(w1 * DOMAIN_MIN + bias) / w2);
    pushUnique(DOMAIN_MAX, -(w1 * DOMAIN_MAX + bias) / w2);
  }
  if (Math.abs(w1) > eps) {
    pushUnique(-(w2 * DOMAIN_MIN + bias) / w1, DOMAIN_MIN);
    pushUnique(-(w2 * DOMAIN_MAX + bias) / w1, DOMAIN_MAX);
  }

  if (hits.length < 2) {
    return null;
  }
  return [hits[0], hits[hits.length - 1]];
}

function drawDecisionCanvas(
  canvas: HTMLCanvasElement,
  grid: Float32Array,
  gridRes: number,
  samples: readonly GateSample[],
  sampleCorrect: readonly boolean[],
  arch: NetworkArchId,
  singleWeights: { w1: number; w2: number; bias: number },
  mlpSnapshot: MlpEpochSnapshot | null,
  showHiddenLines: boolean,
  probe: ProbePoint,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const dpr = Math.min(
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
      ? window.devicePixelRatio || 1
      : 1,
    2,
  );
  const pixelSize = Math.round(CANVAS_SIZE * dpr);
  if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
    canvas.width = pixelSize;
    canvas.height = pixelSize;
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Clean background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Shaded 2D decision region (strict white-link-blue)
  const cellW = PLOT_W / gridRes;
  const cellH = PLOT_H / gridRes;
  for (let row = 0; row < gridRes; row += 1) {
    const py = PAD_TOP + row * cellH;
    const offset = row * gridRes;
    for (let col = 0; col < gridRes; col += 1) {
      const prob1 = grid[offset + col];
      ctx.fillStyle = prob1 >= 0.5 ? '#dbe5ff' : '#f4f4f4';
      ctx.fillRect(
        PAD_LEFT + col * cellW,
        py,
        cellW + 0.6,
        cellH + 0.6,
      );
    }
  }

  // Reference grid lines at 0, 0.5, 1
  ctx.strokeStyle = 'rgba(17,17,17,0.12)';
  ctx.lineWidth = 1;
  for (const t of [0, 0.5, 1]) {
    const gx = toCanvasX(t);
    ctx.beginPath();
    ctx.moveTo(gx, PAD_TOP);
    ctx.lineTo(gx, PAD_TOP + PLOT_H);
    ctx.stroke();

    const gy = toCanvasY(t);
    ctx.beginPath();
    ctx.moveTo(PAD_LEFT, gy);
    ctx.lineTo(PAD_LEFT + PLOT_W, gy);
    ctx.stroke();
  }

  // Clipped decision boundaries
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD_LEFT, PAD_TOP, PLOT_W, PLOT_H);
  ctx.clip();

  if (arch === 'single') {
    const seg = clipLineInDomain(
      singleWeights.w1,
      singleWeights.w2,
      singleWeights.bias,
    );
    if (seg) {
      ctx.strokeStyle = '#1a4be0';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(toCanvasX(seg[0].x1), toCanvasY(seg[0].x2));
      ctx.lineTo(toCanvasX(seg[1].x1), toCanvasY(seg[1].x2));
      ctx.stroke();
    }
  } else {
    // Optional individual hidden-neuron linear hyperplanes
    if (showHiddenLines && mlpSnapshot) {
      ctx.strokeStyle = '#595959';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      for (let h = 0; h < mlpSnapshot.wHidden.length; h += 1) {
        const seg = clipLineInDomain(
          mlpSnapshot.wHidden[h][0],
          mlpSnapshot.wHidden[h][1],
          mlpSnapshot.bHidden[h],
        );
        if (seg) {
          ctx.beginPath();
          ctx.moveTo(toCanvasX(seg[0].x1), toCanvasY(seg[0].x2));
          ctx.lineTo(toCanvasX(seg[1].x1), toCanvasY(seg[1].x2));
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // Crisp p = 0.5 non-linear contour edges
    ctx.strokeStyle = '#1a4be0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let row = 0; row < gridRes; row += 1) {
      const offset = row * gridRes;
      for (let col = 0; col < gridRes; col += 1) {
        const cls = grid[offset + col] >= 0.5 ? 1 : 0;
        if (col + 1 < gridRes) {
          const rightCls = grid[offset + col + 1] >= 0.5 ? 1 : 0;
          if (cls !== rightCls) {
            const ex = PAD_LEFT + (col + 1) * cellW;
            const ey = PAD_TOP + row * cellH;
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex, ey + cellH);
          }
        }
        if (row + 1 < gridRes) {
          const downCls = grid[offset + gridRes + col] >= 0.5 ? 1 : 0;
          if (cls !== downCls) {
            const ex = PAD_LEFT + col * cellW;
            const ey = PAD_TOP + (row + 1) * cellH;
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex + cellW, ey);
          }
        }
      }
    }
    ctx.stroke();
  }

  ctx.restore();

  // Plot frame border
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(PAD_LEFT, PAD_TOP, PLOT_W, PLOT_H);

  // Interactive probe crosshair
  const px = toCanvasX(probe.x1);
  const py = toCanvasY(probe.x2);
  ctx.save();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px, PAD_TOP);
  ctx.lineTo(px, PAD_TOP + PLOT_H);
  ctx.moveTo(PAD_LEFT, py);
  ctx.lineTo(PAD_LEFT + PLOT_W, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1a4be0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Gate input points (colorblind-safe shape encoding: circle = 1, square = 0)
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const isCorrect = sampleCorrect[i] ?? false;
    const cx = toCanvasX(sample.x1);
    const cy = toCanvasY(sample.x2);

    if (!isCorrect) {
      ctx.save();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (sample.target === 1) {
      ctx.fillStyle = '#1a4be0';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const half = 9.5;
      ctx.fillStyle = '#111111';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
      ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
    }

    // Coordinate + correctness label near point
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    const labelY = sample.x2 === 1 ? cy - 18 : cy + 27;
    ctx.fillText(
      isCorrect ? sample.label : `${sample.label} ✕`,
      cx,
      labelY,
    );
  }

  // Axis tick labels
  ctx.fillStyle = '#595959';
  ctx.font = '12px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  for (const t of [0, 0.5, 1]) {
    ctx.fillText(String(t), toCanvasX(t), PAD_TOP + PLOT_H + 18);
  }
  ctx.textAlign = 'right';
  for (const t of [0, 0.5, 1]) {
    ctx.fillText(String(t), PAD_LEFT - 8, toCanvasY(t) + 4);
  }

  ctx.fillStyle = '#111111';
  ctx.font = '500 13px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('입력 x₁', PAD_LEFT + PLOT_W / 2, CANVAS_SIZE - 8);

  ctx.save();
  ctx.translate(14, PAD_TOP + PLOT_H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('입력 x₂', 0, 0);
  ctx.restore();

  ctx.restore();
}

function edgeStrokeWidth(weight: number): number {
  return clampNumber(1.3 + Math.abs(weight) * 0.85, 1.3, 5.2);
}

function NetworkArchitectureSvg({
  arch,
  singleWeights,
  mlpSnapshot,
  probe,
  probeHiddenAct,
  probeOutput,
}: {
  arch: NetworkArchId;
  singleWeights: { w1: number; w2: number; bias: number };
  mlpSnapshot: MlpEpochSnapshot | null;
  probe: ProbePoint;
  probeHiddenAct: readonly number[];
  probeOutput: number;
}) {
  const width = 440;
  const height = 290;
  const inputX = 72;
  const inputYs = [92, 198];
  const hiddenX = 220;
  const outX = arch === 'single' ? 345 : 368;
  const outY = 145;

  const hiddenCount = mlpSnapshot ? mlpSnapshot.wHidden.length : 0;
  const hiddenYs: number[] = [];
  if (hiddenCount > 0) {
    const topY = hiddenCount === 2 ? 78 : hiddenCount === 3 ? 56 : 44;
    const bottomY = hiddenCount === 2 ? 212 : hiddenCount === 3 ? 234 : 246;
    const gap = hiddenCount === 1 ? 0 : (bottomY - topY) / (hiddenCount - 1);
    for (let h = 0; h < hiddenCount; h += 1) {
      hiddenYs.push(topY + h * gap);
    }
  }

  const label =
    arch === 'single'
      ? `단층 퍼셉트론 구조도: 입력 x1, x2가 가중치 w1=${formatPlain(singleWeights.w1, 1)}, w2=${formatPlain(singleWeights.w2, 1)}, 편향 b=${formatPlain(singleWeights.bias, 1)}로 출력 노드에 연결됨`
      : `다층 신경망 구조도: 입력 2개, 은닉 뉴런 ${hiddenCount}개, 출력 1개`;

  const renderWeightPill = (
    x: number,
    y: number,
    text: string,
    positive: boolean,
    key: string,
  ) => (
    <g key={key}>
      <rect
        x={x - 22}
        y={y - 10}
        width={44}
        height={19}
        rx={4}
        fill="#ffffff"
        stroke={positive ? '#1a4be0' : '#595959'}
        strokeWidth={0.9}
      />
      <text
        x={x}
        y={y + 3.5}
        textAnchor="middle"
        fontSize={11}
        fontFamily="var(--font-mono)"
        fill={positive ? '#1a4be0' : '#111111'}
      >
        {text}
      </text>
    </g>
  );

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full select-none"
    >
      {/* Column headers */}
      <text
        x={inputX}
        y={20}
        textAnchor="middle"
        fontSize={13}
        fill="#595959"
        fontWeight={500}
      >
        입력층 (2)
      </text>
      {arch === 'mlp' && (
        <text
          x={hiddenX}
          y={20}
          textAnchor="middle"
          fontSize={13}
          fill="#595959"
          fontWeight={500}
        >
          은닉층 ({hiddenCount})
        </text>
      )}
      <text
        x={outX}
        y={20}
        textAnchor="middle"
        fontSize={13}
        fill="#595959"
        fontWeight={500}
      >
        출력층 (1)
      </text>

      {/* Connections */}
      {arch === 'single' ? (
        <>
          {[singleWeights.w1, singleWeights.w2].map((w, idx) => {
            const positive = w >= 0;
            const y1 = inputYs[idx];
            return (
              <line
                key={`s-edge-${idx}`}
                x1={inputX + 26}
                y1={y1}
                x2={outX - 28}
                y2={outY}
                stroke={positive ? '#1a4be0' : '#595959'}
                strokeWidth={edgeStrokeWidth(w)}
                strokeDasharray={positive ? undefined : '6 4'}
              />
            );
          })}
          {[singleWeights.w1, singleWeights.w2].map((w, idx) => {
            const mx = (inputX + outX) / 2;
            const my = (inputYs[idx] + outY) / 2 + (idx === 0 ? -12 : 12);
            return renderWeightPill(
              mx,
              my,
              formatSigned(w, 1),
              w >= 0,
              `s-pill-${idx}`,
            );
          })}
        </>
      ) : (
        mlpSnapshot && (
          <>
            {/* Input -> Hidden edges */}
            {mlpSnapshot.wHidden.map((pair, h) =>
              pair.map((w, i) => {
                const positive = w >= 0;
                return (
                  <line
                    key={`ih-${i}-${h}`}
                    x1={inputX + 24}
                    y1={inputYs[i]}
                    x2={hiddenX - 22}
                    y2={hiddenYs[h]}
                    stroke={positive ? '#1a4be0' : '#595959'}
                    strokeWidth={edgeStrokeWidth(w)}
                    strokeDasharray={positive ? undefined : '6 4'}
                  />
                );
              }),
            )}
            {/* Hidden -> Output edges */}
            {mlpSnapshot.wOut.map((w, h) => {
              const positive = w >= 0;
              return (
                <line
                  key={`ho-${h}`}
                  x1={hiddenX + 22}
                  y1={hiddenYs[h]}
                  x2={outX - 26}
                  y2={outY}
                  stroke={positive ? '#1a4be0' : '#595959'}
                  strokeWidth={edgeStrokeWidth(w)}
                  strokeDasharray={positive ? undefined : '6 4'}
                />
              );
            })}
            {/* Weight numeric pills (staggered to avoid overlap) */}
            {hiddenCount <= 3 &&
              mlpSnapshot.wHidden.map((pair, h) =>
                pair.map((w, i) => {
                  const t = i === 0 ? 0.36 : 0.64;
                  const px = inputX + 24 + (hiddenX - inputX - 46) * t;
                  const py = inputYs[i] + (hiddenYs[h] - inputYs[i]) * t;
                  return renderWeightPill(
                    px,
                    py,
                    formatSigned(w, 1),
                    w >= 0,
                    `ih-pill-${i}-${h}`,
                  );
                }),
              )}
            {mlpSnapshot.wOut.map((w, h) => {
              const t = 0.52;
              const px = hiddenX + 22 + (outX - hiddenX - 48) * t;
              const py = hiddenYs[h] + (outY - hiddenYs[h]) * t;
              return renderWeightPill(
                px,
                py,
                formatSigned(w, 1),
                w >= 0,
                `ho-pill-${h}`,
              );
            })}
          </>
        )
      )}

      {/* Input nodes */}
      {[probe.x1, probe.x2].map((val, idx) => (
        <g key={`in-${idx}`}>
          <circle
            cx={inputX}
            cy={inputYs[idx]}
            r={24}
            fill={val >= 0.5 ? '#dbe5ff' : '#f4f4f4'}
            stroke="#111111"
            strokeWidth={1.8}
          />
          <text
            x={inputX}
            y={inputYs[idx] - 3}
            textAnchor="middle"
            fontSize={13}
            fontWeight={600}
            fill="#111111"
          >
            {idx === 0 ? 'x₁' : 'x₂'}
          </text>
          <text
            x={inputX}
            y={inputYs[idx] + 13}
            textAnchor="middle"
            fontSize={11}
            fontFamily="var(--font-mono)"
            fill="#595959"
          >
            {val.toFixed(1)}
          </text>
        </g>
      ))}

      {/* Hidden nodes (MLP) */}
      {arch === 'mlp' &&
        mlpSnapshot &&
        hiddenYs.map((cy, h) => {
          const act = probeHiddenAct[h] ?? 0;
          const biasVal = mlpSnapshot.bHidden[h] ?? 0;
          const activeStrong = act >= 0.5;
          return (
            <g key={`hid-${h}`}>
              <circle
                cx={hiddenX}
                cy={cy}
                r={21}
                fill={activeStrong ? '#dbe5ff' : '#f4f4f4'}
                stroke={activeStrong ? '#1a4be0' : '#111111'}
                strokeWidth={1.8}
              />
              <text
                x={hiddenX}
                y={cy - 2}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fill="#111111"
              >
                h{h + 1}
              </text>
              <text
                x={hiddenX}
                y={cy + 12}
                textAnchor="middle"
                fontSize={10.5}
                fontFamily="var(--font-mono)"
                fill="#595959"
              >
                {formatPlain(act, 2)}
              </text>
              <text
                x={hiddenX}
                y={cy + 33}
                textAnchor="middle"
                fontSize={10.5}
                fontFamily="var(--font-mono)"
                fill="#595959"
              >
                b {formatSigned(biasVal, 1)}
              </text>
            </g>
          );
        })}

      {/* Output node */}
      <g>
        <circle
          cx={outX}
          cy={outY}
          r={27}
          fill={probeOutput >= 0.5 ? '#1a4be0' : '#111111'}
          stroke="#ffffff"
          strokeWidth={2}
        />
        <text
          x={outX}
          y={outY - 3}
          textAnchor="middle"
          fontSize={13}
          fontWeight={600}
          fill="#ffffff"
        >
          ŷ
        </text>
        <text
          x={outX}
          y={outY + 13}
          textAnchor="middle"
          fontSize={11}
          fontFamily="var(--font-mono)"
          fill="#ffffff"
        >
          {probeOutput.toFixed(2)}
        </text>
        <text
          x={outX}
          y={outY + 42}
          textAnchor="middle"
          fontSize={11.5}
          fontFamily="var(--font-mono)"
          fill="#595959"
        >
          b{' '}
          {formatSigned(
            arch === 'single'
              ? singleWeights.bias
              : (mlpSnapshot?.bOut ?? 0),
            1,
          )}
        </text>
      </g>

      {/* Footer note for H=4 input-hidden pills */}
      {arch === 'mlp' && hiddenCount === 4 && (
        <text
          x={width / 2}
          y={height - 4}
          textAnchor="middle"
          fontSize={11.5}
          fill="#595959"
        >
          은닉 뉴런 4개는 선 굵기·점선으로 입력 가중치 부호와 크기를 표시합니다.
        </text>
      )}
    </svg>
  );
}

function LossCurveSvg({
  lossCurve,
  currentEpoch,
  currentMse,
}: {
  lossCurve: readonly MlpLossPoint[];
  currentEpoch: number;
  currentMse: number;
}) {
  const width = 460;
  const height = 210;
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMax = useMemo(() => {
    let peak = 0.3;
    for (const pt of lossCurve) {
      if (pt.mse > peak) {
        peak = pt.mse;
      }
    }
    return Math.ceil(peak * 10) / 10;
  }, [lossCurve]);

  const toX = (ep: number) => padL + (ep / MLP_TOTAL_EPOCHS) * plotW;
  const toY = (mse: number) =>
    padT + ((yMax - clampNumber(mse, 0, yMax)) / Math.max(0.05, yMax)) * plotH;

  const polyline = useMemo(() => {
    const spanY = Math.max(0.05, yMax);
    return lossCurve
      .map((pt) => {
        const x = padL + (pt.epoch / MLP_TOTAL_EPOCHS) * plotW;
        const y = padT + ((yMax - clampNumber(pt.mse, 0, yMax)) / spanY) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [lossCurve, yMax, padL, padT, plotW, plotH]);

  const markerX = toX(currentEpoch);
  const markerY = toY(currentMse);

  const yTicks = [yMax, roundTo(yMax / 2, 2), 0];

  return (
    <svg
      role="img"
      aria-label={`에포크 0부터 ${MLP_TOTAL_EPOCHS}까지의 MSE 손실 곡선. 현재 에포크 ${currentEpoch}의 손실은 ${currentMse.toFixed(4)}`}
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full select-none"
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        fill="#f4f4f4"
        stroke="rgba(17,17,17,0.12)"
      />
      {yTicks.map((tick) => {
        const y = toY(tick);
        return (
          <g key={`yt-${tick}`}>
            <line
              x1={padL}
              y1={y}
              x2={padL + plotW}
              y2={y}
              stroke="rgba(17,17,17,0.12)"
            />
            <text
              x={padL - 8}
              y={y + 4}
              textAnchor="end"
              fontSize={12}
              fontFamily="var(--font-mono)"
              fill="#595959"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        );
      })}
      {[0, 500, 1000, 1500, 2000].map((ep) => (
        <text
          key={`xt-${ep}`}
          x={toX(ep)}
          y={padT + plotH + 17}
          textAnchor="middle"
          fontSize={12}
          fontFamily="var(--font-mono)"
          fill="#595959"
        >
          {ep}
        </text>
      ))}
      <text
        x={padL + plotW / 2}
        y={height - 4}
        textAnchor="middle"
        fontSize={12.5}
        fill="#595959"
      >
        학습 에포크 (Epoch)
      </text>

      {polyline && (
        <polyline
          fill="none"
          stroke="#1a4be0"
          strokeWidth={2.4}
          points={polyline}
        />
      )}

      {/* Current epoch vertical marker */}
      <line
        x1={markerX}
        y1={padT}
        x2={markerX}
        y2={padT + plotH}
        stroke="#111111"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      <circle
        cx={markerX}
        cy={markerY}
        r={5.5}
        fill="#1a4be0"
        stroke="#ffffff"
        strokeWidth={2}
      />
    </svg>
  );
}

function SingleResponseSvg({
  rows,
}: {
  rows: readonly {
    label: string;
    z: number;
    target: 0 | 1;
    sigmoidOut: number;
    correctStep: boolean;
  }[];
}) {
  const width = 460;
  const height = 210;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const zMin = -6;
  const zMax = 6;

  const toX = (z: number) =>
    padL + ((clampNumber(z, zMin, zMax) - zMin) / (zMax - zMin)) * plotW;
  const toY = (v: number) => padT + (1 - clampNumber(v, 0, 1)) * plotH;

  const sigPts = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i += 1) {
      const z = zMin + (i / 60) * (zMax - zMin);
      const x = padL + ((z - zMin) / (zMax - zMin)) * plotW;
      const y = padT + (1 - applyActivation('sigmoid', z)) * plotH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [padL, padT, plotW, plotH, zMin, zMax]);

  const zeroX = toX(0);

  return (
    <svg
      role="img"
      aria-label="가중합 z에 따른 계단 함수와 시그모이드 함수 출력 및 4개 논리 입력 위치"
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full select-none"
    >
      <rect
        x={padL}
        y={padT}
        width={plotW}
        height={plotH}
        fill="#f4f4f4"
        stroke="rgba(17,17,17,0.12)"
      />
      {[0, 0.5, 1].map((v) => (
        <g key={`sv-${v}`}>
          <line
            x1={padL}
            y1={toY(v)}
            x2={padL + plotW}
            y2={toY(v)}
            stroke="rgba(17,17,17,0.12)"
          />
          <text
            x={padL - 8}
            y={toY(v) + 4}
            textAnchor="end"
            fontSize={12}
            fontFamily="var(--font-mono)"
            fill="#595959"
          >
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      <line
        x1={zeroX}
        y1={padT}
        x2={zeroX}
        y2={padT + plotH}
        stroke="#8a8a8a"
        strokeDasharray="4 3"
      />
      {/* Step curve */}
      <polyline
        fill="none"
        stroke="#595959"
        strokeWidth={1.8}
        strokeDasharray="6 4"
        points={`${toX(zMin)},${toY(0)} ${zeroX},${toY(0)} ${zeroX},${toY(1)} ${toX(zMax)},${toY(1)}`}
      />
      {/* Sigmoid curve */}
      <polyline
        fill="none"
        stroke="#1a4be0"
        strokeWidth={2.4}
        points={sigPts}
      />

      {rows.map((row, idx) => {
        const cx = toX(row.z);
        const cy = toY(row.sigmoidOut);
        const yOff = idx % 2 === 0 ? -12 : 18;
        return (
          <g key={row.label}>
            {row.target === 1 ? (
              <circle
                cx={cx}
                cy={cy}
                r={5.5}
                fill="#1a4be0"
                stroke="#ffffff"
                strokeWidth={1.8}
              />
            ) : (
              <rect
                x={cx - 5}
                y={cy - 5}
                width={10}
                height={10}
                fill="#111111"
                stroke="#ffffff"
                strokeWidth={1.8}
              />
            )}
            <text
              x={cx}
              y={clampNumber(cy + yOff, padT + 12, padT + plotH - 4)}
              textAnchor="middle"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
              fill="#111111"
            >
              {row.label}
            </text>
          </g>
        );
      })}

      {[-6, -3, 0, 3, 6].map((z) => (
        <text
          key={`zt-${z}`}
          x={toX(z)}
          y={padT + plotH + 17}
          textAnchor="middle"
          fontSize={12}
          fontFamily="var(--font-mono)"
          fill="#595959"
        >
          {z}
        </text>
      ))}
      <text
        x={padL + plotW / 2}
        y={height - 4}
        textAnchor="middle"
        fontSize={12.5}
        fill="#595959"
      >
        가중합 z = w₁x₁ + w₂x₂ + b (점선: 임계값 z = 0)
      </text>
    </svg>
  );
}

function ActivationComparisonSvg({
  activeKind,
}: {
  activeKind: PlotActivationId;
}) {
  const width = 460;
  const height = 210;
  const cols = 2;
  const cellW = 220;
  const cellH = 96;
  const gapX = 20;
  const gapY = 18;

  const curves = useMemo(() => {
    const out: Record<PlotActivationId, { line: string; yZero: number; xZero: number }> = {
      step: { line: '', yZero: 0, xZero: 0 },
      sigmoid: { line: '', yZero: 0, xZero: 0 },
      tanh: { line: '', yZero: 0, xZero: 0 },
      relu: { line: '', yZero: 0, xZero: 0 },
    };
    const px = 14;
    const py = 26;
    const pw = cellW - 28;
    const ph = cellH - 36;

    for (const kind of PLOT_ACTIVATION_IDS) {
      const yMin = kind === 'tanh' ? -1.2 : -0.25;
      const yMax = kind === 'relu' ? 4.2 : 1.25;
      const zMin = -4;
      const zMax = 4;
      const mapX = (z: number) => px + ((z - zMin) / (zMax - zMin)) * pw;
      const mapY = (v: number) =>
        py + ((yMax - clampNumber(v, yMin, yMax)) / (yMax - yMin)) * ph;

      if (kind === 'step') {
        const zx = mapX(0);
        out[kind] = {
          line: `${mapX(zMin).toFixed(1)},${mapY(0).toFixed(1)} ${zx.toFixed(1)},${mapY(0).toFixed(1)} ${zx.toFixed(1)},${mapY(1).toFixed(1)} ${mapX(zMax).toFixed(1)},${mapY(1).toFixed(1)}`,
          xZero: zx,
          yZero: mapY(0),
        };
      } else {
        const pts: string[] = [];
        for (let i = 0; i <= 40; i += 1) {
          const z = zMin + (i / 40) * (zMax - zMin);
          pts.push(`${mapX(z).toFixed(1)},${mapY(applyActivation(kind, z)).toFixed(1)}`);
        }
        out[kind] = {
          line: pts.join(' '),
          xZero: mapX(0),
          yZero: mapY(0),
        };
      }
    }
    return out;
  }, []);

  return (
    <svg
      role="img"
      aria-label="계단, Sigmoid, Tanh, ReLU 활성화 함수 4종 비교 그래프"
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full select-none"
    >
      {PLOT_ACTIVATION_IDS.map((kind, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ox = col * (cellW + gapX);
        const oy = row * (cellH + gapY);
        const isActive = kind === activeKind;
        const meta = ACTIVATION_META[kind];
        const curve = curves[kind];

        return (
          <g key={kind} transform={`translate(${ox}, ${oy})`}>
            <rect
              x={0.5}
              y={0.5}
              width={cellW - 1}
              height={cellH - 1}
              rx={8}
              fill={isActive ? '#e9edf7' : '#f4f4f4'}
              stroke={isActive ? '#1a4be0' : 'rgba(17,17,17,0.12)'}
              strokeWidth={isActive ? 1.8 : 1}
            />
            <text
              x={12}
              y={18}
              fontSize={12.5}
              fontWeight={600}
              fill={isActive ? '#1a4be0' : '#111111'}
            >
              {meta.label}
            </text>
            <text
              x={cellW - 12}
              y={18}
              textAnchor="end"
              fontSize={11}
              fontFamily="var(--font-mono)"
              fill="#595959"
            >
              {meta.rangeLabel}
            </text>
            {/* Axes */}
            <line
              x1={14}
              y1={curve.yZero}
              x2={cellW - 14}
              y2={curve.yZero}
              stroke="#8a8a8a"
              strokeWidth={0.9}
              strokeDasharray="3 3"
            />
            <line
              x1={curve.xZero}
              y1={26}
              x2={curve.xZero}
              y2={cellH - 10}
              stroke="#8a8a8a"
              strokeWidth={0.9}
              strokeDasharray="3 3"
            />
            <polyline
              fill="none"
              stroke={isActive ? '#1a4be0' : '#111111'}
              strokeWidth={isActive ? 2.5 : 1.9}
              points={curve.line}
            />
          </g>
        );
      })}
    </svg>
  );
}

export default function PerceptronMlpPreset({
  presetId,
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const scopeKey = `${presetId}:${resetSignal}`;

  const [state, setState] = useState<ScopedNeuralState>(() =>
    createScopedState(scopeKey, seed, initialParams),
  );
  const [probe, setProbe] = useState<ProbePoint>({ x1: 0.5, x2: 0.5 });
  const [showHiddenLines, setShowHiddenLines] = useState(true);
  const [statusNotice, setStatusNotice] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Effect 1: Post-render ref sync ONLY (zero render-time ref mutations)
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Effect 2: Re-hydrate cleanly on resetSignal / preset / propSeed changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) => {
      if (prev.scopeKey !== scopeKey) {
        return createScopedState(scopeKey, seed, nextInitial);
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
    setStatusNotice('');
  }, [scopeKey, seed]);

  const isSynced = state.scopeKey === scopeKey && state.propSeed === seed;
  const { params, effectiveSeed: activeSeed } = state;
  const gateMeta = LOGIC_GATES[params.gate];

  const singleEval = useMemo(
    () =>
      evaluateSinglePerceptron(params.gate, params.w1, params.w2, params.bias),
    [params.gate, params.w1, params.w2, params.bias],
  );

  const mlpResult = useMemo(
    () =>
      params.arch === 'mlp'
        ? trainMlpGate(
            params.gate,
            params.hiddenUnits,
            params.activation,
            activeSeed,
            params.learningRate,
          )
        : null,
    [
      params.arch,
      params.gate,
      params.hiddenUnits,
      params.activation,
      activeSeed,
      params.learningRate,
    ],
  );

  const totalSteps = mlpResult ? mlpResult.snapshots.length : 0;
  const player = useStepPlayer(totalSteps, 360);
  const resetPlayer = player.reset;

  const playbackResetKey = `${scopeKey}:${activeSeed}:${params.arch}:${params.gate}:${params.hiddenUnits}:${params.activation}:${params.learningRate}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackResetKey, resetPlayer]);

  const currentSnapshot = useMemo<MlpEpochSnapshot | null>(() => {
    if (!mlpResult || mlpResult.snapshots.length === 0) {
      return null;
    }
    const idx = Math.min(player.currentStep, mlpResult.snapshots.length - 1);
    return mlpResult.snapshots[idx];
  }, [mlpResult, player.currentStep]);

  const boundaryGrid = useMemo(() => {
    if (params.arch === 'single') {
      return computeSingleBoundaryGrid(
        params.w1,
        params.w2,
        params.bias,
        BOUNDARY_GRID_RES,
      );
    }
    if (currentSnapshot) {
      return computeMlpBoundaryGrid(
        currentSnapshot,
        params.activation,
        BOUNDARY_GRID_RES,
      );
    }
    return new Float32Array(BOUNDARY_GRID_RES * BOUNDARY_GRID_RES);
  }, [
    params.arch,
    params.w1,
    params.w2,
    params.bias,
    params.activation,
    currentSnapshot,
  ]);

  const sampleCorrect = useMemo<readonly boolean[]>(() => {
    if (params.arch === 'single') {
      return singleEval.rows.map((r) => r.correctStep);
    }
    return currentSnapshot
      ? currentSnapshot.rows.map((r) => r.correct)
      : [false, false, false, false];
  }, [params.arch, singleEval.rows, currentSnapshot]);

  const probeEval = useMemo(() => {
    if (params.arch === 'single') {
      const res = predictSinglePerceptron(
        probe.x1,
        probe.x2,
        params.w1,
        params.w2,
        params.bias,
      );
      return {
        z: res.z,
        hiddenAct: [] as number[],
        output: res.sigmoidOut,
        predicted: res.stepOut,
      };
    }
    if (currentSnapshot) {
      const fwd = forwardMlpPoint(
        currentSnapshot,
        params.activation,
        probe.x1,
        probe.x2,
      );
      return {
        z: fwd.outPre,
        hiddenAct: fwd.hiddenAct,
        output: fwd.output,
        predicted: fwd.predicted,
      };
    }
    return {
      z: 0,
      hiddenAct: [] as number[],
      output: 0.5,
      predicted: 1 as 0 | 1,
    };
  }, [
    params.arch,
    params.w1,
    params.w2,
    params.bias,
    params.activation,
    currentSnapshot,
    probe.x1,
    probe.x2,
  ]);

  // Draw Canvas 2D (jsdom-safe no-op when getContext('2d') returns null)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    drawDecisionCanvas(
      canvas,
      boundaryGrid,
      BOUNDARY_GRID_RES,
      gateMeta.samples,
      sampleCorrect,
      params.arch,
      { w1: params.w1, w2: params.w2, bias: params.bias },
      currentSnapshot,
      showHiddenLines,
      probe,
    );
  }, [
    boundaryGrid,
    gateMeta.samples,
    sampleCorrect,
    params.arch,
    params.w1,
    params.w2,
    params.bias,
    currentSnapshot,
    showHiddenLines,
    probe,
  ]);

  const stepPlayback = useMemo<StepPlaybackState | null>(() => {
    if (params.arch !== 'mlp' || !currentSnapshot) {
      return null;
    }
    return {
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `Epoch ${currentSnapshot.epoch} (${player.currentStep + 1} / ${player.totalSteps})`,
      onPlayPause: player.onPlayPause,
      onStepDelta: player.onStepDelta,
      onSeek: player.onSeek,
      onSpeedChange: player.onSpeedChange,
    };
  }, [
    params.arch,
    currentSnapshot,
    player.currentStep,
    player.totalSteps,
    player.isPlaying,
    player.speedMs,
    player.onPlayPause,
    player.onStepDelta,
    player.onSeek,
    player.onSpeedChange,
  ]);

  // Effect 3: Emit playback state (re-emits on scopeKey / resetSignal even at step 0)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [isSynced, scopeKey, resetSignal, stepPlayback]);

  // Clear playback bar on unmount
  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Effect 4: Emit URL params (STRICTLY decoupled from player.currentStep!)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toParamsRecord(params), activeSeed);
  }, [isSynced, scopeKey, params, activeSeed]);

  const summary = useMemo<LabExperimentSummary>(() => {
    if (params.arch === 'single') {
      const pct = Math.round(singleEval.accuracy * 100);
      return {
        labTitle: LAB_TITLE,
        presetLabel: PRESET_LABELS['perceptron-mlp'],
        seed: activeSeed,
        params: [
          { label: '모델 구조', value: '단층 퍼셉트론 (2 → 1)' },
          { label: '논리 게이트', value: params.gate },
          {
            label: '가중치 (w₁, w₂)',
            value: `${formatPlain(params.w1, 1)}, ${formatPlain(params.w2, 1)}`,
          },
          { label: '편향 (b)', value: formatPlain(params.bias, 1) },
        ],
        metrics: [
          { label: '계단 함수 정확도', value: `${pct}%` },
          {
            label: '정답 / 전체 입력',
            value: `${singleEval.correctCount} / 4`,
          },
          { label: '시그모이드 MSE 손실', value: singleEval.mse.toFixed(4) },
          {
            label: '선형 분리 가능성',
            value: gateMeta.linearlySeparable
              ? '가능 (직선 1개 4/4)'
              : '불가 (최대 3/4 = 75%)',
          },
        ],
        observationNote: gateMeta.linearlySeparable
          ? `단층 퍼셉트론으로 ${params.gate} 게이트에 직선 경계(${formatPlain(params.w1, 1)}x₁ ${formatSigned(params.w2, 1)}x₂ ${formatSigned(params.bias, 1)} = 0)를 적용한 결과 ${singleEval.correctCount}/4(${pct}%) 분류되었습니다.`
          : `XOR 게이트는 직선 경계 하나로 최대 3/4(75%)까지만 분류할 수 있습니다. 현재 정확도는 ${singleEval.correctCount}/4(${pct}%)입니다.`,
        reproduceUrl: '',
      };
    }

    const snap = currentSnapshot ?? mlpResult?.finalSnapshot;
    const finalSnap = mlpResult?.finalSnapshot;
    const epoch = snap ? snap.epoch : 0;
    const correct = snap ? snap.correctCount : 0;
    const pct = snap ? Math.round(snap.accuracy * 100) : 0;
    const mse = snap ? snap.mse : 0;
    const finalPct = finalSnap ? Math.round(finalSnap.accuracy * 100) : 0;
    const finalCorrect = finalSnap ? finalSnap.correctCount : 0;
    const finalMse = finalSnap ? finalSnap.mse : 0;

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['perceptron-mlp'],
      seed: activeSeed,
      params: [
        {
          label: '모델 구조',
          value: `다층 신경망 MLP (2 → ${params.hiddenUnits} → 1)`,
        },
        { label: '논리 게이트', value: params.gate },
        { label: '은닉 뉴런 수', value: `${params.hiddenUnits}개` },
        { label: '활성화 함수', value: ACTIVATION_META[params.activation].label },
        { label: '학습률 (η)', value: params.learningRate.toFixed(2) },
      ],
      metrics: [
        { label: '현재 에포크', value: `${epoch} / ${MLP_TOTAL_EPOCHS}` },
        { label: '현재 분류 정확도', value: `${correct} / 4 (${pct}%)` },
        { label: '현재 MSE 손실', value: mse.toFixed(4) },
        {
          label: `최종 에포크(${MLP_TOTAL_EPOCHS}) 결과`,
          value: `${finalCorrect} / 4 (${finalPct}%) · MSE ${finalMse.toFixed(4)}`,
        },
      ],
      observationNote: `시드 ${activeSeed}, ${ACTIVATION_META[params.activation].label} 활성화, 은닉 뉴런 ${params.hiddenUnits}개 MLP가 ${params.gate} 게이트를 에포크 ${epoch}에서 ${correct}/4(${pct}%, MSE ${mse.toFixed(4)})로 분류합니다.`,
      reproduceUrl: '',
    };
  }, [
    params.arch,
    params.gate,
    params.w1,
    params.w2,
    params.bias,
    params.hiddenUnits,
    params.activation,
    params.learningRate,
    activeSeed,
    singleEval,
    gateMeta.linearlySeparable,
    currentSnapshot,
    mlpResult,
  ]);

  // Effect 5: Emit summary (re-emits on scopeKey / resetSignal)
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, resetSignal, summary]);

  const updateParams = useCallback(
    (patch: Partial<PerceptronMlpParams>) => {
      setState((prev) => ({
        ...prev,
        params: {
          ...prev.params,
          ...patch,
        },
      }));
    },
    [],
  );

  const handleApplyOptimalSingle = useCallback(() => {
    const opt = LOGIC_GATES[params.gate].optimalSingle;
    updateParams({ w1: opt.w1, w2: opt.w2, bias: opt.bias });
    setStatusNotice(
      params.gate === 'XOR'
        ? 'XOR은 선형 분리가 불가능해 최적 직선 경계도 최대 3/4(75%)입니다. 다층 신경망(MLP)으로 전환해 보세요.'
        : `${params.gate} 게이트를 4/4(100%) 분류하는 대표 가중치를 적용했습니다.`,
    );
  }, [params.gate, updateParams]);

  const handleNextSeed = useCallback(() => {
    setState((prev) => ({
      ...prev,
      effectiveSeed: ((prev.effectiveSeed + 1) >>> 0) || 1,
    }));
    setStatusNotice('새 무작위 초기 가중치 시드로 다시 학습했습니다.');
  }, []);

  const handleJumpFinalEpoch = useCallback(() => {
    if (totalSteps > 0) {
      player.onSeek(totalSteps - 1);
    }
  }, [player, totalSteps]);

  const updateProbeFromPointer = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const cx = ((event.clientX - rect.left) / rect.width) * CANVAS_SIZE;
      const cy = ((event.clientY - rect.top) / rect.height) * CANVAS_SIZE;
      const rawX1 = DOMAIN_MIN + ((cx - PAD_LEFT) / PLOT_W) * DOMAIN_SPAN;
      const rawX2 = DOMAIN_MAX - ((cy - PAD_TOP) / PLOT_H) * DOMAIN_SPAN;
      setProbe({
        x1: roundTo(clampNumber(rawX1, DOMAIN_MIN, DOMAIN_MAX), 2),
        x2: roundTo(clampNumber(rawX2, DOMAIN_MIN, DOMAIN_MAX), 2),
      });
    },
    [],
  );

  const activePlotKind: PlotActivationId =
    params.arch === 'single' ? 'step' : params.activation;
  const activeActMeta = ACTIVATION_META[activePlotKind];

  const finalSnapshot = mlpResult?.finalSnapshot ?? null;

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id={presetId}
      className={presentationMode ? 'space-y-6' : 'space-y-5'}
    >
      {/* Controls Card */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Architecture toggle */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-[var(--p-muted)]">
              신경망 구조
            </span>
            <div
              role="group"
              aria-label="신경망 구조 선택"
              className="flex flex-wrap gap-2"
            >
              {ARCH_OPTIONS.map((opt) => {
                const selected = params.arch === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      updateParams({ arch: opt.id });
                      setStatusNotice('');
                    }}
                    className={`min-h-[44px] rounded-[var(--r-btn)] border px-4 py-2 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gate selector */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-[var(--p-muted)]">
              논리 게이트
            </span>
            <div
              role="group"
              aria-label="논리 게이트 선택"
              className="flex flex-wrap gap-2"
            >
              {LOGIC_GATE_IDS.map((gateId: LogicGateId) => {
                const selected = params.gate === gateId;
                const meta = LOGIC_GATES[gateId];
                return (
                  <button
                    key={gateId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      updateParams({ gate: gateId });
                      setStatusNotice('');
                    }}
                    className={`min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    <span>{meta.label}</span>
                    <span
                      className={`ml-1.5 text-[13px] ${
                        selected ? 'text-[#dbe5ff]' : 'text-[#595959]'
                      }`}
                    >
                      {meta.linearlySeparable ? '선형' : '비선형'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="m-0 text-base text-[#111111]">{gateMeta.summary}</p>

        {/* Contextual Parameters */}
        {params.arch === 'single' ? (
          <div className="space-y-3 border-t border-[var(--p-line)] pt-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[13px] font-medium text-[#111111]">
                  <span>가중치 w₁</span>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {formatSigned(params.w1, 1)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="가중치 w1"
                  min={WEIGHT_MIN}
                  max={WEIGHT_MAX}
                  step={0.1}
                  value={params.w1}
                  onChange={(e) =>
                    updateParams({ w1: roundTo(Number(e.target.value), 1) })
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[13px] font-medium text-[#111111]">
                  <span>가중치 w₂</span>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {formatSigned(params.w2, 1)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="가중치 w2"
                  min={WEIGHT_MIN}
                  max={WEIGHT_MAX}
                  step={0.1}
                  value={params.w2}
                  onChange={(e) =>
                    updateParams({ w2: roundTo(Number(e.target.value), 1) })
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[13px] font-medium text-[#111111]">
                  <span>편향 b</span>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {formatSigned(params.bias, 1)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="편향 b"
                  min={WEIGHT_MIN}
                  max={WEIGHT_MAX}
                  step={0.1}
                  value={params.bias}
                  onChange={(e) =>
                    updateParams({ bias: roundTo(Number(e.target.value), 1) })
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-3 py-2 font-mono text-sm tabular-nums text-[#111111]">
                z = {formatPlain(params.w1, 1)}·x₁ {formatSigned(params.w2, 1)}
                ·x₂ {formatSigned(params.bias, 1)} = 0
              </div>
              <button
                type="button"
                onClick={handleApplyOptimalSingle}
                className="min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#ffffff] px-4 py-2 text-sm font-medium text-[#1a4be0] hover:bg-[#e9edf7]"
              >
                최적 가중치 예시 맞춤
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t border-[var(--p-line)] pt-3">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <span className="block text-[13px] font-medium text-[var(--p-muted)]">
                  은닉 뉴런 수
                </span>
                <div
                  role="group"
                  aria-label="은닉 뉴런 수 선택"
                  className="flex gap-2"
                >
                  {HIDDEN_UNIT_OPTIONS.map((count) => {
                    const selected = params.hiddenUnits === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateParams({ hiddenUnits: count })}
                        className={`min-h-[44px] flex-1 rounded-[var(--r-btn)] border px-3 py-2 text-sm font-medium tabular-nums ${
                          selected
                            ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                            : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        {count}개
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[13px] font-medium text-[var(--p-muted)]">
                  은닉층 활성화 함수
                </span>
                <div
                  role="group"
                  aria-label="활성화 함수 선택"
                  className="flex flex-wrap gap-2"
                >
                  {HIDDEN_ACTIVATION_IDS.map((actId: ActivationId) => {
                    const selected = params.activation === actId;
                    return (
                      <button
                        key={actId}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateParams({ activation: actId })}
                        className={`min-h-[44px] flex-1 rounded-[var(--r-btn)] border px-2.5 py-2 text-[13px] font-medium ${
                          selected
                            ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                            : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        {ACTIVATION_META[actId].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[13px] font-medium text-[var(--p-muted)]">
                  <span>학습률 (η)</span>
                  <span className="font-mono tabular-nums text-[#1a4be0]">
                    {params.learningRate.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="학습률"
                  min={LEARNING_RATE_MIN}
                  max={LEARNING_RATE_MAX}
                  step={0.05}
                  value={params.learningRate}
                  onChange={(e) =>
                    updateParams({
                      learningRate: roundTo(Number(e.target.value), 2),
                    })
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleNextSeed}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#111111] hover:border-[#111111]"
                >
                  새 시드 (현재 #{activeSeed})
                </button>
                <button
                  type="button"
                  onClick={handleJumpFinalEpoch}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#1a4be0] hover:bg-[#e9edf7]"
                >
                  최종 에포크({MLP_TOTAL_EPOCHS})로 이동
                </button>
                <button
                  type="button"
                  aria-pressed={showHiddenLines}
                  onClick={() => setShowHiddenLines((prev) => !prev)}
                  className={`min-h-[44px] rounded-[var(--r-btn)] border px-3.5 py-2 text-[13px] font-medium ${
                    showHiddenLines
                      ? 'border-[#111111] bg-[#e9edf7] text-[#111111]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#595959]'
                  }`}
                >
                  은닉 직선 {showHiddenLines ? '표시 중' : '숨김'}
                </button>
              </div>
              {finalSnapshot && (
                <p className="m-0 text-[13px] tabular-nums text-[#595959]">
                  상단 재생 바로 0→{MLP_TOTAL_EPOCHS} 에포크 수렴 관찰 · 최종{' '}
                  <strong className="text-[#111111]">
                    {finalSnapshot.correctCount}/4 (
                    {Math.round(finalSnapshot.accuracy * 100)}%)
                  </strong>
                </p>
              )}
            </div>
          </div>
        )}

        {statusNotice && (
          <p
            role="status"
            className="m-0 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-3 py-2 text-sm text-[#111111]"
          >
            {statusNotice}
          </p>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {params.arch === 'single' ? (
          <>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                논리 게이트
              </div>
              <div className="mt-1 text-lg font-semibold text-[#111111]">
                {params.gate}{' '}
                <span className="text-[13px] font-normal text-[#595959]">
                  ({gateMeta.linearlySeparable ? '선형 가능' : '선형 불가'})
                </span>
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                계단 함수 정확도
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1a4be0]">
                {singleEval.correctCount} / 4 (
                {Math.round(singleEval.accuracy * 100)}%)
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                시그모이드 MSE 손실
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {singleEval.mse.toFixed(4)}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                결정 경계 형태
              </div>
              <div className="mt-1 text-base font-medium text-[#111111]">
                직선 1개 (2 → 1)
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                현재 에포크
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {currentSnapshot?.epoch ?? 0} / {MLP_TOTAL_EPOCHS}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                분류 정확도
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1a4be0]">
                {currentSnapshot?.correctCount ?? 0} / 4 (
                {Math.round((currentSnapshot?.accuracy ?? 0) * 100)}%)
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">MSE 손실</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {(currentSnapshot?.mse ?? 0).toFixed(4)}
              </div>
            </div>
            <div className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-3.5">
              <div className="text-[13px] text-[var(--p-muted)]">
                구조 · 활성화
              </div>
              <div className="mt-1 text-base font-medium tabular-nums text-[#111111]">
                2 → {params.hiddenUnits} → 1 ·{' '}
                {ACTIVATION_META[params.activation].label}
              </div>
            </div>
          </>
        )}
      </div>

      {/* XOR Mathematical Impossibility Proof in Single-Layer Mode */}
      {params.arch === 'single' && params.gate === 'XOR' && (
        <div className="space-y-2 rounded-[var(--r-md)] border border-[#1a4be0] bg-[#e9edf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-semibold text-[#111111]">
              왜 단층 퍼셉트론은 XOR을 100% 풀 수 없을까? (최대 3/4 = 75%)
            </h2>
            <button
              type="button"
              onClick={() => updateParams({ arch: 'mlp' })}
              className="min-h-[44px] rounded-[var(--r-btn)] border border-[#1a4be0] bg-[#1a4be0] px-3.5 py-2 text-sm font-medium text-[#ffffff]"
            >
              다층 신경망(MLP)으로 해결하기
            </button>
          </div>
          <p className="m-0 text-base text-[#111111]">
            네 점을 모두 맞히는 직선 <code className="font-mono">w₁x₁ + w₂x₂ + b = 0</code>이
            존재한다고 가정하면 다음 부등식이 동시에 성립해야 합니다.
          </p>
          <ul className="m-0 list-disc space-y-1 pl-5 font-mono text-[13px] text-[#111111]">
            <li>(0, 0) → 0 : b &lt; 0 (즉, −b &gt; 0)</li>
            <li>(1, 0) → 1 : w₁ + b ≥ 0</li>
            <li>(0, 1) → 1 : w₂ + b ≥ 0</li>
            <li>
              두 식을 더하면 w₁ + w₂ + 2b ≥ 0 ⇒ w₁ + w₂ + b ≥ −b &gt; 0 (그러나
              (1, 1) → 0은 w₁ + w₂ + b &lt; 0을 요구하므로 모순!)
            </li>
          </ul>
        </div>
      )}

      {/* Dead ReLU Educational Notice */}
      {params.arch === 'mlp' &&
        params.activation === 'relu' &&
        currentSnapshot &&
        currentSnapshot.deadHiddenCount > 0 && (
          <div className="rounded-[var(--r-md)] border border-[#111111] bg-[#f4f4f4] p-3.5 text-sm text-[#111111]">
            <strong>죽은 ReLU(Dead ReLU) 감지:</strong> 은닉 뉴런{' '}
            {params.hiddenUnits}개 중 {currentSnapshot.deadHiddenCount}개가 모든
            입력에서 0을 출력하고 있습니다. 은닉 뉴런을 3~4개로 늘리거나{' '}
            <strong>새 시드</strong> 버튼을 눌러 비교해 보세요.
          </div>
        )}

      {/* Main Visual Grid: Decision Boundary Canvas + Network Architecture SVG */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 2D Decision Boundary Canvas */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              2차원 결정 경계
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]"
                />
                정답 1
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 bg-[#111111]"
                />
                정답 0
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 border border-[var(--p-line)] bg-[#dbe5ff]"
                />
                예측 1 영역
              </span>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[380px]">
            <canvas
              ref={canvasRef}
              role="img"
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              aria-label={`${params.gate} 게이트 2차원 결정 경계. 클릭하거나 아래 좌표 조절기로 임의의 (x1, x2) 출력 확률을 탐색할 수 있습니다.`}
              onPointerDown={updateProbeFromPointer}
              onPointerMove={(e) => {
                if (e.buttons === 1) {
                  updateProbeFromPointer(e);
                }
              }}
              className="touch-canvas block aspect-square w-full cursor-crosshair rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]"
            />
          </div>

          {/* Keyboard-accessible Coordinate Probe */}
          <div className="space-y-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums">
              <span className="font-medium text-[#111111]">
                좌표 탐색: ({probe.x1.toFixed(2)}, {probe.x2.toFixed(2)})
              </span>
              <span className="font-mono text-[#1a4be0]">
                ŷ = {probeEval.output.toFixed(3)} → 예측 {probeEval.predicted}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[13px] text-[#595959]">
                <span className="flex justify-between tabular-nums">
                  <span>탐색 x₁</span>
                  <span className="font-mono text-[#111111]">
                    {probe.x1.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="탐색 좌표 x1"
                  min={DOMAIN_MIN}
                  max={DOMAIN_MAX}
                  step={0.05}
                  value={probe.x1}
                  onChange={(e) =>
                    setProbe((prev) => ({
                      ...prev,
                      x1: roundTo(Number(e.target.value), 2),
                    }))
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>

              <label className="block text-[13px] text-[#595959]">
                <span className="flex justify-between tabular-nums">
                  <span>탐색 x₂</span>
                  <span className="font-mono text-[#111111]">
                    {probe.x2.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="탐색 좌표 x2"
                  min={DOMAIN_MIN}
                  max={DOMAIN_MAX}
                  step={0.05}
                  value={probe.x2}
                  onChange={(e) =>
                    setProbe((prev) => ({
                      ...prev,
                      x2: roundTo(Number(e.target.value), 2),
                    }))
                  }
                  className="min-h-[44px] w-full accent-[#1a4be0]"
                />
              </label>
            </div>

            <div
              role="group"
              aria-label="대표 좌표 바로가기"
              className="flex flex-wrap gap-1.5"
            >
              {QUICK_PROBES.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => setProbe({ x1: qp.x1, x2: qp.x2 })}
                  className="min-h-[44px] rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-2.5 py-1 font-mono text-[13px] tabular-nums text-[#111111] hover:border-[#1a4be0]"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Network Architecture SVG */}
        <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              신경망 구조 · 가중치 시각화
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-0.5 w-4 bg-[#1a4be0]"
                />
                양(+) 가중치
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-0 w-4 border-t-2 border-dashed border-[#595959]"
                />
                음(−) 가중치
              </span>
            </div>
          </div>

          <NetworkArchitectureSvg
            arch={params.arch}
            singleWeights={{
              w1: params.w1,
              w2: params.w2,
              bias: params.bias,
            }}
            mlpSnapshot={currentSnapshot}
            probe={probe}
            probeHiddenAct={probeEval.hiddenAct}
            probeOutput={probeEval.output}
          />

          <p className="m-0 text-sm text-[#595959]">
            선의 굵기는 가중치 절댓값 <code className="font-mono">|w|</code>을
            나타내며, 각 노드 안의 숫자는 현재 탐색 좌표{' '}
            <span className="font-mono tabular-nums text-[#111111]">
              ({probe.x1.toFixed(2)}, {probe.x2.toFixed(2)})
            </span>
            에서의 활성값입니다.
          </p>

          {params.arch === 'mlp' && currentSnapshot && (
            <details className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1">
              <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-[#111111]">
                은닉층 · 출력층 가중치 수치 전체 보기
              </summary>
              <div className="space-y-1 pb-3 font-mono text-[13px] tabular-nums text-[#111111]">
                {currentSnapshot.wHidden.map((pair, h) => (
                  <div key={`w-row-${h}`}>
                    h{h + 1}: w₁={formatSigned(pair[0], 2)}, w₂=
                    {formatSigned(pair[1], 2)}, b=
                    {formatSigned(currentSnapshot.bHidden[h], 2)} → 출력 w=
                    {formatSigned(currentSnapshot.wOut[h], 2)}
                  </div>
                ))}
                <div className="pt-1 text-[#595959]">
                  출력층 편향 b_out = {formatSigned(currentSnapshot.bOut, 2)} ·
                  시드 초기화({params.activation === 'relu' ? 'He 기반' : 'Nguyen-Widrow 기반'}) ·
                  모멘텀 역전파(β = 0.9, 교차 엔트로피 기울기)
                </div>
              </div>
            </details>
          )}
        </div>
      </div>

      {/* Truth Table Output Readout */}
      <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <h2 className="m-0 text-[17px] font-medium text-[#111111]">
          {params.gate} 진리표 · 예측 출력 비교
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-[var(--p-line)] bg-[#f4f4f4] text-[13px] text-[#595959]">
                <th className="px-3 py-2.5 font-medium">입력 (x₁, x₂)</th>
                <th className="px-3 py-2.5 font-medium">정답 y</th>
                {params.arch === 'single' ? (
                  <>
                    <th className="px-3 py-2.5 font-medium">가중합 z</th>
                    <th className="px-3 py-2.5 font-medium">계단 출력</th>
                    <th className="px-3 py-2.5 font-medium">시그모이드 ŷ</th>
                  </>
                ) : (
                  <>
                    {Array.from({ length: params.hiddenUnits }, (_, h) => (
                      <th key={`hh-${h}`} className="px-3 py-2.5 font-medium">
                        h{h + 1}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 font-medium">출력 ŷ</th>
                    <th className="px-3 py-2.5 font-medium">예측</th>
                  </>
                )}
                <th className="px-3 py-2.5 font-medium">판정</th>
                <th className="px-3 py-2.5 font-medium">검사</th>
              </tr>
            </thead>
            <tbody>
              {params.arch === 'single'
                ? singleEval.rows.map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-[var(--p-line)] last:border-b-0"
                    >
                      <td className="px-3 py-2 font-mono text-[#111111]">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#111111]">
                        {row.target}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#111111]">
                        {formatSigned(row.z, 2)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#111111]">
                        {row.stepOut}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#1a4be0]">
                        {row.sigmoidOut.toFixed(3)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-[var(--r-sm)] border px-2 py-0.5 text-[13px] font-medium ${
                            row.correctStep
                              ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                              : 'border-dashed border-[#111111] bg-[#f4f4f4] text-[#111111]'
                          }`}
                        >
                          {row.correctStep ? '정답 ○' : '오분류 ✕'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          aria-label={`입력 ${row.label} 좌표로 이동해 보기`}
                          onClick={() => setProbe({ x1: row.x1, x2: row.x2 })}
                          className="min-h-[44px] whitespace-nowrap rounded-[var(--r-btn)] border border-[#737373] bg-[#ffffff] px-3 py-1 text-[13px] text-[#111111] hover:border-[#1a4be0]"
                        >
                          보기
                        </button>
                      </td>
                    </tr>
                  ))
                : currentSnapshot?.rows.map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-[var(--p-line)] last:border-b-0"
                    >
                      <td className="px-3 py-2 font-mono text-[#111111]">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#111111]">
                        {row.target}
                      </td>
                      {row.hiddenAct.map((hVal, hIdx) => (
                        <td
                          key={`hv-${row.label}-${hIdx}`}
                          className="px-3 py-2 font-mono text-[#595959]"
                        >
                          {formatPlain(hVal, 2)}
                        </td>
                      ))}
                      <td className="px-3 py-2 font-mono text-[#1a4be0]">
                        {row.output.toFixed(3)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#111111]">
                        {row.predicted}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-[var(--r-sm)] border px-2 py-0.5 text-[13px] font-medium ${
                            row.correct
                              ? 'border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                              : 'border-dashed border-[#111111] bg-[#f4f4f4] text-[#111111]'
                          }`}
                        >
                          {row.correct ? '정답 ○' : '오분류 ✕'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          aria-label={`입력 ${row.label} 좌표로 이동해 보기`}
                          onClick={() => setProbe({ x1: row.x1, x2: row.x2 })}
                          className="min-h-[44px] whitespace-nowrap rounded-[var(--r-btn)] border border-[#737373] bg-[#ffffff] px-3 py-1 text-[13px] text-[#111111] hover:border-[#1a4be0]"
                        >
                          보기
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Comparison Row: Loss / Single Response + Activation Functions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              {params.arch === 'mlp'
                ? '에포크별 MSE 손실 곡선'
                : '계단 vs 시그모이드 응답 (z 축)'}
            </h2>
            <span className="font-mono text-[13px] tabular-nums text-[#595959]">
              {params.arch === 'mlp'
                ? `Epoch ${currentSnapshot?.epoch ?? 0} · MSE ${(currentSnapshot?.mse ?? 0).toFixed(4)}`
                : `MSE ${singleEval.mse.toFixed(4)}`}
            </span>
          </div>

          {params.arch === 'mlp' && mlpResult && currentSnapshot ? (
            <LossCurveSvg
              lossCurve={mlpResult.lossCurve}
              currentEpoch={currentSnapshot.epoch}
              currentMse={currentSnapshot.mse}
            />
          ) : (
            <SingleResponseSvg rows={singleEval.rows} />
          )}

          <p className="m-0 text-sm text-[#595959]">
            {params.arch === 'mlp'
              ? '역전파(Backpropagation)가 오차 기울기를 출력층에서 은닉층으로 전달하며 가중치를 조정할수록 MSE 손실이 감소합니다.'
              : '실선은 매끄러운 시그모이드 σ(z), 점선은 z=0에서 갑자기 바뀌는 계단 함수입니다. 네 입력의 z 위치가 한쪽으로 깨끗이 나뉘어야 선형 분리에 성공합니다.'}
          </p>
        </div>

        <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[17px] font-medium text-[#111111]">
              활성화 함수 비교
            </h2>
            <span className="text-[13px] font-medium text-[#1a4be0]">
              선택: {activeActMeta.label}
            </span>
          </div>

          <ActivationComparisonSvg activeKind={activePlotKind} />

          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3 text-[13px] text-[#111111]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
              <span>식: {activeActMeta.formula}</span>
              <span>도함수: {activeActMeta.derivativeFormula}</span>
            </div>
            <p className="m-0 mt-1 text-sm text-[#595959]">
              {activeActMeta.derivativeNote}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
