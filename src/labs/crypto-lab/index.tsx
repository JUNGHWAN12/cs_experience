import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LabRuntimeProps } from '../types';
import {
  ClassicalCiphersPreset,
  buildClassicalSummary,
  classicalParamsToRecord,
  computeClassicalOutput,
  parseClassicalParams,
  type ClassicalParams,
} from './presets/ClassicalCiphersPreset';
import {
  ModernCryptoHashPreset,
  buildModernSummary,
  modernParamsToRecord,
  parseModernParams,
  type ModernParams,
} from './presets/ModernCryptoHashPreset';

type CryptoPresetId = 'classical-ciphers' | 'modern-crypto-hash';

interface ScopedState<T> {
  scopeKey: string;
  params: T;
}

function resolvePresetId(presetId: string): CryptoPresetId {
  return presetId === 'modern-crypto-hash'
    ? 'modern-crypto-hash'
    : 'classical-ciphers';
}

export default function CryptoLab(props: LabRuntimeProps) {
  const {
    presetId,
    presentationMode,
    resetSignal,
    seed,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  } = props;

  const activePreset = resolvePresetId(presetId);
  const currentScopeKey = `${activePreset}:${resetSignal}`;

  const [classicalState, setClassicalState] = useState<
    ScopedState<ClassicalParams>
  >(() => ({
    scopeKey: currentScopeKey,
    params: parseClassicalParams(
      activePreset === 'classical-ciphers' ? initialParams : undefined,
    ),
  }));

  const [modernState, setModernState] = useState<ScopedState<ModernParams>>(
    () => ({
      scopeKey: currentScopeKey,
      params: parseModernParams(
        activePreset === 'modern-crypto-hash' ? initialParams : undefined,
      ),
    }),
  );

  const callbacksRef = useRef({
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });
  const initialParamsRef = useRef(initialParams);

  useEffect(() => {
    callbacksRef.current = {
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
    initialParamsRef.current = initialParams;
  });

  useEffect(() => {
    callbacksRef.current.onPlaybackChange?.(null);
    const nextInitial = initialParamsRef.current;

    if (activePreset === 'classical-ciphers') {
      setClassicalState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              params: parseClassicalParams(nextInitial),
            },
      );
    } else {
      setModernState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : {
              scopeKey: currentScopeKey,
              params: parseModernParams(nextInitial),
            },
      );
    }
  }, [activePreset, currentScopeKey]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  const classicalOutput = useMemo(
    () => computeClassicalOutput(classicalState.params),
    [classicalState.params],
  );

  useEffect(() => {
    if (activePreset !== 'classical-ciphers') {
      return;
    }
    if (classicalState.scopeKey !== currentScopeKey) {
      return;
    }
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;
    emitParams(classicalParamsToRecord(classicalState.params), seed);
    emitSummary(
      buildClassicalSummary(classicalState.params, seed, classicalOutput),
    );
  }, [
    activePreset,
    classicalState,
    currentScopeKey,
    resetSignal,
    seed,
    classicalOutput,
  ]);

  useEffect(() => {
    if (activePreset !== 'modern-crypto-hash') {
      return;
    }
    if (modernState.scopeKey !== currentScopeKey) {
      return;
    }
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;
    emitParams(modernParamsToRecord(modernState.params), seed);
    emitSummary(buildModernSummary(modernState.params, seed));
  }, [activePreset, modernState, currentScopeKey, resetSignal, seed]);

  const handleUpdateClassical = useCallback(
    (updater: (prev: ClassicalParams) => ClassicalParams) => {
      setClassicalState((prev) => ({
        scopeKey: prev.scopeKey,
        params: updater(prev.params),
      }));
    },
    [],
  );

  const handleUpdateModern = useCallback(
    (updater: (prev: ModernParams) => ModernParams) => {
      setModernState((prev) => ({
        scopeKey: prev.scopeKey,
        params: updater(prev.params),
      }));
    },
    [],
  );

  return (
    <section
      data-lab-id="crypto-lab"
      data-preset-id={activePreset}
      aria-label="암호화 & 해독 랩"
      className="space-y-5"
    >
      {activePreset === 'classical-ciphers' ? (
        <ClassicalCiphersPreset
          params={classicalState.params}
          presentationMode={presentationMode}
          onUpdate={handleUpdateClassical}
        />
      ) : (
        <ModernCryptoHashPreset
          params={modernState.params}
          presentationMode={presentationMode}
          onUpdate={handleUpdateModern}
        />
      )}
    </section>
  );
}
