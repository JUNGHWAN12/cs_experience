import type { UnitOfficialCommentary } from '../../types/curriculum';

const INFO_SCIENCE_CITATION =
  '2022 개정 교육과정 정보과학 (별책 20 원문 PDF 추후 보강 예정)';
const INFO_SCIENCE_PDF_NOTICE =
  '정보과학 과목은 교육부 고시 제2022-33호 별책 20 원문 PDF가 아직 수록되지 않아, 추후 원문 대조 후 공식 성취기준 해설 및 적용 시 고려 사항을 보강할 예정입니다.';

export const INFO_SCIENCE_COMMENTARY: Record<string, UnitOfficialCommentary> = {
  '5-1': {
    unitId: '5-1',
    hasOfficialPdf: false,
    sourceCitation: INFO_SCIENCE_CITATION,
    pdfNotice: INFO_SCIENCE_PDF_NOTICE,
    standards: {},
    considerations: [],
  },
  '5-2': {
    unitId: '5-2',
    hasOfficialPdf: false,
    sourceCitation: INFO_SCIENCE_CITATION,
    pdfNotice: INFO_SCIENCE_PDF_NOTICE,
    standards: {},
    considerations: [],
  },
  '5-3': {
    unitId: '5-3',
    hasOfficialPdf: false,
    sourceCitation: INFO_SCIENCE_CITATION,
    pdfNotice: INFO_SCIENCE_PDF_NOTICE,
    standards: {},
    considerations: [],
  },
  '5-4': {
    unitId: '5-4',
    hasOfficialPdf: false,
    sourceCitation: INFO_SCIENCE_CITATION,
    pdfNotice: INFO_SCIENCE_PDF_NOTICE,
    standards: {},
    considerations: [],
  },
};
