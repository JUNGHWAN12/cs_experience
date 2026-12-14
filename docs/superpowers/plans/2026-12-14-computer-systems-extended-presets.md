# 컴퓨터 시스템 일반 3단계 (확장 프리셋 4개) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `os-resource-lab`에 확장 프리셋 3개(교착 상태, 메모리 배치·단편화, 페이지 교체)를, `linux-terminal-lab`에 확장 시나리오 1개(관리자 작업)를 추가하고 개념 9개를 연결한다.

**Architecture:**
- 공유 파일(레지스트리·미션·매핑·공통 테스트·`os-resource-lab/index.tsx`)은 Task 1에서 한 번에 바꾼다.
- 각 확장 프리셋은 자기 엔진 파일과 프리셋 컴포넌트만 가지므로, Task 2~5는 병렬로 진행한다.
- Task 6에서 합치고 검증한다.

**Tech Stack:** Vite 6, React 19, TypeScript strict, Tailwind v4, Vitest + Testing Library. 새 런타임 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-12-14-computer-systems-extended-presets-design.md` (선행: `docs/superpowers/specs/2026-12-14-computer-systems-subject-design.md` 5절)

## Global Constraints

- **랩 계약**: `LabRuntimeProps`를 연동한다(`resetSignal`, `seed`, `initialParams`, `onParamsChange`, `onSummaryChange`, 단계형이면 `onPlaybackChange`). 기존 CPU·디스크 프리셋(`src/labs/os-resource-lab/presets/`)과 터미널 프리셋의 방식을 따른다.
- **프리셋 ID**: 모두 `tier: 'extended'`이며 정확히 아래와 같다.
  - `os-resource-lab`: `deadlock`, `memory-placement`, `page-replacement`
  - `linux-terminal-lab`: `admin-tasks`
- **청크 크기**: 프리셋 컴포넌트는 `React.lazy`로 따로 불러오고, 각 청크는 60KB gzip 이하로 한다. 진입 JS는 90KB gzip 이하를 유지한다(현재 84.97KB).
- **디자인**:
  - 중립 팔레트와 단일 강조색 `#1a4be0`, 보조 텍스트 `#595959`를 쓴다.
  - 조작 요소는 44×44px 이상이며 키보드로 조작할 수 있고 포커스 링이 보여야 한다.
  - 상태를 색만으로 구분하지 않는다(글자·기호를 함께 표시).
  - `prefers-reduced-motion`을 존중한다.
- **터미널 안전 경계**(2단계와 같음):
  - 실제 명령을 실행하지 않는다.
  - `onParamsChange`·`?p=`·요약·인쇄에는 `scenarioId`와 시드만 담는다.
  - 명령·이력·파일 상태를 저장하거나 공유하지 않으며, `localStorage`를 쓰지 않는다.
- **문구**: 학생 화면 문구는 한국어로 쓰고, `M1`~`M5`는 노출하지 않는다.
- **완료 조건**: 매 Task가 끝날 때 `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget`가 모두 통과해야 커밋한다.

## Review Focus

1. **교착 상태: 프로세스를 모두 종료하거나 같은 프로세스를 두 번 종료** → 예외 없이 빈 그래프나 같은 그래프를 돌려준다. (Task 2 테스트)
2. **메모리 배치: 요청이 어떤 분할보다 큼, 요청이 0 이하, 숫자가 아닌 입력** → 실패 목록에 넣거나 한국어 오류를 `role="alert"`로 보여 준다. 화면이 깨지지 않는다. (Task 3 테스트)
3. **페이지 교체: 빈 참조열, 0~9 밖의 값, 30개 초과, 프레임 수 1과 7** → `parseReferenceString`이 오류를 돌려준다. 프레임 수는 1~7만 허용하며 경계값에서도 정상 동작한다. (Task 4 테스트)
4. **터미널: 일반 사용자가 `apt install`, `shutdown`을 `sudo` 없이 실행, 또는 종료 후 명령 입력** → 권한 오류를 보여 주고 상태를 바꾸지 않는다. 종료 후에는 입력을 받지 않는다. (Task 5 테스트)
5. **초기화·링크 재현** → 네 프리셋 모두 `resetSignal`이 바뀌면 `defaultParams`로 돌아간다. 공유 링크로 열면 같은 시나리오·설정으로 열린다. (각 Task의 UI 테스트)

## 실행 순서

```
Task 1 ─┬─ Task 2 (deadlock)          ─┐
        ├─ Task 3 (memory-placement)  ─┤
        ├─ Task 4 (page-replacement)  ─┼─ Task 6
        └─ Task 5 (admin-tasks)       ─┘
```

Task 2~5는 각자의 Files 목록에 있는 파일만 고친다. 미션 문구를 UI에 맞춰야 할 때만 `src/content/labMissions.ts`의 자기 프리셋 블록을 고칠 수 있다.

---

### Task 1: 공유 뼈대

**Files:**
- Modify:
  - `src/labs/registry.ts`: `os-resource-lab` 프리셋 3개, `linux-terminal-lab` 프리셋 1개 추가
  - `src/content/labMissions.ts`: 미션 8개 추가
  - `src/data/conceptLabMap.ts`: 9개 매핑 추가
- Modify: `src/labs/os-resource-lab/index.tsx`
  - `presetId`에 따라 프리셋 4개를 `React.lazy`로 고른다.
  - `aria-label`은 프리셋 이름으로 한다.
  - 알 수 없는 ID는 `cpu-scheduling`으로 처리한다.
- Create: `src/labs/os-resource-lab/presets/DeadlockPreset.tsx`, `MemoryPlacementPreset.tsx`, `PageReplacementPreset.tsx`
  - 자리 채움 컴포넌트다. `LabRuntimeProps`를 받아 프리셋 이름만 보여 준다.
- Modify: `tests/labRegistry.test.ts`
  - 미션 수 단언 `104`를 `112`로 바꾼다(456·462줄).
  - `SYSTEMS_MAPPINGS`에 9개 매핑을 추가한다.
  - 371줄의 "32 phase-2 concepts" 단언은 2단계 프리셋 6개 범위로 한정해서 유지한다.
  - 아래 새 테스트를 추가한다.

**Interfaces:**
- Produces:
  - **레지스트리 항목**(모두 `tier: 'extended'`):
    - `deadlock`: 이름 `교착 상태와 자원 할당 그래프`, `defaultParams: { scenario: 'classic-cycle' }`
    - `memory-placement`: 이름 `메모리 배치 전략과 단편화`, `defaultParams: { strategy: 'first', mode: 'variable', workload: 'classic' }`
    - `page-replacement`: 이름 `페이지 교체 알고리즘`, `defaultParams: { algorithm: 'FIFO', frames: 3, workload: 'classic' }`
    - `admin-tasks`: 이름 `압축·검색·설치와 시스템 종료`, `defaultParams: { scenarioId: 'admin-tasks' }`
  - **미션 ID**: `<presetId>-m1`, `<presetId>-m2`
  - **매핑**(`DIRECT_CONCEPT_MAP`):
    - `sys-6-3-gyochak-sangtae` → `os-resource-lab`/`deadlock`
    - `sys-6-3-baechi-jeonryak`, `sys-6-3-danpyeonhwa` → `os-resource-lab`/`memory-placement`
    - `sys-6-3-peiji-gyoche-algorijeum`, `sys-6-3-gasanggieok-jangchi`, `sys-6-3-banip-gibeopgwa-gyoche-jeonryak` → `os-resource-lab`/`page-replacement`
    - `sys-6-4-pail-apchukgwa-mukgi`, `sys-6-4-peurogeuraem-seolchiwa-pail-wichi-geomsaek`, `sys-6-4-rogeuaut-jongryo-jaebuting` → `linux-terminal-lab`/`admin-tasks`
  - **임시 동작**: `linux-terminal-lab/index.tsx`는 지금 알 수 없는 프리셋을 `file-basics`로 처리하므로, Task 5 전까지 `admin-tasks`는 파일 기본 시나리오로 열린다. Task 1에서는 이 파일을 고치지 않는다.

- [ ] **Step 1: 실패 테스트 작성** (`tests/labRegistry.test.ts`)

```ts
it('adds the 4 phase-3 extended presets', () => {
  const ids = (labId: string) => getLabById(labId)!.presets.map((p) => [p.id, p.tier]);
  expect(ids('os-resource-lab')).toEqual([
    ['cpu-scheduling', 'core'], ['disk-scheduling', 'core'],
    ['deadlock', 'extended'], ['memory-placement', 'extended'], ['page-replacement', 'extended'],
  ]);
  expect(ids('linux-terminal-lab')).toEqual([
    ['file-basics', 'core'], ['users-permissions', 'core'], ['admin-tasks', 'extended'],
  ]);
});
it('maps exactly 50 of the 71 computer-systems concepts', () => {
  const sys = getAllConcepts().filter((c) => c.subjectId === 'computer-systems');
  expect(sys).toHaveLength(71);
  expect(sys.filter((c) => resolveConceptLab(c).matchLevel !== 'none')).toHaveLength(50);
});
```

- [ ] **Step 2: 실패 확인**: `npx vitest run tests/labRegistry.test.ts` → FAIL
- [ ] **Step 3: 구현**
  - 위 Interfaces대로 구현한다.
  - 미션 8개는 설계서의 "겨냥 오개념"을 바탕으로 쓴다. 예: `page-replacement-m2` "참조열 1 2 3 4 1 2 5 1 2 3 4 5를 FIFO로 실행하면서 프레임을 3개에서 4개로 늘려 보세요. 페이지 부재가 어떻게 달라지나요?"
- [ ] **Step 4: 통과 확인**: 전체 명령 4개가 통과한다.
- [ ] **Step 5: 커밋**: `feat(labs): register phase-3 extended presets with missions and mappings`

---

### Task 2: 교착 상태 프리셋 (`deadlock`)

**Files:**
- Create: `src/labs/os-resource-lab/deadlock.ts`
- Modify: `src/labs/os-resource-lab/presets/DeadlockPreset.tsx`
- Test: `tests/labs/osDeadlock.test.ts`, `tests/labs/osDeadlockUi.test.tsx`

**Interfaces (`deadlock.ts`):**

```ts
export interface Rag {
  processes: string[];                                  // 'P1'..'P4'
  resources: { id: string; instances: number }[];       // 'R1'..'R3', instances 1..3
  requests: [process: string, resource: string][];      // P → R
  assignments: [resource: string, process: string][];   // R → P (같은 쌍 반복 = 인스턴스 여러 개)
}
export type DeadlockScenario = 'classic-cycle' | 'cycle-no-deadlock' | 'safe';
export const DEADLOCK_SCENARIOS: Readonly<Record<DeadlockScenario, Rag>>;
export function findCycle(g: Rag): string[] | null;      // 노드 ID를 순환 순서대로, 가장 작은 프로세스부터
export function detectDeadlock(g: Rag): { finishOrder: string[]; deadlocked: string[] };
export function terminate(g: Rag, process: string): Rag; // 프로세스와 그 요청·할당 간선 제거
```

- **판정 알고리즘(그래프 축소)**:
  1. 가용 인스턴스 = 자원별 `instances` − 할당 수.
  2. 끝나지 않은 프로세스 중, 모든 요청을 가용 인스턴스로 만족할 수 있는 번호가 가장 작은 프로세스를 끝낸다.
  3. 끝낸 프로세스의 할당을 반환하고 2번을 다시 처음부터 찾는다.
  4. 더 이상 끝낼 프로세스가 없으면 남은 프로세스가 `deadlocked`다.
- **시나리오**:
  - `classic-cycle`: P1이 R1을 갖고 R2를 요청하고, P2가 R2를 갖고 R1을 요청한다. R1·R2는 인스턴스 1개씩이다.
  - `cycle-no-deadlock`: R1·R2는 인스턴스 2개씩이다.
    - P1은 R1을 요청한다.
    - R1은 P2·P3에 할당되어 있다.
    - P3는 R2를 요청한다.
    - R2는 P1·P4에 할당되어 있다.
  - `safe`: P1이 R1을 갖고 R2를 요청하며, R2는 비어 있다(인스턴스 1개). P2는 R1을 요청한다.

- [ ] **Step 1: 엔진 실패 테스트**

```ts
const S = DEADLOCK_SCENARIOS;
expect(findCycle(S['classic-cycle'])).toEqual(['P1', 'R2', 'P2', 'R1']);
expect(detectDeadlock(S['classic-cycle'])).toEqual({ finishOrder: [], deadlocked: ['P1', 'P2'] });
expect(findCycle(S['cycle-no-deadlock'])).toEqual(['P1', 'R1', 'P3', 'R2']);
expect(detectDeadlock(S['cycle-no-deadlock'])).toEqual({ finishOrder: ['P2', 'P1', 'P3', 'P4'], deadlocked: [] });
expect(findCycle(S.safe)).toBeNull();
expect(detectDeadlock(S.safe)).toEqual({ finishOrder: ['P1', 'P2'], deadlocked: [] });
expect(detectDeadlock(terminate(S['classic-cycle'], 'P1'))).toEqual({ finishOrder: ['P2'], deadlocked: [] });
const none = terminate(terminate(S['classic-cycle'], 'P1'), 'P2');
expect(detectDeadlock(none)).toEqual({ finishOrder: [], deadlocked: [] });
expect(terminate(none, 'P2')).toEqual(none);             // 없는 프로세스 종료는 변화 없음
expect(Object.isFrozen(S)).toBe(true);
```

- [ ] **Step 2: 실패 확인**: `npx vitest run tests/labs/osDeadlock.test.ts` → FAIL
- [ ] **Step 3: 엔진 구현**: 그래프 축소는 위 순서를 따른다. 순환 찾기는 노드 ID 사전순 DFS로 결정적으로 만든다.
- [ ] **Step 4: 통과 확인**: PASS
- [ ] **Step 5: UI 실패 테스트** (`osDeadlockUi.test.tsx`)
  - 시나리오 3개를 라디오로 고른다.
  - 그래프는 SVG로 그린다. 프로세스는 원, 자원은 사각형과 인스턴스 점으로 표시하고, 요청과 할당 간선은 화살표 모양과 텍스트 범례로 구분한다.
  - 순환이 있으면 순환 경로를 텍스트로 보여 준다. 판정 결과("교착 상태: P1, P2" 또는 "교착 상태 아님: 종료 순서 P2 → P1 → P3 → P4")는 `role="status"`로 알린다.
  - 프로세스마다 "종료" 버튼이 있고, 누르면 판정이 갱신된다.
  - 교착 상태의 네 가지 조건(상호 배제, 점유와 대기, 비선점, 순환 대기)을 표로 보여 준다. 현재 그래프에서 순환 대기가 성립하는지도 표시한다.
  - `onSummaryChange` 지표에는 시나리오, 순환 여부, 교착 프로세스 수, 종료한 프로세스를 넣는다.
  - `resetSignal`이 바뀌면 종료한 프로세스가 복원된다.
  - `onParamsChange`는 `{ scenario, terminated: string[] }`를 받는다.
- [ ] **Step 6: 실패 확인 → Step 7: UI 구현 → Step 8: 네 명령 통과, 청크 크기 기록**
- [ ] **Step 9: 커밋**: `feat(os-resource-lab): deadlock preset with resource allocation graph`

---

### Task 3: 메모리 배치·단편화 프리셋 (`memory-placement`)

**Files:**
- Create: `src/labs/os-resource-lab/memory-placement.ts`
- Modify: `src/labs/os-resource-lab/presets/MemoryPlacementPreset.tsx`
- Test: `tests/labs/osMemoryPlacement.test.ts`, `tests/labs/osMemoryPlacementUi.test.tsx`

**Interfaces (`memory-placement.ts`):**

```ts
export type FitStrategy = 'first' | 'best' | 'worst';
export type PartitionMode = 'variable' | 'fixed';
export interface PlacementStep { request: number; partition: number | null; holesAfter: number[] }
export interface PlacementResult {
  steps: PlacementStep[];
  failed: number[];
  holes: number[];               // 가변: 분할 자리별 남은 크기 / 고정: 쓰지 않은 분할 크기(원래 순서)
  internalFragmentation: number; // 고정 분할에서만 0보다 큼
  externalFragmentation: boolean;
}
export const CLASSIC_MEMORY: Readonly<{ partitions: readonly number[]; requests: readonly number[] }>; // [100,500,200,300,600], [212,417,112,426]
export function place(partitions: number[], requests: number[], strategy: FitStrategy, mode: PartitionMode): PlacementResult;
export function parseSizes(input: string): { ok: true; value: number[] } | { ok: false; error: string }; // 쉼표·공백 구분, 1~9999 정수, 1~8개
```

- **동률 규칙**: 크기가 같으면 번호가 작은 분할을 고른다.
- **외부 단편화**:
  - 가변 분할: 실패한 요청 중 하나라도 남은 공간 합계 이상이면 `true`다.
  - 고정 분할: 쓰지 않은 분할의 합계로 같은 판정을 한다.

- [ ] **Step 1: 엔진 실패 테스트**

```ts
const run = (s: FitStrategy, m: PartitionMode) => place([...CLASSIC_MEMORY.partitions], [...CLASSIC_MEMORY.requests], s, m);
expect(run('first', 'variable')).toMatchObject({ failed: [426], holes: [100, 176, 200, 300, 183], externalFragmentation: true });
expect(run('first', 'variable').steps.map((s) => s.partition)).toEqual([1, 4, 1, null]);
expect(run('best', 'variable')).toMatchObject({ failed: [], holes: [100, 83, 88, 88, 174], externalFragmentation: false });
expect(run('best', 'variable').steps.map((s) => s.partition)).toEqual([3, 1, 2, 4]);
expect(run('worst', 'variable')).toMatchObject({ failed: [426], holes: [100, 83, 200, 300, 276], externalFragmentation: true });
expect(run('best', 'fixed')).toMatchObject({ failed: [], holes: [100], internalFragmentation: 433 });
expect(run('first', 'fixed')).toMatchObject({ failed: [426], holes: [100, 300], internalFragmentation: 559, externalFragmentation: false });
expect(place([100], [1000], 'first', 'variable')).toMatchObject({ failed: [1000], externalFragmentation: false });
expect(parseSizes('212, 417 112').ok).toBe(true);
for (const bad of ['', '0', '-5', 'abc', '1,2,3,4,5,6,7,8,9', '10000']) expect(parseSizes(bad).ok).toBe(false);
```

- [ ] **Step 2: 실패 확인 → Step 3: 엔진 구현 → Step 4: 통과 확인**
- [ ] **Step 5: UI 실패 테스트** (`osMemoryPlacementUi.test.tsx`)
  - 전략 3개와 분할 방식 2개를 라디오로 고른다.
  - 분할 크기·요청 입력란은 `parseSizes`로 검사하고, 오류는 `role="alert"`로 보여 준다.
  - 메모리 막대 SVG의 각 칸에 "요청 212", "빈 공간 288", "내부 단편화 88" 같은 텍스트 라벨을 붙인다.
  - 재생 바(`onPlaybackChange`)로 요청을 하나씩 배치한다.
  - "전략 3개 비교" 표에 실패한 요청, 남은 공간 합계, 가장 큰 빈 공간, 내부 단편화를 보여 준다.
  - `onSummaryChange` 지표에는 실패 요청 수, 외부 단편화 여부, 내부 단편화 크기를 넣는다.
  - 공통: 초기화와 링크 재현이 동작한다.
- [ ] **Step 6: 실패 확인 → Step 7: UI 구현 → Step 8: 네 명령 통과, 청크 크기 기록**
- [ ] **Step 9: 커밋**: `feat(os-resource-lab): memory placement and fragmentation preset`

---

### Task 4: 페이지 교체 프리셋 (`page-replacement`)

**Files:**
- Create: `src/labs/os-resource-lab/page-replacement.ts`
- Modify: `src/labs/os-resource-lab/presets/PageReplacementPreset.tsx`
- Test: `tests/labs/osPageReplacement.test.ts`, `tests/labs/osPageReplacementUi.test.tsx`

**Interfaces (`page-replacement.ts`):**

```ts
export type ReplacementAlgorithm = 'FIFO' | 'LRU' | 'OPT';
export interface PageStep { page: number; frames: (number | null)[]; fault: boolean; evicted: number | null }
export interface PageResult { steps: PageStep[]; faults: number; hits: number }
export const CLASSIC_REFS: readonly number[]; // 7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1
export const BELADY_REFS: readonly number[];  // 1 2 3 4 1 2 5 1 2 3 4 5
export function simulatePaging(refs: number[], frameCount: number, algorithm: ReplacementAlgorithm): PageResult;
export function parseReferenceString(input: string): { ok: true; value: number[] } | { ok: false; error: string }; // 0~9, 1~30개
```

- **프레임 배치**: 새 페이지는 첫 빈 프레임에 넣는다. 빈 프레임이 없으면 희생 페이지가 있던 자리에 넣는다.
- **OPT 동률**: 앞으로 쓰이지 않는 페이지가 여러 개면, 가장 먼저 적재된 페이지를 고른다.
- **프레임 수**: 1~7만 허용하고, 범위를 벗어나면 예외를 던진다. UI에서는 이 범위만 고를 수 있다.

- [ ] **Step 1: 엔진 실패 테스트**

```ts
const f = (r: readonly number[], n: number, a: ReplacementAlgorithm) => simulatePaging([...r], n, a).faults;
expect([f(CLASSIC_REFS, 3, 'FIFO'), f(CLASSIC_REFS, 3, 'LRU'), f(CLASSIC_REFS, 3, 'OPT')]).toEqual([15, 12, 9]);
expect([f(BELADY_REFS, 3, 'FIFO'), f(BELADY_REFS, 4, 'FIFO')]).toEqual([9, 10]); // 벨레이디의 모순
expect([f(BELADY_REFS, 3, 'LRU'), f(BELADY_REFS, 4, 'LRU')]).toEqual([10, 8]);
expect(simulatePaging([...CLASSIC_REFS], 3, 'FIFO').steps[3]).toEqual({ page: 2, frames: [2, 0, 1], fault: true, evicted: 7 });
expect(simulatePaging([1, 1, 1], 1, 'LRU')).toMatchObject({ faults: 1, hits: 2 });
expect(f(CLASSIC_REFS, 7, 'FIFO')).toBe(6);                // 서로 다른 페이지 수 = 강제 부재
expect(() => simulatePaging([1], 0, 'FIFO')).toThrow();
for (const bad of ['', 'a', '10', '1 2 -3', Array(31).fill('1').join(' ')]) expect(parseReferenceString(bad).ok).toBe(false);
```

- [ ] **Step 2: 실패 확인 → Step 3: 엔진 구현 → Step 4: 통과 확인**
- [ ] **Step 5: UI 실패 테스트** (`osPageReplacementUi.test.tsx`)
  - 알고리즘 3개를 라디오로 고르고, 프레임 수(1~7)를 바꿀 수 있다.
  - 참조열은 "기본"·"벨레이디 예제"·직접 입력 중에서 고른다.
  - 단계 표에서 열은 참조 순서, 행은 프레임이다. 부재 칸에는 "부재"라는 글자 표시를, 교체된 페이지에는 "교체: 7" 같은 텍스트를 붙인다.
  - 재생 바로 한 단계씩 진행한다.
  - "프레임 수 1~7별 부재 횟수" 표를 세 알고리즘 모두에 대해 보여 준다. 프레임이 늘었는데 부재도 늘어난 칸에는 "벨레이디의 모순" 라벨을 단다.
  - 요구 페이징 설명: "처음 참조될 때 적재되어 빈 프레임에서도 부재가 생깁니다".
  - `onSummaryChange` 지표에는 페이지 부재 수, 적중 수, 부재율을 넣는다.
  - 공통: 초기화와 링크 재현이 동작한다.
- [ ] **Step 6: 실패 확인 → Step 7: UI 구현 → Step 8: 네 명령 통과, 청크 크기 기록**
- [ ] **Step 9: 커밋**: `feat(os-resource-lab): page replacement preset with Belady's anomaly`

---

### Task 5: 리눅스 관리자 작업 시나리오 (`admin-tasks`)

**Files:**
- Modify:
  - `src/labs/linux-terminal-lab/engine.ts`
  - `src/labs/linux-terminal-lab/scenarios.ts`
  - `src/labs/linux-terminal-lab/index.tsx`: `admin-tasks` 선택 처리
  - `src/labs/linux-terminal-lab/presets/TerminalPreset.tsx`: 종료 상태 표시
- Test: `tests/labs/linuxTerminalAdmin.test.ts`, `tests/labs/linuxTerminalPrivacy.test.tsx`(시나리오 하나 추가)

**Interfaces:**

```ts
export type ScenarioId = 'file-basics' | 'users-permissions' | 'admin-tasks';
// TerminalState에 추가
readonly power: 'on' | 'off';
readonly installed: readonly string[];        // 설치된 모의 패키지
export const MOCK_PACKAGES: readonly string[]; // ['tree', 'htop']
export function gzipSize(bytes: number): number; // Math.ceil(bytes / 2) + 20 (모의 압축 크기)
```

- **시작 상태**:
  - `student`로 로그인한 상태이고, 현재 경로는 `/home/student`다.
  - 홈 디렉터리: `report.txt`, `notes.txt`, `photos/a.png`, `photos/b.png`, `projects/app.py`
- **명령 목록**: 기본 명령과 아래 명령을 지원한다.
  - **묶기**:
    - `tar -cvf <이름>.tar <경로...>`
    - `tar -tvf <파일>`
    - `tar -xvf <파일> [-C <디렉터리>]`
    - tar 항목은 원본 경로와 내용을 담는 파일이고, 크기는 내용 크기의 합이다.
  - **압축**:
    - `gzip <파일>`: 원본을 `<파일>.gz`로 바꾸고, 크기는 `gzipSize(원본)`로 한다.
    - `gunzip <파일>.gz`: 원래 파일로 되돌린다.
  - **검색**:
    - `find <디렉터리> -name '<패턴>'`: `*`, `?` 와일드카드를 지원하고 결과를 경로 사전순으로 출력한다.
    - `which <명령>`: 지원 명령이면 `/usr/bin/<명령>`을 출력한다. 설치하지 않은 패키지면 출력 없이 오류 상태를 돌려준다.
  - **설치·제거**:
    - `sudo apt install <패키지>`, `sudo apt remove <패키지>`: `MOCK_PACKAGES` 안의 패키지만 설치·제거할 수 있다. 모의 진행 출력을 보여 주고 `/usr/bin/<패키지>`를 만든다.
    - 설치한 뒤 `tree`는 현재 디렉터리 트리를, `htop`은 "모의 실습에서는 화면을 열지 않습니다"를 출력한다.
  - **로그아웃·재부팅·종료**:
    - `logout`, `exit`: `loggedIn: false`로 바꾼다. 로그인 화면이 다시 나오고, `student`·`lab123`으로 로그인한다.
    - `sudo reboot`: 파일을 유지한 채 `loggedIn: false`로 바꾸고, "시스템을 다시 시작했습니다"를 출력한다.
    - `sudo shutdown -h now`, `sudo poweroff`: `power: 'off'`로 바꾼다. 이후 모든 입력은 오류를 돌려주고, UI는 입력란을 비활성화한 채 "시스템이 종료되었습니다. 초기화하면 다시 시작합니다."를 보여 준다.
    - `sudo shutdown -r now`는 reboot과 같게 처리한다.
- **`sudo` 규칙**:
  - `sudo <명령>`은 그 명령을 `root` 권한으로 실행하며, 비밀번호를 묻지 않는다.
  - 처음 한 번은 "실습에서는 sudo 비밀번호를 묻지 않습니다"를 출력한다.
  - `sudo` 없이 `apt`, `reboot`, `shutdown`, `poweroff`를 실행하면 상태는 바뀌지 않고 `권한이 없습니다. 관리자 권한이 필요하면 명령 앞에 sudo를 붙이세요.` 오류를 돌려준다.
- **명령 목록 표시**: `commandsFor('admin-tasks')`는 기본 명령에 `tar`, `gzip`, `gunzip`, `find`, `which`, `sudo`, `apt`, `logout`, `exit`, `reboot`, `shutdown`, `poweroff`, `tree`, `htop`을 더한 목록이다.
- **다른 시나리오 영향 없음**: 기존 두 시나리오에서는 위 명령이 지금처럼 "지원하지 않는 명령어"로 남는다.

- [ ] **Step 1: 엔진 실패 테스트** (`linuxTerminalAdmin.test.ts`). 상태를 바꾸는 호출은 결과의 `state`를 다음 호출에 넘긴다.

```ts
let s = createScenario('admin-tasks');
const run = (line: string) => { const r = runCommand(s, line); s = r.state; return r; };
expect(run('tar -cvf photos.tar photos').output).toEqual(['photos/', 'photos/a.png', 'photos/b.png']);
expect(run('tar -tvf photos.tar').output.join('\n')).toMatch('photos/a.png');
const before = s.files['/home/student/report.txt'];
run('gzip report.txt');
expect(s.files['/home/student/report.txt']).toBeUndefined();
expect(run('ls -l report.txt.gz').output[0]).toMatch(new RegExp(` ${gzipSize(new TextEncoder().encode((before as { content: string }).content).length)} report\\.txt\\.gz$`));
run('gunzip report.txt.gz');
expect(s.files['/home/student/report.txt']).toEqual(before);
expect(run("find /home/student -name '*.png'").output).toEqual(['/home/student/photos/a.png', '/home/student/photos/b.png']);
expect(run('which ls').output).toEqual(['/usr/bin/ls']);
expect(run('which tree').output).toEqual([]);
const denied = run('apt install tree');
expect(denied.error).toMatch('sudo');
expect(s.installed).toEqual([]);
expect(run('sudo apt install tree').error).toBeUndefined();
expect(run('which tree').output).toEqual(['/usr/bin/tree']);
expect(run('sudo apt install vim').error).toBeDefined();   // 목록 밖 패키지
expect(run('reboot').error).toMatch('sudo');
run('sudo reboot');
expect(s.loggedIn).toBe(false);
expect(s.files['/home/student/photos.tar']).toBeDefined();  // 파일 유지
s = login(s, 'student', 'lab123').state;
run('sudo shutdown -h now');
expect(s.power).toBe('off');
expect(run('ls').error).toBeDefined();
expect(runCommand(createScenario('file-basics'), 'tar -tvf x').error).toMatch('지원하지 않는 명령어');
```

- [ ] **Step 2: 실패 확인 → Step 3: 엔진 구현 → Step 4: 통과 확인**
- [ ] **Step 5: UI·개인정보 실패 테스트**
  - `linuxTerminalPrivacy.test.tsx`에 `admin-tasks` 케이스를 추가한다.
    - `sudo apt install tree`, `tar -cvf x.tar photos`를 실행한 뒤에도 `onParamsChange`의 마지막 인자는 `{ scenarioId: 'admin-tasks' }`뿐이어야 한다.
    - 요약 JSON에는 명령 문자열이 없어야 한다.
    - `localStorage.setItem`은 호출되지 않아야 한다.
  - 종료 뒤에는 입력란이 `disabled`이고 안내 문구가 보인다.
  - `resetSignal`이 바뀌면 `power: 'on'`인 초기 상태로 돌아간다.
- [ ] **Step 6: 실패 확인 → Step 7: UI 구현 → Step 8: 네 명령 통과, 청크 크기 기록**
- [ ] **Step 9: 커밋**: `feat(linux-terminal-lab): admin tasks scenario with archive, search, install, and shutdown`

---

### Task 6: 통합과 최종 검증

**Files:** `readme.md`(프리셋·미션·연결 개념 수와 M5 줄), 필요할 때만 화면의 고정 수치 문구

- [ ] **Step 1: 병합**: Task 2~5 브랜치를 Task 1 브랜치에 차례로 병합한다. `labMissions.ts`에서 충돌이 나면 각 프리셋 블록을 그대로 살린다.
- [ ] **Step 2: 검증**: 네 명령이 통과하는지 확인한다. 진입 JS 크기와 새 청크 4개의 크기를 기록한다.
- [ ] **Step 3: readme 갱신**: 실제 수치를 계산해 readme에 반영한다(`getMappingStats()`, 레지스트리 프리셋 수, 미션 수). 예상 수치는 다음과 같다.
  - 프리셋 57개
  - 미션 112개
  - 연결 개념 322개(직접 264, 묶음 58)
  - 읽기 자료 136개
  - 컴퓨터 시스템 일반 50/71
  - M5 줄에 확장 프리셋 4개를 적는다.
- [ ] **Step 4: 브라우저 확인**: 빌드한 사이트에서 확장 프리셋 4개를 1280×800과 768×1024로 연다.
  - 콘솔 오류, 가로 넘침, 44px 미만 조작 요소, `M1`~`M5` 노출이 모두 0건이어야 한다.
  - 터미널에서 `sudo apt install tree`와 `sudo shutdown -h now`를 실행한 뒤 주소에 명령이 없어야 한다.
  - 초기화하면 다시 켜져야 한다.
- [ ] **Step 5: 커밋**: `chore: integrate phase-3 extended presets and update readme`
- [ ] **Step 6: 보고**: 테스트 수, 청크 크기, 새로 연결한 개념 수(9)와 남은 `none` 수(21), 브라우저 확인 결과를 보고한다.
