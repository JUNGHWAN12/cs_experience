import { useId } from 'react';

interface GardenProps {
  label: string;
  soil: number;
  threshold: number;
  operator: string;
  location: string;
  online: boolean;
  water: boolean;
  alerting: boolean;
}

export function Garden({ label, soil, online, water, alerting, threshold, operator, location }: GardenProps) {
  const mark = 255 - 46 * threshold / 100;
  const fillHeight = 46 * soil / 100;
  const signal = online ? '#116B4E' : '#9a3515';
  return (
    <svg className="iot-art garden-art" viewBox="0 0 560 320" role="img" aria-label={label}>
      <rect x="10" y="10" width="322" height="298" rx="14" fill="#EFF4FA" stroke="#C8D6E7" strokeWidth="1.5"/>
      <text x="24" y="32" fontSize="16" fontWeight="700" fill="#39485E">{location} · 로컬 제어</text>
      <rect x="22" y="266" width="298" height="10" rx="5" fill="#D5E0EC"/>
      <path d="M54 266V86a14 14 0 0 1 14-14h78v20" fill="none" stroke="#2D465E" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M51 266V86a12 12 0 0 1 12-12h80" fill="none" stroke="#5F7A94" strokeWidth="3.5" strokeLinecap="round"/>
      <path d="M128 88h36l6 12h-48z" fill="#3C5A76"/>
      <g>
        <circle cx="54" cy="168" r="21" fill="#FFFFFF" stroke="#2D465E" strokeWidth="4"/>
        <circle cx="54" cy="168" r="15" fill="#E5F4FB"/>
        <g transform={water ? undefined : 'rotate(90 54 168)'}>
          <path d="M54 156v24" stroke="#0B6E99" strokeWidth="5.5" strokeLinecap="round"/>
          <circle cx="54" cy="168" r="3.5" fill="#FFFFFF" stroke="#0B6E99" strokeWidth="2"/>
        </g>
        <rect className="garden-detail" x="18" y="196" width="72" height="22" rx="6" fill="#FFFFFF" stroke="#C5D3E3" strokeWidth="1.2"/>
        <text x="54" y="211" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0B6E99">{water ? '밸브 열림' : '밸브 닫힘'}</text>
      </g>
      <g opacity={water ? 1 : 0} fill="#0B6E99">
        <g>
          <path d="M134 108c-4 6-4 11 0 11s4-5 0-11z"/>
          <path d="M148 116c-4 6-4 11 0 11s4-5 0-11z"/>
          <path d="M161 108c-4 6-4 11 0 11s4-5 0-11z"/>
        </g>
        <g>
          <path d="M140 132c-4 6-4 11 0 11s4-5 0-11z"/>
          <path d="M155 136c-4 6-4 11 0 11s4-5 0-11z"/>
          <path d="M131 150c-3.5 5-3.5 9.5 0 9.5s3.5-4.5 0-9.5z"/>
          <path d="M162 152c-3.5 5-3.5 9.5 0 9.5s3.5-4.5 0-9.5z"/>
        </g>
      </g>
      <g>
        <path d="M154 190c-2-26 2-52 8-76" fill="none" stroke="#146C4F" strokeWidth="4.5" strokeLinecap="round"/>
        <path d="M156 164l-22-16M158 144l24-18" fill="none" stroke="#146C4F" strokeWidth="3.6" strokeLinecap="round"/>
        <path d="M154 162c-24 6-38-12-34-30 22 0 34 12 34 30z" fill="#1F8A65"/>
        <path d="M160 142c4-22 24-30 40-22-8 22-22 28-40 22z" fill="#2A9D74"/>
        <path d="M161 118c-18-6-26-22-18-36 18 6 24 20 18 36z" fill="#3FB285"/>
        <path d="M158 172c16-14 34-14 44-4-12 16-28 16-44 4z" fill="#177858"/>
      </g>
      <rect x="98" y="186" width="132" height="14" rx="5" fill="#C4744A"/>
      <path d="M105 200h118l-8 66H113z" fill="#B2623B"/>
      <rect x="118" y="206" width="92" height="52" rx="6" fill="#233245"/>
      <rect x="121" y="209" width="86" height="46" rx="4" fill="#8C674B"/>
      <rect x="121" y={255 - fillHeight} width="86" height={fillHeight} rx="3" fill="#0B6E99" fillOpacity="0.48"/>
      <line x1="121" y1={mark} x2="207" y2={mark} stroke="#FFFFFF" strokeWidth="1.6" strokeDasharray="4 3"/>
      <text x="157" y={mark < 230 ? 249 : 224} textAnchor="middle" fontSize="13" fontWeight="700" fill="white">기준 {threshold}%</text>
      <path d="M196 202v38M202 202v38" stroke="#CBD5E1" strokeWidth="2.6" strokeLinecap="round"/>
      <rect x="191" y="191" width="16" height="13" rx="3" fill="#1E293B"/>
      <path d="M199 191v-24h47" fill="none" stroke="#334E68" strokeWidth="3" strokeLinejoin="round"/>
      <rect x="246" y="114" width="76" height="84" rx="10" fill="#16263A"/>
      <rect x="254" y="124" width="60" height="32" rx="6" fill="#0D1928"/>
      <text x="284" y="146" textAnchor="middle" fontSize="18" fontWeight="800" fill="#7DD3FC" fontFamily="monospace">{soil}%</text>
      <text x="284" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill="#E2E8F0">로컬 제어기</text>
      <circle className="garden-detail" cx="261" cy="186" r="4" fill="#38BDF8"/>
      <text x="270" y="189" fontSize="13" fontWeight="700" fill="#93C5FD">{operator}{threshold}%</text>
      <path d="M284 198v88H54v-68" fill="none" stroke="#9FB3C8" strokeWidth="4" strokeLinejoin="round"/>
      <path strokeDasharray="9 5" d="M284 198v88H54v-68" fill="none" stroke="#0B6E99" strokeWidth="4" strokeLinejoin="round"/>
      <rect className="garden-detail" x="130" y="276" width="96" height="22" rx="11" fill="#FFFFFF" stroke="#0B6E99" strokeWidth="1.4"/>
      <text x="178" y="291" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0B6E99">직접 제어</text>
      <line x1="346" y1="16" x2="346" y2="304" stroke="#B6C4D6" strokeWidth="1.6" strokeDasharray="5 5"/>
      <rect x="360" y="10" width="190" height="298" rx="14" fill="#FFFFFF" stroke="#D3DCE8" strokeWidth="1.5"/>
      <text x="374" y="32" fontSize="16" fontWeight="700" fill="#39485E">원격 · 기록과 알림</text>
      <path d="M322 140h34V92h34" fill="none" stroke="#D3DCE8" strokeWidth="3.5" strokeLinejoin="round"/>
      <path opacity={online ? 1 : 0} strokeDasharray="8 4" d="M322 140h34V92h34" fill="none" stroke="#116B4E" strokeWidth="3.5" strokeLinejoin="round"/>
      <g opacity={online ? 0 : 1}>
        <circle cx="356" cy="116" r="14" fill="#FDECEB" stroke="#B42C1F" strokeWidth="2.2"/>
        <path d="M351 111l10 10M361 111l-10 10" stroke="#B42C1F" strokeWidth="2.5" strokeLinecap="round"/>
      </g>
      <rect className="garden-detail" x="280" y="46" width="102" height="24" rx="12" fill="white" stroke={signal} strokeWidth="1.5"/>
      <text x="331" y="62" textAnchor="middle" fontSize="13" fontWeight="700" fill={signal}>{online ? '인터넷 연결됨' : '인터넷 끊김'}</text>
      <g>
        <rect x="390" y="54" width="144" height="84" rx="12" fill={online ? '#F4FAF7' : '#fff6f0'} stroke={signal} strokeWidth="1.5" />
        <text x="404" y="76" fontSize="11.5" fontWeight="800" fill="#111B29">클라우드 기록</text>
        <circle cx="518" cy="72" r="5" fill={signal}/>
        <rect x="404" y="86" width="116" height="8" rx="4" fill="#DCE5F0"/>
        <rect x="404" y="86" width="82" height="8" rx="4" fill={signal}/>
        <rect x="404" y="100" width="116" height="8" rx="4" fill="#DCE5F0"/>
        <rect x="404" y="100" width="60" height="8" rx="4" fill={signal}/>
        <text x="404" y="128" fontSize="12" fontWeight="800" fill={signal}>{online ? '새 측정값 저장 중' : '기록 중단'}</text>
      </g>
      <path opacity={online ? 1 : 0} d="M462 138v28" fill="none" stroke="#116B4E" strokeWidth="3" strokeDasharray="5 4"/>
      <g>
        <rect x="398" y="166" width="128" height="128" rx="16" fill="#16263A"/>
        <rect x="405" y="174" width="114" height="112" rx="11" fill="#FFFFFF"/>
        <rect x="447" y="178" width="30" height="4" rx="2" fill="#CBD5E1"/>
        <rect x="413" y="191" width="98" height="72" rx="9" fill={alerting ? '#FFF4DD' : '#eff4fa'} stroke={alerting ? '#ECC984' : '#d3dce8'} strokeWidth="1.4"/>
        <g opacity={alerting ? 1 : 0} transform="translate(450, 199)">
          <path d="M12 3a6 6 0 0 0-6 6v3.5L4.5 15h15L18 12.5V9a6 6 0 0 0-6-6z" fill="#D97706"/>
          <circle cx="12" cy="17.5" r="2" fill="#8A4B00"/>
        </g>
        <g transform="translate(450, 200)" opacity={online && !alerting ? 1 : 0}>
          <circle cx="12" cy="10" r="9" fill="#E6F5EF" stroke="#116B4E" strokeWidth="1.8"/>
          <path d="M8.5 10l2.5 2.5 4.8-5" fill="none" stroke="#116B4E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <g transform="translate(450, 200)" opacity={online ? 0 : 1}>
          <circle cx="12" cy="10" r="9" fill="#FDECEB" stroke="#B42C1F" strokeWidth="1.8"/>
          <path d="M8.8 6.8l6.4 6.4M15.2 6.8l-6.4 6.4" stroke="#B42C1F" strokeWidth="2" strokeLinecap="round"/>
        </g>
        <text x="462" y="238" textAnchor="middle" fontSize="12" fontWeight="800" fill={alerting ? '#8A4B00' : signal}>{!online ? '전송 불가' : alerting ? '급수 알림 발송' : '알림 대기'}</text>
        <text x="462" y="254" textAnchor="middle" fontSize="12" fontWeight="600" fill="#526278">{online ? `수분 ${soil}%` : '수신 중단'}</text>
        <text x="462" y="279" textAnchor="middle" fontSize="10" fontWeight="700" fill="#526278">휴대폰 알림</text>
      </g>
      {/* Narrow screens show the same readings in the larger live summary below. */}
      <g className="garden-compact" fontSize="25" fontWeight="700" fill="#273e57">
        <text x="28" y="44">로컬 제어</text>
        <text x="380" y="44">원격 서비스</text>
        <g textAnchor="middle">
          <text x="284" y="150" fontSize="24" fontFamily="monospace" fill="#7DD3FC">{soil}%</text>
          <text x="284" y="185" fontSize="21" fill="white">수분</text>
          <rect x="16" y="195" width="77" height="32" rx="6" fill="white"/>
          <text x="54" y="220" fill="#0B6E99">{water ? '열림' : '닫힘'}</text>
          <text x="462" y="79" fontSize="23" fill={signal}>{online ? '저장 중' : '중단'}</text>
          <text x="462" y="250" fill={alerting ? '#8A4B00' : signal}>
            {!online ? '중단' : alerting ? '발송' : '대기'}
          </text>
        </g>
      </g>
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
