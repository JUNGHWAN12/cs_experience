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
import { PlannedLabView } from '../components/PlannedLabView';
import type {
  LabExperimentSummary,
  LabModuleMeta,
  LabRuntimeProps,
  StepPlaybackState,
} from '../labs/types';

const DEFAULT_SEED = 42;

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

  const [playback, setPlayback] = useState<StepPlaybackState | null>(null);
  const [labSummary, setLabSummary] = useState<LabExperimentSummary | null>(
    null,
  );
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

  // Only read/written inside effects and callbacks (never mutated during render).
  const lastSyncedRef = useRef<{
    scopeKey: string;
    p: string | null;
    seed: number;
  }>({
    scopeKey: currentScopeKey,
    p: rawEncodedParams,
    seed: urlSeed,
  });

  // Synchronize external URL changes (lab/preset switch, browser Back/Forward,
  // or completion of a clean reset transition) without churning initialParams
  // on outgoing onParamsChange writes.
  useEffect(() => {
    const scopeChanged = lastSyncedRef.current.scopeKey !== currentScopeKey;
    if (scopeChanged) {
      lastSyncedRef.current = {
        scopeKey: currentScopeKey,
        p: rawEncodedParams,
        seed: urlSeed,
      };
      setPlayback(null);
      setLabSummary(null);
      setWorkspaceState({
        scopeKey: currentScopeKey,
        seed: urlSeed,
        initialParams: decodedUrlParams ?? undefined,
        liveParams: null,
        resetSignal: 0,
        pendingCleanReset: false,
      });
      return;
    }

    if (workspaceState.pendingCleanReset) {
      if (rawEncodedParams === null && rawSeedParam === null) {
        lastSyncedRef.current = {
          scopeKey: currentScopeKey,
          p: null,
          seed: DEFAULT_SEED,
        };
        setWorkspaceState((prev) =>
          prev.pendingCleanReset ? { ...prev, pendingCleanReset: false } : prev,
        );
      }
      return;
    }

    if (
      lastSyncedRef.current.p === rawEncodedParams &&
      lastSyncedRef.current.seed === urlSeed
    ) {
      return;
    }

    // External navigation (e.g., browser Back/Forward to a prior ?p= or empty ?p=)
    lastSyncedRef.current = {
      scopeKey: currentScopeKey,
      p: rawEncodedParams,
      seed: urlSeed,
    };
    setPlayback(null);
    setLabSummary(null);
    setWorkspaceState((prev) => ({
      ...prev,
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
    workspaceState.pendingCleanReset,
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
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('preset', nextPresetId);
          next.delete('p');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleReset = useCallback(() => {
    const needsUrlFlush = rawEncodedParams !== null || rawSeedParam !== null;
    lastSyncedRef.current = {
      scopeKey: currentScopeKey,
      p: null,
      seed: DEFAULT_SEED,
    };
    setPlayback(null);
    setLabSummary(null);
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

      if (
        lastSyncedRef.current.scopeKey === currentScopeKey &&
        lastSyncedRef.current.p === encoded &&
        lastSyncedRef.current.seed === normalized
      ) {
        return;
      }

      lastSyncedRef.current = {
        scopeKey: currentScopeKey,
        p: encoded,
        seed: normalized,
      };

      setWorkspaceState((prev) => ({
        ...prev,
        scopeKey: currentScopeKey,
        seed: normalized,
        liveParams: nextParams,
        pendingCleanReset: false,
      }));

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
      setPlayback(nextPlayback);
    },
    [],
  );

  const handleSummaryChange = useCallback(
    (nextSummary: LabExperimentSummary) => {
      setLabSummary(nextSummary);
    },
    [],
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
    if (labSummary) {
      return {
        ...labSummary,
        seed: labSummary.seed ?? activeSeed,
        reproduceUrl: labSummary.reproduceUrl || shareUrl,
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
    labSummary,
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

  return (
    <LabShell
      lab={lab}
      preset={preset}
      concept={concept}
      presentationMode={presentationMode}
      onTogglePresentation={handleTogglePresentation}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      playback={playback}
      summary={effectiveSummary}
      shareUrl={shareUrl}
    >
      <LabErrorBoundary
        resetKey={`${lab.id}:${preset.id}:${activeResetSignal}`}
        onReset={handleReset}
      >
        <Suspense
          fallback={
            <div
              role="status"
              className="flex min-h-[280px] items-center justify-center text-base text-[var(--p-muted)]"
            >
              체험 랩을 불러오는 중입니다...
            </div>
          }
        >
          {LazyLab && (
            <LazyLab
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
