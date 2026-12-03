# 고등학교 정보과 개념 체험 웹페이지 (M1: 기반·전체 백과·전 과목 균형 5개 랩) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2022 개정 교육과정 고등학교 정보과 5개 과목 전체(22단원 · 98성취기준 · 전체 세부 개념 + PDF 공식 해설 + 일러두기) 개념 백과와 23개 확장형 랩 레지스트리, 그리고 **5개 과목 모두 최소 1개 이상을 커버하는 M1 5개 랩**(`iot-physical-lab`, `sorting-lab`, `compression-lab`, `pathfinding-lab`, `data-prep-viz-lab`)을 구축해 GitHub Pages에 배포 가능한 상태로 완성한다.

**Architecture:** `docs/정보과_과목별_단원별_주요개념_정리.md`와 `src/data/concept-id-lock.json`(고정 슬러그 + 별칭 표)을 빌드 타임 파서(`scripts/parse-curriculum.mjs`)로 결합해 안정적 개념 데이터 및 통계 리포트를 생성하고, `docs/정보과 교육과정.pdf`의 4개 과목 18개 단원 핵심 아이디어·내용 체계·공식 해설(성취기준 코드 키 기반)을 지연 로딩 모듈로 제공한다. 모든 체험 랩은 `src/labs/registry.ts`에 등록되어 `React.lazy`로 분할 로드되며, `LabShell`(공통 단계 재생 바, 시드·매개변수 URL 공유, 시연 모드, 요약 복사·인쇄, 분리된 탐구 질문·힌트) 안에서 동작한다.

**Tech Stack:** Vite 6, React 19, TypeScript (`strict`), Tailwind CSS v4 (`@tailwindcss/vite`), `react-router-dom` (`HashRouter`), `lucide-react`, `@fontsource/host-grotesk`, `@fontsource/jetbrains-mono`, HTML5 Canvas 2D / SVG, Vitest + `@testing-library/react`, GitHub Actions (`actions/deploy-pages`).

**Spec:** `docs/superpowers/specs/2026-12-03-informatics-experience-design.md`

---

## Global Constraints

- **정적 호스팅 & 번들 예산**: `vite.config.ts` `base: './'`, `HashRouter` 사용. 백엔드·로그인 없이 브라우저 내 100% 연산. 초기 진입 JS `<= 150KB (gzip)`, 개별 지연 로딩 랩 청크 `<= 60KB (gzip)`.
- **자체 호스팅 글꼴 및 학교 환경**: 외부 CDN 없이 `@fontsource/host-grotesk` · `@fontsource/jetbrains-mono`를 자체 번들링. 공용 기기 안내 및 원클릭 `localStorage` 초기화 동선 제공.
- **시각 디자인 시스템 (`white-link-blue` Sheet & Biro)**:
  - `--p-bg: #ffffff`, `--p-surface: #f4f4f4`, `--p-ink: #111111`, `--p-muted: #595959` (서피스 대비 >= 4.5:1), `--p-accent: #1a4be0` (대비 6.96:1), `--p-line: rgba(17, 17, 17, 0.12)`.
  - 순수 `#000000`, 보라/라벤더, 장식적 그라데이션, 스크롤 페이드인/틸트/캐러셀 금지.
  - 본문 최소 `16px`, 라벨 최소 `13px`, 수치 `tabular-nums`, 조작 요소 최소 `44×44px`, `prefers-reduced-motion` 존중, `@media print` 지원.
- **화면 폭 4개 구간 & 터치 입력**: `1280px+` (65:35, `1366×768` 세로 높이 최적화), `1024~1279px` (60:40), `768~1023px` (상단 캔버스 + 하단 탭), `<768px` (모바일 백과 완전 지원 + 랩 세로 스택 및 가로 권장 배너). 캔버스 인터랙션에 `touch-action: none`, Pointer Events, `devicePixelRatio` 적용.
- **정직한 매핑 & 학생 UI 청결성**: 강제 단원 폴백 금지(`direct` | `group` | `none`). 추가 예정 랩은 학생 기본 화면에서 접어 두고 내부 마일스톤 코드(`M2~M4`)를 학생 UI에 노출하지 않는다.
- **콘텐츠 분리 & 데이터 출처**: 탐구 질문·힌트는 `src/content/labMissions.ts`로 분리하고, 내장 데이터셋은 `src/content/datasets.ts`에서 출처·기준일 또는 `'가상 교육용 데이터'` 배지를 필수 표기한다.

## Review Focus

- **개념명 변경·묶음 이동에도 ID/매핑 유지 및 고아 매핑 검출**: `concept-id-lock.json`과 `aliases`로 용어 변경/재정렬 시 기존 ID와 북마크가 유지되고, 존재하지 않는 키가 `conceptLabMap.ts`에 남으면 테스트가 즉시 실패해야 한다 → **Task 2 · Task 3 테스트로 고정**.
- **파서 예외 표기 및 원문 대조**: `[12정02-01 연계]`와 `[12정03-09, 12정03-10]` 다중 코드가 누락 없이 파싱되고, 4개 과목 80개 성취기준 문구가 PDF 원문과 일치하며, 개인 평가계획 문구가 출력에 없어야 한다 → **Task 2 테스트로 고정**.
- **시드·매개변수 URL 검증 및 공용 기기 저장소 내성**: 손상된 `?preset=`·`?seed=`·`?p=` 쿼리와 제한/손상된 `localStorage`에서도 크래시 없이 기본값으로 복구하고, 유효한 시드 URL은 동일한 실험 상태를 재현해야 한다 → **Task 3 · Task 4 · Task 6 테스트로 고정**.
- **극단적 학생 입력 (압축·소리·전처리)**: 빈 문자열, 단일 문자(`"AAAAA"`), 한글 멀티바이트 허프만/RLE, 결측치만 있거나 분산이 0인 열의 IQR/Z-score 정규화에서 `NaN`/무한 루프 없이 안전하게 동작해야 한다 → **Task 7 · Task 9 테스트로 고정**.
- **도달 불가능한 미로 및 터치 드래그 안전성 (길찾기·IoT)**: 벽으로 목표를 완전히 막아도 5개 탐색 알고리즘이 즉시 종료(`found: false`)하며, IoT 네트워크 지연/끊김 상태에서도 4단계 흐름이 오류 없이 표시되어야 한다 → **Task 5 · Task 8 테스트로 고정**.

---

## File Structure

```text
.github/workflows/deploy.yml           # 테스트 -> 타입체크 -> 빌드 -> 번들 검증 -> Pages 배포
scripts/parse-curriculum.mjs           # MD + concept-id-lock.json -> generated/curriculum.json + stats.json
scripts/check-bundle-budget.mjs        # dist/ 초기 JS <= 150KB, 랩 청크 <= 60KB (gzip) 검증
index.html                             # ko lang, 자체 호스팅 글꼴 사용(외부 CDN 제거)
vite.config.ts / vitest.config.ts
src/
  main.tsx, App.tsx, index.css
  styles/tokens.css                    # white-link-blue 공식 토큰 + print/motion/touch 규칙
  types/curriculum.ts                  # Subject, Unit, Standard, Concept, StandardRef, UnitOfficialCommentary
  data/
    concept-id-lock.json               # 고정 슬러그 conceptId 잠금 및 aliases 표 (git 추적)
    generated/{curriculum,curriculum-stats}.json  # 파서 자동 생성물 (gitignore)
    curriculum.ts                      # 생성 JSON 로드, 검색, 동적 통계
    relatedConcepts.ts                 # 동명 동일 개념 상호 링크 목록 (부록 D 기준)
    curriculumMeta.ts                  # 4과목 18단원 PDF 핵심 아이디어·내용 요소 + 5과목 요약
    pdfCommentary/                     # 과목별 공식 성취기준 해설(성취기준 코드 키) 지연 로딩 모듈
      index.ts, info.ts, ai-basics.ts, data-science.ts, sw-life.ts, info-science.ts
    conceptLabMap.ts                   # direct / group / none 리졸버 + 배지 매핑 테이블
  content/
    labMissions.ts                     # 교사 검수·수정용 탐구 질문 & 힌트 분리 콘텐츠
    datasets.ts                        # 출처·기준일 또는 '가상 교육용 데이터' 표기 내장 데이터셋
  lib/
    studyStorage.ts                    # 스키마 v1 + aliases 마이그레이션 + 안전 localStorage 래퍼
    prng.ts                            # 결정적 시드 난수 생성기 (Mulberry32) & URL 매개변수 인코더
    useStepPlayer.ts                   # 단계 목록 기반 공통 재생/정지/시크/속도 훅
  components/
    Layout.tsx                         # 고정 1px 헤더, 스킵 링크, 일러두기 링크, 공용 기기 초기화
    ConceptRow.tsx                     # 1px 행, 명시/확장·기본/심화, 배지 4종, 동명 단원 링크, 북마크
    LabShell.tsx                       # 공통 툴바, 연결 개념 배너, 시연 모드, PlaybackBar, 시드 URL/요약 복사·인쇄
    PlannedLabView.tsx                 # 추가 예정 랩 안내 화면 (내부 마일스톤 코드 미노출)
  pages/
    HomePage.tsx, GuidePage.tsx, CurriculumPage.tsx, SubjectPage.tsx,
    UnitPage.tsx, LabsDirectoryPage.tsx, LabWorkspacePage.tsx
  labs/
    types.ts                           # LabModuleMeta, LabPreset, LabMission, StepPlaybackState, LabExperimentSummary
    registry.ts                        # 전체 23개 랩 중앙 레지스트리 (M1 5개 ready, 18개 planned)
    iot-physical-lab/{engine.ts, index.tsx}
    sorting-lab/{engine.ts, index.tsx}
    compression-lab/{engine.ts, index.tsx}
    pathfinding-lab/{engine.ts, index.tsx}
    data-prep-viz-lab/{engine.ts, index.tsx}
tests/
  smoke.test.ts, curriculumParser.test.ts, labRegistry.test.ts, routingAndSearch.test.tsx
  labs/{iotEngine,sortingEngine,compressionEngine,pathfindingEngine,dataPrepEngine}.test.ts
```

---

### Task 1: Project Scaffolding, Self-Hosted Fonts & `white-link-blue` Design Tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/styles/tokens.css`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/lib/prng.ts`, `src/lib/useStepPlayer.ts`
- Modify: `.gitignore`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - npm scripts: `dev`, `build`, `preview`, `test`, `test:watch`, `typecheck` (`data:build`, `predev`, `prebuild`는 Task 2에서 연결)
  - `src/lib/prng.ts`: `createSeededRng(seed: number): () => number`, `normalizeSeed(raw: string | null | undefined, fallback?: number): number`, `encodeUrlParams(obj: Record<string, unknown>): string`, `decodeUrlParams(raw: string | null): Record<string, unknown> | null`
  - `src/lib/useStepPlayer.ts`: `useStepPlayer(totalSteps: number, initialSpeedMs?: number): StepPlaybackState & { reset: () => void }`

- [ ] **Step 1: Initialize `package.json` and install dependencies**
  Dependencies: `react`, `react-dom`, `react-router-dom`, `lucide-react`, `@fontsource/host-grotesk`, `@fontsource/jetbrains-mono`. DevDependencies: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`. Run `npm install`.

- [ ] **Step 2: Configure TypeScript, Vite (`base: './'`), Vitest, and `.gitignore`**
  Create `tsconfig.json` (`strict: true`), `vite.config.ts` (`base: './'`), `vitest.config.ts` (`jsdom`). Append `src/data/generated/` and `.taste-skill/` to `.gitignore`.

- [ ] **Step 3: Write failing tests (`tests/smoke.test.ts`)**
  Assert:
  1. `vite.config.ts` configures `base: './'`.
  2. `src/styles/tokens.css` defines `--p-bg: #ffffff`, `--p-surface: #f4f4f4`, `--p-ink: #111111`, `--p-muted: #595959`, `--p-accent: #1a4be0`, contains no `#000000` literal, and `index.html` contains no external font CDN URL (`fonts.googleapis.com` 등).
  3. `createSeededRng(42)` produces identical sequences across calls; `decodeUrlParams('invalid!!!')` returns `null` safely.
  4. `App` renders `<main id="top">`.

- [ ] **Step 4: Run test to verify failure**
  Run: `npx vitest run tests/smoke.test.ts`
  Expected: FAIL.

- [ ] **Step 5: Implement `index.html`, `src/styles/tokens.css`, `src/index.css`, `src/main.tsx`, placeholder `src/App.tsx`, `src/lib/prng.ts`, `src/lib/useStepPlayer.ts`**
  Import `@fontsource/host-grotesk/400.css`, `500.css`, `@fontsource/jetbrains-mono/400.css`, `500.css` directly in `src/main.tsx`. Include `@media print`, `prefers-reduced-motion`, `.touch-canvas { touch-action: none; }`, and focus-visible ring in `src/styles/tokens.css`.

- [ ] **Step 6: Verify pass and typecheck**
  Run: `npx vitest run tests/smoke.test.ts` and `npm run typecheck`
  Expected: PASS, 0 errors.

- [ ] **Step 7: Commit**
  `git add .gitignore package.json package-lock.json tsconfig.json vite.config.ts vitest.config.ts index.html src/ tests/smoke.test.ts && git commit -m "chore: scaffold Vite React TS app with self-hosted fonts, white-link-blue tokens, and seeded PRNG"`

---

### Task 2: Curriculum Parser, ID Lock/Aliases, Official PDF Metadata & 80-Standard Verification

**Files:**
- Create: `src/types/curriculum.ts`, `scripts/parse-curriculum.mjs`, `src/data/concept-id-lock.json`, `src/data/curriculum.ts`, `src/data/relatedConcepts.ts`, `src/data/curriculumMeta.ts`, `src/data/pdfCommentary/index.ts`, `src/data/pdfCommentary/info.ts`, `src/data/pdfCommentary/ai-basics.ts`, `src/data/pdfCommentary/data-science.ts`, `src/data/pdfCommentary/sw-life.ts`, `src/data/pdfCommentary/info-science.ts`
- Modify: `package.json` (`data:build`, `predev`, `prebuild`)
- Test: `tests/curriculumParser.test.ts`

**Interfaces:**
- Consumes: `docs/정보과_과목별_단원별_주요개념_정리.md`, `docs/정보과 교육과정.pdf`
- Produces:
  - `src/types/curriculum.ts`: `SubjectId`, `StandardRef` (`{ code: string; relation: 'direct' | 'linked' }`), `ConceptBasis`, `ConceptLevel`, `Concept`, `ConceptGroup`, `Standard`, `Unit` (includes `notes: string[]`), `Subject`, `CurriculumData`, `CurriculumStats`, `UnitCurriculumMeta`, `UnitOfficialCommentary` (`standards: Record<string, string>` + `considerations: string[]` + `sourceCitation: string`)
  - `scripts/parse-curriculum.mjs`: exports `parseCurriculumMarkdown(markdown, lockData)` and CLI generating `src/data/generated/curriculum.json` & `src/data/generated/curriculum-stats.json`
  - `src/data/concept-id-lock.json`: `{ version: 1, entries: Record<string, { unitId: string; title: string }>, aliases: Record<string, string> }`
  - `src/data/curriculum.ts`: `curriculum`, `curriculumStats`, `resolveConceptId(idOrAlias)`, `getSubjectById`, `getUnitById`, `getConceptById`, `getAllConcepts`, `getRelatedConcepts(conceptId)`
  - `src/data/pdfCommentary/index.ts`: `loadSubjectCommentary(subjectId)`

- [ ] **Step 1: Define types in `src/types/curriculum.ts` and write failing tests (`tests/curriculumParser.test.ts`)**
  Test assertions:
  1. **Curriculum invariants (E3)**: `5` subjects, `22` units, `98` standards; every concept has valid `명시|확장` and `기본|심화`; `curriculumStats` matches live counts dynamically.
  2. **Parser exceptions (E7)**: Unit `1-2` Group `A` (`[12정02-01 연계]`) parses `standardRefs` as `[{ code: '12정02-01', relation: 'linked' }]`; Unit `1-3` Group `I` (`[12정03-09, 12정03-10]`) parses both codes into `standardRefs`.
  3. **Public notes vs stripped private memo (S7)**: parsed `unit.notes` preserves the 14 curriculum scope notes across units while `JSON.stringify(parsed)` contains NO `'첨부하신'` or `'2026학년도 2학기'`.
  4. **ID lock & alias resilience (S2)**: inserting a row, reordering rows, or moving a row to a new group in a fixture preserves existing locked `conceptId`s; looking up an aliased old ID resolves to the new ID.
  5. **Official PDF 80-standard cross-check & commentary key integrity (S7)**: all 18 units across the 4 PDF subjects have official `coreIdeas`, `contentElements`, `sourceCitation`, and every standard code key inside `pdfCommentary/*.ts` exists in `curriculum.json`; `info-science` marks `hasOfficialPdf: false`.
  6. **Same-name concept linking (E5)**: `getRelatedConcepts` links `k-평균 (k-Means)` across `2-2` and `3-3`, and does NOT link `구성 요소` between `1-1` and `4-2`.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/curriculumParser.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `scripts/parse-curriculum.mjs`, wire `package.json` scripts, and generate initial `src/data/concept-id-lock.json`**
  Parse subjects, units, standards, `> ※` unit notes, group headers (handling `[code 연계]` and comma-separated multi-codes), and tables. Assign readable deterministic slugs (`${subjectShort}-${unitId}-${slug}`) locked in `src/data/concept-id-lock.json`, emit `curriculum.json` + `curriculum-stats.json`, and validate structural integrity + `5/22/98` invariants without hardcoding total concept counts.

- [ ] **Step 4: Implement `src/data/curriculumMeta.ts`, `src/data/pdfCommentary/*.ts`, `src/data/relatedConcepts.ts`, and `src/data/curriculum.ts`**
  Transcribe official PDF core ideas, content elements, official 성취기준 해설 (keyed by standard code), and 적용 시 고려 사항 verbatim from `docs/정보과 교육과정.pdf` (4 subjects, 18 units, citing `교육부 고시 제2022-33호 별책 10`). Verify all 80 standard statements against the PDF during transcription.

- [ ] **Step 5: Run `npm run data:build` and tests to verify pass**
  Run: `npm run data:build` and `npx vitest run tests/curriculumParser.test.ts`
  Expected: PASS.

- [ ] **Step 6: Commit**
  `git add package.json scripts/parse-curriculum.mjs src/types/curriculum.ts src/data/ tests/curriculumParser.test.ts && git commit -m "feat: add curriculum parser with ID lock, PDF commentary, and 80-standard verification"`

---

### Task 3: 23-Lab Plugin Registry, Honest Mapping (`direct`/`group`/`none`), Content Separation & Study Storage

**Files:**
- Create: `src/labs/types.ts`, `src/content/labMissions.ts`, `src/content/datasets.ts`, `src/labs/registry.ts`, `src/data/conceptLabMap.ts`, `src/lib/studyStorage.ts`, and 5 M1 stubs (`src/labs/iot-physical-lab/index.tsx`, `src/labs/sorting-lab/index.tsx`, `src/labs/compression-lab/index.tsx`, `src/labs/pathfinding-lab/index.tsx`, `src/labs/data-prep-viz-lab/index.tsx`)
- Test: `tests/labRegistry.test.ts`

**Interfaces:**
- Consumes: `src/types/curriculum.ts`, `src/data/curriculum.ts`
- Produces:
  - `src/labs/types.ts`: all interfaces from Spec §5 (`LabMission`, `LabPreset`, `StepPlaybackState`, `LabExperimentSummary`, `LabRuntimeProps`, `LabModuleMeta`)
  - `src/content/labMissions.ts`: teacher-editable mission questions + hints separated from lab code (`LAB_MISSIONS: Record<string, Record<string, LabMission[]>>`)
  - `src/content/datasets.ts`: built-in datasets with mandatory `{ id, title, sourceType: 'public' | 'synthetic', sourceLabel, rows }` metadata
  - `src/labs/registry.ts`: `LAB_REGISTRY` (23 labs: 5 M1 `ready` covering all 5 subjects + 18 `planned`), `getLabById`, `getLabsByUnit`, `getLabsBySubject`, `getReadyLabs`, `getPlannedLabs`
  - `src/data/conceptLabMap.ts`: `ConceptLabResolution` (`matchLevel: 'direct' | 'group' | 'none'`), `getConceptBadgeMeta(resolution)`, `resolveConceptLab(concept)`, `resolvePresetForLab(labId, requestedPresetId)`, `getMappingStats()`
  - `src/lib/studyStorage.ts`: schema `v1` with alias migration, `getBookmarks`, `toggleBookmark`, `getCompletedMissions`, `toggleMission`, `clearStudyData`

- [ ] **Step 1: Write failing tests (`tests/labRegistry.test.ts`)**
  Assert:
  1. `LAB_REGISTRY` has 23 unique IDs; 5 M1 `ready` labs (`iot-physical-lab`, `sorting-lab`, `compression-lab`, `pathfinding-lab`, `data-prep-viz-lab`) each have `load` and >= 1 `tier: 'core'` preset with non-empty `missions` (each having both `question` and `hint`).
  2. **All 5 subjects covered in M1 (S3)**: every `SubjectId` (`info`, `ai-basics`, `data-science`, `sw-life`, `info-science`) has >= 1 `ready` lab in `getLabsBySubject(subjectId)`.
  3. **No orphan mappings & honest `none` classification (S1, S2)**: every key in `conceptLabMap.ts` exists in `curriculum.json`; non-interactive concepts (e.g., `진로 설계`, `저작권과 이용 허락`) resolve to `matchLevel: 'none'`; `getMappingStats()` reports `direct`, `group`, `none` counts summing to total concepts (no silent unit fallback).
  4. **Badge matrix & preset fallback (S1, S6)**: `getConceptBadgeMeta` returns exact labels for all 4 combinations; `resolvePresetForLab('sorting-lab', 'invalid')` falls back to first preset.
  5. **Storage schema v1, alias migration & SecurityError safety (S2, E4)**: old bookmarked alias IDs migrate cleanly on read; invalid JSON or throwing `localStorage` returns empty state without throwing.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labRegistry.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/types.ts`, `src/content/labMissions.ts`, `src/content/datasets.ts`, `src/labs/registry.ts`, `src/data/conceptLabMap.ts`, `src/lib/studyStorage.ts`, and 5 M1 stub files**
  Populate teacher-reviewable missions + hints for all M1 presets (targeting each lab's misconceptions from Spec §6), clearly labeled synthetic classroom datasets (기온·아이스크림 판매 가상 데이터, 학생 수면·성적 가상 데이터, 심슨의 역설 학과별 합격률 가상 데이터, 학급·동아리 조인 테이블), and explicit `direct`/`group`/`none` mappings.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labRegistry.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/ src/content/ src/data/conceptLabMap.ts src/lib/studyStorage.ts tests/labRegistry.test.ts && git commit -m "feat: add 23-lab registry, honest concept mapping, separated missions/datasets, and v1 study storage"`

---

### Task 4: App Shell, Guide Page, Encyclopedia, Official PDF Accordion & `LabShell`

**Files:**
- Create: `src/components/Layout.tsx`, `src/components/ConceptRow.tsx`, `src/components/LabShell.tsx`, `src/components/PlannedLabView.tsx`, `src/pages/HomePage.tsx`, `src/pages/GuidePage.tsx`, `src/pages/CurriculumPage.tsx`, `src/pages/SubjectPage.tsx`, `src/pages/UnitPage.tsx`, `src/pages/LabsDirectoryPage.tsx`, `src/pages/LabWorkspacePage.tsx`
- Modify: `src/App.tsx`
- Test: `tests/routingAndSearch.test.tsx`

**Interfaces:**
- Consumes: `src/data/curriculum.ts`, `src/data/curriculumMeta.ts`, `src/data/pdfCommentary/index.ts`, `src/labs/registry.ts`, `src/data/conceptLabMap.ts`, `src/lib/studyStorage.ts`
- Produces:
  - 7 HashRouter routes: `/`, `/guide`, `/curriculum`, `/subject/:subjectId`, `/unit/:unitId`, `/labs`, `/lab/:labId`
  - `LabShell` common workspace hosting `PlaybackBar`, Presentation Mode (`?present=1`), Seeded/Parameterized URL copy, Experiment Summary copy & `@media print` sheet, connected concept banner (`?concept=`), and mission+hint accordion.

- [ ] **Step 1: Write failing UI & routing tests (`tests/routingAndSearch.test.tsx`)**
  Assert:
  1. Home renders all 5 subjects, dynamic concept count (no hardcoded string mismatch), and the 5 M1 ready labs without exposing internal `'M2'`/`'M3'`/`'M4'` text.
  2. `#/guide` explains `명시/확장`, `기본/심화`, PDF 원문 출처, and includes a working 공용 기기 기록 초기화 button.
  3. `#/curriculum` filters by subject, level, basis, experience state (`맞춤 체험`/`읽기·탐구 자료`), and search keyword, displaying subject+unit tags and cross-unit links for same-name concepts.
  4. `#/unit/1-1` renders official PDF core ideas, content elements, expandable official 성취기준 해설 (`[12정01-01]`), and unit notes, while `#/unit/5-1` renders the PDF 추후 보강 안내 cleanly.
  5. `#/labs` shows 5 ready labs upfront and keeps planned labs collapsed inside a `<details>` toggle without `M2~M4` codes.
  6. `#/lab/sorting-lab?preset=bad&seed=abc&concept=invalid` recovers cleanly to default preset/seed; `#/lab/network-lab` renders `PlannedLabView`; `LabShell` toggles presentation mode and copies formatted summary including seed & reproduce URL.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/routingAndSearch.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement all components, 7 pages, and `src/App.tsx`**
  Apply `white-link-blue` Sheet & Biro strictly (`#ffffff` / `#f4f4f4` / `#111111` / `#1a4be0`, 1px hairlines, `>= 44px` controls, 4 responsive breakpoints `1280+`, `1024-1279`, `768-1023`, `<768`, `1366×768` height discipline).

- [ ] **Step 4: Run tests and `npm run build` to verify pass**
  Run: `npx vitest run tests/routingAndSearch.test.tsx` and `npm run build`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/ tests/routingAndSearch.test.tsx && git commit -m "feat: implement Sheet & Biro encyclopedia, guide, PDF accordion, and LabShell"`

---

### Task 5: M1 Lab 1 — `iot-physical-lab` (가상 피지컬 & IoT 시스템 랩)

**Files:**
- Create: `src/labs/iot-physical-lab/engine.ts`
- Modify: `src/labs/iot-physical-lab/index.tsx`
- Test: `tests/labs/iotEngine.test.ts`

**Interfaces:**
- Consumes: `LabRuntimeProps`, `LabExperimentSummary`
- Produces:
  - `src/labs/iot-physical-lab/engine.ts`: `IoTScenarioId` (`'smart-farm' | 'smart-classroom' | 'pwm-physical'`), `SensorReadings` (`temperature`, `light`, `distanceCm`, `soilMoisture`), `NetworkConfig` (`protocol: 'Wi-Fi' | 'MQTT' | 'BLE'`, `online: boolean`, `latencyMs: number`), `IoTRule` (`sensor`, `op`, `threshold`, `action`), `evaluateIoTPipeline(readings, network, rules): IoTPipelineState` (returns 4 distinct stage states: `sensing` → `networkPacket` → `cloudAnalysis` → `actuatorOutput` including PWM duty cycle 0~100%, servo angle 0~180°, LED/fan/alert status, and offline/queued behavior when `network.online === false`).

- [ ] **Step 1: Write failing engine tests (`tests/labs/iotEngine.test.ts`)**
  Assert:
  1. When `soilMoisture < threshold` and `network.online === true`, pipeline emits packet payload, cloud logs anomaly + decision, and water pump/servo activates.
  2. **Review Focus — Network disconnect & latency (C4)**: when `network.online === false`, sensing still reads values locally, `networkPacket.status === 'dropped'`, cloud log receives no new record, and cloud-dependent remote alert does not fire while local fallback behavior is clearly distinguished.
  3. PWM duty mapping converts analog sensor range (`0..1023` or `0..100`) deterministically into `0..100%` brightness and `0..180°` servo angle with boundary clamping.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labs/iotEngine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/iot-physical-lab/engine.ts` and `src/labs/iot-physical-lab/index.tsx`**
  - Core Preset 1 (`iot-4stage`): 4-stage interactive SVG architecture diagram (**감지(센서) → 전송(Wi-Fi/MQTT 패킷) → 저장·분석(클라우드 로그·규칙 엔진) → 제어(액추에이터)**) with live sensor sliders, editable IF-THEN threshold rules, network online/offline & latency toggle, and live cloud telemetry chart.
  - Core Preset 2 (`physical-pwm`): Virtual microcontroller board (digital vs analog input, ADC readout, PWM square-wave SVG visualizer controlling LED brightness & servo motor angle).
  - Include a clear note that this virtual lab supports design & practice before physical hardware assembly, and structure `onSummaryChange` into the 3 design elements (구성요소·동작원리 / 입출력 장치 구성 / 제어 규칙·실행 결과) for student reports.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labs/iotEngine.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/iot-physical-lab/ tests/labs/iotEngine.test.ts && git commit -m "feat(lab): implement iot-physical-lab with 4-stage IoT pipeline and PWM simulator"`

---

### Task 6: M1 Lab 2 — `sorting-lab` (정렬 알고리즘 비교 랩)

**Files:**
- Create: `src/labs/sorting-lab/engine.ts`
- Modify: `src/labs/sorting-lab/index.tsx`
- Test: `tests/labs/sortingEngine.test.ts`

**Interfaces:**
- Consumes: `LabRuntimeProps`, `useStepPlayer`, `createSeededRng`
- Produces:
  - `src/labs/sorting-lab/engine.ts`: `SortAlgorithm` (`'selection' | 'bubble' | 'insertion' | 'quick' | 'merge'`), `InputDistribution` (`'random' | 'nearly-sorted' | 'sorted' | 'reversed'`), `SortStep`, `generateInputArray(size, distribution, seed)`, `generateSortSteps(input, algorithm): SortStep[]`

- [ ] **Step 1: Write failing engine tests (`tests/labs/sortingEngine.test.ts`)**
  Assert:
  1. All 5 algorithms sort `random`, `sorted`, `reversed`, and duplicate-value arrays to the exact expected sorted sequence.
  2. **Review Focus — Seeded reproducibility**: `generateInputArray(12, 'random', 2026)` returns identical arrays across repeated calls.
  3. On a sorted 12-element array, `insertion` performs `11` comparisons and `0` swaps while `selection` performs `66` comparisons.
  4. `comparisons` and `swaps` are monotonically non-decreasing.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labs/sortingEngine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/sorting-lab/engine.ts` and `src/labs/sorting-lab/index.tsx`**
  - Wire common `useStepPlayer` to `LabShell`'s `onPlaybackChange` so playback controls live uniformly in `LabShell`.
  - Core Preset 1 (`basic-compare`): side-by-side comparison of Selection / Bubble / Insertion across `random`, `nearly-sorted`, `sorted`, `reversed`.
  - Extended Preset 2 (`divide-conquer`): Quick Sort vs Merge Sort vs Insertion Sort comparison.
  - Sync `{ algoA, algoB, size, distribution }` + `seed` through `onParamsChange` and report metrics to `onSummaryChange`.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labs/sortingEngine.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/sorting-lab/ tests/labs/sortingEngine.test.ts && git commit -m "feat(lab): implement sorting-lab with seeded arrays and common step playback"`

---

### Task 7: M1 Lab 3 — `compression-lab` (디지털 표현 & 데이터 압축 랩)

**Files:**
- Create: `src/labs/compression-lab/engine.ts`
- Modify: `src/labs/compression-lab/index.tsx`
- Test: `tests/labs/compressionEngine.test.ts`

**Interfaces:**
- Consumes: `LabRuntimeProps`, `LabExperimentSummary`
- Produces:
  - `src/labs/compression-lab/engine.ts`: `inspectTextBits(text)`, `calcImageBytes(w, h, colorDepthBits)`, `sampleAudioWave(sampleRateHz, bitDepth, durationSec)`, `rleEncode(text)`, `rleDecode(encoded)`, `buildHuffman(text)`, `huffmanDecode(bits, tree)`, `quantizePixelGrid(grid, bitsPerChannel)`

- [ ] **Step 1: Write failing engine tests (`tests/labs/compressionEngine.test.ts`)**
  Assert:
  1. `rleEncode`/`rleDecode` round-trips `'AAAAABBBCC'` with size reduction and demonstrates size expansion on `'ABCDEF'`.
  2. `buildHuffman('ABRACADABRA')` assigns prefix-free codes with shorter bits to `'A'` than `'C'` and round-trips via `huffmanDecode`.
  3. **Review Focus — Degenerate & Korean inputs**: `buildHuffman('')` returns empty safely; `buildHuffman('AAAAA')` assigns `'0'` and decodes to `'AAAAA'`; `buildHuffman('가나다라가나')` and `inspectTextBits('정보')` work cleanly.
  4. `quantizePixelGrid` has `mse === 0` at 8-bit and `mse > 0` at 2-bit; `sampleAudioWave(8, 3, 1)` produces 8 quantized samples clamped to `2^3 = 8` levels and calculates exact uncompressed bit count + quantization error.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labs/compressionEngine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/compression-lab/engine.ts` and `src/labs/compression-lab/index.tsx`**
  - Core Preset 1 (`lossless-rle-huffman`): live RLE vs Huffman compression comparison on user/preset strings with SVG Huffman tree diagram, prefix code table, and compression ratio bar.
  - Core Preset 2 (`lossless-vs-lossy`): **"무손실 압축(RLE·허프만) 대 손실 압축(색 양자화)"** on an interactive 8×8 grayscale/color grid (C1) + **소리 표본화·양자화 파형 SVG 체험(C3)** comparing original analog sine wave vs sampled/quantized digital wave, bit rate, and distortion.
  - Extended Preset 3 (`digital-bits`): ASCII/UTF-8 text bit inspector + image resolution/color-depth capacity calculator.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labs/compressionEngine.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/compression-lab/ tests/labs/compressionEngine.test.ts && git commit -m "feat(lab): implement compression-lab (RLE, Huffman, lossy quantization, audio sampling)"`

---

### Task 8: M1 Lab 4 — `pathfinding-lab` (지능적 탐색 · 길찾기 랩)

**Files:**
- Create: `src/labs/pathfinding-lab/engine.ts`
- Modify: `src/labs/pathfinding-lab/index.tsx`
- Test: `tests/labs/pathfindingEngine.test.ts`

**Interfaces:**
- Consumes: `LabRuntimeProps`, `useStepPlayer`
- Produces:
  - `src/labs/pathfinding-lab/engine.ts`: `GridSearchAlgorithm` (`'bfs' | 'dfs' | 'ucs' | 'greedy' | 'astar'`), `HeuristicType` (`'manhattan' | 'euclidean'`), `GridCellType` (`'empty' | 'wall' | 'weight'`), `runGridSearch(params)`, `evaluateEightPuzzle(board)`, `solveEightPuzzleAStar(startBoard, maxExpansions?)`

- [ ] **Step 1: Write failing engine tests (`tests/labs/pathfindingEngine.test.ts`)**
  Assert:
  1. On an obstacle maze, `bfs`, `ucs`, and `astar` (Manhattan) find identical optimal shortest path length, and `astar` visits fewer nodes than `bfs`.
  2. On a weighted grid (weight cost `5`), `ucs` and `astar` achieve strictly lower `pathCost` than `bfs`.
  3. **Review Focus — Unreachable goal**: enclosing the goal completely with walls causes all 5 algorithms to terminate cleanly with `found: false`, `path: []`.
  4. `evaluateEightPuzzle([1,2,3,4,5,6,7,0,8])` returns `misplaced: 1`, `manhattan: 1`, and `solveEightPuzzleAStar` returns the 1-move optimal sequence.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labs/pathfindingEngine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/pathfinding-lab/engine.ts` and `src/labs/pathfinding-lab/index.tsx`**
  - Core Preset 1 (`maze-compare`): 15×11 interactive grid with `touch-action: none` and Pointer Events (paint walls / weight cost 5 / erase / move start·goal + 3 built-in classroom mazes), integrated with `LabShell`'s common `useStepPlayer` playback bar and side-by-side comparison ledger (`방문 노드 수`, `경로 비용`, `최단 보장`).
  - Core Preset 2 (`astar-heuristic`): A* cell inspector displaying `g`, `h`, `f` numbers inside cells and toggling Manhattan vs Euclidean heuristics.
  - Extended Preset 3 (`eight-puzzle`): interactive 3×3 sliding board with live `h1`/`h2` display and bounded A* step solver.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labs/pathfindingEngine.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/pathfinding-lab/ tests/labs/pathfindingEngine.test.ts && git commit -m "feat(lab): implement pathfinding-lab (BFS/DFS/UCS/Greedy/A* grid and 8-puzzle)"`

---

### Task 9: M1 Lab 5 — `data-prep-viz-lab` (데이터 전처리·시각화 & 통계 랩)

**Files:**
- Create: `src/labs/data-prep-viz-lab/engine.ts`
- Modify: `src/labs/data-prep-viz-lab/index.tsx`
- Test: `tests/labs/dataPrepEngine.test.ts`

**Interfaces:**
- Consumes: `LabRuntimeProps`, `LabExperimentSummary`, `DATASETS` from `src/content/datasets.ts`
- Produces:
  - `src/labs/data-prep-viz-lab/engine.ts`: `computeDescriptiveStats(values)` (`count`, `mean`, `median`, `min`, `max`, `q1`, `q3`, `iqr`, `lowerFence`, `upperFence`, `stdDev`, `outlierIndices`), `handleMissingValues(rows, col, strategy: 'drop' | 'mean' | 'median')`, `normalizeColumn(values, mode: 'none' | 'minmax' | 'zscore')`, `pearsonCorrelation(xs, ys)`, `joinTables(left, right, key, type: 'inner' | 'left')`, `evaluateSimpsonsParadox(records)`

- [ ] **Step 1: Write failing engine tests (`tests/labs/dataPrepEngine.test.ts`)**
  Assert:
  1. `computeDescriptiveStats([10, 12, 13, 14, 15, 16, 100])` flags `100` via `Q3 + 1.5 * IQR` and shows mean shifting sharply vs stable median.
  2. `handleMissingValues` handles `'drop'`, `'mean'`, `'median'` accurately.
  3. **Review Focus — Degenerate numeric columns**: `normalizeColumn([5, 5, 5], 'minmax')` and `'zscore'` return `[0, 0, 0]` (never `NaN`); all-null column returns safe empty stats without throwing.
  4. `pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8])` is close to `1.0`; `joinTables` produces exact `'inner'` vs `'left'` row counts; `evaluateSimpsonsParadox` demonstrates overall trend reversing within subgroups on the built-in synthetic admissions dataset.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/labs/dataPrepEngine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/labs/data-prep-viz-lab/engine.ts` and `src/labs/data-prep-viz-lab/index.tsx`**
  - Always display dataset source badge (`가상 교육용 데이터` or public source + date from `datasets.ts`, S5).
  - Core Preset 1 (`preprocess-iqr`): interactive table + SVG box plot & histogram where students toggle missing-value handling (`삭제`/`평균`/`중앙값`), IQR outlier removal, and Min-Max / Z-score normalization and watch summary stats + distribution update live.
  - Core Preset 2 (`viz-distortion-corr`): Y-axis baseline truncation distortion demo (0 baseline vs truncated axis side-by-side) + interactive scatter plot with Pearson `r` and Simpson's Paradox subgroup breakdown toggle.
  - Extended Preset 3 (`table-join`): interactive two-table Inner Join vs Left Join visualizer highlighting primary/foreign keys and unmatched `null` rows.

- [ ] **Step 4: Verify tests and typecheck pass**
  Run: `npx vitest run tests/labs/dataPrepEngine.test.ts` and `npm run typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/labs/data-prep-viz-lab/ tests/labs/dataPrepEngine.test.ts && git commit -m "feat(lab): implement data-prep-viz-lab (IQR, missing values, normalization, distortion, Simpson, joins)"`

---

### Task 10: Bundle Budget Gate, GitHub Pages CI, Documentation, Browser Verification & UI Audit

**Files:**
- Create: `scripts/check-bundle-budget.mjs`, `.github/workflows/deploy.yml`
- Modify: `package.json` (`check:budget`), `readme.md`

**Interfaces:**
- Consumes: All tasks 1–9
- Produces: Automated gzip bundle budget check (`<= 150KB` entry JS, `<= 60KB` per lazy lab chunk), GitHub Pages CI workflow, teacher/developer README, and verified UI/browser sign-off.

- [ ] **Step 1: Implement `scripts/check-bundle-budget.mjs` and wire `npm run check:budget`**
  Read Vite's `dist/assets/*.js` files, compute `zlib.gzipSync(content).length`, assert initial entry chunk `<= 150 * 1024` bytes and every lazy lab chunk `<= 60 * 1024` bytes, and print a clean summary table.

- [ ] **Step 2: Create `.github/workflows/deploy.yml` and write `readme.md`**
  - `.github/workflows/deploy.yml`: triggers on `push` to `main`/`master` and `workflow_dispatch`; runs `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget`, then `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4`.
  - `readme.md`: project overview, M1~M4 roadmap, local dev/test/build commands, how to edit `docs/정보과_과목별_단원별_주요개념_정리.md` & `src/content/labMissions.ts`, and the 3-step guide for adding a new lab plugin.

- [ ] **Step 3: Run full automated verification suite**
  Run: `npm run data:build`, `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget`
  Expected: 100% Vitest pass, 0 TS errors, bundle sizes within budget.

- [ ] **Step 4: Live browser verification across all 5 breakpoints (`1440×900`, `1366×768`, `1024×768`, `768×1024`, `390×844`)**
  Start `npm run preview` and verify all 7 routes, PDF official accordion (`#/unit/1-1`), Info Science notice (`#/unit/5-1`), Guide page (`#/guide`), hidden planned labs toggle on `#/labs`, all 5 M1 labs (`iot-physical-lab`, `sorting-lab`, `compression-lab`, `pathfinding-lab`, `data-prep-viz-lab`), Presentation Mode, seeded URL reproduction, experiment summary copy/print, and 0 console/page errors or horizontal overflow.

- [ ] **Step 5: Run `.claude/skills/web-design-guidelines` UI/accessibility audit**
  Review `src/components/*.tsx` and `src/pages/*.tsx` against `.claude/skills/web-design-guidelines/references/command.md`, fix any contrast/focus/ARIA/touch-target findings, and re-run `npm test` + `npm run build` + `npm run check:budget`.

- [ ] **Step 6: Commit**
  `git add scripts/check-bundle-budget.mjs .github/workflows/deploy.yml package.json readme.md src/ && git commit -m "chore: add bundle budget gate, GitHub Pages CI, docs, and final M1 verification"`
