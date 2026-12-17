import type { CompareOp, IoTPipelineState } from './engine';
import type { Iot4StageParams } from './index';
import { Experiment, PercentControl } from './Experiment';
import { Garden } from './Scenes';

// At the boundary, move one percentage point to the opposite valve state.
const rules: Record<CompareOp, { suffix: string; step: number }> = {
  '<': { suffix: '보다 낮으면', step: -1 },
  '<=': { suffix: ' 이하면', step: 1 },
  '>': { suffix: '보다 높으면', step: 1 },
  '>=': { suffix: ' 이상이면', step: -1 },
};

interface FarmProps {
  params: Iot4StageParams;
  previous?: Iot4StageParams;
  pipeline: IoTPipelineState;
  onChange: (patch: Partial<Iot4StageParams>) => void;
}

export function FarmExperiment({ params, previous, pipeline, onChange }: FarmProps) {
  const { networkOnline: online, threshold, soilOp, soilMoisture: soil } = params;
  const { suffix, step } = rules[soilOp];
  const adjacent = threshold + step;
  const water = pipeline.actuatorOutput.servoAngleDeg > 0;
  const alerting = pipeline.actuatorOutput.cloudAlertActive;
  const valve = water ? '열림' : '닫힘';
  const record = pipeline.cloudAnalysis.logged ? '저장 중' : '저장 중단';
  const message = !online ? '전송 불가' : alerting ? '발송' : '대기';
  const connection = online ? '연결됨' : '끊김';
  const classroom = params.scenario === 'smart-classroom';
  const location = classroom ? '교실 화분' : '온실';
  const connectionChanged = previous && previous.networkOnline !== online;
  const ruleChanged = previous && (previous.threshold !== threshold || previous.soilOp !== soilOp);
  const relation = soil === threshold ? '같아요' : soil < threshold ? '낮아요' : '높아요';

  let task = `흙의 수분은 ${soil}% 그대로 두고 인터넷만 끊어 보세요. 급수와 알림 중 무엇이 멈출까요?`;
  if (ruleChanged) {
    task = '수분은 그대로 두고 급수 기준만 바꾸면 밸브가 어떻게 될까요?';
  } else if (!online) {
    task = soil === threshold
      ? `수분을 ${adjacent}%로 바꿔 보세요. 인터넷 없이도 밸브가 움직일까요?`
      : soil === adjacent
        ? '다시 연결하면 휴대폰 알림과 클라우드 기록은 어떻게 될까요?'
        : `수분을 ${threshold}%로 맞춘 뒤 ${adjacent}%로 바꿔 보세요. 인터넷 없이도 밸브가 움직일까요?`;
  } else if (!water) {
    task = '수분을 바꿔 밸브를 열어 보세요. 그 상태에서 인터넷을 끊으면 어떻게 될까요?';
  }

  let feedback = '어떤 장치가 인터넷 없이도 일할 수 있을까요?';
  if (connectionChanged) {
    feedback = online
      ? `새 측정값을 다시 저장해요. ${alerting ? '발송한 알림이 휴대폰에 도착했어요.' : '급수 조건에 맞지 않아 알림은 대기 중이에요.'}`
      : `${water ? '물은 계속 나와요.' : '밸브는 계속 닫혀 있어요.'} 새 기록과 휴대폰 알림은 멈췄어요. 무엇이 달랐을까요?`;
  } else if (previous) {
    const comparison = soil === threshold ? '기준과' : '기준보다';
    feedback = `수분이 ${comparison} ${relation}. 밸브가 ${water ? '열려요' : '닫혀요'}. ` +
      (online ? (alerting ? '알림도 보냈어요.' : '알림은 대기 중이에요.') : '인터넷이 끊겨도 장치가 직접 판단해요.');
  }

  return (
    <Experiment
      title="인터넷이 끊겨도 물이 나올까?"
      task={task}
      comparison={[
        ['연결', online ? '연결' : '끊김'], ['수분', soil + '%'],
        ['조건', soilOp + threshold + '%'], ['밸브', valve],
        ['기록', online ? '저장' : '중단'], ['알림', message],
      ]}
      scene={
        <Garden
          soil={soil} online={online} water={water} alerting={alerting}
          location={location} threshold={threshold} operator={soilOp}
          label={`${location} 수분 ${soil}%, 인터넷 ${connection}, 급수 밸브 ${valve}, 클라우드 기록 ${record}, 휴대폰 알림 ${message}`}
        />
      }
      readings={[
        ['급수 밸브', valve, water ? '' : 'idle'],
        ['클라우드 기록', record, online ? '' : 'cut'],
        ['휴대폰 알림', message, !online ? 'cut' : alerting ? '' : 'idle'],
      ]}
      controls={
        <>
          <div className="iot-row">
            <div>
              <h3>인터넷</h3>
              <span className={online ? 'iot-link' : 'iot-link offline'}>{connection}</span>
            </div>
            <button
              type="button" className="iot-primary"
              onClick={() => onChange({ networkOnline: !online })}
            >
              {online ? '연결 끊기' : '다시 연결'}
            </button>
          </div>
          <PercentControl
            label="흙의 수분" percent={soil}
            choices={[threshold + 8 * step, adjacent, threshold]}
            onChange={soilMoisture => onChange({ soilMoisture })}
          />
          <div>
            <h3>{classroom ? '교실 화분에 물을 주는 규칙' : '물을 주는 규칙'}</h3>
            <p>수분이 {threshold}%{suffix} 밸브가 열려요.</p>
          </div>
        </>
      }
      observed={!!previous}
      feedback={feedback}
    >
      <details>
        <summary>센서부터 알림까지, 신호는 어디로 갈까?</summary>
        <p><b>{online
          ? `수분 감지 → 인터넷 전송 → 클라우드 저장·판단 → 밸브 ${valve} · 알림 ${message}`
          : `수분 감지 → 장치가 직접 판단 → 밸브 ${valve} · 인터넷 전송 중단`}</b></p>
        <p>이 장치는 급수 규칙을 자체적으로 저장해요. 인터넷이 끊겨도 센서로 흙의 수분을 읽고 밸브를 조절할 수 있어요. 이를 <b>로컬 제어</b>라고 해요.</p>
        <p>인터넷에 연결하면 <b>클라우드</b>에 새 측정값을 저장하고 급수 조건에 맞을 때 휴대폰으로 알림을 보내요. 이렇게 기기가 네트워크로 정보를 주고받는 것이 <b>사물인터넷(IoT)</b>이에요.</p>
        <p>이 실험에서는 수분을 직접 정해요. 물이 나온 뒤 시간이 지나며 흙이 젖는 과정은 생략했어요.</p>
      </details>
      <details>
        <summary>더 해 보기 · 물을 주는 기준 바꾸기</summary>
        <PercentControl
          label="급수 기준" percent={threshold} min={10} max={90}
          onChange={threshold => onChange({ threshold })}
        />
        <p>흙의 수분은 그대로 두고 기준만 움직여 보세요. 수분과 기준이 같아지면 밸브는 어떻게 될까요?</p>
      </details>
    </Experiment>
  );
}
