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

// =========================================================================
// M3 기계학습 · 데이터 모델링 체험용 가상 교육 데이터셋 (S5 출처 표기 필수)
// =========================================================================

export interface MlRegressionPoint {
  id: string;
  x: number;
  y: number;
}

export interface MlRegressionDataset {
  id: string;
  title: string;
  description: string;
  xLabel: string;
  yLabel: string;
  xUnit: string;
  yUnit: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  points: MlRegressionPoint[];
}

export interface MlClassPoint {
  x: number;
  y: number;
  label: 0 | 1;
}

export interface MlClassificationDataset {
  id: string;
  title: string;
  description: string;
  xLabel: string;
  yLabel: string;
  class0Label: string;
  class1Label: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  points: MlClassPoint[];
}

export interface ClassificationScoreSample {
  id: string;
  prob: number;
  actual: 0 | 1;
}

export interface ClassificationScoreDataset {
  id: string;
  title: string;
  description: string;
  positiveLabel: string;
  negativeLabel: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  samples: ClassificationScoreSample[];
}

export interface MlClusterPoint {
  id: string;
  x: number;
  y: number;
}

export interface MlClusteringDataset {
  id: string;
  title: string;
  description: string;
  xLabel: string;
  yLabel: string;
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  points: MlClusterPoint[];
}

export interface BasketTransaction {
  id: string;
  items: string[];
}

export interface BasketDataset {
  id: string;
  title: string;
  description: string;
  catalog: string[];
  sourceType: 'public' | 'synthetic';
  sourceLabel: string;
  transactions: BasketTransaction[];
}

export const ML_REGRESSION_DATASETS: readonly MlRegressionDataset[] = deepFreeze([
  {
    id: 'study-score',
    title: '주간 학습 시간과 정보 시험 점수',
    description:
      '학습 시간과 시험 점수 사이에 뚜렷한 양의 선형 관계가 있는 가상 데이터입니다. 통계적 계수·R² 해석과 훈련/테스트 예측 오차 비교에 적합합니다.',
    xLabel: '주간 학습 시간',
    yLabel: '시험 점수',
    xUnit: '시간',
    yUnit: '점',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'S01', x: 1.0, y: 48 },
      { id: 'S02', x: 1.3, y: 53 },
      { id: 'S03', x: 1.6, y: 51 },
      { id: 'S04', x: 2.0, y: 58 },
      { id: 'S05', x: 2.3, y: 56 },
      { id: 'S06', x: 2.6, y: 63 },
      { id: 'S07', x: 3.0, y: 61 },
      { id: 'S08', x: 3.3, y: 68 },
      { id: 'S09', x: 3.6, y: 66 },
      { id: 'S10', x: 4.0, y: 73 },
      { id: 'S11', x: 4.2, y: 70 },
      { id: 'S12', x: 4.5, y: 76 },
      { id: 'S13', x: 4.8, y: 74 },
      { id: 'S14', x: 5.1, y: 81 },
      { id: 'S15', x: 5.4, y: 79 },
      { id: 'S16', x: 5.7, y: 85 },
      { id: 'S17', x: 6.0, y: 83 },
      { id: 'S18', x: 6.2, y: 89 },
      { id: 'S19', x: 6.5, y: 87 },
      { id: 'S20', x: 6.8, y: 92 },
      { id: 'S21', x: 7.0, y: 90 },
      { id: 'S22', x: 7.3, y: 95 },
      { id: 'S23', x: 7.5, y: 94 },
      { id: 'S24', x: 7.8, y: 98 },
    ],
  },
  {
    id: 'temp-power',
    title: '일평균 기온과 학교 냉난방 전력 수요',
    description:
      '18°C 부근에서 전력 사용이 가장 낮고, 춥거나 더울수록 급증하는 U자형 비선형 가상 데이터입니다. 잔차 곡률 확인과 다항 회귀 과소·과적합 비교에 적합합니다.',
    xLabel: '일평균 기온',
    yLabel: '전력 수요',
    xUnit: '°C',
    yUnit: 'kWh',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'T01', x: 2, y: 545 },
      { id: 'T02', x: 4, y: 505 },
      { id: 'T03', x: 5, y: 518 },
      { id: 'T04', x: 7, y: 468 },
      { id: 'T05', x: 8, y: 482 },
      { id: 'T06', x: 10, y: 432 },
      { id: 'T07', x: 11, y: 446 },
      { id: 'T08', x: 13, y: 405 },
      { id: 'T09', x: 14, y: 418 },
      { id: 'T10', x: 16, y: 386 },
      { id: 'T11', x: 17, y: 398 },
      { id: 'T12', x: 19, y: 382 },
      { id: 'T13', x: 20, y: 395 },
      { id: 'T14', x: 22, y: 402 },
      { id: 'T15', x: 23, y: 416 },
      { id: 'T16', x: 25, y: 428 },
      { id: 'T17', x: 26, y: 448 },
      { id: 'T18', x: 28, y: 472 },
      { id: 'T19', x: 29, y: 462 },
      { id: 'T20', x: 31, y: 512 },
      { id: 'T21', x: 32, y: 536 },
      { id: 'T22', x: 34, y: 560 },
      { id: 'T23', x: 35, y: 592 },
      { id: 'T24', x: 36, y: 615 },
    ],
  },
  {
    id: 'ad-visits',
    title: '동아리 홍보 예산과 체험 부스 방문객',
    description:
      '잡음(변동성)이 비교적 큰 선형 추세 가상 데이터입니다. 분할 시드와 테스트 비율에 따른 예측 오차 변동을 관찰할 수 있습니다.',
    xLabel: '홍보 예산',
    yLabel: '방문객 수',
    xUnit: '만원',
    yUnit: '명',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'A01', x: 6, y: 58 },
      { id: 'A02', x: 9, y: 84 },
      { id: 'A03', x: 12, y: 67 },
      { id: 'A04', x: 15, y: 102 },
      { id: 'A05', x: 18, y: 88 },
      { id: 'A06', x: 21, y: 124 },
      { id: 'A07', x: 24, y: 108 },
      { id: 'A08', x: 27, y: 138 },
      { id: 'A09', x: 30, y: 118 },
      { id: 'A10', x: 33, y: 156 },
      { id: 'A11', x: 36, y: 141 },
      { id: 'A12', x: 39, y: 175 },
      { id: 'A13', x: 42, y: 152 },
      { id: 'A14', x: 45, y: 192 },
      { id: 'A15', x: 48, y: 171 },
      { id: 'A16', x: 51, y: 212 },
      { id: 'A17', x: 54, y: 188 },
      { id: 'A18', x: 57, y: 224 },
      { id: 'A19', x: 60, y: 204 },
      { id: 'A20', x: 63, y: 242 },
      { id: 'A21', x: 66, y: 228 },
      { id: 'A22', x: 69, y: 256 },
    ],
  },
]);

export const ML_CLASSIFICATION_DATASETS: readonly MlClassificationDataset[] =
  deepFreeze([
    {
      id: 'linear-sep',
      title: '선형 분리 가능 데이터 (두 과목 점수)',
      description:
        '직선 하나로 두 집단이 비교적 깔끔하게 나뉘는 가상 2차원 분류 데이터입니다.',
      xLabel: '특성 x₁ (과제 성실도)',
      yLabel: '특성 x₂ (실습 점수)',
      class0Label: '보충 대상 (0)',
      class1Label: '이수 우수 (1)',
      sourceType: 'synthetic',
      sourceLabel: SYNTHETIC_SOURCE_LABEL,
      points: [
        { x: 0.12, y: 0.18, label: 0 },
        { x: 0.18, y: 0.32, label: 0 },
        { x: 0.22, y: 0.15, label: 0 },
        { x: 0.25, y: 0.42, label: 0 },
        { x: 0.14, y: 0.54, label: 0 },
        { x: 0.28, y: 0.28, label: 0 },
        { x: 0.34, y: 0.19, label: 0 },
        { x: 0.32, y: 0.48, label: 0 },
        { x: 0.2, y: 0.64, label: 0 },
        { x: 0.38, y: 0.34, label: 0 },
        { x: 0.44, y: 0.22, label: 0 },
        { x: 0.41, y: 0.44, label: 0 },
        { x: 0.16, y: 0.72, label: 0 },
        { x: 0.5, y: 0.18, label: 0 },
        { x: 0.48, y: 0.3, label: 0 },
        { x: 0.29, y: 0.58, label: 0 },
        { x: 0.54, y: 0.84, label: 1 },
        { x: 0.62, y: 0.76, label: 1 },
        { x: 0.68, y: 0.88, label: 1 },
        { x: 0.74, y: 0.68, label: 1 },
        { x: 0.82, y: 0.82, label: 1 },
        { x: 0.86, y: 0.64, label: 1 },
        { x: 0.78, y: 0.54, label: 1 },
        { x: 0.66, y: 0.62, label: 1 },
        { x: 0.58, y: 0.69, label: 1 },
        { x: 0.72, y: 0.46, label: 1 },
        { x: 0.84, y: 0.42, label: 1 },
        { x: 0.89, y: 0.52, label: 1 },
        { x: 0.6, y: 0.56, label: 1 },
        { x: 0.48, y: 0.78, label: 1 },
        { x: 0.42, y: 0.86, label: 1 },
        { x: 0.76, y: 0.34, label: 1 },
      ],
    },
    {
      id: 'moons-nonlinear',
      title: '비선형 초승달 데이터 (곡선 경계)',
      description:
        '직선(로지스틱 회귀)으로는 완벽히 나누기 어렵고 k-NN·결정 트리처럼 비선형 경계가 유리한 가상 데이터입니다.',
      xLabel: '특성 x₁',
      yLabel: '특성 x₂',
      class0Label: '집단 A (0)',
      class1Label: '집단 B (1)',
      sourceType: 'synthetic',
      sourceLabel: SYNTHETIC_SOURCE_LABEL,
      points: [
        { x: 0.14, y: 0.52, label: 0 },
        { x: 0.17, y: 0.63, label: 0 },
        { x: 0.22, y: 0.72, label: 0 },
        { x: 0.28, y: 0.78, label: 0 },
        { x: 0.35, y: 0.81, label: 0 },
        { x: 0.42, y: 0.82, label: 0 },
        { x: 0.49, y: 0.79, label: 0 },
        { x: 0.55, y: 0.73, label: 0 },
        { x: 0.6, y: 0.64, label: 0 },
        { x: 0.63, y: 0.55, label: 0 },
        { x: 0.2, y: 0.58, label: 0 },
        { x: 0.26, y: 0.68, label: 0 },
        { x: 0.33, y: 0.74, label: 0 },
        { x: 0.41, y: 0.75, label: 0 },
        { x: 0.48, y: 0.72, label: 0 },
        { x: 0.54, y: 0.65, label: 0 },
        { x: 0.37, y: 0.47, label: 1 },
        { x: 0.4, y: 0.37, label: 1 },
        { x: 0.45, y: 0.28, label: 1 },
        { x: 0.52, y: 0.22, label: 1 },
        { x: 0.59, y: 0.19, label: 1 },
        { x: 0.66, y: 0.19, label: 1 },
        { x: 0.73, y: 0.23, label: 1 },
        { x: 0.79, y: 0.3, label: 1 },
        { x: 0.84, y: 0.39, label: 1 },
        { x: 0.87, y: 0.48, label: 1 },
        { x: 0.44, y: 0.42, label: 1 },
        { x: 0.5, y: 0.33, label: 1 },
        { x: 0.57, y: 0.27, label: 1 },
        { x: 0.65, y: 0.26, label: 1 },
        { x: 0.72, y: 0.31, label: 1 },
        { x: 0.78, y: 0.38, label: 1 },
      ],
    },
    {
      id: 'overlap-noise',
      title: '경계 겹침 · 잡음 데이터 (과적합 관찰)',
      description:
        '두 집단이 경계 부근에서 섞여 있고 반대 라벨 잡음이 포함된 가상 데이터입니다. k=1이나 깊은 트리에서 경계가 과도하게 구불거리는 과적합을 관찰할 수 있습니다.',
      xLabel: '특성 x₁',
      yLabel: '특성 x₂',
      class0Label: '음성 (0)',
      class1Label: '양성 (1)',
      sourceType: 'synthetic',
      sourceLabel: SYNTHETIC_SOURCE_LABEL,
      points: [
        { x: 0.16, y: 0.28, label: 0 },
        { x: 0.21, y: 0.44, label: 0 },
        { x: 0.24, y: 0.62, label: 0 },
        { x: 0.28, y: 0.35, label: 0 },
        { x: 0.31, y: 0.51, label: 0 },
        { x: 0.34, y: 0.22, label: 0 },
        { x: 0.36, y: 0.68, label: 0 },
        { x: 0.39, y: 0.42, label: 0 },
        { x: 0.42, y: 0.57, label: 0 },
        { x: 0.45, y: 0.33, label: 0 },
        { x: 0.48, y: 0.49, label: 0 },
        { x: 0.51, y: 0.64, label: 0 },
        { x: 0.55, y: 0.38, label: 0 },
        { x: 0.72, y: 0.72, label: 0 }, // 잡음 점
        { x: 0.26, y: 0.76, label: 0 },
        { x: 0.19, y: 0.18, label: 0 },
        { x: 0.46, y: 0.6, label: 1 },
        { x: 0.49, y: 0.31, label: 1 },
        { x: 0.54, y: 0.53, label: 1 },
        { x: 0.57, y: 0.69, label: 1 },
        { x: 0.6, y: 0.44, label: 1 },
        { x: 0.63, y: 0.28, label: 1 },
        { x: 0.65, y: 0.62, label: 1 },
        { x: 0.68, y: 0.49, label: 1 },
        { x: 0.71, y: 0.35, label: 1 },
        { x: 0.75, y: 0.58, label: 1 },
        { x: 0.79, y: 0.42, label: 1 },
        { x: 0.82, y: 0.67, label: 1 },
        { x: 0.85, y: 0.52, label: 1 },
        { x: 0.78, y: 0.25, label: 1 },
        { x: 0.61, y: 0.79, label: 1 },
        { x: 0.27, y: 0.41, label: 1 }, // 잡음 점
      ],
    },
  ]);

export const CLASSIFICATION_SCORE_DATASETS: readonly ClassificationScoreDataset[] =
  deepFreeze([
    {
      id: 'imbalanced-screening',
      title: '희귀 결함·선별 검사 (불균형: 양성 10%)',
      description:
        '전체 50건 중 실제 양성이 5건(10%)뿐인 불균형 가상 확률 점수입니다. 모두 음성으로 예측해도 정확도가 90%가 되는 함정을 체험할 수 있습니다.',
      positiveLabel: '양성 (정밀검사 필요)',
      negativeLabel: '음성 (정상)',
      sourceType: 'synthetic',
      sourceLabel: SYNTHETIC_SOURCE_LABEL,
      samples: [
        { id: 'P01', prob: 0.94, actual: 1 },
        { id: 'P02', prob: 0.82, actual: 1 },
        { id: 'P03', prob: 0.68, actual: 1 },
        { id: 'P04', prob: 0.47, actual: 1 },
        { id: 'P05', prob: 0.31, actual: 1 },
        { id: 'N01', prob: 0.78, actual: 0 },
        { id: 'N02', prob: 0.64, actual: 0 },
        { id: 'N03', prob: 0.57, actual: 0 },
        { id: 'N04', prob: 0.52, actual: 0 },
        { id: 'N05', prob: 0.45, actual: 0 },
        { id: 'N06', prob: 0.42, actual: 0 },
        { id: 'N07', prob: 0.39, actual: 0 },
        { id: 'N08', prob: 0.36, actual: 0 },
        { id: 'N09', prob: 0.34, actual: 0 },
        { id: 'N10', prob: 0.29, actual: 0 },
        { id: 'N11', prob: 0.27, actual: 0 },
        { id: 'N12', prob: 0.25, actual: 0 },
        { id: 'N13', prob: 0.24, actual: 0 },
        { id: 'N14', prob: 0.22, actual: 0 },
        { id: 'N15', prob: 0.21, actual: 0 },
        { id: 'N16', prob: 0.2, actual: 0 },
        { id: 'N17', prob: 0.19, actual: 0 },
        { id: 'N18', prob: 0.18, actual: 0 },
        { id: 'N19', prob: 0.17, actual: 0 },
        { id: 'N20', prob: 0.16, actual: 0 },
        { id: 'N21', prob: 0.15, actual: 0 },
        { id: 'N22', prob: 0.15, actual: 0 },
        { id: 'N23', prob: 0.14, actual: 0 },
        { id: 'N24', prob: 0.13, actual: 0 },
        { id: 'N25', prob: 0.13, actual: 0 },
        { id: 'N26', prob: 0.12, actual: 0 },
        { id: 'N27', prob: 0.12, actual: 0 },
        { id: 'N28', prob: 0.11, actual: 0 },
        { id: 'N29', prob: 0.11, actual: 0 },
        { id: 'N30', prob: 0.1, actual: 0 },
        { id: 'N31', prob: 0.1, actual: 0 },
        { id: 'N32', prob: 0.09, actual: 0 },
        { id: 'N33', prob: 0.09, actual: 0 },
        { id: 'N34', prob: 0.08, actual: 0 },
        { id: 'N35', prob: 0.08, actual: 0 },
        { id: 'N36', prob: 0.07, actual: 0 },
        { id: 'N37', prob: 0.07, actual: 0 },
        { id: 'N38', prob: 0.06, actual: 0 },
        { id: 'N39', prob: 0.06, actual: 0 },
        { id: 'N40', prob: 0.05, actual: 0 },
        { id: 'N41', prob: 0.05, actual: 0 },
        { id: 'N42', prob: 0.04, actual: 0 },
        { id: 'N43', prob: 0.04, actual: 0 },
        { id: 'N44', prob: 0.03, actual: 0 },
        { id: 'N45', prob: 0.02, actual: 0 },
      ],
    },
    {
      id: 'balanced-spam',
      title: '스팸 메일 필터 (균형: 스팸 50%)',
      description:
        '스팸 20건과 정상 메일 20건으로 구성된 균형 가상 확률 점수입니다. 임계값에 따른 정밀도·재현율 트레이드오프가 뚜렷하게 드러납니다.',
      positiveLabel: '스팸 메일',
      negativeLabel: '정상 메일',
      sourceType: 'synthetic',
      sourceLabel: SYNTHETIC_SOURCE_LABEL,
      samples: [
        { id: 'M01', prob: 0.96, actual: 1 },
        { id: 'M02', prob: 0.93, actual: 1 },
        { id: 'M03', prob: 0.9, actual: 1 },
        { id: 'M04', prob: 0.87, actual: 1 },
        { id: 'M05', prob: 0.84, actual: 1 },
        { id: 'M06', prob: 0.81, actual: 1 },
        { id: 'M07', prob: 0.78, actual: 1 },
        { id: 'M08', prob: 0.74, actual: 1 },
        { id: 'M09', prob: 0.71, actual: 1 },
        { id: 'M10', prob: 0.67, actual: 1 },
        { id: 'M11', prob: 0.63, actual: 1 },
        { id: 'M12', prob: 0.59, actual: 1 },
        { id: 'M13', prob: 0.56, actual: 1 },
        { id: 'M14', prob: 0.52, actual: 1 },
        { id: 'M15', prob: 0.48, actual: 1 },
        { id: 'M16', prob: 0.44, actual: 1 },
        { id: 'M17', prob: 0.39, actual: 1 },
        { id: 'M18', prob: 0.35, actual: 1 },
        { id: 'M19', prob: 0.28, actual: 1 },
        { id: 'M20', prob: 0.21, actual: 1 },
        { id: 'H01', prob: 0.79, actual: 0 },
        { id: 'H02', prob: 0.68, actual: 0 },
        { id: 'H03', prob: 0.61, actual: 0 },
        { id: 'H04', prob: 0.54, actual: 0 },
        { id: 'H05', prob: 0.49, actual: 0 },
        { id: 'H06', prob: 0.45, actual: 0 },
        { id: 'H07', prob: 0.41, actual: 0 },
        { id: 'H08', prob: 0.37, actual: 0 },
        { id: 'H09', prob: 0.33, actual: 0 },
        { id: 'H10', prob: 0.3, actual: 0 },
        { id: 'H11', prob: 0.26, actual: 0 },
        { id: 'H12', prob: 0.23, actual: 0 },
        { id: 'H13', prob: 0.2, actual: 0 },
        { id: 'H14', prob: 0.17, actual: 0 },
        { id: 'H15', prob: 0.14, actual: 0 },
        { id: 'H16', prob: 0.12, actual: 0 },
        { id: 'H17', prob: 0.1, actual: 0 },
        { id: 'H18', prob: 0.08, actual: 0 },
        { id: 'H19', prob: 0.05, actual: 0 },
        { id: 'H20', prob: 0.03, actual: 0 },
      ],
    },
  ]);

export const ML_CLUSTERING_DATASETS: readonly MlClusteringDataset[] = deepFreeze([
  {
    id: 'three-blobs',
    title: '3개 구형 군집 (방문 빈도 · 구매액)',
    description:
      '뚜렷하게 떨어진 3개 덩어리로 구성된 가상 데이터입니다. k-평균 수렴, 엘보 기법, 실루엣 계수에서 k=3이 두드러집니다.',
    xLabel: '표준화 방문 빈도 (x₁)',
    yLabel: '표준화 구매 금액 (x₂)',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'B01', x: 0.16, y: 0.22 },
      { id: 'B02', x: 0.2, y: 0.16 },
      { id: 'B03', x: 0.24, y: 0.24 },
      { id: 'B04', x: 0.18, y: 0.3 },
      { id: 'B05', x: 0.26, y: 0.18 },
      { id: 'B06', x: 0.22, y: 0.29 },
      { id: 'B07', x: 0.14, y: 0.25 },
      { id: 'B08', x: 0.28, y: 0.26 },
      { id: 'B09', x: 0.19, y: 0.21 },
      { id: 'B10', x: 0.25, y: 0.31 },
      { id: 'B11', x: 0.47, y: 0.74 },
      { id: 'B12', x: 0.52, y: 0.8 },
      { id: 'B13', x: 0.56, y: 0.72 },
      { id: 'B14', x: 0.44, y: 0.79 },
      { id: 'B15', x: 0.5, y: 0.69 },
      { id: 'B16', x: 0.54, y: 0.77 },
      { id: 'B17', x: 0.48, y: 0.83 },
      { id: 'B18', x: 0.58, y: 0.76 },
      { id: 'B19', x: 0.45, y: 0.71 },
      { id: 'B20', x: 0.52, y: 0.73 },
      { id: 'B21', x: 0.76, y: 0.28 },
      { id: 'B22', x: 0.82, y: 0.34 },
      { id: 'B23', x: 0.86, y: 0.24 },
      { id: 'B24', x: 0.78, y: 0.2 },
      { id: 'B25', x: 0.84, y: 0.29 },
      { id: 'B26', x: 0.8, y: 0.25 },
      { id: 'B27', x: 0.74, y: 0.32 },
      { id: 'B28', x: 0.88, y: 0.31 },
      { id: 'B29', x: 0.83, y: 0.21 },
      { id: 'B30', x: 0.77, y: 0.36 },
    ],
  },
  {
    id: 'two-moons',
    title: '비선형 초승달 + 잡음점 (DBSCAN 비교)',
    description:
      '휘어진 두 개의 밀집 띠와 동떨어진 잡음점 2개로 이루어진 가상 데이터입니다. 거리 중심 k-평균과 밀도 기반 DBSCAN의 차이를 비교할 수 있습니다.',
    xLabel: 'x₁',
    yLabel: 'x₂',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'C01', x: 0.12, y: 0.54 },
      { id: 'C02', x: 0.15, y: 0.64 },
      { id: 'C03', x: 0.2, y: 0.73 },
      { id: 'C04', x: 0.26, y: 0.79 },
      { id: 'C05', x: 0.34, y: 0.82 },
      { id: 'C06', x: 0.42, y: 0.82 },
      { id: 'C07', x: 0.5, y: 0.78 },
      { id: 'C08', x: 0.56, y: 0.71 },
      { id: 'C09', x: 0.61, y: 0.62 },
      { id: 'C10', x: 0.18, y: 0.59 },
      { id: 'C11', x: 0.24, y: 0.69 },
      { id: 'C12', x: 0.32, y: 0.76 },
      { id: 'C13', x: 0.4, y: 0.76 },
      { id: 'C14', x: 0.48, y: 0.72 },
      { id: 'C15', x: 0.54, y: 0.64 },
      { id: 'C16', x: 0.39, y: 0.43 },
      { id: 'C17', x: 0.43, y: 0.34 },
      { id: 'C18', x: 0.49, y: 0.26 },
      { id: 'C19', x: 0.56, y: 0.2 },
      { id: 'C20', x: 0.64, y: 0.18 },
      { id: 'C21', x: 0.72, y: 0.2 },
      { id: 'C22', x: 0.79, y: 0.26 },
      { id: 'C23', x: 0.84, y: 0.34 },
      { id: 'C24', x: 0.88, y: 0.44 },
      { id: 'C25', x: 0.46, y: 0.38 },
      { id: 'C26', x: 0.52, y: 0.29 },
      { id: 'C27', x: 0.6, y: 0.24 },
      { id: 'C28', x: 0.68, y: 0.25 },
      { id: 'C29', x: 0.75, y: 0.3 },
      { id: 'C30', x: 0.81, y: 0.38 },
      { id: 'Z01', x: 0.14, y: 0.16 }, // 잡음점
      { id: 'Z02', x: 0.88, y: 0.86 }, // 잡음점
    ],
  },
  {
    id: 'correlated-ellipse',
    title: '상관 타원형 분포 (2D→1D PCA용)',
    description:
      '두 변수가 대각선 방향으로 강하게 상관되어 제1주성분(PC1) 하나가 전체 분산의 약 93%를 설명하는 가상 데이터입니다.',
    xLabel: '국어·독서 지표 (x₁)',
    yLabel: '어휘·요약 지표 (x₂)',
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    points: [
      { id: 'E01', x: 0.14, y: 0.2 },
      { id: 'E02', x: 0.18, y: 0.29 },
      { id: 'E03', x: 0.21, y: 0.23 },
      { id: 'E04', x: 0.25, y: 0.34 },
      { id: 'E05', x: 0.28, y: 0.28 },
      { id: 'E06', x: 0.31, y: 0.39 },
      { id: 'E07', x: 0.34, y: 0.33 },
      { id: 'E08', x: 0.37, y: 0.44 },
      { id: 'E09', x: 0.4, y: 0.38 },
      { id: 'E10', x: 0.43, y: 0.49 },
      { id: 'E11', x: 0.46, y: 0.43 },
      { id: 'E12', x: 0.49, y: 0.54 },
      { id: 'E13', x: 0.52, y: 0.48 },
      { id: 'E14', x: 0.55, y: 0.59 },
      { id: 'E15', x: 0.58, y: 0.53 },
      { id: 'E16', x: 0.61, y: 0.64 },
      { id: 'E17', x: 0.64, y: 0.58 },
      { id: 'E18', x: 0.67, y: 0.69 },
      { id: 'E19', x: 0.7, y: 0.63 },
      { id: 'E20', x: 0.73, y: 0.74 },
      { id: 'E21', x: 0.76, y: 0.68 },
      { id: 'E22', x: 0.79, y: 0.79 },
      { id: 'E23', x: 0.82, y: 0.73 },
      { id: 'E24', x: 0.86, y: 0.82 },
    ],
  },
]);

export const HIERARCHICAL_SAMPLE_DATASET: MlClusteringDataset = deepFreeze({
  id: 'hierarchical-8pts',
  title: '8개 지점 계층적 군집 덴드로그램 표본',
  description:
    'A~H 8개 지점의 2차원 좌표로, 덴드로그램 병합 순서와 컷 높이에 따른 군집 분할을 한눈에 관찰하기 좋은 가상 데이터입니다.',
  xLabel: 'x₁',
  yLabel: 'x₂',
  sourceType: 'synthetic',
  sourceLabel: SYNTHETIC_SOURCE_LABEL,
  points: [
    { id: 'A', x: 0.14, y: 0.22 },
    { id: 'B', x: 0.2, y: 0.18 },
    { id: 'C', x: 0.27, y: 0.3 },
    { id: 'D', x: 0.48, y: 0.78 },
    { id: 'E', x: 0.55, y: 0.84 },
    { id: 'F', x: 0.78, y: 0.26 },
    { id: 'G', x: 0.84, y: 0.22 },
    { id: 'H', x: 0.82, y: 0.39 },
  ],
});

export const BASKET_DATASETS: readonly BasketDataset[] = deepFreeze([
  {
    id: 'school-canteen',
    title: '학교 매점 간식 장바구니 (12거래)',
    description:
      '삼각김밥·컵라면, 초코빵·바나나우유 같은 양의 연관 규칙(Lift > 1)과 함께 사지 않는 음의 연관 규칙(Lift < 1)이 함께 나타나는 가상 거래 데이터입니다.',
    catalog: ['삼각김밥', '컵라면', '바나나우유', '초코빵', '생수', '과자'],
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    transactions: [
      { id: 'T01', items: ['삼각김밥', '컵라면', '생수'] },
      { id: 'T02', items: ['삼각김밥', '컵라면'] },
      { id: 'T03', items: ['삼각김밥', '컵라면', '과자'] },
      { id: 'T04', items: ['삼각김밥', '컵라면', '생수'] },
      { id: 'T05', items: ['삼각김밥', '생수'] },
      { id: 'T06', items: ['초코빵', '바나나우유'] },
      { id: 'T07', items: ['초코빵', '바나나우유', '과자'] },
      { id: 'T08', items: ['초코빵', '바나나우유'] },
      { id: 'T09', items: ['초코빵', '바나나우유', '생수'] },
      { id: 'T10', items: ['바나나우유', '과자'] },
      { id: 'T11', items: ['삼각김밥', '컵라면', '초코빵'] },
      { id: 'T12', items: ['생수', '과자'] },
    ],
  },
  {
    id: 'convenience-store',
    title: '편의점 출퇴근 · 날씨 장바구니 (10거래)',
    description:
      '아침 식사 조합(아메리카노·샌드위치·샐러드)과 날씨 조합(우산·핫팩)을 비교하는 가상 거래 데이터입니다.',
    catalog: ['아메리카노', '샌드위치', '샐러드', '우산', '핫팩', '생수'],
    sourceType: 'synthetic',
    sourceLabel: SYNTHETIC_SOURCE_LABEL,
    transactions: [
      { id: 'C01', items: ['아메리카노', '샌드위치'] },
      { id: 'C02', items: ['아메리카노', '샌드위치', '샐러드'] },
      { id: 'C03', items: ['아메리카노', '샌드위치'] },
      { id: 'C04', items: ['아메리카노', '샐러드', '생수'] },
      { id: 'C05', items: ['샌드위치', '샐러드'] },
      { id: 'C06', items: ['우산', '핫팩'] },
      { id: 'C07', items: ['우산', '핫팩', '아메리카노'] },
      { id: 'C08', items: ['우산', '핫팩'] },
      { id: 'C09', items: ['아메리카노', '샌드위치', '생수'] },
      { id: 'C10', items: ['샐러드', '생수'] },
    ],
  },
]);

export interface EthicsDeidRecord {
  id: string;
  name: string;
  memberCode: string;
  age: number;
  regionDistrict: '북부' | '남부';
  regionNeighborhood: string;
  gender: '여' | '남';
  bookCategory: string;
  visitsPerMonth: number;
}

export interface EthicsDeidDataset {
  id: string;
  title: string;
  description: string;
  sourceType: 'synthetic';
  sourceLabel: string;
  records: readonly EthicsDeidRecord[];
}

/**
 * M4 ethics-security-lab 개인정보 비식별 처리 실습용 100% 가상 도서관 이용 표본.
 * 실존 인물의 이름·연락처·식별번호를 전혀 포함하지 않으며,
 * 가명처리·마스킹·범주화 단계에 따라 k-익명성(1 → 2 → 6)이 명확히 변화하도록 설계했다.
 */
export const ETHICS_DEID_DATASET: EthicsDeidDataset = deepFreeze({
  id: 'virtual-library-deid',
  title: '가상 학교 도서관 이용 기록 (12건)',
  description:
    '직접 식별자(가상 이름·회원번호)와 준식별자(나이·거주지·성별)를 조합할 때 발생하는 재식별 위험과 비식별 처리 단계별 k-익명성 변화를 체험하기 위한 100% 가상 데이터입니다.',
  sourceType: 'synthetic',
  sourceLabel: '가상 교육용 데이터 (실존 개인정보 아님 · 수업 체험용)',
  records: [
    {
      id: 'R01',
      name: '김가상',
      memberCode: 'LIB-2026-0101',
      age: 16,
      regionDistrict: '북부',
      regionNeighborhood: '북부-청솔동',
      gender: '여',
      bookCategory: '과학·기술',
      visitsPerMonth: 9,
    },
    {
      id: 'R02',
      name: '이예시',
      memberCode: 'LIB-2026-0102',
      age: 17,
      regionDistrict: '북부',
      regionNeighborhood: '북부-청솔동',
      gender: '여',
      bookCategory: '문학',
      visitsPerMonth: 6,
    },
    {
      id: 'R03',
      name: '박표본',
      memberCode: 'LIB-2026-0103',
      age: 16,
      regionDistrict: '북부',
      regionNeighborhood: '북부-한빛동',
      gender: '여',
      bookCategory: '인공지능',
      visitsPerMonth: 12,
    },
    {
      id: 'R04',
      name: '최모의',
      memberCode: 'LIB-2026-0104',
      age: 16,
      regionDistrict: '북부',
      regionNeighborhood: '북부-한빛동',
      gender: '여',
      bookCategory: '사회·윤리',
      visitsPerMonth: 5,
    },
    {
      id: 'R05',
      name: '정체험',
      memberCode: 'LIB-2026-0105',
      age: 17,
      regionDistrict: '북부',
      regionNeighborhood: '북부-한빛동',
      gender: '남',
      bookCategory: '과학·기술',
      visitsPerMonth: 8,
    },
    {
      id: 'R06',
      name: '강연습',
      memberCode: 'LIB-2026-0106',
      age: 18,
      regionDistrict: '북부',
      regionNeighborhood: '북부-청솔동',
      gender: '남',
      bookCategory: '역사',
      visitsPerMonth: 4,
    },
    {
      id: 'R07',
      name: '조실습',
      memberCode: 'LIB-2026-0107',
      age: 16,
      regionDistrict: '남부',
      regionNeighborhood: '남부-푸른동',
      gender: '남',
      bookCategory: '인공지능',
      visitsPerMonth: 11,
    },
    {
      id: 'R08',
      name: '윤가명',
      memberCode: 'LIB-2026-0108',
      age: 17,
      regionDistrict: '남부',
      regionNeighborhood: '남부-푸른동',
      gender: '남',
      bookCategory: '예술·디자인',
      visitsPerMonth: 7,
    },
    {
      id: 'R09',
      name: '장임시',
      memberCode: 'LIB-2026-0109',
      age: 18,
      regionDistrict: '남부',
      regionNeighborhood: '남부-푸른동',
      gender: '여',
      bookCategory: '사회·윤리',
      visitsPerMonth: 10,
    },
    {
      id: 'R10',
      name: '한샘플',
      memberCode: 'LIB-2026-0110',
      age: 18,
      regionDistrict: '남부',
      regionNeighborhood: '남부-푸른동',
      gender: '여',
      bookCategory: '문학',
      visitsPerMonth: 6,
    },
    {
      id: 'R11',
      name: '오자료',
      memberCode: 'LIB-2026-0111',
      age: 16,
      regionDistrict: '남부',
      regionNeighborhood: '남부-햇살동',
      gender: '여',
      bookCategory: '예술·디자인',
      visitsPerMonth: 8,
    },
    {
      id: 'R12',
      name: '서탐구',
      memberCode: 'LIB-2026-0112',
      age: 18,
      regionDistrict: '남부',
      regionNeighborhood: '남부-햇살동',
      gender: '남',
      bookCategory: '과학·기술',
      visitsPerMonth: 9,
    },
  ],
});
