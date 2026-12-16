# 고등학교 정보과 인터랙티브 개념 탐구실

2022 개정 교육과정의 고등학교 **정보**, **인공지능 기초**, **데이터 과학**, **소프트웨어와 생활**, **정보과학**, **컴퓨터 시스템 일반**을 다룹니다. 개념 백과에서 성취기준과 세부 개념을 찾아보고, 연결된 체험 랩에서 주요 원리를 직접 실험할 수 있습니다.

- **교육과정 수록 규모** — 6개 과목 · 26개 단원 · 115개 성취기준 · 458개 세부 개념(명시 285 / 확장 173, 기본 399 / 심화 59)
- **체험 랩** — 26개 모두 실행 가능 · 57개 프리셋 · 112개 탐구 미션. 세부 개념 322개를 체험 랩에 연결했고(직접 264개, 묶음 58개), 136개는 읽기·탐구 자료로 제공합니다. 컴퓨터 시스템 일반은 71개 중 50개가 체험 랩에 연결되며 21개는 읽기·탐구 자료입니다.
- **공식 교육과정 대조** — 성취기준 115개를 교육과정 원문과 대조했습니다. 보통 교과에는 핵심 아이디어, 내용 요소, 성취기준 해설과 적용 시 고려 사항을 수록했습니다. 컴퓨터 시스템 일반에는 학습 요소와 원문에 있는 적용 시 고려 사항 3건을 수록했습니다.
  - 정보·인공지능 기초·데이터 과학·소프트웨어와 생활 — 교육부 고시 제2022-33호 별책 10
  - 정보과학 — 교육부 고시 제2022-33호 별책 20 (과학 계열 선택 과목 교육과정)
  - 컴퓨터 시스템 일반 — 교육부 고시 제2022-33호 전문 교과 교육과정(별책 23~39) 중 정보·통신 교과
- **정적 SPA & 공용 기기 지원**: `HashRouter` 기반 GitHub Pages 정적 배포를 지원하며, 북마크·탐구 미션 완료 기록(`cs_exp_study_v1`)과 프로젝트 설계 캔버스 초안(`cs_exp_project_drafts_v1`)은 외부 서버 전송 없이 브라우저 `localStorage`에만 저장되고 상단/일러두기의 **내 기록 초기화** 버튼으로 즉시 함께 비울 수 있습니다.

---

## 질문으로 시작하는 수업

체험 랩에서 ‘컵라면’이나 ‘Q학습’을 검색해 질문을 고르세요. 학생이 결과를 예상하고 직접 조작한 뒤, 무엇이 달라졌는지 자기 말로 설명하도록 합니다. 단서와 개념 해설은 필요할 때 펼칠 수 있습니다.

스마트 팜과 교실 조명은 실험 화면에서 바로 시작합니다. 나머지 55개 체험에는 짧은 첫 실험과 본 실험이 있습니다. 첫 실험을 다시 시작해도 본 실험의 설정은 유지됩니다. 공유 링크와 실험 요약에는 본 실험의 설정이 담깁니다.

[교사용 수업 길잡이(PDF)](docs/teacher-guide.pdf)에서 55개 체험의 첫 조작, 관찰 예시, 설명 질문을 확인하세요.

## M1–M5 로드맵

전체 26개 체험 랩은 5단계 마일스톤(M1–M5)으로 설계되어 있으며, 랩 메타데이터(`src/labs/registry.ts`)를 기준으로 `ready` 랩과 `planned` 랩이 구분됩니다.

| 마일스톤 | 상태 | 포함 랩 (총 26개) | 핵심 영역 |
| :--- | :--- | :--- | :--- |
| **M1** | **구현 완료 (`ready`, 5개)** | `iot-physical-lab`, `sorting-lab`, `compression-lab`, `pathfinding-lab`, `data-prep-viz-lab` | IoT·피지컬, 정렬 비교, 디지털 표현·압축, 지능적 탐색, 전처리·시각화·통계 |
| **M2** | **구현 완료 (`ready`, 6개)** | `search-bigo-lab`, `crypto-lab`, `network-lab`, `programming-basics-lab`, `recursion-stack-lab`, `data-structures-lab` | 탐색·Big-O, 암호·해독, 네트워크·패킷 라우팅, 제어·자료형·객체, 호출 스택·재귀, 자료구조 |
| **M3** | **구현 완료 (`ready`, 6개)** | `paradigm-algo-lab`, `regression-lab`, `classification-lab`, `clustering-lab`, `association-lab`, `reinforcement-lab` | 알고리즘 설계 패러다임, 회귀·경사하강법, 분류·혼동행렬, 군집·PCA, 연관 분석, 강화학습(Q-러닝) |
| **M4** | **구현 완료 (`ready`, 6개)** | `neural-net-lab`, `knowledge-logic-lab`, `creative-art-lab`, `simulation-lab`, `ethics-security-lab`, `project-canvas-lab` | 퍼셉트론·CNN, 지식·추론·논리, 미디어 아트, 모의 실험, 데이터 편향·윤리·보안, 프로젝트 설계 캔버스 |
| **M5** | **구현 완료 (`ready`, 3개)** | `number-logic-lab`, `os-resource-lab`, `linux-terminal-lab` | 진법·이진 연산·논리 회로, CPU·디스크 스케줄링, 교착 상태·메모리 배치·페이지 교체(확장), 가상 리눅스 터미널(파일·사용자·권한, 압축·검색·설치·종료 확장) |

---

## 로컬 실행 및 검증 명령

Node.js 22 환경에서 다음 명령을 사용합니다. (`predev`, `pretest`, `prebuild` 훅이 `npm run data:build`를 자동 실행합니다.)

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (http://localhost:5173)
npm run dev

# 교육과정 마크다운 파싱 → src/data/generated/ 생성
npm run data:build

# 전체 단위·통합 테스트 실행 (Vitest)
npm test

# TypeScript 정적 타입 검사
npm run typecheck

# 프로덕션 번들 빌드 (dist/)
npm run build

# 번들 gzip 예산 검사 (초기 진입 JS <= 150 KB, 지연 로딩 청크 <= 60 KB)
npm run check:budget
```

GitHub Pages 배포 워크플로(`.github/workflows/deploy.yml`)는 `main`/`master` 푸시 및 수동 실행 시 `npm ci` → `npm run data:build` → `npm test` → `npm run typecheck` → `npm run build` → `npm run check:budget`을 모두 통과한 경우에만 `dist/`를 배포합니다.

---

## 교육과정·미션·데이터셋 수정 방법

교사 및 콘텐츠 관리자가 앱 로직을 건드리지 않고 학습 내용을 수정·보강할 수 있도록 원천 파일이 분리되어 있습니다.

1. **개념 백과 원천 문서 수정**: `docs/정보과_과목별_단원별_주요개념_정리.md`
   - 과목·단원·성취기준·세부 개념(명시/확장, 기본/심화, 요약)을 수정한 뒤 `npm run data:build`를 실행해 `src/data/generated/curriculum.json` 및 `curriculum-stats.json`을 갱신합니다.
   - 기존 URL·북마크·매핑 호환성을 위해 `src/data/concept-id-lock.json`에 잠긴 개념 ID가 유지되므로, 개념 제목이나 ID를 바꿀 때는 파서 테스트(`npm test`)로 무결성을 함께 확인하세요.
2. **탐구 미션 질문·힌트 수정**: `src/content/labMissions.ts`
   - `LAB_MISSIONS[labId][presetId]` 배열에서 각 프리셋의 `question`과 `hint`를 편집합니다.
   - 각 항목의 `id`는 학생 브라우저의 완료 체크 상태(`localStorage`) 키로 사용되므로 기존 미션 문구 수정 시 `id`를 유지하는 것이 좋습니다.
3. **실습 데이터셋 수정**: `src/content/datasets.ts`
   - `DATASETS`, 조인 테이블 쌍, 심슨의 역설, 기계학습·군집·장바구니 가상 데이터셋, 비식별 처리 가상 표본(`ETHICS_DEID_DATASET`)을 편집합니다.
   - 모든 데이터셋에는 반드시 `sourceType` (`'public' | 'synthetic'`)과 `sourceLabel` 출처 표기를 명시하고, 학생 개인정보가 포함되지 않은 교육용 가상 데이터 또는 출처가 분명한 공개 데이터만 사용해야 합니다.

---

## 새 체험 랩 추가 가이드 (3단계 플러그인 구조)

24번째 이후의 신규 체험 랩을 확장할 때는 공통 셸(`LabShell`)이나 라우터를 수정하지 않고 아래 3단계를 따릅니다.

1. **랩 모듈 작성 (`src/labs/<id>/`)**
   - `engine.ts`: DOM/React에 의존하지 않는 순수 시뮬레이션·계산 로직을 작성합니다.
   - `index.tsx`: `LabRuntimeProps` 계약을 구현하는 기본 내보내기(`export default`) 컴포넌트를 작성합니다. `presetId`, `resetSignal`, `seed`, `initialParams`, `onParamsChange`, `onPlaybackChange`, `onSummaryChange`를 연동하며, 지연 로딩 JS 청크 크기가 **60 KB (gzip) 이하**가 되도록 유지합니다.
2. **레지스트리 등록 (`src/labs/registry.ts`)**
   - `LAB_REGISTRY`에서 해당 랩(또는 새 항목)의 `status`를 `'ready'`로 전환하고, 동적 임포트 로더 `load: () => import('./<id>')`를 연결합니다.
   - 각 프리셋의 `missions`는 `getMissionsForPreset('<id>', '<presetId>')`로 `src/content/labMissions.ts`에서 불러옵니다.
3. **개념-랩 매핑 연결 (`src/data/conceptLabMap.ts`)**
   - `DIRECT_CONCEPT_MAP`에 `{ '<conceptId>': { labId: '<id>', presetId: '<presetId>' } }` 형식으로 직접 대응 개념을 등록합니다(필요 시 성취기준 묶음 단위 연결은 `GROUP_LAB_MAP` 사용).
   - 등록 후 `npm test`와 `npm run build && npm run check:budget`을 실행해 매핑 무결성·타입·번들 예산을 검증합니다.
