/**
 * Truly identical concepts appearing across multiple units (Appendix D / E5).
 * Explicitly excludes name-only collisions:
 * - '구성 요소' (1-1 IoT vs 4-2 웨어러블 장치)
 * - '대표 예제' (5-1 재귀 vs 5-3 상태 공간 전체 탐색)
 */
export const RELATED_CONCEPT_GROUPS: readonly (readonly string[])[] = [
  // 피지컬 컴퓨팅 시스템 (1-1, 4-2)
  ['info-1-1-pijikeol-keompyuting-siseutem', 'sw-4-2-pijikeol-keompyuting-siseutem'],
  // 디버깅 (1-3, 5-4)
  ['info-1-3-dibeoging', 'cs-5-4-dibeoging'],
  // 테스트 (1-3, 5-4)
  ['info-1-3-teseuteu', 'cs-5-4-teseuteu'],
  // 상태 공간 (2-1, 5-3)
  ['ai-2-1-sangtae-gonggan', 'cs-5-3-sangtae-gonggan'],
  // 너비 우선 탐색 (BFS) (2-1, 5-2)
  ['ai-2-1-bfs', 'cs-5-2-bfs'],
  // 깊이 우선 탐색 (DFS) (2-1, 5-2)
  ['ai-2-1-dfs', 'cs-5-2-dfs'],
  // k-평균 (k-Means) (2-2, 3-3)
  ['ai-2-2-k-means', 'data-3-3-k-means'],
  // 계층적 군집 (Hierarchical Clustering) (2-2, 3-3)
  ['ai-2-2-hierarchical-clustering', 'data-3-3-hierarchical-clustering'],
  // DBSCAN (2-2, 3-3)
  ['ai-2-2-dbscan', 'data-3-3-dbscan'],
  // 훈련 데이터와 테스트 데이터 (2-2, 3-3)
  ['ai-2-2-hunryeon-deiteowa-teseuteu-deiteo', 'data-3-3-hunryeon-deiteowa-teseuteu-deiteo'],
  // 회귀 평가 지표 (2-2, 3-3)
  ['ai-2-2-hoegwi-pyeongga-jipyo', 'data-3-3-hoegwi-pyeongga-jipyo'],
  // 분류 평가 지표 (2-2, 3-3)
  ['ai-2-2-bunryu-pyeongga-jipyo', 'data-3-3-bunryu-pyeongga-jipyo'],
  // 결과 공유 (3-4, 5-4)
  ['data-3-4-gyeolgwa-gongyu', 'cs-5-4-gyeolgwa-gongyu'],
];
