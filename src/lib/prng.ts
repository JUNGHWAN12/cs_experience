/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Parses a raw seed string into an unsigned 32-bit integer, returning fallback on invalid input.
 */
export function normalizeSeed(
  raw: string | null | undefined,
  fallback = 1,
): number {
  if (raw == null) {
    return fallback;
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return fallback;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return fallback;
  }
  return parsed >>> 0;
}

/**
 * Encodes a plain record as a URL-safe base64 UTF-8 JSON string.
 */
export function encodeUrlParams(obj: Record<string, unknown>): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decodes a URL-safe base64 UTF-8 JSON string back into a plain record, or null if invalid.
 */
export function decodeUrlParams(
  raw: string | null,
): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) {
    return null;
  }
  try {
    const padded =
      raw.replace(/-/g, '+').replace(/_/g, '/') +
      '='.repeat((4 - (raw.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}
