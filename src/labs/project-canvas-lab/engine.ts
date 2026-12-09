export const LAB_ID = 'project-canvas-lab';
export const LAB_TITLE = '프로젝트 설계 · SDGs · 스타트업 평가 캔버스';

export type ProjectCanvasPresetId = 'project-sdgs-mvp' | 'rubric-evaluation';

export const PRESET_LABELS: Record<ProjectCanvasPresetId, string> = {
  'project-sdgs-mvp': '문제 정의 · SDGs · 스타트업 MVP 캔버스',
  'rubric-evaluation': '기능 · 사회 · 윤리 관점 루브릭 자기점검',
};

export const LOCAL_STORAGE_NOTICE =
  '브라우저 로컬 자동 저장 · 외부 서버 전송 없음';

export const MAX_SELECTED_SDGS = 3;
export const MAX_DRAFT_TEXT_LENGTH = 1800;
export const MAX_TITLE_LENGTH = 160;

// ============================================================================
// Preset 1: Project Design · SDGs · Startup MVP Canvas
// ============================================================================

export type ProjectTemplateId =
  | 'sdgs-ai'
  | 'data-inquiry'
  | 'startup-mvp'
  | 'cs-research';

export const PROJECT_TEMPLATE_IDS: readonly ProjectTemplateId[] = [
  'sdgs-ai',
  'data-inquiry',
  'startup-mvp',
  'cs-research',
];

export const PROJECT_DRAFT_KEYS: Record<ProjectTemplateId, string> = {
  'sdgs-ai': 'project-canvas-sdgs-ai',
  'data-inquiry': 'project-canvas-data-inquiry',
  'startup-mvp': 'project-canvas-startup-mvp',
  'cs-research': 'project-canvas-cs-research',
};

export interface ProjectSdgsMvpParams {
  template: ProjectTemplateId;
}

export const DEFAULT_PROJECT_PARAMS: ProjectSdgsMvpParams = {
  template: 'sdgs-ai',
};

export interface SdgGoalMeta {
  id: number;
  title: string;
}

export const UN_SDGS: readonly SdgGoalMeta[] = [
  { id: 1, title: '빈곤 종식' },
  { id: 2, title: '기아 종식' },
  { id: 3, title: '건강과 웰빙' },
  { id: 4, title: '양질의 교육' },
  { id: 5, title: '성평등' },
  { id: 6, title: '깨끗한 물과 위생' },
  { id: 7, title: '모두를 위한 깨끗한 에너지' },
  { id: 8, title: '양질의 일자리와 경제성장' },
  { id: 9, title: '산업, 혁신과 사회기반시설' },
  { id: 10, title: '불평등 감소' },
  { id: 11, title: '지속가능한 도시와 공동체' },
  { id: 12, title: '지속가능한 소비와 생산' },
  { id: 13, title: '기후변화 대응' },
  { id: 14, title: '해양 생태계 보전' },
  { id: 15, title: '육상 생태계 보전' },
  { id: 16, title: '평화, 정의와 제도' },
  { id: 17, title: '글로벌 파트너십' },
];

export type SuitabilityKey = 'data' | 'tech' | 'ethics' | 'social';
export type SuitabilityStatus = 'unset' | 'met' | 'needs-work';

export interface SuitabilityCriterion {
  key: SuitabilityKey;
  label: string;
  question: string;
}

export const SUITABILITY_CRITERIA: readonly SuitabilityCriterion[] = [
  {
    key: 'data',
    label: '데이터 확보 가능성',
    question:
      '학교·공공 데이터나 직접 수집 가능한 범위에서 충분한 표본과 품질을 확보할 수 있는가?',
  },
  {
    key: 'tech',
    label: '기술적 구현 타당성',
    question:
      '현재 역량과 주어진 기간 안에 최소 기능 제품(MVP) 수준으로 구현·검증할 수 있는가?',
  },
  {
    key: 'ethics',
    label: '윤리·개인정보 안전성',
    question:
      '개인정보 침해, 저작권 위반, 데이터 편향이나 오남용 위험을 예방할 방안이 있는가?',
  },
  {
    key: 'social',
    label: '사회적 가치·공공성',
    question:
      '실제 사용자나 학교·지역사회의 문제를 해결하고 지속가능발전목표(SDGs)에 기여하는가?',
  },
];

export interface ProjectDraft {
  sdgs: number[];
  title: string;
  problem: string;
  targetUsers: string;
  suitability: Record<SuitabilityKey, SuitabilityStatus>;
  painPoint: string;
  valueProposition: string;
  dataInput: string;
  algorithmIdea: string;
  validationPlan: string;
  mvpMustHave: string;
  mvpLater: string;
  scheduleRoles: string;
}

export type ProjectTextFieldKey =
  | 'title'
  | 'problem'
  | 'targetUsers'
  | 'painPoint'
  | 'valueProposition'
  | 'dataInput'
  | 'algorithmIdea'
  | 'validationPlan'
  | 'mvpMustHave'
  | 'mvpLater'
  | 'scheduleRoles';

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  label: string;
  shortLabel: string;
  subjectUnit: string;
  description: string;
  placeholders: Record<ProjectTextFieldKey, string>;
  example: ProjectDraft;
}

export const PROJECT_TEMPLATES: readonly ProjectTemplateMeta[] = [
  {
    id: 'sdgs-ai',
    label: '인공지능 기초 · SDGs AI 프로젝트',
    shortLabel: 'SDGs AI 프로젝트',
    subjectUnit: '인공지능 기초 · 2-4단원',
    description:
      '지속가능발전목표(SDGs)와 연계한 사회 문제를 정의하고 인공지능 문제 해결 과정으로 핵심 MVP를 설계합니다.',
    placeholders: {
      title: '예: 급식 잔반 이미지 분류 기반 잔반 저감 AI 도우미',
      problem: '학교나 지역사회에서 AI로 완화할 수 있는 구체적인 문제 상황을 작성하세요.',
      targetUsers: '예: 우리 학교 학생, 영양 교사, 급식 운영 위원회',
      painPoint: '사용자가 현재 겪는 가장 큰 불편과 기존 방식의 한계를 적으세요.',
      valueProposition: '우리 AI 프로젝트가 사용자에게 제공하는 핵심 변화를 정리하세요.',
      dataInput: '예: 식판 잔반량 3단계(적음/보통/많음) 이미지 300장, 메뉴명 태그',
      algorithmIdea: '예: 이미지 전이학습(CNN) 분류 모델 + 메뉴별 잔반 추이 집계',
      validationPlan: '예: 훈련/검증 8:2 분할, 혼동 행렬로 정확도·재현율 검증',
      mvpMustHave: '1차 구현에서 반드시 동작해야 하는 핵심 기능을 2~3가지로 좁혀 적으세요.',
      mvpLater: '시간이 남거나 2차 버전에서 확장할 부가 기능을 분리해 적으세요.',
      scheduleRoles: '예: 1주차 문제·데이터 수집 / 2주차 모델 학습 / 3주차 프로토타입 검증',
    },
    example: {
      sdgs: [2, 12, 13],
      title: '급식 잔반 이미지 분류 기반 잔반 저감 AI 도우미',
      problem:
        '매주 특정 반찬이 나오는 날 교내 급식실 잔반량이 평균 대비 1.8배 급증하지만, 메뉴별 잔반 원인을 수기로 기록하기 어려워 식단 조정에 반영되지 못하고 있다.',
      targetUsers: '교내 재학생(급식 이용자), 영양 교사 및 급식 모니터링 동아리',
      suitability: {
        data: 'met',
        tech: 'met',
        ethics: 'met',
        social: 'met',
      },
      painPoint:
        '학생은 자신에게 적정한 배식량을 감으로만 판단하고, 영양 교사는 잔반이 많이 남은 반찬의 정량 통계를 빠르게 확인하기 어렵다.',
      valueProposition:
        '퇴식구 식판 사진을 3단계(적음·보통·많음)로 자동 분류해 메뉴별 잔반 통계를 제공하고, 학생에게 적정 배식량 안내를 제시해 음식물 쓰레기와 탄소 배출을 줄인다.',
      dataInput:
        '얼굴·이름표가 제외된 식판 상단 촬영 이미지 360장(단계별 120장 균형 수집), 날짜·메뉴명 메타데이터',
      algorithmIdea:
        '경량 이미지 분류(CNN) 모델로 잔반 3단계를 예측하고, 주간 메뉴별 잔반 지수를 산출해 대시보드 표로 요약한다.',
      validationPlan:
        '훈련 80% / 테스트 20% 층화 분할 후 혼동 행렬(정확도·매크로 F1)을 측정하고, 조명 변화 조건에서 오분류 사례를 점검한다.',
      mvpMustHave:
        '- 식판 이미지 업로드 시 잔반 3단계 분류 결과 표시\n- 일별·메뉴별 잔반 비율 간단 집계표 출력\n- 개인 식별 정보 제외 촬영 가이드 안내',
      mvpLater:
        '- 교내 식단표 API 자동 연동 및 다음 주 잔반량 예측\n- 학급별 친환경 챌린지 배지 기능\n- 반찬 칸별 세부 분할 인식',
      scheduleRoles:
        '1주차: 급식실 현장 관찰 및 비식별 사진 수집(팀원 A·B)\n2주차: 라벨링·전처리 및 분류 모델 학습·검증(팀원 B·C)\n3주차: MVP 웹 화면 구현 및 영양 교사 인터뷰 피드백 반영(전원)',
    },
  },
  {
    id: 'data-inquiry',
    label: '데이터 과학 · 데이터 탐구 프로젝트',
    shortLabel: '데이터 탐구 프로젝트',
    subjectUnit: '데이터 과학 · 3-4단원',
    description:
      '공공·생활 데이터를 수집·전처리·시각화하여 근거 기반 인사이트와 실행 가능한 제안 모델을 설계합니다.',
    placeholders: {
      title: '예: 학교 주변 미세먼지·통학 시간대 보행 안전 데이터 탐구',
      problem: '데이터로 사실 관계를 확인하고 해결 방향을 찾고 싶은 문제를 적으세요.',
      targetUsers: '예: 등하교 학생, 학부모, 학교 안전 담당 교사',
      painPoint: '현재 의사결정에서 부족한 데이터 근거와 혼란 지점을 정리하세요.',
      valueProposition: '데이터 분석 결과가 사용자에게 줄 명확한 판단 근거를 적으세요.',
      dataInput: '예: 기상청 미세먼지 CSV, 학교 주변 횡단보도·신호등 위치 공공 데이터',
      algorithmIdea: '예: 결측치·IQR 이상치 전처리, 시간대별 상관·회귀 분석 및 구간 위험도 지수화',
      validationPlan: '예: 하위 집단 교차 확인(심슨의 역설 점검), 현장 실측값과 오차 비교',
      mvpMustHave: '핵심 분석 노트북/대시보드와 최소 2개의 신뢰할 수 있는 시각화 지표를 적으세요.',
      mvpLater: '실시간 경보 알림, 타 학교 확대 비교 등 추후 확장 아이디어를 적으세요.',
      scheduleRoles: '예: 1주차 데이터 확보·정제 / 2주차 탐색적 분석·모델링 / 3주차 시각화 보고서',
    },
    example: {
      sdgs: [3, 11, 13],
      title: '통학 시간대 미세먼지·보행 혼잡도 분석 및 안전 등교 경로 제안',
      problem:
        '오전 7시 40분~8시 20분 사이 정문 앞 대로변은 차량 정체로 미세먼지와 보행 혼잡이 동시에 높지만, 학생들은 최단 거리만 보고 대로변으로 집중 이동한다.',
      targetUsers: '도보 통학 학생, 보건·안전 담당 교사, 학부모',
      suitability: {
        data: 'met',
        tech: 'met',
        ethics: 'needs-work',
        social: 'met',
      },
      painPoint:
        '거리 정보만 제공하는 일반 지도에서는 시간대별 대기질·보행 혼잡·그늘 구간을 함께 비교하기 어렵다.',
      valueProposition:
        '공공 대기질 데이터와 2주간 시간대별 통행량 실측 데이터를 통합해 거리 손실 2분 이내의 저혼잡·저노출 우회 경로를 근거 차트와 함께 제시한다.',
      dataInput:
        '에어코리아 시간별 PM2.5 공공 CSV(최근 90일), 통학로 5개 구간별 10분 단위 보행자·차량 카운트(개인 영상 미저장, 수치만 기록)',
      algorithmIdea:
        '결측치 중앙값 대체와 IQR 이상치 점검 후 구간별 혼잡도·대기질 정규화 지수를 합산하고, 시간대·요일별 회귀 추세를 분석한다.',
      validationPlan:
        '요일·날씨 하위 집단별 분리 분석으로 심슨의 역설 여부를 점검하고, 3일 추가 실측값과 예측 혼잡도 MAE를 비교한다.',
      mvpMustHave:
        '- 정제된 공공·실측 통합 데이터셋 및 전처리 로그\n- 시간대별 5개 구간 혼잡·PM2.5 비교 차트(Y축 0 기준 준수)\n- 조건별 추천 통학로 비교표(소요 시간 vs 안전 지수)',
      mvpLater:
        '- 실시간 대기질 수치 자동 반영 웹 지도\n- 우천·폭염 계절별 가중치 자동 전환\n- 인근 중학교 공동 통학로 데이터 확장',
      scheduleRoles:
        '1주차: 공공 CSV 수집 및 비식별 수동 카운트 프로토콜 확정(전원)\n2주차: 결측·이상치 전처리 및 상관·회귀 분석(팀원 A·B)\n3주차: 왜곡 없는 시각화 제작 및 학생회·안전부서 제안서 발표(팀원 C·전원)',
    },
  },
  {
    id: 'startup-mvp',
    label: '소프트웨어와 생활 · SW 스타트업 MVP',
    shortLabel: 'SW 스타트업 MVP',
    subjectUnit: '소프트웨어와 생활 · 4-5단원',
    description:
      '사용자 인터뷰와 요구 분석을 바탕으로 핵심 가치만 담은 소프트웨어 스타트업 MVP와 검증 계획을 수립합니다.',
    placeholders: {
      title: '예: 교내 분실물 사진 태그·빠른 매칭 웹 서비스',
      problem: '일상에서 반복적으로 발생하지만 기존 도구가 해결하지 못하는 문제를 적으세요.',
      targetUsers: '예: 물건을 자주 잃어버리는 학생, 교내 분실물 보관함 담당 학생회',
      painPoint: '사용자 인터뷰에서 확인된 핵심 불편(Pain Point)을 구체적으로 적으세요.',
      valueProposition: '사용자가 기존 방식 대신 이 MVP를 써야 하는 한 문장 핵심 가치를 적으세요.',
      dataInput: '예: 분실물 품목 분류, 습득 장소·날짜, 특징 태그(색상·브랜드)',
      algorithmIdea: '예: 품목·색상·장소 다중 필터 매칭 및 유사 키워드 추천 점수 계산',
      validationPlan: '예: 학생 15명 시범 사용 후 탐색 소요 시간 단축률 및 재사용 의향 설문',
      mvpMustHave: '초기 가설 검증에 꼭 필요한 최소 기능 2~3가지만 명확히 선별하세요.',
      mvpLater: '가입자 증가 이후 검토할 결제·알림·관리자 고도화 기능을 적으세요.',
      scheduleRoles: '예: 1주차 사용자 인터뷰 / 2주차 와이어프레임·MVP 개발 / 3주차 시범 운영',
    },
    example: {
      sdgs: [4, 11, 12],
      title: '교내 분실물 태그 매칭 웹 서비스 "찾아줌(ChajaZoom)"',
      problem:
        '학기마다 교내 분실물 보관함에 우산·충전기·교재 등 150건 이상이 쌓이지만, 품목 목록이 정리되지 않아 학생들이 찾지 못하고 학기말에 대량 폐기된다.',
      targetUsers: '교내 전체 학생, 학생회 분실물 관리부, 행정실 담당자',
      suitability: {
        data: 'met',
        tech: 'met',
        ethics: 'needs-work',
        social: 'met',
      },
      painPoint:
        '학생은 직접 보관함 상자를 뒤져야 하고, 학생회는 매번 문자 문의에 수동으로 답변하느라 관리 부담이 크다.',
      valueProposition:
        '습득 물품을 30초 안에 품목·색상·장소 태그로 등록하고, 분실 학생이 검색 3번 이내에 보관 여부와 수령 절차를 확인하도록 해 반환율을 높이고 불필요한 폐기를 줄인다.',
      dataInput:
        '품목 카테고리(8종), 습득 위치(교실/체육관/급식실 등), 대표 색상 태그, 보관 번호(개인 학번·연락처 비수집)',
      algorithmIdea:
        '품목·색상·날짜 구간 일치도에 가중치를 부여한 매칭 점수 정렬과, 본인 확인용 "비공개 특징 질문" 검증 절차를 제공한다.',
      validationPlan:
        '2주간 시범 운영에서 30건 이상 등록·검색 테스트를 수행해 평균 탐색 시간(기존 15분 → 목표 2분 이내)과 반환율 변화를 측정한다.',
      mvpMustHave:
        '- 습득물 빠른 등록 폼(품목·색상·장소·보관번호)\n- 태그·키워드 기반 분실물 검색 및 필터\n- 학생회 수령 완료 상태 변경(본인 확인 체크리스트 포함)',
      mvpLater:
        '- 분실 등록 시 유사 습득물 자동 알림\n- 사진 자동 품목 분류 기능\n- 학기말 미수령 물품 기부 연계 게시판',
      scheduleRoles:
        '1주차: 학생 20명·학생회 인터뷰 및 핵심 화면 와이어프레임(팀원 A)\n2주차: 등록·검색 MVP 프론트엔드 및 로컬 검증 구현(팀원 B·C)\n3주차: 교내 시범 테스트, 오수령 방지 절차 보완 및 피치 덱 정리(전원)',
    },
  },
  {
    id: 'cs-research',
    label: '정보과학 · 알고리즘·시스템 연구 프로젝트',
    shortLabel: '알고리즘·시스템 연구',
    subjectUnit: '정보과학 · 5-4단원',
    description:
      '현실 문제를 자료구조와 알고리즘으로 모델링하고 시간·공간 복잡도 및 실험 벤치마크를 설계합니다.',
    placeholders: {
      title: '예: 재난 대피 시 병목 현상을 줄이는 가중치 그래프 분산 경로 탐색',
      problem: '계산적 모델링과 알고리즘 최적화가 필요한 핵심 문제를 정의하세요.',
      targetUsers: '예: 학교 시설 안전 관리자, 대피 훈련 기획 담당자, 재난 시뮬레이션 연구자',
      painPoint: '단순 최단 경로 알고리즘만 적용했을 때 발생하는 병목·성능 한계를 적으세요.',
      valueProposition: '제안 알고리즘·자료구조가 기존 방법 대비 개선하는 정량 지표를 적으세요.',
      dataInput: '예: 층별 교실·복도·계단 노드/간선 그래프, 복도 폭(용량) 및 이동 시간 가중치',
      algorithmIdea: '예: 우선순위 큐 기반 다익스트라 변형 + 혼잡도 동적 가중치 갱신',
      validationPlan: '예: 가상 3층 학교 그래프(노드 40개)에서 기본 최단경로 vs 분산경로 대피 시간 비교',
      mvpMustHave: '그래프 모델, 기준선 알고리즘 vs 제안 알고리즘 비교 실험을 명확히 적으세요.',
      mvpLater: '3차원 시각화, 장애물 실시간 반영 등 후속 연구 과제를 적으세요.',
      scheduleRoles: '예: 1주차 그래프 모델링 / 2주차 알고리즘 구현·복잡도 분석 / 3주차 벤치마크 보고',
    },
    example: {
      sdgs: [9, 11, 16],
      title: '교내 재난 대피 병목 완화를 위한 동적 가중치 그래프 경로 탐색 연구',
      problem:
        '기존 최단 거리 중심 대피 안내는 전 학급을 중앙 계단 1곳으로 집중시켜 병목 정체를 일으키며, 전체 대피 완료 시간이 오히려 길어진다.',
      targetUsers: '학교 안전 담당 교사, 대피 훈련 참여 학생 및 교직원',
      suitability: {
        data: 'met',
        tech: 'met',
        ethics: 'met',
        social: 'met',
      },
      painPoint:
        '정적 최단 경로(거리 가중치만 반영)는 계단 폭과 동시 유입 인원(혼잡도)을 고려하지 않아 실제 대피 병목 구간을 예측하지 못한다.',
      valueProposition:
        '교실·복도·계단을 용량 제한 가중치 그래프로 모델링하고 혼잡 패널티를 동적 반영하는 탐색 알고리즘으로 전체 대피 완료 시간을 단축한다.',
      dataInput:
        '학교 본관 1~4층 도면 기반 인접 리스트 그래프(정점 42개, 간선 68개), 간선별 이동 거리(m)와 분당 통과 용량(명/분)',
      algorithmIdea:
        '이진 힙 우선순위 큐 기반 다익스트라 탐색을 확장해, 학급 배정마다 간선 통과 인원 비율에 따른 비선형 혼잡 비용을 갱신하는 O((V+E) log V) 반복 배정 기법을 적용한다.',
      validationPlan:
        '정적 최단경로(기준선)와 동적 혼잡 분산 알고리즘을 동일 인원(600명)·계단 1곳 차단 시나리오에서 비교해 최대 대피 시간, 병목 대기열, 연산 횟수를 측정한다.',
      mvpMustHave:
        '- 학교 4층 구조 인접 리스트 그래프 데이터 모델\n- 정적 다익스트라 vs 혼잡 가중치 분산 탐색 구현\n- 시나리오별 전체 대피 시간·병목 노드 비교표 및 시간 복잡도 분석',
      mvpLater:
        '- 화재 확산 시간에 따른 동적 간선 차단 시뮬레이션\n- 휠체어·거동 불편 학생 전용 안전 경로 제약 추가\n- 다중 건물 캠퍼스 규모 확장 벤치마크',
      scheduleRoles:
        '1주차: 비상 대피도 분석 및 그래프 정점·간선 용량 모델링(팀원 A)\n2주차: 기준선/제안 알고리즘 구현 및 Big-O 복잡도 증명(팀원 B)\n3주차: 계단 차단·인원 증가 실험 측정 및 연구 보고서 작성(팀원 C·전원)',
    },
  },
];

export function getProjectTemplateMeta(
  templateId: ProjectTemplateId,
): ProjectTemplateMeta {
  const found = PROJECT_TEMPLATES.find((item) => item.id === templateId);
  return found ?? PROJECT_TEMPLATES[0];
}

export function createEmptyProjectDraft(): ProjectDraft {
  return {
    sdgs: [],
    title: '',
    problem: '',
    targetUsers: '',
    suitability: {
      data: 'unset',
      tech: 'unset',
      ethics: 'unset',
      social: 'unset',
    },
    painPoint: '',
    valueProposition: '',
    dataInput: '',
    algorithmIdea: '',
    validationPlan: '',
    mvpMustHave: '',
    mvpLater: '',
    scheduleRoles: '',
  };
}

export function createExampleProjectDraft(
  templateId: ProjectTemplateId,
): ProjectDraft {
  const example = getProjectTemplateMeta(templateId).example;
  return {
    ...example,
    sdgs: [...example.sdgs],
    suitability: { ...example.suitability },
  };
}

export function sanitizeSdgSelection(raw: readonly number[]): number[] {
  const unique = new Set<number>();
  for (const id of raw) {
    if (Number.isInteger(id) && id >= 1 && id <= 17) {
      unique.add(id);
      if (unique.size >= MAX_SELECTED_SDGS) {
        break;
      }
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function toggleSdgSelection(
  current: readonly number[],
  sdgId: number,
): { next: number[]; limitReached: boolean } {
  const clean = sanitizeSdgSelection(current);
  if (!Number.isInteger(sdgId) || sdgId < 1 || sdgId > 17) {
    return { next: clean, limitReached: false };
  }
  if (clean.includes(sdgId)) {
    return {
      next: clean.filter((id) => id !== sdgId),
      limitReached: false,
    };
  }
  if (clean.length >= MAX_SELECTED_SDGS) {
    return { next: clean, limitReached: true };
  }
  return {
    next: [...clean, sdgId].sort((a, b) => a - b),
    limitReached: false,
  };
}

export function isProjectDraftEmpty(draft: ProjectDraft): boolean {
  if (draft.sdgs.length > 0) {
    return false;
  }
  for (const criterion of SUITABILITY_CRITERIA) {
    if (draft.suitability[criterion.key] !== 'unset') {
      return false;
    }
  }
  const textFields: readonly string[] = [
    draft.title,
    draft.problem,
    draft.targetUsers,
    draft.painPoint,
    draft.valueProposition,
    draft.dataInput,
    draft.algorithmIdea,
    draft.validationPlan,
    draft.mvpMustHave,
    draft.mvpLater,
    draft.scheduleRoles,
  ];
  return textFields.every((val) => val.trim().length === 0);
}

export function parseProjectSdgsMvpParams(raw: unknown): ProjectSdgsMvpParams {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_PROJECT_PARAMS };
  }
  const source = raw as Record<string, unknown>;
  if (
    Object.hasOwn(source, 'template') &&
    typeof source.template === 'string' &&
    (PROJECT_TEMPLATE_IDS as readonly string[]).includes(source.template)
  ) {
    return { template: source.template as ProjectTemplateId };
  }
  return { ...DEFAULT_PROJECT_PARAMS };
}

export function toProjectParamsRecord(
  params: ProjectSdgsMvpParams,
): Record<string, unknown> {
  return { template: params.template };
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function parseSuitabilityStatus(raw: unknown): SuitabilityStatus {
  if (raw === 'met' || raw === 'needs-work') {
    return raw;
  }
  return 'unset';
}

export function serializeProjectDraft(
  draft: ProjectDraft,
): Record<string, string> {
  const sdgs = sanitizeSdgSelection(draft.sdgs);
  return {
    sdgs: sdgs.join(','),
    title: clampString(draft.title, MAX_TITLE_LENGTH),
    problem: clampString(draft.problem, MAX_DRAFT_TEXT_LENGTH),
    targetUsers: clampString(draft.targetUsers, MAX_DRAFT_TEXT_LENGTH),
    suit_data: draft.suitability.data,
    suit_tech: draft.suitability.tech,
    suit_ethics: draft.suitability.ethics,
    suit_social: draft.suitability.social,
    painPoint: clampString(draft.painPoint, MAX_DRAFT_TEXT_LENGTH),
    valueProposition: clampString(
      draft.valueProposition,
      MAX_DRAFT_TEXT_LENGTH,
    ),
    dataInput: clampString(draft.dataInput, MAX_DRAFT_TEXT_LENGTH),
    algorithmIdea: clampString(draft.algorithmIdea, MAX_DRAFT_TEXT_LENGTH),
    validationPlan: clampString(draft.validationPlan, MAX_DRAFT_TEXT_LENGTH),
    mvpMustHave: clampString(draft.mvpMustHave, MAX_DRAFT_TEXT_LENGTH),
    mvpLater: clampString(draft.mvpLater, MAX_DRAFT_TEXT_LENGTH),
    scheduleRoles: clampString(draft.scheduleRoles, MAX_DRAFT_TEXT_LENGTH),
  };
}

export function deserializeProjectDraft(
  raw: Record<string, string> | null | undefined,
): ProjectDraft {
  const empty = createEmptyProjectDraft();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return empty;
  }

  const readField = (key: string, maxLen = MAX_DRAFT_TEXT_LENGTH): string => {
    if (!Object.hasOwn(raw, key)) {
      return '';
    }
    return clampString(raw[key], maxLen);
  };

  const rawSdgs = readField('sdgs', 64);
  const parsedSdgNums = rawSdgs
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((num) => Number.isInteger(num));

  return {
    sdgs: sanitizeSdgSelection(parsedSdgNums),
    title: readField('title', MAX_TITLE_LENGTH),
    problem: readField('problem'),
    targetUsers: readField('targetUsers'),
    suitability: {
      data: parseSuitabilityStatus(
        Object.hasOwn(raw, 'suit_data') ? raw.suit_data : undefined,
      ),
      tech: parseSuitabilityStatus(
        Object.hasOwn(raw, 'suit_tech') ? raw.suit_tech : undefined,
      ),
      ethics: parseSuitabilityStatus(
        Object.hasOwn(raw, 'suit_ethics') ? raw.suit_ethics : undefined,
      ),
      social: parseSuitabilityStatus(
        Object.hasOwn(raw, 'suit_social') ? raw.suit_social : undefined,
      ),
    },
    painPoint: readField('painPoint'),
    valueProposition: readField('valueProposition'),
    dataInput: readField('dataInput'),
    algorithmIdea: readField('algorithmIdea'),
    validationPlan: readField('validationPlan'),
    mvpMustHave: readField('mvpMustHave'),
    mvpLater: readField('mvpLater'),
    scheduleRoles: readField('scheduleRoles'),
  };
}

export interface CanvasSectionProgress {
  id: string;
  label: string;
  filledCount: number;
  totalCount: number;
  completed: boolean;
}

export interface CanvasProgress {
  completedSections: number;
  totalSections: number;
  percentage: number;
  filledItems: number;
  totalItems: number;
  itemPercentage: number;
  suitabilityScore: number;
  suitabilityNeedsWork: number;
  suitabilityChecked: number;
  sdgCount: number;
  sections: CanvasSectionProgress[];
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

export function computeCanvasProgress(draft: ProjectDraft): CanvasProgress {
  const cleanSdgs = sanitizeSdgSelection(draft.sdgs);
  const suitabilityValues = SUITABILITY_CRITERIA.map(
    (item) => draft.suitability[item.key],
  );
  const suitabilityScore = suitabilityValues.filter(
    (status) => status === 'met',
  ).length;
  const suitabilityNeedsWork = suitabilityValues.filter(
    (status) => status === 'needs-work',
  ).length;
  const suitabilityChecked = suitabilityScore + suitabilityNeedsWork;

  const sectionSpecs: { id: string; label: string; checks: boolean[] }[] = [
    {
      id: 'problem-topic',
      label: '문제 발견 & 주제 도출',
      checks: [
        cleanSdgs.length > 0,
        hasText(draft.title),
        hasText(draft.problem),
        hasText(draft.targetUsers),
      ],
    },
    {
      id: 'suitability',
      label: '주제 적합성 자가 점검',
      checks: suitabilityValues.map((status) => status !== 'unset'),
    },
    {
      id: 'user-needs',
      label: '사용자 요구 분석',
      checks: [hasText(draft.painPoint), hasText(draft.valueProposition)],
    },
    {
      id: 'solution-design',
      label: 'AI / SW 문제 해결 과정 설계',
      checks: [
        hasText(draft.dataInput),
        hasText(draft.algorithmIdea),
        hasText(draft.validationPlan),
      ],
    },
    {
      id: 'mvp-scope',
      label: '최소 기능 제품 (MVP) 범위 분리',
      checks: [hasText(draft.mvpMustHave), hasText(draft.mvpLater)],
    },
    {
      id: 'schedule-roles',
      label: '수행 일정·역할 요약',
      checks: [hasText(draft.scheduleRoles)],
    },
  ];

  const sections: CanvasSectionProgress[] = sectionSpecs.map((spec) => {
    const filledCount = spec.checks.filter(Boolean).length;
    const totalCount = spec.checks.length;
    return {
      id: spec.id,
      label: spec.label,
      filledCount,
      totalCount,
      completed: filledCount === totalCount,
    };
  });

  const completedSections = sections.filter((s) => s.completed).length;
  const totalSections = sections.length;
  const filledItems = sections.reduce((acc, s) => acc + s.filledCount, 0);
  const totalItems = sections.reduce((acc, s) => acc + s.totalCount, 0);

  return {
    completedSections,
    totalSections,
    percentage:
      totalSections > 0
        ? Math.round((completedSections / totalSections) * 100)
        : 0,
    filledItems,
    totalItems,
    itemPercentage:
      totalItems > 0 ? Math.round((filledItems / totalItems) * 100) : 0,
    suitabilityScore,
    suitabilityNeedsWork,
    suitabilityChecked,
    sdgCount: cleanSdgs.length,
    sections,
  };
}

export function formatSdgLabel(sdgId: number): string {
  const goal = UN_SDGS.find((item) => item.id === sdgId);
  return goal ? `SDG ${goal.id}. ${goal.title}` : `SDG ${sdgId}`;
}

function formatSuitabilityText(status: SuitabilityStatus): string {
  if (status === 'met') {
    return '충족';
  }
  if (status === 'needs-work') {
    return '보완 필요';
  }
  return '미점검';
}

export function buildProjectMarkdown(
  templateId: ProjectTemplateId,
  draft: ProjectDraft,
): string {
  const meta = getProjectTemplateMeta(templateId);
  const progress = computeCanvasProgress(draft);
  const cleanSdgs = sanitizeSdgSelection(draft.sdgs);
  const sdgText =
    cleanSdgs.length > 0
      ? cleanSdgs.map((id) => formatSdgLabel(id)).join(', ')
      : '(선택된 SDGs 없음)';
  const fallback = (value: string) =>
    value.trim().length > 0 ? value.trim() : '(미입력)';

  const lines: string[] = [
    `# [프로젝트 설계 캔버스] ${draft.title.trim() || '제목 미입력'}`,
    '',
    `- **템플릿**: ${meta.label} (${meta.subjectUnit})`,
    `- **연계 SDGs (${cleanSdgs.length}/${MAX_SELECTED_SDGS})**: ${sdgText}`,
    `- **작성 완료도**: ${progress.completedSections}/${progress.totalSections}단계 (${progress.percentage}%) · 세부 ${progress.filledItems}/${progress.totalItems}항목`,
    `- **주제 적합성 점수**: ${progress.suitabilityScore}/4점 (충족 ${progress.suitabilityScore} · 보완 필요 ${progress.suitabilityNeedsWork})`,
    '',
    '## 1. 문제 발견 & 주제 도출',
    `- **프로젝트 제목**: ${fallback(draft.title)}`,
    `- **발견한 문제 상황**: ${fallback(draft.problem)}`,
    `- **목표 대상(사용자)**: ${fallback(draft.targetUsers)}`,
    '',
    '## 2. 주제 적합성 4요소 자가 점검',
    ...SUITABILITY_CRITERIA.map(
      (criterion) =>
        `- **${criterion.label}**: ${formatSuitabilityText(draft.suitability[criterion.key])}`,
    ),
    '',
    '## 3. 사용자 요구 분석',
    `- **핵심 불편 사항 (Pain Point)**: ${fallback(draft.painPoint)}`,
    `- **핵심 가치 제안 (Value Proposition)**: ${fallback(draft.valueProposition)}`,
    '',
    '## 4. AI / SW 문제 해결 과정 설계',
    `- **데이터·입력 설계**: ${fallback(draft.dataInput)}`,
    `- **핵심 알고리즘·모델 아이디어**: ${fallback(draft.algorithmIdea)}`,
    `- **검증 방법**: ${fallback(draft.validationPlan)}`,
    '',
    '## 5. 최소 기능 제품 (MVP) 범위 분리',
    '### 꼭 구현할 핵심 기능 (Must-Have MVP)',
    fallback(draft.mvpMustHave),
    '',
    '### 추후 확장 기능 (Later / v2)',
    fallback(draft.mvpLater),
    '',
    '## 6. 수행 일정·역할 요약',
    fallback(draft.scheduleRoles),
  ];

  return lines.join('\n');
}

// ============================================================================
// Preset 2: Functional · Social · Ethical Rubric Evaluation
// ============================================================================

export type RubricFocusId = 'balanced' | 'functional' | 'social' | 'ethical';

export const RUBRIC_FOCUS_IDS: readonly RubricFocusId[] = [
  'balanced',
  'functional',
  'social',
  'ethical',
];

export const RUBRIC_DRAFT_KEY = 'project-rubric-eval';

export interface RubricEvaluationParams {
  focus: RubricFocusId;
}

export const DEFAULT_RUBRIC_PARAMS: RubricEvaluationParams = {
  focus: 'balanced',
};

export type RubricPerspectiveId = 'functional' | 'social' | 'ethical';

export const RUBRIC_PERSPECTIVE_IDS: readonly RubricPerspectiveId[] = [
  'functional',
  'social',
  'ethical',
];

export type RubricScoreValue = 0 | 1 | 2 | 3 | 4;

export interface RubricFocusMeta {
  id: RubricFocusId;
  label: string;
  ratioText: string;
  description: string;
  weights: Record<RubricPerspectiveId, number>;
}

export const RUBRIC_FOCUS_OPTIONS: readonly RubricFocusMeta[] = [
  {
    id: 'balanced',
    label: '균형 평가',
    ratioText: '기능 33% · 사회 33% · 윤리 34%',
    description:
      '기능적·사회적·윤리적 세 관점을 고르게 반영해 종합 완성도를 점검합니다.',
    weights: { functional: 0.33, social: 0.33, ethical: 0.34 },
  },
  {
    id: 'functional',
    label: '기능적 강조',
    ratioText: '기능 50% · 사회 25% · 윤리 25%',
    description:
      '알고리즘 정확성, 사용성, 예외 처리 등 기술 구현 완성도에 높은 비중을 둡니다.',
    weights: { functional: 0.5, social: 0.25, ethical: 0.25 },
  },
  {
    id: 'social',
    label: '사회적 강조',
    ratioText: '기능 25% · 사회 50% · 윤리 25%',
    description:
      '실제 사회 문제 해결 기여도와 SDGs 공공성, 확산 가능성을 중점 평가합니다.',
    weights: { functional: 0.25, social: 0.5, ethical: 0.25 },
  },
  {
    id: 'ethical',
    label: '윤리적 강조',
    ratioText: '기능 25% · 사회 25% · 윤리 50%',
    description:
      '데이터 편향 점검, 개인정보 보호, 투명성과 책임성 확보를 최우선으로 검증합니다.',
    weights: { functional: 0.25, social: 0.25, ethical: 0.5 },
  },
];

export function getRubricFocusMeta(focusId: RubricFocusId): RubricFocusMeta {
  const found = RUBRIC_FOCUS_OPTIONS.find((item) => item.id === focusId);
  return found ?? RUBRIC_FOCUS_OPTIONS[0];
}

export interface RubricPerspectiveMeta {
  id: RubricPerspectiveId;
  label: string;
  shortLabel: string;
  description: string;
  notePlaceholder: string;
}

export const RUBRIC_PERSPECTIVES: readonly RubricPerspectiveMeta[] = [
  {
    id: 'functional',
    label: '기능적 관점',
    shortLabel: '기능적',
    description: '정확성, 사용성·접근성, 효율성·안정성, 테스트·예외 처리 점검',
    notePlaceholder:
      '예: 핵심 기능 동작 결과, 시범 사용자 피드백, 추가로 테스트해야 할 경계 조건을 기록하세요.',
  },
  {
    id: 'social',
    label: '사회적 관점',
    shortLabel: '사회적',
    description: '문제 해결 기여도, SDGs·공공성, 확산·지속 가능성, 포용성 점검',
    notePlaceholder:
      '예: 학교·지역사회에 미치는 긍정적 변화와 소외 계층·이해관계자 배려 방안을 기록하세요.',
  },
  {
    id: 'ethical',
    label: '윤리적 관점',
    shortLabel: '윤리적',
    description: '데이터 편향 점검, 개인정보 보호, 투명성·설명 가능성, 책임성 점검',
    notePlaceholder:
      '예: 수집 데이터 편향 검증 결과, 비식별 처리 여부, 오남용 예방 안내 문구를 기록하세요.',
  },
];

export type RubricCriterionId =
  | 'func_accuracy'
  | 'func_usability'
  | 'func_efficiency'
  | 'func_testing'
  | 'soc_impact'
  | 'soc_sdgs'
  | 'soc_sustainability'
  | 'soc_inclusion'
  | 'eth_bias'
  | 'eth_privacy'
  | 'eth_transparency'
  | 'eth_accountability';

export interface RubricCriterionMeta {
  id: RubricCriterionId;
  perspective: RubricPerspectiveId;
  title: string;
  question: string;
  actionTip: string;
}

export const RUBRIC_CRITERIA: readonly RubricCriterionMeta[] = [
  // 기능적 관점 (4)
  {
    id: 'func_accuracy',
    perspective: 'functional',
    title: '정확성·완성도',
    question:
      '설계한 핵심 요구사항이 의도한 입력과 출력 조건에 맞게 정확히 동작하는가?',
    actionTip:
      '핵심 시나리오별 기대 결과 표를 만들고 오차가 발생하는 입력 사례부터 우선 수정하세요.',
  },
  {
    id: 'func_usability',
    perspective: 'functional',
    title: '사용성·접근성',
    question:
      '목표 사용자가 별도 설명 없이도 화면 흐름을 이해하고 쉽게 조작할 수 있는가?',
    actionTip:
      '친구 3명 이상에게 안내 없이 사용하게 한 뒤 막히는 버튼·문구·글자 크기를 개선하세요.',
  },
  {
    id: 'func_efficiency',
    perspective: 'functional',
    title: '효율성·안정성',
    question:
      '불필요한 지연, 화면 깨짐, 반복 오류 없이 안정적으로 실행되는가?',
    actionTip:
      '불필요한 중복 연산이나 큰 리소스를 줄이고 모바일·저사양 기기에서도 반응 속도를 점검하세요.',
  },
  {
    id: 'func_testing',
    perspective: 'functional',
    title: '테스트·예외 처리',
    question:
      '빈 입력, 범위 초과, 잘못된 형식 등 예외 상황에서도 안전하게 안내하고 복구하는가?',
    actionTip:
      '빈 값·최댓값·잘못된 형식 체크리스트를 만들어 최소 5개 이상의 예외 테스트 케이스를 검증하세요.',
  },
  // 사회적 관점 (4)
  {
    id: 'soc_impact',
    perspective: 'social',
    title: '문제 해결 기여도',
    question:
      '실제 학교·일상·지역사회의 불편을 구체적이고 측정 가능한 수준으로 완화하는가?',
    actionTip:
      '적용 전후의 소요 시간·오류 감소 등 측정 가능한 효과 지표를 1가지 이상 정의하고 기록하세요.',
  },
  {
    id: 'soc_sdgs',
    perspective: 'social',
    title: 'SDGs·공공성',
    question:
      '지속가능발전목표(SDGs)와 공동체 공익 가치에 부합하며 특정 집단만의 이익에 치우치지 않는가?',
    actionTip:
      '선택한 SDGs 세부 목표와 우리 소프트웨어의 기능이 어떻게 직접 연결되는지 근거를 명시하세요.',
  },
  {
    id: 'soc_sustainability',
    perspective: 'social',
    title: '확산·지속 가능성',
    question:
      '수업 발표 이후에도 운영·유지보수하거나 다른 학급·학교로 확장할 수 있는 구조인가?',
    actionTip:
      '운영 매뉴얼, 데이터 갱신 주기, 유지 관리 담당 역할 등 지속 운영 방안을 한 페이지로 정리하세요.',
  },
  {
    id: 'soc_inclusion',
    perspective: 'social',
    title: '이해관계자 포용성',
    question:
      '디지털 취약계층, 다양한 연령·언어·기기 환경의 사용자도 소외되지 않도록 배려했는가?',
    actionTip:
      '고대비 텍스트, 쉬운 용어, 키보드 조작 또는 오프라인 대안 경로를 함께 제공해 포용성을 높이세요.',
  },
  // 윤리적 관점 (4)
  {
    id: 'eth_bias',
    perspective: 'ethical',
    title: '데이터 편향 점검',
    question:
      '수집·학습 데이터에 특정 집단이나 조건이 과소·과대표집된 편향이 없는지 점검했는가?',
    actionTip:
      '표본의 계층별 비율을 표로 확인하고 부족한 하위 집단 데이터를 보강하거나 한계를 명시하세요.',
  },
  {
    id: 'eth_privacy',
    perspective: 'ethical',
    title: '개인정보 보호·비식별',
    question:
      '불필요한 개인정보를 수집하지 않고, 필요한 경우 가명·마스킹·로컬 저장 등으로 보호하는가?',
    actionTip:
      '이름·학번·얼굴 사진 등 식별 가능 항목을 제거하고 저장 위치와 삭제 방법을 사용자에게 안내하세요.',
  },
  {
    id: 'eth_transparency',
    perspective: 'ethical',
    title: '투명성·설명 가능성',
    question:
      '결과가 도출된 기준, 데이터 출처, 모델의 오차 가능성과 한계를 사용자에게 투명하게 공개하는가?',
    actionTip:
      '결과 화면 옆에 판단 근거, 참고 출처, "AI·자동 분석 결과는 참고용" 안내 문구를 추가하세요.',
  },
  {
    id: 'eth_accountability',
    perspective: 'ethical',
    title: '책임성·오남용 방지',
    question:
      '오판이나 악용이 발생했을 때 피해를 줄이는 안전장치와 수정·신고 책임 주체가 분명한가?',
    actionTip:
      '오류 제보 절차와 사람이 최종 확인하는 검토 단계(Human-in-the-Loop)를 운영 규칙에 포함하세요.',
  },
];

export const RUBRIC_RATING_LEVELS: readonly {
  value: 1 | 2 | 3 | 4;
  label: string;
}[] = [
  { value: 1, label: '미흡' },
  { value: 2, label: '보통' },
  { value: 3, label: '우수' },
  { value: 4, label: '탁월' },
];

export type RubricScores = Record<RubricCriterionId, RubricScoreValue>;
export type RubricNotes = Record<RubricPerspectiveId, string>;

export interface RubricDraft {
  projectTitle: string;
  scores: RubricScores;
  notes: RubricNotes;
}

export function createEmptyRubricScores(): RubricScores {
  return {
    func_accuracy: 0,
    func_usability: 0,
    func_efficiency: 0,
    func_testing: 0,
    soc_impact: 0,
    soc_sdgs: 0,
    soc_sustainability: 0,
    soc_inclusion: 0,
    eth_bias: 0,
    eth_privacy: 0,
    eth_transparency: 0,
    eth_accountability: 0,
  };
}

export function createEmptyRubricNotes(): RubricNotes {
  return {
    functional: '',
    social: '',
    ethical: '',
  };
}

export function createEmptyRubricDraft(): RubricDraft {
  return {
    projectTitle: '',
    scores: createEmptyRubricScores(),
    notes: createEmptyRubricNotes(),
  };
}

export function createExampleRubricDraft(): RubricDraft {
  return {
    projectTitle: '급식 잔반 이미지 분류 기반 잔반 저감 AI 도우미',
    scores: {
      func_accuracy: 4,
      func_usability: 3,
      func_efficiency: 3,
      func_testing: 2,
      soc_impact: 4,
      soc_sdgs: 4,
      soc_sustainability: 3,
      soc_inclusion: 3,
      eth_bias: 2,
      eth_privacy: 4,
      eth_transparency: 3,
      eth_accountability: 2,
    },
    notes: {
      functional:
        '기본 조명에서 3단계 잔반 분류 정확도는 88%로 높았으나, 국물이 많은 메뉴나 흐린 사진에서 예외 처리 테스트가 부족해 경계 입력 검증을 보강해야 한다.',
      social:
        '영양 교사·학생회 인터뷰 결과 실제 식단 개선에 유용하다는 평가를 받았다. 학기 교체 후에도 동아리 인수인계 매뉴얼을 마련하면 지속 운영이 가능하다.',
      ethical:
        '얼굴·이름표 제외 촬영으로 개인정보는 잘 보호했으나, 채식·특별식 식판 표본이 적어 편향 점검이 필요하며 오분류 시 학생이 수동 수정할 수 있는 절차를 추가해야 한다.',
    },
  };
}

export function isRubricDraftEmpty(draft: RubricDraft): boolean {
  if (draft.projectTitle.trim().length > 0) {
    return false;
  }
  for (const criterion of RUBRIC_CRITERIA) {
    if (draft.scores[criterion.id] !== 0) {
      return false;
    }
  }
  for (const perspective of RUBRIC_PERSPECTIVE_IDS) {
    if (draft.notes[perspective].trim().length > 0) {
      return false;
    }
  }
  return true;
}

export function parseRubricEvaluationParams(
  raw: unknown,
): RubricEvaluationParams {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_RUBRIC_PARAMS };
  }
  const source = raw as Record<string, unknown>;
  if (
    Object.hasOwn(source, 'focus') &&
    typeof source.focus === 'string' &&
    (RUBRIC_FOCUS_IDS as readonly string[]).includes(source.focus)
  ) {
    return { focus: source.focus as RubricFocusId };
  }
  return { ...DEFAULT_RUBRIC_PARAMS };
}

export function toRubricParamsRecord(
  params: RubricEvaluationParams,
): Record<string, unknown> {
  return { focus: params.focus };
}

function parseRubricScoreValue(raw: unknown): RubricScoreValue {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 4) {
    return raw as RubricScoreValue;
  }
  if (typeof raw === 'string') {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 4) {
      return parsed as RubricScoreValue;
    }
  }
  return 0;
}

export function serializeRubricDraft(
  draft: RubricDraft,
): Record<string, string> {
  const record: Record<string, string> = {
    projectTitle: clampString(draft.projectTitle, MAX_TITLE_LENGTH),
    note_functional: clampString(draft.notes.functional, MAX_DRAFT_TEXT_LENGTH),
    note_social: clampString(draft.notes.social, MAX_DRAFT_TEXT_LENGTH),
    note_ethical: clampString(draft.notes.ethical, MAX_DRAFT_TEXT_LENGTH),
  };
  for (const criterion of RUBRIC_CRITERIA) {
    record[`score_${criterion.id}`] = String(
      parseRubricScoreValue(draft.scores[criterion.id]),
    );
  }
  return record;
}

export function deserializeRubricDraft(
  raw: Record<string, string> | null | undefined,
): RubricDraft {
  const empty = createEmptyRubricDraft();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return empty;
  }
  const scores = createEmptyRubricScores();
  for (const criterion of RUBRIC_CRITERIA) {
    const key = `score_${criterion.id}`;
    if (Object.hasOwn(raw, key)) {
      scores[criterion.id] = parseRubricScoreValue(raw[key]);
    }
  }
  const readNote = (key: string): string =>
    Object.hasOwn(raw, key) ? clampString(raw[key], MAX_DRAFT_TEXT_LENGTH) : '';

  return {
    projectTitle: Object.hasOwn(raw, 'projectTitle')
      ? clampString(raw.projectTitle, MAX_TITLE_LENGTH)
      : '',
    scores,
    notes: {
      functional: readNote('note_functional'),
      social: readNote('note_social'),
      ethical: readNote('note_ethical'),
    },
  };
}

export interface PerspectiveScoreSummary {
  id: RubricPerspectiveId;
  label: string;
  weight: number;
  weightPercent: number;
  average: number;
  ratedCount: number;
  totalCount: number;
}

export interface RubricSuggestion {
  criterionId: RubricCriterionId;
  perspectiveId: RubricPerspectiveId;
  perspectiveLabel: string;
  title: string;
  score: 1 | 2 | 3;
  priority: '긴급 보완' | '우선 개선' | '심화 권장';
  actionTip: string;
}

export interface RubricEvaluationResult {
  focus: RubricFocusId;
  focusLabel: string;
  perspectives: Record<RubricPerspectiveId, PerspectiveScoreSummary>;
  weightedScore: number;
  percentage: number;
  ratedCount: number;
  totalCriteria: number;
  gradeLabel: string;
  weakestPerspective: RubricPerspectiveId | null;
  suggestions: RubricSuggestion[];
}

export function evaluateRubric(
  scores: RubricScores,
  focus: RubricFocusId,
): RubricEvaluationResult {
  const focusMeta = getRubricFocusMeta(focus);
  const perspectiveMap = {} as Record<
    RubricPerspectiveId,
    PerspectiveScoreSummary
  >;

  let totalRated = 0;
  for (const perspectiveMeta of RUBRIC_PERSPECTIVES) {
    const items = RUBRIC_CRITERIA.filter(
      (criterion) => criterion.perspective === perspectiveMeta.id,
    );
    let sum = 0;
    let rated = 0;
    for (const item of items) {
      const value = parseRubricScoreValue(scores[item.id]);
      if (value > 0) {
        sum += value;
        rated += 1;
      }
    }
    totalRated += rated;
    const weight = focusMeta.weights[perspectiveMeta.id];
    perspectiveMap[perspectiveMeta.id] = {
      id: perspectiveMeta.id,
      label: perspectiveMeta.label,
      weight,
      weightPercent: Math.round(weight * 100),
      average: rated > 0 ? sum / rated : 0,
      ratedCount: rated,
      totalCount: items.length,
    };
  }

  const weightedScore =
    perspectiveMap.functional.average * focusMeta.weights.functional +
    perspectiveMap.social.average * focusMeta.weights.social +
    perspectiveMap.ethical.average * focusMeta.weights.ethical;

  const percentage = Math.round((weightedScore / 4) * 100);

  let gradeLabel = '미평가';
  if (totalRated > 0) {
    if (weightedScore >= 3.5) {
      gradeLabel = '탁월';
    } else if (weightedScore >= 2.75) {
      gradeLabel = '우수';
    } else if (weightedScore >= 2.0) {
      gradeLabel = '보통';
    } else {
      gradeLabel = '보완 필요';
    }
  }

  const ratedPerspectives = RUBRIC_PERSPECTIVE_IDS.map(
    (id) => perspectiveMap[id],
  ).filter((item) => item.ratedCount > 0);

  let weakestPerspective: RubricPerspectiveId | null = null;
  if (ratedPerspectives.length > 0) {
    const sorted = [...ratedPerspectives].sort((a, b) => {
      if (a.average !== b.average) {
        return a.average - b.average;
      }
      return b.weight - a.weight;
    });
    weakestPerspective = sorted[0].id;
  }

  // Build prioritized improvement suggestions from lowest-scoring rated criteria (< 4)
  const ratedLowCriteria = RUBRIC_CRITERIA.map((criterion, index) => ({
    criterion,
    index,
    score: parseRubricScoreValue(scores[criterion.id]),
    weight: focusMeta.weights[criterion.perspective],
  }))
    .filter((entry) => entry.score >= 1 && entry.score <= 3)
    .sort((a, b) => {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      if (b.weight !== a.weight) {
        return b.weight - a.weight;
      }
      return a.index - b.index;
    });

  const perspectiveLabelLookup: Record<RubricPerspectiveId, string> = {
    functional: '기능적 관점',
    social: '사회적 관점',
    ethical: '윤리적 관점',
  };

  const suggestions: RubricSuggestion[] = ratedLowCriteria
    .slice(0, 4)
    .map((entry) => {
      const score = entry.score as 1 | 2 | 3;
      const priority: RubricSuggestion['priority'] =
        score === 1 ? '긴급 보완' : score === 2 ? '우선 개선' : '심화 권장';
      return {
        criterionId: entry.criterion.id,
        perspectiveId: entry.criterion.perspective,
        perspectiveLabel: perspectiveLabelLookup[entry.criterion.perspective],
        title: entry.criterion.title,
        score,
        priority,
        actionTip: entry.criterion.actionTip,
      };
    });

  return {
    focus: focusMeta.id,
    focusLabel: focusMeta.label,
    perspectives: perspectiveMap,
    weightedScore,
    percentage,
    ratedCount: totalRated,
    totalCriteria: RUBRIC_CRITERIA.length,
    gradeLabel,
    weakestPerspective,
    suggestions,
  };
}

export interface RadarGeometry {
  axisAnglesRad: Record<RubricPerspectiveId, number>;
  gridPolygons: { level: number; pointsAttr: string }[];
  axisEndpoints: Record<RubricPerspectiveId, { x: number; y: number }>;
  dataVertices: Record<RubricPerspectiveId, { x: number; y: number }>;
  dataPolygonPoints: string;
}

export function computeRadarGeometry(
  averages: Record<RubricPerspectiveId, number>,
  cx: number,
  cy: number,
  maxRadius: number,
): RadarGeometry {
  const axisAnglesRad: Record<RubricPerspectiveId, number> = {
    functional: -Math.PI / 2,
    social: Math.PI / 6,
    ethical: (5 * Math.PI) / 6,
  };

  const pointAt = (angle: number, ratio: number) => {
    const safeRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    const x = cx + maxRadius * safeRatio * Math.cos(angle);
    const y = cy + maxRadius * safeRatio * Math.sin(angle);
    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    };
  };

  const gridPolygons = [1, 2, 3, 4].map((level) => {
    const ratio = level / 4;
    const pts = RUBRIC_PERSPECTIVE_IDS.map((id) =>
      pointAt(axisAnglesRad[id], ratio),
    );
    return {
      level,
      pointsAttr: pts.map((p) => `${p.x},${p.y}`).join(' '),
    };
  });

  const axisEndpoints: Record<RubricPerspectiveId, { x: number; y: number }> = {
    functional: pointAt(axisAnglesRad.functional, 1),
    social: pointAt(axisAnglesRad.social, 1),
    ethical: pointAt(axisAnglesRad.ethical, 1),
  };

  const dataVertices: Record<RubricPerspectiveId, { x: number; y: number }> = {
    functional: pointAt(axisAnglesRad.functional, averages.functional / 4),
    social: pointAt(axisAnglesRad.social, averages.social / 4),
    ethical: pointAt(axisAnglesRad.ethical, averages.ethical / 4),
  };

  const dataPolygonPoints = RUBRIC_PERSPECTIVE_IDS.map(
    (id) => `${dataVertices[id].x},${dataVertices[id].y}`,
  ).join(' ');

  return {
    axisAnglesRad,
    gridPolygons,
    axisEndpoints,
    dataVertices,
    dataPolygonPoints,
  };
}

function formatScoreLabel(score: RubricScoreValue): string {
  if (score === 0) {
    return '미평가';
  }
  const level = RUBRIC_RATING_LEVELS.find((item) => item.value === score);
  return level ? `${score}점 (${level.label})` : `${score}점`;
}

export function buildRubricMarkdown(
  focus: RubricFocusId,
  scores: RubricScores,
  notes: RubricNotes,
  projectTitle = '',
): string {
  const focusMeta = getRubricFocusMeta(focus);
  const result = evaluateRubric(scores, focus);
  const titleHeading =
    projectTitle.trim().length > 0 ? projectTitle.trim() : '제목 미입력';

  const lines: string[] = [
    `# [소프트웨어 가치 평가 루브릭 보고서] ${titleHeading}`,
    '',
    `- **가중치 초점**: ${focusMeta.label} (${focusMeta.ratioText})`,
    `- **가중 종합 점수**: ${result.weightedScore.toFixed(2)} / 4.00 (${result.percentage}%, 등급: ${result.gradeLabel})`,
    `- **평가 완료 항목**: ${result.ratedCount} / ${result.totalCriteria}항목`,
    '',
    '## 관점별 점수 요약',
    ...RUBRIC_PERSPECTIVES.map((perspective) => {
      const summary = result.perspectives[perspective.id];
      return `- **${perspective.label} (가중치 ${summary.weightPercent}%)**: ${summary.average.toFixed(2)} / 4.00 (${summary.ratedCount}/${summary.totalCount}항목 평가)`;
    }),
    '',
  ];

  for (const perspective of RUBRIC_PERSPECTIVES) {
    const items = RUBRIC_CRITERIA.filter(
      (criterion) => criterion.perspective === perspective.id,
    );
    lines.push(`## ${perspective.label} 세부 평가`);
    for (const item of items) {
      lines.push(
        `- **${item.title}**: ${formatScoreLabel(parseRubricScoreValue(scores[item.id]))}`,
      );
    }
    const noteText = notes[perspective.id]?.trim();
    lines.push(
      `- **근거 및 개선 메모**: ${noteText && noteText.length > 0 ? noteText : '(미입력)'}`,
    );
    lines.push('');
  }

  lines.push('## 우선 개선 제안');
  if (result.ratedCount === 0) {
    lines.push('- 아직 평가된 항목이 없습니다. 점수를 선택하면 우선 개선안이 자동 정리됩니다.');
  } else if (result.suggestions.length === 0) {
    lines.push(
      '- 평가된 모든 항목이 탁월(4/4) 수준입니다. 실제 사용자 시범 테스트와 동료 교차 검증으로 객관성을 유지하세요.',
    );
  } else {
    for (const suggestion of result.suggestions) {
      lines.push(
        `- **[${suggestion.priority}] ${suggestion.perspectiveLabel} · ${suggestion.title} (${suggestion.score}/4)**: ${suggestion.actionTip}`,
      );
    }
  }

  return lines.join('\n');
}
