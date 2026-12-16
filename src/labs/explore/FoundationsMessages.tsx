import { useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound } from 'lucide-react';
import {
  buildRsaDemo, caesarTransform, computeLetterFrequencies,
  rsaDecrypt, rsaEncrypt, symmetricXorDemo,
} from '../crypto-lab/engine';
import { Activity, Options } from './Activity';

const sentence = 'MEET ME AT TEN';

function mostFrequent(text: string) {
  return computeLetterFrequencies(text).items.reduce((top, item) => item.count > top.count ? item : top);
}

function LetterStrip({ text, title }: { text: string; title: string }) {
  const top = mostFrequent(text);
  return (
    <div className="grid gap-2">
      <div className="flex justify-between text-sm">
        <strong>{title}</strong>
        <span>가장 자주 나온 글자 {top.letter} · {top.count}회</span>
      </div>
      <div className="flex gap-0.5" role="img" aria-label={title + ' ' + text}>
        {Array.from(text).map((letter, index) => (
          <span key={index} className={`rounded-md py-3 text-center font-mono text-lg font-bold ${
            letter === ' ' ? 'w-1.5' : letter === top.letter
              ? 'flex-1 bg-emerald-800 text-white' : 'flex-1 bg-white'
          }`}>{letter}</span>
        ))}
      </div>
    </div>
  );
}

export function ShiftLetters() {
  const [shift, setShift] = useState(0);
  const changed = caesarTransform(sentence, shift);
  const before = mostFrequent(sentence);
  const after = mostFrequent(changed);
  return (
    <Activity
      controls={<>
        <Options label="글자 이동 예시" value={shift} onChange={setShift}
          choices={[3, 7, 0].map(value => ({ value, label: value + '칸 이동' }))} />
        <label>
          알파벳 순서로 {shift}칸 이동
          <input type="range" min={0} max={25} value={shift}
            onChange={event => setShift(Number(event.target.value))} />
        </label>
      </>}
      result={<>가장 많이 나온 글자 · {before.letter} {before.count}회 → {after.letter} {after.count}회</>}
    >
      <LetterStrip text={sentence} title="원래 문장" />
      <LetterStrip text={changed} title={shift + '칸 이동'} />
    </Activity>
  );
}

const message = 42;
const sharedKey = 23;
const pair = buildRsaDemo(11n, 17n, 7n);

function sendNumber(usePair: boolean) {
  if (!usePair) return symmetricXorDemo(message, sharedKey);
  const ciphertext = rsaEncrypt(BigInt(message), pair.e, pair.n);
  return { ciphertext, decrypted: rsaDecrypt(ciphertext, pair.d, pair.n) };
}

function KeyCard({ name }: { name: '같은 열쇠' | '공개 열쇠' | '개인 열쇠' }) {
  const tone = name === '공개 열쇠' ? 'bg-blue-100 text-blue-950'
    : name === '개인 열쇠' ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-950';
  return (
    <div className={`grid justify-items-center gap-1 rounded-lg py-2 font-semibold ${tone}`}>
      <KeyRound size={18} aria-hidden="true" />
      <span>{name}</span>
    </div>
  );
}

type KeyMode = 'shared' | 'pair';

export function KeyDelivery() {
  const [mode, setMode] = useState<KeyMode>('shared');
  const [stage, setStage] = useState<'ready' | 'key' | 'sent'>('ready');
  const usePair = mode === 'pair';
  const keyPlaced = stage !== 'ready';
  const delivery = stage === 'sent' && sendNumber(usePair);
  const cell = 'grid min-h-44 content-start gap-2 rounded-xl bg-white p-1.5 text-center text-sm';
  return (
    <Activity
      controls={<>
        <button type="button" className="primary" disabled={keyPlaced} onClick={() => setStage('key')}>
          {usePair ? '공개 열쇠 전달하기' : '같은 열쇠 미리 나누기'}
        </button>
        <button type="button" disabled={stage !== 'key'} onClick={() => setStage('sent')}>암호문 보내기</button>
        <Options<KeyMode> label="열쇠 사용 방식" value={mode}
          choices={[{ value: 'shared', label: '열쇠 한 종류' }, { value: 'pair', label: '열쇠 두 종류' }]}
          onChange={value => {
            if (mode !== value) {
              setMode(value);
              setStage('ready');
            }
          }} />
      </>}
      result={delivery
        ? <>보낼 때는 {usePair ? '공개' : '같은'} 열쇠로 숫자를 바꾸고, 받을 때는 {usePair ? '개인' : '같은'} 열쇠로 {String(delivery.decrypted)}를 복원했어요.</>
        : keyPlaced ? (usePair ? '받는 사람이 공개 열쇠를 보냈어요. 개인 열쇠는 그대로예요.' : '두 사람이 미리 만나 같은 열쇠를 하나씩 가졌어요.')
        : <>받는 사람이 열쇠를 {usePair ? '두 종류' : '한 종류'} 가지고 있어요.</>}
    >
      <div className="grid grid-cols-3 gap-1.5">
        <div className={cell} role="group" aria-label="보내는 사람">
          <strong>보내는 사람</strong>
          <span>원문 {message}</span>
          {keyPlaced && <KeyCard name={usePair ? '공개 열쇠' : '같은 열쇠'} />}
        </div>
        <div className={cell} role="group" aria-label="전달 경로">
          <strong>전달 경로</strong>
          {usePair && keyPlaced && <div>
            <ArrowLeft size={17} className="mx-auto" aria-label="받는 쪽에서 보내는 쪽으로" />
            <KeyCard name="공개 열쇠" />
          </div>}
          {delivery && <div className="rounded-lg bg-emerald-900 py-1 text-white">
            <ArrowRight size={17} className="mx-auto" aria-label="보내는 쪽에서 받는 쪽으로" />
            <div>암호문</div>
            <strong>{String(delivery.ciphertext)}</strong>
          </div>}
          {!delivery && !(usePair && keyPlaced) && <span className="text-slate-600">비어 있음</span>}
        </div>
        <div className={cell} role="group" aria-label="받는 사람">
          <strong>받는 사람</strong>
          {usePair && <KeyCard name="공개 열쇠" />}
          <KeyCard name={usePair ? '개인 열쇠' : '같은 열쇠'} />
          {delivery && <span>복원 {String(delivery.decrypted)}</span>}
        </div>
      </div>
      <p className="text-center text-sm">가운데 칸은 주고받은 카드의 기록이에요.</p>
    </Activity>
  );
}
