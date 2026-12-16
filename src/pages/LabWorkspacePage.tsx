import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ErrorInfo,
  type LazyExoticComponent,
  type ReactNode,
} from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getConceptById } from '../data/curriculum';
import { resolvePresetForLab } from '../data/conceptLabMap';
import { getLabById } from '../labs/registry';
import {
  decodeUrlParams,
  encodeUrlParams,
  normalizeSeed,
} from '../lib/prng';
import { LabShell } from '../components/LabShell';
import { FirstExperiment } from '../labs/explore/FirstExperiment';
import { lessons } from '../labs/explore/lessons';
import { PlannedLabView } from '../components/PlannedLabView';
import type {
  LabExperimentSummary,
  LabModuleMeta,
  LabRuntimeProps,
  StepPlaybackState,
} from '../labs/types';

const DEFAULT_SEED = 42;

function makeUrlKey(
  scopeKey: string,
  p: string | null,
  rawSeed: string | null,
): string {
  return `${scopeKey}|${p ?? ''}|${rawSeed ?? ''}`;
}

/**
 * Module-level cache of React.lazy wrappers keyed by lab.id so lazy lab
 * components keep a stable reference and never remount on re-render.
 */
const lazyLabCache = new Map<
  string,
  LazyExoticComponent<ComponentType<LabRuntimeProps>>
>();

function getLazyLabComponent(
  lab: LabModuleMeta,
): LazyExoticComponent<ComponentType<LabRuntimeProps>> | null {
  if (!lab.load) {
    return null;
  }
  let cached = lazyLabCache.get(lab.id);
  if (!cached) {
    cached = lazy(lab.load);
    lazyLabCache.set(lab.id, cached);
  }
  return cached;
}

interface LabErrorBoundaryProps {
  resetKey: string;
  onReset: () => void;
  children: ReactNode;
}

interface LabErrorBoundaryState {
  hasError: boolean;
}

class LabErrorBoundary extends Component<
  LabErrorBoundaryProps,
  LabErrorBoundaryState
> {
  state: LabErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): LabErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: LabErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled via fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-6 text-center"
        >
          <p className="text-base font-medium text-[var(--p-ink)]">
            체험 랩 실행 중 오류가 발생했습니다.
          </p>
          <p className="text-base text-[var(--p-muted)]">
            초기화 버튼을 눌러 기본 설정으로 다시 시작해 보세요.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)]"
          >
            기본 설정으로 다시 시작
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface WorkspaceRuntimeState {
  scopeKey: string;
  seed: number;
  initialParams: Record<string, unknown> | undefined;
  liveParams: Record<string, unknown> | null;
  resetSignal: number;
  pendingCleanReset: boolean;
}

interface ScopedValue<T> {
  scopeKey: string;
  value: T;
}

export interface LabWorkspacePageProps {
  onPresentationActiveChange?: (active: boolean) => void;
}

export function LabWorkspacePage({
  onPresentationActiveChange,
}: LabWorkspacePageProps = {}) {
  const { labId } = useParams<{ labId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const lab = labId ? getLabById(labId) : undefined;
  const preset = lab
    ? resolvePresetForLab(lab.id, searchParams.get('preset'))
    : undefined;

  const currentScopeKey = `${lab?.id ?? ''}:${preset?.id ?? ''}`;
  const rawSeedParam = searchParams.get('seed');
  const urlSeed = normalizeSeed(rawSeedParam, DEFAULT_SEED);
  const rawEncodedParams = searchParams.get('p');
  const decodedUrlParams = useMemo(
    () => decodeUrlParams(rawEncodedParams),
    [rawEncodedParams],
  );
  const validEncodedP =
    rawEncodedParams && decodedUrlParams !== null ? rawEncodedParams : null;

  const rawConceptId = searchParams.get('concept');
  const concept = useMemo(
    () => (rawConceptId ? getConceptById(rawConceptId) : undefined),
    [rawConceptId],
  );

  const presentationMode = searchParams.get('present') === '1';
  const isReadyLab = Boolean(lab && lab.status === 'ready' && lab.load);

  useEffect(() => {
    onPresentationActiveChange?.(isReadyLab && presentationMode);
    return () => {
      onPresentationActiveChange?.(false);
    };
  }, [isReadyLab, presentationMode, onPresentationActiveChange]);

  const [playbackState, setPlaybackState] = useState<
    ScopedValue<StepPlaybackState | null>
  >(() => ({ scopeKey: currentScopeKey, value: null }));
  const [summaryState, setSummaryState] = useState<
    ScopedValue<LabExperimentSummary | null>
  >(() => ({ scopeKey: currentScopeKey, value: null }));
  const [workspaceState, setWorkspaceState] = useState<WorkspaceRuntimeState>(
    () => ({
      scopeKey: currentScopeKey,
      seed: urlSeed,
      initialParams: decodedUrlParams ?? undefined,
      liveParams: null,
      resetSignal: 0,
      pendingCleanReset: false,
    }),
  );

  // Separate URL observation tracking from outgoing self-initiated writes.
  // Never mutated during render (read/written only in effects and callbacks).
  const initialUrlKey = makeUrlKey(
    currentScopeKey,
    rawEncodedParams,
    rawSeedParam,
  );
  const prevObservedRef = useRef<{ scopeKey: string; urlKey: string }>({
    scopeKey: currentScopeKey,
    urlKey: initialUrlKey,
  });
  const pendingUrlKeyRef = useRef<string>(initialUrlKey);
  const lastEmittedRef = useRef<{
    scopeKey: string;
    p: string | null;
    seed: number;
    rawSeed: string | null;
  }>({
    scopeKey: currentScopeKey,
    p: rawEncodedParams,
    seed: urlSeed,
    rawSeed: rawSeedParam,
  });
  const selfWrittenUrlKeysRef = useRef<Set<string>>(new Set());

  // Synchronize ONLY genuine external URL changes (browser Back/Forward or
  // external links). Self-initiated writes from handleParamsChange /
  // handleReset / handleSelectPreset are recognized via selfWrittenUrlKeysRef
  // so child effects running before this parent effect are never clobbered.
  useEffect(() => {
    const observedUrlKey = makeUrlKey(
      currentScopeKey,
      rawEncodedParams,
      rawSeedParam,
    );

    if (prevObservedRef.current.urlKey === observedUrlKey) {
      return;
    }

    const scopeChanged = prevObservedRef.current.scopeKey !== currentScopeKey;
    prevObservedRef.current = {
      scopeKey: currentScopeKey,
      urlKey: observedUrlKey,
    };

    if (scopeChanged) {
      setPlaybackState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : { scopeKey: currentScopeKey, value: null },
      );
      setSummaryState((prev) =>
        prev.scopeKey === currentScopeKey
          ? prev
          : { scopeKey: currentScopeKey, value: null },
      );
    }

    if (selfWrittenUrlKeysRef.current.has(observedUrlKey)) {
      const latestEmittedUrlKey = makeUrlKey(
        lastEmittedRef.current.scopeKey,
        lastEmittedRef.current.p,
        lastEmittedRef.current.rawSeed,
      );
      if (observedUrlKey === latestEmittedUrlKey) {
        selfWrittenUrlKeysRef.current.clear();
        pendingUrlKeyRef.current = observedUrlKey;
      } else {
        selfWrittenUrlKeysRef.current.delete(observedUrlKey);
      }
      setWorkspaceState((prev) => {
        if (prev.scopeKey !== currentScopeKey) {
          return {
            scopeKey: currentScopeKey,
            seed: urlSeed,
            initialParams: decodedUrlParams ?? undefined,
            liveParams: null,
            resetSignal: 0,
            pendingCleanReset: false,
          };
        }
        if (scopeChanged && decodedUrlParams !== null) {
          return {
            ...prev,
            initialParams: decodedUrlParams,
            pendingCleanReset: false,
          };
        }
        return prev.pendingCleanReset
          ? { ...prev, pendingCleanReset: false }
          : prev;
      });
      return;
    }

    // Genuine external URL change (browser Back/Forward or external <Link>).
    if (scopeChanged) {
      const childAlreadyEmittedForNewScope =
        lastEmittedRef.current.scopeKey === currentScopeKey;
      if (!childAlreadyEmittedForNewScope) {
        selfWrittenUrlKeysRef.current.clear();
        pendingUrlKeyRef.current = observedUrlKey;
        lastEmittedRef.current = {
          scopeKey: currentScopeKey,
          p: rawEncodedParams,
          seed: urlSeed,
          rawSeed: rawSeedParam,
        };
        setWorkspaceState({
          scopeKey: currentScopeKey,
          seed: urlSeed,
          initialParams: decodedUrlParams ?? undefined,
          liveParams: null,
          resetSignal: 0,
          pendingCleanReset: false,
        });
      } else if (decodedUrlParams !== null) {
        setWorkspaceState((prev) => ({
          ...prev,
          initialParams: decodedUrlParams,
        }));
      }
      return;
    }

    selfWrittenUrlKeysRef.current.clear();
    pendingUrlKeyRef.current = observedUrlKey;

    // Same scope, external ?p= or ?seed= change (e.g., browser Back to prior
    // params or empty ?p=): clear stale liveParams/playback/summary and notify
    // the lab via resetSignal so it re-hydrates from the restored URL.
    lastEmittedRef.current = {
      scopeKey: currentScopeKey,
      p: rawEncodedParams,
      seed: urlSeed,
      rawSeed: rawSeedParam,
    };
    setPlaybackState({ scopeKey: currentScopeKey, value: null });
    setSummaryState({ scopeKey: currentScopeKey, value: null });
    setWorkspaceState((prev) => ({
      scopeKey: currentScopeKey,
      seed: urlSeed,
      initialParams: decodedUrlParams ?? undefined,
      liveParams: null,
      resetSignal: prev.resetSignal + 1,
      pendingCleanReset: false,
    }));
  }, [
    currentScopeKey,
    rawEncodedParams,
    rawSeedParam,
    urlSeed,
    decodedUrlParams,
  ]);

  const isScopeSynced = workspaceState.scopeKey === currentScopeKey;
  const activeSeed = isScopeSynced ? workspaceState.seed : urlSeed;
  const activeInitialParams = isScopeSynced
    ? workspaceState.initialParams
    : (decodedUrlParams ?? undefined);
  const activeLiveParams = isScopeSynced ? workspaceState.liveParams : null;
  const activeResetSignal = isScopeSynced ? workspaceState.resetSignal : 0;
  const activePendingCleanReset = isScopeSynced
    ? workspaceState.pendingCleanReset
    : false;
  const activePlayback =
    playbackState.scopeKey === currentScopeKey ? playbackState.value : null;
  const activeLabSummary =
    summaryState.scopeKey === currentScopeKey ? summaryState.value : null;

  const handleTogglePresentation = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (next.get('present') === '1') {
          next.delete('present');
        } else {
          next.set('present', '1');
        }
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleSelectPreset = useCallback(
    (nextPresetId: string) => {
      if (!lab) {
        return;
      }
      const resolvedNext = resolvePresetForLab(lab.id, nextPresetId);
      if (!resolvedNext || resolvedNext.id === preset?.id) {
        return;
      }

      const nextScopeKey = `${lab.id}:${resolvedNext.id}`;
      const nextUrlKey = makeUrlKey(nextScopeKey, null, rawSeedParam);

      lastEmittedRef.current = {
        scopeKey: nextScopeKey,
        p: null,
        seed: urlSeed,
        rawSeed: rawSeedParam,
      };
      pendingUrlKeyRef.current = nextUrlKey;
      selfWrittenUrlKeysRef.current.clear();
      selfWrittenUrlKeysRef.current.add(nextUrlKey);

      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('preset', resolvedNext.id);
          next.delete('p');
          return next;
        },
        { replace: true },
      );
    },
    [lab, preset?.id, rawSeedParam, urlSeed, setSearchParams],
  );

  const handleReset = useCallback(() => {
    const needsUrlFlush = rawEncodedParams !== null || rawSeedParam !== null;
    const cleanUrlKey = makeUrlKey(currentScopeKey, null, null);

    lastEmittedRef.current = {
      scopeKey: currentScopeKey,
      p: null,
      seed: DEFAULT_SEED,
      rawSeed: null,
    };
    pendingUrlKeyRef.current = cleanUrlKey;
    selfWrittenUrlKeysRef.current.clear();
    if (needsUrlFlush && prevObservedRef.current.urlKey !== cleanUrlKey) {
      selfWrittenUrlKeysRef.current.add(cleanUrlKey);
    }

    setPlaybackState({ scopeKey: currentScopeKey, value: null });
    setSummaryState({ scopeKey: currentScopeKey, value: null });
    setWorkspaceState((prev) => ({
      scopeKey: currentScopeKey,
      seed: DEFAULT_SEED,
      initialParams: undefined,
      liveParams: null,
      resetSignal: prev.resetSignal + 1,
      pendingCleanReset: needsUrlFlush,
    }));

    if (needsUrlFlush) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('p');
          next.delete('seed');
          return next;
        },
        { replace: true },
      );
    }
  }, [currentScopeKey, rawEncodedParams, rawSeedParam, setSearchParams]);

  const handleParamsChange = useCallback(
    (nextParams: Record<string, unknown>, nextSeed: number) => {
      const normalized = normalizeSeed(String(nextSeed), DEFAULT_SEED);
      let encoded: string | null = null;
      try {
        encoded = encodeUrlParams(nextParams);
      } catch {
        encoded = null;
      }

      const desiredRawSeed = String(normalized);
      if (
        lastEmittedRef.current.scopeKey === currentScopeKey &&
        lastEmittedRef.current.p === encoded &&
        lastEmittedRef.current.seed === normalized &&
        lastEmittedRef.current.rawSeed === desiredRawSeed
      ) {
        return;
      }

      lastEmittedRef.current = {
        scopeKey: currentScopeKey,
        p: encoded,
        seed: normalized,
        rawSeed: desiredRawSeed,
      };

      const nextUrlKey = makeUrlKey(currentScopeKey, encoded, desiredRawSeed);
      if (
        prevObservedRef.current.urlKey !== nextUrlKey ||
        pendingUrlKeyRef.current !== nextUrlKey
      ) {
        selfWrittenUrlKeysRef.current.add(nextUrlKey);
      }
      pendingUrlKeyRef.current = nextUrlKey;

      setWorkspaceState((prev) =>
        prev.scopeKey === currentScopeKey
          ? {
              ...prev,
              seed: normalized,
              liveParams: nextParams,
              pendingCleanReset: false,
            }
          : {
              scopeKey: currentScopeKey,
              seed: normalized,
              initialParams: undefined,
              liveParams: nextParams,
              resetSignal: 0,
              pendingCleanReset: false,
            },
      );

      setSearchParams(
        (prev) => {
          const currentP = prev.get('p');
          const currentSeed = prev.get('seed');
          const desiredSeed = String(normalized);
          if (currentP === encoded && currentSeed === desiredSeed) {
            return prev;
          }
          const next = new URLSearchParams(prev);
          if (encoded) {
            next.set('p', encoded);
          } else {
            next.delete('p');
          }
          next.set('seed', desiredSeed);
          return next;
        },
        { replace: true },
      );
    },
    [currentScopeKey, setSearchParams],
  );

  const handlePlaybackChange = useCallback(
    (nextPlayback: StepPlaybackState | null) => {
      setPlaybackState({ scopeKey: currentScopeKey, value: nextPlayback });
    },
    [currentScopeKey],
  );

  const handleSummaryChange = useCallback(
    (nextSummary: LabExperimentSummary) => {
      setSummaryState({ scopeKey: currentScopeKey, value: nextSummary });
    },
    [currentScopeKey],
  );

  const shareUrl = useMemo(() => {
    if (!lab || !preset) {
      return '';
    }
    const params = new URLSearchParams();
    params.set('preset', preset.id);
    params.set('seed', String(activeSeed));
    const effectiveEncodedP = activePendingCleanReset
      ? null
      : activeLiveParams
        ? (() => {
            try {
              return encodeUrlParams(activeLiveParams);
            } catch {
              return validEncodedP;
            }
          })()
        : validEncodedP;
    if (effectiveEncodedP) {
      params.set('p', effectiveEncodedP);
    }
    if (concept) {
      params.set('concept', concept.id);
    }
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    return `${base}#/lab/${lab.id}?${params.toString()}`;
  }, [
    lab,
    preset,
    activeSeed,
    activePendingCleanReset,
    activeLiveParams,
    validEncodedP,
    concept,
  ]);

  const effectiveSummary = useMemo<LabExperimentSummary | null>(() => {
    if (!lab || !preset) {
      return null;
    }
    if (activeLabSummary) {
      return {
        ...activeLabSummary,
        seed: activeLabSummary.seed ?? activeSeed,
        reproduceUrl: activeLabSummary.reproduceUrl || shareUrl,
      };
    }

    const mergedParams: Record<string, unknown> = {
      ...(preset.defaultParams as Record<string, unknown>),
      ...(activeInitialParams ?? {}),
      ...(activeLiveParams ?? {}),
    };

    return {
      labTitle: lab.title,
      presetLabel: preset.label,
      seed: activeSeed,
      params: Object.entries(mergedParams).map(([key, value]) => ({
        label: key,
        value: Array.isArray(value) ? value.join(', ') : String(value),
      })),
      metrics: [],
      reproduceUrl: shareUrl,
    };
  }, [
    lab,
    preset,
    activeLabSummary,
    activeSeed,
    shareUrl,
    activeInitialParams,
    activeLiveParams,
  ]);

  if (!lab || !preset) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-8 text-center">
        <h1 className="text-2xl font-medium text-[var(--p-ink)]">
          요청한 체험 랩을 찾을 수 없습니다.
        </h1>
        <p className="text-base text-[var(--p-muted)]">
          체험 랩 주소를 다시 확인하거나 전체 체험 랩 목록에서 선택해 주세요.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/labs"
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] bg-[var(--p-action)] px-4 text-[14px] font-medium text-[var(--p-action-ink)] no-underline"
          >
            체험 랩 목록 보기
          </Link>
          <Link
            to="/curriculum"
            className="inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 text-[14px] font-medium text-[var(--p-ink)] no-underline"
          >
            전체 개념 백과
          </Link>
        </div>
      </div>
    );
  }

  if (lab.status === 'planned' || !lab.load) {
    return <PlannedLabView lab={lab} preset={preset} concept={concept} />;
  }

  const LazyLab = getLazyLabComponent(lab);
  const lesson = lessons[preset.id];
  const experimentKey = `${lab.id}:${preset.id}:${activeResetSignal}`;

  return (
    <LabShell
      lab={lab}
      preset={preset}
      concept={concept}
      presentationMode={presentationMode}
      onTogglePresentation={handleTogglePresentation}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      playback={activePlayback}
      summary={effectiveSummary}
      shareUrl={shareUrl}
      intro={lesson && {
        task: lesson.task,
        render: goToMain => (
          <LabErrorBoundary resetKey={experimentKey} onReset={handleReset}>
            <FirstExperiment key={experimentKey} preset={preset} goToMain={goToMain} />
          </LabErrorBoundary>
        ),
      }}
    >
      <LabErrorBoundary
        resetKey={experimentKey}
        onReset={handleReset}
      >
        <Suspense
          fallback={
            <div
              role="status"
              className="flex min-h-[280px] items-center justify-center text-base text-[var(--p-muted)]"
            >
              체험 랩을 불러오는 중입니다…
            </div>
          }
        >
          {LazyLab && (
            <LazyLab
              key={`${lab.id}:${preset.id}`}
              presetId={preset.id}
              conceptId={concept?.id}
              presentationMode={presentationMode}
              resetSignal={activeResetSignal}
              seed={activeSeed}
              initialParams={activeInitialParams}
              onParamsChange={handleParamsChange}
              onPlaybackChange={handlePlaybackChange}
              onSummaryChange={handleSummaryChange}
            />
          )}
        </Suspense>
      </LabErrorBoundary>
    </LabShell>
  );
}

export default LabWorkspacePage;
