import type {
  ActiveSession,
  AppData,
  ParkedThought,
  Phase,
  Playlist,
  Reflection,
  SessionRecord,
  Settings,
  TimerState,
} from './types';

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

const MAX_DATE_MS = 8.64e15;

const str = (v: unknown): v is string => typeof v === 'string';
const flag = (v: unknown): v is boolean => typeof v === 'boolean';
/** Finite, nonnegative duration or counter. */
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** Nonnegative timestamp that `new Date(v)` can represent (WebMCP formats these). */
const stamp = (v: unknown): v is number => amount(v) && v <= MAX_DATE_MS;
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

const PHASES: readonly string[] = ['work', 'shortBreak', 'longBreak'];
const REFLECTIONS: readonly string[] = ['stayed', 'drifted-bit', 'drifted-lot'];

function toPlaylist(v: unknown): Playlist | null {
  if (!isObject(v)) return null;
  if (!str(v.id) || !str(v.spotifyUrl) || !str(v.uri) || !str(v.title) || !isStrOrNull(v.coverUrl)) {
    return null;
  }
  return { id: v.id, spotifyUrl: v.spotifyUrl, uri: v.uri, title: v.title, coverUrl: v.coverUrl };
}

function toThought(v: unknown): ParkedThought | null {
  if (!isObject(v)) return null;
  if (!str(v.id) || !str(v.text) || !stamp(v.createdAt) || !str(v.sessionId) || !flag(v.done)) {
    return null;
  }
  return { id: v.id, text: v.text, createdAt: v.createdAt, sessionId: v.sessionId, done: v.done };
}

function toSessionRecord(v: unknown): SessionRecord | null {
  if (!isObject(v)) return null;
  if (
    !str(v.id) ||
    !str(v.task) ||
    !stamp(v.startedAt) ||
    !stamp(v.endedAt) ||
    !amount(v.plannedMinutes) ||
    !amount(v.focusedMs) ||
    !flag(v.completed) ||
    !(v.reflection === null || (str(v.reflection) && REFLECTIONS.includes(v.reflection))) ||
    !amount(v.awayMs) ||
    !amount(v.awayCount) ||
    !isStrOrNull(v.playlistId)
  ) {
    return null;
  }
  return {
    id: v.id,
    task: v.task,
    startedAt: v.startedAt,
    endedAt: v.endedAt,
    plannedMinutes: v.plannedMinutes,
    focusedMs: v.focusedMs,
    completed: v.completed,
    reflection: v.reflection as Reflection | null,
    awayMs: v.awayMs,
    awayCount: v.awayCount,
    playlistId: v.playlistId,
  };
}

function toTimer(v: unknown): TimerState | null {
  if (!isObject(v)) return null;
  if (
    !str(v.phase) ||
    !PHASES.includes(v.phase) ||
    !amount(v.durationMs) ||
    !amount(v.accumulatedMs) ||
    !(v.runningSince === null || stamp(v.runningSince))
  ) {
    return null;
  }
  return {
    phase: v.phase as Phase,
    durationMs: v.durationMs,
    runningSince: v.runningSince,
    accumulatedMs: v.accumulatedMs,
  };
}

function toActiveSession(v: unknown): ActiveSession | null {
  if (!isObject(v)) return null;
  const timer = toTimer(v.timer);
  if (
    !timer ||
    !str(v.task) ||
    !isStrOrNull(v.playlistId) ||
    !amount(v.cycleIndex) ||
    !str(v.sessionId) ||
    !amount(v.awayMs) ||
    !amount(v.awayCount) ||
    !stamp(v.startedAt) ||
    (v.hiddenSince != null && !stamp(v.hiddenSince))
  ) {
    return null;
  }
  const session = {
    task: v.task,
    playlistId: v.playlistId,
    cycleIndex: v.cycleIndex,
    timer,
    sessionId: v.sessionId,
    awayMs: v.awayMs,
    awayCount: v.awayCount,
    startedAt: v.startedAt,
    hiddenSince: v.hiddenSince ?? null,
  } as ActiveSession;
  // Legacy saves lack savedAt; consumers fall back to load time when it is absent.
  if (stamp(v.savedAt)) session.savedAt = v.savedAt;
  return session;
}

/** Normalize each entry; invalid ones become null so callers can drop or reject them. */
const mapAll = <T>(v: unknown[], f: (e: unknown) => T | null): (T | null)[] => v.map(f);
const keep = <T>(v: (T | null)[]): T[] => v.filter((e): e is T => e !== null);

/** Build AppData from stored/imported data; `strict` returns null when any record is malformed. */
function normalize(raw: Record<string, unknown>, strict: boolean): AppData | null {
  const list = (k: string) => (Array.isArray(raw[k]) ? (raw[k] as unknown[]) : []);
  const playlists = mapAll(list('playlists'), toPlaylist);
  const parkedThoughts = mapAll(list('parkedThoughts'), toThought);
  const sessions = mapAll(list('sessions'), toSessionRecord);
  const activeSession = toActiveSession(raw.activeSession);
  if (
    strict &&
    (playlists.includes(null) ||
      parkedThoughts.includes(null) ||
      sessions.includes(null) ||
      (raw.activeSession != null && !activeSession))
  ) {
    return null;
  }
  return {
    schemaVersion: 1,
    settings: mergeSettings(isObject(raw.settings) ? raw.settings : {}),
    playlists: keep(playlists),
    parkedThoughts: keep(parkedThoughts),
    sessions: keep(sessions),
    activeSession,
  };
}

export function loadData(): AppData {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return defaults();
    const raw: unknown = JSON.parse(text);
    return isObject(raw) ? (normalize(raw, false) ?? defaults()) : defaults();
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
  const data = normalize(raw, true);
  if (!data) return { ok: false, error: 'That file contains records Help Me Focus cannot read.' };
  return { ok: true, data };
}
