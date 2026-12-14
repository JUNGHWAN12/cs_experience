export type FitStrategy = 'first' | 'best' | 'worst';
export type PartitionMode = 'variable' | 'fixed';

export interface PlacementStep {
  request: number;
  partition: number | null;
  holesAfter: number[];
}

export interface PlacementResult {
  steps: PlacementStep[];
  failed: number[];
  holes: number[];
  internalFragmentation: number;
  externalFragmentation: boolean;
}

export const CLASSIC_MEMORY: Readonly<{ partitions: readonly number[]; requests: readonly number[] }> = {
  partitions: [100, 500, 200, 300, 600],
  requests: [212, 417, 112, 426],
};

export function parseSizes(input: string): { ok: true; value: number[] } | { ok: false; error: string } {
  const parts = input.trim().split(/\s*,\s*|\s+/);
  if (parts.length > 8 || !parts.every(s => /^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 9999)) {
    return { ok: false, error: '1~9999 사이의 정수를 쉼표나 공백으로 구분해 1~8개 입력하세요.' };
  }
  return { ok: true, value: parts.map(Number) };
}

function choosePartition(remaining: number[], request: number, strategy: FitStrategy) {
  let chosen: number | null = null;
  for (const [index, size] of remaining.entries()) {
    if (size < request) continue;
    if (strategy === 'first') return index;
    if (chosen === null || (strategy === 'best' ? size < remaining[chosen] : size > remaining[chosen])) {
      chosen = index;
    }
  }
  return chosen;
}

export function place(
  partitions: number[], requests: number[], strategy: FitStrategy, mode: PartitionMode,
): PlacementResult {
  // 고정 분할도 배치 중에는 원래 번호를 유지하고, 결과에서만 사용한 분할을 뺀다.
  const remaining = [...partitions];
  const holes = () => mode === 'fixed' ? remaining.filter(size => size > 0) : [...remaining];
  const steps: PlacementStep[] = [];
  const failed: number[] = [];
  let internalFragmentation = 0;
  let externalFragmentation = false;
  for (const request of requests) {
    const partition = Number.isInteger(request) && request > 0
      ? choosePartition(remaining, request, strategy) : null;
    if (partition === null) {
      failed.push(request);
      if (request > 0 && remaining.reduce((sum, size) => sum + size, 0) >= request) {
        externalFragmentation = true;
      }
    } else if (mode === 'fixed') {
      internalFragmentation += remaining[partition] - request;
      remaining[partition] = 0;
    } else {
      remaining[partition] -= request;
    }
    steps.push({ request, partition, holesAfter: holes() });
  }
  return { steps, failed, holes: holes(), internalFragmentation, externalFragmentation };
}
