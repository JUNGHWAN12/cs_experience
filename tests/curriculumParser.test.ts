import { describe, expect, it } from 'vitest';
import { parseCurriculumMarkdown } from '../scripts/parse-curriculum.mjs';
import sourceMd from '../docs/정보과_과목별_단원별_주요개념_정리.md?raw';
import rawLockData from '../src/data/concept-id-lock.json';
import statsFromDisk from '../src/data/generated/curriculum-stats.json';
import {
  curriculum,
  curriculumStats,
  getAllConcepts,
  getConceptById,
  getRelatedConcepts,
  getSubjectById,
  getUnitById,
  resolveConceptId,
  searchConcepts,
} from '../src/data/curriculum';
import {
  SUBJECT_CITATIONS,
  SUBJECT_META,
  UNIT_META,
  getCurriculumKind,
  getUnitMeta,
} from '../src/data/curriculumMeta';
import { loadSubjectCommentary } from '../src/data/pdfCommentary';
import { RELATED_CONCEPT_GROUPS } from '../src/data/relatedConcepts';
import type { ConceptIdLock, SubjectId } from '../src/types/curriculum';

const lockData = rawLockData as ConceptIdLock;

const PDF_SUBJECT_IDS: readonly SubjectId[] = [
  'info',
  'ai-basics',
  'data-science',
  'sw-life',
  'info-science',
  'computer-systems',
];

/**
 * Official achievement standards transcribed from the curriculum PDFs.
 * docs/정보과 교육과정.pdf (교육부 고시 제2022-33호 별책 10):
 * - 정보 (23)
 * - 인공지능 기초 (19)
 * - 데이터 과학 (19)
 * - 소프트웨어와 생활 (19)
 * docs/정보과학 교육과정.pdf (18)
 * docs/컴퓨터 시스템 일반 교육과정.pdf (17)
 */
const OFFICIAL_PDF_STANDARDS: Record<string, string> = {
  // 1. 정보 (23)
  '12정01-01':
    '유무선 네트워크의 특성을 이해하고, 컴퓨팅 시스템 간 공유, 협력, 소통을 위한 네트워크 환경을 구성한다.',
  '12정01-02':
    '사물인터넷의 구성과 동작 원리를 분석하고, 사물인터넷 기술로 인한 개인의 삶과 사회의 변화를 예측한다.',
  '12정01-03':
    '문제 해결에 적합한 피지컬 컴퓨팅 시스템 장치를 선택하여 사물인터넷 시스템을 설계한다.',
  '12정02-01':
    '디지털 데이터 압축의 개념과 필요성을 이해하고, 압축의 효율성을 분석하여 평가한다.',
  '12정02-02':
    '암호화의 개념을 이해하고, 암호화를 활용하여 데이터를 안전하게 관리하는 사례를 비교⋅분석한다.',
  '12정02-03':
    '빅데이터의 개념과 특징에 대한 이해를 바탕으로, 문제 해결에 적합한 데이터를 수집한다.',
  '12정02-04':
    '빅데이터 분석 도구를 활용하여 데이터를 시각화하고 그 의미와 가치를 해석한다.',
  '12정03-01':
    '복잡한 문제를 해결 가능한 작은 문제로 분해하고 모델링한다.',
  '12정03-02':
    '데이터를 정렬하는 다양한 알고리즘의 특징과 효율을 비교⋅분석한다.',
  '12정03-03':
    '데이터를 탐색하는 다양한 알고리즘의 특징과 효율을 비교⋅분석한다.',
  '12정03-04':
    '자료형의 종류와 특성을 알고, 적합한 자료형을 선택하여 프로그램을 작성한다.',
  '12정03-05':
    '표준입출력과 파일입출력을 활용한 프로그램을 작성한다.',
  '12정03-06':
    '다차원 데이터 구조를 활용한 프로그램을 작성한다.',
  '12정03-07':
    '다양한 제어 구조를 복합적으로 활용한 프로그램을 작성한다.',
  '12정03-08':
    '객체를 구현하는 클래스와 인스턴스를 활용하여 프로그램을 작성한다.',
  '12정03-09':
    '실생활 및 다양한 학문 분야의 문제 해결을 위한 프로그램을 협력적으로 설계⋅구현한다.',
  '12정03-10':
    '문제 해결을 위한 프로그램의 성능을 평가하고 공유한다.',
  '12정04-01':
    '지능 에이전트의 개념과 특성을 이해하고, 인간과 인공지능의 관계를 분석한다.',
  '12정04-02':
    '기계학습의 개념을 이해하고, 지도학습과 비지도학습의 차이를 비교⋅분석한다.',
  '12정04-03':
    '기계학습을 활용하여 해결할 수 있는 문제와 그렇지 않은 문제를 구분하고, 사회문제 해결에 기계학습을 적용한다.',
  '12정05-01':
    '디지털 기술이 사회에 미치는 영향력을 분석하고 발전 방향을 예측하여 진로를 설계한다.',
  '12정05-02':
    '보호해야 할 정보와 공유해야 할 정보를 구분하고, 올바른 정보 보호 방법을 실천한다.',
  '12정05-03':
    '정보보안의 필요성을 이해하고, 보안 기술을 활용하여 디지털 윤리를 실천한다.',

  // 2. 인공지능 기초 (19)
  '12인기01-01':
    '인공지능의 지능적 판단에 대한 이해를 바탕으로 인공지능을 활용한 실생활 및 다양한 학문 분야의 문제 해결 사례를 비교⋅분석한다.',
  '12인기01-02':
    '인공지능에서 탐색의 중요성을 이해하고 문제 해결을 위한 탐색 과정을 설계한다.',
  '12인기01-03':
    '맹목적 탐색과 정보 이용 탐색의 차이를 중심으로 지능적 탐색의 원리를 파악한다.',
  '12인기01-04':
    '지능적 탐색이 필요한 문제를 찾아보고 문제 해결을 위해 정보 이용 탐색 알고리즘을 적용한다.',
  '12인기01-05':
    '규칙과 사실을 활용하여 지식을 표현하고, 새로운 지식을 추론하여 생성한다.',
  '12인기02-01':
    '기계학습을 적용할 문제를 정의하고, 문제 해결에 필요한 데이터를 선정하여 수집한다.',
  '12인기02-02':
    '수집한 데이터를 가공하여 핵심 속성을 추출한다.',
  '12인기02-03':
    '문제 해결에 적합한 기계학습의 유형과 알고리즘을 선정한다.',
  '12인기02-04':
    '훈련 데이터를 이용하여 학습을 진행하고, 테스트 데이터를 사용하여 성능을 평가한다.',
  '12인기02-05':
    '인공신경망과 딥러닝의 특성에 대한 이해를 바탕으로 활용 분야를 탐색한다.',
  '12인기02-06':
    '딥러닝을 활용하여 실생활 및 다양한 학문 분야의 문제를 해결하고, 성능을 평가한다.',
  '12인기03-01':
    '인공지능의 발전으로 인한 사회 변화를 살펴보고, 인공지능으로 해결할 수 있는 사회적 문제를 분석한다.',
  '12인기03-02':
    '인공지능에 의해 변화하는 인간의 삶과 직업의 양상에 대해 이해하고 진로를 탐색한다.',
  '12인기03-03':
    '인공지능에 대한 비판적 자세를 바탕으로 인공지능과 인간의 공존 방안을 도출한다.',
  '12인기03-04':
    '인공지능의 활용사례와 윤리적 딜레마 상황을 인공지능 윤리 관점에서 분석한다.',
  '12인기04-01':
    '지속가능발전목표를 해결하기 위해 인공지능을 적용할 수 있는 방안을 탐색하고, 인공지능 프로젝트 활동에 적합한 주제를 도출한다.',
  '12인기04-02':
    '인공지능 문제 해결 과정에 기반하여 프로젝트 수행 계획을 구안한다.',
  '12인기04-03':
    '인공지능 프로젝트를 수행하는 과정에서 협력적인 문제 해결 자세를 바탕으로 인공지능 소프트웨어를 개발한다.',
  '12인기04-04':
    '인공지능의 사회적 영향을 고려하여 인공지능 소프트웨어를 개발하고, 평가 결과를 반영하여 성능을 개선한다.',

  // 3. 데이터 과학 (19)
  '12데과01-01':
    '데이터 과학의 개념을 이해하고, 문제 해결 사례를 데이터 기반 의사 결정 상황에 적용한다.',
  '12데과01-02':
    '정형 데이터와 비정형 데이터를 구분하고, 데이터 속성에서 데이터의 잠재적 가치를 파악한다.',
  '12데과01-03':
    '데이터셋의 집합인 데이터베이스를 이해하고, 서로 다른 데이터셋의 데이터를 분석이 가능한 형태로 통합하는 것의 의미를 파악한다.',
  '12데과01-04':
    '데이터로 인한 사회 변화를 인식하고, 진로 및 직업과 관련한 데이터 기반 문제 해결 사례를 분석한다.',
  '12데과02-01':
    '데이터를 편향되지 않도록 수집하고, 수집된 데이터의 특성을 분석한다.',
  '12데과02-02':
    '이상치와 결측치 탐색 및 정규화를 통해 전처리하여 오류 가능성을 최소화하고, 데이터 분석을 위해 시각화한다.',
  '12데과02-03':
    '데이터를 분석하기 위해 데이터 속성 간의 관계를 파악하고 통합한다.',
  '12데과02-04':
    '동일한 데이터를 서로 다른 분석 방법을 적용하여 분석 결과를 비교한다.',
  '12데과03-01':
    '데이터 모델 개념을 이해하고 데이터 분석에 활용할 수 있는 도구를 탐색한다.',
  '12데과03-02':
    '동일한 데이터를 통계적 회귀모델과 기계학습을 통한 회귀모델로 분석하여 결과 해석 내용을 비교한다.',
  '12데과03-03':
    '데이터의 속성에 대한 유사성을 측정하고 분석하여 군집을 형성하고, 군집 분석 결과의 의미를 해석한다.',
  '12데과03-04':
    '데이터 간의 관계를 분석하고 상호 연관성을 파악하여 결과의 의미를 해석한다.',
  '12데과03-05':
    '데이터 분석 방법에 따른 데이터 모델의 분석 결과를 비교하고 평가한다.',
  '12데과03-06':
    '다양한 분석 방법을 비교하고 평가하여 분석 목적에 가장 적합한 분석 방법을 적용한다.',
  '12데과04-01':
    '분야별 데이터 과학의 적용 사례를 조사하여 분석하고, 데이터로 해결 가능한 주제를 찾아 적합성을 판단한다.',
  '12데과04-02':
    '수집된 데이터를 탐색적으로 분석하여 데이터 속 의미를 파악하고, 문제 해결을 위한 창의적인 방법을 구상한다.',
  '12데과04-03':
    '데이터 분석을 진행할 때, 2개 이상의 방법을 사용하여 분석하고 결과를 비교한다.',
  '12데과04-04':
    '복잡하고 어려운 문제라도 끝까지 해결하기 위한 자세를 갖추고 분석하여, 분석 결과에 대한 의미를 해석한다.',
  '12데과04-05':
    '분석을 위한 목적부터 데이터 수집 및 분석에 이르는 전 과정을 성찰하고, 사회적 영향을 고려하여 분석 결과의 활용방안을 탐색한다.',

  // 4. 소프트웨어와 생활 (19)
  '12소생01-01':
    '소프트웨어가 세상을 변화시킨 사례를 탐색하고 소프트웨어가 사회 변화에 미치는 영향을 분석한다.',
  '12소생01-02':
    '실세계의 문제와 현상을 소프트웨어의 관점으로 바라보고 소프트웨어 발전에 따른 미래 사회의 변화를 예측한다.',
  '12소생01-03':
    '소프트웨어 융합을 통한 문제 해결 사례를 바탕으로, 다양한 학문 분야에서 소프트웨어와의 융합을 통해 문제를 해결하는 방법을 비교⋅분석한다.',
  '12소생02-01':
    '피지컬 컴퓨팅 도구로 구현된 작품의 구성 및 작동 원리를 분석한다.',
  '12소생02-02':
    '소프트웨어를 통해 아이디어를 표현하는 데 필요한 센서와 액추에이터를 선택하여 피지컬 컴퓨팅 시스템을 구성한다.',
  '12소생02-03':
    '피지컬 컴퓨팅을 통해 미디어 아트 작품을 창작하고, 창작에 활용된 소프트웨어의 가치를 파악한다.',
  '12소생02-04':
    '웨어러블 장치 작품을 창작하고 공유하는 과정을 통해 소프트웨어의 가치를 확산한다.',
  '12소생03-01':
    '사회 현상을 분석할 수 있는 데이터의 중요성과 가치를 인식하고, 데이터를 탐색하여 활용 방안을 구상한다.',
  '12소생03-02':
    '데이터 유형에 따라 적합한 방법으로 데이터를 수집하고, 목적에 맞게 처리하고 관리한다.',
  '12소생03-03':
    '데이터를 분석하고 시각화하여 다양한 사회 현상의 의미를 해석한다.',
  '12소생03-04':
    '데이터의 사회적 가치에 대한 이해를 토대로 데이터를 분석하고 의미를 파악한 후, 결과를 윤리적으로 활용한다.',
  '12소생04-01':
    '시뮬레이션 프로그램의 개념과 구성요소를 이해하고 가치를 파악한다.',
  '12소생04-02':
    '다양한 시뮬레이션 프로그램의 활용 분야를 탐색하고 활용 방안을 구상한다.',
  '12소생04-03':
    '시뮬레이션 프로그램 구성 방법에 따라 복잡한 문제나 현상의 원리를 시뮬레이션 모델로 표현한다.',
  '12소생04-04':
    '소프트웨어를 적극적으로 활용하여 시뮬레이션 모델을 구현한다.',
  '12소생05-01':
    '소프트웨어 스타트업의 개념을 이해하고 새로운 가치를 창출하는 소프트웨어 스타트업 사례를 분석한다.',
  '12소생05-02':
    '소프트웨어 스타트업 프로젝트의 수행 과정을 이해하고, 사용자 요구를 분석하여 소프트웨어 스타트업 아이디어를 구안한다.',
  '12소생05-03':
    '스타트업 프로젝트에 적합한 소프트웨어를 협력적으로 설계하고 구현한다.',
  '12소생05-04':
    '개발한 소프트웨어의 가치를 사회적, 기능적, 윤리적 관점에서 평가한다.',

  // 5. 정보과학 (18)
  '12정과01-01':
    '함수 정의와 호출의 원리를 이해하고, 매개변수를 활용한 함수 프로그램을 작성한다.',
  '12정과01-02':
    '주어진 문제에서 적용할 수 있는 재귀관계를 파악하고, 재귀구조를 활용하여 프로그램을 작성한다.',
  '12정과01-03':
    '반복구조와 재귀구조를 활용하여 문제를 해결하고, 두 방식의 차이를 비교‧분석한다.',
  '12정과02-01':
    '스택과 큐의 원리를 이해하고, 순차적인 데이터 구조를 이용하여 스택과 큐를 구현한다.',
  '12정과02-02':
    '스택, 큐를 활용하여 문제를 효율적으로 해결하는 프로그램을 작성한다.',
  '12정과02-03':
    '인접행렬과 인접리스트를 활용하여 트리와 그래프를 구현한다.',
  '12정과02-04':
    '트리, 그래프를 활용하여 문제를 효율적으로 해결하는 프로그램을 작성한다.',
  '12정과03-01':
    '문제를 분석하여 상태 공간으로 구조화하고, 상태 공간을 모두 탐색하여 문제를 해결하는 알고리즘을 설계한다.',
  '12정과03-02':
    '문제의 상태 공간 일부를 배제하는 알고리즘을 설계하고, 기존의 탐색기반 알고리즘과 비교‧분석한다.',
  '12정과03-03':
    '전체 문제를 부분 문제로 분해하고, 전체 문제와 부분 문제의 관계를 발견한다.',
  '12정과03-04':
    '부분 문제를 해결한 결과를 이용하여 전체 문제를 해결하는 알고리즘을 설계한다.',
  '12정과03-05':
    '부분 문제가 중복으로 적용되지 않는 알고리즘을 설계하고 기존의 관계기반 알고리즘과 비교‧분석한다.',
  '12정과03-06':
    '알고리즘의 복잡도를 빅오 표기법으로 표현하고 다른 알고리즘과 비교한다.',
  '12정과04-01':
    '다양한 학문 분야에서 컴퓨터과학의 기본 개념과 원리를 바탕으로 해결할 수 있는 실생활의 문제를 발견한다.',
  '12정과04-02':
    '발견한 문제를 분석하고, 문제를 해결하기 위한 프로젝트 수행 과정을 설계한다.',
  '12정과04-03':
    '다양한 오픈소스 및 라이브러리를 활용하여 협력적으로 문제를 해결하기 위한 프로그램을 작성한다.',
  '12정과04-04':
    '완성도 높은 프로그램을 구현하기 위하여 테스트와 디버깅 과정을 통해 검증한다.',
  '12정과04-05':
    '프로젝트의 산출물을 기능적, 윤리적 관점에서 평가하고 결과를 공유한다.',

  // 6. 컴퓨터 시스템 일반 (17)
  '컴시 01-01':
    '자료와 정보의 개념을 이해하고, 컴퓨팅 시스템에서 사용하는 수의 체계를 설명하고 여러 진법 변환 방법을 알고 상호 변환할 수 있다.',
  '컴시 01-02':
    '컴퓨터에서 처리하는 이진수의 덧셈, 뺄셈, 곱셈, 나눗셈의 디지털 정보의 연산 처리 원리를 설명할 수 있다.',
  '컴시 01-03':
    '양수, 음수, 실수를 포함하는 숫자와 문자, 그림, 소리, 동영상 자료가 디지털 정보로 표현되는 원리를 설명하고, 공개 소프트웨어를 이용하여 디지털 정보로 표현할 수 있다.',
  '컴시 02-01':
    '하드웨어와 소프트웨어로 구분하여 컴퓨팅 시스템을 구성하는 하드웨어의 구성 요소별 특징과 동작에 필요한 시스템 소프트웨어를 설명하고, 중앙 처리 장치의 동작 원리를 알고 컴퓨팅 시스템의 동작 과정을 설명할 수 있다.',
  '컴시 02-02':
    '논리 대수의 개념과 기본 법칙 및 논리 연산에 대한 이해를 바탕으로 논리식을 간략화할 수 있고, 간단한 논리 회로를 설계할 수 있다.',
  '컴시 02-03':
    '네트워크의 개념을 이해하고 네트워크의 구성 요소, 구성 방식을 설명할 수 있으며, 프로토콜(Protocol)의 개념, 데이터가 송수신되는 과정의 동작 원리, 인터넷의 동작 원리를 알고 인터넷 서비스를 활용할 수 있다.',
  '컴시 03-01':
    '운영 체제의 개념을 이해하고 구성하는 프로그램, 컴퓨팅 시스템의 성능 저해 요인과 관리 방법, 운영 체제의 종류를 설명하고 운영 방식에 따른 유형별 특징을 이해하며, 운영 체제의 처리 방식의 차이를 설명할 수 있다.',
  '컴시 03-02':
    '자원의 의미와 주요 자원, 프로세서의 개념과 상태 및 상태 변화, 자원 점유 등을 설명할 수 있고, 여러 가지 스케줄링 방법에 대한 장단점과 교착 상태의 조건 및 해결 방법을 설명할 수 있다.',
  '컴시 03-03':
    '다중 프로그래밍 시스템에서 주기억 장치의 자원 관리 기법의 반입 기법, 배치 전략, 교체 전략을 설명하고, 단편화의 개념을 알고 단편화를 해결하는 방법을 설명할 수 있다.',
  '컴시 03-04':
    '보조 기억 장치의 디스크 스케줄링 개념을 이해하고 선입 선처리(FCFS) 스케줄링, 최소 탐색 시간 우선(SSTF) 스케줄링, 스캔(SCAN) 스케줄링, 순환 스캔(C-SCAN) 스케줄링 등의 디스크 스케줄링 기법을 설명할 수 있다.',
  '컴시 03-05':
    '가상기억 장치의 개념을 이해하고 가상기억 공간을 이용할 경우의 장단점을 설명할 수 있으며, 컴퓨팅 시스템에서 가상 메모리를 설정하고 관리할 수 있다.',
  '컴시 03-06':
    '입출력, 파일의 자원 관리 방법을 설명할 수 있다.',
  '컴시 04-01':
    '리눅스 운영 체제의 장단점과 기술적인 특징을 설명하고, 리눅스 설치 프로그램을 설치 과정에 따라 설치할 수 있다.',
  '컴시 04-02':
    '로그인 과정을 알고, 파일과 디렉터리를 다루는 목록, 현재 위치의 경로, 디렉터리 생성, 디렉터리 이동, 디렉터리 삭제, 파일 복사, 디렉터리 및 파일 이름 변경, 파일 삭제 등의 명령어를 사용할 수 있다.',
  '컴시 04-03':
    '사용자와 그룹에 관련된 명령어, 사용자 비밀번호에 관한 명령어 등을 사용하여 사용자를 효율적으로 관리하고, 파일의 유형과 파일 허가권에 대한 속성을 알며, 파일 소유권을 변경하는 명령어를 사용할 수 있다.',
  '컴시 04-04':
    '프로그램 설치, 파일 위치 검색, 파일 압축과 묶기, 리눅스 시스템의 종료 및 재부팅, 로그아웃, 에디터 등을 사용하는 방법을 알고 시스템을 사용할 수 있다.',
  '컴시 04-05':
    '네트워크 설정 방법을 이해하고 관련 명령어를 사용하여 네트워크 환경 설정 및 시스템 사용을 할 수 있다.',
};

function normalizeStandardText(text: string): string {
  return text.replace(/[·⋅‧･]/g, '·').replace(/\s+/g, ' ').trim();
}

describe('curriculum parser, ID lock, official PDF metadata & standard verification', () => {
  it('enforces 6 subjects / 26 units / 115 standards invariants and dynamic curriculumStats (E3)', () => {
    expect(curriculum.subjects).toHaveLength(6);

    const units = curriculum.subjects.flatMap((s) => s.units);
    const standards = units.flatMap((u) => u.standards);
    const groups = units.flatMap((u) => u.groups);
    const concepts = getAllConcepts();

    expect(units).toHaveLength(26);
    expect(standards).toHaveLength(115);
    expect(concepts.length).toBeGreaterThan(0);

    // Every concept has valid basis & level and non-empty fields
    let explicitCount = 0;
    let extendedCount = 0;
    let basicCount = 0;
    let advancedCount = 0;

    for (const c of concepts) {
      expect(['명시', '확장']).toContain(c.basis);
      expect(['기본', '심화']).toContain(c.level);
      expect(c.id.length).toBeGreaterThan(0);
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.summary.length).toBeGreaterThan(0);
      expect(c.standardRefs.length).toBeGreaterThan(0);
      if (c.basis === '명시') explicitCount += 1;
      if (c.basis === '확장') extendedCount += 1;
      if (c.level === '기본') basicCount += 1;
      if (c.level === '심화') advancedCount += 1;
    }

    expect(curriculumStats).toEqual({
      subjectCount: 6,
      unitCount: 26,
      standardCount: 115,
      conceptCount: concepts.length,
      basisCounts: {
        명시: explicitCount,
        확장: extendedCount,
      },
      levelCounts: {
        기본: basicCount,
        심화: advancedCount,
      },
      groupCount: groups.length,
    });

    // Generated curriculum-stats.json matches runtime curriculumStats
    expect(statsFromDisk).toEqual(curriculumStats);

    // Subject and unit lookup helpers
    expect(getSubjectById('info')?.code).toBe('INFO');
    expect(getSubjectById('info-science')?.code).toBe('CS');
    expect(getUnitById('1-1')?.title).toBe('컴퓨팅 시스템');
    expect(getUnitById('unknown-unit')).toBeUndefined();
  });

  it('parses [12정02-01 연계] linked ref and [12정03-09, 12정03-10] multi-code groups (E7)', () => {
    const unit12 = getUnitById('1-2');
    expect(unit12).toBeDefined();
    const group12A = unit12!.groups.find((g) => g.code === 'A');
    expect(group12A).toBeDefined();
    expect(group12A!.standardRefs).toEqual([
      { code: '12정02-01', relation: 'linked' },
    ]);
    expect(group12A!.concepts.length).toBeGreaterThan(0);
    for (const concept of group12A!.concepts) {
      expect(concept.standardRefs).toEqual([
        { code: '12정02-01', relation: 'linked' },
      ]);
    }

    const unit13 = getUnitById('1-3');
    expect(unit13).toBeDefined();
    const group13I = unit13!.groups.find((g) => g.code === 'I');
    expect(group13I).toBeDefined();
    expect(group13I!.standardRefs).toEqual([
      { code: '12정03-09', relation: 'direct' },
      { code: '12정03-10', relation: 'direct' },
    ]);
    for (const concept of group13I!.concepts) {
      expect(concept.standardRefs).toEqual([
        { code: '12정03-09', relation: 'direct' },
        { code: '12정03-10', relation: 'direct' },
      ]);
    }

    // Verify additional multi-code groups across subjects
    const unit21GroupD = getUnitById('2-1')!.groups.find((g) => g.code === 'D');
    expect(unit21GroupD!.standardRefs).toEqual([
      { code: '12인기01-03', relation: 'direct' },
      { code: '12인기01-04', relation: 'direct' },
    ]);
  });

  it('preserves all 15 public curriculum scope notes and strips private assessment text (S7)', () => {
    const allNotes = curriculum.subjects.flatMap((s) =>
      s.units.flatMap((u) => u.notes),
    );
    expect(allNotes).toHaveLength(15);
    for (const note of allNotes) {
      expect(note.length).toBeGreaterThan(10);
      expect(note.startsWith('>')).toBe(false);
    }

    const serialized = JSON.stringify(curriculum);
    expect(serialized).not.toContain('첨부하신');
    expect(serialized).not.toContain('2026학년도 2학기');

    // Parser rejects private assessment phrases if accidentally introduced
    const leakedMd = sourceMd.replace(
      '#### 세부 개념',
      '> ※ 첨부하신 2026학년도 2학기 평가계획 기준\n\n#### 세부 개념',
    );
    expect(() => parseCurriculumMarkdown(leakedMd, lockData)).toThrow();
  });

  it('preserves locked conceptIds across row insertion/reordering/group move, resolves aliases, and rejects invalid input (S2)', () => {
    const baseline = parseCurriculumMarkdown(sourceMd, lockData);
    const baselineUnit13 = baseline.data.subjects[0].units.find(
      (u) => u.id === '1-3',
    )!;
    const quickSortOriginal = baselineUnit13.groups
      .flatMap((g) => g.concepts)
      .find((c) => c.title === '퀵 정렬 (Quick Sort)')!;
    const selectionSortOriginal = baselineUnit13.groups
      .flatMap((g) => g.concepts)
      .find((c) => c.title === '선택 정렬 (Selection Sort)')!;
    const bubbleSortOriginal = baselineUnit13.groups
      .flatMap((g) => g.concepts)
      .find((c) => c.title === '버블 정렬 (Bubble Sort)')!;

    expect(quickSortOriginal.id).toBe('info-1-3-quick-sort');

    // 1) Row insertion (dynamic count allowed) + reordering + moving across groups in same unit
    const selectionRow =
      '| 선택 정렬 (Selection Sort) | 정렬되지 않은 부분에서 최솟값을 찾아 그 부분의 맨 앞 값과 교환. 시간 복잡도 O(n²) | 확장 | 기본 |';
    const bubbleRow =
      '| 버블 정렬 (Bubble Sort) | 인접한 두 값을 비교·교환. 한 회전마다 가장 큰 값이 뒤로 이동. O(n²) | 확장 | 기본 |';
    const quickRow =
      '| 퀵 정렬 (Quick Sort) | 피벗을 기준으로 작은 값과 큰 값으로 분할한 뒤 각 부분을 재귀적으로 정렬. 평균 O(n log n), 최악 O(n²) | 확장 | 심화 |';
    const insertedRow =
      '| 기수 정렬 (Radix Sort) | 자릿수별로 값을 분류해 정렬하는 비교 기반이 아닌 정렬 | 확장 | 심화 |';

    // Swap selection & bubble, insert a new row before them, and move quickRow into Group C (탐색 알고리즘)
    let mutatedMd = sourceMd.replace(
      `${selectionRow}\r\n${bubbleRow}`,
      `${insertedRow}\r\n${bubbleRow}\r\n${selectionRow}`,
    );
    if (mutatedMd === sourceMd) {
      mutatedMd = sourceMd.replace(
        `${selectionRow}\n${bubbleRow}`,
        `${insertedRow}\n${bubbleRow}\n${selectionRow}`,
      );
    }
    expect(mutatedMd).not.toBe(sourceMd);

    mutatedMd = mutatedMd.replace(quickRow, '');
    mutatedMd = mutatedMd.replace(
      '| 선형 탐색 (Linear Search) |',
      `${quickRow}\n| 선형 탐색 (Linear Search) |`,
    );

    const mutated = parseCurriculumMarkdown(mutatedMd, lockData);
    expect(mutated.data.stats.conceptCount).toBe(
      baseline.data.stats.conceptCount + 1,
    );

    const mutatedUnit13 = mutated.data.subjects[0].units.find(
      (u) => u.id === '1-3',
    )!;
    const mutatedAll13 = mutatedUnit13.groups.flatMap((g) => g.concepts);

    expect(
      mutatedAll13.find((c) => c.title === '선택 정렬 (Selection Sort)')?.id,
    ).toBe(selectionSortOriginal.id);
    expect(
      mutatedAll13.find((c) => c.title === '버블 정렬 (Bubble Sort)')?.id,
    ).toBe(bubbleSortOriginal.id);
    expect(
      mutatedAll13.find((c) => c.title === '퀵 정렬 (Quick Sort)')?.id,
    ).toBe(quickSortOriginal.id);
    // Moved to group C, yet kept its locked conceptId!
    expect(
      mutatedAll13.find((c) => c.title === '퀵 정렬 (Quick Sort)')?.groupCode,
    ).toBe('C');
    // Newly inserted row gets a fresh unique ID
    const insertedConcept = mutatedAll13.find(
      (c) => c.title === '기수 정렬 (Radix Sort)',
    );
    expect(insertedConcept?.id).toBe('info-1-3-radix-sort');

    // 2) Alias resolution in parser lockData and runtime helper
    const lockWithAlias: ConceptIdLock = {
      ...lockData,
      aliases: {
        ...lockData.aliases,
        'legacy-quick-sort-id': quickSortOriginal.id,
      },
    };
    const withAlias = parseCurriculumMarkdown(sourceMd, lockWithAlias);
    expect(withAlias.data.aliases['legacy-quick-sort-id']).toBe(
      quickSortOriginal.id,
    );
    expect(
      resolveConceptId('legacy-quick-sort-id', withAlias.data.aliases),
    ).toBe(quickSortOriginal.id);
    expect(resolveConceptId(quickSortOriginal.id)).toBe(quickSortOriginal.id);
    expect(getConceptById(quickSortOriginal.id)?.title).toBe(
      '퀵 정렬 (Quick Sort)',
    );

    // 3) Invalid 근거 throws
    const invalidBasisMd = sourceMd.replace(
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 확장 | 기본 |',
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 임의 | 기본 |',
    );
    expect(() => parseCurriculumMarkdown(invalidBasisMd, lockData)).toThrow();

    // 4) Invalid 수준 throws
    const invalidLevelMd = sourceMd.replace(
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 확장 | 기본 |',
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 확장 | 고급 |',
    );
    expect(() => parseCurriculumMarkdown(invalidLevelMd, lockData)).toThrow();

    // 5) Duplicate concept title in same unit throws
    const dupTitleMd = sourceMd.replace(
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 확장 | 기본 |',
      '| 비트와 바이트 | 정보의 최소 단위 비트(0·1), 8비트 = 1바이트, 용량 단위 | 확장 | 기본 |\n| 비트와 바이트 | 중복 테스트 행 | 확장 | 기본 |',
    );
    expect(() => parseCurriculumMarkdown(dupTitleMd, lockData)).toThrow();

    // 6) Unknown standard reference in group header throws
    const unknownStdMd = sourceMd.replace(
      '##### A. 네트워크 [12정01-01]',
      '##### A. 네트워크 [12정01-99]',
    );
    expect(() => parseCurriculumMarkdown(unknownStdMd, lockData)).toThrow();
  });

  it('verifies official metadata and commentary for 22 general and 4 vocational units (S7)', async () => {
    expect(getCurriculumKind(undefined)).toBe('general');
    expect(SUBJECT_META['computer-systems'].kind).toBe('vocational');
    expect(SUBJECT_META['computer-systems'].goals).toHaveLength(4);
    const vocationalUnits: Record<string, { elements: number; codes: string[] }> = {
      '6-1': { elements: 3, codes: [] },
      '6-2': { elements: 3, codes: ['컴시 02-02', '컴시 02-03'] },
      '6-3': { elements: 6, codes: [] },
      '6-4': { elements: 5, codes: ['컴시 04-01'] },
    };
    for (const subjectId of PDF_SUBJECT_IDS) {
      const meta = SUBJECT_META[subjectId];
      expect(meta.hasOfficialPdf).toBe(true);
      expect(meta.sourceCitation).toBe(SUBJECT_CITATIONS[subjectId]);
      expect(meta.natureSummary.length).toBeGreaterThan(20);
      expect(meta.goals.length).toBeGreaterThanOrEqual(4);
    }

    const validStandardCodes = new Set(
      curriculum.subjects.flatMap((s) =>
        s.units.flatMap((u) => u.standards.map((st) => st.code)),
      ),
    );

    let verifiedPdfUnitCount = 0;
    for (const subjectId of PDF_SUBJECT_IDS) {
      const subject = getSubjectById(subjectId)!;
      const commentaryMap = await loadSubjectCommentary(subjectId);

      for (const unit of subject.units) {
        verifiedPdfUnitCount += 1;

        // UnitCurriculumMeta checks
        const unitMeta = getUnitMeta(unit.id);
        expect(unitMeta).toBeDefined();
        expect(UNIT_META[unit.id]).toEqual(unitMeta);
        expect(unitMeta!.hasOfficialPdf).toBe(true);
        expect(unitMeta!.sourceCitation).toBe(SUBJECT_CITATIONS[subjectId]);

        // UnitOfficialCommentary checks
        const commentary = commentaryMap[unit.id];
        expect(commentary).toBeDefined();
        expect(commentary.unitId).toBe(unit.id);
        expect(commentary.hasOfficialPdf).toBe(true);
        expect(commentary.sourceCitation).toBe(SUBJECT_CITATIONS[subjectId]);

        const kind = getCurriculumKind(unitMeta);
        expect(kind).toBe(getCurriculumKind(SUBJECT_META[subjectId]));
        expect(getCurriculumKind(commentary)).toBe(kind);
        expect(kind).toBe(subjectId === 'computer-systems' ? 'vocational' : 'general');
        const commentaryCodes = Object.keys(commentary.standards);
        if (kind === 'vocational') {
          const { elements, codes } = vocationalUnits[unit.id];
          expect(unitMeta!.learningElements).toHaveLength(elements);
          expect(unitMeta!.coreIdeas).toEqual([]);
          expect(unitMeta!.contentElements).toEqual({ knowledge: [], process: [], attitude: [] });
          expect(commentaryCodes).toHaveLength(0);
          expect(commentary.considerations).toHaveLength(codes.length);
          for (const [i, code] of codes.entries()) {
            expect(commentary.considerations[i].startsWith(`[${code}]`)).toBe(true);
          }
          continue;
        }

        expect(unitMeta!.coreIdeas.length).toBeGreaterThan(0);
        expect(unitMeta!.contentElements.knowledge.length).toBeGreaterThan(0);
        expect(unitMeta!.contentElements.process.length).toBeGreaterThan(0);
        expect(unitMeta!.contentElements.attitude.length).toBeGreaterThan(0);
        expect(commentary.considerations.length).toBeGreaterThan(0);
        expect(commentaryCodes.length).toBeGreaterThan(0);
        const unitStandardCodeSet = new Set(unit.standards.map((st) => st.code));
        for (const code of commentaryCodes) {
          expect(validStandardCodes.has(code)).toBe(true);
          expect(unitStandardCodeSet.has(code)).toBe(true);
          expect(commentary.standards[code].length).toBeGreaterThan(10);
        }
      }
    }

    expect(verifiedPdfUnitCount).toBe(26);
  });

  it('matches all 115 verbatim PDF standards across six subjects', () => {
    const parsedPdfStandards = Object.fromEntries(
      curriculum.subjects.flatMap((s) =>
        s.units.flatMap((u) => u.standards.map((st) => [st.code, st.text])),
      ),
    );
    expect(Object.keys(OFFICIAL_PDF_STANDARDS)).toHaveLength(115);
    expect(Object.keys(parsedPdfStandards)).toHaveLength(115);

    for (const [code, officialText] of Object.entries(OFFICIAL_PDF_STANDARDS)) {
      const parsedText = parsedPdfStandards[code];
      expect(parsedText, `Missing parsed standard ${code}`).toBeDefined();
      expect(
        normalizeStandardText(parsedText),
        `Mismatch on standard ${code}`,
      ).toBe(normalizeStandardText(officialText));
    }
  });

  it('info-science has official commentary counts from the PDF', async () => {
    const c = await loadSubjectCommentary('info-science');
    const units = ['5-1', '5-2', '5-3', '5-4'];
    expect(units.map((u) => Object.keys(c[u].standards).length)).toEqual([2, 1, 3, 1]);
    expect(units.map((u) => c[u].considerations.length)).toEqual([2, 3, 4, 4]);
    expect(Object.keys(c['5-3'].standards)).toEqual(['12정과03-02', '12정과03-04', '12정과03-05']);
    expect(c['5-3'].standards['12정과03-02']).toContain('문제를 해결할 수 있는 알고리즘을 설계');
    expect(c['5-4'].standards['12정과04-02']).toContain('문제 분석 및 구조화');
  });

  it('links identical cross-unit concepts via getRelatedConcepts and excludes name-only collisions (E5)', () => {
    expect(RELATED_CONCEPT_GROUPS).toHaveLength(23);

    // Every conceptId inside RELATED_CONCEPT_GROUPS must exist in curriculum.json
    for (const group of RELATED_CONCEPT_GROUPS) {
      expect(group.length).toBeGreaterThanOrEqual(2);
      for (const id of group) {
        expect(getConceptById(id), `Unknown related conceptId: ${id}`).toBeDefined();
      }
    }

    const all = getAllConcepts();
    const kmeans22 = all.find(
      (c) => c.unitId === '2-2' && c.title === 'k-평균 (k-Means)',
    )!;
    const kmeans33 = all.find(
      (c) => c.unitId === '3-3' && c.title === 'k-평균 (k-Means)',
    )!;
    expect(kmeans22).toBeDefined();
    expect(kmeans33).toBeDefined();

    const relatedFrom22 = getRelatedConcepts(kmeans22.id);
    expect(relatedFrom22.map((c) => c.id)).toEqual([kmeans33.id]);
    const relatedFrom33 = getRelatedConcepts(kmeans33.id);
    expect(relatedFrom33.map((c) => c.id)).toEqual([kmeans22.id]);

    // Name-only collisions must NOT be linked
    const comp11 = all.find(
      (c) => c.unitId === '1-1' && c.title === '구성 요소',
    )!;
    const comp42 = all.find(
      (c) => c.unitId === '4-2' && c.title === '구성 요소',
    )!;
    expect(comp11).toBeDefined();
    expect(comp42).toBeDefined();
    expect(getRelatedConcepts(comp11.id)).toEqual([]);
    expect(getRelatedConcepts(comp42.id)).toEqual([]);

    const ex51 = all.find(
      (c) => c.unitId === '5-1' && c.title === '대표 예제',
    )!;
    const ex53 = all.find(
      (c) => c.unitId === '5-3' && c.title === '대표 예제',
    )!;
    expect(ex51).toBeDefined();
    expect(ex53).toBeDefined();
    expect(getRelatedConcepts(ex51.id)).toEqual([]);
    expect(getRelatedConcepts(ex53.id)).toEqual([]);

    // Search concepts works with query and filters
    const searchRes = searchConcepts('허프만', {
      subjectId: 'info',
      basis: '확장',
      level: '기본',
    });
    expect(searchRes.some((c) => c.title.includes('허프만'))).toBe(true);
    expect(searchRes.every((c) => c.subjectId === 'info')).toBe(true);
  });

  it('guards lookup helpers against Object.prototype keys and prevents getAllConcepts() mutation leaks', () => {
    for (const protoKey of ['toString', 'constructor', '__proto__']) {
      expect(resolveConceptId(protoKey)).toBe(protoKey);
      expect(typeof resolveConceptId(protoKey)).toBe('string');
      expect(getConceptById(protoKey)).toBeUndefined();
      expect(getRelatedConcepts(protoKey)).toEqual([]);
      expect(getUnitMeta(protoKey)).toBeUndefined();
    }

    const originalCount = getAllConcepts().length;
    const originalFirstId = getAllConcepts()[0].id;
    const originalSearchCount = searchConcepts('허프만').length;

    const leaked = getAllConcepts();
    leaked.reverse();
    leaked.pop();

    expect(getAllConcepts()).toHaveLength(originalCount);
    expect(getAllConcepts()[0].id).toBe(originalFirstId);
    expect(searchConcepts('허프만')).toHaveLength(originalSearchCount);
  });

  it('handles omitted subject subtitle without swallowing standards and throws on concept rows before a group heading', () => {
    // 1) Omitting the subtitle line under "## 1. 정보" must not swallow the first standard of unit 1-1
    const noSubtitleMd = sourceMd.replace(
      '일반 선택 과목 · 단원 5개 · 성취기준 23개 · 세부 개념 112개',
      '',
    );
    expect(noSubtitleMd).not.toBe(sourceMd);

    const parsedNoSubtitle = parseCurriculumMarkdown(noSubtitleMd, lockData);
    const infoSubject = parsedNoSubtitle.data.subjects[0];
    expect(infoSubject.category).toBe('');
    expect(infoSubject.units[0].standards).toHaveLength(3);
    expect(infoSubject.units[0].standards[0].code).toBe('12정01-01');

    // 2) Concept table row directly under "#### 세부 개념" without a "#####" group heading throws
    const orphanRowMd = sourceMd.replace(
      '#### 세부 개념\r\n\r\n##### A. 네트워크 [12정01-01]',
      '#### 세부 개념\r\n\r\n| 고아 개념 | 그룹 헤더 없이 등장한 행 | 명시 | 기본 |\r\n\r\n##### A. 네트워크 [12정01-01]',
    );
    const effectiveOrphanMd =
      orphanRowMd !== sourceMd
        ? orphanRowMd
        : sourceMd.replace(
            '#### 세부 개념\n\n##### A. 네트워크 [12정01-01]',
            '#### 세부 개념\n\n| 고아 개념 | 그룹 헤더 없이 등장한 행 | 명시 | 기본 |\n\n##### A. 네트워크 [12정01-01]',
          );
    expect(effectiveOrphanMd).not.toBe(sourceMd);
    expect(() => parseCurriculumMarkdown(effectiveOrphanMd, lockData)).toThrow(
      /group heading/i,
    );
  });
});
