import { curriculum, resolveConceptId } from '../data/curriculum';

export const STUDY_STORAGE_KEY = 'cs_exp_study_v1';

interface StudyStorageState {
  version: 1;
  bookmarks: string[];
  completedMissions: Record<string, string[]>;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function createEmptyState(): StudyStorageState {
  return {
    version: 1,
    bookmarks: [],
    completedMissions: {},
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function missionKey(labId: string, presetId: string): string {
  return `${labId}::${presetId}`;
}

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

function writeState(state: StudyStorageState): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STUDY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore SecurityError / QuotaExceededError on restricted school devices
  }
}

function readState(
  aliasMap: Record<string, string> = curriculum.aliases,
): StudyStorageState {
  const storage = getStorage();
  if (!storage) {
    return createEmptyState();
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(STUDY_STORAGE_KEY);
  } catch {
    return createEmptyState();
  }

  if (!raw) {
    return createEmptyState();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyState();
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    return createEmptyState();
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== 1) {
    return createEmptyState();
  }

  // Sanitize & migrate bookmarked concept IDs via alias table
  let needsPersist = false;
  const rawBookmarks = Array.isArray(record.bookmarks) ? record.bookmarks : [];
  const rawStringBookmarks: string[] = [];
  for (const entry of rawBookmarks) {
    if (typeof entry === 'string' && entry.length > 0) {
      rawStringBookmarks.push(entry);
    } else {
      needsPersist = true;
    }
  }

  const resolvedBookmarks = uniqueStrings(
    rawStringBookmarks.map((id) => resolveConceptId(id, aliasMap)),
  );
  if (
    resolvedBookmarks.length !== rawStringBookmarks.length ||
    resolvedBookmarks.some((id, idx) => id !== rawStringBookmarks[idx])
  ) {
    needsPersist = true;
  }

  // Sanitize completedMissions record safely without prototype pollution
  const completedMissions: Record<string, string[]> = {};
  if (
    typeof record.completedMissions === 'object' &&
    record.completedMissions !== null &&
    !Array.isArray(record.completedMissions)
  ) {
    const rawMissions = record.completedMissions as Record<string, unknown>;
    for (const key of Object.keys(rawMissions)) {
      if (FORBIDDEN_KEYS.has(key)) {
        continue;
      }
      const value = rawMissions[key];
      if (Array.isArray(value)) {
        const cleaned = uniqueStrings(
          value.filter((v): v is string => typeof v === 'string' && v.length > 0),
        );
        if (cleaned.length > 0) {
          completedMissions[key] = cleaned;
        }
      }
    }
  }

  const nextState: StudyStorageState = {
    version: 1,
    bookmarks: resolvedBookmarks,
    completedMissions,
  };

  if (needsPersist) {
    writeState(nextState);
  }

  return nextState;
}

export function getBookmarks(
  aliasMap: Record<string, string> = curriculum.aliases,
): string[] {
  return [...readState(aliasMap).bookmarks];
}

export function toggleBookmark(
  conceptId: string,
  aliasMap: Record<string, string> = curriculum.aliases,
): string[] {
  const canonicalId = resolveConceptId(conceptId, aliasMap);
  if (!canonicalId) {
    return getBookmarks(aliasMap);
  }

  const state = readState(aliasMap);
  const exists = state.bookmarks.includes(canonicalId);
  const nextBookmarks = exists
    ? state.bookmarks.filter((id) => id !== canonicalId)
    : [...state.bookmarks, canonicalId];

  const nextState: StudyStorageState = {
    ...state,
    bookmarks: nextBookmarks,
  };
  writeState(nextState);
  return [...nextBookmarks];
}

export function getCompletedMissions(
  labId: string,
  presetId: string,
): string[] {
  const state = readState();
  const key = missionKey(labId, presetId);
  if (!Object.hasOwn(state.completedMissions, key)) {
    return [];
  }
  return [...state.completedMissions[key]];
}

export function toggleMission(
  labId: string,
  presetId: string,
  missionId: string,
): string[] {
  const state = readState();
  const key = missionKey(labId, presetId);
  const current = Object.hasOwn(state.completedMissions, key)
    ? state.completedMissions[key]
    : [];

  if (!missionId) {
    return [...current];
  }

  const exists = current.includes(missionId);
  const nextList = exists
    ? current.filter((id) => id !== missionId)
    : [...current, missionId];

  const nextMissions: Record<string, string[]> = { ...state.completedMissions };
  if (nextList.length > 0) {
    nextMissions[key] = nextList;
  } else {
    delete nextMissions[key];
  }

  writeState({
    ...state,
    completedMissions: nextMissions,
  });

  return [...nextList];
}

export function clearStudyData(): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(STUDY_STORAGE_KEY);
  } catch {
    // Ignore SecurityError
  }
}
