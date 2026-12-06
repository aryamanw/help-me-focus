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
  lastPlaylistId: null,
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

const num = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function mergeSettings(raw: Record<string, unknown>): Settings {
  const d = DEFAULT_SETTINGS;
  return {
    workMin: num(raw.workMin, d.workMin, 1, 120),
    shortBreakMin: num(raw.shortBreakMin, d.shortBreakMin, 1, 120),
    longBreakMin: num(raw.longBreakMin, d.longBreakMin, 1, 120),
    longBreakEvery: num(raw.longBreakEvery, d.longBreakEvery, 2, 8),
    checkInEnabled: bool(raw.checkInEnabled, d.checkInEnabled),
    awayTrackingEnabled: bool(raw.awayTrackingEnabled, d.awayTrackingEnabled),
    previewHintSeen: bool(raw.previewHintSeen, d.previewHintSeen),
    lastPlaylistId: strOrNull(raw.lastPlaylistId),
  };
}

function validSession(v: unknown): AppData['activeSession'] {
  if (!isObject(v) || !isObject(v.timer)) return null;
  const t = v.timer;
  const ok =
    typeof t.durationMs === 'number' &&
    typeof t.accumulatedMs === 'number' &&
    typeof t.phase === 'string' &&
    (t.runningSince === null || typeof t.runningSince === 'number');
  return ok ? (v as unknown as AppData['activeSession']) : null;
}

/** Shallow-merge stored data over defaults (settings merged one level deeper). */
function merge(raw: Record<string, unknown>): AppData {
  const base = defaults();
  const settings = isObject(raw.settings) ? raw.settings : {};
  return {
    ...base,
    ...raw,
    schemaVersion: 1,
    settings: mergeSettings(settings),
    playlists: Array.isArray(raw.playlists) ? raw.playlists : base.playlists,
    parkedThoughts: Array.isArray(raw.parkedThoughts) ? raw.parkedThoughts : base.parkedThoughts,
    sessions: Array.isArray(raw.sessions) ? raw.sessions : base.sessions,
    activeSession: validSession(raw.activeSession),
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
