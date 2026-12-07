import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Cable,
  Globe,
  Laptop,
  Network,
  Radio,
  RefreshCw,
  Router,
  Wifi,
} from 'lucide-react';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  ALL_MEDIA,
  MAX_DISTANCE_M,
  MAX_INTERFERENCE,
  MAX_OBSTACLES,
  MAX_PAYLOAD_MB,
  MEDIUM_SPECS,
  MIN_DISTANCE_M,
  MIN_INTERFERENCE,
  MIN_OBSTACLES,
  MIN_PAYLOAD_MB,
  NETWORK_DEVICES,
  PACKET_BURST_COUNT,
  UTP_SPEC_MAX_M,
  compareAllMedia,
  computeNextSeed,
  parseWiredWirelessParams,
  type MediumSimulationResult,
  type NetworkDeviceId,
  type WiredWirelessParams,
} from '../engine';

interface ScopedWiredState {
  scopeKey: string;
  params: WiredWirelessParams;
}

function toRecord(params: WiredWirelessParams): Record<string, unknown> {
  return {
    medium: params.medium,
    distanceM: params.distanceM,
    obstacles: params.obstacles,
    interference: params.interference,
    payloadMb: params.payloadMb,
  };
}

function formatThroughput(mbps: number): string {
  if (mbps <= 0) {
    return '0';
  }
  if (mbps >= 1000) {
    return Math.round(mbps).toLocaleString('ko-KR');
  }
  if (mbps >= 10) {
    return mbps.toFixed(1);
  }
  return mbps.toFixed(2);
}

function formatTransferTime(seconds: number | null): string {
  if (seconds === null) {
    return '전송 불가';
  }
  if (seconds < 1) {
    return `${Math.round(seconds * 1000)} ms`;
  }
  if (seconds < 60) {
    return `${seconds.toFixed(2)}초`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  return `${mins}분 ${rem.toFixed(1)}초`;
}

function logScaleRatio(mbps: number): number {
  if (mbps <= 0) {
    return 0;
  }
  // Maps 0..10000 Mbps onto 0..1 smoothly so BLE (0.5~2 Mbps) and Fiber (~9500 Mbps) are both legible.
  const maxLog = Math.log10(1 + 10000);
  return Math.min(1, Math.max(0.03, Math.log10(1 + mbps) / maxLog));
}

function renderDeviceIcon(id: NetworkDeviceId) {
  const cls = 'h-5 w-5 shrink-0';
  switch (id) {
    case 'nic':
      return <Laptop className={cls} aria-hidden="true" />;
    case 'ap':
      return <Wifi className={cls} aria-hidden="true" />;
    case 'switch':
      return <Network className={cls} aria-hidden="true" />;
    case 'router':
      return <Router className={cls} aria-hidden="true" />;
    case 'gateway':
      return <Globe className={cls} aria-hidden="true" />;
  }
}

function buildSummary(
  params: WiredWirelessParams,
  seed: number,
  selected: MediumSimulationResult,
): LabExperimentSummary {
  const spec = MEDIUM_SPECS[params.medium];
  return {
    labTitle: '네트워크 & 패킷 라우팅 랩',
    presetLabel: '유선 · 무선 통신 지연과 손실 비교',
    seed,
    params: [
      { label: '선택 매체', value: `${spec.label} (${spec.categoryLabel})` },
      { label: '전송 거리', value: `${params.distanceM} m` },
      { label: '콘크리트 벽 장애물', value: `${params.obstacles}개` },
      { label: '전파 간섭', value: `${params.interference}%` },
      { label: '전송 파일 크기', value: `${params.payloadMb} MB` },
    ],
    metrics: [
      { label: '신호 세기', value: `${selected.signalStrengthPct.toFixed(1)}%` },
      {
        label: '유효 속도',
        value: `${formatThroughput(selected.effectiveThroughputMbps)} Mbps`,
      },
      {
        label: '왕복 지연 (RTT)',
        value: selected.reachable ? `${selected.rttMs.toFixed(1)} ms` : '연결 끊김',
      },
      { label: '패킷 손실률', value: `${selected.lossRatePct.toFixed(1)}%` },
      {
        label: '예상 전송 시간',
        value: formatTransferTime(selected.transferSeconds),
      },
      {
        label: '20패킷 전송 결과',
        value: `${selected.deliveredCount} / ${PACKET_BURST_COUNT} 도착`,
      },
    ],
    observationNote: `${spec.label}(${spec.categoryLabel}) · 거리 ${params.distanceM}m · 벽 ${params.obstacles}개 · 간섭 ${params.interference}% 조건: ${selected.note}`,
    reproduceUrl: '',
  };
}

export default function WiredWirelessPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `wired-wireless:${resetSignal}`;

  const [state, setState] = useState<ScopedWiredState>(() => ({
    scopeKey: currentScopeKey,
    params: parseWiredWirelessParams(initialParams),
  }));
  const [seedState, setSeedState] = useState<{
    scopeKey: string;
    propSeed: number;
    effectiveSeed: number;
  }>(() => ({
    scopeKey: currentScopeKey,
    propSeed: seed,
    effectiveSeed: seed,
  }));
  const [selectedDeviceId, setSelectedDeviceId] =
    useState<NetworkDeviceId>('router');

  const callbacksRef = useRef({
    seed,
    initialParams,
    onParamsChange,
    onPlaybackChange,
    onSummaryChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      seed,
      initialParams,
      onParamsChange,
      onPlaybackChange,
      onSummaryChange,
    };
  });

  useEffect(() => {
    callbacksRef.current.onPlaybackChange?.(null);
  }, [currentScopeKey]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    setState((prev) =>
      prev.scopeKey === currentScopeKey
        ? prev
        : {
            scopeKey: currentScopeKey,
            params: parseWiredWirelessParams(callbacksRef.current.initialParams),
          },
    );
    setSelectedDeviceId('router');
  }, [currentScopeKey]);

  useEffect(() => {
    setSeedState((prev) =>
      prev.scopeKey === currentScopeKey && prev.propSeed === seed
        ? prev
        : {
            scopeKey: currentScopeKey,
            propSeed: seed,
            effectiveSeed: seed,
          },
    );
  }, [currentScopeKey, seed]);

  const params = state.params;
  const effectiveSeed =
    seedState.scopeKey === currentScopeKey && seedState.propSeed === seed
      ? seedState.effectiveSeed
      : seed;

  const allResults = useMemo(
    () =>
      compareAllMedia(
        params.distanceM,
        params.obstacles,
        params.interference,
        params.payloadMb,
        effectiveSeed,
      ),
    [
      params.distanceM,
      params.obstacles,
      params.interference,
      params.payloadMb,
      effectiveSeed,
    ],
  );

  const selectedResult = useMemo(
    () =>
      allResults.find((item) => item.medium === params.medium) ?? allResults[0],
    [allResults, params.medium],
  );

  useEffect(() => {
    if (
      state.scopeKey !== currentScopeKey ||
      seedState.scopeKey !== currentScopeKey ||
      seedState.propSeed !== seed
    ) {
      return;
    }
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;
    emitParams(toRecord(state.params), seedState.effectiveSeed);
    emitSummary(
      buildSummary(state.params, seedState.effectiveSeed, selectedResult),
    );
  }, [state, seedState, currentScopeKey, seed, selectedResult]);

  const updateParams = useCallback(
    (updater: (prev: WiredWirelessParams) => WiredWirelessParams) => {
      setState((prev) => ({
        scopeKey: prev.scopeKey,
        params: updater(prev.params),
      }));
    },
    [],
  );

  const handleRetransmitSeed = useCallback(() => {
    setSeedState((prev) => ({
      ...prev,
      effectiveSeed: computeNextSeed(prev.effectiveSeed),
    }));
  }, []);

  const selectedSpec = MEDIUM_SPECS[selectedResult.medium];
  const selectedDevice =
    NETWORK_DEVICES.find((dev) => dev.id === selectedDeviceId) ??
    NETWORK_DEVICES[0];
  const lostCount = PACKET_BURST_COUNT - selectedResult.deliveredCount;

  const chartAriaLabel = useMemo(() => {
    const summaryText = allResults
      .map(
        (item) =>
          `${item.label} 유효 속도 ${formatThroughput(item.effectiveThroughputMbps)} Mbps, 손실률 ${item.lossRatePct.toFixed(1)}%`,
      )
      .join('; ');
    return `5개 유무선 매체 동시 비교 차트 (거리 ${params.distanceM}m, 벽 ${params.obstacles}개, 간섭 ${params.interference}%): ${summaryText}`;
  }, [allResults, params.distanceM, params.obstacles, params.interference]);

  return (
    <section
      data-lab-id="network-lab"
      data-preset-id="wired-wireless"
      data-seed={effectiveSeed}
      aria-label="유선·무선 통신 지연과 손실 비교 시뮬레이터"
      className="space-y-5"
    >
      {/* Controls Panel */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[var(--p-ink)]">
              전송 매체 선택 (유선 · 무선)
            </span>
            <span className="text-[13px] text-[var(--p-muted)]">
              거리·벽·간섭 변화에 따른 실시간 감쇠 시뮬레이션
            </span>
          </div>

          <div
            role="group"
            aria-label="전송 매체 선택"
            className="flex flex-wrap gap-2"
          >
            {ALL_MEDIA.map((mediumId) => {
              const spec = MEDIUM_SPECS[mediumId];
              const active = params.medium === mediumId;
              return (
                <button
                  key={mediumId}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateParams((prev) => ({ ...prev, medium: mediumId }))
                  }
                  className={[
                    'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-3.5 text-[14px] font-medium transition-colors',
                    active
                      ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                  ].join(' ')}
                >
                  {spec.category === 'wired' ? (
                    <Cable className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{spec.label}</span>
                  <span
                    className={[
                      'rounded px-1.5 py-0.5 text-[13px]',
                      active
                        ? 'bg-[#ffffff] text-[#1a4be0]'
                        : 'bg-[#f4f4f4] text-[#595959]',
                    ].join(' ')}
                  >
                    {spec.categoryLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="flex flex-col gap-1 text-[14px] font-medium text-[#111111]">
            <span className="flex items-center justify-between gap-2">
              <span>전송 거리 (m)</span>
              <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                {params.distanceM} m
              </span>
            </span>
            <input
              type="range"
              aria-label="전송 거리"
              min={MIN_DISTANCE_M}
              max={MAX_DISTANCE_M}
              step={1}
              value={params.distanceM}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  updateParams((prev) => ({
                    ...prev,
                    distanceM: Math.min(
                      MAX_DISTANCE_M,
                      Math.max(MIN_DISTANCE_M, Math.round(next)),
                    ),
                  }));
                }
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <span className="tabular-nums text-[13px] font-normal text-[#595959]">
              1m ~ 120m (UTP 규격 {UTP_SPEC_MAX_M}m)
            </span>
          </label>

          <label className="flex flex-col gap-1 text-[14px] font-medium text-[#111111]">
            <span className="flex items-center justify-between gap-2">
              <span>콘크리트 벽 장애물</span>
              <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                {params.obstacles}개
              </span>
            </span>
            <input
              type="range"
              aria-label="콘크리트 벽 장애물"
              min={MIN_OBSTACLES}
              max={MAX_OBSTACLES}
              step={1}
              value={params.obstacles}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  updateParams((prev) => ({
                    ...prev,
                    obstacles: Math.min(
                      MAX_OBSTACLES,
                      Math.max(MIN_OBSTACLES, Math.round(next)),
                    ),
                  }));
                }
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <span className="text-[13px] font-normal text-[#595959]">
              0개(개방) ~ 5개(실내 다중 벽)
            </span>
          </label>

          <label className="flex flex-col gap-1 text-[14px] font-medium text-[#111111]">
            <span className="flex items-center justify-between gap-2">
              <span>전파 간섭 (%)</span>
              <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                {params.interference}%
              </span>
            </span>
            <input
              type="range"
              aria-label="전파 간섭"
              min={MIN_INTERFERENCE}
              max={MAX_INTERFERENCE}
              step={1}
              value={params.interference}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  updateParams((prev) => ({
                    ...prev,
                    interference: Math.min(
                      MAX_INTERFERENCE,
                      Math.max(MIN_INTERFERENCE, Math.round(next)),
                    ),
                  }));
                }
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <span className="text-[13px] font-normal text-[#595959]">
              0%(쾌적) ~ 100%(강한 전자기 잡음)
            </span>
          </label>

          <label className="flex flex-col gap-1 text-[14px] font-medium text-[#111111]">
            <span className="flex items-center justify-between gap-2">
              <span>전송 파일 크기</span>
              <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                {params.payloadMb} MB
              </span>
            </span>
            <input
              type="range"
              aria-label="전송 파일 크기"
              min={MIN_PAYLOAD_MB}
              max={MAX_PAYLOAD_MB}
              step={1}
              value={params.payloadMb}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) {
                  updateParams((prev) => ({
                    ...prev,
                    payloadMb: Math.min(
                      MAX_PAYLOAD_MB,
                      Math.max(MIN_PAYLOAD_MB, Math.round(next)),
                    ),
                  }));
                }
              }}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <span className="text-[13px] font-normal text-[#595959]">
              예상 다운로드 시간 계산 기준
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--p-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-[14px] text-[#595959]">
            <span className="rounded bg-[#ffffff] px-2.5 py-1 text-[13px] font-medium text-[#111111]">
              {selectedSpec.carrierType}
            </span>
            <span className="rounded bg-[#ffffff] px-2.5 py-1 text-[13px] text-[#595959]">
              {selectedSpec.specRangeLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRetransmitSeed}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-4 text-[14px] font-medium text-[#111111] transition-colors hover:border-[#1a4be0] hover:text-[#1a4be0]"
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>새 20패킷 시드 재전송</span>
            <span className="tabular-nums font-mono text-[13px] text-[#595959]">
              #{effectiveSeed}
            </span>
          </button>
        </div>
      </div>

      {/* Selected Medium KPI Cards + 20-Packet Burst Strip */}
      <article
        aria-label={`${selectedSpec.label} 실시간 시뮬레이션 결과`}
        className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className={
                presentationMode
                  ? 'text-[20px] font-medium text-[#111111]'
                  : 'text-[18px] font-medium text-[#111111]'
              }
            >
              {selectedSpec.label}
            </h2>
            <span
              className={[
                'rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium',
                selectedResult.category === 'wired'
                  ? 'bg-[#111111] text-[#ffffff]'
                  : 'bg-[#e9edf7] text-[#1a4be0]',
              ].join(' ')}
            >
              {selectedSpec.categoryLabel} 통신
            </span>
            {selectedResult.utpOverSpec && (
              <span className="rounded-[var(--r-sm)] border border-dashed border-[#111111] bg-[#f4f4f4] px-2.5 py-0.5 text-[13px] font-medium text-[#111111]">
                100m 규격 초과 감쇠 경고
              </span>
            )}
            {!selectedResult.reachable && (
              <span className="rounded-[var(--r-sm)] border border-dashed border-[#595959] bg-[#f4f4f4] px-2.5 py-0.5 text-[13px] font-medium text-[#595959]">
                신호 끊김 (전송 불가)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-[14px]">
            <span className="text-[#595959]">신호 세기</span>
            <div
              aria-hidden="true"
              className="h-3 w-28 overflow-hidden rounded-full border border-[var(--p-line)] bg-[#f4f4f4]"
            >
              <div
                style={{ width: `${selectedResult.signalStrengthPct}%` }}
                className={[
                  'h-full transition-all duration-150',
                  selectedResult.reachable
                    ? selectedResult.category === 'wired'
                      ? 'bg-[#111111]'
                      : 'bg-[#1a4be0]'
                    : 'bg-[#595959]',
                ].join(' ')}
              />
            </div>
            <span className="tabular-nums font-mono text-[14px] font-medium text-[#111111]">
              {selectedResult.signalStrengthPct.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-3">
            <div className="text-[13px] font-medium text-[#595959]">유효 속도</div>
            <div className="tabular-nums mt-1 font-mono text-[20px] font-medium text-[#111111]">
              {formatThroughput(selectedResult.effectiveThroughputMbps)}
              <span className="ml-1 text-[14px] font-normal text-[#595959]">
                Mbps
              </span>
            </div>
            <div className="tabular-nums mt-0.5 text-[13px] text-[#595959]">
              이론 최대 {selectedResult.maxBandwidthMbps.toLocaleString('ko-KR')}{' '}
              Mbps
            </div>
          </div>

          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-3">
            <div className="text-[13px] font-medium text-[#595959]">
              왕복 지연 RTT
            </div>
            <div className="tabular-nums mt-1 font-mono text-[20px] font-medium text-[#111111]">
              {selectedResult.reachable ? (
                <>
                  {selectedResult.rttMs.toFixed(1)}
                  <span className="ml-1 text-[14px] font-normal text-[#595959]">
                    ms
                  </span>
                </>
              ) : (
                '끊김'
              )}
            </div>
            <div className="tabular-nums mt-0.5 text-[13px] text-[#595959]">
              기본 지연 {selectedSpec.baseRttMs} ms
            </div>
          </div>

          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-3">
            <div className="text-[13px] font-medium text-[#595959]">
              패킷 손실률
            </div>
            <div
              className={[
                'tabular-nums mt-1 font-mono text-[20px] font-medium',
                selectedResult.lossRatePct > 0
                  ? 'text-[#1a4be0]'
                  : 'text-[#111111]',
              ].join(' ')}
            >
              {selectedResult.lossRatePct.toFixed(1)}
              <span className="ml-0.5 text-[14px] font-normal text-[#595959]">
                %
              </span>
            </div>
            <div className="text-[13px] text-[#595959]">
              {selectedResult.lossRatePct === 0
                ? '무손실 안정 구간'
                : '재전송·품질 저하 유발'}
            </div>
          </div>

          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-3">
            <div className="text-[13px] font-medium text-[#595959]">
              예상 전송 시간
            </div>
            <div className="tabular-nums mt-1 font-mono text-[20px] font-medium text-[#111111]">
              {formatTransferTime(selectedResult.transferSeconds)}
            </div>
            <div className="tabular-nums mt-0.5 text-[13px] text-[#595959]">
              {params.payloadMb} MB ({params.payloadMb * 8} Mb) 기준
            </div>
          </div>
        </div>

        {/* 20-Packet Burst Delivery Strip */}
        <div className="space-y-2.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-medium text-[#111111]">
              20개 패킷 연속 전송 시험 (시드 #{effectiveSeed})
            </h3>
            <div className="tabular-nums flex flex-wrap items-center gap-3 text-[13px]">
              <span className="inline-flex items-center gap-1.5 text-[#111111]">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 rounded-[3px] bg-[#1a4be0]"
                />
                도착 {selectedResult.deliveredCount}개
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#595959]">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 rounded-[3px] border-2 border-dashed border-[#595959] bg-[#ffffff]"
                />
                손실 {lostCount}개
              </span>
            </div>
          </div>

          <div
            role="list"
            aria-label={`20개 패킷 전송 결과: ${selectedResult.deliveredCount}개 도착, ${lostCount}개 손실`}
            className="grid grid-cols-5 gap-2 sm:grid-cols-10"
          >
            {selectedResult.packets.map((delivered, idx) => (
              <div
                key={idx}
                role="listitem"
                aria-label={`패킷 ${idx + 1}번 ${delivered ? '도착' : '손실'}`}
                className={[
                  'tabular-nums flex h-10 flex-col items-center justify-center rounded-[6px] font-mono text-[13px] font-medium transition-colors',
                  delivered
                    ? 'border border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border-2 border-dashed border-[#595959] bg-[#ffffff] text-[#595959]',
                ].join(' ')}
              >
                <span>{delivered ? `#${idx + 1}` : `×${idx + 1}`}</span>
              </div>
            ))}
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="m-0 text-base leading-relaxed text-[#595959]"
        >
          <strong className="font-medium text-[#111111]">관찰 해설: </strong>
          {selectedResult.note}
        </p>
      </article>

      {/* Side-by-Side 5-Medium SVG Comparison Chart */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[#111111]'
                  : 'text-[16px] font-medium text-[#111111]'
              }
            >
              5개 유선·무선 매체 동시 비교 (현재 환경 기준)
            </h2>
            <p className="m-0 text-base text-[#595959]">
              거리 {params.distanceM}m · 콘크리트 벽 {params.obstacles}개 · 간섭{' '}
              {params.interference}% 조건에서 모든 매체의 유효 속도와 패킷 손실률을
              나란히 비교합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-[2px] bg-[#111111]"
              />
              유선 매체
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-[2px] bg-[#1a4be0]"
              />
              무선 매체
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-[2px] border border-dashed border-[#595959] bg-[#ffffff]"
              />
              손실률 / 끊김
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            role="img"
            aria-label={chartAriaLabel}
            viewBox="0 0 760 286"
            className="h-auto w-full min-w-[620px]"
          >
            {/* Column titles */}
            <text
              x="16"
              y="24"
              fill="#595959"
              fontSize="13"
              fontWeight="600"
            >
              매체 (구분)
            </text>
            <text
              x="192"
              y="24"
              fill="#595959"
              fontSize="13"
              fontWeight="600"
            >
              유효 속도 (Mbps · 로그 눈금)
            </text>
            <text
              x="546"
              y="24"
              fill="#595959"
              fontSize="13"
              fontWeight="600"
            >
              패킷 손실률 (%)
            </text>

            {/* Vertical grid lines for log throughput axis: 1, 10, 100, 1000, 10000 */}
            {[1, 10, 100, 1000, 10000].map((tick) => {
              const ratio = logScaleRatio(tick);
              const x = 192 + ratio * 236;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={36}
                    x2={x}
                    y2={256}
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={274}
                    textAnchor="middle"
                    fill="#595959"
                    fontSize="13"
                  >
                    {tick === 10000 ? '10k' : tick === 1000 ? '1k' : String(tick)}
                  </text>
                </g>
              );
            })}

            {/* Vertical grid lines for loss rate: 0, 50, 100 */}
            {[0, 50, 100].map((tick) => {
              const x = 546 + (tick / 100) * 140;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={36}
                    x2={x}
                    y2={256}
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={274}
                    textAnchor="middle"
                    fill="#595959"
                    fontSize="13"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {allResults.map((item, idx) => {
              const rowY = 42 + idx * 42;
              const isSelected = item.medium === params.medium;
              const isWired = item.category === 'wired';
              const tpWidth = item.reachable
                ? Math.max(4, logScaleRatio(item.effectiveThroughputMbps) * 236)
                : 0;
              const lossWidth = (item.lossRatePct / 100) * 140;

              return (
                <g key={item.medium}>
                  {isSelected && (
                    <rect
                      x="6"
                      y={rowY - 4}
                      width="748"
                      height="36"
                      rx="6"
                      fill="#e9edf7"
                      stroke="#1a4be0"
                      strokeWidth="1"
                    />
                  )}
                  <text
                    x="16"
                    y={rowY + 19}
                    fill="#111111"
                    fontSize="13"
                    fontWeight={isSelected ? '700' : '500'}
                  >
                    {item.shortLabel}
                  </text>
                  <rect
                    x="128"
                    y={rowY + 4}
                    width="48"
                    height="20"
                    rx="4"
                    fill={isWired ? '#111111' : '#dbe5ff'}
                  />
                  <text
                    x="152"
                    y={rowY + 18}
                    textAnchor="middle"
                    fill={isWired ? '#ffffff' : '#1a4be0'}
                    fontSize="13"
                    fontWeight="600"
                  >
                    {isWired ? '유선' : '무선'}
                  </text>

                  {/* Throughput bar track */}
                  <rect
                    x="192"
                    y={rowY + 5}
                    width="236"
                    height="18"
                    rx="3"
                    fill="#f4f4f4"
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth="1"
                  />
                  {item.reachable ? (
                    <rect
                      x="192"
                      y={rowY + 5}
                      width={tpWidth}
                      height="18"
                      rx="3"
                      fill={isWired ? '#111111' : '#1a4be0'}
                    />
                  ) : (
                    <rect
                      x="192"
                      y={rowY + 5}
                      width="236"
                      height="18"
                      rx="3"
                      fill="#ffffff"
                      stroke="#595959"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                  )}
                  <text
                    x="436"
                    y={rowY + 19}
                    fill={item.reachable ? '#111111' : '#595959'}
                    fontSize="13"
                    fontWeight={isSelected ? '700' : '500'}
                  >
                    {item.reachable
                      ? `${formatThroughput(item.effectiveThroughputMbps)} Mbps`
                      : '연결 끊김'}
                  </text>

                  {/* Packet loss bar track */}
                  <rect
                    x="546"
                    y={rowY + 5}
                    width="140"
                    height="18"
                    rx="3"
                    fill="#f4f4f4"
                    stroke="rgba(17,17,17,0.12)"
                    strokeWidth="1"
                  />
                  {lossWidth > 0 && (
                    <rect
                      x="546"
                      y={rowY + 5}
                      width={Math.max(4, lossWidth)}
                      height="18"
                      rx="3"
                      fill="#ffffff"
                      stroke="#595959"
                      strokeWidth="1.8"
                      strokeDasharray="4 2"
                    />
                  )}
                  <text
                    x="694"
                    y={rowY + 19}
                    fill={item.lossRatePct > 0 ? '#111111' : '#595959'}
                    fontSize="13"
                    fontWeight={isSelected ? '700' : '500'}
                  >
                    {item.lossRatePct.toFixed(1)}%
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Interactive Classroom / Home Network Environment Diagram */}
      <div className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
        <div className="space-y-1">
          <h2
            className={
              presentationMode
                ? 'text-[18px] font-medium text-[#111111]'
                : 'text-[16px] font-medium text-[#111111]'
            }
          >
            교실·가정 네트워크 환경 구성도
          </h2>
          <p className="m-0 text-base text-[#595959]">
            각 네트워크 장치를 눌러 유선·무선 구간에서의 역할과 사용하는 주소 체계(MAC
            대 IP)를 확인해 보세요.
          </p>
        </div>

        <div
          role="group"
          aria-label="네트워크 환경 구성 장치 선택"
          className="flex flex-wrap items-center gap-2"
        >
          {NETWORK_DEVICES.map((device, index) => {
            const active = device.id === selectedDevice.id;
            return (
              <div
                key={device.id}
                className="flex flex-wrap items-center gap-2"
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedDeviceId(device.id)}
                  className={[
                    'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--r-btn)] border px-3.5 py-2 text-left text-[14px] font-medium transition-colors',
                    active
                      ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                      : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                  ].join(' ')}
                >
                  {renderDeviceIcon(device.id)}
                  <span className="flex flex-col leading-tight">
                    <span>{device.shortName}</span>
                    <span
                      className={[
                        'text-[13px] font-normal',
                        active ? 'text-[#dbe5ff]' : 'text-[#595959]',
                      ].join(' ')}
                    >
                      {device.id === 'router' || device.id === 'gateway'
                        ? 'IP · 경로'
                        : 'MAC · LAN'}
                    </span>
                  </span>
                </button>
                {index < NETWORK_DEVICES.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center gap-1 text-[13px] text-[#595959]"
                  >
                    <span className="hidden sm:inline">
                      {index === 0 ? '무선/유선' : '유선'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="space-y-2.5 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-medium text-[#111111]">
              {selectedDevice.name}
            </h3>
            <div className="flex flex-wrap gap-2 text-[13px]">
              <span className="rounded bg-[#e9edf7] px-2.5 py-0.5 font-medium text-[#1a4be0]">
                {selectedDevice.addressType}
              </span>
              <span className="rounded bg-[#f4f4f4] px-2.5 py-0.5 text-[#595959]">
                {selectedDevice.layerLabel}
              </span>
            </div>
          </div>

          <p className="m-0 text-base leading-relaxed text-[#111111]">
            {selectedDevice.role}
          </p>

          <div className="grid grid-cols-1 gap-2 pt-1 text-[14px] sm:grid-cols-3">
            <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2">
              <div className="text-[13px] text-[#595959]">연결 방식</div>
              <div className="mt-0.5 font-medium text-[#111111]">
                {selectedDevice.connectionType}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2">
              <div className="text-[13px] text-[#595959]">프레임 · 패킷 처리</div>
              <div className="mt-0.5 text-[#111111]">
                {selectedDevice.packetAction}
              </div>
            </div>
            <div className="rounded-[var(--r-sm)] bg-[#f4f4f4] px-3 py-2">
              <div className="text-[13px] text-[#595959]">주소 예시</div>
              <div className="mt-0.5 font-mono text-[14px] text-[#1a4be0]">
                {selectedDevice.exampleAddress}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
