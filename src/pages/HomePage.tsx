import { Link } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, BookOpen, BrainCircuit, ChartColumn,
  ChevronDown, CodeXml, Cpu, Network, PanelsTopLeft,
} from 'lucide-react';
import farmImage from '../assets/smart-farm.webp';
import { curriculum, curriculumStats } from '../data/curriculum';
import { SUBJECT_META } from '../data/curriculumMeta';
import { getLabsBySubject, getReadyLabs } from '../labs/registry';
import { lessons } from '../labs/explore/lessons';
import './home.css';

const subjectIcons = {
  'info': Network,
  'ai-basics': BrainCircuit,
  'data-science': ChartColumn,
  'sw-life': PanelsTopLeft,
  'info-science': CodeXml,
  'computer-systems': Cpu,
};

const featured = [
  { lab: 'pathfinding-lab', preset: 'maze-compare', label: '미로 탐색' },
  { lab: 'neural-net-lab', preset: 'perceptron-mlp', label: '퍼셉트론' },
  { lab: 'paradigm-algo-lab', preset: 'greedy-vs-dp', label: '탐욕법과 동적 계획법' },
] as const;

function QuestionArt({ preset }: { preset: (typeof featured)[number]['preset'] }) {
  return (
    <svg aria-hidden="true" viewBox="74 0 222 122" className={`question-art ${preset}`}>
      {preset === 'maze-compare' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          {Array.from({ length: 40 }, (_, i) => (
            <rect key={i} x={106 + 22 * (i % 8)} y={8 + 22 * Math.floor(i / 8)}
              width="19" height="19" rx="3" stroke="#b1c7f9"
              fill={[5, 6, 10, 11, 18, 22, 27, 29, 33].includes(i) ? '#88a9eb' : 'white'} />
          ))}
          <path d="M115 84h22V17h67v44h22V39h44" fill="none" stroke="#184cda" strokeWidth="5" />
          <circle fill="#1747d4" stroke="white" strokeWidth="2" cx="115" cy="84" r="7" />
          <path d="M270 39V9" stroke="#233455" strokeWidth="3" />
          <path d="M271 8l23 8-23 9Z" fill="#eb5b40" />
        </g>
      )}
      {preset === 'perceptron-mlp' && (
        <g stroke="#16745a" strokeWidth="1.5">
          <path opacity=".45" d="M186 7v108m-83-54h166" />
          <path strokeDasharray="5 4" strokeWidth="3" d="m126 111 128-100" />
          <g fill="#078763"><circle cx="137" cy="31" r="12" /><circle cx="233" cy="90" r="12" /></g>
          <g stroke="#243ba0" fill="#466af4">
            <rect x="125" y="78" width="24" height="24" rx="4" />
            <rect x="221" y="19" width="24" height="24" rx="4" />
          </g>
        </g>
      )}
      {preset === 'greedy-vs-dp' && [6, 1, 1].map((value, i) => (
        <g key={i} transform={`translate(${122 + 64 * i} 61)`} stroke="#c37904" strokeWidth="2">
          <circle cy="5" r="26" fill="#f9ac1b" /><circle r="26" fill="#ffcd43" />
          <circle r="21" fill="#ffe485" stroke="#efa915" />
          <text y="9" textAnchor="middle" fontWeight="800" fontSize="26" fill="#713906" stroke="none">{value}</text>
        </g>
      ))}
    </svg>
  );
}

export function HomePage() {
  const labs = getReadyLabs();
  const questions = labs.reduce((sum, lab) => sum + lab.presets.length, 0);
  const stats = curriculumStats;
  return (
    <div className="home">
      <h1 className="sr-only">정보과 인터랙티브 개념 탐구실</h1>
      <section className="home-hero">
        <div>
          <h2>인터넷이 끊겨도<br />물이 나올까?</h2>
          <p>스마트 팜에서 인터넷을 끊어 보세요.<br />물 주기와 알림은 어떻게 달라질까요?</p>
          <div className="hero-links">
            <Link to="/lab/iot-physical-lab?preset=iot-4stage" className="hero-start">
              실험 시작하기 <ArrowRight size={20} aria-hidden="true" />
            </Link>
            <Link to="/labs" className="page-link">전체 체험 보기</Link>
          </div>
        </div>
        <img src={farmImage} width="1536" height="1024" fetchPriority="high"
          alt="화분에 물을 주는 장치와 알림을 받은 휴대폰" />
      </section>
      <section>
        <div className="home-heading">
          <h2>다른 질문도 탐구해요</h2>
          <Link className="page-link" to="/labs">질문 {questions}개 <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="featured">
          {featured.map(({ lab, preset, label }) => (
            <Link key={preset} to={`/lab/${lab}?preset=${preset}`}>
              <QuestionArt preset={preset} />
              <h3>{lessons[preset].title}<ArrowRight size={19} aria-hidden="true" /></h3>
              <p>{label}</p>
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="home-subjects-heading">
        <div className="home-heading">
          <h2 id="home-subjects-heading">과목별 교육과정 탐색</h2>
          <Link className="page-link" to="/curriculum">
            <BookOpen size={18} aria-hidden="true" /> 개념 백과
          </Link>
        </div>
        <p className="home-info">
          2022 개정 고등학교 정보과 · 단원 {stats.unitCount}개 · 성취기준 {stats.standardCount}개 · 세부 개념 {stats.conceptCount}개
          {' '}(명시 {stats.basisCounts.명시}개 · 확장 {stats.basisCounts.확장}개)
        </p>
        <div className="home-subjects">
          {curriculum.subjects.map(s => {
            const Icon = subjectIcons[s.id];
            const heading = `home-subject-${s.id}`;
            const labCount = getLabsBySubject(s.id).filter(l => l.status === 'ready').length;
            return (
              <article key={s.id} className="subject-card" data-subject={s.id} aria-labelledby={heading}>
                <Link to={`/subject/${s.id}`} className="subject-main" aria-labelledby={heading}>
                  <h3 id={heading}>
                    <Icon size={25} aria-hidden="true" />
                    {s.name}
                    <ArrowRight size={19} aria-hidden="true" />
                  </h3>
                  <p>{s.category}</p>
                  <p>단원 {s.units.length}개 · 개념 {s.conceptCount}개</p>
                </Link>
                <div className="subject-actions">
                  <details>
                    <summary aria-label={`${s.name} 과목 소개`}>
                      과목 소개 <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <p>{SUBJECT_META[s.id].natureSummary.split(/(?<=[.!?])\s/)[0]}</p>
                  </details>
                  <Link className="page-link" to={`/labs?subject=${s.id}`} aria-label={`${s.name} 체험 랩`}>
                    체험 랩 {labCount}개 <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="home-labs-heading">
        <div className="home-heading">
          <h2 id="home-labs-heading">지금 바로 체험할 수 있는 랩</h2>
          <Link className="page-link" to="/labs">체험 찾기 <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <p className="home-info"><span>{stats.subjectCount}개 과목</span>의 {labs.length}개 랩을 이름으로 찾아보세요.</p>
        <div className="lab-index">
          {labs.map(lab => (
            <Link key={lab.id} to={`/lab/${lab.id}`}>
              <span>{lab.title}</span><ArrowRight size={17} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default HomePage;
