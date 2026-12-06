import type {
  ActiveSession,
  AppData,
  Playlist,
  Reflection,
  SessionRecord,
  Settings,
  TimerState,
} from '../lib/types';
import {
  completionAt,
  elapsedMs,
  isComplete,
  isRunning,
  nextBreak,
  nextCycleIndex,
  pauseTimer,
  resumeTimer,
  startTimer,
} from '../lib/timer';
import { initialAway, onHidden, onVisible } from '../lib/away';
import type { AwayState } from '../lib/away';

export type View = 'start' | 'focus' | 'reflection' | 'break' | 'history' | 'settings';

export interface AppState {
  data: AppData;
  view: View;
  confirmingEnd: boolean;
  pendingSession: SessionRecord | null;
  away: AwayState;
}

export type Action =
  | { type: 'START_SESSION'; task: string; playlistId: string | null; now: number }
  | { type: 'CONTINUE'; now: number }
  | { type: 'SWITCH_TASK' }
  | { type: 'TOGGLE_PAUSE'; now: number }
  | { type: 'REQUEST_END' }
  | { type: 'CANCEL_END' }
  | { type: 'CONFIRM_END'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'REFLECT'; reflection: Reflection | null; now: number }
  | { type: 'SKIP_BREAK'; now: number }
  | { type: 'PARK'; text: string; now: number }
  | { type: 'TOGGLE_THOUGHT'; id: string }
  | { type: 'TAB_HIDDEN'; now: number }
  | { type: 'TAB_VISIBLE'; now: number }
  | { type: 'ADD_PLAYLIST'; playlist: Playlist }
  | { type: 'REMOVE_PLAYLIST'; id: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'IMPORT'; data: AppData }
  | { type: 'NAVIGATE'; view: 'start' | 'history' | 'settings' };

function newId(): string {
  return crypto.randomUUID();
}

function withActive(s: AppState, active: ActiveSession | null): AppState {
  return { ...s, data: { ...s.data, activeSession: active } };
}

// Keep the runtime tracker and the persisted totals and open interval in step.
function withAway(s: AppState, away: AwayState): AppState {
  if (away === s.away) return s;
  const a = s.data.activeSession;
  const next = { ...s, away };
  return a
    ? {
        ...next,
        data: {
          ...s.data,
          activeSession: {
            ...a,
            awayMs: away.awayMs,
            awayCount: away.awayCount,
            hiddenSince: away.hiddenSince,
          },
        },
      }
    : next;
}

function withTimer(s: AppState, timer: TimerState): AppState {
  const a = s.data.activeSession;
  return a ? withActive(s, { ...a, timer }) : s;
}

function freshWork(
  s: AppState,
  task: string,
  playlistId: string | null,
  cycleIndex: number,
  now: number,
): AppState {
  const active: ActiveSession = {
    task,
    playlistId,
    cycleIndex,
    timer: startTimer('work', s.data.settings.workMin * 60_000, now),
    sessionId: newId(),
    awayMs: 0,
    awayCount: 0,
    hiddenSince: null,
    startedAt: now,
    savedAt: now,
  };
  return {
    ...withActive(s, active),
    view: 'focus',
    confirmingEnd: false,
    pendingSession: null,
    away: initialAway(),
  };
}

function upsertSession(sessions: SessionRecord[], record: SessionRecord): SessionRecord[] {
  return sessions.some((r) => r.id === record.id)
    ? sessions.map((r) => (r.id === record.id ? record : r))
    : [...sessions, record];
}

// Clamp an event time to the running work timer's deadline so late events add no time.
function boundedNow(s: AppState, now: number): number {
  const a = s.data.activeSession;
  const deadline = a && a.timer.phase === 'work' ? completionAt(a.timer) : null;
  return deadline === null ? now : Math.min(now, deadline);
}

function finishWork(s: AppState, now: number): AppState {
  const a = s.data.activeSession;
  if (!a || a.timer.phase !== 'work') return s;
  // Reaching the deadline is natural completion, stamped at the deadline itself.
  const completed = isComplete(a.timer, now);
  const endedAt = boundedNow(s, now);
  const focusedMs = Math.min(elapsedMs(a.timer, endedAt), a.timer.durationMs);
  const away = onVisible(s.away, endedAt);
  const pending: SessionRecord = {
    id: a.sessionId,
    task: a.task,
    startedAt: a.startedAt,
    endedAt,
    plannedMinutes: Math.round(a.timer.durationMs / 60_000),
    focusedMs,
    completed,
    reflection: null,
    awayMs: away.awayMs,
    awayCount: away.awayCount,
    playlistId: a.playlistId,
  };
  const stopped: TimerState = { ...a.timer, runningSince: null, accumulatedMs: focusedMs };
  // Persist the ended session now; reflection later updates this record in place.
  const next = withAway(withActive(s, { ...a, timer: stopped }), away);
  return {
    ...next,
    data: { ...next.data, sessions: upsertSession(s.data.sessions, pending) },
    view: 'reflection',
    confirmingEnd: false,
    pendingSession: pending,
  };
}

function nextWork(s: AppState, now: number): AppState {
  const a = s.data.activeSession;
  if (!a || s.view !== 'break') return s;
  return freshWork(s, a.task, a.playlistId, nextCycleIndex(a.cycleIndex, s.data.settings), now);
}

export function appReducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'START_SESSION':
      return freshWork(s, a.task.trim(), a.playlistId, 1, a.now);

    case 'CONTINUE':
    case 'SKIP_BREAK':
      return nextWork(s, a.now);

    case 'SWITCH_TASK':
      return {
        ...withActive(s, null),
        view: 'start',
        confirmingEnd: false,
        pendingSession: null,
        away: initialAway(),
      };

    case 'TOGGLE_PAUSE': {
      const act = s.data.activeSession;
      if (!act || (s.view !== 'focus' && s.view !== 'break')) return s;
      const t = act.timer;
      if (!isRunning(t)) return withTimer(s, resumeTimer(t, a.now));
      // Pausing closes any open absence, so paused time is never counted as away.
      const paused = withTimer(s, pauseTimer(t, a.now));
      return s.away.hiddenSince === null
        ? paused
        : withAway(paused, onVisible(s.away, boundedNow(s, a.now)));
    }

    case 'REQUEST_END':
      return s.view === 'focus' ? { ...s, confirmingEnd: true } : s;

    case 'CANCEL_END':
      return { ...s, confirmingEnd: false };

    case 'CONFIRM_END':
      return s.view === 'focus' ? finishWork(s, a.now) : s;

    case 'TICK': {
      const act = s.data.activeSession;
      if (!act) return s;
      if (s.view === 'focus' && act.timer.phase === 'work') {
        return isComplete(act.timer, a.now) ? finishWork(s, a.now) : s;
      }
      if (s.view === 'break' && isRunning(act.timer) && isComplete(act.timer, a.now)) {
        return withTimer(s, {
          ...act.timer,
          runningSince: null,
          accumulatedMs: act.timer.durationMs,
        });
      }
      return s;
    }

    case 'REFLECT': {
      const act = s.data.activeSession;
      if (!act || !s.pendingSession || s.view !== 'reflection') return s;
      const record: SessionRecord = { ...s.pendingSession, reflection: a.reflection };
      const br = nextBreak(act.cycleIndex, s.data.settings);
      const next = withActive(s, {
        ...act,
        timer: startTimer(br.phase, br.durationMs, a.now),
      });
      return {
        ...next,
        data: { ...next.data, sessions: upsertSession(s.data.sessions, record) },
        view: 'break',
        pendingSession: null,
      };
    }

    case 'PARK': {
      const act = s.data.activeSession;
      const text = a.text.trim();
      if (!text) return s;
      return {
        ...s,
        data: {
          ...s.data,
          parkedThoughts: [
            ...s.data.parkedThoughts,
            { id: newId(), text, createdAt: a.now, sessionId: act?.sessionId ?? '', done: false },
          ],
        },
      };
    }

    case 'TOGGLE_THOUGHT':
      return {
        ...s,
        data: {
          ...s.data,
          parkedThoughts: s.data.parkedThoughts.map((t) =>
            t.id === a.id ? { ...t, done: !t.done } : t,
          ),
        },
      };

    case 'TAB_HIDDEN': {
      const act = s.data.activeSession;
      const tracking =
        !!act && s.view === 'focus' && act.timer.phase === 'work' && isRunning(act.timer);
      return withAway(s, onHidden(s.away, a.now, tracking));
    }

    case 'TAB_VISIBLE':
      return withAway(s, onVisible(s.away, boundedNow(s, a.now)));

    case 'ADD_PLAYLIST':
      return {
        ...s,
        data: { ...s.data, playlists: [...s.data.playlists, a.playlist] },
      };

    case 'REMOVE_PLAYLIST':
      return {
        ...s,
        data: {
          ...s.data,
          playlists: s.data.playlists.filter((p) => p.id !== a.id),
          settings:
            s.data.settings.lastPlaylistId === a.id
              ? { ...s.data.settings, lastPlaylistId: null }
              : s.data.settings,
        },
      };

    case 'UPDATE_SETTINGS':
      return {
        ...s,
        data: { ...s.data, settings: { ...s.data.settings, ...a.patch } },
      };

    case 'IMPORT':
      return {
        ...s,
        data: { ...a.data, activeSession: null },
        view: 'start',
        confirmingEnd: false,
        pendingSession: null,
        away: initialAway(),
      };

    case 'NAVIGATE':
      if (s.view !== 'start' && s.view !== 'history' && s.view !== 'settings') return s;
      return { ...s, view: a.view };
  }
}

export function initialState(data: AppData, now: number): AppState {
  const act = data.activeSession;
  if (!act) {
    return {
      data,
      view: 'start',
      confirmingEnd: false,
      pendingSession: null,
      away: initialAway(),
    };
  }
  // Pause at the last save, so time the tab was closed is not counted as focus.
  const savedAt = typeof act.savedAt === 'number' ? Math.min(act.savedAt, now) : now;
  // A timer already past its deadline at the checkpoint stops at the deadline.
  const deadline = completionAt(act.timer);
  const stopAt = deadline === null ? savedAt : Math.min(savedAt, deadline);
  // Fold an absence still open at the last save through the same cutoff, then clear it.
  const pendingAway = { ...initialAway(act.awayMs, act.awayCount), hiddenSince: act.hiddenSince ?? null };
  const closed = onVisible(pendingAway, stopAt);
  const restoredAway: AwayState = { ...closed, lastAwayMs: null };
  const restored: ActiveSession = {
    ...act,
    savedAt,
    awayMs: restoredAway.awayMs,
    awayCount: restoredAway.awayCount,
    hiddenSince: null,
    timer: pauseTimer(act.timer, stopAt),
  };
  const hasRecord = data.sessions.some((r) => r.id === act.sessionId);
  if (deadline !== null && deadline <= savedAt && act.timer.phase === 'work' && !hasRecord) {
    // Expired at the checkpoint: end the session at its deadline, so closed time adds nothing.
    const running: ActiveSession = { ...act, savedAt };
    return finishWork(
      {
        data: { ...data, activeSession: running },
        view: 'focus',
        confirmingEnd: false,
        pendingSession: null,
        away: pendingAway,
      },
      deadline,
    );
  }
  // An ended work session already has its record; resume at Reflection, not Focus.
  const ended =
    restored.timer.phase === 'work'
      ? (data.sessions.find((r) => r.id === restored.sessionId) ?? null)
      : null;
  return {
    data: { ...data, activeSession: restored },
    view: ended ? 'reflection' : restored.timer.phase === 'work' ? 'focus' : 'break',
    confirmingEnd: false,
    pendingSession: ended,
    away: restoredAway,
  };
}
