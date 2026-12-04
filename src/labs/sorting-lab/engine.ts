import { createSeededRng } from '../../lib/prng';

export type SortAlgorithm =
  | 'selection'
  | 'bubble'
  | 'insertion'
  | 'quick'
  | 'merge';

export type InputDistribution =
  | 'random'
  | 'nearly-sorted'
  | 'sorted'
  | 'reversed';

export interface SortStep {
  array: number[];
  comparing: number[];
  swapping: number[];
  sortedIndices: number[];
  pivotIndex?: number;
  range?: [number, number];
  comparisons: number;
  swaps: number;
  message: string;
}

export const SORT_ALGORITHM_LABELS: Record<
  SortAlgorithm,
  { name: string; best: string; avg: string; worst: string; stable: boolean }
> = {
  selection: {
    name: '선택 정렬 (Selection)',
    best: 'O(n²)',
    avg: 'O(n²)',
    worst: 'O(n²)',
    stable: false,
  },
  bubble: {
    name: '버블 정렬 (Bubble)',
    best: 'O(n)',
    avg: 'O(n²)',
    worst: 'O(n²)',
    stable: true,
  },
  insertion: {
    name: '삽입 정렬 (Insertion)',
    best: 'O(n)',
    avg: 'O(n²)',
    worst: 'O(n²)',
    stable: true,
  },
  quick: {
    name: '퀵 정렬 (Quick)',
    best: 'O(n log n)',
    avg: 'O(n log n)',
    worst: 'O(n²)',
    stable: false,
  },
  merge: {
    name: '병합 정렬 (Merge)',
    best: 'O(n log n)',
    avg: 'O(n log n)',
    worst: 'O(n log n)',
    stable: true,
  },
};

export const INPUT_DISTRIBUTION_LABELS: Record<InputDistribution, string> = {
  random: '무작위',
  'nearly-sorted': '거의 정렬',
  sorted: '이미 정렬',
  reversed: '역순',
};

const MIN_ARRAY_SIZE = 4;
const MAX_ARRAY_SIZE = 40;
const DEFAULT_ARRAY_SIZE = 16;

function clampArraySize(size: number): number {
  if (!Number.isFinite(size)) {
    return DEFAULT_ARRAY_SIZE;
  }
  return Math.min(MAX_ARRAY_SIZE, Math.max(MIN_ARRAY_SIZE, Math.round(size)));
}

/**
 * Generates a deterministic input array for sorting experiments using Mulberry32 PRNG.
 */
export function generateInputArray(
  size: number,
  distribution: InputDistribution,
  seed: number,
): number[] {
  const safeSize = clampArraySize(size);
  const rng = createSeededRng(seed);

  if (distribution === 'random') {
    return Array.from({ length: safeSize }, () => Math.floor(rng() * 88) + 12);
  }

  const ascending = Array.from({ length: safeSize }, (_, idx) =>
    Math.round(12 + (idx * 84) / Math.max(1, safeSize - 1)),
  );

  if (distribution === 'sorted') {
    return ascending;
  }

  if (distribution === 'reversed') {
    return [...ascending].reverse();
  }

  // 'nearly-sorted': perform a small deterministic number of adjacent swaps
  const result = [...ascending];
  const swapCount = Math.max(1, Math.floor(safeSize / 5));
  for (let s = 0; s < swapCount; s += 1) {
    const idx = Math.floor(rng() * (safeSize - 1));
    const tmp = result[idx];
    result[idx] = result[idx + 1];
    result[idx + 1] = tmp;
  }
  if (result.every((val, idx) => idx === 0 || result[idx - 1] <= val)) {
    const idx = Math.floor(rng() * (safeSize - 1));
    const tmp = result[idx];
    result[idx] = result[idx + 1];
    result[idx + 1] = tmp;
  }
  return result;
}

/**
 * Generates a complete step-by-step sorting trace for the given algorithm.
 */
export function generateSortSteps(
  input: readonly number[],
  algorithm: SortAlgorithm,
): SortStep[] {
  const arr = [...input];
  const n = arr.length;

  if (n === 0) {
    return [
      {
        array: [],
        comparing: [],
        swapping: [],
        sortedIndices: [],
        comparisons: 0,
        swaps: 0,
        message: '빈 배열입니다.',
      },
    ];
  }

  if (n === 1) {
    return [
      {
        array: [...arr],
        comparing: [],
        swapping: [],
        sortedIndices: [0],
        comparisons: 0,
        swaps: 0,
        message: '원소가 1개뿐이어서 이미 정렬되어 있습니다.',
      },
    ];
  }

  const steps: SortStep[] = [];
  const sortedSet = new Set<number>();
  let comparisons = 0;
  let swaps = 0;

  const pushStep = (
    partial: Omit<
      SortStep,
      'array' | 'sortedIndices' | 'comparisons' | 'swaps'
    >,
  ) => {
    steps.push({
      array: [...arr],
      comparing: partial.comparing,
      swapping: partial.swapping,
      sortedIndices: Array.from(sortedSet).sort((a, b) => a - b),
      pivotIndex: partial.pivotIndex,
      range: partial.range,
      comparisons,
      swaps,
      message: partial.message,
    });
  };

  pushStep({
    comparing: [],
    swapping: [],
    message: '정렬 시작 전 초기 배열 상태입니다.',
  });

  if (algorithm === 'selection') {
    for (let i = 0; i < n - 1; i += 1) {
      let minIdx = i;
      for (let j = i + 1; j < n; j += 1) {
        comparisons += 1;
        pushStep({
          comparing: [minIdx, j],
          swapping: [],
          range: [i, n - 1],
          message: `현재 최솟값(${arr[minIdx]})과 인덱스 ${j}(${arr[j]})를 비교합니다.`,
        });
        if (arr[j] < arr[minIdx]) {
          minIdx = j;
        }
      }
      if (minIdx !== i) {
        const tmp = arr[i];
        arr[i] = arr[minIdx];
        arr[minIdx] = tmp;
        swaps += 1;
        sortedSet.add(i);
        pushStep({
          comparing: [],
          swapping: [i, minIdx],
          range: [i, n - 1],
          message: `인덱스 ${i}와 최솟값 위치 ${minIdx}를 교환합니다.`,
        });
      } else {
        sortedSet.add(i);
        pushStep({
          comparing: [],
          swapping: [],
          range: [i, n - 1],
          message: `인덱스 ${i}(${arr[i]})가 이미 최솟값 위치입니다.`,
        });
      }
    }
    sortedSet.add(n - 1);
  } else if (algorithm === 'bubble') {
    for (let i = 0; i < n - 1; i += 1) {
      let swappedInPass = false;
      const upper = n - 1 - i;
      for (let j = 0; j < upper; j += 1) {
        comparisons += 1;
        pushStep({
          comparing: [j, j + 1],
          swapping: [],
          range: [0, upper],
          message: `인접한 ${arr[j]}와 ${arr[j + 1]}를 비교합니다.`,
        });
        if (arr[j] > arr[j + 1]) {
          const tmp = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = tmp;
          swaps += 1;
          swappedInPass = true;
          pushStep({
            comparing: [],
            swapping: [j, j + 1],
            range: [0, upper],
            message: `${arr[j + 1]} > ${arr[j]}이므로 두 원소를 교환합니다.`,
          });
        }
      }
      sortedSet.add(upper);
      if (!swappedInPass) {
        for (let k = 0; k <= upper; k += 1) {
          sortedSet.add(k);
        }
        break;
      }
    }
    sortedSet.add(0);
  } else if (algorithm === 'insertion') {
    sortedSet.add(0);
    for (let i = 1; i < n; i += 1) {
      let j = i;
      while (j > 0) {
        comparisons += 1;
        pushStep({
          comparing: [j - 1, j],
          swapping: [],
          range: [0, i],
          message: `앞 원소(${arr[j - 1]})와 삽입 대상(${arr[j]})을 비교합니다.`,
        });
        if (arr[j - 1] > arr[j]) {
          const tmp = arr[j - 1];
          arr[j - 1] = arr[j];
          arr[j] = tmp;
          swaps += 1;
          pushStep({
            comparing: [],
            swapping: [j - 1, j],
            range: [0, i],
            message: `${arr[j - 1]}가 더 작으므로 왼쪽으로 한 칸 이동합니다.`,
          });
          j -= 1;
        } else {
          break;
        }
      }
      sortedSet.add(i);
      pushStep({
        comparing: [],
        swapping: [],
        range: [0, i],
        message: `인덱스 0..${i} 구간의 삽입이 완료되었습니다.`,
      });
    }
  } else if (algorithm === 'quick') {
    const quickSort = (low: number, high: number) => {
      if (low > high) {
        return;
      }
      if (low === high) {
        sortedSet.add(low);
        pushStep({
          comparing: [],
          swapping: [],
          range: [low, high],
          message: `단일 원소 위치 ${low}(${arr[low]})가 확정되었습니다.`,
        });
        return;
      }

      const pivot = arr[high];
      pushStep({
        comparing: [],
        swapping: [],
        pivotIndex: high,
        range: [low, high],
        message: `구간 [${low}..${high}]에서 마지막 원소 ${pivot}을 피벗으로 선택합니다.`,
      });

      let i = low;
      for (let j = low; j < high; j += 1) {
        comparisons += 1;
        pushStep({
          comparing: [j, high],
          swapping: [],
          pivotIndex: high,
          range: [low, high],
          message: `${arr[j]}와 피벗 ${pivot}을 비교합니다.`,
        });
        if (arr[j] <= pivot) {
          if (i !== j) {
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
            swaps += 1;
            pushStep({
              comparing: [],
              swapping: [i, j],
              pivotIndex: high,
              range: [low, high],
              message: `피벗 이하 원소 ${arr[i]}를 앞쪽 위치(${i})로 교환합니다.`,
            });
          }
          i += 1;
        }
      }

      if (i !== high) {
        const tmp = arr[i];
        arr[i] = arr[high];
        arr[high] = tmp;
        swaps += 1;
        pushStep({
          comparing: [],
          swapping: [i, high],
          pivotIndex: i,
          range: [low, high],
          message: `피벗 ${pivot}을 분할 경계(${i})에 배치합니다.`,
        });
      }

      sortedSet.add(i);
      pushStep({
        comparing: [],
        swapping: [],
        pivotIndex: i,
        range: [low, high],
        message: `피벗 ${arr[i]}(인덱스 ${i})의 최종 위치가 확정되었습니다.`,
      });

      quickSort(low, i - 1);
      quickSort(i + 1, high);
    };

    quickSort(0, n - 1);
  } else {
    const mergeSort = (left: number, right: number) => {
      if (left >= right) {
        return;
      }
      const mid = Math.floor((left + right) / 2);
      pushStep({
        comparing: [],
        swapping: [],
        range: [left, right],
        message: `구간 [${left}..${right}]을 [${left}..${mid}]과 [${mid + 1}..${right}]로 분할합니다.`,
      });

      mergeSort(left, mid);
      mergeSort(mid + 1, right);

      let p1 = left;
      let midCur = mid;
      let p2 = mid + 1;

      while (p1 <= midCur && p2 <= right) {
        comparisons += 1;
        pushStep({
          comparing: [p1, p2],
          swapping: [],
          range: [left, right],
          message: `왼쪽(${arr[p1]})과 오른쪽(${arr[p2]}) 선두 원소를 비교합니다.`,
        });

        if (arr[p1] <= arr[p2]) {
          p1 += 1;
        } else {
          const moved = arr[p2];
          for (let idx = p2; idx > p1; idx -= 1) {
            arr[idx] = arr[idx - 1];
          }
          arr[p1] = moved;
          swaps += 1;
          pushStep({
            comparing: [],
            swapping: [p1],
            range: [left, right],
            message: `${moved}를 정렬 위치 ${p1}로 이동해 병합합니다.`,
          });
          p1 += 1;
          midCur += 1;
          p2 += 1;
        }
      }

      if (left === 0 && right === n - 1) {
        for (let k = 0; k < n; k += 1) {
          sortedSet.add(k);
        }
      }

      pushStep({
        comparing: [],
        swapping: [],
        range: [left, right],
        message: `구간 [${left}..${right}] 병합을 완료했습니다.`,
      });
    };

    mergeSort(0, n - 1);
  }

  for (let k = 0; k < n; k += 1) {
    sortedSet.add(k);
  }
  pushStep({
    comparing: [],
    swapping: [],
    message: '모든 원소의 정렬이 완료되었습니다.',
  });

  return steps;
}
