import { useId } from 'react';

interface GardenProps {
  label: string;
  soil: number;
  online: boolean;
  water: boolean;
  alerting: boolean;
}

export function Garden({ label, soil, online, water, alerting }: GardenProps) {
  const id = useId();
  return (
    <svg className="iot-art" viewBox="0 0 520 276" preserveAspectRatio="xMidYMax meet" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${id}-pot`} x2=".1" y2="1">
          <stop stopColor="#dc8d54" />
          <stop offset="1" stopColor="#bf5d39" />
        </linearGradient>
        <pattern id={`${id}-dot`} width="17" height="17" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1" fill="#97bbaa" opacity=".35" />
        </pattern>
      </defs>
      <rect x="-520" width="1560" height="276" fill={`url(#${id}-dot)`} />
      <rect x="-520" y="240" width="1560" height="36" fill="#c8e0d1" />
      <path d="M30 240V88Q30 52 73 52h207q31 0 31 35v153" fill="#f4fff9" fillOpacity=".49" stroke="#fff" strokeWidth="5" />
      <ellipse cx="179" cy="241" rx="121" ry="9" fill="#94b5a3" opacity=".45" />
      <path d="M64 232V106a14 14 0 0 1 14-14h34v22" stroke="#244851" strokeWidth="15" fill="none" />
      <path d="M61 232V105q0-16 14-16h37" stroke="#54767e" strokeWidth="4" fill="none" />
      <path d="M96 104h32l5 11H91Z" fill="#37636e" />
      <g stroke="#244851" strokeWidth="4" strokeLinecap="round">
        <circle cx="64" cy="159" r="13" fill="#fff" />
        <path d={water ? 'M64 152v14' : 'M57 159h14'} stroke={water ? '#06825f' : '#984229'} />
      </g>
      <g opacity={water ? 1 : 0} fill="#2587cd">
        <path d="M100 118q-10 14 0 14t0-14M116 131q-10 14 0 14t0-14M129 119q-10 14 0 14t0-14M102 144q-10 14 0 14t0-14M130 147q-10 14 0 14t0-14" />
      </g>
      <g stroke="#197254" strokeWidth="5" fill="none" strokeLinecap="round">
        <path d="M181 190q-9-62 15-105M184 155l-28-21m27-5 30-23" />
      </g>
      <path fill="#308860" d="M179 149Q148 162 131 114q39-2 48 35" />
      <path fill="#50aa61" d="M188 115q2-40 53-42-11 51-53 42" />
      <path fill="#78bc55" d="M191 97q-40-4-38-45 45 9 38 45" />
      <path fill="#26764e" d="M184 166q15-37 57-30-13 33-57 30" />
      <path d="M178 149l-29-22m39-12 31-26m-31 7-21-27m19 96 37-21" fill="none" stroke="#abdb86" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M102 182h160l-11 49q-1 9-12 9H125q-10 0-12-9Z" fill={`url(#${id}-pot)`} />
      <rect x="92" y="173" width="180" height="19" rx="5" fill="#d8794f" />
      <ellipse cx="182" cy="174" rx="88" ry="6" fill="#764731" />
      <path d="M254 173v-52" stroke="#214a43" strokeWidth="5" />
      <rect x="226" y="87" rx="8" width="66" height="48" fill="#143d40" />
      <text x="259" y="117" fontSize="19" textAnchor="middle" fontWeight="bold" fill="white">{soil}%</text>
      <g fontSize="15" fontWeight="bold" textAnchor="middle">
        <rect x="135" y="199" width="94" height="29" rx="7" fill="#80371e" />
        <text x="182" y="219" fill="white">수분 센서</text>
        <path d="M259 87V42H414v43" fill="none" strokeWidth="3" stroke={online ? '#00765b' : '#9a6049'} strokeDasharray={online ? '7 3' : '3 9'} />
        <rect x="288" y="23" width="102" height="36" rx="18" fill="white" />
        <text x="339" y="47" fill={online ? '#006552' : '#984229'}>{online ? '연결됨' : '끊김'}</text>
      </g>
      <ellipse cx="414" cy="241" rx="68" ry="7" fill="#96b8a5" opacity=".45" />
      <rect x="356" y="78" width="116" height="161" rx="17" fill="#1a3842" />
      <rect x="363" y="86" width="102" height="144" rx="12" fill="#fff" />
      <path d="M400 91h28m-30 132h32" stroke="#163841" strokeWidth="4" strokeLinecap="round" />
      <g opacity={alerting ? 1 : 0.3} fill="#efad3b">
        <circle cx="414" cy="138" r="28" fill="#fff2cd" />
        <path d="M397 148q6-6 6-14a11 11 0 0 1 22 0q1 10 6 14Z" />
        <circle cx="414" cy="151" r="3" />
        <path d="M391 137q0-10 7-16m39 16q0-10-7-16" fill="none" stroke="#b56b01" strokeWidth="2.8" strokeLinecap="round" />
      </g>
      <path d="M395 117l39 40" stroke="#95421e" strokeWidth="4" strokeLinecap="round" opacity={online ? 0 : 1} />
      <text x="414" y="191" textAnchor="middle" fontSize="16" fontWeight="700" fill="#153e39">{!online ? '연결 끊김' : alerting ? '급수 알림' : '알림 없음'}</text>
    </svg>
  );
}

export function Lamp({ label, percent }: { label: string; percent: number }) {
  const id = useId();
  const power = percent / 100;
  return (
    <svg className="iot-art" viewBox="0 0 520 259" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${id}-night`} x2="0" y2="1">
          <stop stopColor="#162c4b" />
          <stop offset="1" stopColor="#365672" />
        </linearGradient>
        <linearGradient id={`${id}-sun`} x2="0" y2="1">
          <stop stopColor="#ffe596" />
          <stop offset="1" stopColor="#fff1cc" stopOpacity=".36" />
        </linearGradient>
      </defs>
      <rect width="520" height="259" fill={`url(#${id}-night)`} />
      <rect x="330" y="14" width="156" height="155" rx="8" fill="#46647c" />
      <rect x="340" y="24" width="136" height="135" rx="3" fill="#142a48" />
      <path d="M407 18v146M337 88h145" stroke="#46647c" strokeWidth="7" />
      <path d="M437 43a13 13 0 1 0 18 18 16 16 0 0 1-18-18" fill="#fce6af" />
      <g fill="#fdedbc">
        <circle cx="368" cy="55" r="2.2" />
        <circle cx="430" cy="112" r="1.8" />
        <circle cx="386" cy="36" r="1.8" />
        <circle cx="359" cy="71" r="1.6" />
        <circle cx="463" cy="76" r="1.3" />
      </g>
      <path d="M0 200h520v59H0Z" fill="#997663" />
      <path d="M0 232h520v27H0Z" fill="#58493f" />
      <path d="M95 209L60 94l136-53 31 29" stroke="#abc4d2" fill="none" strokeLinecap="round" strokeWidth="11" />
      <g fill="#519490" stroke="#9ad2c9" strokeWidth="5">
        <circle cx="60" cy="94" r="12" />
        <circle cx="196" cy="41" r="9" />
      </g>
      <path d="M37 219q2-19 20-19h76q17 0 19 19Z" fill="#609d9a" />
      <path d="M430 149l7 51m21-46-10 46" stroke="#e2a781" strokeWidth="7" />
      <path d="M419 171h46l-6 41h-34Z" fill="#df9763" />
      <path d="M179 216l18-18h154l30 18-102 8Z" fill="#416d85" />
      <path d="M179 215l28-25q32-6 72 4 37-10 68-4l34 25q-52-3-102 5-55-9-100-5" fill="#cce0e5" />
      <path d="M279 194v26" stroke="#70868c" strokeWidth="2" />
      <g opacity={Math.pow(power, 0.74)}>
        <path d="M185 99L124 212H401L281 99Z" fill={`url(#${id}-sun)`} />
        <ellipse cx="263" cy="212" rx="139" ry="15" fill="#fff1bc" opacity=".64" />
      </g>
      <path d="M185 102l18-40q31-9 56 0l22 40Z" fill="#65afa3" />
      <ellipse cx="233" cy="103" rx="48" ry="6.5" fill="#133442" />
      <ellipse opacity={power === 0 ? 0 : 0.25 + 0.75 * power} cx="233" cy="103" rx="46" ry="5" fill="#ffe387" />
      <rect x="16" y="15" width="120" height="36" rx="18" fill="#ffffff" opacity=".95" />
      <text x="76" y="39" textAnchor="middle" fontSize="16" fill="#143747" fontWeight="bold">LED · {percent}%</text>
    </svg>
  );
}
