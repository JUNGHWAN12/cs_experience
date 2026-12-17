import { useLayoutEffect, useRef } from 'react';
import type { PhysicalPwmParams } from './index';
import { Experiment, PercentControl } from './Experiment';
import { Lamp } from './Scenes';

interface SignalProps {
  percent: number;
  hz: PhysicalPwmParams['pwmFrequencyHz'];
  detailed?: boolean;
}

export function Signal({ percent, hz, detailed }: SignalProps) {
  // Keep the time axis fixed at four 490 Hz periods for both frequencies.
  const cycles = 4 * hz / 490;
  const width = 400 / cycles;
  const onWidth = width * percent / 100;
  const spans = Array.from({ length: cycles }, (_, i) => i * width);
  const count = percent === 0 ? '항상 꺼짐' : percent === 100 ? '항상 켜짐' : `${cycles}주기`;
  const path = percent === 0 || percent === 100
    ? `M0 ${percent === 0 ? 72 : 9} H400`
    : 'M0 72' + spans.map(x => ` V9 H${x + onWidth} V72 H${x + width}`).join('');

  return (
    <div>
      {!detailed && (
        <div className="iot-row">
          <h3>전기 신호 확대</h3><span>약 8.16ms 동안</span>
        </div>
      )}
      <svg
        viewBox={detailed ? '-32 0 434 84' : '0 0 400 81'}
        preserveAspectRatio={detailed ? 'xMidYMid meet' : 'none'}
        className={detailed ? 'h-auto w-full' : 'iot-wave'}
        role="img" aria-label={`약 8.16밀리초 동안 ${count}, 켜진 비율 ${percent}%`}
      >
        {detailed && (
          <g fontSize="11" fill="#595959">
            <text x="-27" y="13">5V</text><text x="-27" y="76">0V</text>
          </g>
        )}
        <path d="M0 9H400 M0 72H400" stroke="#9bb5d6" strokeDasharray="3 4" />
        {percent > 0 && spans.map(x => (
          <rect key={x} x={x} width={onWidth} y="9" height="63" fill="#c7ddff" />
        ))}
        <path d={path} stroke="#154bb7" fill="none" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex flex-wrap justify-between gap-1 text-sm">
        <b className="text-[#1349b9]">파란 띠는 켜진 시간</b>
        <span>{detailed && '약 8.16ms 동안 '}{count}</span>
      </div>
    </div>
  );
}

interface LightProps {
  params: PhysicalPwmParams;
  previous?: PhysicalPwmParams;
  percent: number;
  onChange: (patch: Partial<PhysicalPwmParams>) => void;
}

export function LightExperiment({ params, previous, percent, onChange }: LightProps) {
  const { inputMode, digitalHigh, sensorPercent, pwmFrequencyHz: hz } = params;
  const digital = inputMode === 'digital';
  const dimmer = useRef<HTMLInputElement>(null);
  const lightSwitch = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  function toggleMode() {
    moveFocus.current = true;
    onChange({ inputMode: digital ? 'analog' : 'digital' });
  }
  // Only move focus for a mode change initiated here, never on reload or in the advanced controls.
  useLayoutEffect(() => {
    if (moveFocus.current) {
      (digital ? lightSwitch.current : dimmer.current)?.focus();
      moveFocus.current = false;
    }
  }, [digital]);

  const period = 1000 / hz;
  const state = percent === 0 ? '꺼짐' : percent === 100 ? '최대'
    : percent === 50 ? '중간' : percent < 50 ? '어두움' : '밝음';
  let feedback = '파란 띠와 흰 빈칸 중 어느 쪽이 넓을 때 더 밝을까요?';
  if (digital) {
    feedback = `스위치가 ${digitalHigh ? '켜져' : '꺼져'} 있어요. 이 회로에서는 0%와 100% 두 상태만 고를 수 있어요.`;
  } else if (percent === 0 || percent === 100) {
    feedback = percent === 0
      ? '파란 띠가 사라졌어요. 한 번도 켜지지 않아 조명이 꺼져요.'
      : '빈틈이 사라졌어요. 계속 켜져 있어 가장 밝아요.';
  } else if (previous && previous.pwmFrequencyHz !== hz) {
    feedback = `${hz}Hz로 바꾸면 같은 시간에 ${4 * hz / 490}번 반복해요. 켜진 비율은 ${percent}%로 같아서 밝기 설정은 그대로예요.`;
  } else if (previous) {
    const change = previous.inputMode === 'digital' || previous.sensorPercent === percent
      ? '파란 띠와 흰 빈칸의 폭을 비교해 보세요.'
      : previous.sensorPercent < percent
        ? '켜진 시간이 길어져 더 밝아졌어요.'
        : '켜진 시간이 짧아져 더 어두워졌어요.';
    feedback = `한 주기의 ${percent}% 동안 켜져 있어요. ${change}`;
  }

  return (
    <Experiment
      title="켜고 끄기만 해도 밝기가 달라질까?"
      task={digital
        ? '스위치를 켜고 꺼 보세요. 조절기로 돌아가면 어떤 밝기를 더 만들 수 있을까요?'
        : '25%와 75%를 번갈아 눌러 보세요. 불빛이 밝아질 때 파란 띠의 폭은 어떻게 달라지나요?'}
      comparison={[
        ['입력', digital ? '스위치' : '조절기'], ['켜진 비율', percent + '%'],
        ['반복 속도', hz + 'Hz'], ['한 번 켜진 시간', (period * percent / 100).toFixed(2) + 'ms'],
        ['조명', state],
      ]}
      scene={<Lamp label={`교실 조명 설정 ${percent}%, ${state}`} percent={percent} />}
      readings={[['켜진 비율', `${percent}%`], ['꺼진 비율', `${100 - percent}%`], ['조명 상태', state]]}
      controls={
        <>
          {digital ? (
            <div>
              <div className="iot-row"><h3>스위치 입력</h3><strong>{percent}%</strong></div>
              <div className="iot-row flex-wrap">
                <button ref={lightSwitch} type="button" className="iot-primary" onClick={() => onChange({ digitalHigh: !digitalHigh })}>
                  {digitalHigh ? '스위치 끄기' : '스위치 켜기'}
                </button>
                <button type="button" onClick={toggleMode}>조절기로 돌아가기</button>
              </div>
              <p>조절기로 돌아가면 원래 값 {sensorPercent}%를 다시 불러와요.</p>
            </div>
          ) : (
            <PercentControl
              inputRef={dimmer} label="조명 조절기" percent={percent} choices={[0, 25, 50, 75, 100]}
              onChange={sensorPercent => onChange({ sensorPercent })}
            />
          )}
          <Signal hz={hz} percent={percent} />
          <div className="iot-row flex-wrap">
            <h3>반복 속도</h3>
            <div className="flex gap-2" role="group" aria-label="반복 속도">
              {([490, 980] as const).map(value => (
                <button type="button" key={value} aria-pressed={hz === value}
                  onClick={() => onChange({ pwmFrequencyHz: value })}>
                  {value}Hz
                </button>
              ))}
            </div>
          </div>
        </>
      }
      observed={!!previous || digital || percent === 0 || percent === 100}
      feedback={feedback}
    >
      <details>
        <summary>PWM은 어떻게 밝기를 바꿀까?</summary>
        <p>LED를 빠르게 켰다 끄면서 매번 켜 두는 시간을 조절해요. 이런 방식을 <b>펄스 폭 변조(PWM)</b>라고 해요. 한 주기에서 켜진 시간의 비율을 <b>듀티 사이클</b>이라고 불러요.</p>
        <p>지금 한 주기는 약 {period.toFixed(2)}ms예요. 이 중 약 {(period * percent / 100).toFixed(2)}ms 동안 켜져요. 같은 비율로 490Hz와 980Hz를 비교해 보세요.</p>
        <p>그림은 조명 설정에 따른 변화를 단순화했어요. 실제 눈에 느껴지는 밝기는 다를 수 있어요.</p>
      </details>
      <details>
        <summary>더 해 보기 · 스위치만으로 50%를 만들 수 있을까?</summary>
        <p>스위치의 켜짐과 꺼짐을 그대로 조명에 전달해 보세요. 조절기에서 선택한 중간 밝기도 만들 수 있을까요?</p>
        <button type="button" aria-pressed={digital} onClick={toggleMode}>
          스위치 입력 사용
        </button>
        <p>{digital ? '위의 스위치를 눌러 파란 띠가 어떻게 바뀌는지 살펴보세요.' : '버튼을 누르면 위의 조절기가 스위치로 바뀌어요.'}</p>
      </details>
    </Experiment>
  );
}
