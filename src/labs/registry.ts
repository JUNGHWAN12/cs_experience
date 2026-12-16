import { getMissionsForPreset } from '../content/labMissions';
import { deepFreeze } from '../lib/deepFreeze';
import type { SubjectId } from '../types/curriculum';
import type { LabModuleMeta } from './types';

export const LAB_REGISTRY: readonly LabModuleMeta[] = deepFreeze([
  // =========================================================================
  // M1: 과목별 주요 개념을 다루는 첫 체험 랩 공개 (status: 'ready')
  // =========================================================================
  {
    id: 'iot-physical-lab',
    title: '가상 피지컬 & IoT 시스템 랩',
    shortTitle: '피지컬 · IoT 랩',
    fullWidthStage: true,
    summary:
      '스마트 팜의 인터넷을 끊어 급수와 알림을 비교하고, 교실 조명의 밝기를 바꾸며 센서와 전기 신호로 장치를 제어하는 원리를 알아봅니다.',
    category: 'system',
    status: 'ready',
    milestone: 'M1',
    subjectIds: ['info', 'sw-life'],
    unitIds: ['1-1', '4-2'],
    presets: [
      {
        id: 'iot-4stage',
        label: '스마트 팜',
        description:
          '인터넷 연결에 따라 급수와 휴대폰 알림이 어떻게 달라지는지 관찰하세요. 심화 실험에서는 스마트 교실과 온실의 센서, 통신, 클라우드 기록과 제어 규칙을 비교할 수 있어요.',
        tier: 'core',
        defaultParams: {
          scenario: 'smart-farm',
          soilMoisture: 32,
          temperature: 26,
          light: 520,
          protocol: 'MQTT',
          networkOnline: true,
          latencyMs: 120,
          threshold: 40,
        },
        missions: getMissionsForPreset('iot-physical-lab', 'iot-4stage'),
      },
      {
        id: 'physical-pwm',
        label: '교실 조명과 PWM',
        description:
          '조명 설정에 따라 불빛과 파란 띠가 어떻게 달라지는지 살펴보세요. 심화 실험에서는 디지털·아날로그 입력과 ADC 값, 서보 모터 각도도 확인할 수 있어요.',
        tier: 'core',
        defaultParams: {
          scenario: 'pwm-physical',
          inputMode: 'analog',
          sensorPercent: 50,
          pwmFrequencyHz: 490,
        },
        missions: getMissionsForPreset('iot-physical-lab', 'physical-pwm'),
      },
    ],
    load: () => import('./iot-physical-lab'),
  },
  {
    id: 'sorting-lab',
    title: '정렬 알고리즘 비교 랩',
    shortTitle: '정렬 비교 랩',
    summary:
      '선택·버블·삽입 정렬과 분할정복 기반 퀵·병합 정렬을 입력 상태(무작위·거의정렬·정렬·역순)와 시드별로 나란히 실행하며 비교·교환 횟수를 집계합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M1',
    subjectIds: ['info', 'info-science'],
    unitIds: ['1-3', '5-3'],
    presets: [
      {
        id: 'basic-compare',
        label: '선택·버블·삽입 정렬 비교',
        description:
          '같은 초기 배열(무작위·거의정렬·정렬·역순)에서 기본 O(n²) 정렬 알고리즘 2종의 비교·교환 횟수를 단계별로 비교합니다.',
        tier: 'core',
        defaultParams: {
          algoA: 'selection',
          algoB: 'insertion',
          size: 16,
          distribution: 'nearly-sorted',
        },
        missions: getMissionsForPreset('sorting-lab', 'basic-compare'),
      },
      {
        id: 'divide-conquer',
        label: '퀵·병합 분할정복 비교',
        description:
          '분할정복 기반 퀵 정렬과 병합 정렬의 동작 원리를 단계별로 관찰하고 배열 크기 증가에 따른 비교 횟수 격차를 확인합니다.',
        tier: 'extended',
        defaultParams: {
          algoA: 'quick',
          algoB: 'merge',
          size: 24,
          distribution: 'random',
        },
        missions: getMissionsForPreset('sorting-lab', 'divide-conquer'),
      },
    ],
    load: () => import('./sorting-lab'),
  },
  {
    id: 'compression-lab',
    title: '디지털 표현 & 데이터 압축 랩',
    shortTitle: '표현 · 압축 랩',
    summary:
      '문자·이미지·소리의 디지털 표현과 무손실 압축(RLE·허프만 트리) 대 손실 압축(색 양자화·소리 표본화 축소)의 용량 및 왜곡도 변화를 체험합니다.',
    category: 'data',
    status: 'ready',
    milestone: 'M1',
    subjectIds: ['info', 'computer-systems'],
    unitIds: ['1-2', '6-1'],
    presets: [
      {
        id: 'lossless-rle-huffman',
        label: '무손실 압축 (RLE · 허프만 트리)',
        description:
          '입력 문자열에 런 길이 부호화(RLE)와 허프만 부호화를 동시에 적용해 압축률, 빈도별 비트 코드, 허프만 트리를 비교합니다.',
        tier: 'core',
        defaultParams: {
          text: 'ABRACADABRA',
        },
        missions: getMissionsForPreset(
          'compression-lab',
          'lossless-rle-huffman',
        ),
      },
      {
        id: 'lossless-vs-lossy',
        label: '무손실 대 손실 (양자화 · 소리 파형)',
        description:
          '8×8 픽셀 색 양자화(MSE 왜곡도)와 소리 파형의 표본화 주파수·양자화 비트 조절로 용량과 품질의 트레이드오프를 관찰합니다.',
        tier: 'core',
        defaultParams: {
          bitsPerChannel: 3,
          sampleRateHz: 16,
          audioBitDepth: 4,
        },
        missions: getMissionsForPreset('compression-lab', 'lossless-vs-lossy'),
      },
      {
        id: 'digital-bits',
        label: '디지털 표현 (비트 · 문자 · 이미지 용량)',
        description:
          'ASCII·UTF-8 문자 비트 구조와 이미지 해상도·색 깊이별 비압축 저장 용량을 직접 계산하고 비교합니다.',
        tier: 'extended',
        defaultParams: {
          text: '정보 AI',
          width: 640,
          height: 480,
          colorDepthBits: 24,
        },
        missions: getMissionsForPreset('compression-lab', 'digital-bits'),
      },
    ],
    load: () => import('./compression-lab'),
  },
  {
    id: 'pathfinding-lab',
    title: '지능적 탐색(길찾기) 랩',
    shortTitle: '지능적 탐색 랩',
    summary:
      '직접 벽과 가중치 타일을 그린 격자 미로에서 BFS·DFS·균일비용(UCS)·탐욕·A* 탐색과 8-퍼즐 휴리스틱을 단계별로 비교합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M1',
    subjectIds: ['ai-basics', 'info-science'],
    unitIds: ['2-1', '5-2'],
    presets: [
      {
        id: 'maze-compare',
        label: '격자 미로 탐색 비교 (BFS·DFS·UCS·Greedy·A*)',
        description:
          '장애물과 가중치 타일이 놓인 미로에서 맹목적 탐색과 정보 이용 탐색의 방문 노드 수, 경로 비용, 최단 경로 보장 여부를 비교합니다.',
        tier: 'core',
        defaultParams: {
          algorithm: 'astar',
          heuristic: 'manhattan',
          mazeTemplate: 'u-trap',
        },
        missions: getMissionsForPreset('pathfinding-lab', 'maze-compare'),
      },
      {
        id: 'astar-heuristic',
        label: 'A* 휴리스틱 (g · h · f 분석)',
        description:
          '격자 칸마다 계산되는 g(n), h(n), f(n) 수치와 맨해튼·유클리드 거리 휴리스틱에 따른 탐색 효율 차이를 분석합니다.',
        tier: 'core',
        defaultParams: {
          algorithm: 'astar',
          heuristic: 'manhattan',
          showScores: true,
        },
        missions: getMissionsForPreset('pathfinding-lab', 'astar-heuristic'),
      },
      {
        id: 'eight-puzzle',
        label: '8-퍼즐 휴리스틱 탐색',
        description:
          '3×3 슬라이딩 퍼즐에서 잘못 놓인 타일 수(h1)와 맨해튼 거리 합(h2) 휴리스틱을 비교하며 A* 풀이를 관찰합니다.',
        tier: 'extended',
        defaultParams: {
          board: [1, 2, 3, 4, 0, 6, 7, 5, 8],
          heuristic: 'manhattan',
        },
        missions: getMissionsForPreset('pathfinding-lab', 'eight-puzzle'),
      },
    ],
    load: () => import('./pathfinding-lab'),
  },
  {
    id: 'data-prep-viz-lab',
    title: '데이터 전처리·시각화 & 통계 랩',
    shortTitle: '전처리 · 시각화 랩',
    summary:
      '결측치 처리, IQR 이상치 탐지(상자 그림), Min-Max/Z-score 정규화, 테이블 조인, 축 왜곡, 상관계수와 심슨의 역설을 가상 교육용 데이터로 실험합니다.',
    category: 'data',
    status: 'ready',
    milestone: 'M1',
    subjectIds: ['info', 'ai-basics', 'data-science', 'sw-life'],
    unitIds: ['1-2', '2-2', '3-1', '3-2', '3-4', '4-3'],
    presets: [
      {
        id: 'preprocess-iqr',
        label: '결측치 · IQR 이상치 전처리 & 정규화',
        description:
          '결측치 처리 방식(삭제·평균·중앙값), IQR 기반 이상치 제거, Min-Max/Z-score 정규화가 기술 통계와 분포에 미치는 영향을 관찰합니다.',
        tier: 'core',
        defaultParams: {
          datasetId: 'student-sleep-score',
          column: 'sleepHours',
          missingStrategy: 'median',
          removeOutliers: false,
          normalization: 'none',
        },
        missions: getMissionsForPreset('data-prep-viz-lab', 'preprocess-iqr'),
      },
      {
        id: 'viz-distortion-corr',
        label: '차트 왜곡 · 상관계수 & 심슨의 역설',
        description:
          'Y축 시작값 절단에 따른 시각화 왜곡, 산점도 피어슨 상관계수 r, 그리고 하위 집단 집계에서 추세가 뒤집히는 심슨의 역설을 비교합니다.',
        tier: 'core',
        defaultParams: {
          datasetId: 'temp-icecream',
          truncateYAxis: false,
          showSimpsonSubgroups: false,
        },
        missions: getMissionsForPreset(
          'data-prep-viz-lab',
          'viz-distortion-corr',
        ),
      },
      {
        id: 'table-join',
        label: '두 테이블 통합 (Inner / Left Join)',
        description:
          '기본키와 외래키(학번)를 기준으로 두 테이블을 Inner Join과 Left Join으로 결합하며 행 수와 결측(null) 발생 원리를 확인합니다.',
        tier: 'extended',
        defaultParams: {
          joinType: 'inner',
        },
        missions: getMissionsForPreset('data-prep-viz-lab', 'table-join'),
      },
    ],
    load: () => import('./data-prep-viz-lab'),
  },

  // =========================================================================
  // M2: 탐색·암호·네트워크·프로그래밍·재귀·자료구조 (status: 'ready')
  // =========================================================================
  {
    id: 'search-bigo-lab',
    title: '탐색 & 빅오(Big-O) 랩',
    shortTitle: '탐색 · Big-O 랩',
    summary:
      '선형·이진·해시 탐색(충돌 처리)의 단계별 비교와 O(1)부터 O(2ⁿ)까지 시간 복잡도 성장 곡선을 함께 체험합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info', 'info-science'],
    unitIds: ['1-3', '5-3'],
    presets: [
      {
        id: 'search-compare',
        label: '선형 · 이진 · 해시 탐색 비교',
        description:
          '정렬된 배열과 해시 테이블에서 선형 탐색, 이진 탐색, 해시 탐색의 탐색 횟수를 비교합니다.',
        tier: 'core',
        defaultParams: { size: 32, targetIndex: 25 },
        missions: getMissionsForPreset('search-bigo-lab', 'search-compare'),
      },
      {
        id: 'bigo-growth',
        label: 'Big-O 시간 복잡도 성장 곡선',
        description:
          '입력 크기 n이 커질 때 O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ)의 연산량 증가를 비교합니다.',
        tier: 'core',
        defaultParams: { maxN: 64 },
        missions: getMissionsForPreset('search-bigo-lab', 'bigo-growth'),
      },
    ],
    load: () => import('./search-bigo-lab'),
  },
  {
    id: 'crypto-lab',
    title: '암호화 & 해독 랩',
    shortTitle: '암호화 · 해독 랩',
    summary:
      '시저·비즈네르·레일펜스·열전치 고전 암호와 빈도 분석 해독, 공개키(RSA) 소수 원리 및 SHA-256 눈사태 효과를 체험합니다.',
    category: 'data',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info'],
    unitIds: ['1-2'],
    presets: [
      {
        id: 'classical-ciphers',
        label: '치환 · 전치 암호와 빈도 분석',
        description:
          '시저·치환 암호와 레일펜스 전치 암호의 암호화 과정 및 문자 빈도 분석 해독을 실험합니다.',
        tier: 'core',
        defaultParams: { cipher: 'caesar', shift: 3 },
        missions: getMissionsForPreset('crypto-lab', 'classical-ciphers'),
      },
      {
        id: 'modern-crypto-hash',
        label: '대칭키 · 공개키(RSA) · 해시 함수',
        description:
          '공개키 교환 원리와 입력 1글자 변화에 따른 해시 값의 눈사태 효과를 비교합니다.',
        tier: 'core',
        defaultParams: { mode: 'rsa-demo' },
        missions: getMissionsForPreset('crypto-lab', 'modern-crypto-hash'),
      },
    ],
    load: () => import('./crypto-lab'),
  },
  {
    id: 'network-lab',
    title: '네트워크 & 패킷 라우팅 랩',
    shortTitle: '네트워크 · 라우팅 랩',
    summary:
      '거리·장애물·대역폭 조건에 따른 유무선 통신 지연/손실, DNS·IP/MAC 주소 체계, 패킷 분할·라우팅 및 TCP/UDP 재전송을 체험합니다.',
    category: 'system',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info', 'computer-systems'],
    unitIds: ['1-1', '6-2'],
    presets: [
      {
        id: 'wired-wireless',
        label: '유선 · 무선 통신 지연과 손실 비교',
        description:
          '전송 거리와 장애물 조건 변화에 따른 유선·무선 통신의 속도와 패킷 손실률을 비교합니다.',
        tier: 'core',
        defaultParams: { medium: 'wifi', distanceM: 15, obstacles: 1 },
        missions: getMissionsForPreset('network-lab', 'wired-wireless'),
      },
      {
        id: 'packet-routing',
        label: 'IP/MAC · 패킷 분할과 라우팅',
        description:
          '메시지가 여러 패킷으로 나뉘어 라우터를 거쳐 목적지에 도착·재조립되는 과정을 추적합니다.',
        tier: 'core',
        defaultParams: { protocol: 'TCP', dropPacketIndex: -1 },
        missions: getMissionsForPreset('network-lab', 'packet-routing'),
      },
    ],
    load: () => import('./network-lab'),
  },
  {
    id: 'programming-basics-lab',
    title: '제어 구조·자료형·객체 랩',
    shortTitle: '제어 · 자료형 · 객체 랩',
    summary:
      '순차·선택·중첩반복 실행 흐름 트레이서, IEEE-754 부동소수점 오차, 2차원 배열 순회, 클래스와 인스턴스 생성을 시각화합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info', 'computer-systems'],
    unitIds: ['1-3', '6-1'],
    presets: [
      {
        id: 'control-flow-tracer',
        label: '순차 · 선택 · 반복 실행 흐름 트레이서',
        description:
          '조건 분기와 중첩 반복문 실행 시 변수 상태가 한 줄씩 바뀌는 흐름을 추적합니다.',
        tier: 'core',
        defaultParams: { template: 'nested-loop' },
        missions: getMissionsForPreset(
          'programming-basics-lab',
          'control-flow-tracer',
        ),
      },
      {
        id: 'types-and-arrays',
        label: '자료형 · 실수 오차 · 2차원 배열',
        description:
          '0.1 + 0.2 부동소수점 표현 오차와 2차원 배열 행/열 인덱스 순회를 시각화합니다.',
        tier: 'core',
        defaultParams: { mode: 'float-precision' },
        missions: getMissionsForPreset(
          'programming-basics-lab',
          'types-and-arrays',
        ),
      },
      {
        id: 'oop-instances',
        label: '클래스와 인스턴스 객체 모델',
        description:
          '하나의 클래스 설계도에서 독립된 속성을 가진 여러 인스턴스를 생성하고 메서드를 호출합니다.',
        tier: 'extended',
        defaultParams: { instanceCount: 2 },
        missions: getMissionsForPreset(
          'programming-basics-lab',
          'oop-instances',
        ),
      },
    ],
    load: () => import('./programming-basics-lab'),
  },
  {
    id: 'recursion-stack-lab',
    title: '함수 호출 스택 & 재귀 랩',
    shortTitle: '호출 스택 · 재귀 랩',
    summary:
      '함수 호출 스택 프레임의 생성·반환과 반복 대 재귀(팩토리얼·피보나치 중복 호출/메모이제이션·하노이 탑)의 실행 과정을 비교합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info-science'],
    unitIds: ['5-1'],
    presets: [
      {
        id: 'call-stack-trace',
        label: '함수 호출 스택 프레임 추적',
        description:
          '매개변수·지역 변수·반환값이 호출 스택에 쌓이고 해제되는 LIFO 과정을 관찰합니다.',
        tier: 'core',
        defaultParams: { example: 'factorial', n: 5 },
        missions: getMissionsForPreset(
          'recursion-stack-lab',
          'call-stack-trace',
        ),
      },
      {
        id: 'recursion-vs-iteration',
        label: '반복 대 재귀 · 중복 호출 비교',
        description:
          '피보나치 재귀 호출 트리에서 발생하는 중복 호출과 메모이제이션 적용 효과를 비교합니다.',
        tier: 'core',
        defaultParams: { example: 'fibonacci', n: 6, memoized: false },
        missions: getMissionsForPreset(
          'recursion-stack-lab',
          'recursion-vs-iteration',
        ),
      },
    ],
    load: () => import('./recursion-stack-lab'),
  },
  {
    id: 'data-structures-lab',
    title: '자료구조(스택·큐·트리·그래프) 랩',
    shortTitle: '자료구조 랩',
    summary:
      '스택(괄호 검사·후위표기), 큐·원형 큐의 포인터 이동, 인접 행렬과 인접 리스트 연동, 트리 순회와 최소 신장 트리를 시각화합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M2',
    subjectIds: ['info-science'],
    unitIds: ['5-2'],
    presets: [
      {
        id: 'stack-queue',
        label: '스택 · 큐 · 원형 큐 동작',
        description:
          '스택의 push/pop과 원형 큐의 front/rear 순환 포인터 변화를 단계별로 확인합니다.',
        tier: 'core',
        defaultParams: { structure: 'circular-queue', capacity: 6 },
        missions: getMissionsForPreset('data-structures-lab', 'stack-queue'),
      },
      {
        id: 'tree-graph',
        label: '인접행렬 · 인접리스트 · 트리 순회 · MST',
        description:
          '그래프 편집 시 인접 행렬과 인접 리스트가 실시간 동기화되고 트리 순회·MST를 시뮬레이션합니다.',
        tier: 'core',
        defaultParams: { view: 'adjacency-sync' },
        missions: getMissionsForPreset('data-structures-lab', 'tree-graph'),
      },
    ],
    load: () => import('./data-structures-lab'),
  },

  // =========================================================================
  // M3: 알고리즘 패러다임·회귀·분류·군집·연관·강화학습 (status: 'ready')
  // =========================================================================
  {
    id: 'paradigm-algo-lab',
    title: '알고리즘 설계(백트래킹·분기한정·탐욕·DP) 랩',
    shortTitle: '알고리즘 설계 랩',
    summary:
      'N-퀸 백트래킹, 거스름돈 탐욕 반례 대 동적계획법, 0/1 배낭 문제의 DP 테이블과 분기한정법 상한 가지치기를 비교합니다.',
    category: 'algorithm',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['info-science'],
    unitIds: ['5-3'],
    presets: [
      {
        id: 'backtracking-bnb',
        label: '백트래킹 · 분기한정법 가지치기',
        description:
          '상태 공간 트리에서 조건 위반이나 상한(bound) 비교로 불필요한 탐색 가지를 배제하는 과정을 관찰합니다.',
        tier: 'core',
        defaultParams: { problem: 'n-queens', n: 4 },
        missions: getMissionsForPreset(
          'paradigm-algo-lab',
          'backtracking-bnb',
        ),
      },
      {
        id: 'greedy-vs-dp',
        label: '탐욕법 반례 대 동적계획법(DP)',
        description:
          '거스름돈과 0/1 배낭 문제에서 탐욕적 선택이 실패하는 반례와 DP 부분 문제 테이블 구성을 비교합니다.',
        tier: 'core',
        defaultParams: { problem: 'coin-change', amount: 8 },
        missions: getMissionsForPreset('paradigm-algo-lab', 'greedy-vs-dp'),
      },
    ],
    load: () => import('./paradigm-algo-lab'),
  },
  {
    id: 'regression-lab',
    title: '회귀 & 경사 하강법 랩',
    shortTitle: '회귀 · 경사하강법 랩',
    summary:
      '통계적 회귀(전체 데이터·R² 해석) 대 기계학습 회귀(훈련/테스트 분할·예측 오차), 다항 회귀 과적합, 경사 하강법 학습률을 실험합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['info', 'ai-basics', 'data-science'],
    unitIds: ['1-4', '2-2', '3-3'],
    presets: [
      {
        id: 'stat-vs-ml-regression',
        label: '통계적 회귀 대 기계학습 회귀 비교',
        description:
          '같은 데이터에 대해 전체 데이터 설명력(R²)과 훈련/테스트 분할 예측 오차(RMSE) 관점을 비교합니다.',
        tier: 'core',
        defaultParams: { testRatio: 0.25 },
        missions: getMissionsForPreset(
          'regression-lab',
          'stat-vs-ml-regression',
        ),
      },
      {
        id: 'gradient-descent-poly',
        label: '경사 하강법 · 다항 회귀 과적합',
        description:
          '학습률에 따른 손실 함수 수렴/발산과 다항 차수 증가에 따른 과적합 현상을 관찰합니다.',
        tier: 'core',
        defaultParams: { degree: 3, learningRate: 0.05 },
        missions: getMissionsForPreset(
          'regression-lab',
          'gradient-descent-poly',
        ),
      },
    ],
    load: () => import('./regression-lab'),
  },
  {
    id: 'classification-lab',
    title: '분류 & 성능 평가 랩',
    shortTitle: '분류 · 평가 랩',
    summary:
      'k-NN·결정 트리(불순도 분할)·로지스틱 회귀의 결정 경계와 혼동 행렬(정확도·정밀도·재현율·F1) 변화를 체험합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['info', 'ai-basics', 'data-science'],
    unitIds: ['1-4', '2-2', '3-3'],
    presets: [
      {
        id: 'decision-boundaries',
        label: 'k-NN · 결정 트리 · 로지스틱 경계',
        description:
          '이웃 수 k와 트리 깊이를 바꾸며 2차원 분류 결정 경계와 과적합 변화를 관찰합니다.',
        tier: 'core',
        defaultParams: { model: 'logistic', datasetId: 'moons-nonlinear', k: 3 },
        missions: getMissionsForPreset(
          'classification-lab',
          'decision-boundaries',
        ),
      },
      {
        id: 'confusion-metrics',
        label: '혼동 행렬 · 정밀도 · 재현율 · F1',
        description:
          '분류 임계값을 이동시키며 TP·FP·FN·TN과 정밀도·재현율의 균형 변화를 분석합니다.',
        tier: 'core',
        defaultParams: { threshold: 0.5 },
        missions: getMissionsForPreset(
          'classification-lab',
          'confusion-metrics',
        ),
      },
    ],
    load: () => import('./classification-lab'),
  },
  {
    id: 'clustering-lab',
    title: '군집 분석 & 차원 축소 랩',
    shortTitle: '군집 · PCA 랩',
    summary:
      'k-Means 단계별 중심 이동, 계층적 군집 덴드로그램, DBSCAN 밀도 기반 군집, 엘보·실루엣 계수와 2D→1D PCA를 체험합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['info', 'ai-basics', 'data-science'],
    unitIds: ['1-4', '2-2', '3-3'],
    presets: [
      {
        id: 'kmeans-dendrogram',
        label: 'k-평균 중심 이동 · 계층적 덴드로그램',
        description:
          '군집 수 k와 초기 중심 위치에 따른 k-Means 수렴과 계층적 군집의 병합 트리를 비교합니다.',
        tier: 'core',
        defaultParams: { k: 3 },
        missions: getMissionsForPreset('clustering-lab', 'kmeans-dendrogram'),
      },
      {
        id: 'dbscan-pca',
        label: 'DBSCAN · 엘보/실루엣 · 2D→1D PCA',
        description:
          '비선형 분포에서의 DBSCAN 밀도 군집과 분산 최대화 축으로 사영하는 PCA를 실험합니다.',
        tier: 'extended',
        defaultParams: { eps: 0.25, minPts: 4 },
        missions: getMissionsForPreset('clustering-lab', 'dbscan-pca'),
      },
    ],
    load: () => import('./clustering-lab'),
  },
  {
    id: 'association-lab',
    title: '연관 분석(장바구니 분석) 랩',
    shortTitle: '연관 분석 랩',
    summary:
      '거래 데이터를 편집하며 지지도(Support)·신뢰도(Confidence)·향상도(Lift) 계산과 Apriori 빈발 항목 집합 가지치기를 체험합니다.',
    category: 'data',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['data-science'],
    unitIds: ['3-3'],
    presets: [
      {
        id: 'apriori-basket',
        label: '지지도 · 신뢰도 · 향상도 & Apriori',
        description:
          '최소 지지도·신뢰도 임계값을 조절하며 연관 규칙과 Apriori 후보 가지치기 결과를 확인합니다.',
        tier: 'core',
        defaultParams: { minSupport: 0.3, minConfidence: 0.6 },
        missions: getMissionsForPreset('association-lab', 'apriori-basket'),
      },
    ],
    load: () => import('./association-lab'),
  },
  {
    id: 'reinforcement-lab',
    title: '강화학습(그리드월드 & Q-러닝) 랩',
    shortTitle: '강화학습 · Q-러닝 랩',
    summary:
      '상태·행동·보상 환경에서 탐험(ε) 대 활용 비율을 조절하며 에피소드별 Q-테이블 갱신과 최적 정책 형성을 관찰합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M3',
    subjectIds: ['ai-basics'],
    unitIds: ['2-2'],
    presets: [
      {
        id: 'gridworld-qlearning',
        label: '그리드월드 탐험(ε) 대 활용 & Q-테이블',
        description:
          '할인율(γ), 학습률(α), 탐험률(ε) 변화에 따라 에이전트가 보상을 최대화하는 경로를 학습하는 과정을 시각화합니다.',
        tier: 'core',
        defaultParams: { epsilon: 0.2, alpha: 0.5, gamma: 0.9 },
        missions: getMissionsForPreset(
          'reinforcement-lab',
          'gridworld-qlearning',
        ),
      },
    ],
    load: () => import('./reinforcement-lab'),
  },

  // =========================================================================
  // M4: 신경망·지식추론·미디어아트·시뮬레이션·윤리·프로젝트 (status: 'ready')
  // =========================================================================
  {
    id: 'neural-net-lab',
    title: '퍼셉트론·인공신경망 & 딥러닝 랩',
    shortTitle: '신경망 · 딥러닝 랩',
    summary:
      '단층 퍼셉트론의 AND/OR/XOR 한계, 은닉층을 추가한 다층 신경망 XOR 학습, 3×3 CNN 합성곱 필터 특징 추출을 체험합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['ai-basics'],
    unitIds: ['2-2'],
    presets: [
      {
        id: 'perceptron-mlp',
        label: '단층 퍼셉트론 · 다층 신경망 XOR',
        description:
          '가중치·편향과 활성화 함수에 따른 직선 경계와 다층 은닉층의 비선형 XOR 해결 과정을 비교합니다.',
        tier: 'core',
        defaultParams: { arch: 'single', gate: 'XOR', hiddenUnits: 2 },
        missions: getMissionsForPreset('neural-net-lab', 'perceptron-mlp'),
      },
      {
        id: 'cnn-filter',
        label: '3×3 CNN 합성곱 필터 체험',
        description:
          '가장자리 검출·흐림 등 3×3 커널을 픽셀 격자 위로 이동시키며 특징 맵이 계산되는 과정을 관찰합니다.',
        tier: 'extended',
        defaultParams: { kernel: 'edge' },
        missions: getMissionsForPreset('neural-net-lab', 'cnn-filter'),
      },
    ],
    load: () => import('./neural-net-lab'),
  },
  {
    id: 'knowledge-logic-lab',
    title: '지식 표현·추론 & 논리 랩',
    shortTitle: '지식 · 추론 · 논리 랩',
    summary:
      '사실과 IF-THEN 규칙 기반 전방향/후방향 추론 그래프, 명제 논리 진리표, 사전 대화 로그 기반 튜링 테스트 판별을 체험합니다.',
    category: 'ai',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['ai-basics'],
    unitIds: ['2-1'],
    presets: [
      {
        id: 'rule-inference',
        label: '사실 · 규칙 추론 & 명제 논리',
        description:
          '초기 사실에서 결론을 도출하는 전방향 추론과 목표 가설을 역추적하는 후방향 추론을 비교합니다.',
        tier: 'core',
        defaultParams: { direction: 'forward' },
        missions: getMissionsForPreset('knowledge-logic-lab', 'rule-inference'),
      },
      {
        id: 'turing-dialogue',
        label: '사전 대화 로그 기반 튜링 테스트',
        description:
          '사람과 기계의 응답 로그를 비교 판별하며 지능적 판단의 기준과 한계를 탐구합니다.',
        tier: 'extended',
        defaultParams: { caseIndex: 0 },
        missions: getMissionsForPreset(
          'knowledge-logic-lab',
          'turing-dialogue',
        ),
      },
    ],
    load: () => import('./knowledge-logic-lab'),
  },
  {
    id: 'creative-art-lab',
    title: '크리에이티브 코딩 & 미디어 아트 랩',
    shortTitle: '미디어 아트 랩',
    summary:
      '좌표·색상·반복·난수 규칙과 포인터 입력에 실시간 반응하는 인터랙티브·제너레이티브 미디어 아트를 제작합니다.',
    category: 'simulation',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['sw-life'],
    unitIds: ['4-2'],
    presets: [
      {
        id: 'interactive-canvas',
        label: '인터랙티브 · 제너레이티브 크리에이티브 코딩',
        description:
          '반복 규칙, 대칭, 난수 시드와 포인터 반응을 조합해 알고리즘 기반 패턴 작품을 생성합니다.',
        tier: 'core',
        defaultParams: { symmetry: 6, density: 24 },
        missions: getMissionsForPreset(
          'creative-art-lab',
          'interactive-canvas',
        ),
      },
    ],
    load: () => import('./creative-art-lab'),
  },
  {
    id: 'simulation-lab',
    title: '모의 실험(시뮬레이션) 랩',
    shortTitle: '시뮬레이션 랩',
    summary:
      '몬테카를로 π 추정, 물리 포물선 운동, 셀룰러 오토마타(생명 게임·산불 확산), SIR 감염병 에이전트 모델을 매개변수로 실험합니다.',
    category: 'simulation',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['sw-life'],
    unitIds: ['4-4'],
    presets: [
      {
        id: 'monte-carlo-physics',
        label: '몬테카를로 π 추정 · 물리 포물선',
        description:
          '확률적 표본 수 증가에 따른 π 근사 수렴과 결정적 물리 포물선 궤적을 비교합니다.',
        tier: 'core',
        defaultParams: { samples: 1000 },
        missions: getMissionsForPreset(
          'simulation-lab',
          'monte-carlo-physics',
        ),
      },
      {
        id: 'ca-agent-sir',
        label: '셀룰러 오토마타 · SIR 에이전트 모델',
        description:
          '단순한 국소 규칙과 감염률·회복률 매개변수가 전체 개체 수 변화로 나타나는 창발 현상을 관찰합니다.',
        tier: 'core',
        defaultParams: { infectionRate: 0.25, recoveryRate: 0.1 },
        missions: getMissionsForPreset('simulation-lab', 'ca-agent-sir'),
      },
    ],
    load: () => import('./simulation-lab'),
  },
  {
    id: 'ethics-security-lab',
    title: '데이터 편향 · 디지털 윤리 · 보안 시나리오 랩',
    shortTitle: '편향 · 윤리 · 보안 랩',
    summary:
      '치우친 표본에 따른 분류 편향 시뮬레이션, 개인정보 비식별(가명·마스킹·범주화) 실습, AI 윤리 딜레마와 보안 위협 진단을 체험합니다.',
    category: 'culture',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['info', 'ai-basics', 'sw-life'],
    unitIds: ['1-5', '2-3', '4-3'],
    presets: [
      {
        id: 'bias-deid-sim',
        label: '표본 편향 분류 실험 · 개인정보 비식별 처리',
        description:
          '불균형 표본이 분류 정확도 격차로 이어지는 과정과 k-익명성·마스킹 비식별 처리를 실험합니다.',
        tier: 'core',
        defaultParams: { minorityRatio: 0.15, maskingLevel: 2 },
        missions: getMissionsForPreset('ethics-security-lab', 'bias-deid-sim'),
      },
      {
        id: 'ethics-security-cases',
        label: 'AI 윤리 딜레마 · 보안 위협 진단 시나리오',
        description:
          '자율주행·추천 알고리즘 윤리 딜레마와 피싱·랜섬웨어 보안 대응 의사결정을 비교 분석합니다.',
        tier: 'core',
        defaultParams: { scenarioId: 'autonomous-dilemma' },
        missions: getMissionsForPreset(
          'ethics-security-lab',
          'ethics-security-cases',
        ),
      },
    ],
    load: () => import('./ethics-security-lab'),
  },
  {
    id: 'project-canvas-lab',
    title: '프로젝트 설계 · SDGs · 스타트업 평가 캔버스',
    shortTitle: '프로젝트 설계 캔버스',
    summary:
      'SDGs 연계 문제 정의, 사용자 요구 분석과 스타트업 MVP 설계, 기능·사회·윤리 관점 루브릭 자기점검 및 인쇄용 보고서를 작성합니다.',
    category: 'culture',
    status: 'ready',
    milestone: 'M4',
    subjectIds: ['ai-basics', 'data-science', 'sw-life', 'info-science'],
    unitIds: ['2-4', '3-4', '4-5', '5-4'],
    presets: [
      {
        id: 'project-sdgs-mvp',
        label: '문제 정의 · SDGs · 스타트업 MVP 캔버스',
        description:
          '지속가능발전목표(SDGs)와 사용자 요구를 바탕으로 최소 기능 제품(MVP)과 프로젝트 수행 계획을 구조화합니다.',
        tier: 'core',
        defaultParams: { template: 'sdgs-ai' },
        missions: getMissionsForPreset(
          'project-canvas-lab',
          'project-sdgs-mvp',
        ),
      },
      {
        id: 'rubric-evaluation',
        label: '기능 · 사회 · 윤리 관점 루브릭 자기점검',
        description:
          '개발한 소프트웨어의 가치를 기능적·사회적·윤리적 관점에서 점검하고 개선안을 정리합니다.',
        tier: 'extended',
        defaultParams: { focus: 'balanced' },
        missions: getMissionsForPreset(
          'project-canvas-lab',
          'rubric-evaluation',
        ),
      },
    ],
    load: () => import('./project-canvas-lab'),
  },
  // =========================================================================
  // M5: 컴퓨터 시스템 일반
  // =========================================================================
  {
    id: 'number-logic-lab',
    title: '진법·이진 연산·논리 회로 랩',
    shortTitle: '진법·논리 회로 랩',
    summary:
      '진법 변환과 이진 사칙연산을 단계별로 살펴보고, 논리식을 간략화하기 전후의 진리표와 게이트 수를 비교합니다.',
    category: 'system',
    status: 'ready',
    milestone: 'M5',
    subjectIds: ['computer-systems'],
    unitIds: ['6-1', '6-2'],
    presets: [
      {
        id: 'base-arithmetic',
        label: '진법 변환과 이진 사칙연산',
        description:
          '같은 수를 2·8·10·16진수로 나타내고, 이진 연산에서 자리올림과 오버플로가 언제 생기는지 확인합니다.',
        tier: 'core',
        defaultParams: { value: '45', fromBase: 10, bits: 8 },
        missions: getMissionsForPreset('number-logic-lab', 'base-arithmetic'),
      },
      {
        id: 'logic-circuit',
        label: '논리식 간략화와 게이트 회로',
        description:
          '카르노 맵에서 이웃한 칸을 묶어 논리식을 간략화하고, 입력에 따라 회로의 출력이 어떻게 달라지는지 살펴봅니다.',
        tier: 'core',
        defaultParams: { variables: 3, minterms: [1, 3, 5, 7] },
        missions: getMissionsForPreset('number-logic-lab', 'logic-circuit'),
      },
    ],
    load: () => import('./number-logic-lab'),
  },
  {
    id: 'os-resource-lab',
    title: '운영체제 자원 관리 랩',
    shortTitle: '자원 관리 랩',
    summary:
      '운영체제가 작업을 처리하는 순서에 따라 CPU 대기 시간과 디스크 헤드의 이동 거리가 어떻게 달라지는지 비교합니다.',
    category: 'system',
    status: 'ready',
    milestone: 'M5',
    subjectIds: ['computer-systems'],
    unitIds: ['6-3'],
    presets: [
      {
        id: 'cpu-scheduling',
        label: 'CPU 스케줄링',
        description:
          'FCFS, SJF, 우선순위, 라운드 로빈의 실행 순서를 간트 차트에서 확인하고 평균 대기 시간과 평균 반환 시간을 비교합니다.',
        tier: 'core',
        defaultParams: { algorithm: 'FCFS', quantum: 4, workload: 'classic' },
        missions: getMissionsForPreset('os-resource-lab', 'cpu-scheduling'),
      },
      {
        id: 'disk-scheduling',
        label: '디스크 스케줄링',
        description:
          '같은 요청을 FCFS, SSTF, SCAN, C-SCAN으로 처리할 때 디스크 헤드가 지나가는 경로와 총 이동 거리를 비교합니다.',
        tier: 'core',
        defaultParams: { algorithm: 'FCFS', head: 53, direction: 'up', workload: 'classic' },
        missions: getMissionsForPreset('os-resource-lab', 'disk-scheduling'),
      },
      {
        id: 'deadlock',
        label: '교착 상태와 자원 할당 그래프',
        description:
          '자원 할당 그래프에서 순환을 찾고, 프로세스를 하나 종료하면 교착 상태가 풀리는지 확인합니다.',
        tier: 'extended',
        defaultParams: { scenario: 'classic-cycle' },
        missions: getMissionsForPreset('os-resource-lab', 'deadlock'),
      },
      {
        id: 'memory-placement',
        label: '메모리 배치 전략과 단편화',
        description:
          '가변 분할과 고정 분할에서 최초·최적·최악 적합으로 같은 요청을 처리하고, 남은 공간과 실패한 요청을 비교합니다.',
        tier: 'extended',
        defaultParams: { strategy: 'first', mode: 'variable', workload: 'classic' },
        missions: getMissionsForPreset('os-resource-lab', 'memory-placement'),
      },
      {
        id: 'page-replacement',
        label: '페이지 교체 알고리즘',
        description:
          '같은 참조열을 FIFO, LRU, OPT로 실행하고 프레임 수에 따라 페이지 부재 횟수가 어떻게 달라지는지 비교합니다.',
        tier: 'extended',
        defaultParams: { algorithm: 'FIFO', frames: 3, workload: 'classic' },
        missions: getMissionsForPreset('os-resource-lab', 'page-replacement'),
      },
    ],
    load: () => import('./os-resource-lab'),
  },
  {
    id: 'linux-terminal-lab',
    title: '가상 리눅스 터미널 랩',
    shortTitle: '리눅스 터미널 랩',
    summary:
      '가상 터미널에서 리눅스 명령어를 입력하고 파일의 위치와 소유자, 접근 권한이 어떻게 바뀌는지 확인합니다.',
    category: 'system',
    status: 'ready',
    milestone: 'M5',
    subjectIds: ['computer-systems'],
    unitIds: ['6-4'],
    presets: [
      {
        id: 'file-basics',
        label: '로그인과 파일·디렉터리 기본 명령',
        description:
          '로그인한 뒤 현재 경로를 확인하고 파일을 복사하거나 옮기고 삭제하면서 디렉터리 트리의 변화를 살펴봅니다.',
        tier: 'core',
        defaultParams: { scenarioId: 'file-basics' },
        missions: getMissionsForPreset('linux-terminal-lab', 'file-basics'),
      },
      {
        id: 'users-permissions',
        label: '사용자·그룹과 파일 권한',
        description:
          '사용자와 그룹을 만들고 파일의 소유자와 권한을 바꾼 뒤 누가 파일을 읽고 쓸 수 있는지 확인합니다.',
        tier: 'core',
        defaultParams: { scenarioId: 'users-permissions' },
        missions: getMissionsForPreset('linux-terminal-lab', 'users-permissions'),
      },
      {
        id: 'admin-tasks',
        label: '압축·검색·설치와 시스템 종료',
        description:
          '가상 터미널에서 파일을 묶고 압축하거나 검색하고, 관리자 권한으로 프로그램을 설치하고 시스템을 종료합니다.',
        tier: 'extended',
        defaultParams: { scenarioId: 'admin-tasks' },
        missions: getMissionsForPreset('linux-terminal-lab', 'admin-tasks'),
      },
    ],
    load: () => import('./linux-terminal-lab'),
  },
]);

const labByIdMap = new Map<string, LabModuleMeta>(
  LAB_REGISTRY.map((lab) => [lab.id, lab]),
);

export function getLabById(id: string): LabModuleMeta | undefined {
  return labByIdMap.get(id);
}

export function getLabsByUnit(unitId: string): LabModuleMeta[] {
  return LAB_REGISTRY.filter((lab) => lab.unitIds.includes(unitId));
}

export function getLabsBySubject(subjectId: SubjectId): LabModuleMeta[] {
  return LAB_REGISTRY.filter((lab) => lab.subjectIds.includes(subjectId));
}

export function getReadyLabs(): LabModuleMeta[] {
  return LAB_REGISTRY.filter((lab) => lab.status === 'ready');
}

export function getPlannedLabs(): LabModuleMeta[] {
  return LAB_REGISTRY.filter((lab) => lab.status === 'planned');
}
