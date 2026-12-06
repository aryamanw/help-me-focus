// WebMCP (https://github.com/webmachinelearning/webmcp): expose app actions as tools
// that in-browser AI agents can call. Feature-detected; a no-op where unsupported.
import type { Dispatch } from 'react';
import type { Action, AppState } from '../state/appReducer';
import { formatMs, isRunning, remainingMs } from './timer';

export interface ToolResult {
  content: { type: 'text'; text: string }[];
}

export interface WebMcpTool {
  name: string;
  title?: string;
  description: string;
  inputSchema?: object;
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<ToolResult>;
}

/** Minimal shape of `document.modelContext`; older drafts returned an `{ unregister }` handle. */
export interface ModelContextLike {
  registerTool: (
    tool: WebMcpTool,
    options?: { signal?: AbortSignal },
  ) => Promise<unknown> | { unregister?: () => void } | void;
}

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] });
const NO_INPUT = { type: 'object', properties: {} };

function hasActive(s: AppState): boolean {
  return !!s.data.activeSession;
}
function canPause(s: AppState): boolean {
  return hasActive(s) && (s.view === 'focus' || s.view === 'break');
}
function canEnd(s: AppState): boolean {
  return hasActive(s) && s.view === 'focus';
}

/** Identifies which tools are available, so they're re-registered only when it changes. */
export function toolKey(s: AppState): string {
  return [hasActive(s), canPause(s), canEnd(s)].map(Number).join('');
}

function status(s: AppState, now: number) {
  const a = s.data.activeSession;
  const parked = s.data.parkedThoughts.filter((t) => !t.done).length;
  if (!a) return { view: s.view, active: false, parkedThoughts: parked };
  return {
    view: s.view,
    active: true,
    task: a.task,
    phase: a.timer.phase,
    paused: !isRunning(a.timer),
    remaining: formatMs(remainingMs(a.timer, now)),
    cycle: a.cycleIndex,
    confirmingEnd: s.confirmingEnd,
    parkedThoughts: parked,
  };
}

export function buildTools(
  get: () => AppState,
  dispatch: Dispatch<Action>,
  now: () => number = Date.now,
): WebMcpTool[] {
  const s = get();
  const tools: WebMcpTool[] = [
    {
      name: 'get-focus-status',
      title: 'Get focus status',
      description:
        'Read the current Help Me Focus state: whether a focus session or break is running, the task, time remaining, and whether it is paused.',
      inputSchema: NO_INPUT,
      annotations: { readOnlyHint: true },
      execute: async () => text(JSON.stringify(status(get(), now()))),
    },
    {
      name: 'get-recent-sessions',
      title: 'Get recent sessions',
      description: 'List the most recent finished focus sessions, newest first.',
      inputSchema: {
        type: 'object',
        properties: { limit: { type: 'number', description: 'How many to return (1-20, default 5).' } },
      },
      annotations: { readOnlyHint: true },
      execute: async ({ limit }) => {
        const n =
          typeof limit === 'number' && Number.isFinite(limit)
            ? Math.min(20, Math.max(1, Math.round(limit)))
            : 5;
        const rows = get()
          .data.sessions.slice(-n)
          .reverse()
          .map((r) => ({
            task: r.task,
            startedAt: new Date(r.startedAt).toISOString(),
            focusedMinutes: Math.round(r.focusedMs / 60_000),
            plannedMinutes: r.plannedMinutes,
            completed: r.completed,
            reflection: r.reflection,
          }));
        return text(JSON.stringify(rows));
      },
    },
    {
      name: 'park-thought',
      title: 'Park a thought',
      description:
        "Save a distracting thought to the user's parked list so they can deal with it after focusing.",
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string', description: 'The thought to park.' } },
        required: ['text'],
      },
      execute: async ({ text: t }) => {
        if (typeof t !== 'string' || !t.trim()) throw new Error('text must be a non-empty string');
        dispatch({ type: 'PARK', text: t, now: now() });
        return text(`Parked: "${t.trim()}"`);
      },
    },
  ];

  if (!hasActive(s)) {
    tools.push({
      name: 'start-focus-session',
      title: 'Start focus session',
      description:
        'Start a focus (Pomodoro work) session now, optionally with a short task description. Uses the remembered playlist but does not start music.',
      inputSchema: {
        type: 'object',
        properties: { task: { type: 'string', description: 'What the session is for (optional).' } },
      },
      execute: async ({ task }) => {
        if (task !== undefined && typeof task !== 'string') throw new Error('task must be a string');
        const cur = get();
        if (hasActive(cur)) throw new Error('A session is already active');
        const trimmed = (task ?? '').trim();
        dispatch({
          type: 'START_SESSION',
          task: trimmed,
          playlistId: cur.data.settings.lastPlaylistId,
          now: now(),
        });
        const min = cur.data.settings.workMin;
        return text(`Started a ${min}-minute focus session${trimmed ? ` for "${trimmed}"` : ''}.`);
      },
    });
  }

  if (canPause(s)) {
    tools.push({
      name: 'set-timer-paused',
      title: 'Pause or resume timer',
      description: 'Pause (paused: true) or resume (paused: false) the running focus or break timer.',
      inputSchema: {
        type: 'object',
        properties: { paused: { type: 'boolean' } },
        required: ['paused'],
      },
      execute: async ({ paused }) => {
        if (typeof paused !== 'boolean') throw new Error('paused must be a boolean');
        const cur = get();
        const a = cur.data.activeSession;
        if (!a || !canPause(cur)) throw new Error('No timer is running');
        const word = paused ? 'paused' : 'running';
        if (isRunning(a.timer) !== paused) return text(`Timer is already ${word}.`);
        dispatch({ type: 'TOGGLE_PAUSE', now: now() });
        return text(paused ? 'Timer paused.' : 'Timer resumed.');
      },
    });
  }

  if (canEnd(s)) {
    tools.push({
      name: 'request-end-session',
      title: 'End focus session early',
      description:
        'Ask the user to end the current focus session early. Shows a confirmation; the user decides.',
      inputSchema: NO_INPUT,
      annotations: { consequentialHint: true },
      execute: async () => {
        if (!canEnd(get())) throw new Error('No focus session is running');
        dispatch({ type: 'REQUEST_END' });
        return text('Asked the user to confirm ending the session.');
      },
    });
  }

  return tools;
}

export function getModelContext(): ModelContextLike | null {
  const doc = typeof document !== 'undefined' ? (document as { modelContext?: unknown }) : {};
  const nav = typeof navigator !== 'undefined' ? (navigator as { modelContext?: unknown }) : {};
  const mc = doc.modelContext ?? nav.modelContext;
  return mc && typeof (mc as ModelContextLike).registerTool === 'function'
    ? (mc as ModelContextLike)
    : null;
}

/** Register tools until `signal` aborts. Failures are logged, never thrown. */
export function registerTools(mc: ModelContextLike, tools: WebMcpTool[], signal: AbortSignal): void {
  for (const tool of tools) {
    try {
      const res = mc.registerTool(tool, { signal });
      if (res instanceof Promise) {
        res.catch((e: unknown) => console.warn(`WebMCP: could not register ${tool.name}`, e));
      } else if (res && typeof res.unregister === 'function') {
        const handle = res;
        signal.addEventListener('abort', () => handle.unregister?.(), { once: true });
      }
    } catch (e) {
      console.warn(`WebMCP: could not register ${tool.name}`, e);
    }
  }
}
