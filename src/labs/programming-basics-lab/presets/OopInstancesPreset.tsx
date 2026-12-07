import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  LAB_ID,
  LAB_TITLE,
  OOP_BLUEPRINTS,
  PRESET_LABELS,
  addInstance,
  createDefaultInstances,
  invokeMethod,
  parseOopParams,
  removeInstance,
  syncAliasInstances,
  type OopBlueprintId,
  type OopInstance,
  type OopParams,
} from '../engine';

interface ScopedState {
  resetSignal: number;
  propSeed: number;
  params: OopParams;
  instances: OopInstance[];
}

const BLUEPRINT_IDS: readonly OopBlueprintId[] = [
  'library-card',
  'game-character',
  'bank-account',
];

function toRecord(p: OopParams): Record<string, unknown> {
  return {
    instanceCount: p.instanceCount,
    blueprint: p.blueprint,
    aliasMode: p.aliasMode,
  };
}

function formatPrivateValue(inst: OopInstance): string {
  if (inst.privateAttrName === '_balance') {
    return `${inst.privateValue.toLocaleString('ko-KR')}원`;
  }
  if (inst.privateAttrName === '_loans') {
    return `${inst.privateValue} / ${inst.limitValue}권`;
  }
  return `${inst.privateValue} / ${inst.limitValue}`;
}

function buildSummary(
  params: OopParams,
  seed: number,
  instances: readonly OopInstance[],
): LabExperimentSummary {
  const spec = OOP_BLUEPRINTS[params.blueprint];
  const uniqueMemoryCount = new Set(instances.map((i) => i.memoryId)).size;
  const totalCalls = instances.reduce((acc, i) => acc + i.callCount, 0);
  const rejectedCount = instances.filter((i) => i.lastRejected).length;
  const subclassCount = instances.filter((i) => i.isSubclass).length;

  return {
    labTitle: LAB_TITLE,
    presetLabel: PRESET_LABELS['oop-instances'],
    seed,
    params: [
      { label: '클래스 설계도', value: `${spec.title} (${spec.baseClass})` },
      { label: '인스턴스 변수 수', value: `${instances.length}개` },
      {
        label: '참조 별칭(b = a)',
        value: params.aliasMode ? '켜짐 (같은 주소 공유)' : '꺼짐 (독립 인스턴스)',
      },
    ],
    metrics: [
      { label: '실제 메모리 객체 수', value: `${uniqueMemoryCount}개` },
      { label: '상속 서브클래스 인스턴스', value: `${subclassCount}개` },
      { label: '누적 메서드 호출', value: `${totalCalls}회` },
      { label: '캡슐화 거부 상태', value: `${rejectedCount}개` },
    ],
    observationNote: params.aliasMode && instances.length >= 2
      ? `참조 별칭 모드: ${instances[0].varName}와 ${instances[1].varName}가 같은 주소(${instances[0].memoryId})를 가리켜 한쪽 변경이 즉시 반영됩니다.`
      : `${spec.baseClass} 및 상속 클래스 ${spec.subClass}로 독립 인스턴스 ${uniqueMemoryCount}개를 운용 중입니다.`,
    reproduceUrl: '',
  };
}

export default function OopInstancesPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const [state, setState] = useState<ScopedState>(() => {
    const parsed = parseOopParams(initialParams);
    return {
      resetSignal,
      propSeed: seed,
      params: parsed,
      instances: createDefaultInstances(
        parsed.blueprint,
        parsed.instanceCount,
        parsed.aliasMode,
      ),
    };
  });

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
        const parsed = parseOopParams(nextInitial);
        return {
          resetSignal,
          propSeed: seed,
          params: parsed,
          instances: createDefaultInstances(
            parsed.blueprint,
            parsed.instanceCount,
            parsed.aliasMode,
          ),
        };
      }
      if (prev.propSeed !== seed) {
        return { ...prev, propSeed: seed };
      }
      return prev;
    });
  }, [resetSignal, seed]);

  const isStateSynced =
    state.resetSignal === resetSignal && state.propSeed === seed;
  const { params, instances } = state;
  const spec = OOP_BLUEPRINTS[params.blueprint];

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(null);
  }, [resetSignal, state.resetSignal, isStateSynced]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onParamsChange(toRecord(state.params), state.propSeed);
  }, [state.params, state.resetSignal, state.propSeed, resetSignal, seed, isStateSynced]);

  const summary = useMemo(
    () => buildSummary(state.params, state.propSeed, state.instances),
    [state.params, state.propSeed, state.instances],
  );

  useEffect(() => {
    if (!isStateSynced) {
      return;
    }
    callbacksRef.current.onSummaryChange(summary);
  }, [summary, resetSignal, state.resetSignal, seed, isStateSynced]);

  const handleSelectBlueprint = useCallback((nextBp: OopBlueprintId) => {
    setState((prev) => {
      if (prev.params.blueprint === nextBp) {
        return prev;
      }
      const nextParams: OopParams = { ...prev.params, blueprint: nextBp };
      return {
        ...prev,
        params: nextParams,
        instances: createDefaultInstances(
          nextBp,
          nextParams.instanceCount,
          nextParams.aliasMode,
        ),
      };
    });
  }, []);

  const handleAdd = useCallback(() => {
    setState((prev) => {
      const nextInstances = addInstance(
        prev.instances,
        prev.params.blueprint,
        prev.params.aliasMode,
      );
      if (nextInstances.length === prev.instances.length) {
        return prev;
      }
      return {
        ...prev,
        params: { ...prev.params, instanceCount: nextInstances.length },
        instances: nextInstances,
      };
    });
  }, []);

  const handleRemove = useCallback((id?: string) => {
    setState((prev) => {
      const nextInstances = removeInstance(
        prev.instances,
        id,
        prev.params.aliasMode,
      );
      if (nextInstances.length === prev.instances.length) {
        return prev;
      }
      return {
        ...prev,
        params: { ...prev.params, instanceCount: nextInstances.length },
        instances: nextInstances,
      };
    });
  }, []);

  const handleToggleAlias = useCallback(() => {
    setState((prev) => {
      const nextAlias = !prev.params.aliasMode;
      const nextInstances = nextAlias
        ? syncAliasInstances(prev.instances, true)
        : createDefaultInstances(
            prev.params.blueprint,
            prev.instances.length,
            false,
          );
      return {
        ...prev,
        params: { ...prev.params, aliasMode: nextAlias },
        instances: nextInstances,
      };
    });
  }, []);

  const handleInvoke = useCallback((id: string, methodId: string) => {
    setState((prev) => ({
      ...prev,
      instances: invokeMethod(prev.instances, id, methodId, prev.params.aliasMode),
    }));
  }, []);

  return (
    <section
      data-lab-id={LAB_ID}
      data-preset-id="oop-instances"
      className="space-y-5 text-[#111111]"
    >
      {/* 상단 제어 바 */}
      <div className="rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-[#111111]">
            클래스 설계도 선택
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleAdd}
              disabled={instances.length >= 4}
              className="min-h-[44px] rounded-lg bg-[#1a4be0] px-3.5 text-[14px] font-medium text-[#ffffff] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              인스턴스 추가 ({instances.length}/4)
            </button>
            <button
              type="button"
              onClick={() => handleRemove()}
              disabled={instances.length <= 1}
              className="min-h-[44px] rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#ffffff] px-3.5 text-[14px] font-medium text-[#111111] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              마지막 제거
            </button>
            <button
              type="button"
              aria-pressed={params.aliasMode}
              onClick={handleToggleAlias}
              className={`min-h-[44px] rounded-lg px-3.5 text-[14px] font-medium cursor-pointer ${
                params.aliasMode
                  ? 'bg-[#111111] text-[#ffffff]'
                  : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]'
              }`}
            >
              참조 별칭 ({spec.varPrefix}_2 = {spec.varPrefix}_1):{' '}
              {params.aliasMode ? '켜짐' : '꺼짐'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {BLUEPRINT_IDS.map((id) => {
            const bp = OOP_BLUEPRINTS[id];
            const active = params.blueprint === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectBlueprint(id)}
                className={`min-h-[44px] rounded-lg px-3 py-2 text-left text-[14px] font-medium cursor-pointer ${
                  active
                    ? 'bg-[#1a4be0] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#111111] border border-[rgba(17,17,17,0.12)] hover:bg-[#e9edf7]'
                }`}
              >
                {bp.title} ({bp.baseClass})
              </button>
            );
          })}
        </div>

        <p className={presentationMode ? 'text-[17px] text-[#595959]' : 'text-base text-[#595959]'}>
          하나의 클래스 설계도로 서로 다른 메모리 주소를 가진 인스턴스를 만들고, 캡슐화·상속·다형성과 참조 별칭(b = a)의 차이를 실험합니다.
        </p>

        {/* 설계도 요약 (속성·생성자·캡슐화·상속·다형성) */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[rgba(17,17,17,0.12)] bg-[#ffffff] p-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <p className="font-mono text-[14px] font-semibold text-[#1a4be0]">
              class {spec.baseClass} / class {spec.subClass}
            </p>
            <p className="font-mono text-[13px] text-[#111111]">
              생성자: def {spec.constructorSig}
            </p>
            <p className="text-[14px] text-[#595959]">
              비공개 속성: <strong className="font-mono text-[#111111]">{spec.privateField}</strong>
            </p>
          </div>
          <ul className="m-0 list-none space-y-1 p-0 text-[13px] text-[#595959]">
            <li>
              <strong className="text-[#111111]">캡슐화:</strong> {spec.encapsulationRule}
            </li>
            <li>
              <strong className="text-[#111111]">상속:</strong> {spec.inheritanceNote}
            </li>
            <li>
              <strong className="text-[#111111]">다형성:</strong> {spec.polymorphismNote}
            </li>
          </ul>
        </div>
      </div>

      {/* 참조 별칭 안내 배너 */}
      {params.aliasMode && instances.length >= 2 && (
        <div className="rounded-xl border border-[#1a4be0] bg-[#e9edf7] p-3 text-base text-[#111111]">
          <strong className="font-mono text-[#1a4be0]">
            {instances[1].varName} = {instances[0].varName}
          </strong>{' '}
          상태입니다. 두 변수가 같은 메모리 객체(
          <span className="font-mono font-medium">{instances[0].memoryId}</span>
          )를 공유하므로 한쪽 메서드를 호출하면 다른 쪽도 함께 바뀝니다.
        </div>
      )}

      {/* 인스턴스 카드 목록 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {instances.map((inst, idx) => {
          const isAliased = params.aliasMode && instances.length >= 2 && idx <= 1;
          return (
            <article
              key={inst.id}
              data-instance-id={inst.id}
              className={`rounded-xl bg-[#ffffff] p-4 space-y-3 ${
                isAliased
                  ? 'ring-2 ring-inset ring-[#1a4be0]'
                  : 'border border-[rgba(17,17,17,0.12)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-mono text-[16px] font-semibold text-[#111111]">
                    {inst.varName}
                  </h3>
                  <span className="rounded bg-[#e9edf7] px-2 py-0.5 font-mono text-[13px] font-medium text-[#1a4be0]">
                    {inst.memoryId}
                  </span>
                  {isAliased && idx === 1 && (
                    <span className="rounded bg-[#111111] px-2 py-0.5 text-[13px] text-[#ffffff]">
                      별칭 (= {instances[0].varName})
                    </span>
                  )}
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[13px] ${
                    inst.isSubclass
                      ? 'bg-[#dbe5ff] font-medium text-[#1a4be0]'
                      : 'bg-[#f4f4f4] text-[#595959]'
                  }`}
                >
                  {inst.isSubclass ? `${inst.className} (상속)` : inst.className}
                </span>
              </div>

              {/* 속성 테이블 */}
              <div className="overflow-x-auto rounded-lg border border-[rgba(17,17,17,0.12)] bg-[#f4f4f4] p-3">
                <dl className="m-0 grid grid-cols-2 gap-2 text-[14px]">
                  <div>
                    <dt className="text-[13px] text-[#595959]">소유자 (owner)</dt>
                    <dd className="m-0 font-medium text-[#111111]">{inst.ownerLabel}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[13px] text-[#595959]">
                      {inst.privateAttrName} (비공개)
                    </dt>
                    <dd className="m-0 font-mono font-semibold tabular-nums text-[#1a4be0]">
                      {formatPrivateValue(inst)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="font-mono text-[13px] text-[#595959]">
                      {inst.secondaryAttrName}
                    </dt>
                    <dd className="m-0 text-[14px] text-[#111111]">
                      {inst.secondaryValue}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 메서드 호출 버튼 */}
              <div className="grid grid-cols-2 gap-2">
                {spec.methods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleInvoke(inst.id, m.id)}
                    className={`min-h-[44px] rounded-lg px-2.5 py-2 text-left text-[13px] font-medium cursor-pointer transition-colors ${
                      m.kind === 'poly'
                        ? 'bg-[#e9edf7] text-[#1a4be0] hover:bg-[#dbe5ff]'
                        : m.kind === 'guard'
                          ? 'border border-[#111111] bg-[#ffffff] text-[#111111] hover:bg-[#f4f4f4]'
                          : 'border border-[rgba(17,17,17,0.12)] bg-[#ffffff] text-[#111111] hover:bg-[#f4f4f4]'
                    }`}
                  >
                    <div>{m.label}</div>
                    <div className="font-mono text-[13px] break-all">
                      .{m.signature}
                    </div>
                  </button>
                ))}
              </div>

              {/* 최근 호출 결과 */}
              <div
                aria-live="polite"
                className={`rounded-lg p-3 ${
                  inst.lastRejected
                    ? 'border border-[#111111] bg-[#f4f4f4]'
                    : 'bg-[#e9edf7]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-[13px]">
                  <span className="font-mono text-[#595959]">
                    {inst.varName}.{inst.lastCall}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[13px] font-medium ${
                      inst.lastRejected
                        ? 'bg-[#111111] text-[#ffffff]'
                        : 'bg-[#1a4be0] text-[#ffffff]'
                    }`}
                  >
                    {inst.lastRejected ? '캡슐화 거부' : `호출 ${inst.callCount}회`}
                  </span>
                </div>
                <p
                  className={`mt-1 break-all text-[#111111] ${
                    presentationMode ? 'text-[16px]' : 'text-[14px]'
                  }`}
                >
                  {inst.lastOutput}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
