import type { UnitOfficialCommentary } from '../../types/curriculum';
import { SUBJECT_CITATIONS } from '../curriculumMeta';

export const COMPUTER_SYSTEMS_COMMENTARY: Record<string, UnitOfficialCommentary> = {
  '6-1': {
    unitId: '6-1',
    kind: 'vocational',
    hasOfficialPdf: true,
    sourceCitation: SUBJECT_CITATIONS['computer-systems'],
    standards: {},
    considerations: [],
  },
  '6-2': {
    unitId: '6-2',
    kind: 'vocational',
    hasOfficialPdf: true,
    sourceCitation: SUBJECT_CITATIONS['computer-systems'],
    standards: {},
    considerations: [
      '[컴시 02-02] 논리 회로 설계 시 디지털 기술을 통한 공유 및 협업의 중요성과 디지털 의사소통역량 강화를 중심으로 지도한다.',
      '[컴시 02-03]은 ‘시스템 관리 및 지원’ 과목의 ‘NW 운영 관리’ 학습 영역과 연계하여 지도 가능하며, 네트워크 운영 전반에 대한 디지털 문제 해결 역량을 함양하도록 지도한다.',
    ],
  },
  '6-3': {
    unitId: '6-3',
    kind: 'vocational',
    hasOfficialPdf: true,
    sourceCitation: SUBJECT_CITATIONS['computer-systems'],
    standards: {},
    considerations: [],
  },
  '6-4': {
    unitId: '6-4',
    kind: 'vocational',
    hasOfficialPdf: true,
    sourceCitation: SUBJECT_CITATIONS['computer-systems'],
    standards: {},
    considerations: [
      '[컴시 04-01] 윈도 운영 체제 기반에서 리눅스 설치 시 듀얼 부팅(멀티 부팅 또는 멀티 부트), 가상 머신(Virtual Machine), WSL(Windows Subsystem Linux)에 대한 활용 사례를 조사하는 활동을 통해 디지털 역량을 함양할 수 있도록 지도한다.',
    ],
  },
};
