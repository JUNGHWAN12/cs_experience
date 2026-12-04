import { createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import IotPhysicalLab from '../../src/labs/iot-physical-lab';
import {
  DEFAULT_IOT_RULES,
  clamp,
  evaluateIoTPipeline,
  mapAnalogToPwm,
  type IoTRule,
  type NetworkConfig,
  type SensorReadings,
} from '../../src/labs/iot-physical-lab/engine';

const BASE_READINGS: SensorReadings = {
  temperature: 24,
  light: 520,
  distanceCm: 45,
  soilMoisture: 32,
};

const ONLINE_MQTT: NetworkConfig = {
  protocol: 'MQTT',
  online: true,
  latencyMs: 120,
};

describe('iot-physical-lab pure engine', () => {
  it('delivers packets, logs to cloud, evaluates matching rules, and activates servo/cloudAlert when online and soilMoisture < threshold', () => {
    const state = evaluateIoTPipeline(
      { ...BASE_READINGS, soilMoisture: 32 },
      ONLINE_MQTT,
      DEFAULT_IOT_RULES,
    );

    expect(state.sensing.soilMoisture).toBe(32);
    expect(state.networkPacket.status).toBe('delivered');
    expect(state.networkPacket.protocol).toBe('MQTT');
    expect(state.networkPacket.latencyMs).toBe(120);
    expect(state.networkPacket.bytes).toBeGreaterThan(0);
    expect(JSON.parse(state.networkPacket.payloadJson)).toBeTruthy();

    expect(state.cloudAnalysis.logged).toBe(true);
    expect(state.cloudAnalysis.triggeredRuleIds).toContain('soil-valve-local');
    expect(state.cloudAnalysis.triggeredRuleIds).toContain('soil-cloud-alert');

    expect(state.actuatorOutput.servoAngleDeg).toBeGreaterThan(0);
    expect(state.actuatorOutput.cloudAlertActive).toBe(true);
    expect(state.actuatorOutput.localFallbackActive).toBe(false);
  });

  it('drops packets and disables cloud logging/alerts while distinguishing local direct fallback when offline (C4)', () => {
    const state = evaluateIoTPipeline(
      { ...BASE_READINGS, soilMoisture: 25 },
      { protocol: 'Wi-Fi', online: false, latencyMs: 80 },
      DEFAULT_IOT_RULES,
    );

    // Sensing still captures live sensor values even when network is down
    expect(state.sensing.soilMoisture).toBe(25);
    expect(state.sensing.temperature).toBe(24);
    expect(state.sensing.light).toBe(520);

    // Network transmission and cloud storage/analysis are blocked
    expect(state.networkPacket.status).toBe('dropped');
    expect(state.cloudAnalysis.logged).toBe(false);
    expect(state.cloudAnalysis.triggeredRuleIds).toEqual([]);

    // Cloud-dependent alerts must NOT fire, while local controller fallback is explicitly marked
    expect(state.actuatorOutput.cloudAlertActive).toBe(false);
    expect(state.actuatorOutput.localFallbackActive).toBe(true);
    expect(state.actuatorOutput.servoAngleDeg).toBeGreaterThan(0);

    // When only cloud-dependent rules match offline, localFallbackActive remains false
    const cloudOnlyRules: IoTRule[] = [
      {
        id: 'cloud-only-valve',
        sensor: 'soilMoisture',
        op: '<',
        threshold: 40,
        target: 'servoValve',
        cloudDependent: true,
        label: '클라우드 전용 밸브',
      },
      {
        id: 'cloud-only-alert',
        sensor: 'soilMoisture',
        op: '<',
        threshold: 40,
        target: 'cloudAlert',
        cloudDependent: true,
        label: '클라우드 원격 알림',
      },
    ];
    const cloudOnlyOffline = evaluateIoTPipeline(
      { ...BASE_READINGS, soilMoisture: 25 },
      { protocol: 'BLE', online: false, latencyMs: 50 },
      cloudOnlyRules,
    );
    expect(cloudOnlyOffline.actuatorOutput.cloudAlertActive).toBe(false);
    expect(cloudOnlyOffline.actuatorOutput.servoAngleDeg).toBe(0);
    expect(cloudOnlyOffline.actuatorOutput.localFallbackActive).toBe(false);
  });

  it('clamps out-of-range and NaN inputs cleanly in clamp and mapAnalogToPwm', () => {
    expect(clamp(-10, 0, 100)).toBe(0);
    expect(clamp(150, 0, 100)).toBe(100);
    expect(clamp(Number.NaN, 0, 100)).toBe(0);

    expect(mapAnalogToPwm(-50)).toEqual({
      pwmPercent: 0,
      servoAngleDeg: 0,
      adc10Bit: 0,
    });
    expect(mapAnalogToPwm(2000)).toEqual({
      pwmPercent: 100,
      servoAngleDeg: 180,
      adc10Bit: 1023,
    });
    expect(mapAnalogToPwm(50, 100)).toEqual({
      pwmPercent: 50,
      servoAngleDeg: 90,
      adc10Bit: 512,
    });

    const nanResult = mapAnalogToPwm(Number.NaN);
    expect(Number.isNaN(nanResult.pwmPercent)).toBe(false);
    expect(Number.isNaN(nanResult.servoAngleDeg)).toBe(false);
    expect(Number.isNaN(nanResult.adc10Bit)).toBe(false);
    expect(nanResult).toEqual({
      pwmPercent: 0,
      servoAngleDeg: 0,
      adc10Bit: 0,
    });
  });

  it('evaluates rule comparison operators (<, >, <=, >=) accurately at threshold boundaries', () => {
    const makeRule = (op: IoTRule['op'], threshold: number): IoTRule[] => [
      {
        id: `test-${op}`,
        sensor: 'temperature',
        op,
        threshold,
        target: 'coolingFan',
        cloudDependent: true,
        label: `온도 ${op} ${threshold}`,
      },
    ];

    const atBoundary: SensorReadings = { ...BASE_READINGS, temperature: 28 };
    const belowBoundary: SensorReadings = { ...BASE_READINGS, temperature: 27 };
    const aboveBoundary: SensorReadings = { ...BASE_READINGS, temperature: 29 };

    // '<'
    expect(
      evaluateIoTPipeline(belowBoundary, ONLINE_MQTT, makeRule('<', 28)).actuatorOutput.coolingFanOn,
    ).toBe(true);
    expect(
      evaluateIoTPipeline(atBoundary, ONLINE_MQTT, makeRule('<', 28)).actuatorOutput.coolingFanOn,
    ).toBe(false);

    // '<='
    expect(
      evaluateIoTPipeline(atBoundary, ONLINE_MQTT, makeRule('<=', 28)).actuatorOutput.coolingFanOn,
    ).toBe(true);
    expect(
      evaluateIoTPipeline(aboveBoundary, ONLINE_MQTT, makeRule('<=', 28)).actuatorOutput.coolingFanOn,
    ).toBe(false);

    // '>'
    expect(
      evaluateIoTPipeline(aboveBoundary, ONLINE_MQTT, makeRule('>', 28)).actuatorOutput.coolingFanOn,
    ).toBe(true);
    expect(
      evaluateIoTPipeline(atBoundary, ONLINE_MQTT, makeRule('>', 28)).actuatorOutput.coolingFanOn,
    ).toBe(false);

    // '>='
    expect(
      evaluateIoTPipeline(atBoundary, ONLINE_MQTT, makeRule('>=', 28)).actuatorOutput.coolingFanOn,
    ).toBe(true);
    expect(
      evaluateIoTPipeline(belowBoundary, ONLINE_MQTT, makeRule('>=', 28)).actuatorOutput.coolingFanOn,
    ).toBe(false);
  });
});

describe('IotPhysicalLab component presets & LabRuntimeProps contract', () => {
  it('renders iot-4stage preset, toggles network offline (C4), and emits null playback + 3-part summary', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    render(
      createElement(IotPhysicalLab, {
        presetId: 'iot-4stage',
        presentationMode: false,
        resetSignal: 0,
        seed: 42,
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(onParamsChange).toHaveBeenCalled();
    expect(onSummaryChange).toHaveBeenCalled();
    const firstSummary = onSummaryChange.mock.calls[0][0];
    expect(firstSummary.reproduceUrl).toBe('');
    expect(firstSummary.observationNote).toContain('① 구성요소·동작 원리');
    expect(firstSummary.observationNote).toContain('② 입출력 장치 구성');
    expect(firstSummary.observationNote).toContain('③ 제어 규칙 및 실행 결과');

    expect(screen.getByText(/설계·연습용 가상 시뮬레이터/)).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', {
      name: /네트워크 연결됨/,
    });
    fireEvent.click(toggleBtn);

    expect(
      screen.getByText(/네트워크 단절 상태 — 단순 피지컬 컴퓨팅 vs IoT 차이 확인/),
    ).toBeInTheDocument();
    const latestSummary =
      onSummaryChange.mock.calls[onSummaryChange.mock.calls.length - 1][0];
    expect(latestSummary.metrics.some((m: { value: string }) => m.value.includes('로컬 제어기 비상 폴백'))).toBe(true);
  });

  it('renders physical-pwm preset with ADC/PWM readouts and reacts to digital/analog toggles and resetSignal', () => {
    const onParamsChange = vi.fn();
    const onPlaybackChange = vi.fn();
    const onSummaryChange = vi.fn();

    const { rerender } = render(
      createElement(IotPhysicalLab, {
        presetId: 'physical-pwm',
        presentationMode: false,
        resetSignal: 0,
        seed: 7,
        initialParams: { sensorPercent: 75, pwmFrequencyHz: 980 },
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );

    expect(onPlaybackChange).toHaveBeenCalledWith(null);
    expect(screen.getByText('실시간 PWM 사각파 파형 (Duty Cycle 75%)')).toBeInTheDocument();
    expect(screen.getAllByText('135°').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('img', { name: '서보 모터 각도 135도' })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /디지털 입력 \(D2 · 0\/1 스위치\)/ }),
    );
    expect(screen.getByText('실시간 PWM 사각파 파형 (Duty Cycle 100%)')).toBeInTheDocument();

    // Reset signal re-hydrates from initialParams cleanly
    rerender(
      createElement(IotPhysicalLab, {
        presetId: 'physical-pwm',
        presentationMode: false,
        resetSignal: 1,
        seed: 7,
        initialParams: undefined,
        onParamsChange,
        onPlaybackChange,
        onSummaryChange,
      }),
    );
    expect(screen.getByText('실시간 PWM 사각파 파형 (Duty Cycle 50%)')).toBeInTheDocument();
  });
});
