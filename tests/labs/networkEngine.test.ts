import { StrictMode, createElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NetworkLab from '../../src/labs/network-lab';
import type {
  LabExperimentSummary,
  StepPlaybackState,
} from '../../src/labs/types';
import {
  ALL_MEDIA,
  DST_DOMAIN,
  DST_HOST_IP,
  FALLBACK_MESSAGE,
  MAX_PACKETS,
  NETWORK_DEVICES,
  PACKET_BURST_COUNT,
  SRC_HOST_IP,
  compareAllMedia,
  parsePacketRoutingParams,
  parseWiredWirelessParams,
  simulateMedium,
  simulatePacketRouting,
  splitMessageIntoPackets,
  type MediumId,
} from '../../src/labs/network-lab/engine';

function hasLoneSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        return true;
      }
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function assertUniqueSummaryLabels(summary: LabExperimentSummary): void {
  const paramLabels = summary.params.map((item) => item.label);
  const metricLabels = summary.metrics.map((item) => item.label);
  expect(new Set(paramLabels).size).toBe(paramLabels.length);
  expect(new Set(metricLabels).size).toBe(metricLabels.length);
  expect(summary.reproduceUrl).toBe('');
}

describe('network-lab pure engine: wired-wireless physics', () => {
  it('keeps optical fiber completely immune to obstacles and interference across 1..120m', () => {
    for (const distance of [1, 15, 60, 100, 120]) {
      const baseline = simulateMedium('fiber', distance, 0, 0, 50, 2026);
      const harsh = simulateMedium('fiber', distance, 5, 100, 50, 2026);

      expect(baseline.category).toBe('wired');
      expect(baseline.reachable).toBe(true);
      expect(baseline.lossRatePct).toBe(0);
      expect(baseline.deliveredCount).toBe(PACKET_BURST_COUNT);
      expect(baseline.packets).toHaveLength(PACKET_BURST_COUNT);

      expect(harsh.signalStrengthPct).toBe(baseline.signalStrengthPct);
      expect(harsh.effectiveThroughputMbps).toBe(
        baseline.effectiveThroughputMbps,
      );
      expect(harsh.rttMs).toBe(baseline.rttMs);
      expect(harsh.lossRatePct).toBe(0);
      expect(harsh.transferSeconds).toBe(baseline.transferSeconds);
      expect(harsh.packets).toEqual(baseline.packets);
    }
  });

  it('warns on UTP cable beyond 100m spec and ignores wall obstacles', () => {
    const utpWall0 = simulateMedium('ethernet-utp', 50, 0, 10, 25, 42);
    const utpWall5 = simulateMedium('ethernet-utp', 50, 5, 10, 25, 42);
    expect(utpWall0.utpOverSpec).toBe(false);
    expect(utpWall5.effectiveThroughputMbps).toBe(
      utpWall0.effectiveThroughputMbps,
    );
    expect(utpWall5.lossRatePct).toBe(utpWall0.lossRatePct);

    const utpAt100 = simulateMedium('ethernet-utp', 100, 1, 10, 25, 42);
    const utpAt118 = simulateMedium('ethernet-utp', 118, 1, 10, 25, 42);
    expect(utpAt100.utpOverSpec).toBe(false);
    expect(utpAt118.utpOverSpec).toBe(true);
    expect(utpAt118.lossRatePct).toBeGreaterThan(utpAt100.lossRatePct);
    expect(utpAt118.effectiveThroughputMbps).toBeLessThan(
      utpAt100.effectiveThroughputMbps,
    );
    expect(utpAt118.note).toContain('100m');
  });

  it('maintains strict monotonicity for wireless media as distance, obstacles, and interference increase', () => {
    const wirelessMedia: readonly MediumId[] = ['wifi', 'ble', 'cellular-5g'];

    for (const medium of wirelessMedia) {
      // Distance sweep
      let prev = simulateMedium(medium, 1, 1, 10, 20, 777);
      for (const d of [5, 15, 25, 40, 70, 100, 120]) {
        const cur = simulateMedium(medium, d, 1, 10, 20, 777);
        expect(cur.signalStrengthPct).toBeLessThanOrEqual(
          prev.signalStrengthPct,
        );
        expect(cur.effectiveThroughputMbps).toBeLessThanOrEqual(
          prev.effectiveThroughputMbps,
        );
        expect(cur.lossRatePct).toBeGreaterThanOrEqual(prev.lossRatePct);
        expect(cur.rttMs).toBeGreaterThanOrEqual(prev.rttMs);
        expect(cur.deliveredCount).toBeLessThanOrEqual(prev.deliveredCount);
        prev = cur;
      }

      // Obstacle sweep
      prev = simulateMedium(medium, 12, 0, 15, 20, 777);
      for (let obs = 1; obs <= 5; obs += 1) {
        const cur = simulateMedium(medium, 12, obs, 15, 20, 777);
        expect(cur.signalStrengthPct).toBeLessThanOrEqual(
          prev.signalStrengthPct,
        );
        expect(cur.effectiveThroughputMbps).toBeLessThanOrEqual(
          prev.effectiveThroughputMbps,
        );
        expect(cur.lossRatePct).toBeGreaterThanOrEqual(prev.lossRatePct);
        expect(cur.rttMs).toBeGreaterThanOrEqual(prev.rttMs);
        expect(cur.deliveredCount).toBeLessThanOrEqual(prev.deliveredCount);
        prev = cur;
      }

      // Interference sweep
      prev = simulateMedium(medium, 15, 1, 0, 20, 777);
      for (const noise of [15, 35, 55, 75, 100]) {
        const cur = simulateMedium(medium, 15, 1, noise, 20, 777);
        expect(cur.signalStrengthPct).toBeLessThanOrEqual(
          prev.signalStrengthPct,
        );
        expect(cur.effectiveThroughputMbps).toBeLessThanOrEqual(
          prev.effectiveThroughputMbps,
        );
        expect(cur.lossRatePct).toBeGreaterThanOrEqual(prev.lossRatePct);
        expect(cur.rttMs).toBeGreaterThanOrEqual(prev.rttMs);
        expect(cur.deliveredCount).toBeLessThanOrEqual(prev.deliveredCount);
        prev = cur;
      }
    }

    // Wi-Fi degrades noticeably under heavy walls/interference
    const wifiClean = simulateMedium('wifi', 10, 0, 0, 25, 10);
    const wifiHarsh = simulateMedium('wifi', 45, 4, 70, 25, 10);
    expect(wifiHarsh.effectiveThroughputMbps).toBeLessThan(
      wifiClean.effectiveThroughputMbps,
    );
    expect(wifiHarsh.lossRatePct).toBeGreaterThan(wifiClean.lossRatePct);

    // BLE drops off sharply past 20-40m with walls
    const bleFarWall = simulateMedium('ble', 35, 2, 20, 10, 10);
    expect(bleFarWall.reachable).toBe(false);
    expect(bleFarWall.effectiveThroughputMbps).toBe(0);
    expect(bleFarWall.lossRatePct).toBe(100);
    expect(bleFarWall.transferSeconds).toBeNull();
    expect(bleFarWall.deliveredCount).toBe(0);
  });

  it('produces deterministic seeded 20-packet bursts and compares all 5 media plus 5 devices', () => {
    const runA = simulateMedium('wifi', 35, 2, 40, 25, 12345);
    const runB = simulateMedium('wifi', 35, 2, 40, 25, 12345);
    expect(runA.packets).toHaveLength(PACKET_BURST_COUNT);
    expect(runA.packets).toEqual(runB.packets);
    expect(runA.deliveredCount).toBe(runB.deliveredCount);

    // Different seeds should not all produce the identical pattern under moderate loss
    const patterns = new Set(
      [1, 2, 3, 4, 5, 6].map((s) =>
        simulateMedium('wifi', 35, 2, 40, 25, s)
          .packets.map((p) => (p ? '1' : '0'))
          .join(''),
      ),
    );
    expect(patterns.size).toBeGreaterThan(1);

    const all = compareAllMedia(15, 1, 15, 25, 42);
    expect(all).toHaveLength(ALL_MEDIA.length);
    expect(all.filter((m) => m.category === 'wired')).toHaveLength(2);
    expect(all.filter((m) => m.category === 'wireless')).toHaveLength(3);
    expect(NETWORK_DEVICES).toHaveLength(5);
  });
});

describe('network-lab pure engine: packet splitting and routing', () => {
  it('handles empty/whitespace fallback, Korean multi-byte UTF-8, astral emoji surrogates, and max packet cap', () => {
    const emptyPackets = splitMessageIntoPackets('', 4);
    expect(emptyPackets.map((p) => p.payload).join('')).toBe(FALLBACK_MESSAGE);

    const spacePackets = splitMessageIntoPackets('    \t  ', 4);
    expect(spacePackets.map((p) => p.payload).join('')).toBe(FALLBACK_MESSAGE);

    const korean = '정보통신네트워크실습';
    const korPackets = splitMessageIntoPackets(korean, 3);
    expect(korPackets.map((p) => p.payload).join('')).toBe(korean);
    for (const pkt of korPackets) {
      expect(hasLoneSurrogate(pkt.payload)).toBe(false);
      expect(pkt.payloadBytes).toBe(pkt.payloadChars * 3);
    }

    const emojiMsg = '🌐📡🔗💻🚀🔒📶';
    const emojiPackets = splitMessageIntoPackets(emojiMsg, 2);
    const encoder = new TextEncoder();
    expect(emojiPackets.map((p) => p.payload).join('')).toBe(emojiMsg);
    for (const pkt of emojiPackets) {
      expect(hasLoneSurrogate(pkt.payload)).toBe(false);
      expect(pkt.payloadBytes).toBe(encoder.encode(pkt.payload).length);
      expect(pkt.payloadBytes).toBe(pkt.payloadChars * 4);
    }

    const longMsg = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789EXTRA';
    const cappedPackets = splitMessageIntoPackets(longMsg, 2);
    expect(cappedPackets.length).toBeLessThanOrEqual(MAX_PACKETS);
    expect(cappedPackets.map((p) => p.payload).join('')).toBe(
      longMsg.slice(0, 32),
    );
    expect(cappedPackets[0].seq).toBe(1);
    expect(cappedPackets[cappedPackets.length - 1].seq).toBe(
      cappedPackets.length,
    );
  });

  it('preserves exact srcIP/dstIP across every transit hop while updating srcMAC/dstMAC at each router', () => {
    const sim = simulatePacketRouting({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });

    expect(sim.steps[0].kind).toBe('dns');
    expect(sim.dnsRecord.domain).toBe(DST_DOMAIN);
    expect(sim.dnsRecord.ip).toBe(DST_HOST_IP);
    expect(sim.steps[1].kind).toBe('encapsulate');

    const forwardHops = sim.steps.filter(
      (step) =>
        (step.kind === 'hop' || step.kind === 'drop') &&
        step.direction === 'forward',
    );
    expect(forwardHops.length).toBeGreaterThanOrEqual(sim.packets.length * 4);

    const lastMacPairBySeq = new Map<number, string>();
    for (const step of forwardHops) {
      expect(step.header).not.toBeNull();
      expect(step.header!.srcIP).toBe(SRC_HOST_IP);
      expect(step.header!.dstIP).toBe(DST_HOST_IP);
      expect(step.header!.srcMAC).not.toBe(step.header!.dstMAC);

      const pairKey = `${step.header!.srcMAC}->${step.header!.dstMAC}`;
      const seq = step.activePacketSeq!;
      const prevPair = lastMacPairBySeq.get(seq);
      if (prevPair !== undefined) {
        expect(pairKey).not.toBe(prevPair);
      }
      lastMacPairBySeq.set(seq, pairKey);
    }

    // Verify full MAC chain diversity across hops (AA:10, BB:01, BB:02/BB:03, BB:04, CC:20)
    const distinctMacPairs = new Set(
      forwardHops.map((s) => `${s.header!.srcMAC}->${s.header!.dstMAC}`),
    );
    expect(distinctMacPairs.has('AA:10->BB:01')).toBe(true);
    expect(distinctMacPairs.has('BB:01->BB:02')).toBe(true);
    expect(distinctMacPairs.has('BB:01->BB:03')).toBe(true);
    expect(distinctMacPairs.has('BB:04->CC:20')).toBe(true);
  });

  it('recovers dropPacketIndex=1 via TCP retransmission (100% integrity) while UDP finishes in fewer steps with <100% integrity', () => {
    const tcpSim = simulatePacketRouting({
      protocol: 'TCP',
      dropPacketIndex: 1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });

    const udpSim = simulatePacketRouting({
      protocol: 'UDP',
      dropPacketIndex: 1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });

    expect(tcpSim.summary.retransmissions).toBe(1);
    expect(tcpSim.summary.integrityPct).toBe(100);
    expect(tcpSim.summary.reassembled).toBe(tcpSim.originalMessage);
    expect(tcpSim.summary.missingSeqs).toEqual([]);
    const timeoutStep = tcpSim.steps.find((s) => s.kind === 'timeout');
    expect(timeoutStep).toBeDefined();
    expect(timeoutStep!.fromNode).toBe('HostA');
    expect(timeoutStep!.toNode).toBeNull();
    expect(timeoutStep!.header).toBeNull();
    expect(tcpSim.steps.some((s) => s.isRetransmit)).toBe(true);

    expect(udpSim.summary.retransmissions).toBe(0);
    expect(udpSim.summary.totalSteps).toBeLessThan(tcpSim.summary.totalSteps);
    expect(udpSim.summary.integrityPct).toBeLessThan(100);
    expect(udpSim.summary.missingSeqs).toEqual([2]);
    expect(udpSim.summary.reassembled).toContain('□');
    expect(udpSim.steps.some((s) => s.kind === 'timeout')).toBe(false);
    expect(udpSim.steps.some((s) => s.isRetransmit)).toBe(false);

    // Side-by-side comparison matches standalone simulations
    expect(tcpSim.comparison.tcp).toEqual(tcpSim.summary);
    expect(tcpSim.comparison.udp).toEqual(udpSim.summary);
  });

  it('reroutes traffic via R3 when congestedLink is R1-R2 and avoids R3 otherwise', () => {
    const congested = simulatePacketRouting({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
    expect(congested.summary.usedLowerPath).toBe(true);
    expect(congested.summary.outOfOrder).toBe(true);
    expect(
      congested.steps.some((s) => s.fromNode === 'R3' || s.toNode === 'R3'),
    ).toBe(true);

    // Single-packet message still reroutes via R3 on R1-R2 congestion
    const single = simulatePacketRouting({
      protocol: 'UDP',
      dropPacketIndex: -1,
      message: 'HI',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
    expect(single.packets).toHaveLength(1);
    expect(single.summary.usedLowerPath).toBe(true);

    const r1r3Congested = simulatePacketRouting({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R3',
    });
    expect(r1r3Congested.summary.usedLowerPath).toBe(false);
    expect(
      r1r3Congested.steps.some((s) => s.fromNode === 'R3' || s.toNode === 'R3'),
    ).toBe(false);
    const r1ToR2Hops = r1r3Congested.steps.filter(
      (s) => s.kind === 'hop' && s.fromNode === 'R1' && s.toNode === 'R2',
    );
    expect(r1ToR2Hops).toHaveLength(r1r3Congested.packets.length);
    expect(r1ToR2Hops[0].message).toContain('R1-R3');
    expect(r1ToR2Hops[0].message).toContain('R2');
  });

  it('ignores prototype-inherited properties, arrays, and null in param parsers', () => {
    const inheritedWired = Object.create({
      medium: 'fiber',
      distanceM: 99,
      obstacles: 5,
      interference: 80,
      payloadMb: 150,
    }) as Record<string, unknown>;
    expect(parseWiredWirelessParams(inheritedWired)).toEqual({
      medium: 'wifi',
      distanceM: 15,
      obstacles: 1,
      interference: 15,
      payloadMb: 25,
    });
    expect(
      parseWiredWirelessParams(null as unknown as Record<string, unknown>),
    ).toEqual({
      medium: 'wifi',
      distanceM: 15,
      obstacles: 1,
      interference: 15,
      payloadMb: 25,
    });
    expect(
      parseWiredWirelessParams([] as unknown as Record<string, unknown>),
    ).toEqual({
      medium: 'wifi',
      distanceM: 15,
      obstacles: 1,
      interference: 15,
      payloadMb: 25,
    });

    const inheritedRouting = Object.create({
      protocol: 'UDP',
      dropPacketIndex: 1,
      message: 'INHERITED',
      mtuBytes: 7,
      congestedLink: 'none',
    }) as Record<string, unknown>;
    expect(parsePacketRoutingParams(inheritedRouting)).toEqual({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
    expect(
      parsePacketRoutingParams(null as unknown as Record<string, unknown>),
    ).toEqual({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
    expect(
      parsePacketRoutingParams([] as unknown as Record<string, unknown>),
    ).toEqual({
      protocol: 'TCP',
      dropPacketIndex: -1,
      message: 'HELLO_NET_2022',
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
  });
});

describe('NetworkLab component (<React.StrictMode>)', () => {
  it('renders wired-wireless preset, emits onPlaybackChange(null), updates params, handles device toggle, seed retry, and resetSignal', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'wired-wireless',
          presentationMode: false,
          resetSignal: 0,
          seed: 101,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const root = container.querySelector('section');
    expect(root).toHaveAttribute('data-lab-id', 'network-lab');
    expect(root).toHaveAttribute('data-preset-id', 'wired-wireless');
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);

    const initialSummary = onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(initialSummary);

    // Sliders have min-h-[44px]
    const distanceSlider = screen.getByLabelText('전송 거리') as HTMLInputElement;
    const obstacleSlider = screen.getByLabelText('콘크리트 벽 장애물') as HTMLInputElement;
    const noiseSlider = screen.getByLabelText('전파 간섭') as HTMLInputElement;
    const payloadSlider = screen.getByLabelText('전송 파일 크기') as HTMLInputElement;
    expect(distanceSlider.className).toContain('min-h-[44px]');
    expect(obstacleSlider.className).toContain('min-h-[44px]');
    expect(noiseSlider.className).toContain('min-h-[44px]');
    expect(payloadSlider.className).toContain('min-h-[44px]');

    // Modify controls
    fireEvent.click(screen.getByRole('button', { name: /UTP 이더넷/ }));
    fireEvent.change(distanceSlider, { target: { value: '115' } });
    fireEvent.change(obstacleSlider, { target: { value: '4' } });
    fireEvent.change(noiseSlider, { target: { value: '60' } });
    fireEvent.change(payloadSlider, { target: { value: '100' } });

    expect(screen.getByText(/100m 규격 초과 감쇠 경고/)).toBeInTheDocument();

    // Interactive topology device selection
    const apBtn = screen.getByRole('button', { name: /무선 AP/ });
    expect(apBtn.className).toContain('min-h-[44px]');
    fireEvent.click(apBtn);
    expect(apBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/SSID School-WiFi/)).toBeInTheDocument();

    // Retransmit with new seed
    fireEvent.click(screen.getByRole('button', { name: /새 20패킷 시드 재전송/ }));
    const lastSeedCall = onParamsChange.mock.calls.slice(-1)[0];
    expect(lastSeedCall[1]).not.toBe(101);

    // resetSignal restores defaults
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'wired-wireless',
          presentationMode: true,
          resetSignal: 1,
          seed: 101,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect((screen.getByLabelText('전송 거리') as HTMLInputElement).value).toBe('15');
    expect((screen.getByLabelText('콘크리트 벽 장애물') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('전파 간섭') as HTMLInputElement).value).toBe('15');
    expect((screen.getByLabelText('전송 파일 크기') as HTMLInputElement).value).toBe('25');
    expect(screen.getByRole('button', { name: /Wi-Fi 6/ })).toHaveAttribute('aria-pressed', 'true');

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('renders packet-routing preset, emits valid StepPlaybackState, steps through headers, and resets cleanly', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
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
    expect(root).toHaveAttribute('data-lab-id', 'network-lab');
    expect(root).toHaveAttribute('data-preset-id', 'packet-routing');
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBeGreaterThan(5);

    const summary = onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(summary);

    // Step forward to hop step (index 2: HostA -> R1)
    act(() => {
      latestPlayback!.onSeek(2);
    });
    expect(latestPlayback!.currentStep).toBe(2);
    expect(screen.getByText('192.168.1.10 → 192.0.2.10')).toBeInTheDocument();
    expect(screen.getByText('AA:10 → BB:01')).toBeInTheDocument();

    // Advance to next hop (index 3: R1 -> R2) — IP stays fixed, MAC changes
    act(() => {
      latestPlayback!.onStepDelta(1);
    });
    expect(screen.getByText('192.168.1.10 → 192.0.2.10')).toBeInTheDocument();
    expect(screen.getByText('BB:01 → BB:02')).toBeInTheDocument();

    // Switch to UDP and inject drop on packet #2 (index 1) -> resets playback to 0
    fireEvent.click(screen.getByRole('button', { name: /UDP/ }));
    const dropSelect = screen.getByLabelText('강제 패킷 손실 선택') as HTMLSelectElement;
    expect(dropSelect.className).toContain('min-h-[44px]');
    fireEvent.change(dropSelect, { target: { value: '1' } });
    expect(latestPlayback!.currentStep).toBe(0);

    // Clear message -> shows fallback note cleanly without crashing
    const msgInput = screen.getByLabelText('전송 메시지 입력') as HTMLInputElement;
    fireEvent.change(msgInput, { target: { value: '   ' } });
    expect(screen.getByText(/기본 메시지/)).toBeInTheDocument();

    // Reset via resetSignal
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
          presentationMode: false,
          resetSignal: 1,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('전송 메시지 입력') as HTMLInputElement).value).toBe('HELLO_NET_2022');
    expect((screen.getByLabelText('강제 패킷 손실 선택') as HTMLSelectElement).value).toBe('-1');
    expect(screen.getByRole('button', { name: /TCP/ })).toHaveAttribute('aria-pressed', 'true');
    expect(latestPlayback!.currentStep).toBe(0);

    const updatedSummary = onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary;
    assertUniqueSummaryLabels(updatedSummary);

    // Switch preset to wired-wireless -> clears playback bar to null
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'wired-wireless',
          presentationMode: false,
          resetSignal: 2,
          seed: 7,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(latestPlayback).toBeNull();

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('recovers cleanly from malformed initialParams and unknown presetId', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { container, rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'unknown-preset',
          presentationMode: false,
          resetSignal: 0,
          seed: 5,
          initialParams: {
            medium: 'satellite-laser',
            distanceM: Number.NaN,
            obstacles: 999,
            interference: -50,
            payloadMb: Infinity,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(container.querySelector('section')).toHaveAttribute(
      'data-preset-id',
      'wired-wireless',
    );
    const emittedWired = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(emittedWired).toEqual({
      medium: 'wifi',
      distanceM: 15,
      obstacles: 5,
      interference: 0,
      payloadMb: 25,
    });
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
          presentationMode: false,
          resetSignal: 1,
          seed: 5,
          initialParams: {
            protocol: 'SCTP',
            dropPacketIndex: 99,
            message: '   ',
            mtuBytes: Number.NaN,
            congestedLink: 'R9-R10',
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const emittedRouting = onParamsChange.mock.calls.slice(-1)[0][0];
    expect(emittedRouting).toEqual({
      protocol: 'TCP',
      dropPacketIndex: 2, // HELLO_NET (9 chars) / mtu 4 = 3 packets -> clamped max index 2
      message: FALLBACK_MESSAGE,
      mtuBytes: 4,
      congestedLink: 'R1-R2',
    });
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    unmount();
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
  });

  it('re-emits onPlaybackChange and onSummaryChange on resetSignal even when paused at step 0 with unchanged totalSteps, and shows accurate ACK first-hop MAC label', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    let latestPlayback: StepPlaybackState | null = null;
    const onPlaybackChange = vi.fn((pb: StepPlaybackState | null) => {
      latestPlayback = pb;
    });

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
          presentationMode: false,
          resetSignal: 0,
          seed: 12,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.isPlaying).toBe(false);
    const initialTotalSteps = latestPlayback!.totalSteps;

    // Simulate LabWorkspacePage clearing playbackState & summaryState on resetSignal without remounting
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    latestPlayback = null;

    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
          presentationMode: false,
          resetSignal: 1,
          seed: 12,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    expect(onPlaybackChange).toHaveBeenCalled();
    expect(latestPlayback).not.toBeNull();
    expect(latestPlayback!.currentStep).toBe(0);
    expect(latestPlayback!.totalSteps).toBe(initialTotalSteps);
    expect(onSummaryChange).toHaveBeenCalled();
    assertUniqueSummaryLabels(
      onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary,
    );

    // Re-hydrating from decoded initialParams on browser Back/Forward
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'packet-routing',
          presentationMode: false,
          resetSignal: 2,
          seed: 12,
          initialParams: {
            protocol: 'TCP',
            dropPacketIndex: 1,
            congestedLink: 'R1-R3',
            message: 'BACK_NAV',
            mtuBytes: 4,
          },
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect((screen.getByLabelText('전송 메시지 입력') as HTMLInputElement).value).toBe('BACK_NAV');
    expect((screen.getByLabelText('강제 패킷 손실 선택') as HTMLSelectElement).value).toBe('1');

    // Seek to ACK step (second-to-last step for TCP) and verify HostB -> R4 first return hop MAC label
    act(() => {
      latestPlayback!.onSeek(latestPlayback!.totalSteps - 2);
    });
    expect(screen.getByText('CC:20 → BB:04')).toBeInTheDocument();
    expect(screen.getByText('HostB → R4 (첫 반환 홉)')).toBeInTheDocument();

    // Seek to timeout step and verify sender-side timer card (no reverse header)
    const sim = simulatePacketRouting({
      protocol: 'TCP',
      dropPacketIndex: 1,
      congestedLink: 'R1-R3',
      message: 'BACK_NAV',
      mtuBytes: 4,
    });
    const timeoutIdx = sim.steps.findIndex((s) => s.kind === 'timeout');
    expect(timeoutIdx).toBeGreaterThan(0);
    act(() => {
      latestPlayback!.onSeek(timeoutIdx);
    });
    expect(
      screen.getByText(/송신측 ACK 타임아웃 감지 \(Host A 내부 타이머\)/),
    ).toBeInTheDocument();

    unmount();
  });

  it('re-emits summary/playback on wired-wireless resetSignal and deduplicates rapid retransmit seed clicks via state + effect', () => {
    const onParamsChange = vi.fn();
    const onSummaryChange = vi.fn();
    const onPlaybackChange = vi.fn();

    const { rerender, unmount } = render(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'wired-wireless',
          presentationMode: false,
          resetSignal: 0,
          seed: 55,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );

    const retryBtn = screen.getByRole('button', { name: /새 20패킷 시드 재전송/ });
    onParamsChange.mockClear();

    // Sequential rapid clicks while parent has not yet echoed updated seed prop
    fireEvent.click(retryBtn);
    const seedAfterFirst = onParamsChange.mock.calls.slice(-1)[0][1] as number;
    fireEvent.click(retryBtn);
    const seedAfterSecond = onParamsChange.mock.calls.slice(-1)[0][1] as number;
    expect(seedAfterFirst).not.toBe(55);
    expect(seedAfterSecond).not.toBe(55);
    expect(seedAfterSecond).not.toBe(seedAfterFirst);

    // Clear mocks and trigger resetSignal while already at default params
    onPlaybackChange.mockClear();
    onSummaryChange.mockClear();
    rerender(
      createElement(
        StrictMode,
        null,
        createElement(NetworkLab, {
          presetId: 'wired-wireless',
          presentationMode: false,
          resetSignal: 1,
          seed: 55,
          onParamsChange,
          onPlaybackChange,
          onSummaryChange,
        }),
      ),
    );
    expect(onPlaybackChange).toHaveBeenLastCalledWith(null);
    expect(onSummaryChange).toHaveBeenCalled();
    expect(
      (onSummaryChange.mock.calls.slice(-1)[0][0] as LabExperimentSummary).seed,
    ).toBe(55);

    unmount();
  });
});
