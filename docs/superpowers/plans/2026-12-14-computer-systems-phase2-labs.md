# 컴퓨터 시스템 일반 2단계 (새 체험 랩 3개) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 체험 랩 24~26번(`number-logic-lab`, `os-resource-lab`, `linux-terminal-lab`)을 추가하고, 컴퓨터 시스템 일반 개념 중 맞는 것을 `none`에서 `direct`로 바꾼다.

**Architecture:** 공유 파일(레지스트리·미션·매핑·공통 테스트)은 Task 1에서 한 번에 바꾸고, 세 랩은 각자 `src/labs/<id>/`와 자기 엔진 테스트만 고치며 병렬로 구현한다. 각 랩은 DOM과 무관한 순수 `engine.ts`와 프리셋별 `React.lazy` 컴포넌트로 나눈다. Task 5에서 합치고 예산·브라우저를 확인한다.

**Tech Stack:** Vite 6, React 19, TypeScript strict, Tailwind v4, Vitest + Testing Library. 새 런타임 의존성은 추가하지 않는다.

**Spec:** `docs/superpowers/specs/2026-12-14-computer-systems-subject-design.md` 5절 (선행: `docs/superpowers/specs/2026-12-03-informatics-experience-design.md` 5·7절의 랩 계약·디자인·접근성)

## Global Constraints

- 랩 계약: `src/labs/types.ts`의 `LabRuntimeProps`를 구현한다. `presetId`, `resetSignal`, `seed`, `initialParams`, `onParamsChange`, `onPlaybackChange`(단계형일 때), `onSummaryChange`를 연동한다. 레지스트리 `load`는 `() => import('./<id>')`.
- 내부 마일스톤 `M5`. 학생 화면에 `M1`~`M5`를 노출하지 않는다.
- 프리셋 ID(정확히 이대로):
  - `number-logic-lab`: `base-arithmetic`, `logic-circuit`
  - `os-resource-lab`: `cpu-scheduling`, `disk-scheduling`
  - `linux-terminal-lab`: `file-basics`, `users-permissions`
  - 모두 `tier: 'core'`. 확장 프리셋은 이번 범위가 아니다.
- 각 랩 `index.tsx`는 프리셋 컴포넌트를 `React.lazy`로 불러온다. 랩 청크는 각 60KB gzip 이하이고, 55KB를 넘으면 더 쪼갠다. 외부 라이브러리(xterm.js 등)는 쓰지 않는다.
- 디자인: 중립 팔레트와 단일 강조색 `#1a4be0`, 보조 텍스트 `#595959`, 모든 조작 요소 44×44px 이상, 키보드 조작과 포커스 링, 드래그 영역은 `touch-action: none`과 Pointer Events, `prefers-reduced-motion`을 존중한다. 텍스트 대비 4.5:1, 비텍스트 대비 3:1.
- `linux-terminal-lab` 안전 경계:
  - 실제 명령을 실행하지 않는다.
  - `onParamsChange`·URL `?p=`·결과 요약·인쇄에는 `scenarioId`와 시드만 담는다. 명령 입력·이력·파일 상태·비밀번호는 담지 않는다.
  - 비밀번호는 평문으로 저장하지 않는다.
  - 터미널 상태는 `localStorage`에 저장하지 않는다.
- UI 문구는 한국어. 공유 파일은 Task 1과 Task 5만 고친다.
- 매 Task 끝에 `npm test`, `npm run typecheck`가 통과해야 커밋한다. 랩 Task는 `npm run build`와 `npm run check:budget`도 통과해야 한다.

## Review Focus

1. **잘못된 입력**: 진법 변환에 해당 진법에 없는 숫자(`2`를 2진수로), 빈 입력, 0으로 나누기, 비트 수를 넘는 값. 학생은 틀린 값을 자주 넣는다. 예외로 화면이 깨지지 않고 한국어 오류를 보여야 한다. → Task 2 엔진 테스트.
2. **CPU 스케줄링의 유휴 구간과 동률**: 도착 시간이 비어 CPU가 쉬는 구간, 같은 실행 시간·우선순위. 간트 차트가 끊기거나 순서가 실행마다 달라지면 안 된다. → Task 3 엔진 테스트.
3. **터미널 경로 예외**: `cd ..`를 루트에서 실행, 없는 경로, 비어 있지 않은 디렉터리의 `rmdir`, 상대·절대 경로 섞기. 실제 리눅스와 같은 의미의 오류를 보여야 한다. → Task 4 엔진 테스트.
4. **비밀번호 누출**: `passwd` 입력값이 상태·URL·요약·DOM 어디에도 남지 않아야 한다. → Task 4 UI 테스트.
5. **초기화와 링크 재현**: 초기화 버튼(`resetSignal`)과 공유 링크로 다시 열었을 때 같은 시나리오·같은 기본값으로 돌아와야 한다. → 각 랩 Task의 UI 테스트.

## 실행 순서와 병렬화

```
Task 1 ─┬─ Task 2 (number-logic-lab) ─┐
        ├─ Task 3 (os-resource-lab)  ─┼─ Task 5
        └─ Task 4 (linux-terminal-lab)┘
```

Task 2~4는 각자 `src/labs/<id>/`, `tests/labs/<이름>*.test.ts(x)`, 그리고 `src/content/labMissions.ts`의 자기 랩 블록 문구만 고친다.

---

### Task 1: 공유 뼈대 (레지스트리·미션·매핑·공통 테스트)

**Files:**
- Modify: `src/labs/types.ts:17` (`LabMilestone`에 `'M5'`)
- Modify: `src/labs/registry.ts` (24~26번 항목 추가)
- Create: `src/labs/number-logic-lab/index.tsx`, `src/labs/os-resource-lab/index.tsx`, `src/labs/linux-terminal-lab/index.tsx` (임시 자리 채움 컴포넌트. Task 2~4가 교체)
- Modify: `src/content/labMissions.ts` (세 랩 × 프리셋 2개 × 미션 2개)
- Modify: `src/data/conceptLabMap.ts` (아래 매핑)
- Modify: `tests/labRegistry.test.ts`의 다음 위치
  - 105·108·118·197줄(23개), 153줄(`M1`~`M4`), 374줄(`LAB_MISSIONS` 23개), 649줄(`/M[1-4]/`)
  - 332~350줄("logic and all of 6-3 and 6-4" 미연결 단언, 과목별 랩 목록)
- Modify: `tests/routingAndSearch.test.tsx`의 `/\bM[1-4]\b/` 7곳(322·641·732·742·761·812·857줄)

**Interfaces:**
- Produces:
  - 레지스트리 항목 3개. 모두 `status: 'ready'`, `milestone: 'M5'`, `category: 'system'`, `subjectIds: ['computer-systems']`. 단원은 `number-logic-lab` `['6-1','6-2']`, `os-resource-lab` `['6-3']`, `linux-terminal-lab` `['6-4']`. 프리셋 ID는 Global Constraints대로.
  - `defaultParams`:
    - `base-arithmetic`: `{ value: '45', fromBase: 10, bits: 8 }`
    - `logic-circuit`: `{ variables: 3, minterms: [1, 3, 5, 7] }`
    - `cpu-scheduling`: `{ algorithm: 'FCFS', quantum: 4, workload: 'classic' }`
    - `disk-scheduling`: `{ algorithm: 'FCFS', head: 53, direction: 'up', workload: 'classic' }`
    - `file-basics`: `{ scenarioId: 'file-basics' }`
    - `users-permissions`: `{ scenarioId: 'users-permissions' }`
  - 미션 ID 형식 `<presetId>-m1`, `<presetId>-m2`.
  - 매핑 32개(모두 `DIRECT_CONCEPT_MAP`)
    - `number-logic-lab`/`base-arithmetic`:
      - `sys-6-1-suui-chegye`, `sys-6-1-jinbeop-byeonhwan`, `sys-6-1-2jinsuwa-8jinsu-16jinsu`
      - `sys-6-1-ijinsu-deotsem`, `sys-6-1-ijinsu-ppaelsem`, `sys-6-1-ijinsu-gopsem`, `sys-6-1-ijinsu-nanutsem`
      - `sys-6-1-yangsuwa-eumsuui-pyohyeon`, `sys-6-1-2ui-bosu`
    - `number-logic-lab`/`logic-circuit`:
      - `sys-6-2-nonri-daesuui-gibon-beopchik`, `sys-6-2-nonri-yeonsan`, `sys-6-2-jinripyo`
      - `sys-6-2-nonrisik-ganryakhwa`, `sys-6-2-kareuno-maep`, `sys-6-2-nonri-hoero-seolgye`
    - `os-resource-lab`/`cpu-scheduling`: `sys-6-3-peuroseseuui-sangtae-byeonhwa`, `sys-6-3-jawon-jeomyuwa-cpu-seukejulring`, `sys-6-3-cpu-seukejulring-gibeop`
    - `os-resource-lab`/`disk-scheduling`: `sys-6-3-fcfs`, `sys-6-3-sstf`, `sys-6-3-scan`, `sys-6-3-c-scan`
    - `linux-terminal-lab`/`file-basics`:
      - `sys-6-4-rogeuin-gwajeong`, `sys-6-4-mokrokgwa-hyeonjae-gyeongro-hwakin`
      - `sys-6-4-direkteori-saengseong-idong-sakje`, `sys-6-4-pail-boksa-ireum-byeongyeong-sakje`, `sys-6-4-gibon-myeongryeongeoui-ye`
    - `linux-terminal-lab`/`users-permissions`:
      - `sys-6-4-sayongjawa-geurup-gwanri`, `sys-6-4-sayongja-bimilbeonho-gwanri`
      - `sys-6-4-pail-yuhyeonggwa-soyugwon`, `sys-6-4-pail-heogagwon`, `sys-6-4-gwanri-myeongryeongeoui-ye`
  - 그 밖의 `sys-*` 개념은 `none` 그대로다(교착 상태, 배치, 단편화, 페이지 교체, 6-4 설치·관리자·네트워크 등).

- [ ] **Step 1: 테스트 먼저 고치기**
  - 레지스트리 수 `23`을 `26`으로 바꾼다(`LAB_REGISTRY`, 고유 ID, `ready`, `LAB_MISSIONS` 키).
  - 허용 마일스톤에 `'M5'`를 넣는다. 학생 UI 검사 정규식을 모두 `/\bM[1-5]\b/`로 바꾼다.
  - 1단계의 "6-3·6-4 전체 미연결" 단언을 "위 32개만 새로 연결되고 나머지 `sys-*`는 미연결"로 바꾼다.
  - 새 테스트를 추가한다.

```ts
it('maps exactly the 32 phase-2 concepts to the new labs and presets', () => {
  // 위 표를 상수로 두고 resolveConceptLab(id) === { matchLevel: 'direct', labId, presetId, labStatus: 'ready' }
});
it('new labs belong only to computer-systems and their units', () => {
  expect(getLabsByUnit('6-3').map(l => l.id)).toContain('os-resource-lab');
  expect(getLabsByUnit('6-4').map(l => l.id)).toEqual(['linux-terminal-lab']);
});
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/labRegistry.test.ts tests/routingAndSearch.test.tsx` → FAIL.

- [ ] **Step 3: 구현**
  - 위 Interfaces대로 레지스트리·매핑을 추가한다.
  - 미션 12개는 설계서 5절의 관찰 지표와 겨냥 오개념을 바탕으로 쓴다. 예: `cpu-scheduling-m1` "FCFS와 SJF의 평균 대기 시간을 비교하고, 긴 작업이 먼저 오면 왜 평균이 커지는지 설명해 보세요".
  - 자리 채움 `index.tsx`는 `LabRuntimeProps`를 받아 랩 제목만 보여 준다.

- [ ] **Step 4: 실행** — 전체 테스트 PASS, typecheck 0 오류, `npm run build`·`npm run check:budget` 통과.

- [ ] **Step 5: 커밋** — `feat(labs): register labs 24-26 with missions and concept mappings`

---

### Task 2: `number-logic-lab` (진법·이진 연산·논리 회로)

**Files:**
- Create: `src/labs/number-logic-lab/engine.ts`, `src/labs/number-logic-lab/presets/BaseArithmeticPreset.tsx`, `src/labs/number-logic-lab/presets/LogicCircuitPreset.tsx`
- Modify: `src/labs/number-logic-lab/index.tsx` (프리셋별 `React.lazy`)
- Modify (자기 블록만): `src/content/labMissions.ts`
- Test: `tests/labs/numberLogicEngine.test.ts`, `tests/labs/numberLogicUi.test.tsx`

**Interfaces (모두 `engine.ts`):**

```ts
export type Base = 2 | 8 | 10 | 16;
export type BitWidth = 4 | 8;
export type EngineResult<T> = { ok: true; value: T } | { ok: false; error: string }; // error는 한국어
export function convertBase(input: string, from: Base, to: Base): EngineResult<{ result: string; steps: string[] }>;
export function toTwosComplement(n: number, bits: BitWidth): EngineResult<string>;
export function addBinary(a: string, b: string, bits: BitWidth): EngineResult<{ sum: string; carryOut: 0 | 1; overflow: boolean; carries: string }>;
export function subtractBinary(a: string, b: string, bits: BitWidth): EngineResult<{ difference: string; overflow: boolean; steps: string[] }>; // a + (b의 2의 보수)
export function multiplyBinary(a: string, b: string): EngineResult<{ product: string; partials: string[] }>; // 부호 없는 시프트-덧셈
export function divideBinary(dividend: string, divisor: string): EngineResult<{ quotient: string; remainder: string; steps: string[] }>; // 부호 없는 긴 나눗셈
export type VarCount = 2 | 3 | 4; // 변수 이름 A, B, C, D
export function truthTable(expr: string, vars: VarCount): EngineResult<{ variables: string[]; outputs: (0 | 1)[] }>; // 행 i = 변수의 2진 i
export function simplifyKMap(minterms: number[], vars: VarCount): { expression: string; groups: number[][] }; // 곱의 합, NOT은 뒤에 ', OR는 ' + '
export function gateCount(expr: string): number; // AND·OR·NOT 연산자 수
```

식 문법: 변수 `A`~`D`, NOT은 뒤에 `'`, AND는 붙여 쓰기 또는 `·`, OR는 `+`, 괄호 허용, 상수 `0`/`1`.

- [ ] **Step 1: 엔진 실패 테스트 작성**

```ts
expect(convertBase('45', 10, 2)).toEqual({ ok: true, value: expect.objectContaining({ result: '101101' }) });
expect(convertBase('101101', 2, 16).value.result).toBe('2D');
expect(convertBase('2D', 16, 8).value.result).toBe('55');
expect(convertBase('102', 2, 10).ok).toBe(false);          // 2진수에 2
expect(convertBase('', 10, 2).ok).toBe(false);
expect(toTwosComplement(-5, 8).value).toBe('11111011');
expect(toTwosComplement(200, 8).ok).toBe(false);            // 범위 -128..127
expect(addBinary('0111', '0001', 4).value).toMatchObject({ sum: '1000', carryOut: 0, overflow: true });
expect(addBinary('1111', '0001', 4).value).toMatchObject({ sum: '0000', carryOut: 1, overflow: false });
expect(subtractBinary('0101', '0111', 4).value).toMatchObject({ difference: '1110', overflow: false });
expect(multiplyBinary('101', '11').value).toEqual({ product: '1111', partials: ['101', '1010'] });
expect(divideBinary('1101', '11').value).toMatchObject({ quotient: '100', remainder: '1' });
expect(divideBinary('1101', '0').ok).toBe(false);
// 간략화: 결과 식의 진리표가 minterms와 같고, 리터럴 수가 기대값
for (const [m, v, literals] of [[[1,3,5,7],3,1],[[0,1,2,3],2,0],[[0,2,8,10],4,2],[[0,1,2,5,6,7],3,6]] as const) {
  const s = simplifyKMap([...m], v);
  const t = truthTable(s.expression, v).value!;
  expect(t.outputs.flatMap((o, i) => (o ? [i] : []))).toEqual([...m]);
  expect((s.expression.match(/[A-D]/g) ?? []).length).toBe(literals);
}
expect(simplifyKMap([], 3).expression).toBe('0');
expect(simplifyKMap([0,1,2,3], 2).expression).toBe('1');
expect(gateCount("A'B + AB")).toBeGreaterThan(gateCount(simplifyKMap([1,3],2).expression));
```

- [ ] **Step 2: 실행해서 실패 확인** — `npx vitest run tests/labs/numberLogicEngine.test.ts` → FAIL.

- [ ] **Step 3: 엔진 구현** — 카르노 맵 간략화는 Quine–McCluskey로 주항(prime implicant)을 구한다. 필수 주항을 먼저 고르고 나머지는 덮는 리터럴 수가 최소인 조합을 완전 탐색한다(최대 4변수라 충분히 작음).

- [ ] **Step 4: 엔진 통과 확인** — 같은 명령 → PASS.

- [ ] **Step 5: UI 실패 테스트 작성** (`numberLogicUi.test.tsx`)
  - `base-arithmetic`: 입력 45(10진) → 2·8·16진 결과와 변환 단계가 보인다. 2의 보수 덧셈에서 오버플로 배지가 보인다. 잘못된 입력에는 한국어 오류가 `role="alert"`로 나오고 화면이 깨지지 않는다.
  - `logic-circuit`: 카르노 맵 칸(버튼, `aria-pressed`)을 키보드로 켜고 끈다. 간략화 식, 간략화 전후 게이트 수, 진리표가 함께 갱신된다.
  - 공통:
    - `resetSignal`이 바뀌면 `defaultParams`로 돌아간다.
    - `onParamsChange`에 현재 값이 전달된다.
    - `onSummaryChange`의 지표에 결과(변환 결과·오버플로 여부·게이트 수)가 들어간다.
    - 모든 버튼이 44px 이상이다(클래스 또는 스타일로 검증).

- [ ] **Step 6: 실행해서 실패 확인** — FAIL.

- [ ] **Step 7: UI 구현** — 프리셋 2개를 만들고 `index.tsx`에서 `React.lazy`로 고른다. 게이트 회로는 간략화 식을 AND·OR·NOT 게이트 SVG로 그린다(편집기는 만들지 않음).

- [ ] **Step 8: 전체 확인** — `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget` 통과. `number-logic-lab` 청크 크기를 기록한다.

- [ ] **Step 9: 커밋** — `feat(number-logic-lab): base conversion, binary arithmetic, and K-map logic circuits`

---

### Task 3: `os-resource-lab` (CPU·디스크 스케줄링)

**Files:**
- Create: `src/labs/os-resource-lab/engine.ts`, `src/labs/os-resource-lab/presets/CpuSchedulingPreset.tsx`, `src/labs/os-resource-lab/presets/DiskSchedulingPreset.tsx`
- Modify: `src/labs/os-resource-lab/index.tsx`
- Modify (자기 블록만): `src/content/labMissions.ts`
- Test: `tests/labs/osResourceEngine.test.ts`, `tests/labs/osResourceUi.test.tsx`

**Interfaces (`engine.ts`):**

```ts
export interface Proc { id: string; arrival: number; burst: number; priority: number } // priority 작을수록 먼저
export type CpuAlgorithm = 'FCFS' | 'SJF' | 'PRIORITY' | 'RR';                       // SJF·PRIORITY는 비선점
export interface Slice { procId: string | null; start: number; end: number }          // null = 유휴
export interface CpuResult {
  timeline: Slice[];
  perProcess: { id: string; completion: number; turnaround: number; waiting: number }[];
  avgWaiting: number; avgTurnaround: number;
}
export function scheduleCpu(procs: Proc[], algorithm: CpuAlgorithm, quantum?: number): CpuResult;
export type ProcState = 'new' | 'ready' | 'running' | 'terminated';
export function processStatesAt(procs: Proc[], result: CpuResult, time: number): Record<string, ProcState>;
export const CLASSIC_PROCS: readonly Proc[]; // P1(0,24,3) P2(0,3,1) P3(0,3,2)
export type DiskAlgorithm = 'FCFS' | 'SSTF' | 'SCAN' | 'C-SCAN';
export interface DiskResult { path: number[]; totalMovement: number }                 // path는 head부터
export function scheduleDisk(requests: number[], head: number, algorithm: DiskAlgorithm,
  opts: { maxCylinder: number; direction: 'up' | 'down' }): DiskResult;
export const CLASSIC_DISK: { requests: readonly number[]; head: 53; maxCylinder: 199 }; // [98,183,37,122,14,124,65,67]
```

동률 규칙: 도착 시간, 그다음 `id` 사전순. 이 규칙으로 실행할 때마다 같은 결과를 낸다. SCAN은 진행 방향의 끝(0 또는 `maxCylinder`)까지 간 뒤 방향을 바꾼다. C-SCAN은 끝까지 간 뒤 반대쪽 끝으로 돌아가며, 이 복귀 이동도 이동 거리에 넣는다.

- [ ] **Step 1: 엔진 실패 테스트 작성**

```ts
expect(scheduleCpu([...CLASSIC_PROCS], 'FCFS').avgWaiting).toBe(17);
expect(scheduleCpu([...CLASSIC_PROCS], 'SJF').avgWaiting).toBe(3);
expect(scheduleCpu([...CLASSIC_PROCS], 'RR', 4).perProcess.map(p => p.waiting)).toEqual([6, 4, 7]);
expect(scheduleCpu([...CLASSIC_PROCS], 'PRIORITY').timeline.map(s => s.procId)).toEqual(['P2', 'P3', 'P1']);
const idle = scheduleCpu([{ id: 'P1', arrival: 0, burst: 2, priority: 1 }, { id: 'P2', arrival: 5, burst: 1, priority: 1 }], 'FCFS');
expect(idle.timeline).toEqual([{ procId: 'P1', start: 0, end: 2 }, { procId: null, start: 2, end: 5 }, { procId: 'P2', start: 5, end: 6 }]);
expect(scheduleCpu([...CLASSIC_PROCS].reverse(), 'SJF')).toEqual(scheduleCpu([...CLASSIC_PROCS], 'SJF')); // 입력 순서 무관
const r = scheduleCpu([...CLASSIC_PROCS], 'FCFS');
expect(processStatesAt([...CLASSIC_PROCS], r, 1)).toEqual({ P1: 'running', P2: 'ready', P3: 'ready' });
expect(processStatesAt([...CLASSIC_PROCS], r, 30)).toEqual({ P1: 'terminated', P2: 'terminated', P3: 'terminated' });
const d = (a: DiskAlgorithm, dir: 'up' | 'down') => scheduleDisk([...CLASSIC_DISK.requests], 53, a, { maxCylinder: 199, direction: dir }).totalMovement;
expect(d('FCFS', 'up')).toBe(640);
expect(d('SSTF', 'up')).toBe(236);
expect(d('SCAN', 'down')).toBe(236);
expect(d('SCAN', 'up')).toBe(331);
expect(d('C-SCAN', 'up')).toBe(382);
expect(scheduleDisk([], 53, 'SSTF', { maxCylinder: 199, direction: 'up' })).toEqual({ path: [53], totalMovement: 0 });
expect(() => scheduleCpu([...CLASSIC_PROCS], 'RR', 0)).toThrow();                   // UI는 1 이상만 허용
```

- [ ] **Step 2: 실행해서 실패 확인** — FAIL.

- [ ] **Step 3: 엔진 구현** — 위 규칙대로 구현한다.

- [ ] **Step 4: 엔진 통과 확인** — PASS.

- [ ] **Step 5: UI 실패 테스트 작성** (`osResourceUi.test.tsx`)
  - `cpu-scheduling`:
    - 알고리즘 4개를 라디오 그룹으로 고른다.
    - 프로세스 표를 편집할 수 있다(도착·실행 시간·우선순위, 최대 6개).
    - 간트 차트의 각 구간에 텍스트 라벨이 있다(색만으로 구분하지 않음).
    - 평균 대기·반환 시간이 표로 나온다.
    - 재생 바(`onPlaybackChange`)로 시점을 옮기면 프로세스 상태 표가 바뀐다.
  - `disk-scheduling`:
    - 알고리즘·방향·시작 위치를 바꾸면 헤드 이동 경로 SVG와 총 이동 거리가 갱신된다.
    - "알고리즘 4개 한눈에 비교" 표에 640/236/331(또는 236)/382가 나온다(기본 workload, 방향에 따라).
  - 공통: 초기화, `onParamsChange`, `onSummaryChange` 지표(평균 대기 시간, 총 이동 거리), 44px 조작 요소.

- [ ] **Step 6: 실행해서 실패 확인** — FAIL.

- [ ] **Step 7: UI 구현** — 프리셋 2개를 만들고 `React.lazy`로 고른다. 간트 차트와 디스크 경로는 SVG로 그린다.

- [ ] **Step 8: 전체 확인** — 네 명령 통과. 청크 크기를 기록한다.

- [ ] **Step 9: 커밋** — `feat(os-resource-lab): CPU and disk scheduling simulators`

---

### Task 4: `linux-terminal-lab` (가상 리눅스 터미널)

**Files:**
- Create: `src/labs/linux-terminal-lab/engine.ts`, `src/labs/linux-terminal-lab/presets/TerminalPreset.tsx` (두 시나리오가 함께 쓰는 하나의 컴포넌트), `src/labs/linux-terminal-lab/scenarios.ts`
- Modify: `src/labs/linux-terminal-lab/index.tsx`
- Modify (자기 블록만): `src/content/labMissions.ts`
- Test: `tests/labs/linuxTerminalEngine.test.ts`, `tests/labs/linuxTerminalPrivacy.test.tsx`

**Interfaces (`engine.ts`):**

```ts
export type ScenarioId = 'file-basics' | 'users-permissions';
export interface TerminalState { /* 불변 객체: 파일 트리, 사용자·그룹, 현재 사용자, 현재 경로, 로그인 여부 */ }
export function createScenario(id: ScenarioId): TerminalState;
export function login(state: TerminalState, user: string, password: string): { state: TerminalState; ok: boolean; output: string[] };
export function runCommand(state: TerminalState, line: string): { state: TerminalState; output: string[]; error?: string };
export function setPassword(state: TerminalState, value: string): { state: TerminalState; output: string[]; error?: string };
export function prompt(state: TerminalState): string;        // 예: 'student@lab:~$'
export const SUPPORTED_COMMANDS: readonly string[];
```

**지원 명령:**
- 공통: `help`, `pwd`, `ls`(`-l`, `-a`), `cd`(`~`, `..`, 상대·절대 경로), `mkdir`, `rmdir`(빈 디렉터리만), `touch`, `cat`, `cp`, `mv`, `rm`(`-r`), `whoami`, `clear`.
- `users-permissions` 시나리오에서는 추가로: `useradd`, `passwd`, `groupadd`, `usermod -aG`, `chmod`(8진수와 `u+x` 같은 기호), `chown user[:group]`, `su <user>`(비밀번호 없이 전환, 모의).
- 권한 검사: 일반 사용자는 쓰기 권한이 없는 디렉터리에 만들기·삭제를 할 수 없다. `root`는 예외다.
- 시나리오 시작 상태:
  - `file-basics`: 로그인 전, 사용자 `student`(비밀번호 `lab123`, 화면 안내에 표시). 홈에 `docs/`, `notes.txt`.
  - `users-permissions`: `root`로 로그인된 상태. `/home/student/report.txt`의 권한 `644`, 소유자 `student`.

**오류 문구**: 실제 리눅스와 같은 의미를 한국어로 쓴다.
- 없는 경로: `cd: 없는 디렉터리입니다: <경로>`
- 비어 있지 않은 디렉터리: `rmdir: 디렉터리가 비어 있지 않습니다: <경로>`
- 권한 없음: `권한이 없습니다`
- 지원하지 않는 명령: `이 실습에서 지원하지 않는 명령어입니다: <명령>. help로 사용할 수 있는 명령을 확인하세요.`

**`rm` 안내**: 실행 결과에 "리눅스의 rm은 휴지통 없이 바로 삭제합니다"를 한 번 보여 준다.

- [ ] **Step 1: 엔진 실패 테스트 작성**

```ts
let s = createScenario('file-basics');
expect(runCommand(s, 'ls').error).toBeDefined();                              // 로그인 전
expect(login(s, 'student', 'wrong').ok).toBe(false);
s = login(s, 'student', 'lab123').state;
expect(runCommand(s, 'pwd').output).toEqual(['/home/student']);
s = runCommand(s, 'mkdir work').state;
s = runCommand(s, 'cp notes.txt work/').state;
expect(runCommand(s, 'ls work').output).toEqual(['notes.txt']);
expect(runCommand(s, 'rmdir work').error).toMatch('비어 있지 않습니다');
expect(runCommand(s, 'cd /nope').error).toMatch('없는 디렉터리');
const root = runCommand(runCommand(s, 'cd /').state, 'cd ..').state;
expect(runCommand(root, 'pwd').output).toEqual(['/']);
const rmResult = runCommand(s, 'rm notes.txt');
expect(runCommand(rmResult.state, 'ls').output).not.toContain('notes.txt');
expect(rmResult.output.join(' ')).toMatch('휴지통');
expect(runCommand(s, 'sudo reboot').error).toMatch('지원하지 않는 명령어');
let u = createScenario('users-permissions');
u = runCommand(u, 'useradd kim').state;
u = runCommand(u, 'passwd kim').state;
expect(u.pendingPassword).toEqual({ user: 'kim' });
u = setPassword(u, 'S3cret!').state;
expect(u.pendingPassword).toBeUndefined();
expect(JSON.stringify(u)).not.toContain('S3cret!');
const chmodResult = runCommand(u, 'chmod 600 /home/student/report.txt');
expect(chmodResult.error).toBeUndefined();
u = chmodResult.state;
expect(runCommand(u, 'ls -l /home/student').output[0]).toMatch(/^-rw------- .* student .* report\.txt$/);
u = runCommand(u, 'su kim').state;
expect(runCommand(u, 'cat /home/student/report.txt').error).toMatch('권한이 없습니다');
```

`passwd`의 비밀번호 입력 처리:
- `runCommand(state, 'passwd <user>')`는 `pendingPassword: { user }`를 둔다.
- 다음 입력은 `setPassword(state, value)`로 받는다. 빈 값이면 거부한다.
- `setPassword`는 `passwordSet: true` 표시만 남기고 값은 버린다.
- 따라서 `TerminalState`에는 `pendingPassword?: { user: string }`이 있고, 사용자 항목에는 비밀번호 값 대신 `passwordSet: boolean`이 있다.
- `file-basics`의 `student` 로그인 확인만 예외로, 고정 상수와 비교한다(상태에 저장하지 않음).

`ls -l` 출력에는 `total` 줄을 넣지 않는다. 한 줄 형식은 `<권한 10자> <소유자> <그룹> <크기> <이름>`이다.

- [ ] **Step 2: 실행해서 실패 확인** — FAIL.

- [ ] **Step 3: 엔진 구현** — 경로 정규화(`.`, `..`, 중복 `/`)는 함수 하나로 만들고 모든 명령이 같이 쓴다.

- [ ] **Step 4: 엔진 통과 확인** — PASS.

- [ ] **Step 5: UI·개인정보 실패 테스트 작성** (`linuxTerminalPrivacy.test.tsx`)

```tsx
// 1) 명령 입력창은 <label>이 있는 텍스트 입력, 출력 영역은 role="log" aria-live="polite"
// 2) 'passwd kim' 후 입력창이 type="password"로 바뀌고, 'S3cret!' 입력 뒤
//    - onParamsChange 마지막 호출 인자 JSON에 'S3cret!'·'passwd'·'useradd' 없음, 키는 scenarioId뿐
//    - onSummaryChange 마지막 요약 JSON에 'S3cret!'·명령 문자열 없음
//    - document.body.textContent에 'S3cret!' 없음
// 3) resetSignal 변경 시 출력이 비고 createScenario 초기 상태로 돌아감
// 4) localStorage.setItem이 호출되지 않음(spy)
// 5) 화면 위쪽 '사용 가능한 명령' 버튼 목록으로 명령을 입력창에 넣을 수 있음(키보드·터치 대안)
```

- [ ] **Step 6: 실행해서 실패 확인** — FAIL.

- [ ] **Step 7: UI 구현**
  - 왼쪽에 터미널(고정폭 글꼴), 오른쪽에 현재 디렉터리 트리 미리보기와 권한 비트 풀이(`rw-r--r--` ↔ `644`)를 둔다.
  - 위쪽 방향키로 명령 이력을 불러오는 기능은 컴포넌트 메모리에만 둔다.

- [ ] **Step 8: 전체 확인** — 네 명령 통과. 청크 크기를 기록한다.

- [ ] **Step 9: 커밋** — `feat(linux-terminal-lab): in-memory Linux terminal with file and permission scenarios`

---

### Task 5: 통합과 최종 검증

**Files:**
- Modify: `readme.md` (랩 수·프리셋 수·미션 수·연계 개념 수·로드맵 표에 24~26번 추가. 학생 화면이 아니므로 `M5` 표기 허용)
- Modify (필요할 때만): 화면의 "23개" 같은 고정 랩 수 문구(`grep -rn "23개" src`)를 데이터 기반으로

- [ ] **Step 1: 병합** — Task 2, 3, 4 브랜치를 Task 1 브랜치에 차례로 병합한다. `labMissions.ts`에서 충돌이 나면 각 랩 블록을 그대로 살린다.

- [ ] **Step 2: 전체 검증**
  - `npm test`, `npm run typecheck`, `npm run build`, `npm run check:budget` 통과.
  - 진입 JS가 90KB gzip 이하로 유지된다(1단계 끝 85.0KB).
  - 세 랩 청크 크기를 기록한다.

- [ ] **Step 3: 문구 정리와 readme** — `grep -rn "23개\|23/23" src readme.md` 결과를 데이터 기반 문구로 바꾸거나 새 수치로 고친다.

- [ ] **Step 4: 브라우저 확인**
  - `npm run dev`에서 세 랩의 프리셋 6개를 1280×800과 768×1024로 연다.
  - 확인 항목: 콘솔 오류 0건, 가로 넘침 0건, 시연 모드, 링크 복사로 다시 열었을 때 같은 상태, 결과 요약 복사.
  - `linux-terminal-lab`은 `passwd` 후 복사한 링크와 요약에 비밀번호·명령이 없는지 눈으로 확인한다.
  - 확인할 수 없는 환경이면 그렇다고 보고한다.

- [ ] **Step 5: 커밋** — `chore: integrate labs 24-26 and update readme`

- [ ] **Step 6: 보고** — 아래 항목을 보고한다.
  - 테스트 수
  - 진입·랩 청크 크기
  - 새로 연결된 개념 수(32)와 컴퓨터 시스템 일반의 남은 `none` 수(30)
  - 브라우저 확인 결과
