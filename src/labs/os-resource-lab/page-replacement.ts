export type ReplacementAlgorithm = 'FIFO' | 'LRU' | 'OPT';

export interface PageStep {
  page: number;
  frames: (number | null)[];
  fault: boolean;
  evicted: number | null;
}

export interface PageResult {
  steps: PageStep[];
  faults: number;
  hits: number;
}

export const CLASSIC_REFS: readonly number[] = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
export const BELADY_REFS: readonly number[] = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];

export function parseReferenceString(input: string): { ok: true; value: number[] } | { ok: false; error: string } {
  const tokens = input.trim().split(/\s+/);
  if (!tokens[0] || tokens.length > 30) {
    return { ok: false, error: '페이지 번호를 1~30개 입력하세요.' };
  }
  if (!tokens.every(token => /^\d$/.test(token))) {
    return { ok: false, error: '0~9 사이의 페이지 번호를 공백으로 구분해 입력하세요.' };
  }
  return { ok: true, value: tokens.map(Number) };
}

// 적재 순으로 살펴보다가 다시 쓰이지 않는 첫 페이지에서 멈춘다.
function optimalVictim(order: number[], refs: number[], start: number) {
  let victim = 0;
  let farthest = -1;
  for (const [index, page] of order.entries()) {
    const next = refs.indexOf(page, start);
    if (next === -1) return index;
    if (next > farthest) {
      farthest = next;
      victim = index;
    }
  }
  return victim;
}

export function simulatePaging(refs: number[], frameCount: number, algorithm: ReplacementAlgorithm): PageResult {
  if (!Number.isInteger(frameCount) || frameCount < 1 || frameCount > 7) {
    throw new RangeError('프레임 수는 1~7 사이의 정수여야 합니다.');
  }

  const frames: (number | null)[] = Array(frameCount).fill(null);
  // FIFO와 OPT는 적재 순서, LRU는 마지막 참조 순서로 페이지 번호를 보관한다.
  const order: number[] = [];
  let faults = 0;
  const steps = refs.map((page, i) => {
    const fault = !order.includes(page);
    let evicted: number | null = null;
    if (fault) {
      faults++;
      if (order.length === frameCount) {
        const victim = algorithm === 'OPT' ? optimalVictim(order, refs, i + 1) : 0;
        evicted = order.splice(victim, 1)[0];
      }
      frames[frames.indexOf(evicted)] = page;
      order.push(page);
    } else if (algorithm === 'LRU') {
      order.splice(order.indexOf(page), 1);
      order.push(page);
    }
    return { page, frames: [...frames], fault, evicted };
  });
  return { steps, faults, hits: refs.length - faults };
}
