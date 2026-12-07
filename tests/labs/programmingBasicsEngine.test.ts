import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type {
  LabExperimentSummary,
  LabRuntimeProps,
  StepPlaybackState,
} from '../../src/labs/types';
import ProgrammingBasicsLab from '../../src/labs/programming-basics-lab';

function strictLabElement(props: LabRuntimeProps) {
  return React.createElement(
    React.StrictMode,
    null,
    React.createElement(ProgrammingBasicsLab, props),
  );
}
import {
  DEFAULT_CONTROL_FLOW_PARAMS,
  DEFAULT_OOP_PARAMS,
  DEFAULT_TYPES_ARRAYS_PARAMS,
  MAX_TRACE_STEPS,
  addInstance,
  buildControlFlowTrace,
  compareFloatAddition,
  createDefaultInstances,
  evaluateCastAndOps,
  inspectFloat64Bits,
  invokeMethod,
  parseControlFlowParams,
  parseOopParams,
  parseTypesArraysParams,
  removeInstance,
  resolvePresetId,
  traceArray2DTraversal,
  type ControlFlowTemplate,
} from '../../src/labs/programming-basics-lab/engine';

function assertUniqueSummaryLabels(summary: LabExperimentSummary) {
  expect(summary.reproduceUrl).toBe('');
  const paramLabels = summary.params.map((p) => p.label);
  const metricLabels = summary.metrics.map((m) => m.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
}

describe('programming-basics-lab engine', () => {
  it('resolves known preset ids and falls back to control-flow-tracer', () => {
    expect(resolvePresetId('control-flow-tracer')).toBe('control-flow-tracer');
    expect(resolvePresetId('types-and-arrays')).toBe('types-and-arrays');
    expect(resolvePresetId('oop-instances')).toBe('oop-instances');
    expect(resolvePresetId('unknown-preset')).toBe('control-flow-tracer');
  });

  describe('control-flow-tracer', () => {
    const templates: ControlFlowTemplate[] = [
      'sequential',
      'selection',
      'loop',
      'nested-loop',
    ];

    it.each(templates)(
      'generates finite non-empty trace <= MAX_TRACE_STEPS for %s',
      (template) => {
        const result = buildControlFlowTrace({
          ...DEFAULT_CONTROL_FLOW_PARAMS,
          template,
          rows: 5,
          cols: 5,
          limit: 10,
        });
        expect(result.steps.length).toBeGreaterThan(0);
        expect(result.steps.length).toBeLessThanOrEqual(MAX_TRACE_STEPS);
        expect(result.truncated).toBe(false);
        for (const step of result.steps) {
          expect(step.line).toBeGreaterThanOrEqual(1);
          expect(step.line).toBeLessThanOrEqual(result.codeLines.length);
          expect(step.explanation.length).toBeGreaterThan(0);
        }
      },
    );

    it('swaps a and b cleanly in sequential template', () => {
      const result = buildControlFlowTrace({
        ...DEFAULT_CONTROL_FLOW_PARAMS,
        template: 'sequential',
      });
      const last = result.steps[result.steps.length - 1];
      expect(last.vars.a).toBe('28');
      expect(last.vars.b).toBe('12');
      expect(last.vars.avg).toBe('20.0');
      expect(last.output).toEqual(['a=28, b=12, avg=20.0']);
    });

    it.each([
      [95, 'A'],
      [82, 'B'],
      [75, 'C'],
      [50, 'D'],
    ])('assigns exact grade for score %i -> %s', (score, expectedGrade) => {
      const result = buildControlFlowTrace({
        ...DEFAULT_CONTROL_FLOW_PARAMS,
        template: 'selection',
        score,
      });
      const last = result.steps[result.steps.length - 1];
      expect(last.vars.grade).toBe(`"${expectedGrade}"`);
      expect(last.output[0]).toContain(`등급 ${expectedGrade}`);
    });

    it('sums evens with continue and stops early with break when total >= 20', () => {
      const normal = buildControlFlowTrace({
        ...DEFAULT_CONTROL_FLOW_PARAMS,
        template: 'loop',
        limit: 6,
      });
      expect(normal.steps[normal.steps.length - 1].vars.total).toBe('12');

      const early = buildControlFlowTrace({
        ...DEFAULT_CONTROL_FLOW_PARAMS,
        template: 'loop',
        limit: 10,
      });
      const lastEarly = early.steps[early.steps.length - 1];
      expect(lastEarly.vars.total).toBe('20');
      expect(lastEarly.vars.i).toBe('8');
    });

    it('outputs rows lines of length cols with checkerboard pattern in nested-loop', () => {
      const result = buildControlFlowTrace({
        ...DEFAULT_CONTROL_FLOW_PARAMS,
        template: 'nested-loop',
        rows: 4,
        cols: 5,
      });
      const last = result.steps[result.steps.length - 1];
      expect(last.output).toHaveLength(4);
      for (const line of last.output) {
        expect(line).toHaveLength(5);
      }
      expect(last.output[0]).toBe('★·★·★');
      expect(last.output[1]).toBe('·★·★·');
    });
  });

  describe('types-and-arrays', () => {
    it('inspectFloat64Bits(0.1) returns exact 1+11+52 = 64 bits', () => {
      const info = inspectFloat64Bits(0.1);
      expect(info.signBit).toBe(0);
      expect(info.exponentBits).toBe('01111111011');
      expect(info.exponentBits).toHaveLength(11);
      expect(info.mantissaBits).toHaveLength(52);
      expect(
        1 + info.exponentBits.length + info.mantissaBits.length,
      ).toBe(64);
      expect(info.biasedExponent).toBe(1019);
      expect(info.unbiasedExponent).toBe(-4);
      expect(info.exactDecimalString).toBe(
        '0.1000000000000000055511151231257827021181583404541015625',
      );
    });

    it('guards -0, 0, Infinity, and NaN in inspectFloat64Bits', () => {
      expect(inspectFloat64Bits(0).kind).toBe('zero');
      expect(inspectFloat64Bits(-0).signBit).toBe(1);
      expect(inspectFloat64Bits(-0).kind).toBe('negative-zero');
      expect(inspectFloat64Bits(Number.POSITIVE_INFINITY).kind).toBe('infinity');
      expect(inspectFloat64Bits(Number.NEGATIVE_INFINITY).exactDecimalString).toBe('-Infinity');
      expect(inspectFloat64Bits(Number.NaN).kind).toBe('nan');
      expect(inspectFloat64Bits(Number.NaN).unbiasedExponent).toBeNull();
    });

    it('detects 0.1 + 0.2 float drift vs exact 0.25 + 0.5 sum', () => {
      const drift = compareFloatAddition(0.1, 0.2);
      expect(drift.expectedDecimalString).toBe('0.3');
      expect(drift.strictEqual).toBe(false);
      expect(drift.withinEpsilon).toBe(true);
      expect(drift.absError).toBeGreaterThan(0);

      const subDrift = compareFloatAddition(0.3, -0.1);
      expect(subDrift.expectedDecimalString).toBe('0.2');
      expect(subDrift.strictEqual).toBe(false);
      expect(subDrift.withinEpsilon).toBe(true);

      const exact = compareFloatAddition(0.25, 0.5);
      expect(exact.expectedDecimalString).toBe('0.75');
      expect(exact.strictEqual).toBe(true);
      expect(exact.withinEpsilon).toBe(true);
      expect(exact.absError).toBe(0);
    });

    it('evaluates cast safely for valid and invalid inputs', () => {
      const bad = evaluateCastAndOps('hello', 'int');
      expect(bad.ok).toBe(false);
      expect(bad.errorType).toBe('ValueError');
      expect(bad.errorMessage).toContain('ValueError');

      const good = evaluateCastAndOps('42', 'int');
      expect(good.ok).toBe(true);
      expect(good.numericValue).toBe(42);
      expect(good.outputDisplay).toBe('42');
      expect(good.concatVsAdd.strResult).toBe('"421"');
      expect(good.concatVsAdd.numResult).toBe('43');

      const decimalInt = evaluateCastAndOps('3.14', 'int');
      expect(decimalInt.ok).toBe(false);
      expect(decimalInt.errorType).toBe('ValueError');

      const zeroBool = evaluateCastAndOps('0', 'bool');
      expect(zeroBool.ok).toBe(true);
      expect(zeroBool.outputDisplay).toBe('True');

      const emptyBool = evaluateCastAndOps('', 'bool');
      expect(emptyBool.outputDisplay).toBe('False');
    });

    it('traces every 2D array cell once with stride 1 (row-major) vs stride cols (col-major)', () => {
      const rows = 3;
      const cols = 4;
      const rm = traceArray2DTraversal(rows, cols, 'row-major');
      expect(rm.steps).toHaveLength(rows * cols);
      expect(rm.nominalStride).toBe(1);
      expect(rm.nonContiguousJumps).toBe(0);
      expect(new Set(rm.steps.map((s) => s.linearIndex)).size).toBe(rows * cols);
      for (let i = 1; i < rm.steps.length; i += 1) {
        expect(rm.steps[i].stride).toBe(1);
      }

      const cm = traceArray2DTraversal(rows, cols, 'col-major');
      expect(cm.steps).toHaveLength(rows * cols);
      expect(cm.nominalStride).toBe(cols);
      expect(cm.nonContiguousJumps).toBeGreaterThan(0);
      expect(new Set(cm.steps.map((s) => s.linearIndex)).size).toBe(rows * cols);
      expect(cm.steps[1].stride).toBe(cols);
      expect(cm.steps[1].row).toBe(1);
      expect(cm.steps[1].col).toBe(0);
    });
  });

  describe('oop-instances', () => {
    it('mutates independent instances without touching siblings', () => {
      const initial = createDefaultInstances('library-card', 2, false);
      const updated = invokeMethod(initial, initial[0].id, 'borrow', false);
      expect(updated[0].privateValue).toBe(2);
      expect(updated[1].privateValue).toBe(1);
      expect(updated[1]).toBe(initial[1]);
    });

    it('enforces encapsulation by rejecting invalid loans and balances', () => {
      let cards = createDefaultInstances('library-card', 1, false);
      cards = invokeMethod(cards, cards[0].id, 'invalidLoan', false);
      expect(cards[0].lastRejected).toBe(true);
      expect(cards[0].privateValue).toBe(1);

      // Exceed max limit (3)
      cards = invokeMethod(cards, cards[0].id, 'borrow', false); // 2
      cards = invokeMethod(cards, cards[0].id, 'borrow', false); // 3
      cards = invokeMethod(cards, cards[0].id, 'borrow', false); // rejected
      expect(cards[0].lastRejected).toBe(true);
      expect(cards[0].privateValue).toBe(3);

      let accs = createDefaultInstances('bank-account', 1, false);
      accs = invokeMethod(accs, accs[0].id, 'invalidDeposit', false);
      expect(accs[0].lastRejected).toBe(true);
      expect(accs[0].privateValue).toBe(10000);
      accs = invokeMethod(accs, accs[0].id, 'withdraw', false); // 2000
      accs = invokeMethod(accs, accs[0].id, 'withdraw', false); // rejected (< 8000)
      expect(accs[0].lastRejected).toBe(true);
      expect(accs[0].privateValue).toBe(2000);
    });

    it('updates aliased pair together while keeping third instance independent', () => {
      const list = createDefaultInstances('bank-account', 3, true);
      expect(list[0].memoryId).toBe('#0x101');
      expect(list[1].memoryId).toBe('#0x101');
      expect(list[2].memoryId).toBe('#0x103');

      const after = invokeMethod(list, list[0].id, 'deposit', true);
      expect(after[0].privateValue).toBe(15000);
      expect(after[1].privateValue).toBe(15000);
      expect(after[2].privateValue).toBe(10000);

      const afterSecond = invokeMethod(after, after[1].id, 'deposit', true);
      expect(afterSecond[0].privateValue).toBe(20000);
      expect(afterSecond[1].privateValue).toBe(20000);
    });

    it('produces distinct polymorphic output for base class vs inherited subclass', () => {
      const cards = createDefaultInstances('library-card', 2, false);
      const step1 = invokeMethod(cards, cards[0].id, 'describe', false);
      const step2 = invokeMethod(step1, step1[1].id, 'describe', false);
      expect(step2[0].lastOutput).toContain('LibraryCard');
      expect(step2[1].lastOutput).toContain('VIPCard');
      expect(step2[0].lastOutput).not.toBe(step2[1].lastOutput);

      const heroes = createDefaultInstances('game-character', 2, false);
      const h1 = invokeMethod(heroes, heroes[0].id, 'action', false);
      const h2 = invokeMethod(h1, h1[1].id, 'action', false);
      expect(h2[0].lastOutput).toContain('기본 검 공격');
      expect(h2[1].lastOutput).toContain('얼음 마법');
    });

    it('clamps addInstance / removeInstance between 1 and 4', () => {
      let list = createDefaultInstances('library-card', 1, false);
      expect(removeInstance(list)).toHaveLength(1);
      list = addInstance(list, 'library-card');
      list = addInstance(list, 'library-card');
      list = addInstance(list, 'library-card');
      expect(list).toHaveLength(4);
      expect(addInstance(list, 'library-card')).toHaveLength(4);
    });
  });

  describe('prototype-safe param parsers', () => {
    it('ignores prototype-inherited properties across all 3 parsers', () => {
      const cfProto = { template: 'selection', score: 12, rows: 5, cols: 5, limit: 9 };
      const cfObj = Object.create(cfProto) as Record<string, unknown>;
      expect(parseControlFlowParams(cfObj)).toEqual(DEFAULT_CONTROL_FLOW_PARAMS);
      expect(parseControlFlowParams(['nested-loop'])).toEqual(DEFAULT_CONTROL_FLOW_PARAMS);

      const taProto = {
        mode: 'arrays-2d',
        floatA: 3.5,
        floatB: 2.5,
        traversal: 'col-major',
        castInput: '99',
        castTarget: 'bool',
      };
      const taObj = Object.create(taProto) as Record<string, unknown>;
      expect(parseTypesArraysParams(taObj)).toEqual(DEFAULT_TYPES_ARRAYS_PARAMS);
      expect(parseTypesArraysParams(null)).toEqual(DEFAULT_TYPES_ARRAYS_PARAMS);

      const oopProto = { instanceCount: 4, blueprint: 'bank-account', aliasMode: true };
      const oopObj = Object.create(oopProto) as Record<string, unknown>;
      expect(parseOopParams(oopObj)).toEqual(DEFAULT_OOP_PARAMS);
      expect(parseOopParams('invalid')).toEqual(DEFAULT_OOP_PARAMS);
    });
  });
});

describe('programming-basics-lab components (React.StrictMode)', () => {
  it('control-flow-tracer wires playback, decouples onParamsChange from step ticks, and re-hydrates/re-emits on resetSignal', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn<(p: StepPlaybackState | null) => void>();
    const onSummaryChange = vi.fn<(s: LabExperimentSummary) => void>();

    const baseProps: LabRuntimeProps = {
      presetId: 'control-flow-tracer',
      presentationMode: false,
      resetSignal: 0,
      seed: 42,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };

    const { container, rerender } = render(strictLabElement(baseProps));

    const root = container.querySelector(
      'section[data-lab-id="programming-basics-lab"][data-preset-id="control-flow-tracer"]',
    );
    expect(root).not.toBeNull();

    const latestPlayback = onPlaybackChange.mock.calls.at(-1)?.[0];
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback?.currentStep).toBe(0);
    expect(latestPlayback?.totalSteps).toBeGreaterThan(10);

    const latestSummary = onSummaryChange.mock.calls.at(-1)?.[0];
    expect(latestSummary).toBeDefined();
    if (latestSummary) {
      assertUniqueSummaryLabels(latestSummary);
    }

    // Step tick must NOT trigger onParamsChange
    onParamsChange.mockClear();
    act(() => {
      latestPlayback?.onStepDelta(1);
    });
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]?.currentStep).toBe(1);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Seek back to 0 and increment resetSignal at step 0 with unchanged defaults -> MUST re-emit playback & summary
    act(() => {
      onPlaybackChange.mock.calls.at(-1)?.[0]?.onSeek(0);
    });
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();

    rerender(
      strictLabElement({
        ...baseProps,
        resetSignal: 1,
        initialParams: undefined,
      }),
    );

    expect(onPlaybackChange.mock.calls.at(-1)?.[0]?.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();

    // Re-hydrate non-empty initialParams on Back/Forward (resetSignal 1 -> 2)
    rerender(
      strictLabElement({
        ...baseProps,
        resetSignal: 2,
        initialParams: { template: 'selection', score: 95 },
      }),
    );

    expect(onParamsChange.mock.calls.at(-1)?.[0]).toMatchObject({
      template: 'selection',
      score: 95,
    });
    expect(screen.getAllByText(/95점/).length).toBeGreaterThan(0);
  });

  it('types-and-arrays toggles playback only in arrays-2d mode and switches back to null in float-precision', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn<(p: StepPlaybackState | null) => void>();
    const onSummaryChange = vi.fn<(s: LabExperimentSummary) => void>();

    const baseProps: LabRuntimeProps = {
      presetId: 'types-and-arrays',
      presentationMode: false,
      resetSignal: 0,
      seed: 7,
      initialParams: { mode: 'arrays-2d', traversal: 'row-major' },
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };

    const { rerender } = render(strictLabElement(baseProps));

    const activePlayback = onPlaybackChange.mock.calls.at(-1)?.[0];
    expect(activePlayback).not.toBeNull();
    expect(activePlayback?.totalSteps).toBe(12);

    const arrSummary = onSummaryChange.mock.calls.at(-1)?.[0];
    if (arrSummary) {
      assertUniqueSummaryLabels(arrSummary);
    }

    // Step tick does not fire onParamsChange
    onParamsChange.mockClear();
    act(() => {
      activePlayback?.onStepDelta(2);
    });
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]?.currentStep).toBe(2);
    expect(onParamsChange).not.toHaveBeenCalled();

    // Switch tab from arrays-2d -> float-precision => playback MUST emit null
    fireEvent.click(screen.getByRole('tab', { name: /실수 표현 오차/ }));
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]).toBeNull();
    const floatSummary = onSummaryChange.mock.calls.at(-1)?.[0];
    if (floatSummary) {
      assertUniqueSummaryLabels(floatSummary);
    }

    // Switch to types-and-cast -> unique summary labels & null playback
    fireEvent.click(screen.getByRole('tab', { name: /자료형 · 변환 · 연산자/ }));
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]).toBeNull();
    const castSummary = onSummaryChange.mock.calls.at(-1)?.[0];
    if (castSummary) {
      assertUniqueSummaryLabels(castSummary);
    }

    // Reset with non-empty Back/Forward initialParams to arrays-2d col-major at step 0
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      strictLabElement({
        ...baseProps,
        resetSignal: 1,
        initialParams: { mode: 'arrays-2d', traversal: 'col-major' },
      }),
    );

    expect(onPlaybackChange.mock.calls.at(-1)?.[0]?.currentStep).toBe(0);
    expect(onParamsChange.mock.calls.at(-1)?.[0]).toMatchObject({
      mode: 'arrays-2d',
      traversal: 'col-major',
    });
    expect(onSummaryChange).toHaveBeenCalled();

    // Reset again at step 0 with unchanged totalSteps -> MUST re-emit playback & summary
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      strictLabElement({
        ...baseProps,
        resetSignal: 2,
        initialParams: { mode: 'arrays-2d', traversal: 'col-major' },
      }),
    );
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]?.currentStep).toBe(0);
    expect(onSummaryChange).toHaveBeenCalled();
  });

  it('oop-instances emits null playback, keeps summary labels unique, handles alias toggle and resetSignal', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn<(p: StepPlaybackState | null) => void>();
    const onSummaryChange = vi.fn<(s: LabExperimentSummary) => void>();

    const baseProps: LabRuntimeProps = {
      presetId: 'oop-instances',
      presentationMode: false,
      resetSignal: 0,
      seed: 11,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };

    const { container, rerender } = render(strictLabElement(baseProps));

    expect(
      container.querySelector(
        'section[data-lab-id="programming-basics-lab"][data-preset-id="oop-instances"]',
      ),
    ).not.toBeNull();
    expect(onPlaybackChange.mock.calls.at(-1)?.[0]).toBeNull();

    const summary = onSummaryChange.mock.calls.at(-1)?.[0];
    expect(summary).toBeDefined();
    if (summary) {
      assertUniqueSummaryLabels(summary);
    }

    // Invoke borrow on first card only -> card_1 changes to 2/3, card_2 stays 1/5
    const borrowButtons = screen.getAllByRole('button', { name: /대출 \(\+1\)/ });
    onParamsChange.mockClear();
    fireEvent.click(borrowButtons[0]);
    expect(screen.getByText('2 / 3권')).toBeInTheDocument();
    expect(screen.getByText('1 / 5권')).toBeInTheDocument();
    expect(onParamsChange).not.toHaveBeenCalled();

    // Reset with non-empty initialParams (bank-account + aliasMode)
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      strictLabElement({
        ...baseProps,
        resetSignal: 1,
        initialParams: { blueprint: 'bank-account', instanceCount: 3, aliasMode: true },
      }),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(onParamsChange.mock.calls.at(-1)?.[0]).toEqual({
      blueprint: 'bank-account',
      instanceCount: 3,
      aliasMode: true,
    });
    const cards = Array.from(container.querySelectorAll('article[data-instance-id]'));
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain('#0x101');
    expect(cards[1].textContent).toContain('#0x101');
    expect(cards[2].textContent).toContain('#0x103');

    // Deposit on card 1 updates both aliased cards (15,000원), card 3 stays 10,000원
    const depositButtons = screen.getAllByRole('button', { name: /입금 \(\+5,000\)/ });
    fireEvent.click(depositButtons[0]);
    expect(cards[0].textContent).toContain('15,000원');
    expect(cards[1].textContent).toContain('15,000원');
    expect(cards[2].textContent).toContain('10,000원');

    const rehydratedSummary = onSummaryChange.mock.calls.at(-1)?.[0];
    if (rehydratedSummary) {
      assertUniqueSummaryLabels(rehydratedSummary);
    }
  });
});
