import { deepFreeze } from '../lib/deepFreeze';
import type { LabMission } from '../labs/types';

/**
 * 교사가 직접 검수·수정할 수 있도록 체험 랩 코드와 분리 보관하는 탐구 질문과 힌트.
 * 키 구조: LAB_MISSIONS[labId][presetId] -> LabMission[]
 */
export const LAB_MISSIONS: Record<string, Record<string, LabMission[]>> = deepFreeze({
  'iot-physical-lab': {
    'iot-4stage': [
      {
        id: 'iot-4stage-m1',
        question:
          '흙의 수분을 32%로 두고 인터넷만 끊어 보세요. 밸브, 클라우드 기록, 휴대폰 알림 중 계속 작동하는 것은 무엇인가요?',
        hint: '물방울과 휴대폰 그림을 비교하세요. 어떤 일에 인터넷이 필요한지 생각해 보세요.',
      },
      {
        id: 'iot-4stage-m2',
        question:
          '기본 급수 기준 40%에서 인터넷을 끊고 수분을 40%에서 39%로 바꿔 보세요. 그다음 다시 연결하면 무엇이 달라지나요?',
        hint: '수분이 기준과 같을 때도 물이 나왔나요? 장치가 직접 판단한 일과 클라우드를 거친 일을 나눠 보세요.',
      },
    ],
    'physical-pwm': [
      {
        id: 'physical-pwm-m1',
        question:
          '조명 조절기에서 25%와 75%를 번갈아 눌러 보세요. 더 밝을 때 파란 띠의 폭은 어떻게 달라지나요?',
        hint: '한 번 켜졌다 꺼지는 구간에서 파란 띠와 흰 빈칸이 각각 얼마나 긴지 비교하세요.',
      },
      {
        id: 'physical-pwm-m2',
        question:
          '조절기를 50%에 맞추고 ‘더 해 보기’에서 스위치 입력을 사용해 보세요. 같은 밝기를 만들 수 있나요? 그 이유를 신호로 설명해 보세요.',
        hint: '스위치를 켰을 때와 껐을 때의 파란 띠를 50%일 때와 비교하세요.',
      },
    ],
  },

  'sorting-lab': {
    'basic-compare': [
      {
        id: 'basic-compare-m1',
        question: '거의 다 정리돼 있어도 끝까지 훑은 쪽은 왜 그랬을까?',
        hint: '옆자리만 확인하고 멈출 수 있는 경우를 찾아보세요.',
      },
      {
        id: 'basic-compare-m2',
        question:
          '배열 상태를 "역순"으로 설정했을 때 버블·선택·삽입 정렬 중 교환(swap) 횟수가 가장 적은 알고리즘을 찾고 그 이유를 설명해 보세요.',
        hint: '선택 정렬은 한 회전에서 최솟값 위치를 기억했다가 마지막에 최대 1번만 교환하므로, 역순에서도 교환 횟수가 최대 n-1번으로 유지됩니다.',
      },
    ],
    'divide-conquer': [
      {
        id: 'divide-conquer-m1',
        question: '처음부터 크기가 다른 두 묶음이 생긴 까닭은 뭘까?',
        hint: '첫 방법에서는 카드의 값, 다음 방법에서는 카드의 위치를 눈여겨보세요.',
      },
      {
        id: 'divide-conquer-m2',
        question:
          '무작위 배열과 이미 정렬된 배열에서 퀵 정렬과 병합 정렬의 비교 횟수를 비교해 보고, 입력 상태에 따른 안정적 성능 차이를 정리해 보세요.',
        hint: '병합 정렬은 항상 절반씩 나누어 일정한 O(n log n) 비교를 유지하는 반면, 퀵 정렬은 피벗 분할이 한쪽으로 치우치면 비교 횟수가 크게 늘어날 수 있습니다.',
      },
    ],
  },

  'compression-lab': {
    'lossless-rle-huffman': [
      {
        id: 'lossless-rle-huffman-m1',
        question: '어떤 문자열은 압축하고 나서 왜 더 길어질까?',
        hint: '글자를 적을 때 반복 횟수도 같이 저장한다는 점에 주목하세요.',
      },
      {
        id: 'lossless-rle-huffman-m2',
        question:
          '"ABRACADABRA"에서 가장 자주 등장하는 문자와 드물게 등장하는 문자의 허프만 코드 길이를 비교하고, 왜 접두어(prefix)가 겹치지 않는지 트리 구조로 설명해 보세요.',
        hint: '허프만 트리에서 모든 문자는 단말 노드(leaf)에만 배치되므로, 어떤 문자의 비트 코드도 다른 문자 코드의 앞부분이 되지 않습니다.',
      },
    ],
    'lossless-vs-lossy': [
      {
        id: 'lossless-vs-lossy-m1',
        question: '결과만 보고 원래 어느 쪽이 더 밝았는지 알 수 있을까?',
        hint: '숫자가 달랐던 두 칸이 같은 밝기 구간에 들어가는지 살펴보세요.',
      },
      {
        id: 'lossless-vs-lossy-m2',
        question:
          '소리 파형의 표본화 주파수(Hz)와 양자화 비트 수를 단계적으로 줄여 보며, 원본 아날로그 파형과의 오차와 데이터 용량 사이의 트레이드오프를 정리해 보세요.',
        hint: '표본화 주파수가 낮아지면 파형의 세밀한 굴곡을 놓치고, 양자화 비트가 줄면 진폭의 계단 오차가 커지지만 필요한 비트 수는 비례해 줄어듭니다.',
      },
    ],
    'digital-bits': [
      {
        id: 'digital-bits-m1',
        question: '글자 수만 세면 저장 공간을 알 수 있을까?',
        hint: '글자 옆에 표시된 바이트 칸을 세어 보세요.',
      },
      {
        id: 'digital-bits-m2',
        question:
          '이미지의 가로·세로 해상도를 각각 2배로 늘릴 때와 색 깊이를 8비트에서 24비트로 늘릴 때 비압축 용량이 각각 몇 배로 늘어나는지 계산해 보세요.',
        hint: '이미지 용량은 (가로 × 세로 × 색 깊이)이므로, 가로·세로가 모두 2배가 되면 픽셀 수는 4배, 색 깊이가 3배가 되면 용량은 3배가 됩니다.',
      },
    ],
  },

  'pathfinding-lab': {
    'maze-compare': [
      {
        id: 'maze-compare-m1',
        question: '더 돌아간 길이 어떻게 더 저렴할까?',
        hint: '한 칸 들어갈 때 드는 비용이 특별히 큰 곳을 찾아보세요.',
      },
      {
        id: 'maze-compare-m2',
        question:
          '가중치가 없는 미로에서 BFS와 DFS가 찾은 경로 길이를 비교하고, DFS가 최단 경로를 보장하지 못하는 이유를 탐색 순서로 설명해 보세요.',
        hint: 'BFS는 시작점에서 거리 1, 2, 3… 순으로 넓게 확장하지만, DFS는 한 갈래를 끝까지 파고들기 때문에 우회 경로를 먼저 발견할 수 있습니다.',
      },
    ],
    'astar-heuristic': [
      {
        id: 'astar-heuristic-m1',
        question: '목표까지 남은 거리만 보면 어떤 비용을 놓칠까?',
        hint: '지금까지 쓴 비용에 앞으로 들 것 같은 비용을 더해 보세요.',
      },
      {
        id: 'astar-heuristic-m2',
        question:
          '4방향 이동 격자에서 맨해튼 거리와 유클리드 거리 휴리스틱을 전환하며 방문 노드 수 차이를 비교해 보세요. 어느 쪽이 더 적은 노드를 탐색하나요?',
        hint: '4방향 격자에서는 맨해튼 거리가 실제 최단 이동 거리에 더 가깝게(더 타이트하게) 추정하면서도 과대평가하지 않아 방문 노드를 더 줄여 줍니다.',
      },
    ],
    'eight-puzzle': [
      {
        id: 'eight-puzzle-m1',
        question: '같은 길이의 풀이인데 왜 한쪽은 덜 살펴봤을까?',
        hint: '풀이에 필요한 이동 수와 푸는 도중 펼친 상태 수를 따로 세어 보세요.',
      },
    ],
  },

  'data-prep-viz-lab': {
    'preprocess-iqr': [
      {
        id: 'preprocess-iqr-m1',
        question: '긴 기록 하나가 평균과 중앙값에 미친 영향은 왜 다를까?',
        hint: '모든 값의 합과 크기순 가운데 자리 중 무엇이 더 달라졌나요?',
      },
      {
        id: 'preprocess-iqr-m2',
        question:
          '결측치 처리 방식을 삭제·평균 대체·중앙값 대체로 바꾸어 보고, Min-Max 정규화와 Z-score 표준화를 적용했을 때 값의 범위가 어떻게 달라지는지 비교해 보세요.',
        hint: 'Min-Max 정규화는 모든 값을 [0, 1] 구간으로 맞추고, Z-score 표준화는 평균 0·표준편차 1을 기준으로 각 값이 평균에서 얼마나 떨어졌는지 나타냅니다.',
      },
    ],
    'viz-distortion-corr': [
      {
        id: 'viz-distortion-corr-m1',
        question: '두 배처럼 보이면 실제 값도 두 배일까?',
        hint: '막대가 시작하는 눈금과 꼭대기 숫자를 따로 읽어 보세요.',
      },
      {
        id: 'viz-distortion-corr-m2',
        question:
          '기온-아이스크림 산점도의 상관계수 r을 확인한 뒤, 심슨의 역설 데이터에서 "전체 집계"와 "학과별 집계"를 전환해 경향이 반대로 뒤집히는 이유를 설명해 보세요.',
        hint: '두 집단이 경쟁률이 서로 다른 학과에 치우쳐 지원하면, 모든 개별 학과에서 A의 합격률이 높아도 전체 합산에서는 B가 더 높아 보이는 역전이 일어납니다.',
      },
    ],
    'table-join': [
      {
        id: 'table-join-m1',
        question: '어느 명단의 누구를 남기는 규칙일까?',
        hint: '그 학생의 이름과 동아리 칸을 따로 확인하세요.',
      },
    ],
  },

  'search-bigo-lab': {
    'search-compare': [
      {
        id: 'search-compare-m1',
        question: '카드를 두 배로 늘려도 한쪽은 왜 몇 번만 더 볼까?',
        hint: '한 장씩 넘길 때와 가운데에서 절반씩 지울 때 남는 장수를 보세요.',
      },
      {
        id: 'search-compare-m2',
        question:
          '해시 테이블 크기를 작게(7 또는 11) 두고 체이닝과 선형 조사로 전환해 보세요. 해시 충돌이 늘어나면 탐색 비교 횟수가 왜 1회를 초과하는지 적재율(α)과 함께 설명해 보세요.',
        hint: '서로 다른 키가 같은 버킷 주소로 매핑되면 체이닝은 연결 리스트를, 선형 조사는 인접 빈 슬롯을 차례로 검사해야 하므로 적재율이 높아질수록 비교 횟수가 늘어납니다.',
      },
    ],
    'bigo-growth': [
      {
        id: 'bigo-growth-m1',
        question: '작은 입력에서 빨라 보였던 방법을 계속 써도 될까?',
        hint: '늘리기 전과 후를 나눠 몇 배인지 확인하세요.',
      },
      {
        id: 'bigo-growth-m2',
        question:
          '하단 시간·공간 복잡도 표에서 같은 알고리즘이라도 최선·평균·최악의 경우가 달라지는 사례(예: 삽입 정렬, 퀵 정렬, 해시 탐색)를 찾고 그 이유를 설명해 보세요.',
        hint: '입력 데이터의 초기 배치(이미 정렬됨, 피벗 편향, 해시 충돌 집중)에 따라 실제 연산 횟수가 크게 달라집니다.',
      },
    ],
  },

  'crypto-lab': {
    'classical-ciphers': [
      {
        id: 'classical-ciphers-m1',
        question: '글자가 달라도 반복된 모양이 남는 이유는 뭘까?',
        hint: '가장 자주 나온 글자가 무엇인지, 그 글자가 몇 번 나왔는지 비교하세요.',
      },
      {
        id: 'classical-ciphers-m2',
        question:
          '같은 문장에 치환 암호(시저·비즈네르)와 전치 암호(레일펜스·열 전치)를 각각 적용해 보고, 암호문의 문자 종류·빈도 분포가 어떻게 다른지 비교해 보세요.',
        hint: '치환 암호는 문자의 값 자체를 바꾸지만, 전치 암호는 원래 문자를 유지한 채 배치 순서만 뒤섞습니다.',
      },
    ],
    'modern-crypto-hash': [
      {
        id: 'modern-crypto-hash-m1',
        question: '어떤 열쇠를 다른 사람에게 줘도 받는 사람의 비밀 열쇠는 그대로 남을까?',
        hint: '누가 원문을 열어야 하는지, 전달 경로에 무엇이 있었는지 살펴보세요.',
      },
      {
        id: 'modern-crypto-hash-m2',
        question:
          'SHA-256 해시 보기에서 입력 문장의 1글자만 바꾸고 256비트 차이 격자의 반전 비율(%)을 확인해 보세요. 또 전자 서명 보기에서 문서 위변조를 켰을 때 검증 결과를 정리해 보세요.',
        hint: '암호학적 해시 함수는 단방향이라 복호화할 수 없으며, 입력이 1비트·1글자만 바뀌어도 출력 비트의 약 50%가 뒤집히는 눈사태 효과 덕분에 위변조를 즉시 탐지할 수 있습니다.',
      },
    ],
  },

  'network-lab': {
    'wired-wireless': [
      {
        id: 'wired-wireless-m1',
        question: '벽을 바꾼 효과가 두 방식에서 같았을까?',
        hint: '전송 방식별로 벽을 바꾸기 전후의 손실률 한 가지만 비교하세요.',
      },
      {
        id: 'wired-wireless-m2',
        question:
          'UTP 이더넷의 거리를 100m 이상으로 늘려 보며 나타나는 변화를 확인하고, 교실·가정 네트워크 구성도에서 스위치(MAC)와 라우터(IP)의 역할을 구분해 보세요.',
        hint: '스위치는 같은 지역 네트워크(LAN) 안에서 물리 주소(MAC)로 프레임을 전달하고, 라우터는 서로 다른 네트워크 사이에서 논리 주소(IP)로 경로를 결정합니다.',
      },
    ],
    'packet-routing': [
      {
        id: 'packet-routing-m1',
        question: '마지막 목적지가 같은데 왜 전달할 때마다 받는 장비가 바뀔까?',
        hint: '주소가 같은 부분과 달라진 부분을 한 줄씩 짚어 보세요.',
      },
      {
        id: 'packet-routing-m2',
        question:
          '혼잡 링크(R1-R2)와 패킷 손실(#2)을 설정한 뒤 TCP와 UDP를 각각 실행해 총 단계 수, 재전송 횟수, 수신측 복원 문장의 무결성(%) 차이를 비교해 보세요.',
        hint: 'TCP는 순서 번호 재정렬·ACK·타임아웃 재전송으로 100% 무결성을 보장하지만 단계가 늘어나고, UDP는 재전송 없이 빠르게 전달하는 대신 손실 구간이 비게 됩니다.',
      },
    ],
  },

  'programming-basics-lab': {
    'control-flow-tracer': [
      {
        id: 'control-flow-tracer-m1',
        question: '점수 하나가 어떤 갈림길을 바꿨을까?',
        hint: '각 점수에서 처음으로 맞는 조건을 찾아보세요.',
      },
      {
        id: 'control-flow-tracer-m2',
        question:
          '중첩 반복(복합 제어) 템플릿에서 행(rows)=3, 열(cols)=4로 두고 바깥 반복 변수 r과 안쪽 반복 변수 c의 변화 순서를 관찰해 보세요. 안쪽 조건문은 총 몇 번 평가되나요?',
        hint: '바깥 반복이 1번 돌 때마다 안쪽 반복이 cols번 전부 실행되므로, 안쪽 블록은 총 rows × cols = 12번 실행됩니다.',
      },
    ],
    'types-and-arrays': [
      {
        id: 'types-and-arrays-m1',
        question: '어떤 소수는 왜 끝자리까지 정확히 저장되지 않을까?',
        hint: '0.25와 0.5를 각각 2의 거듭제곱을 분모로 하는 분수로 써 보세요.',
      },
      {
        id: 'types-and-arrays-m2',
        question:
          '2차원 배열 보기에서 행 우선(row-major)과 열 우선(col-major) 순회를 재생하며 1차원 연속 메모리 오프셋(r × cols + c)의 이동 간격(stride) 차이를 비교해 보세요.',
        hint: '행 우선 순회는 메모리 주소를 +1씩 연속으로 방문하지만, 열 우선 순회는 매 단계 +cols만큼 건너뛰어 접근합니다.',
      },
    ],
    'oop-instances': [
      {
        id: 'oop-instances-m1',
        question: '이름이 두 개면 안에 든 물건도 항상 두 개일까?',
        hint: '이름이 가리키는 카드와 그 안의 대출 수를 구별해 보세요.',
      },
      {
        id: 'oop-instances-m2',
        question:
          '허용 범위를 벗어나는 메서드 호출(예: 잔액 부족 출금·대출 한도 초과)을 시도해 캡슐화 보호 동작을 확인하고, 기본 클래스와 상속 하위 클래스의 동작(다형성) 차이를 적어 보세요.',
        hint: '비공개 속성을 메서드로만 변경하게 하면 잘못된 상태 변화를 막을 수 있으며, 하위 클래스는 메서드를 재정의해 같은 호출에도 다른 결과를 낼 수 있습니다.',
      },
    ],
  },

  'recursion-stack-lab': {
    'call-stack-trace': [
      {
        id: 'call-stack-trace-m1',
        question: '먼저 시작했는데 왜 마지막까지 기다렸을까?',
        hint: '지금 기다리는 값은 어느 함수가 돌려주나요?',
      },
      {
        id: 'call-stack-trace-m2',
        question:
          '지역·전역·매개변수 예제에서 전역 변수와 프레임별 지역 변수의 위치 차이를 확인하고, "기저 조건 누락" 예제를 실행해 왜 스택 오버플로가 발생하는지 설명해 보세요.',
        hint: '종료 기준(기저 조건)이 없으면 프레임이 해제되지 않고 계속 쌓여 허용된 스택 메모리 깊이를 초과하게 됩니다.',
      },
    ],
    'recursion-vs-iteration': [
      {
        id: 'recursion-vs-iteration-m1',
        question: '답이 같은데 계산이 줄어든 까닭은 뭘까?',
        hint: '4번째 수가 두 번째로 필요할 때, 다시 더하는지 저장한 값을 읽는지 살펴보세요.',
      },
      {
        id: 'recursion-vs-iteration-m2',
        question:
          '하노이 탑에서 원판 수를 2, 3, 4, 5개로 바꾸며 최소 이동 횟수의 규칙(2ⁿ − 1)을 확인하고, 가장 큰 원판을 옮기기 전후의 재귀 호출 구조를 설명해 보세요.',
        hint: 'n개 원판 이동은 ① 위 n−1개를 보조 기둥으로 이동 → ② 가장 큰 원판 1개를 목표 기둥으로 이동 → ③ n−1개를 목표 기둥으로 이동하는 3단계 재귀 관계로 표현됩니다.',
      },
    ],
  },

  'data-structures-lab': {
    'stack-queue': [
      {
        id: 'stack-queue-m1',
        question: '맨 끝 다음 자리를 어떻게 정하면 빈칸을 다시 쓸까?',
        hint: '마지막 칸 다음에 넣을 위치를 각 줄에서 찾아보세요.',
      },
      {
        id: 'stack-queue-m2',
        question:
          '괄호 검사 모드에서 "([)]"와 "((3+4)*2)-5"를 비교하고, 후위 표기법 모드에서 "((3+4)*2)-5"가 괄호 없이 계산되는 과정을 스택 변화와 함께 정리해 보세요.',
        hint: '스택은 가장 최근에 연 괄호나 연산자를 먼저 꺼내(LIFO) 짝 검사와 연산자 우선순위 처리를 깔끔하게 수행합니다.',
      },
    ],
    'tree-graph': [
      {
        id: 'tree-graph-m1',
        question: '한 번 연결했는데 왜 표의 두 곳이 달라질까?',
        hint: '행을 출발점, 열을 도착점으로 읽고 반대 방향도 확인하세요.',
      },
      {
        id: 'tree-graph-m2',
        question:
          '이진 탐색 트리(BST)에서 전위·중위·후위 순회를 실행해 오름차순으로 정렬되는 순회를 찾고, MST 보기에서 Kruskal과 Prim의 최종 가중치 합을 비교해 보세요(비연결 그래프도 확인).',
        hint: 'BST의 중위 순회(왼쪽→루트→오른쪽)는 항상 오름차순 결과를 냅니다. 연결 그래프에서는 Kruskal과 Prim 모두 같은 최소 가중치 합(V−1개 간선)을 찾으며, 비연결 그래프에서는 최소 신장 숲이 구성됩니다.',
      },
    ],
  },

  'paradigm-algo-lab': {
    'backtracking-bnb': [
      {
        id: 'backtracking-bnb-m1',
        question: '끝까지 놓아 보지 않아도 멈출 수 있는 이유는 뭘까?',
        hint: '앞서 놓은 퀸과 같은 열이나 대각선에 놓이는 칸을 살펴보세요.',
      },
      {
        id: 'backtracking-bnb-m2',
        question:
          '0/1 배낭 분기한정법(B&B)에서 용량 7일 때 상한(ub) 계산과 가지 배제(ub ≤ best) 노드를 찾아보고, 백트래킹의 가지치기와 분기한정법의 가지치기가 어떻게 다른지 정리해 보세요.',
        hint: '백트래킹은 제약 조건 위반(예: 무게 초과)으로 가지를 치지만, 분기한정법은 현재 최적해보다 더 나은 값을 낼 수 없는(상한 ≤ 최적값) 가지까지 추가로 배제합니다.',
      },
    ],
    'greedy-vs-dp': [
      {
        id: 'greedy-vs-dp-m1',
        question: '처음에 가장 큰 것을 골랐는데 왜 동전이 더 필요했을까?',
        hint: '첫 동전을 고른 뒤 얼마가 남고 몇 개로 채울 수 있는지 보세요.',
      },
      {
        id: 'greedy-vs-dp-m2',
        question:
          '0/1 배낭 문제(용량 7)에서 가치 밀도(v/w) 순 탐욕 선택(A+B=27)과 2D DP 테이블 dp[i][w]의 최적해(B+C=31)를 비교하고, 분할정복과 동적계획법의 핵심 차이를 적어 보세요.',
        hint: '물건을 쪼갤 수 없는 0/1 배낭에서는 탐욕이 최적이 아닐 수 있으며, DP는 중복되는 부분 문제의 결과를 표(타뷸레이션)나 캐시(메모이제이션)에 저장해 재계산을 막습니다.',
      },
    ],
  },

  'regression-lab': {
    'stat-vs-ml-regression': [
      {
        id: 'stat-vs-ml-regression-m1',
        question: '자료가 같은데 새 값을 맞힌 점수는 왜 바뀔까?',
        hint: '어떤 점이 훈련에 쓰였는지, 어느 점으로 시험했는지 확인하세요.',
      },
      {
        id: 'stat-vs-ml-regression-m2',
        question:
          '데이터셋을 "일평균 기온과 학교 냉난방 전력 수요"로 바꾸어 잔차 플롯의 패턴을 확인하고, 규제 강도(λ)를 높일 때 Ridge(L2)와 Lasso(L1)의 기울기 계수가 어떻게 달라지는지 관찰해 보세요.',
        hint: 'U자형 비선형 데이터에 직선을 적합하면 잔차 플롯에도 뚜렷한 곡률 패턴이 남습니다. 규제를 키우면 Ridge는 계수를 0에 가깝게 줄이고, Lasso는 정확히 0으로 만들 수 있습니다.',
      },
    ],
    'gradient-descent-poly': [
      {
        id: 'gradient-descent-poly-m1',
        question: '한 걸음을 크게 떼면 항상 더 빨리 도착할까?',
        hint: '가장 낮은 곳을 지나 반대편으로 건너뛰는지 살펴보세요.',
      },
      {
        id: 'gradient-descent-poly-m2',
        question:
          '다항 회귀 · 과적합 보기에서 "일평균 기온과 학교 냉난방 전력 수요"의 차수 d를 1에서 9까지 올려 보며 훈련 RMSE와 테스트 RMSE 곡선(U-커브)이 어떻게 갈라지는지 설명해 보세요.',
        hint: 'd=1은 단순해 둘 다 오차가 큰 과소적합이고, 차수를 과도하게 높이면 훈련 오차는 계속 줄지만 잡음까지 외워 테스트 오차가 다시 치솟는 과적합이 나타납니다.',
      },
    ],
  },

  'classification-lab': {
    'decision-boundaries': [
      {
        id: 'decision-boundaries-m1',
        question: '이 그림에서 직선으로 모두 가르기 어려운 이유는 뭘까?',
        hint: '경계의 모양과 함께 엉뚱한 쪽에 놓인 점을 찾아보세요.',
      },
      {
        id: 'decision-boundaries-m2',
        question:
          '경계 겹침 · 잡음 데이터에서 k-NN의 k를 1과 11로, 결정 트리의 최대 깊이를 1과 5로 비교하고, 잡음 점 하나가 과적합 경계에 미치는 영향을 관찰해 보세요.',
        hint: 'k=1이나 깊은 트리는 반대 라벨 잡음 점까지 둘러싸는 복잡한 섬 경계를 만들어 훈련 정확도는 높지만 일반화 성능이 떨어질 수 있습니다.',
      },
    ],
    'confusion-metrics': [
      {
        id: 'confusion-metrics-m1',
        question: '많이 맞혔는데도 정작 찾을 대상을 놓칠 수 있을까?',
        hint: '전체에서 맞힌 수와 실제 대상 중 맞힌 수의 분모가 어떻게 다른가요?',
      },
      {
        id: 'confusion-metrics-m2',
        question:
          '균형 데이터(스팸 메일 필터)에서 임계값을 0.25에서 0.80으로 높이며 정밀도(Precision)와 재현율(Recall)의 변화를 기록하고, 질병 선별 검사와 스팸 필터에 각각 어떤 지표가 더 중요한지 근거를 적어 보세요.',
        hint: '임계값을 높이면 양성 예측이 보수적으로 변해 정밀도는 오르기 쉽지만 놓치는 양성(FN)이 늘어 재현율은 낮아지는 트레이드오프가 생깁니다.',
      },
    ],
  },

  'clustering-lab': {
    'kmeans-dendrogram': [
      {
        id: 'kmeans-dendrogram-m1',
        question: '중심을 옮긴 뒤 점마다 가까운 중심을 다시 찾아야 하는 이유는 뭘까?',
        hint: '옮기기 전후의 중심과 같은 모둠의 점들을 비교하세요.',
      },
      {
        id: 'kmeans-dendrogram-m2',
        question:
          '계층적 군집(덴드로그램) 보기에서 컷 높이 슬라이더를 위아래로 움직이며 분할되는 군집 수(1~8개)와 A~H 산점도 묶음 변화를 관찰하고, k-평균과 달리 군집 수 k를 미리 정하지 않아도 되는 장점을 설명해 보세요.',
        hint: '덴드로그램은 모든 병합 과정을 트리로 기록하므로, 트리를 한 번 만든 뒤 원하는 컷 높이에서 잘라 다양한 군집 수를 탐색할 수 있습니다.',
      },
    ],
    'dbscan-pca': [
      {
        id: 'dbscan-pca-m1',
        question: '처음에는 혼자였던 점이 언제 무리에 들어갈까?',
        hint: '원 안의 개수뿐 아니라 주변에 이웃이 많은 점이 있는지 보세요.',
      },
      {
        id: 'dbscan-pca-m2',
        question:
          '2D→1D PCA 보기에서 상관 타원형 분포의 사영 축 각도 θ를 직접 돌려 보며 보존된 분산 비율(%)을 관찰하고, "최적 PC1 축 맞추기"와 비교해 PCA가 축을 고르는 기준을 설명해 보세요.',
        hint: 'PCA의 제1주성분(PC1)은 2차원 데이터를 1차원 직선에 수직 사영했을 때 점들의 퍼짐(분산)을 가장 크게 보존하고 정보 손실(사영 오차)을 최소화하는 방향입니다.',
      },
    ],
  },

  'association-lab': {
    'apriori-basket': [
      {
        id: 'apriori-basket-m1',
        question: '두 상품을 함께 산 건수가 같은데 기준 상품을 바꾸면 왜 비율이 달라질까?',
        hint: '두 상품이 모두 있는 영수증 수와 선택한 영수증 전체 수를 나눠 보세요.',
      },
      {
        id: 'apriori-basket-m2',
        question:
          '최소 지지도를 낮추거나 높이며 Apriori 단계별 재생으로 "하향 폐쇄성 사전 가지치기" 후보를 확인하고, 거래를 직접 추가·삭제해 특정 규칙의 Lift가 1보다 크게/작게 바뀌는 조건을 실험해 보세요.',
        hint: '부분집합 중 하나라도 비빈발이면 그보다 큰 집합도 절대 빈발할 수 없다는 Apriori 원리 덕분에 불필요한 거래 스캔을 크게 줄일 수 있습니다.',
      },
    ],
  },

  'reinforcement-lab': {
    'gridworld-qlearning': [
      {
        id: 'gridworld-qlearning-m1',
        question: 'B에서 A로 가는 행동은 목표에 닿지 않았는데 왜 값이 달라졌을까?',
        hint: '두 화살표 중 어느 쪽이 먼저 바뀌는지 보세요. 일반 이동 한 번에는 0.2를 써요.',
      },
      {
        id: 'gridworld-qlearning-m2',
        question:
          '절벽 걷기 또는 기본 미로에서 탐험률 ε를 0.0(순수 활용), 0.2(균형), 0.9(과도한 탐험)로 바꾸어 각각 학습시키고, 학습 곡선의 누적 보상과 목표 도달률 차이를 비교해 보세요.',
        hint: 'ε가 너무 작으면 더 좋은 경로를 탐색하지 못하고, ε가 너무 크면 좋은 정책을 배운 뒤에도 무작위 행동으로 함정에 자주 빠져 보상이 흔들립니다.',
      },
    ],
  },

  // === M4 ===
  'neural-net-lab': {
    'perceptron-mlp': [
      {
        id: 'perceptron-mlp-m1',
        question: '어느 쪽으로 선을 옮겨도 색이 섞이는 이유는 뭘까?',
        hint: '대각선 양 끝을 같은 쪽에 두면 나머지 두 점은 어디에 놓이나요?',
      },
      {
        id: 'perceptron-mlp-m2',
        question:
          '다층 신경망(MLP)으로 전환해 XOR 학습을 에포크 0에서 최종 에포크까지 단계 재생하며, 은닉층 뉴런이 만든 경계가 조합되어 비선형 결정 경계와 손실(MSE) 감소로 이어지는 과정을 관찰해 보세요.',
        hint: '은닉 뉴런 수와 활성화 함수(Sigmoid·Tanh·ReLU)를 바꾸고 새 시드로 다시 학습시키며 수렴 속도와 결정 경계 모양을 비교해 보세요.',
      },
    ],
    'cnn-filter': [
      {
        id: 'cnn-filter-m1',
        question: '같은 그림에서도 필터를 바꾸면 왜 다른 부분이 보일까?',
        hint: '출력에서 두드러지는 칸을 원래 그림의 같은 위치와 비교하세요.',
      },
      {
        id: 'cnn-filter-m2',
        question:
          '평균 흐림(÷ 9 정규화) 커널과 사용자 정의 커널을 적용한 뒤 ReLU 활성화 켜기/끄기와 2×2 Max Pooling 결과가 특징 맵 크기와 음수 값에 미치는 영향을 정리해 보세요.',
        hint: 'ReLU는 음수 응답을 0으로 잘라 비선형성을 주고, 2×2 Max Pooling은 4×4 특징 맵을 2×2로 축소하면서 가장 강한 특징을 보존합니다.',
      },
    ],
  },

  'knowledge-logic-lab': {
    'rule-inference': [
      {
        id: 'rule-inference-m1',
        question: '같은 질문에 답할 때도 왜 다른 순서로 찾을까?',
        hint: '이미 아는 것과 증명하려는 것 중 무엇을 먼저 확인했나요?',
      },
      {
        id: 'rule-inference-m2',
        question:
          '순환 규칙(A → B → C → A)에서 무한 루프가 차단되는 원리를 관찰한 뒤, 명제 논리 진리표 보기에서 드모르간 법칙 또는 대우 명제가 항진(동치)임을 확인해 보세요.',
        hint: '전방향 추론은 새 사실이 없으면 고정점에서 멈추고, 후방향 추론은 방문 중인 목표 집합(visited)으로 순환을 감지해 안전하게 중단합니다.',
      },
    ],
    'turing-dialogue': [
      {
        id: 'turing-dialogue-m1',
        question: '그 단서 하나만으로 상대를 확실히 알 수 있을까?',
        hint: '앞 문장의 상황을 기억했는지, 같은 말만 반복하는지 찾아보세요.',
      },
      {
        id: 'turing-dialogue-m2',
        question:
          '대화에서 기계가 사람처럼 보인다고 해서 내용을 정말 ‘이해’했다고 말할 수 있는지, 존 설의 중국어 방 사고실험을 바탕으로 튜링 테스트의 의의와 한계를 정리해 보세요.',
        hint: '형식적 규칙에 따른 기호 조작(구문론)과 실제 의미 파악·상식·책임성(의미론)의 차이를 구분해 설명해 보세요.',
      },
    ],
  },

  'creative-art-lab': {
    'interactive-canvas': [
      {
        id: 'interactive-canvas-m1',
        question: '한 곳만 정했는데 여러 방향에 무늬가 생긴 까닭은 뭘까?',
        hint: '중심을 기준으로 한 바퀴에 같은 모양이 몇 번 등장하나요?',
      },
      {
        id: 'interactive-canvas-m2',
        question:
          'HSL 색상 슬라이더(색상·채도·명도)를 조절해 RGB 수치 변화를 관찰하고, 전통 미술과 비교해 인터랙티브 아트·제너레이티브 아트가 갖는 제작 방식의 차이를 설명해 보세요.',
        hint: '하단 미디어 아트의 개념 비교 카드를 열어 관람객의 참여 여부와 알고리즘·규칙의 역할을 함께 정리해 보세요.',
      },
    ],
  },

  'simulation-lab': {
    'monte-carlo-physics': [
      {
        id: 'monte-carlo-physics-m1',
        question: '더 많이 찍으면 매번 더 정확할까, 흔들림이 줄어들까?',
        hint: '가장 정확한 한 번만 고르지 말고 다섯 번의 결과를 모두 보세요.',
      },
      {
        id: 'monte-carlo-physics-m2',
        question:
          '물리 포물선에서 공기 저항이 0일 때 45°에서 최대 사거리가 나오는지 검증하고, 대기 행렬 시뮬레이션에서 교통 밀도 ρ = λ/(c·μ)가 1 이상이 될 때 대기열과 이론 대기시간이 어떻게 변하는지 확인해 보세요.',
        hint: '도착률 λ가 전체 처리 용량 c·μ에 도달하거나 넘으면(ρ ≥ 1) 시스템이 포화되어 정상 상태 대기시간이 발산합니다.',
      },
    ],
    'ca-agent-sir': [
      {
        id: 'ca-agent-sir-m1',
        question: '칸마다 같은 규칙을 쓰는데 전체 무늬는 왜 움직일까?',
        hint: '살아 있는 이웃을 가운데와 끝에서 각각 세어 보세요.',
      },
      {
        id: 'ca-agent-sir-m2',
        question:
          '생명 게임(글라이더·블링커)과 산불 확산 모델에서 숲 밀도를 0.40, 0.60(임계 부근), 0.80으로 바꾸어 실행하고, 단순한 국소 규칙이 전체 창발 현상으로 이어지는 사례를 설명해 보세요.',
        hint: '4-이웃 산불 격자에서는 임계 밀도(약 0.59) 부근을 넘기면서 전소 비율이 급격히 뛰어오르는 상전이 현상을 볼 수 있습니다.',
      },
    ],
  },

  'ethics-security-lab': {
    'bias-deid-sim': [
      {
        id: 'bias-deid-sim-m1',
        question: '평균만 보고 불리한 집단을 알 수 있을까?',
        hint: '각 집단에서 놓친 건수와 실제 대상 수를 나란히 살펴보세요.',
      },
      {
        id: 'bias-deid-sim-m2',
        question:
          '개인정보 비식별 실습에서 가명처리(1단계)만 적용했을 때 준식별자(나이·지역·성별) 조합으로 k=1 유일 식별 위험 행이 몇 건 남는지 확인하고, 2·3단계 범주화 시 k-익명성과 정보 유용성의 트레이드오프를 설명해 보세요.',
        hint: '이름과 회원번호를 가명으로 바꾸어도 준식별자가 고유하면 재식별될 수 있으며, k를 키울수록 프라이버시는 강화되지만 세부 정보 손실이 커집니다.',
      },
    ],
    'ethics-security-cases': [
      {
        id: 'ethics-security-cases-m1',
        question: '어떤 가치를 지켰고 무엇을 양보했나?',
        hint: '같은 추천을 보는 사람과 작품을 올린 사람이 각각 얻거나 잃는 것을 찾아보세요.',
      },
      {
        id: 'ethics-security-cases-m2',
        question:
          '피싱·랜섬웨어 대응 시나리오와 보안 위협–보안 기술 매칭 점검을 수행하고, 사전 예방·탐지·대응·복구 단계에서 각 보안 기술(암호화·MFA·방화벽·백업 등)의 역할을 연결해 보세요.',
        hint: '랜섬웨어 대응에서는 추가 확산 차단(네트워크 격리)과 오프라인 정기 백업을 통한 안전한 복구가 핵심입니다.',
      },
    ],
  },

  'project-canvas-lab': {
    'project-sdgs-mvp': [
      {
        id: 'project-sdgs-mvp-m1',
        question: '딱 한 가지를 되살린다면 무엇을 근거로 고를까?',
        hint: '무엇을 입력하고 무엇을 확인해야 목적을 이룰 수 있는지 살펴보세요.',
      },
      {
        id: 'project-sdgs-mvp-m2',
        question:
          '프로젝트 기능을 ‘Must-Have MVP(꼭 구현할 핵심 기능)’와 ‘Later / v2(추후 확장)’로 나누어 작성하고, 공용 기기에서 작업 후 Markdown 내보내기·인쇄와 ‘초안 비우기’ 절차까지 점검해 보세요.',
        hint: 'MVP는 핵심 가설과 사용자 가치를 가장 빠르게 검증할 수 있는 최소 범위로 좁혀야 제한된 수업 시간 안에 완성할 수 있습니다.',
      },
    ],
    'rubric-evaluation': [
      {
        id: 'rubric-evaluation-m1',
        question: '작품을 고치지 않았는데 왜 평가가 달라질 수 있을까?',
        hint: '달라진 점수 옆에서 더 큰 비중을 받은 항목을 확인하세요.',
      },
      {
        id: 'rubric-evaluation-m2',
        question:
          '가장 낮게 나온 관점의 근거·개선안 메모를 구체적으로 작성한 뒤, 3축 레이더 그래프와 자동 개선 제안을 바탕으로 다음 버전(v2) 보완 계획을 정리해 보세요.',
        hint: '점수만 남기지 않고 측정 가능한 개선 기준(예: 편향 점검 데이터 추가, 비식별 단계 강화, 예외 처리 테스트)을 함께 적어 보세요.',
      },
    ],
  },

  'number-logic-lab': {
    'base-arithmetic': [
      {
        id: 'base-arithmetic-m1',
        question: '부호만 뒤집으려면 왜 한 비트를 바꾸는 것으로는 부족할까?',
        hint: '맨 앞의 1은 −128을 뜻해요. 나머지 1의 자릿값을 더해 보세요.',
      },
      {
        id: 'base-arithmetic-m2',
        question:
          '8비트로 127 + 1과 −1 + 1을 계산해 보세요. 맨 왼쪽 자리에서 올림이 생기는 식과 오버플로가 생기는 식은 각각 무엇인가요?',
        hint: '맨 왼쪽 자리 밖으로 나가는 올림과 합이 8비트 부호 있는 정수의 범위(−128~127)를 벗어나는지는 따로 확인하세요.',
      },
    ],
    'logic-circuit': [
      {
        id: 'logic-circuit-m1',
        question: '연결선만으로도 같은 답을 낼 수 있는 이유는 뭘까?',
        hint: '켜지는 네 입력의 마지막 자리를 살펴보세요.',
      },
      {
        id: 'logic-circuit-m2',
        question:
          '논리식을 간략화하면 출력이 달라지는 입력이 있을까요? 세 변수의 입력 조합 8개를 진리표에서 확인해 보세요.',
        hint: '처음에 선택한 칸의 번호와 간략화한 식의 출력이 1인 행의 번호를 비교해 보세요.',
      },
    ],
  },

  'os-resource-lab': {
    'cpu-scheduling': [
      {
        id: 'cpu-scheduling-m1',
        question: '같은 일들을 했는데 평균 대기 시간은 왜 다를까?',
        hint: 'P1이 먼저 시작할 때 P2와 P3가 기다리는 시간을 더해 보세요.',
      },
      {
        id: 'cpu-scheduling-m2',
        question:
          '라운드 로빈의 시간 할당량을 4로 두면 FCFS에 비해 어떤 작업이 먼저 끝나나요? 평균 반환 시간도 비교해 보세요.',
        hint: '각 작업의 마지막 실행 구간이 끝난 시각에서 도착 시각을 빼면 반환 시간이 됩니다.',
      },
    ],
    'disk-scheduling': [
      {
        id: 'disk-scheduling-m1',
        question: '처리할 위치가 같은데 총거리가 달라진 까닭은 뭘까?',
        hint: '지나온 위치를 따라가며 한쪽 끝에서 반대편으로 건너뛴 구간을 찾으세요.',
      },
      {
        id: 'disk-scheduling-m2',
        question:
          '큰 번호 쪽으로 출발한 헤드가 디스크 끝에 닿으면 SCAN과 C-SCAN의 경로는 어떻게 갈라지나요? 총 이동 거리의 차이를 설명해 보세요.',
        hint: '199에 도착한 뒤 다음에 지나는 위치를 찾아보세요. 반대쪽 끝으로 돌아가는 거리도 총 이동 거리에 들어갑니다.',
      },
    ],
    deadlock: [
      {
        id: 'deadlock-m1',
        question: '한 작업의 종료가 다른 작업을 어떻게 풀어 줬을까?',
        hint: 'P2가 기다리는 자원을 누가 가지고 있었는지 찾아보세요.',
      },
      {
        id: 'deadlock-m2',
        question:
          'R1과 R2가 두 개씩인 그래프에도 순환이 있습니다. 어떤 프로세스가 먼저 끝나서 순환을 풀 수 있나요?',
        hint: '추가로 요청한 자원이 없는 프로세스를 찾아보세요. 그 프로세스가 돌려준 자원을 누가 쓸 수 있나요?',
      },
    ],
    'memory-placement': [
      {
        id: 'memory-placement-m1',
        question: '빈 공간을 왜 하나처럼 쓸 수 없었을까?',
        hint: '빈칸의 전체 합과 가장 큰 빈칸의 크기를 구별하세요.',
      },
      {
        id: 'memory-placement-m2',
        question:
          '가변 분할 크기를 500, 300으로 두고 200, 300, 300을 차례로 요청해 보세요. 최초 적합과 최적 적합 중 어느 쪽이 세 요청을 모두 처리하나요?',
        hint: '첫 요청을 배치한 직후에 300KB가 연속으로 비어 있는 곳이 각각 몇 군데인지 세어 보세요.',
      },
    ],
    'page-replacement': [
      {
        id: 'page-replacement-m1',
        question: '오래전 들어온 쪽과 오래 안 쓴 쪽이 같은 페이지일까?',
        hint: '0번이 처음 들어온 순서와 마지막으로 쓰인 순서를 따로 살펴보세요.',
      },
      {
        id: 'page-replacement-m2',
        question:
          '참조열 1 2 3 4 1 2 5 1 2 3 4 5를 FIFO로 실행하면서 프레임을 3개에서 4개로 늘려 보세요. 페이지 부재가 어떻게 달라지나요?',
        hint: '벨레이디 예제에서 5가 처음 들어온 직후에 1과 2가 프레임에 남아 있는지 비교해 보세요.',
      },
    ],
  },

  'linux-terminal-lab': {
    'file-basics': [
      {
        id: 'file-basics-m1',
        question: '경로가 바뀐 경우와 사본이 늘어난 경우는 어떻게 다를까?',
        hint: '위에 표시된 명령을 읽고 copy.txt의 앞에 붙은 경로를 살펴보세요.',
      },
      {
        id: 'file-basics-m2',
        question:
          '가상 터미널에서 notes.txt의 복사본을 만든 뒤 rm으로 복사본만 지워 보세요. 지운 파일을 휴지통에서 찾을 수 있을까요?',
        hint: 'cp notes.txt copy.txt로 복사한 뒤 rm copy.txt를 실행하세요. 삭제 안내와 디렉터리 트리에서 원본과 복사본을 확인해 보세요.',
      },
    ],
    'users-permissions': [
      {
        id: 'users-permissions-m1',
        question: '소유자와 다른 사용자가 같은 파일을 다르게 보는 이유는 뭘까?',
        hint: '권한 문자를 세 자리씩 나누고 각 묶음에서 r의 유무를 보세요.',
      },
      {
        id: 'users-permissions-m2',
        question:
          '소유자는 보고서를 읽고 쓰고, 같은 그룹은 읽기만 하고, 그 밖의 사용자는 접근할 수 없어야 합니다. 777 대신 어떤 권한을 줘야 할까요?',
        hint: '읽기는 4, 쓰기는 2, 실행은 1입니다. 세 자리의 8진수를 구한 뒤 777을 주면 누가 보고서를 고칠 수 있는지 비교해 보세요.',
      },
    ],
    'admin-tasks': [
      {
        id: 'admin-tasks-m1',
        question: '같은 요청이 한 번만 처리된 이유는 뭘까?',
        hint: '명령의 첫 단어와 실행 파일의 위치를 확인하는 결과를 비교하세요.',
      },
      {
        id: 'admin-tasks-m2',
        question:
          '가상 터미널에서 photos를 photos.tar로 묶고 재부팅해 보세요. 다시 로그인하면 파일이 남아 있나요? 시스템을 종료해도 바로 로그인할 수 있나요?',
        hint: 'tar -cvf photos.tar photos와 sudo reboot를 차례로 실행하세요. 다시 로그인해 tar -tvf photos.tar로 목록을 확인하고 sudo shutdown -h now를 실행해 보세요.',
      },
    ],
  },
});

export function getMissionsForPreset(
  labId: string,
  presetId: string,
): LabMission[] {
  if (!Object.hasOwn(LAB_MISSIONS, labId)) {
    return [];
  }
  const labEntry = LAB_MISSIONS[labId];
  if (!Object.hasOwn(labEntry, presetId)) {
    return [];
  }
  return labEntry[presetId].map((mission) => ({ ...mission }));
}
