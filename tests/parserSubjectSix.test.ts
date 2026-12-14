import { expect, it } from 'vitest';
import { parseCurriculumMarkdown } from '../scripts/parse-curriculum.mjs';

function parseSubject(refs = '컴시 02-02') {
  const markdown = `## 6. 컴퓨터 시스템 일반
정보·통신 전문 교과 · 전공 일반 과목 · 단원 1개 · 성취기준 2개 · 세부 개념 1개
### 6-1. 컴퓨팅 시스템
#### 성취기준
- **[컴시 02-02]** 논리 연산
- **[컴시 02-03]** 네트워크
#### 세부 개념
##### A. 논리 [${refs}]
| 세부 개념 | 핵심 내용 | 근거 | 수준 |
| --- | --- | --- | --- |
| 논리식 | 논리 연산을 식으로 표현한다. | 명시 | 기본 |`;
  return parseCurriculumMarkdown(markdown, undefined, { validateInvariants: false }).data.subjects[0];
}

it('keeps the full vocational category string', () => {
  const subject = parseSubject();
  expect(subject.category).toBe('정보·통신 전문 교과 · 전공 일반 과목');
  expect(subject).toMatchObject({ id: 'computer-systems', number: '06', code: 'SYS' });
});

it('keeps existing category parsing', () => {
  const markdown = '## 1. 정보\n일반 선택 과목 · 단원 5개 · 성취기준 10개';
  const { data } = parseCurriculumMarkdown(markdown, undefined, { validateInvariants: false });
  expect(data.subjects[0].category).toBe('일반 선택 과목');
});

it('parses spaced standard codes alone, in lists and with 연계', () => {
  const first = { code: '컴시 02-02', relation: 'direct' };
  expect(parseSubject().units[0].groups[0].standardRefs).toEqual([first]);
  for (const suffix of ['', ' 연계']) {
    const group = parseSubject(`컴시 02-02, 컴시 02-03${suffix}`).units[0].groups[0];
    expect(group.standardRefs).toEqual([
      first,
      { code: '컴시 02-03', relation: suffix ? 'linked' : 'direct' },
    ]);
  }
});

it('rejects an unknown spaced code', () => {
  expect(() => parseSubject('컴시 02-99')).toThrow('Unknown standard code "컴시 02-99"');
});

it('prefixes new concept IDs with sys', () => {
  expect(parseSubject().units[0].groups[0].concepts[0].id).toMatch(/^sys-6-1-/);
});
