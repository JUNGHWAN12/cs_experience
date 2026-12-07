import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DataStructuresLab from '../../src/labs/data-structures-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  DEFAULT_BST_VALUES,
  GRAPH_NODE_COUNT,
  MAX_BST_NODES,
  MAX_CAPACITY,
  MAX_EXPR_LENGTH,
  MIN_CAPACITY,
  buildAdjacencyList,
  buildAdjacencyMatrix,
  buildBst,
  buildMinHeap,
  circularQueueDequeue,
  circularQueueEnqueue,
  computeGraphStats,
  createCircularQueue,
  createDeque,
  createLinearQueue,
  createMinPriorityQueue,
  createStack,
  dequePopBack,
  dequePopFront,
  dequePushBack,
  dequePushFront,
  extractMinFromHeap,
  getSampleGraphEdges,
  insertBstValue,
  layoutBinaryTree,
  linearQueueCompact,
  linearQueueDequeue,
  linearQueueEnqueue,
  minPqDequeueMin,
  minPqEnqueue,
  parseStackQueueParams,
  parseTreeGraphParams,
  stackPeek,
  stackPop,
  stackPush,
  toggleOrCycleEdge,
  traceBracketCheck,
  traceBstSearch,
  traceInfixToPostfix,
  traceKruskal,
  tracePrim,
  tracePrintQueue,
  traceTreeTraversal,
} from '../../src/labs/data-structures-lab/engine';

function assertUniqueLabels(summary: LabExperimentSummary) {
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  expect(summary.reproduceUrl).toBe('');
}

describe('data-structures-lab pure engine', () => {
  it('enforces Stack LIFO order, peek, overflow, and underflow guards', () => {
    let s = createStack(4);
    expect(s.top).toBe(-1);
    expect(s.size).toBe(0);

    // Underflow on empty stack
    const emptyPop = stackPop(s);
    expect(emptyPop.popped).toBeNull();
    expect(emptyPop.state.status).toBe('underflow');
    expect(stackPeek(s).value).toBeNull();

    // Push up to capacity
    s = stackPush(s, 10);
    s = stackPush(s, 20);
    s = stackPush(s, 30);
    s = stackPush(s, 40);
    expect(s.size).toBe(4);
    expect(s.top).toBe(3);
    expect(s.status).toBe('ok');

    // Overflow guard
    const over = stackPush(s, 50);
    expect(over.status).toBe('overflow');
    expect(over.size).toBe(4);
    expect(over.slots).toEqual([10, 20, 30, 40]);

    // Peek does not mutate size
    const peeked = stackPeek(s);
    expect(peeked.value).toBe(40);
    expect(peeked.state.size).toBe(4);

    // Strict LIFO drain
    const popped: number[] = [];
    while (s.size > 0) {
      const res = stackPop(s);
      popped.push(res.popped!);
      s = res.state;
    }
    expect(popped).toEqual([40, 30, 20, 10]);
    expect(s.top).toBe(-1);
  });

  it('shows false overflow in linear queue and full-capacity wraparound in circular queue', () => {
    // Linear queue
    let lq = createLinearQueue(4);
    lq = linearQueueEnqueue(lq, 1);
    lq = linearQueueEnqueue(lq, 2);
    lq = linearQueueEnqueue(lq, 3);
    lq = linearQueueEnqueue(lq, 4);

    // True overflow when front === 0
    expect(linearQueueEnqueue(lq, 5).status).toBe('overflow');

    // Dequeue 2 -> front = 2, rear = 3, 2 empty slots in front
    const d1 = linearQueueDequeue(lq);
    expect(d1.dequeued).toBe(1);
    const d2 = linearQueueDequeue(d1.state);
    expect(d2.dequeued).toBe(2);
    lq = d2.state;
    expect(lq.front).toBe(2);
    expect(lq.rear).toBe(3);
    expect(lq.size).toBe(2);

    // Enqueue triggers false overflow despite empty slots [0..1]
    const falseOver = linearQueueEnqueue(lq, 5);
    expect(falseOver.status).toBe('false-overflow');
    expect(falseOver.falseOverflow).toBe(true);
    expect(falseOver.size).toBe(2);

    // Compact shifts items forward so enqueue succeeds again
    const compacted = linearQueueCompact(lq);
    expect(compacted.front).toBe(0);
    expect(compacted.rear).toBe(1);
    expect(linearQueueEnqueue(compacted, 5).status).toBe('ok');

    // Circular queue uses all 4 slots cleanly via (rear + 1) % capacity & size counter
    let cq = createCircularQueue(4);
    cq = circularQueueEnqueue(cq, 1);
    cq = circularQueueEnqueue(cq, 2);
    cq = circularQueueEnqueue(cq, 3);
    cq = circularQueueEnqueue(cq, 4);
    expect(cq.size).toBe(4);
    expect(cq.front).toBe(0);
    expect(cq.rear).toBe(0); // wrapped around!
    expect(cq.wrappedCount).toBe(1);
    expect(circularQueueEnqueue(cq, 99).status).toBe('overflow');

    const cd1 = circularQueueDequeue(cq);
    expect(cd1.dequeued).toBe(1);
    const cd2 = circularQueueDequeue(cd1.state);
    expect(cd2.dequeued).toBe(2);
    cq = cd2.state;
    expect(cq.front).toBe(2);
    expect(cq.rear).toBe(0);

    // Reuses indices [0] and [1] seamlessly
    cq = circularQueueEnqueue(cq, 5);
    cq = circularQueueEnqueue(cq, 6);
    expect(cq.size).toBe(4);
    expect(cq.front).toBe(2);
    expect(cq.rear).toBe(2);
    expect(cq.slots).toEqual([5, 6, 3, 4]);

    // Strict FIFO drain including wraparound on front
    const drained: number[] = [];
    while (cq.size > 0) {
      const r = circularQueueDequeue(cq);
      drained.push(r.dequeued!);
      cq = r.state;
    }
    expect(drained).toEqual([3, 4, 5, 6]);
    expect(circularQueueDequeue(cq).state.status).toBe('underflow');
  });

  it('supports Deque front/back ops and Min-Priority Queue ascending extraction', () => {
    let dq = createDeque(4);
    expect(dequePopFront(dq).state.status).toBe('underflow');
    expect(dequePopBack(dq).state.status).toBe('underflow');

    dq = dequePushBack(dq, 20);
    dq = dequePushFront(dq, 10);
    dq = dequePushBack(dq, 30);
    dq = dequePushFront(dq, 5);
    expect(dq.items).toEqual([5, 10, 20, 30]);
    expect(dequePushBack(dq, 99).status).toBe('overflow');

    const pf = dequePopFront(dq);
    expect(pf.popped).toBe(5);
    const pb = dequePopBack(pf.state);
    expect(pb.popped).toBe(30);
    expect(pb.state.items).toEqual([10, 20]);

    let pq = createMinPriorityQueue(6);
    for (const v of [42, 7, 19, 3, 19, 11]) {
      pq = minPqEnqueue(pq, v);
    }
    expect(minPqEnqueue(pq, 1).status).toBe('overflow');

    const out: number[] = [];
    while (pq.heap.length > 0) {
      const r = minPqDequeueMin(pq);
      out.push(r.dequeued!);
      pq = r.state;
    }
    expect(out).toEqual([3, 7, 11, 19, 19, 42]);
    expect(minPqDequeueMin(pq).state.status).toBe('underflow');
  });

  it('validates balanced, mismatched, and unclosed brackets accurately', () => {
    const validSteps = traceBracketCheck('([]{})');
    const validFinal = validSteps[validSteps.length - 1];
    expect(validFinal.done).toBe(true);
    expect(validFinal.valid).toBe(true);
    expect(validFinal.errorIndices).toEqual([]);
    expect(validFinal.matchedPairs).toHaveLength(3);

    const mismatchSteps = traceBracketCheck('([)]');
    const mismatchFinal = mismatchSteps[mismatchSteps.length - 1];
    expect(mismatchFinal.done).toBe(true);
    expect(mismatchFinal.valid).toBe(false);
    expect(mismatchFinal.action).toBe('mismatch');
    expect(mismatchFinal.errorIndices).toEqual([1, 2]);

    const unclosedSteps = traceBracketCheck('((()');
    const unclosedFinal = unclosedSteps[unclosedSteps.length - 1];
    expect(unclosedFinal.done).toBe(true);
    expect(unclosedFinal.valid).toBe(false);
    expect(unclosedFinal.action).toBe('done-unclosed');
    expect(unclosedFinal.errorIndices).toEqual([0, 1]);

    const strayClose = traceBracketCheck(')');
    expect(strayClose[strayClose.length - 1].valid).toBe(false);
    expect(strayClose[strayClose.length - 1].errorIndices).toEqual([0]);
  });

  it('converts and evaluates infix to postfix and safely guards division by zero and malformed expressions', () => {
    const basic = traceInfixToPostfix('((3+4)*2)-5');
    expect(basic.error).toBeNull();
    expect(basic.postfixExpr).toBe('3 4 + 2 * 5 -');
    expect(basic.result).toBe(9);
    expect(basic.steps[basic.steps.length - 1].done).toBe(true);

    const multiDigit = traceInfixToPostfix('12 + 34 * 2');
    expect(multiDigit.error).toBeNull();
    expect(multiDigit.postfixExpr).toBe('12 34 2 * +');
    expect(multiDigit.result).toBe(80);

    const divZero = traceInfixToPostfix('4/0');
    expect(divZero.result).toBeNull();
    expect(divZero.error).toContain('0으로 나눌 수 없습니다');
    expect(divZero.steps[divZero.steps.length - 1].phase).toBe('error');

    for (const bad of ['', '   ', '3++4', '(3+4', '3+4)', '()', '3+a', '3 4', '3+']) {
      expect(() => traceInfixToPostfix(bad)).not.toThrow();
      const res = traceInfixToPostfix(bad);
      expect(res.result).toBeNull();
      expect(res.error).not.toBeNull();
    }
  });

  it('simulates 5-job print queue in strict FIFO order', () => {
    const steps = tracePrintQueue();
    const finalStep = steps[steps.length - 1];
    expect(finalStep.done).toBe(true);
    expect(finalStep.completed.map((j) => j.id)).toEqual([
      'J1',
      'J2',
      'J3',
      'J4',
      'J5',
    ]);
    for (const job of finalStep.completed) {
      expect(job.waitSec).toBeGreaterThanOrEqual(0);
      expect(job.finishSec).toBe(job.startSec + job.pages);
    }
  });

  it('keeps adjacency matrix and list consistent in both undirected and directed modes', () => {
    const undirectedEdges = getSampleGraphEdges('connected');
    const uMatrix = buildAdjacencyMatrix(
      GRAPH_NODE_COUNT,
      undirectedEdges,
      false,
      true,
    );
    const uList = buildAdjacencyList(GRAPH_NODE_COUNT, undirectedEdges, false);

    for (let u = 0; u < GRAPH_NODE_COUNT; u += 1) {
      expect(uMatrix[u][u]).toBe(0);
      for (let v = 0; v < GRAPH_NODE_COUNT; v += 1) {
        expect(uMatrix[u][v]).toBe(uMatrix[v][u]); // symmetric
        const found = uList[u].find((entry) => entry.to === v);
        if (uMatrix[u][v] > 0) {
          expect(found?.weight).toBe(uMatrix[u][v]);
        } else {
          expect(found).toBeUndefined();
        }
      }
    }

    // Add edge (A, C) via toggleOrCycleEdge -> default weight 3 mirrored both ways
    const added = toggleOrCycleEdge(undirectedEdges, 0, 2, false, true);
    const addedMatrix = buildAdjacencyMatrix(GRAPH_NODE_COUNT, added, false, true);
    expect(addedMatrix[0][2]).toBe(3);
    expect(addedMatrix[2][0]).toBe(3);

    // Cycle full weight range 3->4->...->9->1->2->remove
    let cur = added;
    const expectedWeights = [4, 5, 6, 7, 8, 9, 1, 2];
    for (const w of expectedWeights) {
      cur = toggleOrCycleEdge(cur, 0, 2, false, true);
      expect(buildAdjacencyMatrix(GRAPH_NODE_COUNT, cur, false, true)[0][2]).toBe(w);
    }
    cur = toggleOrCycleEdge(cur, 0, 2, false, true);
    expect(buildAdjacencyMatrix(GRAPH_NODE_COUNT, cur, false, true)[0][2]).toBe(0);

    // Self-loop ignored
    expect(toggleOrCycleEdge(undirectedEdges, 2, 2, false, true)).toEqual(
      undirectedEdges,
    );

    // Directed mode is asymmetric
    const dirEdges = toggleOrCycleEdge([], 0, 3, true, true);
    const dMatrix = buildAdjacencyMatrix(GRAPH_NODE_COUNT, dirEdges, true, true);
    const dList = buildAdjacencyList(GRAPH_NODE_COUNT, dirEdges, true);
    expect(dMatrix[0][3]).toBe(3);
    expect(dMatrix[3][0]).toBe(0);
    expect(dList[0]).toEqual([{ to: 3, weight: 3 }]);
    expect(dList[3]).toEqual([]);

    const dStats = computeGraphStats(GRAPH_NODE_COUNT, dirEdges, true);
    expect(dStats.matrixCells).toBe(36);
    expect(dStats.listEntries).toBe(GRAPH_NODE_COUNT + 1);
  });

  it('produces exact BST traversals, non-overlapping tree layout, search traces, and valid Min-Heap', () => {
    const root = buildBst(DEFAULT_BST_VALUES);
    const pre = traceTreeTraversal(root, 'preorder');
    const ino = traceTreeTraversal(root, 'inorder');
    const post = traceTreeTraversal(root, 'postorder');
    const lvl = traceTreeTraversal(root, 'levelorder');

    expect(pre[pre.length - 1].visited).toEqual([50, 30, 20, 40, 70, 60, 80]);
    expect(ino[ino.length - 1].visited).toEqual([20, 30, 40, 50, 60, 70, 80]);
    expect(post[post.length - 1].visited).toEqual([20, 40, 30, 60, 80, 70, 50]);
    expect(lvl[lvl.length - 1].visited).toEqual([50, 30, 70, 20, 40, 60, 80]);

    // Strictly ascending inorder
    const inOrderVals = ino[ino.length - 1].visited;
    for (let i = 1; i < inOrderVals.length; i += 1) {
      expect(inOrderVals[i]).toBeGreaterThan(inOrderVals[i - 1]);
    }

    // Duplicate guard & cap at 11 nodes
    expect(insertBstValue(DEFAULT_BST_VALUES, 50).status).toBe('duplicate');
    let vals = [...DEFAULT_BST_VALUES];
    for (const v of [10, 25, 65, 90]) {
      const r = insertBstValue(vals, v);
      expect(r.status).toBe('inserted');
      vals = r.values;
    }
    expect(vals).toHaveLength(MAX_BST_NODES);
    expect(insertBstValue(vals, 95).status).toBe('full');

    // Non-overlapping coordinates on skewed 11-node tree
    const skewed = buildBst([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const layout = layoutBinaryTree(skewed);
    expect(layout.nodes).toHaveLength(11);
    const uniqueCoords = new Set(layout.nodes.map((n) => `${n.x},${n.y}`));
    expect(uniqueCoords.size).toBe(11);

    // BST search found & miss
    const hit = traceBstSearch(root, 40);
    expect(hit[hit.length - 1].found).toBe(true);
    expect(hit[hit.length - 1].path).toEqual([50, 30, 40]);

    const miss = traceBstSearch(root, 45);
    expect(miss[miss.length - 1].found).toBe(false);

    // Min-Heap invariant: heap[parent] <= heap[child] for all nodes
    const heapRes = buildMinHeap([55, 12, 88, 7, 34, 19, 3, 41, 15]);
    for (let i = 1; i < heapRes.heap.length; i += 1) {
      const parent = Math.floor((i - 1) / 2);
      expect(heapRes.heap[parent]).toBeLessThanOrEqual(heapRes.heap[i]);
      expect(heapRes.nodes[i].parentIndex).toBe(parent);
    }
    expect(heapRes.nodes[0].leftIndex).toBe(1);
    expect(heapRes.nodes[0].rightIndex).toBe(2);

    // Extracting all items yields non-decreasing order
    let h = heapRes.heap;
    const sorted: number[] = [];
    while (h.length > 0) {
      const res = extractMinFromHeap(h);
      sorted.push(res.extracted!);
      h = res.nextHeap;
    }
    expect(sorted).toEqual([3, 7, 12, 15, 19, 34, 41, 55, 88]);
  });

  it('computes identical MST weight for Kruskal and Prim, rejects cycles, and builds forests on disconnected graphs', () => {
    const connected = getSampleGraphEdges('connected');
    const kConn = traceKruskal(GRAPH_NODE_COUNT, connected);
    expect(kConn.isConnected).toBe(true);
    expect(kConn.componentCount).toBe(1);
    expect(kConn.acceptedEdges).toHaveLength(GRAPH_NODE_COUNT - 1);
    expect(kConn.rejectedEdges.length).toBe(connected.length - (GRAPH_NODE_COUNT - 1));
    expect(kConn.totalWeight).toBe(15);

    // Prim matches Kruskal total weight from every start vertex
    for (let start = 0; start < GRAPH_NODE_COUNT; start += 1) {
      const pConn = tracePrim(GRAPH_NODE_COUNT, connected, start);
      expect(pConn.isConnected).toBe(true);
      expect(pConn.acceptedEdges).toHaveLength(GRAPH_NODE_COUNT - 1);
      expect(pConn.totalWeight).toBe(kConn.totalWeight);
    }

    // Sparse tree has zero cycle rejections
    const treeEdges = getSampleGraphEdges('sparse-tree');
    const kTree = traceKruskal(GRAPH_NODE_COUNT, treeEdges);
    const pTree = tracePrim(GRAPH_NODE_COUNT, treeEdges, 0);
    expect(kTree.totalWeight).toBe(20);
    expect(pTree.totalWeight).toBe(20);
    expect(kTree.rejectedEdges).toHaveLength(0);

    // Disconnected graph -> forest guard, no infinite loop
    const disc = getSampleGraphEdges('disconnected');
    const kDisc = traceKruskal(GRAPH_NODE_COUNT, disc);
    const pDisc = tracePrim(GRAPH_NODE_COUNT, disc, 0);
    expect(kDisc.isConnected).toBe(false);
    expect(kDisc.componentCount).toBe(2);
    expect(kDisc.acceptedEdges).toHaveLength(GRAPH_NODE_COUNT - 2);
    expect(kDisc.totalWeight).toBe(10);

    expect(pDisc.isConnected).toBe(false);
    expect(pDisc.componentCount).toBe(2);
    expect(pDisc.acceptedEdges).toHaveLength(GRAPH_NODE_COUNT - 2);
    expect(pDisc.totalWeight).toBe(kDisc.totalWeight);

    // All isolated vertices (0 edges)
    const emptyK = traceKruskal(GRAPH_NODE_COUNT, []);
    const emptyP = tracePrim(GRAPH_NODE_COUNT, [], 0);
    expect(emptyK.isConnected).toBe(false);
    expect(emptyK.componentCount).toBe(GRAPH_NODE_COUNT);
    expect(emptyK.totalWeight).toBe(0);
    expect(emptyP.isConnected).toBe(false);
    expect(emptyP.componentCount).toBe(GRAPH_NODE_COUNT);
    expect(emptyP.totalWeight).toBe(0);
  });

  it('ignores prototype-inherited initialParams and clamps capacity and expr length', () => {
    const protoSQ = {
      structure: 'stack',
      capacity: 8,
      appMode: 'brackets',
      expr: '([)]',
    };
    const inheritedSQ = Object.create(protoSQ) as Record<string, unknown>;
    expect(parseStackQueueParams(inheritedSQ)).toEqual({
      structure: 'circular-queue',
      capacity: 6,
      appMode: 'manual',
      expr: '((3+4)*2)-5',
    });

    const clampedSQ = parseStackQueueParams({
      capacity: 99,
      expr: '('.repeat(60),
    });
    expect(clampedSQ.capacity).toBe(MAX_CAPACITY);
    expect(clampedSQ.expr).toHaveLength(MAX_EXPR_LENGTH);
    expect(parseStackQueueParams({ capacity: 1 }).capacity).toBe(MIN_CAPACITY);

    const protoTG = {
      view: 'mst',
      directed: true,
      weighted: false,
      traversal: 'postorder',
      mstAlgo: 'prim',
    };
    const inheritedTG = Object.create(protoTG) as Record<string, unknown>;
    expect(parseTreeGraphParams(inheritedTG)).toEqual({
      view: 'adjacency-sync',
      directed: false,
      weighted: true,
      traversal: 'inorder',
      mstAlgo: 'kruskal',
    });
  });
});

describe('data-structures-lab React.StrictMode component contracts', () => {
  it('wires stack-queue playback (manual -> brackets), decouples onParamsChange from stepping, and re-hydrates/re-emits on resetSignal at step 0', () => {
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(DataStructuresLab, {
          presetId: 'stack-queue',
          presentationMode: false,
          resetSignal: 0,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section');
    expect(root).toHaveAttribute('data-lab-id', 'data-structures-lab');
    expect(root).toHaveAttribute('data-preset-id', 'stack-queue');
    expect(latestPlayback).toBeNull();
    expect(onSummaryChange).toHaveBeenCalled();
    assertUniqueLabels(
      onSummaryChange.mock.calls[onSummaryChange.mock.calls.length - 1][0],
    );

    // Switch manual -> brackets -> emits live StepPlaybackState
    fireEvent.click(screen.getByRole('button', { name: '괄호 검사' }));
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBeGreaterThan(2);

    // Playback stepping must NOT trigger onParamsChange
    onParamsChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Seek back to step 0, clear spies, then trigger resetSignal with non-empty initialParams
    act(() => {
      latestPlayback!.onSeek(0);
    });
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(DataStructuresLab, {
          presetId: 'stack-queue',
          presentationMode: false,
          resetSignal: 1,
          seed: 42,
          initialParams: {
            structure: 'stack',
            capacity: 5,
            appMode: 'brackets',
            expr: '((3+4)*2)-5', // exact same length & totalSteps at step 0!
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();
    assertUniqueLabels(
      onSummaryChange.mock.calls[onSummaryChange.mock.calls.length - 1][0],
    );

    // Reset with initialParams: undefined restores default manual circular-queue
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(DataStructuresLab, {
          presetId: 'stack-queue',
          presentationMode: false,
          resetSignal: 2,
          seed: 42,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(latestPlayback).toBeNull();
    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: '원형 큐' }),
    ).toHaveAttribute('aria-pressed', 'true');

    unmount();
  });

  it('syncs adjacency matrix clicks to adjacency list, wires adjacency-sync -> mst playback, shows disconnected forest notice, and handles resetSignal', () => {
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(DataStructuresLab, {
          presetId: 'tree-graph',
          presentationMode: false,
          resetSignal: 0,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section');
    expect(root).toHaveAttribute('data-lab-id', 'data-structures-lab');
    expect(root).toHaveAttribute('data-preset-id', 'tree-graph');
    expect(latestPlayback).toBeNull();

    // No role="grid" wrapping buttons
    expect(container.querySelector('[role="grid"]')).toBeNull();

    // Click matrix cell A-C (currently absent -> adds symmetric edge weight 3)
    const adjListEl = screen.getByRole('list', { name: '인접 리스트' });
    const rowA = within(adjListEl).getAllByRole('listitem')[0];
    const rowC = within(adjListEl).getAllByRole('listitem')[2];
    expect(rowA.textContent).not.toContain('C(3)');
    expect(rowC.textContent).not.toContain('A(3)');

    fireEvent.click(screen.getByRole('button', { name: '간선 A-C (없음)' }));
    expect(rowA.textContent).toContain('C(3)');
    expect(rowC.textContent).toContain('A(3)');
    expect(
      screen.getByRole('button', { name: '간선 C-A (가중치 3)' }),
    ).toBeInTheDocument();

    // Switch adjacency-sync -> mst -> emits live StepPlaybackState
    fireEvent.click(screen.getByRole('button', { name: '최소 신장 트리 (MST)' }));
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);

    // Stepping playback does not invoke onParamsChange
    onParamsChange.mockClear();
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(onParamsChange).not.toHaveBeenCalled();

    // Select disconnected sample -> renders forest alert
    fireEvent.click(screen.getByRole('button', { name: '비연결 그래프' }));
    expect(screen.getByRole('alert').textContent).toContain('최소 신장 숲');

    // Reset at step 0 with non-empty initialParams re-hydrates and re-emits playback & summary
    act(() => {
      latestPlayback!.onSeek(0);
    });
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(DataStructuresLab, {
          presetId: 'tree-graph',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
          initialParams: {
            view: 'mst',
            mstAlgo: 'prim',
            directed: false,
            weighted: true,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(onSummaryChange).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Prim' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    assertUniqueLabels(
      onSummaryChange.mock.calls[onSummaryChange.mock.calls.length - 1][0],
    );

    // Tree traversal sub-view -> heap emits null playback
    fireEvent.click(screen.getByRole('button', { name: '트리 순회 · BST · 힙' }));
    expect(latestPlayback).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '최소 힙 배열 매핑' }));
    expect(latestPlayback).toBeNull();
    assertUniqueLabels(
      onSummaryChange.mock.calls[onSummaryChange.mock.calls.length - 1][0],
    );

    unmount();
  });
});
