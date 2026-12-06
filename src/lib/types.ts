export type Phase = 'work' | 'shortBreak' | 'longBreak';

export interface TimerState {
  phase: Phase;
  durationMs: number;
  runningSince: number | null;
  accumulatedMs: number;
}

export type Reflection = 'stayed' | 'drifted-bit' | 'drifted-lot';

export interface Settings {
  workMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longBreakEvery: number;
  checkInEnabled: boolean;
  awayTrackingEnabled: boolean;
  previewHintSeen: boolean;
  lastPlaylistId: string | null;
}

export interface Playlist {
  id: string;
  spotifyUrl: string;
  uri: string;
  title: string;
  coverUrl: string | null;
}

export interface ParkedThought {
  id: string;
  text: string;
  createdAt: number;
  sessionId: string;
  done: boolean;
}

export interface SessionRecord {
  id: string;
  task: string;
  startedAt: number;
  endedAt: number;
  plannedMinutes: number;
  focusedMs: number;
  completed: boolean;
  reflection: Reflection | null;
  awayMs: number;
  awayCount: number;
  playlistId: string | null;
}

export interface ActiveSession {
  task: string;
  playlistId: string | null;
  cycleIndex: number;
  timer: TimerState;
  sessionId: string;
  awayMs: number;
  awayCount: number;
  startedAt: number;
  /** Wall-clock stamp of the last persist; a restored timer is paused here, not at load time. */
  savedAt: number;
  /** Start of an unfinished tab absence; folded into the totals on restore. Legacy saves lack it. */
  hiddenSince?: number | null;
}

export interface AppData {
  schemaVersion: 1;
  settings: Settings;
  playlists: Playlist[];
  parkedThoughts: ParkedThought[];
  sessions: SessionRecord[];
  activeSession: ActiveSession | null;
}
