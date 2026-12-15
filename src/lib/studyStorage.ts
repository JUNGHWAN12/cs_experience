import { curriculum, resolveConceptId } from '../data/curriculum';

export const STUDY_STORAGE_KEY = 'cs_exp_study_v1';
export const PROJECT_DRAFT_STORAGE_KEY = 'cs_exp_project_drafts_v1';

const MAX_PROJECT_DRAFT_KEYS = 12;
const MAX_PROJECT_DRAFT_FIELDS = 48;
const MAX_PROJECT_DRAFT_FIELD_LENGTH = 2000;
const SAFE_DRAFT_KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

interface ProjectDraftStorageState {
  version: 1;
  drafts: Record<string, Record<string, string>>;
}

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

function buildSafeMissionKey(labId: string, presetId: string): string | null {
  const cleanLabId = labId.trim();
  const cleanPresetId = presetId.trim();
  if (
    cleanLabId.length === 0 ||
    cleanPresetId.length === 0 ||
    cleanLabId.includes('::') ||
    cleanPresetId.includes('::') ||
    FORBIDDEN_KEYS.has(cleanLabId) ||
    FORBIDDEN_KEYS.has(cleanPresetId)
  ) {
    return null;
  }
  return `${cleanLabId}::${cleanPresetId}`;
}

function parseMissionKey(rawKey: string): string | null {
  if (FORBIDDEN_KEYS.has(rawKey)) {
    return null;
  }
  const parts = rawKey.split('::');
  if (parts.length !== 2) {
    return null;
  }
  return buildSafeMissionKey(parts[0], parts[1]);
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
  let rawBookmarks: unknown[] = [];
  if (Array.isArray(record.bookmarks)) {
    rawBookmarks = record.bookmarks;
  } else {
    needsPersist = true;
  }

  const rawStringBookmarks: string[] = [];
  for (const entry of rawBookmarks) {
    if (typeof entry === 'string') {
      const trimmed = entry.trim();
      if (trimmed.length > 0) {
        if (trimmed !== entry) {
          needsPersist = true;
        }
        rawStringBookmarks.push(trimmed);
      } else {
        needsPersist = true;
      }
    } else {
      needsPersist = true;
    }
  }

  const resolvedBookmarks = uniqueStrings(
    rawStringBookmarks
      .map((id) => resolveConceptId(id, aliasMap).trim())
      .filter((id) => id.length > 0),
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
      const cleanKey = parseMissionKey(key);
      if (!cleanKey) {
        needsPersist = true;
        continue;
      }
      if (cleanKey !== key) {
        needsPersist = true;
      }

      const value = rawMissions[key];
      if (!Array.isArray(value)) {
        needsPersist = true;
        continue;
      }

      const trimmedItems: string[] = [];
      for (const item of value) {
        if (typeof item === 'string') {
          const trimmed = item.trim();
          if (trimmed.length > 0) {
            if (trimmed !== item) {
              needsPersist = true;
            }
            trimmedItems.push(trimmed);
          } else {
            needsPersist = true;
          }
        } else {
          needsPersist = true;
        }
      }

      const cleaned = uniqueStrings(trimmedItems);
      if (cleaned.length !== value.length) {
        needsPersist = true;
      }
      if (cleaned.length === 0) {
        needsPersist = true;
        continue;
      }

      if (Object.hasOwn(completedMissions, cleanKey)) {
        completedMissions[cleanKey] = uniqueStrings([
          ...completedMissions[cleanKey],
          ...cleaned,
        ]);
        needsPersist = true;
      } else {
        completedMissions[cleanKey] = cleaned;
      }
    }
  } else {
    needsPersist = true;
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
  const trimmed = conceptId.trim();
  if (!trimmed) {
    return getBookmarks(aliasMap);
  }

  const canonicalId = resolveConceptId(trimmed, aliasMap).trim();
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
  const key = buildSafeMissionKey(labId, presetId);
  if (!key) {
    return [];
  }

  const state = readState();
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
  const key = buildSafeMissionKey(labId, presetId);
  const cleanMissionId = missionId.trim();
  if (!key) {
    return [];
  }

  const state = readState();
  const current = Object.hasOwn(state.completedMissions, key)
    ? state.completedMissions[key]
    : [];

  if (!cleanMissionId) {
    return [...current];
  }

  const exists = current.includes(cleanMissionId);
  const nextList = exists
    ? current.filter((id) => id !== cleanMissionId)
    : [...current, cleanMissionId];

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

function normalizeDraftKey(raw: string): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    FORBIDDEN_KEYS.has(trimmed) ||
    !SAFE_DRAFT_KEY_PATTERN.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function sanitizeDraftFields(
  raw: unknown,
): { fields: Record<string, string>; modified: boolean } | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const source = raw as Record<string, unknown>;
  const fields: Record<string, string> = {};
  let modified = false;
  let count = 0;

  for (const key of Object.keys(source)) {
    const cleanKey = normalizeDraftKey(key);
    if (!cleanKey) {
      modified = true;
      continue;
    }
    if (cleanKey !== key) {
      modified = true;
    }
    const value = source[key];
    if (typeof value !== 'string') {
      modified = true;
      continue;
    }
    if (count >= MAX_PROJECT_DRAFT_FIELDS && !Object.hasOwn(fields, cleanKey)) {
      modified = true;
      continue;
    }
    const clamped =
      value.length > MAX_PROJECT_DRAFT_FIELD_LENGTH
        ? value.slice(0, MAX_PROJECT_DRAFT_FIELD_LENGTH)
        : value;
    if (clamped !== value) {
      modified = true;
    }
    if (!Object.hasOwn(fields, cleanKey)) {
      count += 1;
    } else {
      modified = true;
    }
    fields[cleanKey] = clamped;
  }

  return { fields, modified };
}

function removeAndVerify(storage: Storage, key: string): boolean {
  try {
    storage.removeItem(key);
    return storage.getItem(key) === null;
  } catch {
    return false;
  }
}

function writeProjectDraftState(state: ProjectDraftStorageState, verify = false): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }
  try {
    if (Object.keys(state.drafts).length === 0) {
      return removeAndVerify(storage, PROJECT_DRAFT_STORAGE_KEY);
    }
    const serialized = JSON.stringify(state);
    storage.setItem(PROJECT_DRAFT_STORAGE_KEY, serialized);
    return !verify || storage.getItem(PROJECT_DRAFT_STORAGE_KEY) === serialized;
  } catch {
    // Ignore SecurityError / QuotaExceededError on restricted school devices
    return false;
  }
}

// An unreadable store must never be mistaken for an empty one during erasure.
function readProjectDraftState(): ProjectDraftStorageState | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(PROJECT_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }

  if (raw === null) {
    return { version: 1, drafts: {} };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== 1) {
    return null;
  }

  let needsPersist = false;
  const drafts: Record<string, Record<string, string>> = {};
  if (
    typeof record.drafts === 'object' &&
    record.drafts !== null &&
    !Array.isArray(record.drafts)
  ) {
    const rawDrafts = record.drafts as Record<string, unknown>;
    let count = 0;
    for (const key of Object.keys(rawDrafts)) {
      const cleanKey = normalizeDraftKey(key);
      if (!cleanKey) {
        needsPersist = true;
        continue;
      }
      if (cleanKey !== key) {
        needsPersist = true;
      }
      if (count >= MAX_PROJECT_DRAFT_KEYS && !Object.hasOwn(drafts, cleanKey)) {
        needsPersist = true;
        continue;
      }
      const sanitized = sanitizeDraftFields(rawDrafts[key]);
      if (!sanitized) {
        needsPersist = true;
        continue;
      }
      if (sanitized.modified) {
        needsPersist = true;
      }
      if (Object.keys(sanitized.fields).length === 0) {
        needsPersist = true;
        continue;
      }
      if (!Object.hasOwn(drafts, cleanKey)) {
        count += 1;
      } else {
        needsPersist = true;
      }
      drafts[cleanKey] = sanitized.fields;
    }
  } else {
    needsPersist = true;
  }

  const nextState: ProjectDraftStorageState = { version: 1, drafts };
  if (needsPersist) {
    writeProjectDraftState(nextState);
  }
  return nextState;
}

export function getProjectDraft(
  draftKey: string,
): Record<string, string> | null {
  const cleanKey = normalizeDraftKey(draftKey);
  if (!cleanKey) {
    return null;
  }
  const state = readProjectDraftState();
  if (!state || !Object.hasOwn(state.drafts, cleanKey)) {
    return null;
  }
  return { ...state.drafts[cleanKey] };
}

export function saveProjectDraft(
  draftKey: string,
  fields: Record<string, string>,
): boolean {
  const cleanKey = normalizeDraftKey(draftKey);
  if (!cleanKey) {
    return false;
  }
  const sanitized = sanitizeDraftFields(fields);
  if (!sanitized) {
    return false;
  }
  const state = readProjectDraftState();
  const nextDrafts: Record<string, Record<string, string>> = {
    ...state?.drafts,
  };
  if (Object.keys(sanitized.fields).length === 0) {
    delete nextDrafts[cleanKey];
  } else {
    if (
      !Object.hasOwn(nextDrafts, cleanKey) &&
      Object.keys(nextDrafts).length >= MAX_PROJECT_DRAFT_KEYS
    ) {
      return false;
    }
    nextDrafts[cleanKey] = sanitized.fields;
  }
  return writeProjectDraftState({ version: 1, drafts: nextDrafts });
}

export function clearProjectDraft(draftKey: string): boolean {
  const cleanKey = normalizeDraftKey(draftKey);
  if (!cleanKey) {
    return false;
  }
  const state = readProjectDraftState();
  if (!state) {
    return false;
  }
  delete state.drafts[cleanKey];
  // If other drafts share this key, verify that only the requested draft was removed.
  return writeProjectDraftState(state, true);
}

export function clearStudyData(): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }
  const studyCleared = removeAndVerify(storage, STUDY_STORAGE_KEY);
  const draftsCleared = removeAndVerify(storage, PROJECT_DRAFT_STORAGE_KEY);
  return studyCleared && draftsCleared;
}
