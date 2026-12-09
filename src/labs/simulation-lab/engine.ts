import { createSeededRng } from '../../lib/prng';

export const LAB_ID = 'simulation-lab' as const;
export const LAB_TITLE = '모의 실험(시뮬레이션) 랩';

export type SimulationPresetId = 'monte-carlo-physics' | 'ca-agent-sir';

export const PRESET_LABELS: Record<SimulationPresetId, string> = {
  'monte-carlo-physics': '몬테카를로 π 추정 · 물리 포물선',
  'ca-agent-sir': '셀룰러 오토마타 · SIR 에이전트 모델',
};

export const SIM_PALETTE = {
  bg: '#ffffff',
  surface: '#f4f4f4',
  ink: '#111111',
  muted: '#595959',
  subtle: '#8a8a8a',
  accent: '#1a4be0',
  tintSoft: '#e9edf7',
  tintMid: '#dbe5ff',
  line: 'rgba(17,17,17,0.12)',
} as const;

export function resolveSimulationPresetId(raw: string): SimulationPresetId {
  return raw === 'ca-agent-sir' ? 'ca-agent-sir' : 'monte-carlo-physics';
}

export function computeNextSeed(currentSeed: number): number {
  const safe = Number.isFinite(currentSeed) ? currentSeed >>> 0 : 1;
  const next = (safe + 17) % 1_000_000;
  return next === 0 ? 1 : next;
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function readOwnNumber(
  raw: Record<string, unknown>,
  key: string,
  fallback: number,
  min: number,
  max: number,
  step?: number,
  decimals?: number,
): number {
  if (!Object.hasOwn(raw, key)) {
    return fallback;
  }
  const value = raw[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  let next = clampNumber(value, min, max);
  if (step !== undefined && step > 0) {
    next = min + Math.round((next - min) / step) * step;
    next = clampNumber(next, min, max);
  }
  if (decimals !== undefined) {
    next = roundTo(next, decimals);
  }
  return next;
}

// ============================================================================
// Preset 1: monte-carlo-physics (Monte Carlo π · Projectile Physics · Queue)
// ============================================================================

export type MonteCarloSubMode = 'montecarlo' | 'physics' | 'queue';

export interface MonteCarloPhysicsParams {
  samples: number;
  subMode: MonteCarloSubMode;
  v0: number;
  angleDeg: number;
  gravity: number;
  drag: number;
  arrivalRate: number;
  serviceRate: number;
  servers: number;
}

export const MIN_MC_SAMPLES = 100;
export const MAX_MC_SAMPLES = 5000;
export const MC_SAMPLES_STEP = 100;
export const MC_CHECKPOINT_COUNT = 20;

export const MIN_V0 = 10;
export const MAX_V0 = 50;
export const MIN_ANGLE_DEG = 10;
export const MAX_ANGLE_DEG = 80;
export const MIN_GRAVITY = 1.62;
export const MAX_GRAVITY = 20;
export const MIN_DRAG = 0;
export const MAX_DRAG = 0.08;
export const MAX_PHYSICS_STEPS = 500;

export const MIN_ARRIVAL_RATE = 0.1;
export const MAX_ARRIVAL_RATE = 1.2;
export const MIN_SERVICE_RATE = 0.2;
export const MAX_SERVICE_RATE = 0.8;
export const MIN_SERVERS = 1;
export const MAX_SERVERS = 3;
export const QUEUE_HORIZON_MIN = 120;
export const MAX_QUEUE_CUSTOMERS = 1000;

export interface GravityPreset {
  id: 'earth' | 'moon' | 'mars';
  label: string;
  value: number;
}

export const GRAVITY_PRESETS: readonly GravityPreset[] = [
  { id: 'earth', label: '지구', value: 9.8 },
  { id: 'moon', label: '달', value: 1.62 },
  { id: 'mars', label: '화성', value: 3.72 },
];

export const DEFAULT_MC_PHYSICS_PARAMS: MonteCarloPhysicsParams = {
  samples: 1000,
  subMode: 'montecarlo',
  v0: 30,
  angleDeg: 45,
  gravity: 9.8,
  drag: 0.02,
  arrivalRate: 0.55,
  serviceRate: 0.4,
  servers: 2,
};

function isMonteCarloSubMode(value: unknown): value is MonteCarloSubMode {
  return value === 'montecarlo' || value === 'physics' || value === 'queue';
}

export function parseMonteCarloPhysicsParams(
  raw: unknown,
): MonteCarloPhysicsParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_MC_PHYSICS_PARAMS };
  }
  const rawSubMode = Object.hasOwn(raw, 'subMode') ? raw.subMode : undefined;
  return {
    samples: Math.round(
      readOwnNumber(
        raw,
        'samples',
        DEFAULT_MC_PHYSICS_PARAMS.samples,
        MIN_MC_SAMPLES,
        MAX_MC_SAMPLES,
        MC_SAMPLES_STEP,
        0,
      ),
    ),
    subMode: isMonteCarloSubMode(rawSubMode)
      ? rawSubMode
      : DEFAULT_MC_PHYSICS_PARAMS.subMode,
    v0: readOwnNumber(
      raw,
      'v0',
      DEFAULT_MC_PHYSICS_PARAMS.v0,
      MIN_V0,
      MAX_V0,
      1,
      0,
    ),
    angleDeg: readOwnNumber(
      raw,
      'angleDeg',
      DEFAULT_MC_PHYSICS_PARAMS.angleDeg,
      MIN_ANGLE_DEG,
      MAX_ANGLE_DEG,
      1,
      0,
    ),
    gravity: readOwnNumber(
      raw,
      'gravity',
      DEFAULT_MC_PHYSICS_PARAMS.gravity,
      MIN_GRAVITY,
      MAX_GRAVITY,
      undefined,
      2,
    ),
    drag: readOwnNumber(
      raw,
      'drag',
      DEFAULT_MC_PHYSICS_PARAMS.drag,
      MIN_DRAG,
      MAX_DRAG,
      0.005,
      3,
    ),
    arrivalRate: readOwnNumber(
      raw,
      'arrivalRate',
      DEFAULT_MC_PHYSICS_PARAMS.arrivalRate,
      MIN_ARRIVAL_RATE,
      MAX_ARRIVAL_RATE,
      0.05,
      2,
    ),
    serviceRate: readOwnNumber(
      raw,
      'serviceRate',
      DEFAULT_MC_PHYSICS_PARAMS.serviceRate,
      MIN_SERVICE_RATE,
      MAX_SERVICE_RATE,
      0.05,
      2,
    ),
    servers: Math.round(
      readOwnNumber(
        raw,
        'servers',
        DEFAULT_MC_PHYSICS_PARAMS.servers,
        MIN_SERVERS,
        MAX_SERVERS,
        1,
        0,
      ),
    ),
  };
}

export function toMonteCarloPhysicsRecord(
  params: MonteCarloPhysicsParams,
): Record<string, unknown> {
  return {
    samples: params.samples,
    subMode: params.subMode,
    v0: params.v0,
    angleDeg: params.angleDeg,
    gravity: params.gravity,
    drag: params.drag,
    arrivalRate: params.arrivalRate,
    serviceRate: params.serviceRate,
    servers: params.servers,
  };
}

// --- Sub-mode 1: Monte Carlo π estimation ---

export interface MonteCarloCheckpoint {
  stepIndex: number;
  count: number;
  insideCount: number;
  outsideCount: number;
  piEstimate: number;
  absError: number;
  percent: number;
}

export interface MonteCarloResult {
  totalSamples: number;
  seed: number;
  xs: Float32Array;
  ys: Float32Array;
  inside: Uint8Array;
  checkpoints: readonly MonteCarloCheckpoint[];
  finalInsideCount: number;
  finalPiEstimate: number;
  finalAbsError: number;
}

export function simulateMonteCarlo(
  samples: number,
  seed: number,
): MonteCarloResult {
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const totalSamples = Math.round(
    clampNumber(samples, MIN_MC_SAMPLES, MAX_MC_SAMPLES),
  );
  const rng = createSeededRng(safeSeed);

  const xs = new Float32Array(totalSamples);
  const ys = new Float32Array(totalSamples);
  const inside = new Uint8Array(totalSamples);

  const targetCounts: number[] = [];
  for (let s = 0; s < MC_CHECKPOINT_COUNT; s += 1) {
    const c = Math.max(
      1,
      Math.min(
        totalSamples,
        Math.round(((s + 1) / MC_CHECKPOINT_COUNT) * totalSamples),
      ),
    );
    if (targetCounts.length === 0 || targetCounts[targetCounts.length - 1] < c) {
      targetCounts.push(c);
    }
  }
  if (targetCounts[targetCounts.length - 1] !== totalSamples) {
    targetCounts.push(totalSamples);
  }

  const checkpoints: MonteCarloCheckpoint[] = [];
  let targetIdx = 0;
  let insideSoFar = 0;

  for (let i = 0; i < totalSamples; i += 1) {
    const x = rng();
    const y = rng();
    const hit = x * x + y * y <= 1 ? 1 : 0;
    xs[i] = x;
    ys[i] = y;
    inside[i] = hit;
    insideSoFar += hit;

    const currentCount = i + 1;
    if (targetIdx < targetCounts.length && currentCount === targetCounts[targetIdx]) {
      const piEstimate = (4 * insideSoFar) / currentCount;
      checkpoints.push({
        stepIndex: checkpoints.length,
        count: currentCount,
        insideCount: insideSoFar,
        outsideCount: currentCount - insideSoFar,
        piEstimate,
        absError: Math.abs(piEstimate - Math.PI),
        percent: Math.round((currentCount / totalSamples) * 100),
      });
      targetIdx += 1;
    }
  }

  const finalPiEstimate = (4 * insideSoFar) / totalSamples;
  return {
    totalSamples,
    seed: safeSeed,
    xs,
    ys,
    inside,
    checkpoints,
    finalInsideCount: insideSoFar,
    finalPiEstimate,
    finalAbsError: Math.abs(finalPiEstimate - Math.PI),
  };
}

export function drawMonteCarloCanvas(
  ctx: CanvasRenderingContext2D,
  result: MonteCarloResult,
  visibleCount: number,
  size: number,
): void {
  const safeSize = Math.max(120, size);
  const pad = Math.round(safeSize * 0.08);
  const plot = safeSize - pad * 2;
  const count = Math.max(0, Math.min(result.totalSamples, visibleCount));

  ctx.clearRect(0, 0, safeSize, safeSize);
  ctx.fillStyle = SIM_PALETTE.bg;
  ctx.fillRect(0, 0, safeSize, safeSize);

  // Subtle quarter-circle sector tint (origin at bottom-left of plot)
  const ox = pad;
  const oy = pad + plot;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.arc(ox, oy, plot, -Math.PI / 2, 0, false);
  ctx.closePath();
  ctx.fillStyle = SIM_PALETTE.tintSoft;
  ctx.fill();
  ctx.restore();

  // Light inner reference grid (0.25 increments)
  ctx.strokeStyle = SIM_PALETTE.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let step = 1; step < 4; step += 1) {
    const offset = (plot * step) / 4;
    ctx.moveTo(pad + offset, pad);
    ctx.lineTo(pad + offset, pad + plot);
    ctx.moveTo(pad, pad + offset);
    ctx.lineTo(pad + plot, pad + offset);
  }
  ctx.stroke();

  // Sample points: outside as small gray squares, inside as link-blue circles
  const r = count > 3000 ? 1.5 : count > 1200 ? 2 : 2.5;
  const side = r * 1.9;
  const halfSide = side / 2;

  ctx.fillStyle = SIM_PALETTE.subtle;
  for (let i = 0; i < count; i += 1) {
    if (result.inside[i] === 0) {
      const px = ox + result.xs[i] * plot;
      const py = oy - result.ys[i] * plot;
      ctx.fillRect(px - halfSide, py - halfSide, side, side);
    }
  }

  ctx.fillStyle = SIM_PALETTE.accent;
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    if (result.inside[i] === 1) {
      const px = ox + result.xs[i] * plot;
      const py = oy - result.ys[i] * plot;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  // Unit square frame
  ctx.strokeStyle = SIM_PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, plot, plot);

  // Quarter circle boundary arc
  ctx.strokeStyle = SIM_PALETTE.accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ox, oy, plot, -Math.PI / 2, 0, false);
  ctx.stroke();

  // Corner labels
  ctx.fillStyle = SIM_PALETTE.muted;
  ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('(0, 0)', ox, oy + 6);
  ctx.textAlign = 'right';
  ctx.fillText('(1, 0)', ox + plot, oy + 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('(0, 1)', ox, pad - 5);
  ctx.textAlign = 'right';
  ctx.fillText('r = 1', ox + plot, pad - 5);
}

// --- Sub-mode 2: Projectile Physics (Analytic vs RK4 linear air drag) ---

export interface TrajectoryPoint {
  t: number;
  x: number;
  y: number;
}

export interface ProjectileResult {
  v0: number;
  angleDeg: number;
  gravity: number;
  drag: number;
  dt: number;
  stepCount: number;
  analyticPoints: readonly TrajectoryPoint[];
  simPoints: readonly TrajectoryPoint[];
  analyticRange: number;
  analyticMaxHeight: number;
  analyticFlightTime: number;
  simRange: number;
  simMaxHeight: number;
  simFlightTime: number;
  rangeDelta: number;
  rangeRetentionPct: number;
}

export function simulateProjectile(input: {
  v0: number;
  angleDeg: number;
  gravity: number;
  drag: number;
}): ProjectileResult {
  const v0 = clampNumber(input.v0, MIN_V0, MAX_V0);
  const angleDeg = clampNumber(input.angleDeg, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
  const g = clampNumber(input.gravity, MIN_GRAVITY, MAX_GRAVITY);
  const k = clampNumber(input.drag, MIN_DRAG, MAX_DRAG);

  const theta = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(theta);
  const vy0 = v0 * Math.sin(theta);

  const analyticFlightTime = (2 * vy0) / g;
  const analyticMaxHeight = (vy0 * vy0) / (2 * g);
  const analyticRange = (v0 * v0 * Math.sin(2 * theta)) / g;

  const analyticSampleCount = 72;
  const analyticPoints: TrajectoryPoint[] = [];
  for (let i = 0; i <= analyticSampleCount; i += 1) {
    const t = (analyticFlightTime * i) / analyticSampleCount;
    const x = vx0 * t;
    const y = i === analyticSampleCount ? 0 : Math.max(0, vy0 * t - 0.5 * g * t * t);
    analyticPoints.push({ t, x, y });
  }

  // Adaptive dt guarantees clean landing well below MAX_PHYSICS_STEPS (500) even on Moon gravity
  const dt = Math.max(0.01, (analyticFlightTime * 1.12) / 220);
  const simPoints: TrajectoryPoint[] = [{ t: 0, x: 0, y: 0 }];

  let t = 0;
  let x = 0;
  let y = 0;
  let vx = vx0;
  let vy = vy0;
  let simMaxHeight = 0;
  let stepCount = 0;

  while (stepCount < MAX_PHYSICS_STEPS) {
    const prevT = t;
    const prevX = x;
    const prevY = y;

    // 4th-order Runge-Kutta for linear drag: dvx/dt = -k*vx, dvy/dt = -g - k*vy
    const k1x = vx;
    const k1y = vy;
    const k1vx = -k * vx;
    const k1vy = -g - k * vy;

    const vx2 = vx + 0.5 * dt * k1vx;
    const vy2 = vy + 0.5 * dt * k1vy;
    const k2x = vx2;
    const k2y = vy2;
    const k2vx = -k * vx2;
    const k2vy = -g - k * vy2;

    const vx3 = vx + 0.5 * dt * k2vx;
    const vy3 = vy + 0.5 * dt * k2vy;
    const k3x = vx3;
    const k3y = vy3;
    const k3vx = -k * vx3;
    const k3vy = -g - k * vy3;

    const vx4 = vx + dt * k3vx;
    const vy4 = vy + dt * k3vy;
    const k4x = vx4;
    const k4y = vy4;
    const k4vx = -k * vx4;
    const k4vy = -g - k * vy4;

    const nextT = prevT + dt;
    const nextX = prevX + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    const nextY = prevY + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    const nextVx = vx + (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx);
    const nextVy = vy + (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy);

    stepCount += 1;

    if (nextY <= 0 && stepCount > 0) {
      const denom = prevY - nextY;
      const frac = denom > 1e-12 ? clampNumber(prevY / denom, 0, 1) : 1;
      const landT = prevT + frac * dt;
      const landX = prevX + frac * (nextX - prevX);
      simPoints.push({ t: landT, x: landX, y: 0 });
      t = landT;
      x = landX;
      y = 0;
      break;
    }

    t = nextT;
    x = nextX;
    y = nextY;
    vx = nextVx;
    vy = nextVy;
    if (y > simMaxHeight) {
      simMaxHeight = y;
    }
    simPoints.push({ t, x, y });
  }

  const simRange = x;
  const simFlightTime = t;
  const rangeDelta = analyticRange - simRange;
  const rangeRetentionPct =
    analyticRange > 1e-9 ? (simRange / analyticRange) * 100 : 100;

  return {
    v0,
    angleDeg,
    gravity: g,
    drag: k,
    dt,
    stepCount,
    analyticPoints,
    simPoints,
    analyticRange,
    analyticMaxHeight,
    analyticFlightTime,
    simRange,
    simMaxHeight,
    simFlightTime,
    rangeDelta,
    rangeRetentionPct,
  };
}

export function getGravityLabel(gravity: number): string {
  const match = GRAVITY_PRESETS.find((p) => Math.abs(p.value - gravity) < 0.02);
  return match ? `${match.label} (${match.value.toFixed(2)} m/s²)` : `${gravity.toFixed(2)} m/s²`;
}

// --- Sub-mode 3: M/M/c Discrete-Event Queue Simulation ---

export interface QueueMinuteSnapshot {
  minute: number;
  queueLength: number;
  busyServers: number;
}

export interface QueueSimulationResult {
  arrivalRate: number;
  serviceRate: number;
  servers: number;
  horizonMin: number;
  trafficIntensity: number;
  isSaturated: boolean;
  totalArrivals: number;
  servedCount: number;
  waitingAtEnd: number;
  avgWaitMin: number;
  maxWaitMin: number;
  avgQueueLength: number;
  maxQueueLength: number;
  utilizationPct: number;
  theoreticalWaitMin: number | null;
  timeline: readonly QueueMinuteSnapshot[];
}

function factorial(n: number): number {
  let acc = 1;
  for (let i = 2; i <= n; i += 1) {
    acc *= i;
  }
  return acc;
}

const QUEUE_SATURATION_EPS = 1e-9;

/**
 * Exact Erlang-C steady-state expected waiting time W_q (minutes) when rho < 1.
 * Uses QUEUE_SATURATION_EPS to guard IEEE-754 boundary pairs like (0.6, 0.2, 3)
 * and (1.2, 0.4, 3) where mathematically rho = 1 but 3 * 0.2 > 0.6.
 */
function computeErlangCWait(
  lambda: number,
  mu: number,
  c: number,
): number | null {
  const capacity = c * mu;
  const rho = lambda / capacity;
  if (
    !Number.isFinite(rho) ||
    rho <= 0 ||
    rho >= 1 - QUEUE_SATURATION_EPS ||
    capacity - lambda <= QUEUE_SATURATION_EPS
  ) {
    return null;
  }
  const a = lambda / mu;
  let sum = 0;
  for (let n = 0; n < c; n += 1) {
    sum += a ** n / factorial(n);
  }
  const lastTerm = a ** c / (factorial(c) * (1 - rho));
  const p0 = 1 / (sum + lastTerm);
  const pWait = lastTerm * p0;
  const wait = pWait / (capacity - lambda);
  return Number.isFinite(wait) ? wait : null;
}

export function simulateQueue(
  arrivalRate: number,
  serviceRate: number,
  servers: number,
  seed: number,
): QueueSimulationResult {
  const lambda = clampNumber(arrivalRate, MIN_ARRIVAL_RATE, MAX_ARRIVAL_RATE);
  const mu = clampNumber(serviceRate, MIN_SERVICE_RATE, MAX_SERVICE_RATE);
  const c = Math.round(clampNumber(servers, MIN_SERVERS, MAX_SERVERS));
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const rng = createSeededRng(safeSeed);

  const serverFreeAt = new Array<number>(c).fill(0);
  const arrivals: number[] = [];
  const starts: number[] = [];
  const departs: number[] = [];

  let currentTime = 0;
  let sumWait = 0;
  let maxWait = 0;
  let servedCount = 0;
  let busyServerMinutes = 0;

  while (arrivals.length < MAX_QUEUE_CUSTOMERS) {
    const uArr = Math.max(1e-9, 1 - rng());
    const interArrival = -Math.log(uArr) / lambda;
    currentTime += interArrival;
    if (currentTime > QUEUE_HORIZON_MIN) {
      break;
    }

    let earliestIdx = 0;
    for (let s = 1; s < c; s += 1) {
      if (serverFreeAt[s] < serverFreeAt[earliestIdx]) {
        earliestIdx = s;
      }
    }

    const startService = Math.max(currentTime, serverFreeAt[earliestIdx]);
    const waitTime = startService - currentTime;
    const uSvc = Math.max(1e-9, 1 - rng());
    const serviceDur = -Math.log(uSvc) / mu;
    const departTime = startService + serviceDur;
    serverFreeAt[earliestIdx] = departTime;

    arrivals.push(currentTime);
    starts.push(startService);
    departs.push(departTime);

    sumWait += waitTime;
    if (waitTime > maxWait) {
      maxWait = waitTime;
    }
    if (departTime <= QUEUE_HORIZON_MIN) {
      servedCount += 1;
    }
    if (startService < QUEUE_HORIZON_MIN) {
      busyServerMinutes += Math.min(departTime, QUEUE_HORIZON_MIN) - startService;
    }
  }

  const totalArrivals = arrivals.length;
  const timeline: QueueMinuteSnapshot[] = [];
  let sumQueue = 0;
  let maxQueue = 0;

  for (let minute = 0; minute <= QUEUE_HORIZON_MIN; minute += 1) {
    let qLen = 0;
    let busy = 0;
    for (let i = 0; i < totalArrivals; i += 1) {
      if (arrivals[i] > minute) {
        break;
      }
      if (minute < starts[i]) {
        qLen += 1;
      } else if (minute < departs[i]) {
        busy += 1;
      }
    }
    timeline.push({ minute, queueLength: qLen, busyServers: busy });
    sumQueue += qLen;
    if (qLen > maxQueue) {
      maxQueue = qLen;
    }
  }

  // Also check peak queue length right at customer arrival instants
  for (let j = 0; j < totalArrivals; j += 1) {
    const tArr = arrivals[j];
    let qAtArr = 0;
    for (let i = 0; i <= j; i += 1) {
      if (tArr < starts[i]) {
        qAtArr += 1;
      }
    }
    if (qAtArr > maxQueue) {
      maxQueue = qAtArr;
    }
  }

  const waitingAtEnd = timeline[timeline.length - 1]?.queueLength ?? 0;
  const capacity = c * mu;
  const rawRho = lambda / capacity;
  const isSaturated =
    !Number.isFinite(rawRho) ||
    rawRho >= 1 - QUEUE_SATURATION_EPS ||
    capacity - lambda <= QUEUE_SATURATION_EPS;
  const trafficIntensity =
    Math.abs(rawRho - 1) <= QUEUE_SATURATION_EPS ? 1 : rawRho;

  return {
    arrivalRate: lambda,
    serviceRate: mu,
    servers: c,
    horizonMin: QUEUE_HORIZON_MIN,
    trafficIntensity,
    isSaturated,
    totalArrivals,
    servedCount,
    waitingAtEnd,
    avgWaitMin: totalArrivals > 0 ? sumWait / totalArrivals : 0,
    maxWaitMin: maxWait,
    avgQueueLength: sumQueue / timeline.length,
    maxQueueLength: maxQueue,
    utilizationPct: Math.min(
      100,
      (busyServerMinutes / (c * QUEUE_HORIZON_MIN)) * 100,
    ),
    theoreticalWaitMin: computeErlangCWait(lambda, mu, c),
    timeline,
  };
}

export interface SimulationConceptRow {
  topic: string;
  meaning: string;
  labExample: string;
}

export const SIMULATION_CONCEPT_ROWS: readonly SimulationConceptRow[] = [
  {
    topic: '시뮬레이션 모델 표현',
    meaning:
      '현실 현상의 핵심 요소만 추상화해 상태 변수, 매개변수, 상태 전이 규칙, 시간 단위로 정의합니다.',
    labExample:
      '포물선(위치·속도, v₀·θ·g·k), 대기 행렬(대기 인원, λ·μ·c), SIR(S·I·R, 감염률·회복률)',
  },
  {
    topic: '결정적 모델 vs 확률적 모델',
    meaning:
      '결정적 모델은 같은 입력이면 항상 같은 결과를 내고, 확률적 모델은 난수에 따라 시행마다 결과가 달라져 분포와 수렴으로 해석합니다.',
    labExample:
      '결정적: 물리 포물선 궤적 · 확률적: 몬테카를로 π 추정, M/M/c 대기 행렬',
  },
  {
    topic: '시뮬레이션 모델 구현',
    meaning:
      '연속 시간을 작은 간격(Δt)이나 사건 시각으로 이산화하고, 고정 난수 시드(seed)와 반복 상한을 두어 재현 가능하고 안전하게 실행합니다.',
    labExample:
      'RK4 수치 적분(최대 500단계), 시드 기반 Mulberry32 난수, 표본 상한 5,000개',
  },
  {
    topic: '검증 (Verification · Validation)',
    meaning:
      '구현 오류가 없는지(Verification)와 모델 결과가 실제·이론값에 부합하는지(Validation)를 오차 지표로 점검합니다.',
    labExample:
      '|π̂ − π| 수렴 오차, 무저항 해석해(R = v₀² sin 2θ / g) 비교, Erlang-C 이론 대기 시간 비교',
  },
];

// ============================================================================
// Preset 2: ca-agent-sir (SIR Agent · Conway Life · Forest Fire CA)
// ============================================================================

export type CaSirSubMode = 'sir' | 'life' | 'fire';
export type LifePattern = 'glider' | 'blinker' | 'beacon' | 'random';

export interface CaAgentSirParams {
  infectionRate: number;
  recoveryRate: number;
  subMode: CaSirSubMode;
  vaccineRatio: number;
  lifePattern: LifePattern;
  forestDensity: number;
}

export const MIN_INFECTION_RATE = 0.05;
export const MAX_INFECTION_RATE = 0.8;
export const MIN_RECOVERY_RATE = 0.02;
export const MAX_RECOVERY_RATE = 0.5;
export const MIN_VACCINE_RATIO = 0;
export const MAX_VACCINE_RATIO = 0.7;
export const MIN_FOREST_DENSITY = 0.2;
export const MAX_FOREST_DENSITY = 0.9;

export const SIR_AGENT_COUNT = 100;
export const SIR_INITIAL_INFECTED = 3;
export const SIR_MAX_TICKS = 120;
export const SIR_INFECTION_RADIUS = 0.068;
export const SIR_AGENT_SPEED = 0.026;

export const CA_GRID_SIZE = 16;
export const CA_CELL_COUNT = CA_GRID_SIZE * CA_GRID_SIZE;
export const CA_MAX_TICKS = 60;

export const FIRE_EMPTY = 0;
export const FIRE_TREE = 1;
export const FIRE_BURNING = 2;
export const FIRE_BURNED = 3;

export const SIR_STATE_S = 0;
export const SIR_STATE_I = 1;
export const SIR_STATE_R = 2;

export const DEFAULT_CA_SIR_PARAMS: CaAgentSirParams = {
  infectionRate: 0.25,
  recoveryRate: 0.1,
  subMode: 'sir',
  vaccineRatio: 0,
  lifePattern: 'glider',
  forestDensity: 0.6,
};

export const LIFE_PATTERN_OPTIONS: readonly {
  id: LifePattern;
  label: string;
  hint: string;
}[] = [
  { id: 'glider', label: '글라이더 (Glider)', hint: '대각선 이동 · 5칸 보존' },
  { id: 'blinker', label: '블링커 (Blinker)', hint: '주기 2 진동자 · 3칸' },
  { id: 'beacon', label: '비컨 (Beacon)', hint: '주기 2 진동자 · 6↔8칸' },
  { id: 'random', label: '무작위 (Random)', hint: '시드 기반 초기 배치' },
];

function isCaSirSubMode(value: unknown): value is CaSirSubMode {
  return value === 'sir' || value === 'life' || value === 'fire';
}

function isLifePattern(value: unknown): value is LifePattern {
  return (
    value === 'glider' ||
    value === 'blinker' ||
    value === 'beacon' ||
    value === 'random'
  );
}

export function parseCaAgentSirParams(raw: unknown): CaAgentSirParams {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_CA_SIR_PARAMS };
  }
  const rawSubMode = Object.hasOwn(raw, 'subMode') ? raw.subMode : undefined;
  const rawPattern = Object.hasOwn(raw, 'lifePattern')
    ? raw.lifePattern
    : undefined;
  return {
    infectionRate: readOwnNumber(
      raw,
      'infectionRate',
      DEFAULT_CA_SIR_PARAMS.infectionRate,
      MIN_INFECTION_RATE,
      MAX_INFECTION_RATE,
      0.05,
      2,
    ),
    recoveryRate: readOwnNumber(
      raw,
      'recoveryRate',
      DEFAULT_CA_SIR_PARAMS.recoveryRate,
      MIN_RECOVERY_RATE,
      MAX_RECOVERY_RATE,
      0.02,
      2,
    ),
    subMode: isCaSirSubMode(rawSubMode)
      ? rawSubMode
      : DEFAULT_CA_SIR_PARAMS.subMode,
    vaccineRatio: readOwnNumber(
      raw,
      'vaccineRatio',
      DEFAULT_CA_SIR_PARAMS.vaccineRatio,
      MIN_VACCINE_RATIO,
      MAX_VACCINE_RATIO,
      0.05,
      2,
    ),
    lifePattern: isLifePattern(rawPattern)
      ? rawPattern
      : DEFAULT_CA_SIR_PARAMS.lifePattern,
    forestDensity: readOwnNumber(
      raw,
      'forestDensity',
      DEFAULT_CA_SIR_PARAMS.forestDensity,
      MIN_FOREST_DENSITY,
      MAX_FOREST_DENSITY,
      0.05,
      2,
    ),
  };
}

export function toCaAgentSirRecord(
  params: CaAgentSirParams,
): Record<string, unknown> {
  return {
    infectionRate: params.infectionRate,
    recoveryRate: params.recoveryRate,
    subMode: params.subMode,
    vaccineRatio: params.vaccineRatio,
    lifePattern: params.lifePattern,
    forestDensity: params.forestDensity,
  };
}

// --- Sub-mode 1: SIR Agent-Based Model ---

export interface SirFrame {
  tick: number;
  xs: Float32Array;
  ys: Float32Array;
  states: Uint8Array;
  s: number;
  i: number;
  r: number;
}

export interface SirSimulationResult {
  agentCount: number;
  frames: readonly SirFrame[];
  initialS: number;
  initialI: number;
  initialR: number;
  peakI: number;
  peakTick: number;
  finalS: number;
  finalI: number;
  finalR: number;
  newlyInfectedCount: number;
  attackRatePct: number;
  totalEverInfectedPct: number;
  r0Estimate: number;
  reEstimate: number;
  endedEarly: boolean;
}

export function simulateSir(
  input: {
    infectionRate: number;
    recoveryRate: number;
    vaccineRatio: number;
  },
  seed: number,
): SirSimulationResult {
  const beta = clampNumber(
    input.infectionRate,
    MIN_INFECTION_RATE,
    MAX_INFECTION_RATE,
  );
  const gamma = clampNumber(
    input.recoveryRate,
    MIN_RECOVERY_RATE,
    MAX_RECOVERY_RATE,
  );
  const vax = clampNumber(
    input.vaccineRatio,
    MIN_VACCINE_RATIO,
    MAX_VACCINE_RATIO,
  );
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const rng = createSeededRng(safeSeed);

  const n = SIR_AGENT_COUNT;
  const initialI = SIR_INITIAL_INFECTED;
  const initialR = Math.min(n - initialI, Math.round(n * vax));
  const initialS = n - initialI - initialR;

  let xs = new Float32Array(n);
  let ys = new Float32Array(n);
  const headings = new Float32Array(n);
  let states = new Uint8Array(n);

  const margin = 0.03;
  const span = 1 - margin * 2;
  for (let a = 0; a < n; a += 1) {
    xs[a] = margin + rng() * span;
    ys[a] = margin + rng() * span;
    headings[a] = rng() * Math.PI * 2;
    if (a < initialI) {
      states[a] = SIR_STATE_I;
    } else if (a < initialI + initialR) {
      states[a] = SIR_STATE_R;
    } else {
      states[a] = SIR_STATE_S;
    }
  }

  const frames: SirFrame[] = [
    {
      tick: 0,
      xs: xs.slice(),
      ys: ys.slice(),
      states: states.slice(),
      s: initialS,
      i: initialI,
      r: initialR,
    },
  ];

  let peakI = initialI;
  let peakTick = 0;
  let endedEarly = false;
  const radiusSq = SIR_INFECTION_RADIUS * SIR_INFECTION_RADIUS;

  for (let tick = 1; tick <= SIR_MAX_TICKS; tick += 1) {
    const nextXs = new Float32Array(n);
    const nextYs = new Float32Array(n);
    const nextStates = new Uint8Array(n);

    // Move agents with mild angular jitter and wall reflection
    for (let a = 0; a < n; a += 1) {
      let angle = headings[a] + (rng() - 0.5) * 0.45;
      let vx = Math.cos(angle) * SIR_AGENT_SPEED;
      let vy = Math.sin(angle) * SIR_AGENT_SPEED;
      let nx = xs[a] + vx;
      let ny = ys[a] + vy;

      if (nx < margin) {
        nx = margin + (margin - nx);
        vx = Math.abs(vx);
      } else if (nx > 1 - margin) {
        nx = 1 - margin - (nx - (1 - margin));
        vx = -Math.abs(vx);
      }

      if (ny < margin) {
        ny = margin + (margin - ny);
        vy = Math.abs(vy);
      } else if (ny > 1 - margin) {
        ny = 1 - margin - (ny - (1 - margin));
        vy = -Math.abs(vy);
      }

      angle = Math.atan2(vy, vx);
      headings[a] = angle;
      nextXs[a] = clampNumber(nx, margin, 1 - margin);
      nextYs[a] = clampNumber(ny, margin, 1 - margin);
    }

    // Synchronous S -> I and I -> R transitions preserving S + I + R === N
    let sCount = 0;
    let iCount = 0;
    let rCount = 0;

    for (let a = 0; a < n; a += 1) {
      const current = states[a];
      if (current === SIR_STATE_S) {
        let contacts = 0;
        const ax = nextXs[a];
        const ay = nextYs[a];
        for (let b = 0; b < n; b += 1) {
          if (states[b] === SIR_STATE_I) {
            const dx = ax - nextXs[b];
            const dy = ay - nextYs[b];
            if (dx * dx + dy * dy <= radiusSq) {
              contacts += 1;
            }
          }
        }
        const pInfect = contacts > 0 ? 1 - (1 - beta) ** contacts : 0;
        if (contacts > 0 && rng() < pInfect) {
          nextStates[a] = SIR_STATE_I;
          iCount += 1;
        } else {
          nextStates[a] = SIR_STATE_S;
          sCount += 1;
        }
      } else if (current === SIR_STATE_I) {
        if (rng() < gamma) {
          nextStates[a] = SIR_STATE_R;
          rCount += 1;
        } else {
          nextStates[a] = SIR_STATE_I;
          iCount += 1;
        }
      } else {
        nextStates[a] = SIR_STATE_R;
        rCount += 1;
      }
    }

    xs = nextXs;
    ys = nextYs;
    states = nextStates;

    frames.push({
      tick,
      xs,
      ys,
      states,
      s: sCount,
      i: iCount,
      r: rCount,
    });

    if (iCount > peakI) {
      peakI = iCount;
      peakTick = tick;
    }

    if (iCount === 0) {
      endedEarly = tick < SIR_MAX_TICKS;
      break;
    }
  }

  const last = frames[frames.length - 1];
  const newlyInfectedCount = initialS - last.s;
  const attackRatePct =
    initialS > 0 ? (newlyInfectedCount / initialS) * 100 : 0;
  const totalEverInfectedPct = ((initialI + newlyInfectedCount) / n) * 100;
  const avgContactsPerTick =
    (n - 1) * Math.PI * SIR_INFECTION_RADIUS * SIR_INFECTION_RADIUS;
  const r0Estimate = (avgContactsPerTick * beta) / gamma;
  const reEstimate = r0Estimate * (initialS / n);

  return {
    agentCount: n,
    frames,
    initialS,
    initialI,
    initialR,
    peakI,
    peakTick,
    finalS: last.s,
    finalI: last.i,
    finalR: last.r,
    newlyInfectedCount,
    attackRatePct,
    totalEverInfectedPct,
    r0Estimate,
    reEstimate,
    endedEarly,
  };
}

export function drawSirCanvas(
  ctx: CanvasRenderingContext2D,
  frame: SirFrame,
  size: number,
): void {
  const safeSize = Math.max(120, size);
  const pad = 10;
  const plot = safeSize - pad * 2;
  const n = frame.states.length;
  const contactPx = SIR_INFECTION_RADIUS * plot;
  const agentRadius = Math.max(3.6, Math.min(5.4, safeSize * 0.013));
  const sqSide = agentRadius * 1.8;

  ctx.clearRect(0, 0, safeSize, safeSize);
  ctx.fillStyle = SIM_PALETTE.bg;
  ctx.fillRect(0, 0, safeSize, safeSize);

  // Background 4x4 reference grid
  ctx.strokeStyle = SIM_PALETTE.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 4; i += 1) {
    const pos = pad + (plot * i) / 4;
    ctx.moveTo(pos, pad);
    ctx.lineTo(pos, pad + plot);
    ctx.moveTo(pad, pos);
    ctx.lineTo(pad + plot, pos);
  }
  ctx.stroke();

  // Pass 1: Light contact radius rings around infected agents (#e9edf7 fill, #dbe5ff border)
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, plot, plot);
  ctx.clip();

  ctx.fillStyle = SIM_PALETTE.tintSoft;
  ctx.strokeStyle = SIM_PALETTE.tintMid;
  ctx.lineWidth = 1.2;
  for (let a = 0; a < n; a += 1) {
    if (frame.states[a] === SIR_STATE_I) {
      const px = pad + frame.xs[a] * plot;
      const py = pad + frame.ys[a] * plot;
      ctx.beginPath();
      ctx.arc(px, py, contactPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Pass 2: R (recovered/immune) as filled #595959 squares
  ctx.fillStyle = SIM_PALETTE.muted;
  for (let a = 0; a < n; a += 1) {
    if (frame.states[a] === SIR_STATE_R) {
      const px = pad + frame.xs[a] * plot;
      const py = pad + frame.ys[a] * plot;
      ctx.fillRect(px - sqSide / 2, py - sqSide / 2, sqSide, sqSide);
    }
  }

  // Pass 3: S (susceptible) as white circles with #111111 stroke
  ctx.fillStyle = SIM_PALETTE.bg;
  ctx.strokeStyle = SIM_PALETTE.ink;
  ctx.lineWidth = 1.6;
  for (let a = 0; a < n; a += 1) {
    if (frame.states[a] === SIR_STATE_S) {
      const px = pad + frame.xs[a] * plot;
      const py = pad + frame.ys[a] * plot;
      ctx.beginPath();
      ctx.arc(px, py, agentRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Pass 4: I (infected) as filled #1a4be0 circles
  ctx.fillStyle = SIM_PALETTE.accent;
  ctx.beginPath();
  for (let a = 0; a < n; a += 1) {
    if (frame.states[a] === SIR_STATE_I) {
      const px = pad + frame.xs[a] * plot;
      const py = pad + frame.ys[a] * plot;
      ctx.moveTo(px + agentRadius * 1.12, py);
      ctx.arc(px, py, agentRadius * 1.12, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();

  // Outer frame
  ctx.strokeStyle = SIM_PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, plot, plot);
}

// --- Sub-mode 2: Conway's Game of Life (16×16 toroidal) ---

export interface LifeFrame {
  tick: number;
  cells: Uint8Array;
  aliveCount: number;
  bornCount: number;
  diedCount: number;
}

export interface LifeSimulationResult {
  gridSize: number;
  frames: readonly LifeFrame[];
  initialAlive: number;
  peakAlive: number;
  finalAlive: number;
  extinctAtTick: number | null;
}

export function createLifePatternGrid(
  pattern: LifePattern,
  seed: number,
): Uint8Array {
  const grid = new Uint8Array(CA_CELL_COUNT);
  const set = (row: number, col: number) => {
    const r = ((row % CA_GRID_SIZE) + CA_GRID_SIZE) % CA_GRID_SIZE;
    const c = ((col % CA_GRID_SIZE) + CA_GRID_SIZE) % CA_GRID_SIZE;
    grid[r * CA_GRID_SIZE + c] = 1;
  };

  if (pattern === 'glider') {
    set(1, 2);
    set(2, 3);
    set(3, 1);
    set(3, 2);
    set(3, 3);
    return grid;
  }

  if (pattern === 'blinker') {
    set(7, 6);
    set(7, 7);
    set(7, 8);
    return grid;
  }

  if (pattern === 'beacon') {
    set(6, 6);
    set(6, 7);
    set(7, 6);
    set(7, 7);
    set(8, 8);
    set(8, 9);
    set(9, 8);
    set(9, 9);
    return grid;
  }

  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const rng = createSeededRng(safeSeed);
  for (let i = 0; i < CA_CELL_COUNT; i += 1) {
    grid[i] = rng() < 0.32 ? 1 : 0;
  }
  return grid;
}

export function toggleLifeCell(
  grid: Uint8Array,
  row: number,
  col: number,
): Uint8Array {
  const next = grid.slice();
  if (
    row < 0 ||
    row >= CA_GRID_SIZE ||
    col < 0 ||
    col >= CA_GRID_SIZE
  ) {
    return next;
  }
  const idx = row * CA_GRID_SIZE + col;
  next[idx] = next[idx] === 1 ? 0 : 1;
  return next;
}

export function countAliveCells(grid: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < grid.length; i += 1) {
    if (grid[i] === 1) {
      count += 1;
    }
  }
  return count;
}

export function stepLifeGrid(grid: Uint8Array): {
  cells: Uint8Array;
  aliveCount: number;
  bornCount: number;
  diedCount: number;
} {
  const next = new Uint8Array(CA_CELL_COUNT);
  let aliveCount = 0;
  let bornCount = 0;
  let diedCount = 0;

  for (let r = 0; r < CA_GRID_SIZE; r += 1) {
    const rUp = (r + CA_GRID_SIZE - 1) % CA_GRID_SIZE;
    const rDn = (r + 1) % CA_GRID_SIZE;
    for (let c = 0; c < CA_GRID_SIZE; c += 1) {
      const cLt = (c + CA_GRID_SIZE - 1) % CA_GRID_SIZE;
      const cRt = (c + 1) % CA_GRID_SIZE;
      const neighbors =
        grid[rUp * CA_GRID_SIZE + cLt] +
        grid[rUp * CA_GRID_SIZE + c] +
        grid[rUp * CA_GRID_SIZE + cRt] +
        grid[r * CA_GRID_SIZE + cLt] +
        grid[r * CA_GRID_SIZE + cRt] +
        grid[rDn * CA_GRID_SIZE + cLt] +
        grid[rDn * CA_GRID_SIZE + c] +
        grid[rDn * CA_GRID_SIZE + cRt];

      const idx = r * CA_GRID_SIZE + c;
      const wasAlive = grid[idx] === 1;
      const isAlive = wasAlive
        ? neighbors === 2 || neighbors === 3
        : neighbors === 3;
      if (isAlive) {
        next[idx] = 1;
        aliveCount += 1;
        if (!wasAlive) {
          bornCount += 1;
        }
      } else if (wasAlive) {
        diedCount += 1;
      }
    }
  }

  return { cells: next, aliveCount, bornCount, diedCount };
}

export function simulateLife(
  initialGrid: Uint8Array,
  maxTicks = CA_MAX_TICKS,
): LifeSimulationResult {
  const safeMax = Number.isFinite(maxTicks)
    ? Math.max(1, Math.min(CA_MAX_TICKS, Math.floor(maxTicks)))
    : CA_MAX_TICKS;
  const start = new Uint8Array(CA_CELL_COUNT);
  for (let i = 0; i < Math.min(CA_CELL_COUNT, initialGrid.length); i += 1) {
    start[i] = initialGrid[i] === 1 ? 1 : 0;
  }

  const initialAlive = countAliveCells(start);
  const frames: LifeFrame[] = [
    {
      tick: 0,
      cells: start,
      aliveCount: initialAlive,
      bornCount: 0,
      diedCount: 0,
    },
  ];

  let peakAlive = initialAlive;
  let extinctAtTick: number | null = initialAlive === 0 ? 0 : null;
  let current: Uint8Array = start;

  if (initialAlive > 0) {
    for (let tick = 1; tick <= safeMax; tick += 1) {
      const stepped = stepLifeGrid(current);
      current = stepped.cells;
      frames.push({
        tick,
        cells: stepped.cells,
        aliveCount: stepped.aliveCount,
        bornCount: stepped.bornCount,
        diedCount: stepped.diedCount,
      });
      if (stepped.aliveCount > peakAlive) {
        peakAlive = stepped.aliveCount;
      }
      if (stepped.aliveCount === 0) {
        extinctAtTick = tick;
        break;
      }
    }
  }

  return {
    gridSize: CA_GRID_SIZE,
    frames,
    initialAlive,
    peakAlive,
    finalAlive: frames[frames.length - 1].aliveCount,
    extinctAtTick,
  };
}

export function drawLifeCanvas(
  ctx: CanvasRenderingContext2D,
  cells: Uint8Array,
  size: number,
  cursor: { row: number; col: number },
  showEditableHint: boolean,
): void {
  const safeSize = Math.max(120, size);
  const pad = 8;
  const plot = safeSize - pad * 2;
  const cellSize = plot / CA_GRID_SIZE;
  const inset = Math.max(1.2, cellSize * 0.1);

  ctx.clearRect(0, 0, safeSize, safeSize);
  ctx.fillStyle = SIM_PALETTE.bg;
  ctx.fillRect(0, 0, safeSize, safeSize);

  // Subtle highlight on cursor cell if dead
  if (
    cursor.row >= 0 &&
    cursor.row < CA_GRID_SIZE &&
    cursor.col >= 0 &&
    cursor.col < CA_GRID_SIZE
  ) {
    const cIdx = cursor.row * CA_GRID_SIZE + cursor.col;
    if (cells[cIdx] === 0) {
      ctx.fillStyle = showEditableHint
        ? SIM_PALETTE.tintMid
        : SIM_PALETTE.surface;
      ctx.fillRect(
        pad + cursor.col * cellSize,
        pad + cursor.row * cellSize,
        cellSize,
        cellSize,
      );
    }
  }

  // Alive cells in link-blue
  ctx.fillStyle = SIM_PALETTE.accent;
  for (let r = 0; r < CA_GRID_SIZE; r += 1) {
    for (let c = 0; c < CA_GRID_SIZE; c += 1) {
      if (cells[r * CA_GRID_SIZE + c] === 1) {
        ctx.fillRect(
          pad + c * cellSize + inset,
          pad + r * cellSize + inset,
          cellSize - inset * 2,
          cellSize - inset * 2,
        );
      }
    }
  }

  // Grid lines
  ctx.strokeStyle = SIM_PALETTE.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < CA_GRID_SIZE; i += 1) {
    const pos = pad + i * cellSize;
    ctx.moveTo(pos, pad);
    ctx.lineTo(pos, pad + plot);
    ctx.moveTo(pad, pos);
    ctx.lineTo(pad + plot, pos);
  }
  ctx.stroke();

  // Outer frame
  ctx.strokeStyle = SIM_PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, plot, plot);

  // Keyboard cursor outline
  if (
    cursor.row >= 0 &&
    cursor.row < CA_GRID_SIZE &&
    cursor.col >= 0 &&
    cursor.col < CA_GRID_SIZE
  ) {
    ctx.strokeStyle = SIM_PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(
      pad + cursor.col * cellSize + 1.2,
      pad + cursor.row * cellSize + 1.2,
      cellSize - 2.4,
      cellSize - 2.4,
    );
  }
}

// --- Sub-mode 3: Forest Fire Cellular Automaton (16×16 von Neumann 4-neighbor) ---

export interface ForestFireFrame {
  tick: number;
  cells: Uint8Array;
  emptyCount: number;
  treeCount: number;
  burningCount: number;
  burnedCount: number;
}

export interface ForestFireResult {
  gridSize: number;
  density: number;
  frames: readonly ForestFireFrame[];
  initialTrees: number;
  totalBurned: number;
  survivingTrees: number;
  burnedRatioPct: number;
  reachedRightEdge: boolean;
  durationTicks: number;
}

export function simulateForestFire(
  density: number,
  seed: number,
  maxTicks = CA_MAX_TICKS,
): ForestFireResult {
  const safeDensity = clampNumber(
    density,
    MIN_FOREST_DENSITY,
    MAX_FOREST_DENSITY,
  );
  const safeSeed = Number.isFinite(seed) ? seed >>> 0 : 1;
  const safeMax = Number.isFinite(maxTicks)
    ? Math.max(1, Math.min(CA_MAX_TICKS, Math.floor(maxTicks)))
    : CA_MAX_TICKS;
  const rng = createSeededRng(safeSeed);

  const start = new Uint8Array(CA_CELL_COUNT);
  let emptyCount = 0;
  let treeCount = 0;
  let burningCount = 0;

  for (let r = 0; r < CA_GRID_SIZE; r += 1) {
    for (let c = 0; c < CA_GRID_SIZE; c += 1) {
      const idx = r * CA_GRID_SIZE + c;
      if (rng() < safeDensity) {
        if (c === 0) {
          start[idx] = FIRE_BURNING;
          burningCount += 1;
        } else {
          start[idx] = FIRE_TREE;
          treeCount += 1;
        }
      } else {
        start[idx] = FIRE_EMPTY;
        emptyCount += 1;
      }
    }
  }

  // Guarantee at least one ignited seed tree on the left edge
  if (burningCount === 0) {
    const midIdx = Math.floor(CA_GRID_SIZE / 2) * CA_GRID_SIZE;
    start[midIdx] = FIRE_BURNING;
    burningCount = 1;
    emptyCount -= 1;
  }

  const initialTrees = treeCount + burningCount;
  const frames: ForestFireFrame[] = [
    {
      tick: 0,
      cells: start,
      emptyCount,
      treeCount,
      burningCount,
      burnedCount: 0,
    },
  ];

  let current = start;
  for (let tick = 1; tick <= safeMax; tick += 1) {
    const next = new Uint8Array(CA_CELL_COUNT);
    let nextEmpty = 0;
    let nextTree = 0;
    let nextBurning = 0;
    let nextBurned = 0;

    for (let r = 0; r < CA_GRID_SIZE; r += 1) {
      for (let c = 0; c < CA_GRID_SIZE; c += 1) {
        const idx = r * CA_GRID_SIZE + c;
        const val = current[idx];
        if (val === FIRE_EMPTY) {
          next[idx] = FIRE_EMPTY;
          nextEmpty += 1;
        } else if (val === FIRE_BURNED) {
          next[idx] = FIRE_BURNED;
          nextBurned += 1;
        } else if (val === FIRE_BURNING) {
          next[idx] = FIRE_BURNED;
          nextBurned += 1;
        } else {
          // TREE: von Neumann 4-neighbor percolation rule (p_c ≈ 0.5927)
          const catchesFire =
            (r > 0 && current[(r - 1) * CA_GRID_SIZE + c] === FIRE_BURNING) ||
            (r < CA_GRID_SIZE - 1 &&
              current[(r + 1) * CA_GRID_SIZE + c] === FIRE_BURNING) ||
            (c > 0 && current[r * CA_GRID_SIZE + (c - 1)] === FIRE_BURNING) ||
            (c < CA_GRID_SIZE - 1 &&
              current[r * CA_GRID_SIZE + (c + 1)] === FIRE_BURNING);
          if (catchesFire) {
            next[idx] = FIRE_BURNING;
            nextBurning += 1;
          } else {
            next[idx] = FIRE_TREE;
            nextTree += 1;
          }
        }
      }
    }

    current = next;
    frames.push({
      tick,
      cells: next,
      emptyCount: nextEmpty,
      treeCount: nextTree,
      burningCount: nextBurning,
      burnedCount: nextBurned,
    });

    if (nextBurning === 0) {
      break;
    }
  }

  const last = frames[frames.length - 1];
  let reachedRightEdge = false;
  for (let r = 0; r < CA_GRID_SIZE; r += 1) {
    const edgeVal = last.cells[r * CA_GRID_SIZE + (CA_GRID_SIZE - 1)];
    if (edgeVal === FIRE_BURNED || edgeVal === FIRE_BURNING) {
      reachedRightEdge = true;
      break;
    }
  }

  const totalBurned = last.burnedCount + last.burningCount;
  const burnedRatioPct =
    initialTrees > 0 ? (totalBurned / initialTrees) * 100 : 0;

  return {
    gridSize: CA_GRID_SIZE,
    density: safeDensity,
    frames,
    initialTrees,
    totalBurned,
    survivingTrees: last.treeCount,
    burnedRatioPct,
    reachedRightEdge,
    durationTicks: last.tick,
  };
}

export function drawFireCanvas(
  ctx: CanvasRenderingContext2D,
  cells: Uint8Array,
  size: number,
): void {
  const safeSize = Math.max(120, size);
  const pad = 8;
  const plot = safeSize - pad * 2;
  const cellSize = plot / CA_GRID_SIZE;

  ctx.clearRect(0, 0, safeSize, safeSize);
  ctx.fillStyle = SIM_PALETTE.bg;
  ctx.fillRect(0, 0, safeSize, safeSize);

  for (let r = 0; r < CA_GRID_SIZE; r += 1) {
    for (let c = 0; c < CA_GRID_SIZE; c += 1) {
      const val = cells[r * CA_GRID_SIZE + c];
      const x = pad + c * cellSize;
      const y = pad + r * cellSize;
      const cx = x + cellSize / 2;
      const cy = y + cellSize / 2;

      if (val === FIRE_TREE) {
        ctx.fillStyle = SIM_PALETTE.surface;
        ctx.fillRect(x, y, cellSize, cellSize);
        ctx.fillStyle = SIM_PALETTE.muted;
        const m = cellSize * 0.22;
        ctx.beginPath();
        ctx.moveTo(cx, y + m);
        ctx.lineTo(x + cellSize - m, y + cellSize - m);
        ctx.lineTo(x + m, y + cellSize - m);
        ctx.closePath();
        ctx.fill();
      } else if (val === FIRE_BURNING) {
        ctx.fillStyle = SIM_PALETTE.tintMid;
        ctx.fillRect(x, y, cellSize, cellSize);
        ctx.fillStyle = SIM_PALETTE.accent;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.31, 0, Math.PI * 2);
        ctx.fill();
      } else if (val === FIRE_BURNED) {
        ctx.fillStyle = SIM_PALETTE.tintSoft;
        ctx.fillRect(x, y, cellSize, cellSize);
        const m = cellSize * 0.28;
        ctx.strokeStyle = SIM_PALETTE.muted;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + m, y + m);
        ctx.lineTo(x + cellSize - m, y + cellSize - m);
        ctx.moveTo(x + cellSize - m, y + m);
        ctx.lineTo(x + m, y + cellSize - m);
        ctx.stroke();
      }
    }
  }

  // Grid lines
  ctx.strokeStyle = SIM_PALETTE.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < CA_GRID_SIZE; i += 1) {
    const pos = pad + i * cellSize;
    ctx.moveTo(pos, pad);
    ctx.lineTo(pos, pad + plot);
    ctx.moveTo(pad, pos);
    ctx.lineTo(pad + plot, pos);
  }
  ctx.stroke();

  // Outer frame + subtle left ignition guide stripe
  ctx.strokeStyle = SIM_PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, plot, plot);
  ctx.strokeStyle = SIM_PALETTE.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pad, pad);
  ctx.lineTo(pad, pad + plot);
  ctx.stroke();
}

export function getSafeDpr(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  const raw = window.devicePixelRatio;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  return Math.min(raw, 2);
}

export function getSafeContext2D(
  canvas: HTMLCanvasElement | null,
): CanvasRenderingContext2D | null {
  if (!canvas || typeof canvas.getContext !== 'function') {
    return null;
  }
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}
