import type { AppData, Settings } from './types';

const KEY = 'help-me-focus';

export const DEFAULT_SETTINGS: Settings = {
  workMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longBreakEvery: 4,
  checkInEnabled: true,
  awayTrackingEnabled: true,
  previewHintSeen: false,
};

function defaults(): AppData {
  return {
    schemaVersion: 1,
    settings: { ...DEFAULT_SETTINGS },
    playlists: [],
    parkedThoughts: [],
    sessions: [],
    activeSession: null,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Shallow-merge stored data over defaults (settings merged one level deeper). */
function merge(raw: Record<string, unknown>): AppData {
  const base = defaults();
  const settings = isObject(raw.settings) ? raw.settings : {};
  return {
    ...base,
    ...raw,
    schemaVersion: 1,
    settings: { ...base.settings, ...settings },
    playlists: Array.isArray(raw.playlists) ? raw.playlists : base.playlists,
    parkedThoughts: Array.isArray(raw.parkedThoughts) ? raw.parkedThoughts : base.parkedThoughts,
    sessions: Array.isArray(raw.sessions) ? raw.sessions : base.sessions,
    activeSession: isObject(raw.activeSession) ? (raw.activeSession as unknown as AppData['activeSession']) : null,
  };
}

export function loadData(): AppData {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return defaults();
    const raw: unknown = JSON.parse(text);
    return isObject(raw) ? merge(raw) : defaults();
  } catch {
    return defaults();
  }
}

export function saveData(d: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Storage unavailable or full: keep running in memory.
  }
}

export function exportData(d: AppData): string {
  return JSON.stringify(d, null, 2);
}

export function importData(
  json: string,
): { ok: true; data: AppData } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (
    !isObject(raw) ||
    raw.schemaVersion !== 1 ||
    !Array.isArray(raw.playlists) ||
    !Array.isArray(raw.parkedThoughts) ||
    !Array.isArray(raw.sessions)
  ) {
    return { ok: false, error: "That file doesn't look like Help Me Focus data." };
  }
  return { ok: true, data: merge(raw) };
}
