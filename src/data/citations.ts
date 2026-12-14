const OFFICIAL_CITATION = '교육부 고시 제2022-33호 별책 10';

export const SUBJECT_CITATIONS = {
  info: OFFICIAL_CITATION,
  'ai-basics': OFFICIAL_CITATION,
  'data-science': OFFICIAL_CITATION,
  'sw-life': OFFICIAL_CITATION,
  'info-science': '교육부 고시 제2022-33호 별책 20 (과학 계열 선택 과목 교육과정)',
  'computer-systems': '교육부 고시 제2022-33호 전문 교과 교육과정(별책 23~39) 중 정보·통신 교과',
};

export const curriculumCitations = [...new Set(Object.values(SUBJECT_CITATIONS))];
