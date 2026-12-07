import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, ShieldCheck, Zap } from 'lucide-react';
import {
  useStepPlayer,
  type StepPlaybackState,
} from '../../../lib/useStepPlayer';
import type { LabExperimentSummary, LabRuntimeProps } from '../../types';
import {
  DST_DOMAIN,
  DST_HOST_IP,
  FALLBACK_MESSAGE,
  MAX_MESSAGE_CHARS,
  MAX_MTU_BYTES,
  MAX_PACKETS,
  MIN_MTU_BYTES,
  NETWORK_LAYERS,
  SRC_HOST_IP,
  TOPOLOGY_LINKS,
  TOPOLOGY_NODES,
  TOPOLOGY_NODE_MAP,
  normalizeRawMessage,
  parsePacketRoutingParams,
  simulatePacketRouting,
  splitMessageIntoPackets,
  type CongestedLink,
  type NodeId,
  type PacketRoutingParams,
  type PacketRoutingSimulation,
  type RoutingStep,
  type TransportProtocol,
} from '../engine';

interface ScopedRoutingState {
  scopeKey: string;
  params: PacketRoutingParams;
  draftMessage: string;
}

const SAMPLE_MESSAGES: readonly { label: string; value: string }[] = [
  { label: 'HELLO_NET_2022', value: 'HELLO_NET_2022' },
  { label: '한글 (정보네트워크)', value: '정보네트워크' },
  { label: '혼합 (DNS와IP주소)', value: 'DNS와IP주소' },
];

const CONGESTION_OPTIONS: readonly { id: CongestedLink; label: string }[] = [
  { id: 'none', label: '혼잡 없음' },
  { id: 'R1-R2', label: 'R1-R2 혼잡' },
  { id: 'R1-R3', label: 'R1-R3 혼잡' },
];

function toRecord(params: PacketRoutingParams): Record<string, unknown> {
  return {
    protocol: params.protocol,
    dropPacketIndex: params.dropPacketIndex,
    message: params.message,
    mtuBytes: params.mtuBytes,
    congestedLink: params.congestedLink,
  };
}

function getCongestionLabel(link: CongestedLink): string {
  if (link === 'R1-R2') {
    return 'R1-R2 혼잡 (R3 우회)';
  }
  if (link === 'R1-R3') {
    return 'R1-R3 혼잡 (R2 유지)';
  }
  return '없음';
}

function buildSummary(
  params: PacketRoutingParams,
  seed: number,
  sim: PacketRoutingSimulation,
  currentStepIndex: number,
  step: RoutingStep,
): LabExperimentSummary {
  const { tcp, udp } = sim.comparison;
  return {
    labTitle: '네트워크 & 패킷 라우팅 랩',
    presetLabel: 'IP/MAC · 패킷 분할과 라우팅',
    seed,
    params: [
      { label: '전송 프로토콜', value: params.protocol },
      { label: '전송 메시지', value: sim.originalMessage },
      {
        label: '패킷 분할 크기',
        value: `${sim.effectiveChunkSize}자/패킷 (총 ${sim.packets.length}개)`,
      },
      { label: '혼잡 링크', value: getCongestionLabel(params.congestedLink) },
      {
        label: '강제 손실 패킷',
        value:
          params.dropPacketIndex >= 0
            ? `패킷 #${params.dropPacketIndex + 1}`
            : '없음',
      },
    ],
    metrics: [
      {
        label: '진행 단계',
        value: `${currentStepIndex + 1} / ${sim.steps.length} (${step.title})`,
      },
      {
        label: 'TCP 결과 (단계 · 재전송 · 무결성)',
        value: `${tcp.totalSteps}단계 · 재전송 ${tcp.retransmissions}회 · ${tcp.integrityPct}%`,
      },
      {
        label: 'UDP 결과 (단계 · 재전송 · 무결성)',
        value: `${udp.totalSteps}단계 · 재전송 ${udp.retransmissions}회 · ${udp.integrityPct}%`,
      },
      {
        label: '현재 선택 복원 결과',
        value: sim.summary.reassembled || '(대기 중)',
      },
    ],
    observationNote:
      params.dropPacketIndex >= 0
        ? `패킷 #${params.dropPacketIndex + 1} 손실 시 TCP는 ${tcp.retransmissions}회 재전송(${tcp.totalSteps}단계)으로 100% 복원하고, UDP는 재전송 없이 ${udp.totalSteps}단계로 종료하며 무결성이 ${udp.integrityPct}%로 낮아집니다.`
        : `모든 홉에서 종단간 IP(${SRC_HOST_IP}→${DST_HOST_IP})는 고정되고 구간 MAC 주소만 라우터마다 교체됩니다.`,
    reproduceUrl: '',
  };
}

function getKindBadgeLabel(step: RoutingStep): string {
  switch (step.kind) {
    case 'dns':
      return 'DNS 조회';
    case 'encapsulate':
      return '캡슐화 · 분할';
    case 'hop':
      return step.isRetransmit ? '재전송 홉' : '라우팅 홉';
    case 'drop':
      return '패킷 손실';
    case 'timeout':
      return '타임아웃 감지';
    case 'ack':
      return 'ACK 응답';
    case 'reassemble':
      return '재조립 완료';
  }
}

export default function PacketRoutingPreset({
  presentationMode,
  resetSignal,
  seed,
  initialParams,
  onParamsChange,
  onPlaybackChange,
  onSummaryChange,
}: LabRuntimeProps) {
  const currentScopeKey = `packet-routing:${resetSignal}`;

  const [state, setState] = useState<ScopedRoutingState>(() => {
    const parsed = parsePacketRoutingParams(initialParams);
    return {
      scopeKey: currentScopeKey,
      params: parsed,
      draftMessage: parsed.message,
    };
  });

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
    setState((prev) => {
      if (prev.scopeKey === currentScopeKey) {
        return prev;
      }
      const parsed = parsePacketRoutingParams(callbacksRef.current.initialParams);
      return {
        scopeKey: currentScopeKey,
        params: parsed,
        draftMessage: parsed.message,
      };
    });
  }, [currentScopeKey]);

  const params = state.params;

  const simulation = useMemo(
    () => simulatePacketRouting(params),
    [params],
  );

  const player = useStepPlayer(simulation.steps.length, 650);
  const resetPlayer = player.reset;

  const playbackInputKey = `${currentScopeKey}:${params.protocol}:${params.dropPacketIndex}:${params.message}:${params.mtuBytes}:${params.congestedLink}`;
  useEffect(() => {
    resetPlayer();
  }, [playbackInputKey, resetPlayer]);

  const stepIdx = Math.min(player.currentStep, simulation.steps.length - 1);
  const currentStep = simulation.steps[stepIdx];

  const stepPlayback = useMemo<StepPlaybackState>(
    () => ({
      currentStep: player.currentStep,
      totalSteps: player.totalSteps,
      isPlaying: player.isPlaying,
      speedMs: player.speedMs,
      stepLabel: `${player.currentStep + 1} / ${player.totalSteps}`,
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
      player.onPlayPause,
      player.onStepDelta,
      player.onSeek,
      player.onSpeedChange,
    ],
  );

  useEffect(() => {
    if (state.scopeKey !== currentScopeKey) {
      return;
    }
    callbacksRef.current.onPlaybackChange?.(stepPlayback);
  }, [state.scopeKey, currentScopeKey, stepPlayback]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onPlaybackChange?.(null);
    };
  }, []);

  useEffect(() => {
    if (state.scopeKey !== currentScopeKey) {
      return;
    }
    const { onParamsChange: emitParams, onSummaryChange: emitSummary } =
      callbacksRef.current;
    emitParams(toRecord(state.params), seed);
    emitSummary(
      buildSummary(state.params, seed, simulation, stepIdx, currentStep),
    );
  }, [state, currentScopeKey, seed, simulation, stepIdx, currentStep]);

  const handleProtocolChange = useCallback((nextProtocol: TransportProtocol) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, protocol: nextProtocol },
    }));
  }, []);

  const handleMessageInput = useCallback((rawInput: string) => {
    const sliced = Array.from(rawInput).slice(0, MAX_MESSAGE_CHARS).join('');
    const normalized = normalizeRawMessage(sliced);
    setState((prev) => {
      const nextCount = splitMessageIntoPackets(
        normalized,
        prev.params.mtuBytes,
      ).length;
      const clampedDrop = Math.min(prev.params.dropPacketIndex, nextCount - 1);
      return {
        ...prev,
        draftMessage: sliced,
        params: {
          ...prev.params,
          message: normalized,
          dropPacketIndex: clampedDrop,
        },
      };
    });
  }, []);

  const handleMtuChange = useCallback((rawMtu: number) => {
    if (!Number.isFinite(rawMtu)) {
      return;
    }
    const nextMtu = Math.min(
      MAX_MTU_BYTES,
      Math.max(MIN_MTU_BYTES, Math.round(rawMtu)),
    );
    setState((prev) => {
      const nextCount = splitMessageIntoPackets(
        prev.params.message,
        nextMtu,
      ).length;
      const clampedDrop = Math.min(prev.params.dropPacketIndex, nextCount - 1);
      return {
        ...prev,
        params: {
          ...prev.params,
          mtuBytes: nextMtu,
          dropPacketIndex: clampedDrop,
        },
      };
    });
  }, []);

  const handleCongestionChange = useCallback((nextLink: CongestedLink) => {
    setState((prev) => ({
      ...prev,
      params: { ...prev.params, congestedLink: nextLink },
    }));
  }, []);

  const handleDropChange = useCallback((rawIdx: number) => {
    if (!Number.isFinite(rawIdx)) {
      return;
    }
    setState((prev) => {
      const count = splitMessageIntoPackets(
        prev.params.message,
        prev.params.mtuBytes,
      ).length;
      const clamped = Math.min(count - 1, Math.max(-1, Math.round(rawIdx)));
      return {
        ...prev,
        params: { ...prev.params, dropPacketIndex: clamped },
      };
    });
  }, []);

  // Group non-moving packets by node for topology badges
  const packetsByNode = useMemo(() => {
    const grouped: Record<NodeId, number[]> = {
      HostA: [],
      R1: [],
      R2: [],
      R3: [],
      R4: [],
      HostB: [],
    };
    const isMoving =
      (currentStep.kind === 'hop' || currentStep.kind === 'drop') &&
      currentStep.activePacketSeq !== null;

    for (const pkt of simulation.packets) {
      if (isMoving && pkt.seq === currentStep.activePacketSeq) {
        continue;
      }
      const pos = currentStep.packetPositions[pkt.seq];
      if (pos && pos !== 'dropped') {
        grouped[pos].push(pkt.seq);
      }
    }
    return grouped;
  }, [currentStep, simulation.packets]);

  const activeEdgeMidpoint = useMemo(() => {
    if (
      (currentStep.kind === 'hop' || currentStep.kind === 'drop') &&
      currentStep.fromNode &&
      currentStep.toNode
    ) {
      const a = TOPOLOGY_NODE_MAP[currentStep.fromNode];
      const b = TOPOLOGY_NODE_MAP[currentStep.toNode];
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
    }
    return null;
  }, [currentStep]);

  const arrivalOutOfOrder = currentStep.arrivalOrder.some(
    (seq, idx) => idx > 0 && seq < currentStep.arrivalOrder[idx - 1],
  );
  const draftIsEmpty = state.draftMessage.trim().length === 0;
  const activeHeader = currentStep.header;

  const topologyAriaLabel = `6노드 패킷 라우팅 토폴로지 (${params.protocol}, 단계 ${stepIdx + 1}/${simulation.steps.length}): ${currentStep.title}. ${currentStep.message}`;

  return (
    <section
      data-lab-id="network-lab"
      data-preset-id="packet-routing"
      data-seed={seed}
      aria-label="IP/MAC 주소 체계 및 패킷 분할·라우팅 시뮬레이터"
      className="space-y-5"
    >
      {/* Controls Panel */}
      <div className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[var(--p-surface)] p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Protocol toggle */}
          <div className="space-y-1.5 lg:col-span-4">
            <span className="block text-[14px] font-medium text-[#111111]">
              전송 계층 프로토콜
            </span>
            <div
              role="group"
              aria-label="전송 계층 프로토콜 선택"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                aria-pressed={params.protocol === 'TCP'}
                onClick={() => handleProtocolChange('TCP')}
                className={[
                  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                  params.protocol === 'TCP'
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                ].join(' ')}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>TCP (신뢰성)</span>
              </button>
              <button
                type="button"
                aria-pressed={params.protocol === 'UDP'}
                onClick={() => handleProtocolChange('UDP')}
                className={[
                  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--r-btn)] border px-3 text-[14px] font-medium transition-colors',
                  params.protocol === 'UDP'
                    ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                    : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                ].join(' ')}
              >
                <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>UDP (빠른 전송)</span>
              </button>
            </div>
          </div>

          {/* Message input */}
          <div className="space-y-1.5 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="network-routing-message"
                className="text-[14px] font-medium text-[#111111]"
              >
                전송 메시지 (최대 {MAX_MESSAGE_CHARS}자 · 한글/영문 지원)
              </label>
              <span className="tabular-nums font-mono text-[13px] text-[#595959]">
                {Array.from(state.draftMessage).length}/{MAX_MESSAGE_CHARS}자 ·{' '}
                {simulation.packets.length}개 패킷
              </span>
            </div>
            <input
              id="network-routing-message"
              aria-label="전송 메시지 입력"
              type="text"
              value={state.draftMessage}
              onChange={(event) => handleMessageInput(event.target.value)}
              placeholder={FALLBACK_MESSAGE}
              className="min-h-[44px] w-full rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#ffffff] px-3.5 font-mono text-base text-[#111111]"
            />
            {draftIsEmpty && (
              <p className="m-0 text-[13px] text-[#595959]">
                입력이 비어 있어 기본 메시지{' '}
                <code className="font-mono text-[#111111]">
                  {FALLBACK_MESSAGE}
                </code>
                로 자동 시뮬레이션합니다.
              </p>
            )}
            <div
              role="group"
              aria-label="예제 메시지 선택"
              className="flex flex-wrap gap-2 pt-0.5"
            >
              {SAMPLE_MESSAGES.map((sample) => {
                const active = state.draftMessage === sample.value;
                return (
                  <button
                    key={sample.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleMessageInput(sample.value)}
                    className={[
                      'inline-flex min-h-[44px] items-center rounded-[var(--r-btn)] border px-3 text-[13px] font-medium transition-colors',
                      active
                        ? 'border-[#111111] bg-[#111111] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                    ].join(' ')}
                  >
                    {sample.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[var(--p-line)] pt-3 lg:grid-cols-12">
          {/* MTU chunk size slider */}
          <label className="flex flex-col gap-1 text-[14px] font-medium text-[#111111] lg:col-span-4">
            <span className="flex items-center justify-between gap-2">
              <span>패킷 분할 크기 (MTU)</span>
              <span className="tabular-nums font-mono text-[14px] text-[#1a4be0]">
                {params.mtuBytes}자/패킷
              </span>
            </span>
            <input
              type="range"
              aria-label="패킷 분할 크기"
              min={MIN_MTU_BYTES}
              max={MAX_MTU_BYTES}
              step={1}
              value={params.mtuBytes}
              onChange={(event) => handleMtuChange(Number(event.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-[#1a4be0]"
            />
            <span className="tabular-nums text-[13px] font-normal text-[#595959]">
              {simulation.wasCappedToMaxPackets
                ? `최대 ${MAX_PACKETS}패킷 제한으로 ${simulation.effectiveChunkSize}자씩 분할`
                : `2~8자 단위 안전 분할 (총 ${simulation.packets.length}개)`}
            </span>
          </label>

          {/* Congested link selector */}
          <div className="space-y-1.5 lg:col-span-4">
            <span className="block text-[14px] font-medium text-[#111111]">
              혼잡 링크 설정 (동적 라우팅)
            </span>
            <div
              role="group"
              aria-label="혼잡 링크 선택"
              className="flex flex-wrap gap-2"
            >
              {CONGESTION_OPTIONS.map((option) => {
                const active = params.congestedLink === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleCongestionChange(option.id)}
                    className={[
                      'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--r-btn)] border px-2.5 text-[13px] font-medium transition-colors',
                      active
                        ? 'border-[#1a4be0] bg-[#1a4be0] text-[#ffffff]'
                        : 'border-[var(--p-line)] bg-[#ffffff] text-[#111111] hover:border-[#1a4be0]',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Forced packet drop select */}
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-[#111111] lg:col-span-4">
            <span>강제 패킷 손실 주입</span>
            <select
              aria-label="강제 패킷 손실 선택"
              value={params.dropPacketIndex}
              onChange={(event) => handleDropChange(Number(event.target.value))}
              className="min-h-[44px] w-full min-w-0 rounded-[var(--r-btn)] border border-[var(--p-line)] bg-[#ffffff] px-3 text-[14px] text-[#111111]"
            >
              <option value={-1}>손실 없음 (정상 전송)</option>
              {simulation.packets.map((pkt) => (
                <option key={pkt.seq} value={pkt.index}>
                  패킷 #{pkt.seq} 손실 (&quot;{pkt.payload}&quot;)
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 6-Node Topology Stage */}
      <article
        aria-label="네트워크 토폴로지 및 패킷 이동"
        className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums rounded-[var(--r-sm)] bg-[#111111] px-2.5 py-0.5 font-mono text-[13px] font-medium text-[#ffffff]">
              단계 {stepIdx + 1} / {simulation.steps.length}
            </span>
            <span
              className={[
                'rounded-[var(--r-sm)] px-2.5 py-0.5 text-[13px] font-medium',
                currentStep.kind === 'drop' || currentStep.kind === 'timeout'
                  ? 'border border-dashed border-[#595959] bg-[#f4f4f4] text-[#111111]'
                  : 'bg-[#e9edf7] text-[#1a4be0]',
              ].join(' ')}
            >
              {getKindBadgeLabel(currentStep)}
            </span>
            <h2
              className={
                presentationMode
                  ? 'text-[18px] font-medium text-[#111111]'
                  : 'text-[16px] font-medium text-[#111111]'
              }
            >
              {currentStep.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#595959]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-1 w-5 bg-[#1a4be0]"
              />
              활성 이동 경로
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-0 w-5 border-t-2 border-dashed border-[#595959]"
              />
              혼잡 링크
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-[3px] border border-dashed border-[#595959] bg-[#ffffff]"
              />
              패킷 손실
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-2">
          <svg
            role="img"
            aria-label={topologyAriaLabel}
            viewBox="0 -34 700 334"
            className="h-auto w-full min-w-[600px]"
          >
            {/* Links */}
            {TOPOLOGY_LINKS.map((link) => {
              const from = TOPOLOGY_NODE_MAP[link.from];
              const to = TOPOLOGY_NODE_MAP[link.to];
              const isCongested =
                link.congestibleKey !== undefined &&
                params.congestedLink === link.congestibleKey;
              const isActive = currentStep.activeLinkId === link.id;
              const weight = isCongested
                ? link.congestedWeight
                : link.baseWeight;
              const midX = (from.x + to.x) / 2;
              const midY = (from.y + to.y) / 2;
              const isUpper = link.from === 'R2' || link.to === 'R2';
              const isLower = link.from === 'R3' || link.to === 'R3';
              const labelY = isUpper ? midY - 14 : isLower ? midY + 22 : midY - 12;

              return (
                <g key={link.id}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={
                      isActive
                        ? currentStep.kind === 'drop'
                          ? '#595959'
                          : '#1a4be0'
                        : isCongested
                          ? '#595959'
                          : 'rgba(17,17,17,0.28)'
                    }
                    strokeWidth={isActive ? 4.5 : isCongested ? 3 : 2}
                    strokeDasharray={
                      isCongested || (isActive && currentStep.kind === 'drop')
                        ? '7 5'
                        : undefined
                    }
                  />
                  <rect
                    x={midX - (isCongested ? 34 : 22)}
                    y={labelY - 13}
                    width={isCongested ? 68 : 44}
                    height="18"
                    rx="4"
                    fill={isCongested ? '#ffffff' : '#f4f4f4'}
                    stroke={
                      isCongested ? '#595959' : 'rgba(17,17,17,0.12)'
                    }
                    strokeWidth="1"
                    strokeDasharray={isCongested ? '3 2' : undefined}
                  />
                  <text
                    x={midX}
                    y={labelY}
                    textAnchor="middle"
                    fill={isCongested ? '#111111' : '#595959'}
                    fontSize="13"
                    fontWeight={isCongested ? '700' : '500'}
                  >
                    {isCongested ? `혼잡 ${weight}` : `비용 ${weight}`}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {TOPOLOGY_NODES.map((node) => {
              const isEndpoint =
                currentStep.fromNode === node.id ||
                currentStep.toNode === node.id;
              const queued = packetsByNode[node.id];

              return (
                <g key={node.id}>
                  {node.role === 'host' ? (
                    <rect
                      x={node.x - 46}
                      y={node.y - 30}
                      width="92"
                      height="60"
                      rx="10"
                      fill={isEndpoint ? '#e9edf7' : '#ffffff'}
                      stroke={isEndpoint ? '#1a4be0' : '#111111'}
                      strokeWidth={isEndpoint ? 2.5 : 1.5}
                    />
                  ) : (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="27"
                      fill={isEndpoint ? '#e9edf7' : '#ffffff'}
                      stroke={isEndpoint ? '#1a4be0' : '#111111'}
                      strokeWidth={isEndpoint ? 2.5 : 1.5}
                    />
                  )}

                  <text
                    x={node.x}
                    y={node.role === 'host' ? node.y - 6 : node.y - 2}
                    textAnchor="middle"
                    fill="#111111"
                    fontSize="14"
                    fontWeight="700"
                  >
                    {node.shortLabel}
                  </text>
                  <text
                    x={node.x}
                    y={node.role === 'host' ? node.y + 12 : node.y + 15}
                    textAnchor="middle"
                    fill="#1a4be0"
                    fontSize="13"
                    fontWeight="600"
                  >
                    {node.mac}
                  </text>

                  {node.role === 'host' && (
                    <>
                      <text
                        x={node.x}
                        y={node.y + 46}
                        textAnchor="middle"
                        fill="#111111"
                        fontSize="13"
                        fontWeight="600"
                      >
                        {node.ip}
                      </text>
                      {node.domain && (
                        <text
                          x={node.x}
                          y={node.y - 38}
                          textAnchor="middle"
                          fill="#595959"
                          fontSize="13"
                        >
                          {node.domain}
                        </text>
                      )}
                    </>
                  )}

                  {/* Packet stack indicator near node */}
                  {queued.length > 0 && (
                    <g>
                      <rect
                        x={node.x - 40}
                        y={
                          node.id === 'R2'
                            ? node.y - 50
                            : node.role === 'host'
                              ? node.y + 54
                              : node.y + 33
                        }
                        width="80"
                        height="20"
                        rx="4"
                        fill={node.id === 'HostB' ? '#111111' : '#ffffff'}
                        stroke={
                          node.id === 'HostB'
                            ? '#111111'
                            : 'rgba(17,17,17,0.28)'
                        }
                        strokeWidth="1"
                      />
                      <text
                        x={node.x}
                        y={
                          node.id === 'R2'
                            ? node.y - 36
                            : node.role === 'host'
                              ? node.y + 68
                              : node.y + 47
                        }
                        textAnchor="middle"
                        fill={node.id === 'HostB' ? '#ffffff' : '#111111'}
                        fontSize="13"
                        fontWeight="600"
                      >
                        {queued.length <= 3
                          ? queued.map((s) => `#${s}`).join(' ')
                          : `#${queued[0]}.. (${queued.length})`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Actively Moving or Dropped Packet Badge */}
            {activeEdgeMidpoint && currentStep.activePacketSeq !== null && (
              <g>
                <rect
                  x={activeEdgeMidpoint.x - 38}
                  y={activeEdgeMidpoint.y - 16}
                  width="76"
                  height="32"
                  rx="6"
                  fill={currentStep.kind === 'drop' ? '#ffffff' : '#1a4be0'}
                  stroke={currentStep.kind === 'drop' ? '#595959' : '#111111'}
                  strokeWidth="2"
                  strokeDasharray={
                    currentStep.kind === 'drop' ? '5 3' : undefined
                  }
                />
                <text
                  x={activeEdgeMidpoint.x}
                  y={activeEdgeMidpoint.y + 5}
                  textAnchor="middle"
                  fill={currentStep.kind === 'drop' ? '#111111' : '#ffffff'}
                  fontSize="13"
                  fontWeight="700"
                >
                  {currentStep.kind === 'drop'
                    ? `× #${currentStep.activePacketSeq} 손실`
                    : currentStep.isRetransmit
                      ? `↻ #${currentStep.activePacketSeq}`
                      : `▶ #${currentStep.activePacketSeq}`}
                </text>
              </g>
            )}

            {/* DNS / ACK / Sender-side Timeout overlays rendered above nodes and edges with clear vertical margin */}
            {currentStep.kind === 'dns' && (
              <g>
                <path
                  d="M 68 76 C 140 -26, 560 -26, 632 76"
                  fill="none"
                  stroke="#1a4be0"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
                <rect
                  x="222"
                  y="-16"
                  width="256"
                  height="26"
                  rx="6"
                  fill="#dbe5ff"
                  stroke="#1a4be0"
                  strokeWidth="1.2"
                />
                <text
                  x="350"
                  y="2"
                  textAnchor="middle"
                  fill="#1a4be0"
                  fontSize="13"
                  fontWeight="600"
                >
                  DNS: {DST_DOMAIN} → {DST_HOST_IP}
                </text>
              </g>
            )}

            {currentStep.kind === 'ack' && (
              <g>
                <path
                  d="M 632 212 C 560 302, 140 302, 68 212"
                  fill="none"
                  stroke="#1a4be0"
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                />
                <rect
                  x="202"
                  y="260"
                  width="296"
                  height="26"
                  rx="6"
                  fill="#dbe5ff"
                  stroke="#1a4be0"
                  strokeWidth="1.5"
                />
                <text
                  x="350"
                  y="278"
                  textAnchor="middle"
                  fill="#1a4be0"
                  fontSize="13"
                  fontWeight="600"
                >
                  ← ACK 확인 응답 (1..{simulation.packets.length})
                </text>
              </g>
            )}

            {currentStep.kind === 'timeout' && (
              <g>
                <path
                  d="M 182 273 Q 106 273 68 212"
                  fill="none"
                  stroke="#595959"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                <rect
                  x="182"
                  y="260"
                  width="336"
                  height="26"
                  rx="6"
                  fill="#ffffff"
                  stroke="#595959"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                />
                <text
                  x="350"
                  y="278"
                  textAnchor="middle"
                  fill="#111111"
                  fontSize="13"
                  fontWeight="600"
                >
                  Host A 타임아웃: 패킷 #{currentStep.activePacketSeq} ACK 미수신 → 재전송
                </text>
              </g>
            )}
          </svg>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="m-0 min-h-[3rem] break-words [overflow-wrap:anywhere] rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] px-3.5 py-2.5 text-base leading-relaxed text-[#111111]"
        >
          {currentStep.message}
        </p>
      </article>

      {/* Header Inspector (IP vs MAC) + 4-Layer Stack */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* IP vs MAC Header Inspector */}
        <article
          aria-label="현재 홉 헤더 검사기"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-medium text-[#111111]">
              현재 홉 헤더 검사기 (IP 대 MAC)
            </h3>
            <span className="font-mono text-[13px] text-[#595959]">
              DNS: {simulation.dnsRecord.domain} → {simulation.dnsRecord.ip}
            </span>
          </div>

          {activeHeader ? (
            <div className="space-y-2.5">
              {/* Transport Header */}
              <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[#111111]">
                    전송 계층 헤더 ({activeHeader.protocol})
                  </span>
                  <span className="tabular-nums rounded bg-[#ffffff] px-2 py-0.5 font-mono text-[#595959]">
                    {activeHeader.flags}
                  </span>
                </div>
                <div className="tabular-nums mt-1.5 grid grid-cols-2 gap-2 font-mono text-[14px] text-[#111111]">
                  <div>
                    포트: {activeHeader.srcPort} → {activeHeader.dstPort}
                  </div>
                  <div>
                    순서(Seq): #{activeHeader.seq} / {activeHeader.total}
                  </div>
                </div>
                <div className="mt-1 text-[13px] text-[#595959]">
                  데이터 조각:{' '}
                  <code className="break-all rounded bg-[#ffffff] px-1.5 py-0.5 font-mono text-[14px] text-[#111111]">
                    {activeHeader.payloadPreview}
                  </code>
                </div>
              </div>

              {/* Network Header (IP - FIXED) */}
              <div className="rounded-[var(--r-sm)] border-2 border-[#111111] bg-[#ffffff] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[#111111]">
                    네트워크 계층 · IP 주소 (논리 주소)
                  </span>
                  <span className="rounded bg-[#111111] px-2 py-0.5 font-medium text-[#ffffff]">
                    종단간 고정
                  </span>
                </div>
                <div className="tabular-nums mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[15px] font-semibold text-[#111111]">
                  <span>
                    {activeHeader.srcIP} → {activeHeader.dstIP}
                  </span>
                  <span className="text-[13px] font-normal text-[#595959]">
                    TTL {activeHeader.ttl}
                  </span>
                </div>
              </div>

              {/* Link Header (MAC - CHANGES EVERY HOP) */}
              <div className="rounded-[var(--r-sm)] border-2 border-[#1a4be0] bg-[#e9edf7] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[#111111]">
                    링크 계층 · MAC 주소 (물리 주소)
                  </span>
                  <span className="rounded bg-[#1a4be0] px-2 py-0.5 font-medium text-[#ffffff]">
                    홉마다 교체
                  </span>
                </div>
                <div className="tabular-nums mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[15px] font-semibold text-[#1a4be0]">
                  <span>
                    {activeHeader.srcMAC} → {activeHeader.dstMAC}
                  </span>
                  <span className="text-[13px] font-normal text-[#111111]">
                    {currentStep.kind === 'ack'
                      ? 'HostB → R4 (첫 반환 홉)'
                      : currentStep.fromNode && currentStep.toNode
                        ? `${currentStep.fromNode} → ${currentStep.toNode}`
                        : 'HostA → R1 준비'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-4">
              <div className="text-[14px] font-medium text-[#111111]">
                {currentStep.kind === 'dns'
                  ? 'DNS 이름 풀이 단계 (패킷 전송 전)'
                  : currentStep.kind === 'timeout'
                    ? '송신측 ACK 타임아웃 감지 (Host A 내부 타이머)'
                    : '역캡슐화 및 응용 계층 전달 완료'}
              </div>
              <p className="m-0 break-words text-base leading-relaxed text-[#595959]">
                {currentStep.kind === 'dns'
                  ? `사람이 읽기 쉬운 도메인 "${DST_DOMAIN}"을(를) IP 주소 ${DST_HOST_IP}로 바꾼 뒤 패킷 헤더에 기록합니다.`
                  : currentStep.kind === 'timeout'
                    ? `역방향 DUP-ACK 패킷 수신이 아니라 Host A의 재전송 타이머(RTO) 만료로 패킷 #${currentStep.activePacketSeq} 손실을 판단해 재전송을 시작합니다.`
                    : `모든 계층 헤더(MAC → IP → ${params.protocol})를 벗겨 내고 응용 프로그램으로 최종 메시지를 전달했습니다.`}
              </p>
              <div className="tabular-nums rounded bg-[#ffffff] px-3 py-2 font-mono text-[14px] text-[#111111]">
                출발 IP {SRC_HOST_IP} ↔ 도착 IP {DST_HOST_IP} ({DST_DOMAIN})
              </div>
            </div>
          )}
        </article>

        {/* 4-Layer Protocol Stack */}
        <article
          aria-label="프로토콜 4계층 스택"
          className="space-y-3 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-[16px] font-medium text-[#111111]">
              <Layers className="h-4 w-4 text-[#1a4be0]" aria-hidden="true" />
              <span>프로토콜 4계층 구조 (TCP/IP)</span>
            </h3>
            <span className="text-[13px] text-[#595959]">
              현재 활성 계층 강조
            </span>
          </div>

          <ol className="m-0 list-none space-y-2 p-0">
            {NETWORK_LAYERS.map((layer) => {
              const isActive = currentStep.activeLayer === layer.id;
              return (
                <li
                  key={layer.id}
                  aria-current={isActive ? 'step' : undefined}
                  className={[
                    'rounded-[var(--r-sm)] border px-3 py-2.5 transition-colors',
                    isActive
                      ? 'border-[#1a4be0] bg-[#e9edf7]'
                      : 'border-[var(--p-line)] bg-[#f4f4f4]',
                  ].join(' ')}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-medium text-[#111111]">
                      {layer.name}{' '}
                      <span className="font-normal text-[#595959]">
                        ({layer.protocols})
                      </span>
                    </span>
                    <span
                      className={[
                        'rounded px-2 py-0.5 text-[13px] font-medium',
                        isActive
                          ? 'bg-[#1a4be0] text-[#ffffff]'
                          : 'bg-[#ffffff] text-[#595959]',
                      ].join(' ')}
                    >
                      {isActive ? '활성' : layer.pduLabel}
                    </span>
                  </div>
                  <div className="mt-1 text-[13px] text-[#595959]">
                    {layer.addressOrKey}
                  </div>
                </li>
              );
            })}
          </ol>
        </article>
      </div>

      {/* Receiver Reassembly Buffer + Packet Split */}
      <article
        aria-label="수신측 재조립 버퍼"
        className="space-y-4 rounded-[var(--r-md)] border border-[var(--p-line)] bg-[#ffffff] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-medium text-[#111111]">
            패킷 분할 목록 및 수신측 재조립 버퍼 ({params.protocol})
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {arrivalOutOfOrder && (
              <span className="rounded bg-[#e9edf7] px-2.5 py-0.5 font-medium text-[#1a4be0]">
                비순서 도착 감지
              </span>
            )}
            {currentStep.missingSeqs.length > 0 && (
              <span className="rounded border border-dashed border-[#595959] bg-[#f4f4f4] px-2.5 py-0.5 font-medium text-[#111111]">
                누락: {currentStep.missingSeqs.map((s) => `#${s}`).join(', ')}
              </span>
            )}
            {currentStep.recoveredSeqs.length > 0 && (
              <span className="rounded bg-[#111111] px-2.5 py-0.5 font-medium text-[#ffffff]">
                재전송 복구:{' '}
                {currentStep.recoveredSeqs.map((s) => `#${s}`).join(', ')}
              </span>
            )}
          </div>
        </div>

        {/* Original Split Packets */}
        <div className="space-y-1.5">
          <div className="text-[13px] font-medium text-[#595959]">
            1. 송신측 분할 패킷 (UTF-8 코드포인트 안전 분할)
          </div>
          <div className="flex flex-wrap gap-2">
            {simulation.packets.map((pkt) => {
              const pos = currentStep.packetPositions[pkt.seq];
              const isDropped = pos === 'dropped';
              const isDelivered = pos === 'HostB';
              const isRecovered = currentStep.recoveredSeqs.includes(pkt.seq);

              return (
                <div
                  key={pkt.seq}
                  className={[
                    'tabular-nums flex flex-col rounded-[var(--r-sm)] border px-3 py-2 font-mono text-[14px]',
                    isDropped
                      ? 'border-2 border-dashed border-[#595959] bg-[#ffffff] text-[#595959]'
                      : isDelivered
                        ? 'border-[#1a4be0] bg-[#e9edf7] text-[#111111]'
                        : 'border-[var(--p-line)] bg-[#f4f4f4] text-[#111111]',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-semibold text-[#1a4be0]">
                      #{pkt.seq}
                    </span>
                    <span className="text-[#595959]">{pkt.payloadBytes}B</span>
                  </div>
                  <div className="mt-0.5 break-all font-semibold">
                    {pkt.payload}
                  </div>
                  <div className="mt-0.5 text-[13px] text-[#595959]">
                    {isDropped
                      ? '손실됨'
                      : isRecovered
                        ? '복구 도착'
                        : isDelivered
                          ? '도착'
                          : pos}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Arrival Order vs Reassembled Output */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3">
            <div className="text-[13px] font-medium text-[#595959]">
              2. Host B 도착 순서 (실제 도착 기록)
            </div>
            <div className="tabular-nums mt-1.5 min-h-[1.75rem] font-mono text-[15px] text-[#111111]">
              {currentStep.arrivalOrder.length > 0
                ? currentStep.arrivalOrder.map((s) => `#${s}`).join(' → ')
                : '(아직 도착한 패킷 없음)'}
            </div>
          </div>

          <div className="min-w-0 rounded-[var(--r-sm)] border border-[var(--p-line)] bg-[#f4f4f4] p-3">
            <div className="text-[13px] font-medium text-[#595959]">
              3. 재조립 출력 ({params.protocol === 'TCP' ? 'Seq 순서 정렬' : '도착 순서 즉시 전달'})
            </div>
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2 font-mono text-[15px]">
              <span className="max-w-full break-all rounded bg-[#ffffff] px-2.5 py-0.5 font-semibold text-[#111111]">
                {currentStep.reassembledText || '(대기 중)'}
              </span>
              <span className="max-w-full break-all text-[13px] text-[#595959]">
                원본: {simulation.originalMessage}
              </span>
            </div>
          </div>
        </div>

        {/* TCP vs UDP Side-by-Side Comparison Box */}
        <div className="space-y-2 border-t border-[var(--p-line)] pt-3">
          <div className="text-[14px] font-medium text-[#111111]">
            같은 조건에서 TCP 대 UDP 최종 성능 비교
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {([simulation.comparison.tcp, simulation.comparison.udp] as const).map(
              (item) => {
                const isSelected = item.protocol === params.protocol;
                return (
                  <div
                    key={item.protocol}
                    className={[
                      'min-w-0 rounded-[var(--r-sm)] border p-3.5',
                      isSelected
                        ? 'border-2 border-[#1a4be0] bg-[#e9edf7]'
                        : 'border-[var(--p-line)] bg-[#f4f4f4]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-[#111111]">
                        {item.protocol}{' '}
                        <span className="text-[13px] font-normal text-[#595959]">
                          {item.protocol === 'TCP'
                            ? '(연결형 · ACK · 재전송)'
                            : '(비연결형 · 즉시 전달)'}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="rounded bg-[#1a4be0] px-2 py-0.5 text-[13px] font-medium text-[#ffffff]">
                          현재 재생
                        </span>
                      )}
                    </div>

                    <div className="tabular-nums mt-2.5 grid grid-cols-3 gap-2 font-mono text-[14px]">
                      <div className="rounded bg-[#ffffff] px-2.5 py-1.5">
                        <div className="text-[13px] text-[#595959]">총 단계</div>
                        <div className="font-semibold text-[#111111]">
                          {item.totalSteps}단계
                        </div>
                      </div>
                      <div className="rounded bg-[#ffffff] px-2.5 py-1.5">
                        <div className="text-[13px] text-[#595959]">재전송</div>
                        <div className="font-semibold text-[#111111]">
                          {item.retransmissions}회
                        </div>
                      </div>
                      <div className="rounded bg-[#ffffff] px-2.5 py-1.5">
                        <div className="text-[13px] text-[#595959]">무결성</div>
                        <div className="font-semibold text-[#1a4be0]">
                          {item.integrityPct}%
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 truncate font-mono text-[13px] text-[#595959]">
                      복원:{' '}
                      <span className="text-[#111111]">{item.reassembled}</span>
                    </div>
                  </div>
                );
              },
            )}
          </div>
        </div>
      </article>
    </section>
  );
}
