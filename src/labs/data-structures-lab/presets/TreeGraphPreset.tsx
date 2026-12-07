import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  DEFAULT_BST_VALUES,
  DEFAULT_HEAP_VALUES,
  GRAPH_NODES,
  GRAPH_NODE_COUNT,
  LAB_TITLE,
  MAX_BST_NODES,
  TREE_GRAPH_PRESET_LABEL,
  buildAdjacencyList,
  buildAdjacencyMatrix,
  buildBst,
  buildMinHeap,
  computeGraphStats,
  edgeKeyUndirected,
  extractMinFromHeap,
  getSampleGraphEdges,
  insertBstValue,
  layoutBinaryTree,
  normalizeEdges,
  parseTreeGraphParams,
  toggleOrCycleEdge,
  traceBstSearch,
  traceKruskal,
  tracePrim,
  traceTreeTraversal,
  type BinaryTreeLayout,
  type GraphEdge,
  type GraphSampleId,
  type MstAlgorithm,
  type MstStep,
  type TraversalOrder,
  type TreeGraphParams,
  type TreeGraphView,
} from '../engine';

type TreeSubMode = 'traversal' | 'bst' | 'heap';

interface ScopedTreeGraphState {
  scopeKey: string;
  resetSignal: number;
  propSeed: number;
  params: TreeGraphParams;
  sampleId: GraphSampleId;
  edges: GraphEdge[];
  toggleOnlyClick: boolean;
  treeSubMode: TreeSubMode;
  bstValues: number[];
  bstInput: string;
  bstNotice: string;
  bstTarget: number;
  bstTargetInput: string;
  heapValues: number[];
  heapInput: string;
  heapNotice: string;
  selectedHeapIdx: number;
  primStart: number;
}

const VIEW_OPTIONS: readonly { id: TreeGraphView; label: string }[] = [
  { id: 'adjacency-sync', label: '인접행렬 ↔ 리스트' },
  { id: 'tree-traversal', label: '트리 순회 · BST · 힙' },
  { id: 'mst', label: '최소 신장 트리 (MST)' },
];

const SAMPLE_OPTIONS: readonly { id: GraphSampleId; label: string }[] = [
  { id: 'connected', label: '연결 그래프' },
  { id: 'sparse-tree', label: '희소 트리' },
  { id: 'disconnected', label: '비연결 그래프' },
];

const TRAVERSAL_OPTIONS: readonly { id: TraversalOrder; label: string }[] = [
  { id: 'preorder', label: '전위 (Pre)' },
  { id: 'inorder', label: '중위 (In)' },
  { id: 'postorder', label: '후위 (Post)' },
  { id: 'levelorder', label: '레벨 (Level)' },
];

const TREE_SUBMODE_OPTIONS: readonly { id: TreeSubMode; label: string }[] = [
  { id: 'traversal', label: '트리 순회' },
  { id: 'bst', label: 'BST 탐색·삽입' },
  { id: 'heap', label: '최소 힙 배열 매핑' },
];

const MST_ALGO_OPTIONS: readonly { id: MstAlgorithm; label: string }[] = [
  { id: 'kruskal', label: 'Kruskal' },
  { id: 'prim', label: 'Prim' },
];

function createInitialScopedState(
  scopeKey: string,
  resetSignal: number,
  seed: number,
  rawInitial: unknown,
): ScopedTreeGraphState {
  const params = parseTreeGraphParams(rawInitial);
  return {
    scopeKey,
    resetSignal,
    propSeed: seed,
    params,
    sampleId: 'connected',
    edges: getSampleGraphEdges('connected'),
    toggleOnlyClick: false,
    treeSubMode: 'traversal',
    bstValues: [...DEFAULT_BST_VALUES],
    bstInput: '35',
    bstNotice: '중복되지 않은 정수를 최대 11개까지 삽입할 수 있습니다.',
    bstTarget: 40,
    bstTargetInput: '40',
    heapValues: [...DEFAULT_HEAP_VALUES],
    heapInput: '10',
    heapNotice: '모든 노드에서 heap[parent] <= heap[child] 규칙을 유지합니다.',
    selectedHeapIdx: 1,
    primStart: 0,
  };
}

function toRecord(params: TreeGraphParams): Record<string, unknown> {
  return {
    view: params.view,
    directed: params.directed,
    weighted: params.weighted,
    traversal: params.traversal,
    mstAlgo: params.mstAlgo,
  };
}

function pillBtn(active: boolean): string {
  return active
    ? 'min-h-[44px] rounded-[8px] border border-[#1a4be0] bg-[#1a4be0] px-3.5 py-2 text-sm font-medium text-[#ffffff] transition-colors'
    : 'min-h-[44px] rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#e9edf7]';
}

function secondaryBtn(primary = false): string {
  return primary
    ? 'min-h-[44px] rounded-[8px] border border-[#111111] bg-[#111111] px-4 py-2 text-sm font-medium text-[#ffffff] transition-colors hover:bg-[#1a4be0] hover:border-[#1a4be0]'
    : 'min-h-[44px] rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 py-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#e9edf7]';
}

function getViewLabel(view: TreeGraphView): string {
  return VIEW_OPTIONS.find((v) => v.id === view)?.label ?? '인접행렬 ↔ 리스트';
}

function getTraversalLabel(order: TraversalOrder): string {
  return TRAVERSAL_OPTIONS.find((t) => t.id === order)?.label ?? '중위 (In)';
}

function computeEdgeGeometry(
  u: number,
  v: number,
  curved: boolean,
  shortenEnd: number,
) {
  const a = GRAPH_NODES[u];
  const b = GRAPH_NODES[v];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const startR = 22;
  const x1 = a.x + ux * startR;
  const y1 = a.y + uy * startR;
  const x2 = b.x - ux * (startR + shortenEnd);
  const y2 = b.y - uy * (startR + shortenEnd);

  if (curved) {
    const offset = 24;
    const cx = (a.x + b.x) / 2 + nx * offset;
    const cy = (a.y + b.y) / 2 + ny * offset;
    const lx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
    const ly = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
    return {
      path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      lx,
      ly,
    };
  }

  // Slight deterministic label shift along edge for long diagonals
  const t = dist > 230 ? 0.38 : 0.5;
  const lx = a.x + dx * t;
  const ly = a.y + dy * t;
  return {
    path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    lx,
    ly,
  };
}

function GraphSvg({
  edges,
  directed,
  weighted,
  mstStep,
  ariaLabel,
}: {
  edges: readonly GraphEdge[];
  directed: boolean;
  weighted: boolean;
  mstStep?: MstStep;
  ariaLabel: string;
}) {
  const directedSet = useMemo(() => {
    const set = new Set<string>();
    for (const e of edges) {
      set.add(`${e.u}:${e.v}`);
    }
    return set;
  }, [edges]);

  const acceptedKeys = useMemo(() => {
    const set = new Set<string>();
    if (mstStep) {
      for (const e of mstStep.acceptedEdges) {
        set.add(edgeKeyUndirected(e.u, e.v));
      }
    }
    return set;
  }, [mstStep]);

  const rejectedKeys = useMemo(() => {
    const set = new Set<string>();
    if (mstStep) {
      for (const e of mstStep.rejectedEdges) {
        set.add(edgeKeyUndirected(e.u, e.v));
      }
    }
    return set;
  }, [mstStep]);

  const candidateKey = mstStep?.candidateEdge
    ? edgeKeyUndirected(mstStep.candidateEdge.u, mstStep.candidateEdge.v)
    : null;

  const visitedSet = useMemo(
    () => new Set<number>(mstStep ? mstStep.visitedNodes : []),
    [mstStep],
  );

  return (
    <div className="overflow-x-auto rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-2">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox="0 0 462 272"
        className="mx-auto block h-auto w-full min-w-[320px] max-w-[520px]"
      >
        {directed && (
          <defs>
            <marker
              id="ds-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="#1a4be0" />
            </marker>
          </defs>
        )}

        {edges.map((edge) => {
          const bidirectional = directed && directedSet.has(`${edge.v}:${edge.u}`);
          const geom = computeEdgeGeometry(
            edge.u,
            edge.v,
            bidirectional,
            directed ? 6 : 0,
          );
          const uKey = edgeKeyUndirected(edge.u, edge.v);
          const isCandidate = candidateKey === uKey;
          const isAccepted = acceptedKeys.has(uKey);
          const isRejected = rejectedKeys.has(uKey);

          let stroke = 'rgba(17,17,17,0.35)';
          let strokeWidth = 2;
          let dash: string | undefined;

          if (mstStep) {
            if (isCandidate && mstStep.decision === 'reject-cycle') {
              stroke = '#111111';
              strokeWidth = 3.5;
              dash = '6 4';
            } else if (isCandidate) {
              stroke = '#111111';
              strokeWidth = 4.5;
            } else if (isAccepted) {
              stroke = '#1a4be0';
              strokeWidth = 4;
            } else if (isRejected) {
              stroke = 'rgba(17,17,17,0.34)';
              strokeWidth = 2;
              dash = '5 4';
            } else {
              stroke = 'rgba(17,17,17,0.18)';
              strokeWidth = 1.75;
            }
          } else {
            stroke = directed ? '#1a4be0' : 'rgba(17,17,17,0.42)';
            strokeWidth = 2.25;
          }

          return (
            <g key={`${edge.u}-${edge.v}`}>
              {isCandidate && mstStep?.decision === 'accept' && (
                <path
                  d={geom.path}
                  fill="none"
                  stroke="#dbe5ff"
                  strokeWidth={9}
                  strokeLinecap="round"
                />
              )}
              <path
                d={geom.path}
                fill="none"
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
                strokeLinecap="round"
                markerEnd={directed ? 'url(#ds-arrow)' : undefined}
              />
              {weighted && (
                <g>
                  <circle
                    cx={geom.lx}
                    cy={geom.ly}
                    r={11.5}
                    fill={
                      isCandidate
                        ? '#111111'
                        : isAccepted
                          ? '#1a4be0'
                          : '#ffffff'
                    }
                    stroke={
                      isAccepted || isCandidate
                        ? '#1a4be0'
                        : 'rgba(17,17,17,0.28)'
                    }
                    strokeWidth={1.25}
                  />
                  <text
                    x={geom.lx}
                    y={geom.ly + 0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={isCandidate || isAccepted ? '#ffffff' : '#111111'}
                    fontSize={13}
                    fontWeight={600}
                  >
                    {edge.weight}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {GRAPH_NODES.map((node) => {
          const isVisited = visitedSet.has(node.index);
          const isCandidateEndpoint =
            mstStep?.candidateEdge !== null &&
            mstStep?.candidateEdge !== undefined &&
            (mstStep.candidateEdge.u === node.index ||
              mstStep.candidateEdge.v === node.index);

          const fill = isCandidateEndpoint
            ? '#1a4be0'
            : isVisited
              ? '#dbe5ff'
              : '#ffffff';
          const stroke = isCandidateEndpoint
            ? '#111111'
            : isVisited
              ? '#1a4be0'
              : '#111111';
          const textColor = isCandidateEndpoint ? '#ffffff' : '#111111';

          return (
            <g key={node.index}>
              <circle
                cx={node.x}
                cy={node.y}
                r={21}
                fill={fill}
                stroke={stroke}
                strokeWidth={isVisited || isCandidateEndpoint ? 2.5 : 2}
              />
              <text
                x={node.x}
                y={node.y + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                fontSize={15}
                fontWeight={600}
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function BinaryTreeSvg({
  layout,
  activeId,
  highlightedValues,
  showIndexBadge = false,
  selectedIndex = null,
  ariaLabel,
}: {
  layout: BinaryTreeLayout;
  activeId: string | null;
  highlightedValues: ReadonlySet<number>;
  showIndexBadge?: boolean;
  selectedIndex?: number | null;
  ariaLabel: string;
}) {
  return (
    <div className="overflow-x-auto rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-2">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        style={{ minWidth: `${Math.min(layout.width, 640)}px` }}
        className="mx-auto block h-auto w-full max-w-[680px]"
      >
        {layout.edges.map((edge) => {
          const targetNode = layout.nodes.find((n) => n.id === edge.toId);
          const parentNode = layout.nodes.find((n) => n.id === edge.fromId);
          const onPath =
            targetNode !== undefined &&
            parentNode !== undefined &&
            highlightedValues.has(targetNode.value) &&
            highlightedValues.has(parentNode.value);
          return (
            <line
              key={`${edge.fromId}-${edge.toId}`}
              x1={edge.x1}
              y1={edge.y1}
              x2={edge.x2}
              y2={edge.y2}
              stroke={onPath ? '#1a4be0' : 'rgba(17,17,17,0.28)'}
              strokeWidth={onPath ? 3 : 1.75}
            />
          );
        })}

        {layout.nodes.map((node) => {
          const isActive =
            node.id === activeId ||
            (selectedIndex !== null && node.index === selectedIndex);
          const isVisited = highlightedValues.has(node.value);
          const fill = isActive
            ? '#1a4be0'
            : isVisited
              ? '#dbe5ff'
              : '#ffffff';
          const stroke = isActive
            ? '#111111'
            : isVisited
              ? '#1a4be0'
              : '#111111';
          const textFill = isActive ? '#ffffff' : '#111111';

          return (
            <g key={node.id}>
              <circle
                cx={node.x}
                cy={node.y}
                r={20}
                fill={fill}
                stroke={stroke}
                strokeWidth={isActive || isVisited ? 2.5 : 1.75}
              />
              <text
                x={node.x}
                y={node.y + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textFill}
                fontSize={13}
                fontWeight={600}
              >
                {node.value}
              </text>
              {showIndexBadge && node.index !== undefined && (
                <text
                  x={node.x}
                  y={node.y - 25}
                  textAnchor="middle"
                  fill="#595959"
                  fontSize={13}
                  fontWeight={500}
                >
                  [{node.index}]
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function TreeGraphPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `${resetSignal}:${seed}`;

  const [state, setState] = useState<ScopedTreeGraphState>(() =>
    createInitialScopedState(currentScopeKey, resetSignal, seed, initialParams),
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
    setState((prev) => {
      if (prev.resetSignal !== resetSignal) {
        return createInitialScopedState(
          currentScopeKey,
          resetSignal,
          seed,
          nextInitial,
        );
      }
      if (prev.propSeed !== seed) {
        return {
          ...prev,
          scopeKey: currentScopeKey,
          propSeed: seed,
        };
      }
      return prev;
    });
  }, [currentScopeKey, resetSignal, seed]);

  const { params } = state;
  const isStateSynced = state.scopeKey === currentScopeKey;

  const cleanEdges = useMemo(
    () => normalizeEdges(state.edges, GRAPH_NODE_COUNT, params.directed),
    [state.edges, params.directed],
  );
  const matrix = useMemo(
    () =>
      buildAdjacencyMatrix(
        GRAPH_NODE_COUNT,
        cleanEdges,
        params.directed,
        params.weighted,
      ),
    [cleanEdges, params.directed, params.weighted],
  );
  const adjList = useMemo(
    () => buildAdjacencyList(GRAPH_NODE_COUNT, cleanEdges, params.directed),
    [cleanEdges, params.directed],
  );
  const graphStats = useMemo(
    () => computeGraphStats(GRAPH_NODE_COUNT, cleanEdges, params.directed),
    [cleanEdges, params.directed],
  );

  const bstRoot = useMemo(() => buildBst(state.bstValues), [state.bstValues]);
  const bstLayout = useMemo(() => layoutBinaryTree(bstRoot), [bstRoot]);
  const traversalSteps = useMemo(
    () => traceTreeTraversal(bstRoot, params.traversal),
    [bstRoot, params.traversal],
  );
  const bstSearchSteps = useMemo(
    () => traceBstSearch(bstRoot, state.bstTarget),
    [bstRoot, state.bstTarget],
  );
  const minHeap = useMemo(
    () => buildMinHeap(state.heapValues),
    [state.heapValues],
  );

  const mstEdges = useMemo(
    () => normalizeEdges(state.edges, GRAPH_NODE_COUNT, false),
    [state.edges],
  );
  const mstTrace = useMemo(
    () =>
      params.mstAlgo === 'kruskal'
        ? traceKruskal(GRAPH_NODE_COUNT, mstEdges)
        : tracePrim(GRAPH_NODE_COUNT, mstEdges, state.primStart),
    [params.mstAlgo, mstEdges, state.primStart],
  );

  const isPlaybackActive =
    params.view === 'mst' ||
    (params.view === 'tree-traversal' && state.treeSubMode !== 'heap');

  const totalSteps =
    params.view === 'mst'
      ? mstTrace.steps.length
      : params.view === 'tree-traversal' && state.treeSubMode === 'traversal'
        ? traversalSteps.length
        : params.view === 'tree-traversal' && state.treeSubMode === 'bst'
          ? bstSearchSteps.length
          : 0;

  const player = useStepPlayer(totalSteps, 650);
  const resetPlayer = player.reset;

  const mstEdgeSig = mstEdges
    .map((e) => `${e.u}-${e.v}:${e.weight}`)
    .join(',');
  const bstSig = state.bstValues.join(',');
  const playbackInputKey = `${currentScopeKey}:${params.view}:${state.treeSubMode}:${params.traversal}:${params.mstAlgo}:${state.primStart}:${state.bstTarget}:${bstSig}:${mstEdgeSig}`;

  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const activeTraversalStep =
    traversalSteps[Math.min(player.currentStep, traversalSteps.length - 1)];
  const activeSearchStep =
    bstSearchSteps[Math.min(player.currentStep, bstSearchSteps.length - 1)];
  const activeMstStep =
    mstTrace.steps[Math.min(player.currentStep, mstTrace.steps.length - 1)];

  const stepLabel = useMemo(() => {
    if (params.view === 'mst') {
      return `${player.currentStep + 1}/${mstTrace.steps.length} · ${activeMstStep.label}`;
    }
    if (params.view === 'tree-traversal' && state.treeSubMode === 'traversal') {
      return `${player.currentStep + 1}/${traversalSteps.length} · ${activeTraversalStep.label}`;
    }
    if (params.view === 'tree-traversal' && state.treeSubMode === 'bst') {
      return `${player.currentStep + 1}/${bstSearchSteps.length} · ${activeSearchStep.label}`;
    }
    return undefined;
  }, [
    params.view,
    state.treeSubMode,
    player.currentStep,
    mstTrace.steps.length,
    activeMstStep.label,
    traversalSteps.length,
    activeTraversalStep.label,
    bstSearchSteps.length,
    activeSearchStep.label,
  ]);

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel,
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
      stepLabel,
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  // Playback wiring (re-emits on resetSignal even when step 0 unchanged)
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(
      isPlaybackActive ? stepPlayback : null,
    );
  }, [
    isPlaybackActive,
    stepPlayback,
    currentScopeKey,
    resetSignal,
    isStateSynced,
  ]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  // Params sync decoupled from playback ticks
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), seed);
  }, [state.params, state.scopeKey, currentScopeKey, isStateSynced, seed]);

  // Summary sync (unique labels in params & metrics, reproduceUrl: '')
  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    const summaryParams: { label: string; value: string }[] = [
      { label: '보기 모드', value: getViewLabel(params.view) },
      { label: '방향성', value: params.directed ? '방향 그래프' : '무방향 그래프' },
      { label: '가중치', value: params.weighted ? '가중치 그래프' : '비가중치' },
    ];
    if (params.view === 'tree-traversal') {
      summaryParams.push({
        label: '순회 방식',
        value: getTraversalLabel(params.traversal),
      });
    } else if (params.view === 'mst') {
      summaryParams.push({
        label: 'MST 알고리즘',
        value: params.mstAlgo === 'kruskal' ? 'Kruskal' : 'Prim',
      });
    }

    let metrics: { label: string; value: string }[] = [];
    let observationNote = '';

    if (params.view === 'adjacency-sync') {
      metrics = [
        {
          label: '정점 / 간선 수',
          value: `V = ${graphStats.vertexCount}, E = ${graphStats.edgeCount}`,
        },
        {
          label: '행렬 저장 공간 (V²)',
          value: `${graphStats.matrixCells}칸`,
        },
        {
          label: params.directed ? '리스트 공간 (V+E)' : '리스트 공간 (V+2E)',
          value: `${graphStats.listEntries}칸`,
        },
        {
          label: '연결성',
          value: graphStats.isTree
            ? '트리 (연결·비순환)'
            : graphStats.isConnected
              ? '연결 (1개 요소)'
              : `비연결 (${graphStats.componentCount}개 요소)`,
        },
      ];
      observationNote = `정점 ${graphStats.vertexCount}개, 간선 ${graphStats.edgeCount}개 그래프에서 인접 행렬은 항상 ${graphStats.matrixCells}칸, 인접 리스트는 ${graphStats.listEntries}칸을 사용합니다.`;
    } else if (params.view === 'tree-traversal') {
      if (state.treeSubMode === 'traversal') {
        const finalStep = traversalSteps[traversalSteps.length - 1];
        metrics = [
          { label: '노드 수', value: `${state.bstValues.length}개` },
          {
            label: '진행 단계',
            value: `${player.currentStep + 1} / ${traversalSteps.length}`,
          },
          { label: '방문 결과', value: finalStep.visited.join(' → ') || '없음' },
        ];
        observationNote = activeTraversalStep.detail;
      } else if (state.treeSubMode === 'bst') {
        const finalSearch = bstSearchSteps[bstSearchSteps.length - 1];
        metrics = [
          { label: '탐색 목표', value: String(state.bstTarget) },
          { label: '비교 횟수', value: `${activeSearchStep.comparisons}회` },
          {
            label: '최종 결과',
            value: finalSearch.found ? '발견' : '미발견',
          },
        ];
        observationNote = activeSearchStep.detail;
      } else {
        metrics = [
          { label: '힙 크기', value: `${minHeap.heap.length}개` },
          {
            label: '최솟값 (heap[0])',
            value: minHeap.heap.length > 0 ? String(minHeap.heap[0]) : '없음',
          },
          { label: '배열 표현', value: `[${minHeap.heap.join(', ')}]` },
        ];
        observationNote = state.heapNotice;
      }
    } else {
      metrics = [
        {
          label: '진행 단계',
          value: `${player.currentStep + 1} / ${mstTrace.steps.length}`,
        },
        {
          label: '채택 간선 (현재 / 최종)',
          value: `${activeMstStep.acceptedEdges.length} / ${mstTrace.acceptedEdges.length}개`,
        },
        {
          label: '총 가중치 (현재 / 최종)',
          value: `${activeMstStep.totalWeight} / ${mstTrace.totalWeight}`,
        },
        {
          label: '그래프 유형',
          value: mstTrace.isConnected
            ? '연결 · 단일 MST'
            : `비연결 · 숲 (${mstTrace.componentCount}개 요소)`,
        },
      ];
      observationNote = activeMstStep.detail;
    }

    const summary: LabExperimentSummary = {
      labTitle: LAB_TITLE,
      presetLabel: TREE_GRAPH_PRESET_LABEL,
      seed,
      params: summaryParams,
      metrics,
      observationNote,
      reproduceUrl: '',
    };
    callbacksRef.current.onSummaryChange(summary);
  }, [
    isStateSynced,
    currentScopeKey,
    resetSignal,
    seed,
    params,
    graphStats,
    state.treeSubMode,
    state.bstValues.length,
    state.bstTarget,
    state.heapNotice,
    minHeap.heap,
    player.currentStep,
    traversalSteps,
    activeTraversalStep,
    bstSearchSteps,
    activeSearchStep,
    mstTrace,
    activeMstStep,
  ]);

  const updateParams = useCallback(
    (updater: (prev: TreeGraphParams) => TreeGraphParams) => {
      setState((prev) => ({ ...prev, params: updater(prev.params) }));
    },
    [],
  );

  const applySampleGraph = useCallback((sampleId: GraphSampleId) => {
    setState((prev) => ({
      ...prev,
      sampleId,
      edges: getSampleGraphEdges(sampleId),
    }));
  }, []);

  const headingSize = presentationMode ? 'text-xl' : 'text-lg';
  const safeSelectedHeapIdx =
    minHeap.nodes.length === 0
      ? null
      : Math.min(state.selectedHeapIdx, minHeap.nodes.length - 1);
  const selectedHeapNode =
    safeSelectedHeapIdx !== null ? minHeap.nodes[safeSelectedHeapIdx] : null;

  const traversalVisitedSet = useMemo(
    () => new Set<number>(activeTraversalStep.visited),
    [activeTraversalStep.visited],
  );
  const searchPathSet = useMemo(
    () => new Set<number>(activeSearchStep.path),
    [activeSearchStep.path],
  );
  const heapEmptySet = useMemo(() => new Set<number>(), []);

  return (
    <section
      data-lab-id="data-structures-lab"
      data-preset-id="tree-graph"
      className="flex flex-col gap-5 text-[#111111]"
    >
      {/* Top Sub-view Switcher */}
      <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[#595959]">
              비선형 자료구조 보기
            </span>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="비선형 자료구조 보기 선택"
            >
              {VIEW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={params.view === opt.id}
                  className={pillBtn(params.view === opt.id)}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, view: opt.id }))
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {params.view === 'adjacency-sync' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                aria-pressed={params.directed}
                className={pillBtn(params.directed)}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, directed: !prev.directed }))
                }
              >
                {params.directed ? '방향 그래프 (Directed)' : '무방향 그래프 (Undirected)'}
              </button>
              <button
                type="button"
                aria-pressed={params.weighted}
                className={pillBtn(params.weighted)}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, weighted: !prev.weighted }))
                }
              >
                {params.weighted ? '가중치 표시 ON' : '비가중치 (0/1)'}
              </button>
              {params.weighted && (
                <button
                  type="button"
                  aria-pressed={state.toggleOnlyClick}
                  className={secondaryBtn(false)}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      toggleOnlyClick: !prev.toggleOnlyClick,
                    }))
                  }
                >
                  셀 클릭: {state.toggleOnlyClick ? '즉시 추가/삭제' : '가중치 순환(1–9)'}
                </button>
              )}
              <span className="mx-1 hidden h-6 w-px bg-[rgba(17,17,17,0.12)] sm:inline-block" />
              {SAMPLE_OPTIONS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  aria-pressed={state.sampleId === sample.id}
                  className={secondaryBtn(false)}
                  onClick={() => applySampleGraph(sample.id)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}

          {params.view === 'tree-traversal' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {TREE_SUBMODE_OPTIONS.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  aria-pressed={state.treeSubMode === sub.id}
                  className={pillBtn(state.treeSubMode === sub.id)}
                  onClick={() =>
                    setState((prev) => ({ ...prev, treeSubMode: sub.id }))
                  }
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {params.view === 'mst' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {MST_ALGO_OPTIONS.map((algo) => (
                <button
                  key={algo.id}
                  type="button"
                  aria-pressed={params.mstAlgo === algo.id}
                  className={pillBtn(params.mstAlgo === algo.id)}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, mstAlgo: algo.id }))
                  }
                >
                  {algo.label}
                </button>
              ))}
              {params.mstAlgo === 'prim' && (
                <label className="inline-flex items-center gap-2 text-sm font-medium text-[#111111]">
                  <span>시작 정점</span>
                  <select
                    aria-label="Prim 시작 정점"
                    value={state.primStart}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        primStart: Number(e.target.value),
                      }))
                    }
                    className="min-h-[44px] rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-1.5 text-sm font-semibold text-[#111111]"
                  >
                    {GRAPH_NODES.map((n) => (
                      <option key={n.index} value={n.index}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span className="mx-1 hidden h-6 w-px bg-[rgba(17,17,17,0.12)] sm:inline-block" />
              {SAMPLE_OPTIONS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  aria-pressed={state.sampleId === sample.id}
                  className={secondaryBtn(false)}
                  onClick={() => applySampleGraph(sample.id)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SUB-VIEW 1: ADJACENCY MATRIX <-> LIST SYNC */}
      {params.view === 'adjacency-sync' && (
        <div className="flex flex-col gap-4">
          {/* Stats strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">정점 · 간선</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                V={graphStats.vertexCount} · E={graphStats.edgeCount}
              </div>
            </div>
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">인접 행렬 (V²)</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {graphStats.matrixCells}칸
              </div>
            </div>
            <div className="rounded-[12px] border border-[#1a4be0] bg-[#e9edf7] p-3">
              <div className="text-[13px] text-[#595959]">
                인접 리스트 ({params.directed ? 'V + E' : 'V + 2E'})
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1a4be0]">
                {graphStats.listEntries}칸
              </div>
            </div>
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">구조 판정</div>
              <div className="mt-1 text-base font-semibold text-[#111111]">
                {graphStats.isTree
                  ? '트리 (E = V-1)'
                  : graphStats.isConnected
                    ? '연결 그래프'
                    : `비연결 (${graphStats.componentCount}개 요소)`}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Graph SVG */}
            <div className="flex min-w-0 flex-col gap-2 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
              <h3 className={`${headingSize} font-medium text-[#111111]`}>
                6-정점 그래프 (A–F)
              </h3>
              <GraphSvg
                edges={cleanEdges}
                directed={params.directed}
                weighted={params.weighted}
                ariaLabel={`6개 정점 ${params.directed ? '방향' : '무방향'} ${params.weighted ? '가중치' : '비가중치'} 그래프, 간선 ${cleanEdges.length}개`}
              />
              <p className="text-sm text-[#595959]">
                인접 행렬 칸을 클릭하면 간선이 추가(기본 가중치 3)·순환(1–9)·삭제되며
                그래프와 인접 리스트가 실시간으로 동기화됩니다.
                {!params.directed && ' 무방향 모드에서는 대칭 칸 (u, v)와 (v, u)가 함께 바뀝니다.'}
              </p>
            </div>

            {/* Interactive Adjacency Matrix */}
            <div className="flex min-w-0 flex-col gap-2 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  인접 행렬 (클릭해 편집)
                </h3>
                <span className="text-[13px] text-[#595959]">
                  {params.directed ? '행 → 열 (비대칭)' : '대칭 행렬 (M[u][v]=M[v][u])'}
                </span>
              </div>
              <div className="overflow-x-auto pb-1">
                <table
                  aria-label="인접 행렬 편집 표"
                  className="mx-auto border-separate border-spacing-1 text-center font-mono text-sm tabular-nums"
                >
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="h-10 w-10 text-[13px] font-semibold text-[#595959]"
                      >
                        u\v
                      </th>
                      {GRAPH_NODES.map((col) => (
                        <th
                          key={col.index}
                          scope="col"
                          className="h-10 min-w-[44px] text-[13px] font-semibold text-[#111111]"
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {GRAPH_NODES.map((row) => (
                      <tr key={row.index}>
                        <th
                          scope="row"
                          className="h-11 w-10 text-[13px] font-semibold text-[#111111]"
                        >
                          {row.label}
                        </th>
                        {GRAPH_NODES.map((col) => {
                          if (row.index === col.index) {
                            return (
                              <td
                                key={col.index}
                                className="h-[44px] w-[44px] rounded-[6px] bg-[#f4f4f4] text-[13px] text-[#595959]"
                              >
                                –
                              </td>
                            );
                          }
                          const cellVal = matrix[row.index][col.index];
                          const active = cellVal > 0;
                          return (
                            <td key={col.index} className="p-0">
                              <button
                                type="button"
                                aria-label={`간선 ${row.label}-${col.label} (${active ? (params.weighted ? `가중치 ${cellVal}` : '연결됨') : '없음'})`}
                                aria-pressed={active}
                                onClick={() =>
                                  setState((prev) => ({
                                    ...prev,
                                    edges: toggleOrCycleEdge(
                                      prev.edges,
                                      row.index,
                                      col.index,
                                      prev.params.directed,
                                      prev.params.weighted,
                                      prev.toggleOnlyClick,
                                    ),
                                  }))
                                }
                                className={`min-h-[44px] min-w-[44px] rounded-[6px] font-mono text-sm font-semibold tabular-nums transition-colors ${
                                  active
                                    ? 'border border-[#1a4be0] bg-[#dbe5ff] text-[#111111] hover:bg-[#1a4be0] hover:text-[#ffffff]'
                                    : 'border border-[rgba(17,17,17,0.14)] bg-[#ffffff] text-[#595959] hover:bg-[#e9edf7]'
                                }`}
                              >
                                {cellVal}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Synchronized Adjacency List */}
          <div className="flex flex-col gap-3 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
            <h3 className={`${headingSize} font-medium text-[#111111]`}>
              인접 리스트 (실시간 동기화 · 정점 차수)
            </h3>
            <ul
              aria-label="인접 리스트"
              className="grid grid-cols-1 gap-2 md:grid-cols-2"
            >
              {GRAPH_NODES.map((node) => {
                const entries = adjList[node.index];
                const deg = graphStats.degrees[node.index];
                return (
                  <li
                    key={node.index}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#111111] font-mono text-sm font-semibold text-[#ffffff]">
                        {node.label}
                      </span>
                      <span className="text-sm text-[#595959]">→</span>
                      {entries.length === 0 ? (
                        <span className="font-mono text-sm text-[#595959]">
                          ∅ (고립)
                        </span>
                      ) : (
                        entries.map((entry) => (
                          <span
                            key={entry.to}
                            className="rounded-[6px] border border-[#1a4be0] bg-[#ffffff] px-2 py-0.5 font-mono text-sm font-medium tabular-nums text-[#111111]"
                          >
                            {GRAPH_NODES[entry.to].label}
                            {params.weighted ? `(${entry.weight})` : ''}
                          </span>
                        ))
                      )}
                    </div>
                    <span className="text-[13px] font-medium tabular-nums text-[#595959]">
                      {params.directed
                        ? `진입 ${deg.inDegree} · 진출 ${deg.outDegree}`
                        : `차수 ${deg.degree}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: TREE TRAVERSAL / BST / MIN-HEAP */}
      {params.view === 'tree-traversal' && (
        <div className="flex flex-col gap-4">
          {state.treeSubMode === 'traversal' && (
            <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  이진 트리 순회 (BST 기반 · {state.bstValues.length}개 노드)
                </h3>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="순회 순서 선택"
                >
                  {TRAVERSAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={params.traversal === opt.id}
                      className={pillBtn(params.traversal === opt.id)}
                      onClick={() =>
                        updateParams((prev) => ({
                          ...prev,
                          traversal: opt.id,
                        }))
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3.5 py-2.5 text-sm font-medium text-[#111111]"
                role="status"
              >
                {activeTraversalStep.detail}
              </div>

              <BinaryTreeSvg
                layout={bstLayout}
                activeId={activeTraversalStep.activeId}
                highlightedValues={traversalVisitedSet}
                ariaLabel={`이진 탐색 트리 ${getTraversalLabel(params.traversal)} 시각화`}
              />

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                  <div className="text-[13px] font-semibold text-[#595959]">
                    {activeTraversalStep.frontierLabel}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-sm tabular-nums">
                    {activeTraversalStep.frontier.length === 0 ? (
                      <span className="text-[#595959]">비어 있음</span>
                    ) : (
                      activeTraversalStep.frontier.map((v, i) => (
                        <span
                          key={`${i}-${v}`}
                          className="rounded-[6px] border border-[rgba(17,17,17,0.16)] bg-[#ffffff] px-2.5 py-1 font-semibold text-[#111111]"
                        >
                          {v}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div className="rounded-[8px] border border-[#1a4be0] bg-[#e9edf7] p-3">
                  <div className="text-[13px] font-semibold text-[#595959]">
                    방문 순서 ({activeTraversalStep.visited.length}/
                    {state.bstValues.length})
                  </div>
                  <div className="mt-2 break-words font-mono text-sm font-semibold tabular-nums text-[#111111]">
                    {activeTraversalStep.visited.length === 0
                      ? '(아직 방문 없음)'
                      : activeTraversalStep.visited.join(' → ')}
                  </div>
                </div>
              </div>
              <p className="text-base text-[#595959]">
                이진 탐색 트리(BST)를{' '}
                <strong className="font-semibold text-[#111111]">중위 순회(Inorder)</strong>하면
                항상 오름차순으로 정렬된 수열을 얻습니다.
              </p>
            </div>
          )}

          {state.treeSubMode === 'bst' && (
            <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <h3 className={`${headingSize} font-medium text-[#111111]`}>
                이진 탐색 트리 (BST) · 삽입 및 단계별 탐색
              </h3>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="flex flex-wrap items-end gap-2 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="ds-bst-insert"
                      className="text-[13px] font-semibold text-[#595959]"
                    >
                      삽입 값 (최대 {MAX_BST_NODES}개)
                    </label>
                    <input
                      id="ds-bst-insert"
                      type="number"
                      min={-999}
                      max={999}
                      value={state.bstInput}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          bstInput: e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-24 rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 font-mono text-base tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    className={secondaryBtn(true)}
                    onClick={() =>
                      setState((prev) => {
                        const raw =
                          prev.bstInput.trim() === ''
                            ? Number.NaN
                            : Number(prev.bstInput);
                        const res = insertBstValue(prev.bstValues, raw);
                        return {
                          ...prev,
                          bstValues: res.values,
                          bstNotice: res.message,
                        };
                      })
                    }
                  >
                    BST 삽입
                  </button>
                  <button
                    type="button"
                    className={secondaryBtn(false)}
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        bstValues: [...DEFAULT_BST_VALUES],
                        bstNotice: '기본 균형 BST(7개 노드)로 복원했습니다.',
                      }))
                    }
                  >
                    기본 복원
                  </button>
                </div>

                <div className="flex flex-wrap items-end gap-2 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="ds-bst-target"
                      className="text-[13px] font-semibold text-[#595959]"
                    >
                      탐색 목표값
                    </label>
                    <input
                      id="ds-bst-target"
                      type="number"
                      min={-999}
                      max={999}
                      value={state.bstTargetInput}
                      onChange={(e) => {
                        const txt = e.target.value;
                        const num = Number(txt);
                        setState((prev) => ({
                          ...prev,
                          bstTargetInput: txt,
                          bstTarget:
                            txt.trim() !== '' && Number.isFinite(num)
                              ? Math.round(num)
                              : prev.bstTarget,
                        }));
                      }}
                      className="min-h-[44px] w-24 rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 font-mono text-base tabular-nums"
                    />
                  </div>
                  {[40, 80, 45].map((presetVal) => (
                    <button
                      key={presetVal}
                      type="button"
                      className={secondaryBtn(false)}
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          bstTarget: presetVal,
                          bstTargetInput: String(presetVal),
                        }))
                      }
                    >
                      {presetVal === 45 ? '45 (없음)' : `${presetVal} 찾기`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-sm text-[#595959]" role="status">
                {state.bstNotice}
              </div>

              <div
                className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${
                  activeSearchStep.direction === 'miss'
                    ? 'border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                    : activeSearchStep.direction === 'found'
                      ? 'border border-[#111111] bg-[#111111] text-[#ffffff]'
                      : 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
                }`}
              >
                {activeSearchStep.label} — {activeSearchStep.detail}
              </div>

              <BinaryTreeSvg
                layout={bstLayout}
                activeId={activeSearchStep.activeId}
                highlightedValues={searchPathSet}
                ariaLabel={`BST 목표값 ${state.bstTarget} 탐색 경로 시각화`}
              />
            </div>
          )}

          {state.treeSubMode === 'heap' && (
            <div className="flex flex-col gap-4 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  최소 힙 (Min-Heap) · 완전 이진 트리 ↔ 배열 매핑
                </h3>
                <span className="rounded-[8px] border border-[#1a4be0] bg-[#e9edf7] px-3 py-1 text-[13px] font-semibold text-[#111111]">
                  불변식: heap[parent] ≤ heap[child]
                </span>
              </div>

              <div className="flex flex-wrap items-end gap-2 rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="ds-heap-insert"
                    className="text-[13px] font-semibold text-[#595959]"
                  >
                    삽입 값 (최대 {MAX_BST_NODES}개)
                  </label>
                  <input
                    id="ds-heap-insert"
                    type="number"
                    min={-999}
                    max={999}
                    value={state.heapInput}
                    onChange={(e) =>
                      setState((prev) => ({ ...prev, heapInput: e.target.value }))
                    }
                    className="min-h-[44px] w-24 rounded-[8px] border border-[rgba(17,17,17,0.2)] bg-[#ffffff] px-3 py-2 font-mono text-base tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  className={secondaryBtn(true)}
                  onClick={() =>
                    setState((prev) => {
                      const num = Number(prev.heapInput);
                      if (prev.heapInput.trim() === '' || !Number.isFinite(num)) {
                        return { ...prev, heapNotice: '유효한 정수를 입력하세요.' };
                      }
                      if (prev.heapValues.length >= MAX_BST_NODES) {
                        return {
                          ...prev,
                          heapNotice: `최대 ${MAX_BST_NODES}개까지 저장할 수 있습니다.`,
                        };
                      }
                      const nextVal = Math.min(999, Math.max(-999, Math.round(num)));
                      const nextHeap = buildMinHeap([...prev.heapValues, nextVal]).heap;
                      return {
                        ...prev,
                        heapValues: nextHeap,
                        heapNotice: `${nextVal} 삽입 후 최소 힙 재정렬 완료 (루트 = ${nextHeap[0]}).`,
                      };
                    })
                  }
                >
                  힙 삽입
                </button>
                <button
                  type="button"
                  className={secondaryBtn(false)}
                  onClick={() =>
                    setState((prev) => {
                      const { nextHeap, extracted } = extractMinFromHeap(
                        buildMinHeap(prev.heapValues).heap,
                      );
                      return {
                        ...prev,
                        heapValues: nextHeap,
                        heapNotice:
                          extracted === null
                            ? '힙이 비어 있습니다.'
                            : `최솟값 ${extracted} 추출 완료.`,
                      };
                    })
                  }
                >
                  최솟값 추출
                </button>
                <button
                  type="button"
                  className={secondaryBtn(false)}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      heapValues: [...DEFAULT_HEAP_VALUES],
                      selectedHeapIdx: 1,
                      heapNotice: '기본 최소 힙(7개 노드)으로 복원했습니다.',
                    }))
                  }
                >
                  기본 복원
                </button>
              </div>

              <div className="text-sm text-[#595959]" role="status">
                {state.heapNotice}
              </div>

              <BinaryTreeSvg
                layout={minHeap.layout}
                activeId={null}
                highlightedValues={heapEmptySet}
                showIndexBadge
                selectedIndex={safeSelectedHeapIdx}
                ariaLabel={`최소 힙 이진 트리 시각화, 노드 ${minHeap.heap.length}개`}
              />

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[#595959]">
                  0-기반 배열 슬롯 (클릭해 부모·자식 인덱스 공식 확인)
                </span>
                <div className="overflow-x-auto pb-1">
                  <div className="flex min-w-max gap-2">
                    {minHeap.nodes.map((node) => {
                      const isSel = node.index === safeSelectedHeapIdx;
                      const isRel =
                        selectedHeapNode !== null &&
                        (node.index === selectedHeapNode.parentIndex ||
                          node.index === selectedHeapNode.leftIndex ||
                          node.index === selectedHeapNode.rightIndex);
                      return (
                        <button
                          key={node.index}
                          type="button"
                          aria-pressed={isSel}
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              selectedHeapIdx: node.index,
                            }))
                          }
                          className={`flex min-h-[60px] min-w-[58px] flex-col items-center justify-center rounded-[8px] px-2 py-1.5 font-mono tabular-nums transition-colors ${
                            isSel
                              ? 'border-2 border-[#111111] bg-[#1a4be0] text-[#ffffff]'
                              : isRel
                                ? 'border-2 border-[#1a4be0] bg-[#dbe5ff] text-[#111111]'
                                : 'border border-[rgba(17,17,17,0.16)] bg-[#ffffff] text-[#111111] hover:bg-[#e9edf7]'
                          }`}
                        >
                          <span className="text-[13px] opacity-80">
                            [{node.index}]
                          </span>
                          <span className="text-base font-semibold">
                            {node.value}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {selectedHeapNode && (
                <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3 font-mono text-sm tabular-nums text-[#111111]">
                  선택 노드 i = {selectedHeapNode.index} (값{' '}
                  {selectedHeapNode.value}) ·{' '}
                  parent = Math.floor((i - 1) / 2) ={' '}
                  {selectedHeapNode.parentIndex !== null
                    ? `[${selectedHeapNode.parentIndex}](${minHeap.heap[selectedHeapNode.parentIndex]})`
                    : '없음(루트)'}{' '}
                  · left = 2i + 1 ={' '}
                  {selectedHeapNode.leftIndex !== null
                    ? `[${selectedHeapNode.leftIndex}](${minHeap.heap[selectedHeapNode.leftIndex]})`
                    : '없음'}{' '}
                  · right = 2i + 2 ={' '}
                  {selectedHeapNode.rightIndex !== null
                    ? `[${selectedHeapNode.rightIndex}](${minHeap.heap[selectedHeapNode.rightIndex]})`
                    : '없음'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 3: MINIMUM SPANNING TREE (KRUSKAL / PRIM) */}
      {params.view === 'mst' && (
        <div className="flex flex-col gap-4">
          {!mstTrace.isConnected && (
            <div
              role="alert"
              className="rounded-[12px] border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] px-4 py-3 text-base font-medium text-[#111111]"
            >
              비연결 그래프 안내: 현재 그래프는{' '}
              <strong className="font-semibold">
                {mstTrace.componentCount}개의 연결 요소
              </strong>
              로 나뉘어 있어 단일 최소 신장 트리(MST)를 만들 수 없습니다. 대신 각
              요소를 최소 비용으로 잇는{' '}
              <strong className="font-semibold">
                최소 신장 숲(Minimum Spanning Forest, 간선{' '}
                {mstTrace.acceptedEdges.length}개)
              </strong>
              을 구성합니다.
            </div>
          )}

          {params.directed && (
            <div className="rounded-[8px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] px-3.5 py-2 text-sm text-[#595959]">
              참고: MST는 무방향 가중치 그래프를 기준으로 정의되므로, 편집된 간선을 무방향(양방향 중복 시 최소 가중치)으로 변환해 계산합니다.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">알고리즘</div>
              <div className="mt-1 text-lg font-semibold text-[#111111]">
                {params.mstAlgo === 'kruskal' ? 'Kruskal' : 'Prim'}
              </div>
            </div>
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">채택 간선</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {activeMstStep.acceptedEdges.length} /{' '}
                {mstTrace.acceptedEdges.length}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#1a4be0] bg-[#e9edf7] p-3">
              <div className="text-[13px] text-[#595959]">
                누적 / 최종 총 가중치
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#1a4be0]">
                {activeMstStep.totalWeight} / {mstTrace.totalWeight}
              </div>
            </div>
            <div className="rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-3">
              <div className="text-[13px] text-[#595959]">사이클 제외</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111111]">
                {activeMstStep.rejectedEdges.length}개
              </div>
            </div>
          </div>

          <div
            className={`rounded-[8px] px-3.5 py-2.5 text-sm font-medium ${
              activeMstStep.decision === 'reject-cycle' ||
              activeMstStep.decision === 'next-component'
                ? 'border-2 border-dashed border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                : activeMstStep.decision === 'done'
                  ? 'border border-[#111111] bg-[#111111] text-[#ffffff]'
                  : 'border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[#111111]'
            }`}
            role="status"
          >
            {activeMstStep.label} — {activeMstStep.detail}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
            <div className="flex min-w-0 flex-col gap-2 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingSize} font-medium text-[#111111]`}>
                  MST 단계 시각화
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-1 w-5 bg-[#1a4be0]" />
                    채택
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-1 w-5 bg-[#111111]" />
                    후보
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[rgba(17,17,17,0.45)]" />
                    사이클 제외
                  </span>
                </div>
              </div>
              <GraphSvg
                edges={mstEdges}
                directed={false}
                weighted
                mstStep={activeMstStep}
                ariaLabel={`${params.mstAlgo === 'kruskal' ? 'Kruskal' : 'Prim'} 최소 신장 트리 시각화, 누적 가중치 ${activeMstStep.totalWeight}`}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-2 rounded-[12px] border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4">
              <h3 className={`${headingSize} font-medium text-[#111111]`}>
                가중치 오름차순 간선 표 ({mstTrace.sortedEdges.length}개)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] text-[13px] text-[#595959]">
                      <th className="px-3 py-2 font-semibold">간선</th>
                      <th className="px-3 py-2 font-semibold">가중치</th>
                      <th className="px-3 py-2 font-semibold">판정</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mstTrace.sortedEdges.map((edge) => {
                      const key = edgeKeyUndirected(edge.u, edge.v);
                      const isCandidate =
                        activeMstStep.candidateEdge !== null &&
                        edgeKeyUndirected(
                          activeMstStep.candidateEdge.u,
                          activeMstStep.candidateEdge.v,
                        ) === key;
                      const isAccepted = activeMstStep.acceptedEdges.some(
                        (e) => edgeKeyUndirected(e.u, e.v) === key,
                      );
                      const isRejected = activeMstStep.rejectedEdges.some(
                        (e) => edgeKeyUndirected(e.u, e.v) === key,
                      );

                      const rowBg = isCandidate
                        ? 'bg-[#dbe5ff]'
                        : isAccepted
                          ? 'bg-[#e9edf7]'
                          : 'bg-[#ffffff]';
                      const badge = isAccepted
                        ? '채택'
                        : isRejected
                          ? '사이클 제외'
                          : isCandidate
                            ? '검사 중'
                            : '대기';
                      return (
                        <tr
                          key={key}
                          className={`border-b border-[rgba(17,17,17,0.12)] ${rowBg}`}
                        >
                          <td className="px-3 py-2 font-mono font-semibold text-[#111111]">
                            {GRAPH_NODES[edge.u].label} –{' '}
                            {GRAPH_NODES[edge.v].label}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#111111]">
                            {edge.weight}
                          </td>
                          <td className="px-3 py-2 text-[13px] font-semibold text-[#1a4be0]">
                            {badge}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
