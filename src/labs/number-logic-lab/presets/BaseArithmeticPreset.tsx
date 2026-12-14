import { useEffect, useEffectEvent, useState } from 'react';
import { useStepPlayer } from '../../../lib/useStepPlayer';
import type { LabRuntimeProps } from '../../types';
import { convertBase, toTwosComplement, type Base, type BitWidth } from '../engine';
import { bases, calculate, isSigned, operand, operations, parseParams, switchBase } from './arithmetic';
import { field, heading, panel, toggle, useReport } from './shared';

function Steps({ steps, onPlaybackChange }: {
  steps: string[];
  onPlaybackChange: LabRuntimeProps['onPlaybackChange'];
}) {
  const player = useStepPlayer(steps.length);
  const { currentStep, totalSteps, isPlaying, speedMs } = player;
  const publish = useEffectEvent(() => {
    onPlaybackChange?.(totalSteps > 1 ? { ...player, stepLabel: steps[currentStep] } : null);
  });
  const clear = useEffectEvent(() => onPlaybackChange?.(null));
  useEffect(() => { publish(); }, [currentStep, totalSteps, isPlaying, speedMs]);
  useEffect(() => () => clear(), []);
  if (!steps.length) return null;
  return (
    <ol aria-label="연산 단계" className="space-y-1">
      {steps.map((step, i) => (
        <li key={i} aria-current={i === currentStep ? 'step' : undefined}
          className="rounded border-l-4 border-transparent px-2 py-1 aria-[current=step]:border-[#1a4be0] aria-[current=step]:bg-white">
          {i + 1}. {step}
        </li>
      ))}
    </ol>
  );
}

function Complement({ word, bits }: { word: string; bits: BitWidth }) {
  const signed = parseInt(word, 2) - (word[0] === '1' ? 2 ** bits : 0);
  const magnitude = Math.abs(signed);
  const negative = toTwosComplement(-magnitude, bits);
  if (!negative.ok || !magnitude || magnitude === 2 ** (bits - 1)) return null;
  const positive = magnitude.toString(2).padStart(bits, '0');
  const flipped = [...positive].map(bit => bit === '0' ? '1' : '0').join('');
  return (
    <div className="rounded bg-white p-3">
      <h3 className="font-semibold">첫 번째 수로 부호 비교하기</h3>
      <p>+{magnitude}의 맨 앞 비트만 바꾸면 <code>1{positive.slice(1)}</code>이며 값은 {magnitude - 2 ** (bits - 1)}입니다.</p>
      <p>−{magnitude}의 2의 보수 표현</p>
      <p className="font-mono break-words">{positive} → 반전 {flipped} → 1 더하기 {negative.value}</p>
    </div>
  );
}

export default function BaseArithmeticPreset(props: LabRuntimeProps) {
  const [params, setParams] = useState(() => parseParams(props.initialParams));
  const { fromBase, target, value, operation, bits, operandBase, a, b } = params;
  const patch = (change: Partial<typeof params>) => setParams({ ...params, ...change });
  const conversions = bases.map(base => ({
    base,
    // Each input digit can produce several rows of long division.
    conversion: value.length > 256
      ? { ok: false as const, error: '변환할 수는 256자리 이내로 입력하세요.' }
      : convertBase(value, fromBase, base),
  }));
  const selected = conversions.find(item => item.base === target)!.conversion;
  const left = operand(a, params);
  const right = operand(b, params);
  const calculation = !left.ok ? left : !right.ok ? right : calculate(params, left.value, right.value);
  const signed = isSigned(params);
  const bound = 2 ** (signed ? bits - 1 : bits);
  useReport(props, params, {
    presetLabel: '진법 변환과 이진 사칙연산',
    params: [
      { label: '변환할 수', value: `${value} (${fromBase}진수)` },
      { label: '연산', value: `${bits}비트 ${operations[operation]}` },
      { label: '피연산자', value: `${a}, ${b} (${operandBase}진수)` },
    ],
    metrics: [
      ...conversions.flatMap(({ base, conversion }) =>
        conversion.ok ? [{ label: `${base}진수`, value: conversion.value.result }] : []),
      ...(!selected.ok ? [{ label: '변환 오류', value: selected.error }] : []),
      ...(calculation.ok ? calculation.value.metrics : [{ label: '연산 오류', value: calculation.error }]),
    ],
  });

  return (
    <div className={props.presentationMode ? 'space-y-5 text-xl' : 'space-y-4'}>
      <section className={panel} aria-label="진법 변환">
        <h2 className={heading}>진법 변환</h2>
        <div className="grid grid-cols-[auto_1fr] gap-3">
          <label>입력 진법
            <select className={field} value={fromBase} onChange={e => {
              const from = Number(e.target.value) as Base;
              patch({ fromBase: from, target: from === 2 ? 10 : 2 });
            }}>
              {bases.map(base => <option key={base} value={base}>{base}진수</option>)}
            </select>
          </label>
          <label className="min-w-0">변환할 수
            <input className={field} value={value} aria-invalid={!selected.ok}
              onChange={e => patch({ value: e.target.value })} />
          </label>
        </div>
        {!selected.ok ? <p role="alert">{selected.error}</p> : (
          <>
            <p className="text-[#595959]">결과를 선택하면 해당 진법으로 바꾸는 과정이 보입니다.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {conversions.map(({ base, conversion }) => (
                <button type="button" key={base} className={toggle + ' py-2'} aria-pressed={target === base}
                  onClick={() => patch({ target: base })}>
                  {base}진수 {target === base && '✓'}
                  <strong className="block font-mono break-all">{conversion.ok && conversion.value.result}</strong>
                </button>
              ))}
            </div>
            <h3 className="font-semibold">{fromBase}진수 → {target}진수 변환 단계</h3>
            <ol aria-label="진법 변환 단계" tabIndex={0}
              className="max-h-52 list-inside list-decimal overflow-auto rounded bg-white p-3 tabular-nums break-words">
              {selected.value.steps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </>
        )}
      </section>
      <section className={panel} aria-label="이진 사칙연산">
        <h2 className={heading}>이진 사칙연산</h2>
        <div className="flex flex-wrap gap-3">
          <label className="grow">연산
            <select className={field} value={operation} onChange={e => patch({ operation: e.target.value as typeof operation })}>
              {Object.entries(operations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="grow">비트 수
            <select className={field} value={bits} onChange={e => patch({ bits: Number(e.target.value) as BitWidth })}>
              <option value="4">4비트</option><option value="8">8비트</option>
            </select>
          </label>
          <label className="grow">피연산자 진법
            <select className={field} value={operandBase} onChange={e => setParams(switchBase(params, Number(e.target.value) as 2 | 10))}>
              <option value="10">10진수</option><option value="2">2진수</option>
            </select>
          </label>
        </div>
        <p className="text-[#595959]">
          {signed ? '부호 있는 정수(2의 보수)' : '부호 없는 정수'} · {signed ? -bound : 0}부터 {bound - 1}까지
          {operandBase === 2 && ' · 빈 앞자리는 0으로 채웁니다.'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(['a', 'b'] as const).map((key, i) => {
            const parsed = i === 0 ? left : right;
            return (
              <div className="min-w-0" key={key}>
                <label>{i === 0 ? '첫 번째 수' : '두 번째 수'}
                  <input className={field} value={params[key]} aria-invalid={!parsed.ok}
                    onChange={e => patch({ [key]: e.target.value })} />
                </label>
                {parsed.ok && <code className="block pt-1 text-center tracking-wider break-all">{parsed.value}</code>}
              </div>
            );
          })}
        </div>
        {!calculation.ok ? <p role="alert">{calculation.error}</p> : (
          <div aria-live="polite" className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {calculation.value.metrics.map(({ label, value }) =>
                <strong key={label} className="rounded border border-[#1a4be0] bg-white px-2 py-1 text-[#1a4be0]">
                  {label} {value}
                </strong>,
              )}
            </div>
            <p>10진수로 확인하기 · {calculation.value.equation}</p>
            {signed && <p className="text-[#595959]">
              {operation === 'add' && '맨 왼쪽 비트 밖으로 넘어간 값이 최상위 자리올림입니다. '}
              계산한 값이 {-bound}부터 {bound - 1}까지의 범위를 벗어나면 오버플로가 발생합니다.
            </p>}
          </div>
        )}
        {signed && left.ok && <Complement word={left.value} bits={bits} />}
        {calculation.ok && <h3 className="font-semibold">2진수 {operations[operation]} 단계</h3>}
        <Steps key={JSON.stringify([operation, operandBase, bits, a, b])}
          steps={calculation.ok ? calculation.value.steps : []} onPlaybackChange={props.onPlaybackChange} />
      </section>
    </div>
  );
}
