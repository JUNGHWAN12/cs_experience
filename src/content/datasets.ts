import { deepFreeze } from '../lib/deepFreeze';

export interface DatasetColumn {
  key: string;
  label: string;
  type: 'string' | 'number';
  unit?: string;
}

export type DatasetRecord = Record<string, string | number | null>;

export interface CurriculumDataset {
  id: string;
  title: string;
  description: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  columns: DatasetColumn[];
  numericColumns: string[];
  rows: DatasetRecord[];
}

export interface JoinTable {
  name: string;
  label: string;
  keyColumn: string;
  columns: DatasetColumn[];
  rows: DatasetRecord[];
}

export interface JoinDatasetPair {
  id: string;
  title: string;
  description: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  joinKey: string;
  leftTable: JoinTable;
  rightTable: JoinTable;
}

export interface SimpsonRecord {
  subgroup: string;
  group: string;
  applicants: number;
  admitted: number;
}

export interface SimpsonDataset {
  id: string;
  title: string;
  description: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  records: SimpsonRecord[];
}

const SYNTHETIC_SOURCE_LABEL = '가상 교육용 데이터 (수업 체험용)';

/**
 * 데이터 전처리·시각화·상관관계 체험용 내장 데이터셋.
 * 모든 데이터셋은 sourceType과 sourceLabel로 출처(또는 가상 교육용 여부)를 명시한다.
 */
export const DATASETS: readonly CurriculumDataset[] = deepFreeze([
  {
    id: 'temp-icecream',
    title: '기온과 아이스크림·음료 판매량',
    description:
      '여름철 일별 기온, 아이스크림 판매량, 수영장 방문객 수를 담은 가상 데이터입니다. 결측치와 축제일 이상치 1건, 제3변수(기온)에 의한 의사 상관 예시를 함께 탐구할 수 있습니다.',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    columns: [
      { key: 'day', label: '날짜', type: 'string' },
      { key: 'temperature', label: '최고 기온', type: 'number', unit: '°C' },
      { key: 'iceCreamSales', label: '아이스크림 판매', type: 'number', unit: '개' },
      { key: 'poolVisitors', label: '수영장 방문객', type: 'number', unit: '명' },
    ],
    numericColumns: ['temperature', 'iceCreamSales', 'poolVisitors'],
    rows: [
      { day: '7/01', temperature: 22, iceCreamSales: 82, poolVisitors: 110 },
      { day: '7/02', temperature: 24, iceCreamSales: 95, poolVisitors: 132 },
      { day: '7/03', temperature: 25, iceCreamSales: 108, poolVisitors: 145 },
      { day: '7/04', temperature: 26, iceCreamSales: null, poolVisitors: 160 },
      { day: '7/05', temperature: 28, iceCreamSales: 136, poolVisitors: 192 },
      { day: '7/06', temperature: 29, iceCreamSales: 148, poolVisitors: 210 },
      { day: '7/07', temperature: 30, iceCreamSales: 162, poolVisitors: 228 },
      { day: '7/08', temperature: 31, iceCreamSales: 174, poolVisitors: null },
      { day: '7/09', temperature: 32, iceCreamSales: 188, poolVisitors: 265 },
      { day: '7/10', temperature: 33, iceCreamSales: 201, poolVisitors: 284 },
      { day: '7/11', temperature: 34, iceCreamSales: 215, poolVisitors: 302 },
      { day: '7/12 (축제)', temperature: 31, iceCreamSales: 540, poolVisitors: 240 },
    ],
  },
  {
    id: 'student-sleep-score',
    title: '학생 수면 시간과 집중도·수학 점수',
    description:
      '수면 시간(시간)과 수학 점수(점), 스마트폰 사용 시간(분)처럼 단위와 범위가 크게 다른 속성을 담은 가상 데이터입니다. 결측치, 이상치, Min-Max·Z-score 정규화 비교에 적합합니다.',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    columns: [
      { key: 'student', label: '학생', type: 'string' },
      { key: 'sleepHours', label: '수면 시간', type: 'number', unit: '시간' },
      { key: 'mathScore', label: '수학 점수', type: 'number', unit: '점' },
      { key: 'screenMinutes', label: '스마트폰 사용', type: 'number', unit: '분' },
    ],
    numericColumns: ['sleepHours', 'mathScore', 'screenMinutes'],
    rows: [
      { student: '학생 A', sleepHours: 5.5, mathScore: 64, screenMinutes: 210 },
      { student: '학생 B', sleepHours: 6.0, mathScore: 70, screenMinutes: 185 },
      { student: '학생 C', sleepHours: 6.5, mathScore: 75, screenMinutes: 160 },
      { student: '학생 D', sleepHours: 7.0, mathScore: 81, screenMinutes: 135 },
      { student: '학생 E', sleepHours: null, mathScore: 78, screenMinutes: 145 },
      { student: '학생 F', sleepHours: 7.5, mathScore: 86, screenMinutes: 115 },
      { student: '학생 G', sleepHours: 8.0, mathScore: 90, screenMinutes: 95 },
      { student: '학생 H', sleepHours: 8.2, mathScore: 92, screenMinutes: 85 },
      { student: '학생 I', sleepHours: 6.8, mathScore: null, screenMinutes: 150 },
      { student: '학생 J', sleepHours: 7.2, mathScore: 83, screenMinutes: 125 },
      { student: '학생 K', sleepHours: 7.8, mathScore: 88, screenMinutes: 105 },
      { student: '학생 L (오입력)', sleepHours: 19.5, mathScore: 80, screenMinutes: 640 },
    ],
  },
  {
    id: 'school-energy-usage',
    title: '학교 월별 전력 사용량',
    description:
      '월별 전력 사용량 변화 폭이 비교적 완만한 가상 데이터입니다. Y축 시작값을 0으로 둘 때와 최솟값 부근으로 자를 때의 시각화 왜곡 효과를 뚜렷하게 비교할 수 있습니다.',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    columns: [
      { key: 'month', label: '월', type: 'string' },
      { key: 'kwh', label: '전력 사용량', type: 'number', unit: 'kWh' },
      { key: 'avgTemp', label: '평균 기온', type: 'number', unit: '°C' },
    ],
    numericColumns: ['kwh', 'avgTemp'],
    rows: [
      { month: '3월', kwh: 422, avgTemp: 8 },
      { month: '4월', kwh: 428, avgTemp: 14 },
      { month: '5월', kwh: 435, avgTemp: 19 },
      { month: '6월', kwh: 446, avgTemp: 24 },
      { month: '7월', kwh: 458, avgTemp: 28 },
      { month: '8월 (폭염)', kwh: 560, avgTemp: 33 },
      { month: '9월', kwh: 441, avgTemp: 22 },
      { month: '10월', kwh: null, avgTemp: 15 },
      { month: '11월', kwh: 430, avgTemp: 8 },
      { month: '12월', kwh: 438, avgTemp: 2 },
    ],
  },
]);

export const JOIN_DATASET_PAIR: JoinDatasetPair = deepFreeze({
  id: 'student-club-join',
  title: '학생 명부 · 동아리 활동 테이블 통합',
  description:
    '학번(studentId)을 기준으로 학생 기본 정보 테이블과 동아리 활동 테이블을 Inner Join / Left Join으로 통합해 보는 가상 데이터입니다.',
  sourceType: 'synthetic',
  sourceLabel: SYNTHETIC_SOURCE_LABEL,
  joinKey: 'studentId',
  leftTable: {
    name: 'students',
    label: '학생 기본 정보 (Left)',
    keyColumn: 'studentId',
    columns: [
      { key: 'studentId', label: '학번', type: 'string' },
      { key: 'name', label: '이름', type: 'string' },
      { key: 'grade', label: '반', type: 'string' },
    ],
    rows: [
      { studentId: 'S101', name: '김서연', grade: '1반' },
      { studentId: 'S102', name: '이도윤', grade: '1반' },
      { studentId: 'S103', name: '박지호', grade: '2반' },
      { studentId: 'S104', name: '최하은', grade: '2반' },
      { studentId: 'S105', name: '정우진', grade: '3반' },
      { studentId: 'S106', name: '한수빈', grade: '3반' },
    ],
  },
  rightTable: {
    name: 'clubs',
    label: '동아리 활동 기록 (Right)',
    keyColumn: 'studentId',
    columns: [
      { key: 'studentId', label: '학번', type: 'string' },
      { key: 'clubName', label: '동아리', type: 'string' },
      { key: 'hours', label: '활동 시간', type: 'number', unit: '시간' },
    ],
    rows: [
      { studentId: 'S101', clubName: '알고리즘반', hours: 24 },
      { studentId: 'S102', clubName: '로봇메이커반', hours: 18 },
      { studentId: 'S104', clubName: '데이터탐구반', hours: 22 },
      { studentId: 'S105', clubName: '알고리즘반', hours: 16 },
      { studentId: 'S109', clubName: 'AI연구반', hours: 20 },
    ],
  },
});

/**
 * 심슨의 역설(Simpson's Paradox) 체험용 가상 학과별 합격률 데이터.
 * - 공학부: 지원군 A 16/20 (80%) > 지원군 B 60/80 (75%)
 * - 인문부: 지원군 A 24/80 (30%) > 지원군 B 4/20 (20%)
 * - 전체 합산: 지원군 A 40/100 (40%) < 지원군 B 64/100 (64%)
 */
export const SIMPSON_DATASET: SimpsonDataset = deepFreeze({
  id: 'simpson-admissions',
  title: '학과별·전체 합격률 비교 (심슨의 역설)',
  description:
    '모든 개별 학과에서는 지원군 A의 합격률이 더 높지만, 전체를 합산하면 지원군 B의 합격률이 더 높게 나타나는 심슨의 역설 가상 데이터입니다.',
  sourceType: 'synthetic',
  sourceLabel: '가상 교육용 데이터 (수업 체험용 · 심슨의 역설)',
  records: [
    { subgroup: '공학부', group: '지원군 A', applicants: 20, admitted: 16 },
    { subgroup: '공학부', group: '지원군 B', applicants: 80, admitted: 60 },
    { subgroup: '인문부', group: '지원군 A', applicants: 80, admitted: 24 },
    { subgroup: '인문부', group: '지원군 B', applicants: 20, admitted: 4 },
  ],
});
