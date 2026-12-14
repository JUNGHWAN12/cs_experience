# 컴퓨터 시스템 일반 1단계 (개념 백과 + 정보과학 보강) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** '컴퓨터 시스템 일반'을 6번째 과목으로 개념 백과에 추가하고, '정보과학'에 원문 해설을 채워 1단계만으로 배포 가능한 상태를 만든다.

**Architecture:** 교육과정 원천은 계속 `docs/정보과_과목별_단원별_주요개념_정리.md` 하나다. 파서가 6번째 과목과 공백이 들어간 성취기준 코드를 받아들이게 하고, 과목·단원 메타와 원문 해설에 `general`/`vocational` 유형 구분을 더한다. 화면은 이 유형에 따라 섹션을 고른다. 기존 387개 개념 ID는 스냅숏 테스트로 묶어 둔다.

**Tech Stack:** Vite 6, React 19, TypeScript strict, Vitest + Testing Library, Node 22 스크립트(`scripts/parse-curriculum.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-14-computer-systems-subject-design.md` (선행: `docs/superpowers/specs/2026-12-03-informatics-experience-design.md`)

## Global Constraints

- 기존 387개 `conceptId`와 그 `(unitId, title)`은 하나도 바뀌지 않는다. `?concept=`, `?focus=`, `cs_exp_study_v1` 북마크가 그대로 동작한다.
- 성취기준 문구는 PDF 원문을 한 글자도 바꾸지 않는다([컴시 03-02]의 "프로세서" 포함). 성취기준 코드는 원문 표기 `컴시 01-01`(공백 포함) 그대로 저장·표시한다.
- 원문에 없는 핵심 아이디어·내용 요소·해설을 만들지 않는다. 맞는 랩·프리셋이 없는 개념은 `none`으로 둔다.
- 새 과목 정의: `{ id: 'computer-systems', number: '06', code: 'SYS', short: 'sys' }`, 단원 `6-1`~`6-4`, 구분 문자열 `정보·통신 전문 교과 · 전공 일반 과목`.
- 출처 문구(정확히 이대로):
  - 정보·인공지능 기초·데이터 과학·소프트웨어와 생활: `교육부 고시 제2022-33호 별책 10`
  - 정보과학: `교육부 고시 제2022-33호 별책 20 (과학 계열 선택 과목 교육과정)`
  - 컴퓨터 시스템 일반: `교육부 고시 제2022-33호 전문 교과 교육과정(별책 23~39) 중 정보·통신 교과`
- 번들 예산: 진입 JS 150KB gzip, 그 밖의 모든 청크 각 60KB gzip. 55KB를 넘는 청크가 생기면 Task 8의 대응을 적용한다.
- 학생 화면에 `M1`~`M4` 같은 내부 코드를 노출하지 않는다. 한국어 UI 문구는 한국어로 쓴다.
- 원문 PDF는 `docs/정보과학 교육과정.pdf`, `docs/컴퓨터 시스템 일반 교육과정.pdf`에 있다(커밋 완료). 두 파일 모두 텍스트를 추출할 수 있다.
- 매 Task 끝에 `npm test`, `npm run typecheck`가 통과해야 커밋한다. `node_modules`가 없으면 `npm install`을 먼저 실행한다.

## Review Focus

1. **잠금 파일 갱신 누락**: `npm run data:build`는 잠금 파일을 쓰지 않는다. 새 개념을 넣은 뒤 `node scripts/parse-curriculum.mjs --update-lock`을 빼먹으면, 다음 빌드마다 ID가 다시 매겨져 링크가 흔들린다. → Task 4에서 "생성 데이터의 모든 개념 ID가 잠금 파일에 있다" 테스트로 고정한다.
2. **가운뎃점 문자 차이**: 원문은 `‧`(U+2027)·`･`(U+FF65)를 쓰고 개념 정리 문서는 `·`를 쓴다. 정규화하지 않으면 원문 대조가 깨지거나, 반대로 대조를 피하려고 문구를 바꾸게 된다. → Task 3의 `normalizeStandardText` 테스트로 고정한다.
3. **공백 없는 코드 검색**: 학생은 기존 코드 습관대로 `컴시01-01`을 친다. → Task 6 검색 테스트로 고정한다.
4. **전문교과 단원의 빈 섹션**: 6-1·6-3에는 해설도 고려 사항도 없다. 화면이 빈 제목만 보여 주거나 로딩 실패처럼 보이면 안 된다. → Task 6에서 6-1과 6-2 화면 테스트로 고정한다.
5. **단원 카드의 엉뚱한 첫 프리셋**: 6-1 단원 카드의 `programming-basics-lab`은 첫 프리셋 `control-flow-tracer`로 열린다. → Task 7에서 개념 행 CTA가 `types-and-arrays`로 들어가는지 테스트로 고정한다.

## 실행 순서와 병렬화

```
Task 1 ─ Task 2 ─ Task 3 ─ Task 4 ─ Task 5 ─┬─ Task 6 ─┐
                                            └─ Task 7 ─┴─ Task 8
```

Task 3은 Task 2가 추가한 `SubjectId`와 `curriculumMeta.ts`의 자리 채움 항목 위에서 작업하므로 순서대로 진행한다. Task 6과 Task 7은 서로 다른 파일만 고치므로 동시에 진행할 수 있다. 끝나면 한 브랜치로 합친다.

---

### Task 1: 기존 개념 ID 스냅숏

**Files:**
- Create: `tests/fixtures/concept-id-baseline.json`
- Create: `tests/conceptIdBaseline.test.ts`

**Interfaces:**
- Produces: `tests/fixtures/concept-id-baseline.json` — `Record<string, { unitId: string; title: string }>`, 현재 `src/data/concept-id-lock.json`의 `entries` 387개를 그대로 복사한 고정본. 이후 어떤 Task도 이 파일을 수정하지 않는다.

- [ ] **Step 1: 스냅숏 파일 만들기** — 현재 잠금 파일의 `entries`를 키 순서 그대로 `tests/fixtures/concept-id-baseline.json`에 저장한다. 항목 수가 387인지 확인한다.

- [ ] **Step 2: 테스트 작성**

```ts
it('keeps all 387 baseline concept IDs with the same unit and title', () => {
  const baseline = baselineJson as Record<string, { unitId: string; title: string }>;
  expect(Object.keys(baseline)).toHaveLength(387);
  for (const [id, entry] of Object.entries(baseline)) {
    const concept = getConceptById(id);
    expect(concept, id).toBeDefined();
    expect(concept!.id).toBe(id);           // 별칭으로 우회 해석된 것이 아님
    expect(concept!.unitId).toBe(entry.unitId);
    expect(concept!.title).toBe(entry.title);
  }
});
it('resolves baseline IDs through the same paths the app uses for ?concept= and bookmarks', () => {
  // resolveConceptId(id) === id for every baseline id
});
```

- [ ] **Step 3: 실행** — `npx vitest run tests/conceptIdBaseline.test.ts` → PASS(현재 상태에서 통과해야 한다).

- [ ] **Step 4: 커밋** — `test: pin baseline concept IDs before adding the sixth subject`

---

### Task 2: 파서가 6번째 과목과 공백 코드를 받아들이게 하기

**Files:**
- Modify: `scripts/parse-curriculum.mjs:5-11` (`SUBJECT_DEFS`), `:85` (`parseStandardRefs` 토큰 정규식), `:217-222` (과목 구분), `:467-477` (불변값)
- Modify: `scripts/parse-curriculum.d.mts` (새 export 타입)
- Modify: `src/types/curriculum.ts:1-8`
- Create: `tests/parserSubjectSix.test.ts`

**Interfaces:**
- Produces:
  - `SubjectId`에 `'computer-systems'`, `SubjectCode`에 `'SYS'` 추가.
  - `SUBJECT_DEFS['6'] = { id: 'computer-systems', number: '06', code: 'SYS', short: 'sys' }`.
  - `export const CURRICULUM_INVARIANTS = { subjects: 5, units: 22, standards: 98 }` (이 Task에서는 값 유지, Task 4에서 6/26/115로 바꾼다). 불변값 검사는 이 상수를 쓴다.
  - 과목 구분: 부제목 줄에서 `/\s*·\s*단원\s*\d+개.*$/`를 지운 나머지 전체.
  - 성취기준 참조 토큰: 쉼표로 나눈 뒤 `/^(.+?)(?:\s+(연계))?$/`로 코드와 `연계`를 분리.

- [ ] **Step 1: 실패 테스트 작성** — `validateInvariants: false`로 작은 합성 마크다운을 파싱한다.

```ts
it('keeps the full vocational category string', () => {
  // '## 6. 컴퓨터 시스템 일반' 다음 줄 '정보·통신 전문 교과 · 전공 일반 과목 · 단원 1개 · 성취기준 2개 · 세부 개념 1개'
  expect(subject.category).toBe('정보·통신 전문 교과 · 전공 일반 과목');
  expect(subject).toMatchObject({ id: 'computer-systems', number: '06', code: 'SYS' });
});
it('keeps existing category parsing', () => {
  // '일반 선택 과목 · 단원 5개 · ...' → '일반 선택 과목'
});
it('parses standard codes that contain a space, alone, in lists, and with 연계', () => {
  // '- **[컴시 02-02]** ...', '- **[컴시 02-03]** ...'
  // '##### A. 논리 [컴시 02-02, 컴시 02-03 연계]'
  expect(group.standardRefs).toEqual([
    { code: '컴시 02-02', relation: 'direct' },
    { code: '컴시 02-03', relation: 'linked' },
  ]);
});
it('rejects an unknown spaced code', () => { /* '[컴시 02-99]' → toThrow */ });
it('prefixes new concept IDs with sys', () => { /* id startsWith 'sys-6-1-' */ });
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/parserSubjectSix.test.ts` → FAIL (`Unsupported subject number "6"`).

- [ ] **Step 3: 구현** — 위 Interfaces대로 파서와 타입을 고친다. 타입 추가로 `Record<SubjectId, …>`를 쓰는 곳에서 타입 오류가 나면, 이 Task에서는 컴파일만 되게 최소한으로 처리한다.
  - `curriculumMeta.ts`의 `SUBJECT_META['computer-systems']`는 `hasOfficialPdf: false`, 빈 `goals`인 자리 채움 항목으로 둔다.
  - `pdfCommentary/index.ts`의 `'computer-systems'` 분기는 빈 객체 `{}`를 반환한다.
  - 기존 테스트가 과목 목록을 순회하다 자리 채움 항목 때문에 실패하면, 그 테스트를 생성 데이터에 실제로 있는 과목만 순회하도록 바꾼다(이 Task에서는 생성 데이터에 6번째 과목이 아직 없다).
  - 실제 데이터는 Task 5에서 채운다.

- [ ] **Step 4: 실행** — `npx vitest run` 전체 → PASS. `npm run typecheck` → 0 오류.

- [ ] **Step 5: 커밋** — `feat(parser): support sixth subject, vocational category, and spaced standard codes`

---

### Task 3: 정보과학 원문 반영

**Files:**
- Modify: `src/data/curriculumMeta.ts` (출처 상수, `SUBJECT_META['info-science']`, `UNIT_META['5-1'..'5-4']`, `:9-11`, `:71`)
- Modify: `src/data/pdfCommentary/info-science.ts`
- Modify: `src/components/Layout.tsx:174`, `src/pages/GuidePage.tsx:202-209`
- Modify: `tests/curriculumParser.test.ts:24-40` (상수), `:210` (`normalizeStandardText`), `:456-560` (원문 검증), `tests/routingAndSearch.test.tsx:572-616`

**Interfaces:**
- Produces (`src/data/curriculumMeta.ts`):
  - `export const SUBJECT_CITATIONS: Record<SubjectId, string>` — Global Constraints의 문구. `computer-systems` 값도 이 Task에서 넣는다.
  - `SUBJECT_META['info-science'].hasOfficialPdf === true`, `sourceCitation === SUBJECT_CITATIONS['info-science']`.
  - 모든 단원 메타의 `sourceCitation`은 `SUBJECT_CITATIONS[subjectId]`에서 온다.

- [ ] **Step 1: 테스트 먼저 고치기**
  - `OFFICIAL_PDF_STANDARDS`에 [12정과01-01]~[12정과04-05] 18개를 `docs/정보과학 교육과정.pdf` 5~7쪽 원문 그대로 추가한다(합계 98).
  - `PDF_SUBJECT_IDS`에 `'info-science'`를 넣는다. 출처는 `SUBJECT_CITATIONS[subjectId]`와 비교한다.
  - `normalizeStandardText`가 `[·⋅‧･]`를 같은 문자로 바꾸게 한다.
  - 정보과학 전용 검증을 추가한다.

```ts
it('info-science has official commentary counts from the PDF', async () => {
  const c = await loadSubjectCommentary('info-science');
  expect(['5-1','5-2','5-3','5-4'].map(u => Object.keys(c[u].standards).length)).toEqual([2, 1, 3, 1]);
  expect(['5-1','5-2','5-3','5-4'].map(u => c[u].considerations.length)).toEqual([2, 3, 4, 4]);
  expect(Object.keys(c['5-3'].standards)).toEqual(['12정과03-02', '12정과03-04', '12정과03-05']);
});
```

  - 원문 단원 수 단언 `18` → `22`, 원문 성취기준 `80` → `98`.
  - 정보과학 "미수록" 검증 블록(현재 `:532` 이후)을 삭제한다.
  - `routingAndSearch.test.tsx`의 `/unit/5-1`이 보강 예정 안내 대신 해설 아코디언과 고려 사항을 보여 주도록 바꾼다.

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/curriculumParser.test.ts tests/routingAndSearch.test.tsx` → FAIL.

- [ ] **Step 3: 데이터 채우기**
  - **성격**: 정보과학 PDF 1쪽의 과목 고유 문단(2문단)만 넣는다.
  - **목표**: 2쪽의 세부 목표 (1)~(4)만 넣는다.
  - 단원별 핵심 아이디어와 내용 요소(3~4쪽).
  - 해설 7건과 고려 사항(5~8쪽). 쪽을 넘어가는 문장은 이어 붙인다.
  - `pdfNotice`와 "추후 보강 예정" 문구를 데이터에서 지운다. `Layout.tsx:174`, `GuidePage.tsx:202-209`의 출처·수록 범위 문구는 과목 수를 하드코딩하지 말고 `curriculumStats`와 `SUBJECT_CITATIONS`로 만든다.

- [ ] **Step 4: 실행** — 전체 테스트 PASS, `npm run typecheck` 0 오류. `grep -rn "추후 보강" src tests` 결과가 0줄.

- [ ] **Step 5: 커밋** — `feat(curriculum): add official info-science commentary and per-subject citations`

---

### Task 4: 컴퓨터 시스템 일반 교육과정 데이터와 세부 개념

**Files:**
- Modify: `docs/정보과_과목별_단원별_주요개념_정리.md` (제목, 3~6행 요약, 일러두기 10·12·14행, 전체 구성 표 23~49행, 새 `## 6.` 섹션, 참고한 자료)
- Modify: `scripts/parse-curriculum.mjs` (`CURRICULUM_INVARIANTS` → `{ subjects: 6, units: 26, standards: 115 }`)
- Modify: `src/data/concept-id-lock.json` (`--update-lock`으로만 갱신)
- Modify: `tests/curriculumParser.test.ts` (불변값 `:216-224`, `allNotes` 길이 `:314`, `OFFICIAL_PDF_STANDARDS` +17 = 115)
- Create: `tests/conceptLock.test.ts`

**Interfaces:**
- Consumes: Task 2 파서, Task 3 `OFFICIAL_PDF_STANDARDS`와 정규화.
- Produces:
  - 생성 데이터에 과목 `computer-systems`, 단원 `6-1`~`6-4`, 성취기준 17개(코드 `컴시 01-01`…`컴시 04-05`).
  - 새 개념 ID는 모두 `sys-6-` 접두어로 시작하고 잠금 파일에 기록된다.

- [ ] **Step 1: 테스트 먼저 고치기**
  - 불변값을 6/26/115로 바꾼다.
  - `OFFICIAL_PDF_STANDARDS`에 [컴시 01-01]~[컴시 04-05] 17개를 `docs/컴퓨터 시스템 일반 교육과정.pdf` 2~4쪽 원문 그대로 추가한다.
  - 새 테스트를 작성한다.

```ts
it('every generated concept ID is recorded in the lock file', () => {
  for (const c of getAllConcepts()) expect(lock.entries[c.id], c.id).toEqual({ unitId: c.unitId, title: c.title });
});
it('computer-systems units have the official structure', () => {
  const s = getSubjectById('computer-systems')!;
  expect(s.category).toBe('정보·통신 전문 교과 · 전공 일반 과목');
  expect(s.units.map(u => [u.id, u.standards.length])).toEqual([['6-1',3],['6-2',3],['6-3',6],['6-4',5]]);
  expect(s.conceptCount).toBeGreaterThanOrEqual(50);
  expect(s.conceptCount).toBeLessThanOrEqual(80);
  expect(s.units.flatMap(u => u.groups.flatMap(g => g.concepts)).every(c => c.id.startsWith('sys-6-'))).toBe(true);
});
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/curriculumParser.test.ts tests/conceptLock.test.ts` → FAIL.

- [ ] **Step 3: 개념 정리 문서에 `## 6. 컴퓨터 시스템 일반` 섹션 작성** — 기존 과목 섹션과 같은 형식으로 쓴다.
  - 부제목 줄: `정보·통신 전문 교과 · 전공 일반 과목 · 단원 4개 · 성취기준 17개 · 세부 개념 N개`
  - 각 단원: `#### 성취기준`(원문 그대로) → `#### 세부 개념` → `##### A. 묶음명 [컴시 0X-0Y]` → 표.
  - 근거·수준 기준은 설계서 4.4를 따른다.
  - 6-3 단원에 `> ※` 메모를 하나 단다. 내용: [컴시 03-02] 원문의 "프로세서"는 학습 요소 "프로세스 관리"에 해당하며, 세부 개념은 "프로세스"로 적었다.
  - 단원당 10~20개, 과목 합계 50~70개로 쓴다.
  - 설계서 4.4·5절이 1단계 세부 개념으로 보장하라고 한 원문 요소를 빠짐없이 넣는다: 이진 곱셈·나눗셈, 동영상 표현, 공개 소프트웨어 활용, 로그인 과정, 관리자 기능, 네트워크 설정, 듀얼 부팅·가상 머신·WSL.

- [ ] **Step 4: 문서 머리말 갱신**
  - 제목을 6과목을 포괄하는 이름으로 바꾼다. 예: "고등학교 정보 관련 6개 과목 과목별·단원별 주요 개념 정리"
  - 요약 줄, 일러두기 범위(전문교과 포함)를 고친다. 명시 정의에 "학습 요소(전문교과)"를 추가한다.
  - 14행 한계 문구를 "성취기준 문구는 고시 원문 PDF와 대조함"으로 바꾼다.
  - 전체 구성 표에 4행과 합계를 반영하고, 참고한 자료에 PDF 2종을 추가한다.

- [ ] **Step 5: 잠금 갱신과 데이터 빌드** — `node scripts/parse-curriculum.mjs --update-lock`을 실행한다. 이어서 `git diff --stat src/data/concept-id-lock.json`으로 추가만 있는지 확인한다(삭제 0줄).

- [ ] **Step 6: 실행** — 전체 테스트 PASS(Task 1 스냅숏 포함). `npm run typecheck` 0 오류.

- [ ] **Step 7: 커밋 두 개로 나누기**
  - ① 세부 개념 초안만: `docs(curriculum): draft computer systems concepts for teacher review`. 커밋 메시지 본문에 "교사 검토 대기"를 적는다.
  - ② 나머지: `feat(curriculum): add computer systems subject data and invariants 6/26/115`

---

### Task 5: 전문교과형 메타 데이터와 원문 고려 사항

**Files:**
- Modify: `src/types/curriculum.ts:102-126`
- Modify: `src/data/curriculumMeta.ts` (`SUBJECT_META['computer-systems']`, `UNIT_META['6-1'..'6-4']`)
- Create: `src/data/pdfCommentary/computer-systems.ts`
- Modify: `src/data/pdfCommentary/index.ts` (Task 2의 임시 분기를 실제 import로)
- Modify: `tests/curriculumParser.test.ts` (원문 단원 검증을 유형별로 분기)

**Interfaces:**
- Produces (`src/types/curriculum.ts`):
  - `export type CurriculumKind = 'general' | 'vocational';`
  - `UnitCurriculumMeta`에 `kind?: CurriculumKind`(없으면 `general`), `learningElements?: string[]` 추가.
  - `SubjectMeta`에 `kind?: CurriculumKind` 추가.
  - `export function getCurriculumKind(meta: { kind?: CurriculumKind } | undefined): CurriculumKind` — `src/data/curriculumMeta.ts`에 둔다.
- 전문교과 데이터 규칙:
  - `coreIdeas: []`, `contentElements: { knowledge: [], process: [], attitude: [] }`.
  - 학습 요소는 PDF 2쪽 표 그대로. 개수는 3/3/6/5.
  - 해설 `standards: {}`.
  - 고려 사항은 `considerations`에 원문 그대로, 앞의 `[컴시 02-02]` 같은 접두어까지 포함한다. 6-1 0건, 6-2 2건, 6-3 0건, 6-4 1건.
  - 성격은 PDF 1쪽 두 문단 모두. 목표는 세부 목표 첫째~넷째 4개.

- [ ] **Step 1: 테스트 먼저 고치기** — 원문 단원 루프를 `getCurriculumKind(unitMeta)`로 나눈다.
  - `general`(22단원): 기존 단언을 그대로 둔다.
  - `vocational`(4단원): 아래처럼 검증한다.

```ts
expect(unitMeta.learningElements!.length).toBeGreaterThan(0);
expect(Object.keys(commentary.standards)).toHaveLength(0);
// considerations per unit: 6-1:0, 6-2:2, 6-3:0, 6-4:1
expect(commentary.considerations[0]).toMatch(/^\[컴시 0\d-0\d\]/); // when present
expect(SUBJECT_META['computer-systems'].kind).toBe('vocational');
expect(SUBJECT_META['computer-systems'].goals).toHaveLength(4);
```

  - 원문 단원 수 단언을 `22`에서 `26`으로 바꾼다.

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/curriculumParser.test.ts` → FAIL.

- [ ] **Step 3: 구현** — 위 Interfaces와 데이터 규칙대로 채운다. `computer-systems.ts`는 기존 해설 모듈처럼 동적 import로만 불러온다.

- [ ] **Step 4: 실행** — 전체 테스트 PASS, typecheck 0 오류.

- [ ] **Step 5: 커밋** — `feat(curriculum): add vocational metadata and computer systems considerations`

---

### Task 6: 화면 분기, 동적 수치, 검색

**Files:**
- Modify: `src/pages/SubjectPage.tsx:18, 67, 147-158`
- Modify: `src/pages/UnitPage.tsx` (메타·해설 렌더 부분 `:194-376`)
- Modify: `src/pages/HomePage.tsx:24-46, 189`, `src/pages/LabsDirectoryPage.tsx:46`, `src/pages/GuidePage.tsx:75, 186`
- Modify: `src/data/curriculum.ts:117-177` (`searchConcepts`)
- Modify: `tests/routingAndSearch.test.tsx:501, 531` 외 신규 테스트

**Interfaces:**
- Consumes: Task 5 `getCurriculumKind`, `learningElements`.
- Produces: `export function compactStandardCode(code: string): string` (`src/data/curriculum.ts`) — 모든 공백을 제거한다. 검색은 질의와 색인 양쪽에 이 함수를 적용해 비교한다.

- [ ] **Step 1: 실패 테스트 작성**

```ts
it('unit select lists 27 options (all + 26 units)', ...);            // :501, :531의 23 → 27
it('vocational unit 6-1 shows learning elements and the no-commentary notice', () => {
  // '학습 요소' 목록 3개, 안내 '이 과목 원문에는 이 단원의 성취기준 해설과 적용 시 고려 사항이 없습니다.'
  // '핵심 아이디어', '내용 요소', '공식 성취기준 해설' 제목이 없음
});
it('vocational unit 6-2 shows two considerations and the no-standard-commentary notice', () => {
  // 안내 '이 과목 원문에는 성취기준 해설이 없습니다.'
});
it('subject page unit cards for computer-systems use learning elements and label 개념 백과 · 학습 요소', ...);
it('search finds the same concepts for 컴시01-01 and 컴시 01-01', ...);
it('home and labs directory show subject count from data (6)', ...);  // '5개 과목' 문자열이 없음
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/routingAndSearch.test.tsx` → FAIL.

- [ ] **Step 3: 구현** — 설계서 4.2와 4.6대로 고친다.
  - 일반형 화면은 그대로 둔다.
  - 전문교과형 화면은 학습 요소, 성취기준, 고려 사항(있을 때만)을 보여 준다.
  - 원문 부재 안내는 위 두 문구를 정확히 쓴다.
  - 해설 모듈 로딩 실패 시 보여 주는 기존 오류 상태와 원문 부재 안내가 서로 다른 문구여야 한다.
  - `GuidePage.tsx:75` 명시 기준에 "학습 요소(전문교과)"를 넣는다. `:186` 읽기 자료 설명에 운영체제·리눅스 개념이 1단계에서 읽기 자료임을 반영한다.

- [ ] **Step 4: 실행** — 전체 테스트 PASS, typecheck 0 오류. `grep -rn "5개 과목\|22개 단원\|98개" src` 결과가 0줄.

- [ ] **Step 5: 커밋** — `feat(ui): render vocational units, data-driven counts, and spaceless code search`

---

### Task 7: 기존 랩 연결과 관련 개념

**Files:**
- Modify: `src/data/conceptLabMap.ts`
- Modify: `src/labs/registry.ts` (`compression-lab` `:101-155`, `network-lab` `:337-368`, `programming-basics-lab` `:370-419`의 `subjectIds`·`unitIds`)
- Modify: `src/data/relatedConcepts.ts`
- Modify: `tests/labRegistry.test.ts:73-79, 117-134, 298-307, 493-495`, `tests/curriculumParser.test.ts:551`

**Interfaces:**
- Consumes: Task 4가 만든 `sys-6-1-*`, `sys-6-2-*` 개념 ID(잠금 파일에서 확인).
- 매핑 규칙(설계서 4.5): 개념 단위 `direct`만 쓴다. 대상은 아래와 같다.
  - 문자·그림 표현 → `compression-lab`/`digital-bits`
  - 소리 표본화·양자화 → `compression-lab`/`lossless-vs-lossy`
  - 실수 표현과 오차 → `programming-basics-lab`/`types-and-arrays`
  - 유무선·네트워크 구성 → `network-lab`/`wired-wireless`
  - 프로토콜·패킷 송수신·라우팅 → `network-lab`/`packet-routing`
  - 그 밖의 6-1~6-4 개념은 매핑하지 않는다(`none`). 논리 연산 포함.
- 레지스트리: 위 세 랩의 `subjectIds`에 `'computer-systems'`를 넣는다. `unitIds`에는 실제 연결된 단원만 넣는다(`compression-lab`·`programming-basics-lab` → `6-1`, `network-lab` → `6-2`).
- 관련 개념: 설계서 4.4의 겹치는 개념(1-1 네트워크·프로토콜, 1-2 문자·이미지·소리 표현, 1-3 실수 오차, 2-1 명제 논리)과 새 과목 개념을 묶는다. 1-2와 진법·이진 연산은 묶지 않는다.

- [ ] **Step 1: 테스트 먼저 고치기**
  - `ALL_SUBJECT_IDS`를 6개로 바꾼다.
  - 매핑 수 `272`/`115` 고정 단언은 데이터에서 계산한 불변식으로 바꾼다: `ready direct+group + none === 전체 개념 수`, 고아 매핑 0건.
  - `RELATED_CONCEPT_GROUPS` 길이 단언을 새 값으로 바꾼다.
  - 새 테스트를 추가한다.

```ts
it('computer-systems direct mappings land on the exact preset', () => {
  // 실수 표현 개념 → { labId: 'programming-basics-lab', presetId: 'types-and-arrays' }
  // ConceptRow CTA href includes 'preset=types-and-arrays' and 'concept=<id>'
});
it('no 6-3 or 6-4 concept is mapped, and logic concepts in 6-2 are unmapped', ...);
it('every lab whose concepts map into computer-systems lists the subject and unit in the registry', ...);
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/labRegistry.test.ts` → FAIL.

- [ ] **Step 3: 구현** — 위 규칙대로 매핑·레지스트리·관련 개념을 추가한다. 단원 카드를 연결 프리셋으로 여는 개선은 선택 사항이다(설계서 9절). 하지 않는다면 그대로 둔다.

- [ ] **Step 4: 실행** — 전체 테스트 PASS, typecheck 0 오류.

- [ ] **Step 5: 커밋** — `feat(mapping): link computer systems concepts to existing labs where presets fit`

---

### Task 8: 예산 확인, readme, 최종 검증

**Files:**
- Modify: `readme.md:3-7, 18` (과목·단원·성취기준·개념·연계 수치)
- Modify (필요할 때만): `vite.config.ts` (`build.rollupOptions.output.manualChunks`)

- [ ] **Step 1: 빌드와 예산** — `npm run build`와 `npm run check:budget`을 실행한다. 출력에서 진입 JS와, 가장 큰 청크 5개의 gzip 크기를 기록한다.

- [ ] **Step 2: 55KB 대응(필요할 때만)** — 55KB를 넘는 청크가 있으면 `manualChunks`로 `src/data/generated/curriculum.json`, `src/data/curriculumMeta.ts`, `src/content/labMissions.ts`를 각각 별도 청크로 나눈다. 그 뒤 Step 1을 다시 실행한다.

- [ ] **Step 3: readme 수치 갱신** — 수치는 `src/data/generated/curriculum-stats.json`과 레지스트리에서 계산한 값으로 쓴다.

- [ ] **Step 4: 전체 검증**
  - `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget` 모두 통과.
  - `grep -rn "추후 보강\|5개 과목\|2차 자료에서 확인" src docs/정보과_과목별_단원별_주요개념_정리.md readme.md` 결과가 0줄.
  - `npm run dev`로 띄워 `#/subject/computer-systems`, `#/unit/6-1`, `#/unit/6-2`, `#/unit/5-1`, `#/curriculum`(검색 `컴시01-01`), `#/labs`(SYS 필터)를 1280×800과 768×1024에서 확인한다. 콘솔 오류 0건, 가로 넘침 0건이어야 한다. 확인할 수 없는 환경이면 확인하지 못했다고 보고한다.

- [ ] **Step 5: 커밋** — `chore: update readme stats and verify phase 1 budgets`

- [ ] **Step 6: 보고** — 아래 항목을 보고한다.
  - 테스트 통과 수
  - 청크 크기 표
  - 기존 387개 ID 스냅숏 통과 여부
  - 새 개념 수(명시/확장, 기본/심화)
  - 매핑된 새 개념 수와 `none` 수
  - 교사 검토 대기 커밋 SHA(Task 4 ①)
