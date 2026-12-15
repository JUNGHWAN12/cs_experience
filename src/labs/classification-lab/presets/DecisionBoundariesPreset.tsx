import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ML_CLASSIFICATION_DATASETS,
  type MlClassPoint,
} from '../../../content/datasets';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  DEFAULT_GRID_RES,
  LAB_TITLE,
  MAX_ADDED_POINTS,
  MAX_K,
  MAX_TREE_DEPTH,
  MIN_K,
  MIN_TREE_DEPTH,
  MODEL_LABELS,
  PRESET_LABELS,
  SIBLING_CLASSIFIERS,
  clampInt,
  clampNumber,
  computeBoundaryGrid,
  evaluateClassifierAccuracy,
  formatPercent,
  formatTreeRules,
  getBoundaryDataset,
  getTreeStats,
  normalizeOddK,
  parseDecisionBoundariesParams,
  predictKnn,
  predictTree,
  trainDecisionTree,
  trainLogisticRegression,
  type ClassifierModelId,
  type DecisionBoundariesParams,
  type LogisticModel,
  type TreeNode,
} from '../engine';

interface ScopedBoundaryState {
  scopeKey: string;
  params: DecisionBoundariesParams;
  addedPoints: MlClassPoint[];
}

const CANVAS_SIZE = 440;
const PAD_LEFT = 48;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 44;
const PLOT_W = CANVAS_SIZE - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CANVAS_SIZE - PAD_TOP - PAD_BOTTOM;

const MODEL_OPTIONS: readonly { id: ClassifierModelId; label: string }[] = [
  { id: 'knn', label: 'k-NN' },
  { id: 'tree', label: '결정 트리' },
  { id: 'logistic', label: '로지스틱 회귀' },
];

function toRecord(params: DecisionBoundariesParams): Record<string, unknown> {
  return {
    model: params.model,
    k: params.k,
    maxDepth: params.maxDepth,
    datasetId: params.datasetId,
  };
}

function formatSigned(value: number): string {
  const rounded = Number(value.toFixed(2));
  return rounded >= 0 ? `+ ${rounded.toFixed(2)}` : `− ${Math.abs(rounded).toFixed(2)}`;
}

function toCanvasX(x: number): number {
  return PAD_LEFT + x * PLOT_W;
}

function toCanvasY(y: number): number {
  return PAD_TOP + (1 - y) * PLOT_H;
}

function clipLinearLine(
  w1: number,
  w2: number,
  bias: number,
  targetZ: number,
): [{ x: number; y: number }, { x: number; y: number }] | null {
  const rhs = targetZ - bias;
  const eps = 1e-8;
  const hits: { x: number; y: number }[] = [];

  const pushUnique = (x: number, y: number) => {
    if (x < -1e-6 || x > 1 + 1e-6 || y < -1e-6 || y > 1 + 1e-6) {
      return;
    }
    const cx = Math.min(1, Math.max(0, x));
    const cy = Math.min(1, Math.max(0, y));
    if (!hits.some((h) => Math.hypot(h.x - cx, h.y - cy) < 1e-4)) {
      hits.push({ x: cx, y: cy });
    }
  };

  if (Math.abs(w2) > eps) {
    pushUnique(0, rhs / w2);
    pushUnique(1, (rhs - w1) / w2);
  }
  if (Math.abs(w1) > eps) {
    pushUnique(rhs / w1, 0);
    pushUnique((rhs - w2) / w1, 1);
  }

  if (hits.length < 2) {
    return null;
  }
  return [hits[0], hits[hits.length - 1]];
}

function drawTreeSplits(
  ctx: CanvasRenderingContext2D,
  node: TreeNode,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): void {
  if (node.kind === 'leaf') {
    return;
  }

  ctx.save();
  ctx.strokeStyle = '#1a4be0';
  ctx.lineWidth = node.depth === 0 ? 2.4 : node.depth === 1 ? 1.8 : 1.4;
  ctx.setLineDash(node.depth >= 2 ? [5, 4] : []);
  ctx.beginPath();
  if (node.feature === 'x') {
    const cx = toCanvasX(node.threshold);
    ctx.moveTo(cx, toCanvasY(yMax));
    ctx.lineTo(cx, toCanvasY(yMin));
  } else {
    const cy = toCanvasY(node.threshold);
    ctx.moveTo(toCanvasX(xMin), cy);
    ctx.lineTo(toCanvasX(xMax), cy);
  }
  ctx.stroke();
  ctx.restore();

  if (node.feature === 'x') {
    drawTreeSplits(ctx, node.left, xMin, node.threshold, yMin, yMax);
    drawTreeSplits(ctx, node.right, node.threshold, xMax, yMin, yMax);
  } else {
    drawTreeSplits(ctx, node.left, xMin, xMax, yMin, node.threshold);
    drawTreeSplits(ctx, node.right, xMin, xMax, node.threshold, yMax);
  }
}

function drawBoundaryCanvas(
  canvas: HTMLCanvasElement,
  grid: Float32Array,
  gridRes: number,
  basePoints: readonly MlClassPoint[],
  addedPoints: readonly MlClassPoint[],
  model: ClassifierModelId,
  tree: TreeNode | null,
  logistic: LogisticModel | null,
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

  // Canvas background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Decision regions
  const cellW = PLOT_W / gridRes;
  const cellH = PLOT_H / gridRes;
  for (let row = 0; row < gridRes; row += 1) {
    const py = PAD_TOP + row * cellH;
    const rowOffset = row * gridRes;
    for (let col = 0; col < gridRes; col += 1) {
      const prob1 = grid[rowOffset + col];
      ctx.fillStyle = prob1 >= 0.5 ? '#dbe5ff' : '#f4f4f4';
      ctx.fillRect(
        PAD_LEFT + col * cellW,
        py,
        cellW + 0.6,
        cellH + 0.6,
      );
    }
  }

  // Subtle coordinate grid lines
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.1)';
  ctx.lineWidth = 1;
  for (const t of [0.25, 0.5, 0.75]) {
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

  // Crisp decision contour (p ≈ 0.5)
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD_LEFT, PAD_TOP, PLOT_W, PLOT_H);
  ctx.clip();

  if (model === 'knn') {
    ctx.strokeStyle = '#1a4be0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < gridRes; row += 1) {
      const rowOffset = row * gridRes;
      for (let col = 0; col < gridRes; col += 1) {
        const cls = grid[rowOffset + col] >= 0.5 ? 1 : 0;
        if (col + 1 < gridRes) {
          const rightCls = grid[rowOffset + col + 1] >= 0.5 ? 1 : 0;
          if (cls !== rightCls) {
            const ex = PAD_LEFT + (col + 1) * cellW;
            const ey = PAD_TOP + row * cellH;
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex, ey + cellH);
          }
        }
        if (row + 1 < gridRes) {
          const bottomCls = grid[rowOffset + gridRes + col] >= 0.5 ? 1 : 0;
          if (cls !== bottomCls) {
            const ex = PAD_LEFT + col * cellW;
            const ey = PAD_TOP + (row + 1) * cellH;
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex + cellW, ey);
          }
        }
      }
    }
    ctx.stroke();
  } else if (model === 'tree' && tree !== null) {
    drawTreeSplits(ctx, tree, 0, 1, 0, 1);
  } else if (model === 'logistic' && logistic !== null) {
    // Margin reference contours (p = 0.25 and p = 0.75)
    const ln3 = Math.log(3);
    ctx.strokeStyle = '#595959';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 4]);
    for (const targetZ of [-ln3, ln3]) {
      const seg = clipLinearLine(logistic.w1, logistic.w2, logistic.bias, targetZ);
      if (seg) {
        ctx.beginPath();
        ctx.moveTo(toCanvasX(seg[0].x), toCanvasY(seg[0].y));
        ctx.lineTo(toCanvasX(seg[1].x), toCanvasY(seg[1].y));
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    const boundary = clipLinearLine(logistic.w1, logistic.w2, logistic.bias, 0);
    if (boundary) {
      ctx.strokeStyle = '#1a4be0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(toCanvasX(boundary[0].x), toCanvasY(boundary[0].y));
      ctx.lineTo(toCanvasX(boundary[1].x), toCanvasY(boundary[1].y));
      ctx.stroke();
    }
  }
  ctx.restore();

  // Plot border
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(PAD_LEFT, PAD_TOP, PLOT_W, PLOT_H);

  // Draw data points (shape + color for colorblind safety)
  const drawPoint = (pt: MlClassPoint, isCustom: boolean) => {
    const cx = toCanvasX(pt.x);
    const cy = toCanvasY(pt.y);
    if (pt.label === 1) {
      if (isCustom) {
        ctx.beginPath();
        ctx.arc(cx, cy, 9.2, 0, Math.PI * 2);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = '#1a4be0';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      const half = 5.4;
      if (isCustom) {
        ctx.strokeStyle = '#1a4be0';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - 8.4, cy - 8.4, 16.8, 16.8);
      }
      ctx.fillStyle = '#111111';
      ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
    }
  };

  for (let i = 0; i < basePoints.length; i += 1) {
    drawPoint(basePoints[i], false);
  }
  for (let i = 0; i < addedPoints.length; i += 1) {
    drawPoint(addedPoints[i], true);
  }

  // Axis ticks & labels
  ctx.fillStyle = '#111111';
  ctx.font = '13px "Pretendard", "Malgun Gothic", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const tick of [0, 0.5, 1]) {
    ctx.fillText(tick.toFixed(1), toCanvasX(tick), PAD_TOP + PLOT_H + 6);
  }
  ctx.fillStyle = '#595959';
  ctx.fillText('x₁', PAD_LEFT + PLOT_W / 2, PAD_TOP + PLOT_H + 24);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111111';
  for (const tick of [0, 0.5, 1]) {
    ctx.fillText(tick.toFixed(1), PAD_LEFT - 8, toCanvasY(tick));
  }
  ctx.save();
  ctx.translate(14, PAD_TOP + PLOT_H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#595959';
  ctx.fillText('x₂', 0, 0);
  ctx.restore();

  ctx.restore();
}

export default function DecisionBoundariesPreset({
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

  const [state, setState] = useState<ScopedBoundaryState>(() => ({
    scopeKey,
    params: parseDecisionBoundariesParams(initialParams),
    addedPoints: [],
  }));
  const [brushLabel, setBrushLabel] = useState<0 | 1>(1);
  const [inputX, setInputX] = useState('0.50');
  const [inputY, setInputY] = useState('0.50');
  const [statusMessage, setStatusMessage] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const callbacksRef = useRef({
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  // Effect 1: Post-render ref sync ONLY
  useEffect(() => {
    callbacksRef.current = {
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  // Effect 2: Re-hydrate cleanly when resetSignal or preset scope changes
  useEffect(() => {
    const nextInitial = callbacksRef.current.initialParams;
    setState((prev) =>
      prev.scopeKey === scopeKey
        ? prev
        : {
            scopeKey,
            params: parseDecisionBoundariesParams(nextInitial),
            addedPoints: [],
          },
    );
    setStatusMessage('');
  }, [scopeKey]);

  const isSynced = state.scopeKey === scopeKey;

  // Effect 3: Clear playback bar on mount, synced resetSignal, and unmount
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [isSynced, scopeKey]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const { params, addedPoints } = state;
  const dataset = useMemo(
    () => getBoundaryDataset(params.datasetId),
    [params.datasetId],
  );

  const allPoints = useMemo<readonly MlClassPoint[]>(
    () =>
      addedPoints.length === 0
        ? dataset.points
        : [...dataset.points, ...addedPoints],
    [dataset.points, addedPoints],
  );

  const trainedTree = useMemo(
    () =>
      params.model === 'tree'
        ? trainDecisionTree(allPoints, params.maxDepth)
        : null,
    [allPoints, params.model, params.maxDepth],
  );

  const trainedLogistic = useMemo(
    () =>
      params.model === 'logistic' ? trainLogisticRegression(allPoints) : null,
    [allPoints, params.model],
  );

  const boundaryGrid = useMemo(
    () =>
      computeBoundaryGrid(
        allPoints,
        {
          model: params.model,
          k: params.k,
          maxDepth: params.maxDepth,
        },
        DEFAULT_GRID_RES,
        {
          tree: trainedTree ?? undefined,
          logistic: trainedLogistic ?? undefined,
        },
      ),
    [allPoints, params.model, params.k, params.maxDepth, trainedTree, trainedLogistic],
  );

  const evaluation = useMemo(() => {
    if (params.model === 'knn') {
      return evaluateClassifierAccuracy(
        allPoints,
        (x, y) => predictKnn(allPoints, x, y, params.k).label,
      );
    }
    if (params.model === 'tree' && trainedTree !== null) {
      return evaluateClassifierAccuracy(
        allPoints,
        (x, y) => predictTree(trainedTree, x, y).label,
      );
    }
    if (trainedLogistic !== null) {
      return evaluateClassifierAccuracy(allPoints, trainedLogistic.predictLabel);
    }
    return evaluateClassifierAccuracy(allPoints, () => 0);
  }, [allPoints, params.model, params.k, trainedTree, trainedLogistic]);

  const treeRules = useMemo(
    () =>
      trainedTree
        ? formatTreeRules(trainedTree, dataset.class0Label, dataset.class1Label)
        : [],
    [trainedTree, dataset.class0Label, dataset.class1Label],
  );

  const treeStats = useMemo(
    () => (trainedTree ? getTreeStats(trainedTree) : null),
    [trainedTree],
  );

  // Draw Canvas 2D (jsdom-safe when getContext('2d') returns null)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    drawBoundaryCanvas(
      canvas,
      boundaryGrid,
      DEFAULT_GRID_RES,
      dataset.points,
      addedPoints,
      params.model,
      trainedTree,
      trainedLogistic,
    );
  }, [
    boundaryGrid,
    dataset.points,
    addedPoints,
    params.model,
    trainedTree,
    trainedLogistic,
  ]);

  const summary = useMemo<LabExperimentSummary>(() => {
    const hyperParamLabel =
      params.model === 'knn'
        ? { label: '이웃 수 (k)', value: `${params.k}` }
        : params.model === 'tree'
          ? { label: '최대 깊이 (maxDepth)', value: `${params.maxDepth}` }
          : { label: '학습 설정', value: '배치 경사하강법 250회' };

    const extraMetric =
      params.model === 'tree' && treeStats !== null
        ? {
            label: '분할 노드 / 리프 수',
            value: `${treeStats.splits}개 / ${treeStats.leaves}개`,
          }
        : params.model === 'logistic' && trainedLogistic !== null
          ? {
              label: '이진 교차 엔트로피 손실',
              value: trainedLogistic.finalLoss.toFixed(3),
            }
          : {
              label: '결정 경계 유형',
              value: params.k === 1 ? '국소 경계 (과적합 민감)' : '다수결 비선형 경계',
            };

    return {
      labTitle: LAB_TITLE,
      presetLabel: PRESET_LABELS['decision-boundaries'],
      seed,
      params: [
        { label: '데이터셋', value: dataset.title },
        { label: '분류 모델', value: MODEL_LABELS[params.model] },
        hyperParamLabel,
        { label: '사용자 추가 점', value: `${addedPoints.length}개` },
      ],
      metrics: [
        { label: '훈련 정확도', value: formatPercent(evaluation.accuracy) },
        {
          label: '정답 / 전체 표본',
          value: `${evaluation.correct} / ${evaluation.total}건`,
        },
        {
          label: '혼동 요약 (TP·FP·FN·TN)',
          value: `${evaluation.confusion.tp} · ${evaluation.confusion.fp} · ${evaluation.confusion.fn} · ${evaluation.confusion.tn}`,
        },
        extraMetric,
      ],
      observationNote: `${dataset.title}에서 ${MODEL_LABELS[params.model]} 훈련 정확도는 ${formatPercent(
        evaluation.accuracy,
      )}입니다. (${dataset.sourceLabel})`,
      reproduceUrl: '',
    };
  }, [
    params.model,
    params.k,
    params.maxDepth,
    seed,
    dataset.title,
    dataset.sourceLabel,
    addedPoints.length,
    evaluation,
    treeStats,
    trainedLogistic,
  ]);

  // Effect 4: Emit URL params on synced param/reset changes
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(params), seed);
  }, [isSynced, scopeKey, params, seed]);

  // Effect 5: Emit experiment summary on synced state/reset changes
  useEffect(() => {
    if (!isSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [isSynced, scopeKey, summary]);

  const updateParams = useCallback(
    (
      updater: (prev: DecisionBoundariesParams) => DecisionBoundariesParams,
      clearAdded = false,
    ) => {
      setState((prev) => {
        const nextParams = updater(prev.params);
        if (nextParams === prev.params && !clearAdded) {
          return prev;
        }
        return {
          scopeKey: prev.scopeKey,
          params: nextParams,
          addedPoints: clearAdded ? [] : prev.addedPoints,
        };
      });
    },
    [],
  );

  const appendCustomPoint = useCallback(
    (rawX: number, rawY: number, label: 0 | 1) => {
      const x = Number(clampNumber(rawX, 0.02, 0.98, 0.5).toFixed(2));
      const y = Number(clampNumber(rawY, 0.02, 0.98, 0.5).toFixed(2));
      setState((prev) => {
        if (prev.addedPoints.length >= MAX_ADDED_POINTS) {
          return prev;
        }
        return {
          ...prev,
          addedPoints: [...prev.addedPoints, { x, y, label }],
        };
      });
      setStatusMessage(
        `클래스 ${label} 점 (${x.toFixed(2)}, ${y.toFixed(2)}) 추가됨`,
      );
    },
    [],
  );

  const handleCanvasPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (addedPoints.length >= MAX_ADDED_POINTS) {
        setStatusMessage(`추가 점은 최대 ${MAX_ADDED_POINTS}개까지 입력할 수 있습니다.`);
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const localX = ((event.clientX - rect.left) / rect.width) * CANVAS_SIZE;
      const localY = ((event.clientY - rect.top) / rect.height) * CANVAS_SIZE;
      const normX = (localX - PAD_LEFT) / PLOT_W;
      const normY = 1 - (localY - PAD_TOP) / PLOT_H;
      appendCustomPoint(normX, normY, brushLabel);
    },
    [addedPoints.length, appendCustomPoint, brushLabel],
  );

  const handleKeyboardAddPoint = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (addedPoints.length >= MAX_ADDED_POINTS) {
        setStatusMessage(`추가 점은 최대 ${MAX_ADDED_POINTS}개까지 입력할 수 있습니다.`);
        return;
      }
      const parsedX = Number(inputX);
      const parsedY = Number(inputY);
      if (!Number.isFinite(parsedX) || !Number.isFinite(parsedY)) {
        setStatusMessage('0.00~1.00 사이의 숫자를 입력해 주세요.');
        return;
      }
      appendCustomPoint(parsedX, parsedY, brushLabel);
    },
    [addedPoints.length, appendCustomPoint, brushLabel, inputX, inputY],
  );

  const handleClearAddedPoints = useCallback(() => {
    setState((prev) =>
      prev.addedPoints.length === 0 ? prev : { ...prev, addedPoints: [] },
    );
    setStatusMessage('추가한 점을 모두 지웠습니다.');
  }, []);

  const bodyClass = presentationMode
    ? 'text-lg leading-relaxed text-[var(--p-muted)] break-words'
    : 'text-base leading-relaxed text-[var(--p-muted)] break-words';
  const headingClass = presentationMode
    ? 'text-[19px] font-medium text-[var(--p-ink)]'
    : 'text-[17px] font-medium text-[var(--p-ink)]';

  const canAddMore = addedPoints.length < MAX_ADDED_POINTS;

  return (
    <section
      data-lab-id="classification-lab"
      data-preset-id={presetId}
      data-seed={seed}
      aria-label="분류 결정 경계 체험"
      className="space-y-5"
    >
      {/* Top source badge & concept intro */}
      <div className="space-y-2 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--p-line)] bg-[#f4f4f4] px-3 py-1 text-[13px] font-medium text-[#111111]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-[#1a4be0]"
            />
            <span>{dataset.sourceLabel}</span>
          </span>
          <span className="tabular-nums text-[13px] font-medium text-[var(--p-muted)]">
            표본 {allPoints.length}건 (기본 {dataset.points.length} + 추가{' '}
            {addedPoints.length})
          </span>
        </div>
        <p className={bodyClass}>
          <strong className="font-medium text-[var(--p-ink)]">
            분류(Classification)
          </strong>
          는 두 특성(x₁, x₂)을 바탕으로 데이터가 속할 범주(클래스 0·1)를 나누는
          지도학습입니다. {dataset.description}
        </p>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4 lg:grid-cols-12 lg:items-end">
        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)] lg:col-span-4">
          <span>데이터셋 선택</span>
          <select
            aria-label="분류 데이터셋 선택"
            value={params.datasetId}
            onChange={(event) => {
              const rawValue = event.target.value;
              updateParams(
                (prev) =>
                  parseDecisionBoundariesParams({
                    ...prev,
                    datasetId: rawValue,
                  }),
                true,
              );
              setStatusMessage('');
            }}
            className="min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
          >
            {ML_CLASSIFICATION_DATASETS.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.title}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1.5 lg:col-span-4">
          <span className="block text-[14px] font-medium text-[var(--p-ink)]">
            분류 모델
          </span>
          <div
            role="group"
            aria-label="분류 모델 선택"
            className="flex flex-wrap gap-2"
          >
            {MODEL_OPTIONS.map((opt) => {
              const active = params.model === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, model: opt.id }))
                  }
                  className={[
                    'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-3 text-[14px] font-medium whitespace-nowrap transition-colors',
                    active
                      ? 'border-[var(--p-action)] bg-[var(--p-action)] text-[var(--p-action-ink)]'
                      : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#e9edf7]',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4">
          {params.model === 'knn' && (
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
              <span className="flex items-center justify-between gap-2">
                <span>이웃 수 k (홀수)</span>
                <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                  k = {params.k}
                </span>
              </span>
              <input
                type="range"
                aria-label="이웃 수 k"
                min={MIN_K}
                max={MAX_K}
                step={2}
                value={params.k}
                onChange={(event) => {
                  const nextK = normalizeOddK(Number(event.target.value), params.k);
                  updateParams((prev) => ({ ...prev, k: nextK }));
                }}
                className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
              />
            </label>
          )}

          {params.model === 'tree' && (
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
              <span className="flex items-center justify-between gap-2">
                <span>최대 깊이 (maxDepth)</span>
                <span className="tabular-nums font-mono text-[14px] text-[var(--p-accent)]">
                  깊이 {params.maxDepth}
                </span>
              </span>
              <input
                type="range"
                aria-label="결정 트리 최대 깊이"
                min={MIN_TREE_DEPTH}
                max={MAX_TREE_DEPTH}
                step={1}
                value={params.maxDepth}
                onChange={(event) => {
                  const nextDepth = clampInt(
                    Number(event.target.value),
                    MIN_TREE_DEPTH,
                    MAX_TREE_DEPTH,
                    params.maxDepth,
                  );
                  updateParams((prev) => ({ ...prev, maxDepth: nextDepth }));
                }}
                className="min-h-[44px] w-full cursor-pointer accent-[var(--p-accent)]"
              />
            </label>
          )}

          {params.model === 'logistic' && trainedLogistic !== null && (
            <div className="flex min-h-[44px] flex-col justify-center rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 py-2">
              <span className="text-[13px] font-medium text-[var(--p-muted)]">
                학습된 확률 식 (시그모이드)
              </span>
              <code className="tabular-nums break-words font-mono text-[13px] text-[var(--p-ink)]">
                p = σ({trainedLogistic.w1.toFixed(2)}x₁{' '}
                {formatSigned(trainedLogistic.w2)}x₂{' '}
                {formatSigned(trainedLogistic.bias)})
              </code>
            </div>
          )}
        </div>
      </div>

      {/* Main 2-column grid: Canvas + Live Summary / Model details */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={headingClass}>2차원 결정 경계 캔버스</h2>
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-ink)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full bg-[#1a4be0]"
                />
                <span>{dataset.class1Label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 bg-[#111111]"
                />
                <span>{dataset.class0Label}</span>
              </span>
            </div>
          </div>

          {/* Brush toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="추가할 점의 클래스 브러시"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={brushLabel === 1}
                onClick={() => setBrushLabel(1)}
                className={[
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                  brushLabel === 1
                    ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#f4f4f4]',
                ].join(' ')}
              >
                <span aria-hidden="true" className="text-[#1a4be0]">
                  ●
                </span>
                <span>클래스 1</span>
              </button>
              <button
                type="button"
                aria-pressed={brushLabel === 0}
                onClick={() => setBrushLabel(0)}
                className={[
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                  brushLabel === 0
                    ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : 'border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-ink)] hover:bg-[#f4f4f4]',
                ].join(' ')}
              >
                <span aria-hidden="true" className="text-[#111111]">
                  ■
                </span>
                <span>클래스 0</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClearAddedPoints}
              disabled={addedPoints.length === 0}
              className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 text-[14px] font-medium text-[var(--p-ink)] hover:bg-[#e9edf7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              추가 점 지우기 ({addedPoints.length}/{MAX_ADDED_POINTS})
            </button>
          </div>

          <div className="mx-auto w-full max-w-[460px] overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff]">
            <canvas
              ref={canvasRef}
              role="img"
              onPointerDown={handleCanvasPointerDown}
              aria-label={`${dataset.title} ${MODEL_LABELS[params.model]} 결정 경계 캔버스. 현재 훈련 정확도 ${formatPercent(
                evaluation.accuracy,
              )}. 클릭하여 클래스 ${brushLabel} 점을 추가할 수 있습니다.`}
              className="touch-canvas block aspect-square w-full cursor-crosshair"
            />
          </div>

          <p className="text-[13px] text-[var(--p-muted)] break-words">
            캔버스를 누르거나 아래 좌표 입력으로 새 점을 추가하면(최대{' '}
            {MAX_ADDED_POINTS}개) 결정 경계가 즉시 재계산됩니다. 파란 영역(#dbe5ff)은
            클래스 1 예측, 회색 영역(#f4f4f4)은 클래스 0 예측입니다.
          </p>

          {/* Keyboard-accessible coordinate form */}
          <form
            onSubmit={handleKeyboardAddPoint}
            aria-label="키보드로 데이터 점 추가"
            className="grid grid-cols-1 gap-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 sm:grid-cols-3 sm:items-end"
          >
            <label className="flex flex-col gap-1 text-[13px] font-medium text-[var(--p-ink)]">
              <span>x₁ 좌표 (0~1)</span>
              <input
                type="number"
                aria-label="x1 좌표"
                min={0}
                max={1}
                step={0.05}
                value={inputX}
                onChange={(event) => setInputX(event.target.value)}
                className="tabular-nums min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-medium text-[var(--p-ink)]">
              <span>x₂ 좌표 (0~1)</span>
              <input
                type="number"
                aria-label="x2 좌표"
                min={0}
                max={1}
                step={0.05}
                value={inputY}
                onChange={(event) => setInputY(event.target.value)}
                className="tabular-nums min-h-[44px] w-full rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 text-[14px] text-[var(--p-ink)]"
              />
            </label>
            <button
              type="submit"
              disabled={!canAddMore}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              점 추가
            </button>
          </form>

          {statusMessage && (
            <p
              role="status"
              aria-live="polite"
              className="text-[13px] font-medium text-[var(--p-accent)]"
            >
              {statusMessage}
            </p>
          )}
        </article>

        {/* Right column: Accuracy KPI + Model Detail Card */}
        <div className="space-y-4 lg:col-span-5">
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
            <h2 className={headingClass}>훈련 정확도 · 혼동 요약</h2>
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-[var(--r-sm)] border border-[#1a4be0] bg-[#e9edf7] px-4 py-3">
              <span className="text-[14px] font-medium text-[#111111]">
                훈련 정확도
              </span>
              <div className="text-right">
                <span className="tabular-nums text-2xl font-medium text-[#1a4be0]">
                  {formatPercent(evaluation.accuracy)}
                </span>
                <span className="tabular-nums ml-2 text-[13px] text-[#595959]">
                  ({evaluation.correct}/{evaluation.total})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-2.5">
                <span className="block text-[13px] text-[var(--p-muted)]">
                  TP (진양성)
                </span>
                <span className="tabular-nums text-[19px] font-medium text-[#1a4be0]">
                  {evaluation.confusion.tp}
                </span>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-2.5">
                <span className="block text-[13px] text-[var(--p-muted)]">
                  FN (위음성)
                </span>
                <span className="tabular-nums text-[19px] font-medium text-[var(--p-ink)]">
                  {evaluation.confusion.fn}
                </span>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-2.5">
                <span className="block text-[13px] text-[var(--p-muted)]">
                  FP (위양성)
                </span>
                <span className="tabular-nums text-[19px] font-medium text-[var(--p-ink)]">
                  {evaluation.confusion.fp}
                </span>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-2.5">
                <span className="block text-[13px] text-[var(--p-muted)]">
                  TN (진음성)
                </span>
                <span className="tabular-nums text-[19px] font-medium text-[var(--p-ink)]">
                  {evaluation.confusion.tn}
                </span>
              </div>
            </div>
            <p className="text-[13px] text-[var(--p-muted)] break-words">
              축 설명: x₁ = {dataset.xLabel}, x₂ = {dataset.yLabel}
            </p>
          </article>

          {/* Model Detail Card */}
          <article className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-bg)] p-4">
            <h2 className={headingClass}>{MODEL_LABELS[params.model]} 원리</h2>

            {params.model === 'knn' && (
              <div className="space-y-2">
                <p className={bodyClass}>
                  새 위치 (x₁, x₂)에서 유클리드 거리가 가장 가까운{' '}
                  <strong className="tabular-nums font-medium text-[var(--p-ink)]">
                    {params.k}개 이웃
                  </strong>
                  의 클래스를 모아 다수결로 예측합니다. 홀수 k를 쓰면 동률
                  발생을 줄일 수 있습니다.
                </p>
                <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 text-[14px] text-[var(--p-ink)]">
                  {params.k === 1
                    ? 'k = 1: 모든 훈련 점을 정확히 외워 훈련 정확도는 높지만, 잡음 점 하나에도 섬 모양 경계가 생기는 과적합에 취약합니다.'
                    : params.k <= 5
                      ? `k = ${params.k}: 국소 패턴을 반영하면서도 단일 잡음의 영향을 일부 완화하는 균형 구간입니다.`
                      : `k = ${params.k}: 넓은 영역을 평균화해 경계가 매우 부드러워지지만, 세밀한 곡선 경계는 놓칠 수 있습니다(과소적합 주의).`}
                </div>
              </div>
            )}

            {params.model === 'tree' && treeStats !== null && (
              <div className="space-y-2.5">
                <p className={bodyClass}>
                  가중{' '}
                  <strong className="font-medium text-[var(--p-ink)]">
                    지니 불순도
                  </strong>
                  (<code className="font-mono text-[14px]">1 − p₀² − p₁²</code>
                  )가 가장 크게 줄어드는 축 평행 기준값으로 데이터를 반복
                  분할합니다.
                </p>
                <div className="flex flex-wrap gap-2 text-[13px]">
                  <span className="tabular-nums rounded-[var(--r-sm)] bg-[#e9edf7] px-2.5 py-1 font-medium text-[#111111]">
                    실제 깊이 {treeStats.actualDepth} / 최대 {params.maxDepth}
                  </span>
                  <span className="tabular-nums rounded-[var(--r-sm)] bg-[#f4f4f4] px-2.5 py-1 font-medium text-[#111111]">
                    분할 {treeStats.splits}회 · 리프 {treeStats.leaves}개
                  </span>
                </div>
                <div className="max-h-[260px] overflow-x-auto overflow-y-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3">
                  <ul className="space-y-1 font-mono text-[13px] leading-snug text-[var(--p-ink)]">
                    {treeRules.map((line, idx) => (
                      <li key={`${idx}-${line}`} className="whitespace-pre">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {params.model === 'logistic' && trainedLogistic !== null && (
              <div className="space-y-2.5">
                <p className={bodyClass}>
                  선형 결합{' '}
                  <code className="font-mono text-[14px]">
                    z = w₁x₁ + w₂x₂ + b
                  </code>
                  를 시그모이드 함수{' '}
                  <code className="font-mono text-[14px]">
                    σ(z) = 1 / (1 + e⁻ᶻ)
                  </code>
                  에 통과시켜 클래스 1 확률(0~1)을 예측합니다. 결정 경계(p =
                  0.5)는 항상 직선(z = 0)입니다.
                </p>
                <dl className="space-y-1.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-surface)] p-3 text-[14px]">
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-[var(--p-muted)]">결정 경계 (z = 0)</dt>
                    <dd className="tabular-nums font-mono text-[var(--p-ink)]">
                      {trainedLogistic.w1.toFixed(2)}x₁{' '}
                      {formatSigned(trainedLogistic.w2)}x₂{' '}
                      {formatSigned(trainedLogistic.bias)} = 0
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-[var(--p-muted)]">
                      교차 엔트로피 손실
                    </dt>
                    <dd className="tabular-nums font-mono text-[var(--p-accent)]">
                      {trainedLogistic.finalLoss.toFixed(4)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-[var(--p-muted)]">점선 등확률선</dt>
                    <dd className="tabular-nums font-mono text-[var(--p-ink)]">
                      p = 0.25 · p = 0.75
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </article>
        </div>
      </div>

      {/* Collapsible sibling classifiers overview */}
      <details className="rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-[15px] font-medium text-[var(--p-ink)]">
          <span>
            다른 대표 분류 알고리즘 함께 보기 (나이브 베이즈 · SVM · 랜덤
            포레스트)
          </span>
          <span className="shrink-0 text-[13px] text-[var(--p-accent)]">
            펼치기 / 접기
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--p-line)] p-4 md:grid-cols-3">
          {SIBLING_CLASSIFIERS.map((clf) => (
            <div
              key={clf.id}
              className="space-y-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[var(--p-bg)] p-3.5"
            >
              <h3 className="text-[16px] font-medium text-[var(--p-ink)]">
                {clf.name}
              </h3>
              <p className={bodyClass}>{clf.coreIdea}</p>
              <p className="text-[13px] text-[var(--p-ink)]">
                <strong>경계 형태:</strong> {clf.boundaryShape}
              </p>
              <p className="text-[13px] text-[var(--p-muted)]">
                <strong>특징:</strong> {clf.strength}
              </p>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
