import { describe, expect, it, vi } from 'vitest';
import { appReducer, initialState } from '../state/appReducer';
import type { Action, AppState } from '../state/appReducer';
import { importData, loadData } from './storage';
import { buildTools, getModelContext, registerTools, toolKey } from './webmcp';
import type { ModelContextLike, WebMcpTool } from './webmcp';

const T0 = 1_000_000;

function defaultData() {
  localStorage.clear();
  return loadData();
}

function harness(state?: AppState) {
  let s = state ?? initialState(defaultData(), T0);
  let now = T0;
  const dispatch = vi.fn((a: Action) => {
    s = appReducer(s, a);
  });
  const tools = () => buildTools(() => s, dispatch, () => now);
  const tool = (name: string): WebMcpTool => {
    const t = tools().find((x) => x.name === name);
    if (!t) throw new Error(`tool ${name} not available`);
    return t;
  };
  const run = async (name: string, input: Record<string, unknown> = {}) => {
    const out = await tool(name).execute(input);
    return out.content[0].text;
  };
  return {
    get state() {
      return s;
    },
    advance: (ms: number) => {
      now += ms;
    },
    dispatch,
    tools,
    run,
  };
}

const names = (tools: WebMcpTool[]) => tools.map((t) => t.name).sort();

describe('buildTools availability', () => {
  it('offers start, park and read tools when idle', () => {
    expect(names(harness().tools())).toEqual([
      'get-focus-status',
      'get-recent-sessions',
      'park-thought',
      'start-focus-session',
    ]);
  });

  it('offers pause and end tools while focusing', async () => {
    const h = harness();
    await h.run('start-focus-session');
    expect(names(h.tools())).toEqual([
      'get-focus-status',
      'get-recent-sessions',
      'park-thought',
      'request-end-session',
      'set-timer-paused',
    ]);
  });

  it('marks end as consequential and reads as read-only', async () => {
    const h = harness();
    await h.run('start-focus-session');
    const byName = Object.fromEntries(h.tools().map((t) => [t.name, t]));
    expect(byName['request-end-session'].annotations?.consequentialHint).toBe(true);
    expect(byName['get-focus-status'].annotations?.readOnlyHint).toBe(true);
    expect(byName['get-recent-sessions'].annotations?.readOnlyHint).toBe(true);
  });

  it('changes the key only when the available tool set changes', () => {
    const h = harness();
    const idle = toolKey(h.state);
    h.dispatch({ type: 'START_SESSION', task: 'x', playlistId: null, now: T0 });
    const focus = toolKey(h.state);
    expect(focus).not.toBe(idle);
    h.dispatch({ type: 'TOGGLE_PAUSE', now: T0 + 1 });
    expect(toolKey(h.state)).toBe(focus);
  });
});

describe('tool execution', () => {
  it('starts a session with a task and the remembered playlist', async () => {
    const data = defaultData();
    data.settings.lastPlaylistId = 'p1';
    const h = harness(initialState(data, T0));
    const text = await h.run('start-focus-session', { task: '  write intro ' });
    expect(h.state.view).toBe('focus');
    expect(h.state.data.activeSession?.task).toBe('write intro');
    expect(h.state.data.activeSession?.playlistId).toBe('p1');
    expect(text).toContain('write intro');
  });

  it('rejects a non-string task without dispatching', async () => {
    const h = harness();
    await expect(h.run('start-focus-session', { task: 42 })).rejects.toThrow(/task/);
    expect(h.dispatch).not.toHaveBeenCalled();
  });

  it('pauses and resumes idempotently', async () => {
    const h = harness();
    await h.run('start-focus-session');
    await h.run('set-timer-paused', { paused: true });
    expect(h.state.data.activeSession?.timer.runningSince).toBeNull();
    const again = await h.run('set-timer-paused', { paused: true });
    expect(again).toMatch(/already paused/i);
    expect(h.state.data.activeSession?.timer.runningSince).toBeNull();
    await h.run('set-timer-paused', { paused: false });
    expect(h.state.data.activeSession?.timer.runningSince).not.toBeNull();
  });

  it('requires a boolean for paused', async () => {
    const h = harness();
    await h.run('start-focus-session');
    await expect(h.run('set-timer-paused', { paused: 'yes' })).rejects.toThrow(/paused/);
  });

  it('parks a thought and rejects empty text', async () => {
    const h = harness();
    await h.run('park-thought', { text: 'email Sam' });
    expect(h.state.data.parkedThoughts.map((t) => t.text)).toEqual(['email Sam']);
    await expect(h.run('park-thought', { text: '   ' })).rejects.toThrow(/text/);
  });

  it('asks the user to confirm instead of ending directly', async () => {
    const h = harness();
    await h.run('start-focus-session');
    const text = await h.run('request-end-session');
    expect(h.state.view).toBe('focus');
    expect(h.state.confirmingEnd).toBe(true);
    expect(text).toMatch(/confirm/i);
  });

  it('reports status with remaining time', async () => {
    const h = harness();
    expect(JSON.parse(await h.run('get-focus-status'))).toMatchObject({ view: 'start', active: false });
    await h.run('start-focus-session', { task: 'read' });
    h.advance(60_000);
    const status = JSON.parse(await h.run('get-focus-status'));
    expect(status).toMatchObject({
      view: 'focus',
      active: true,
      task: 'read',
      phase: 'work',
      paused: false,
      remaining: '24:00',
    });
  });

  it('returns the most recent sessions first, capped by limit', async () => {
    const data = defaultData();
    data.sessions = [1, 2, 3].map((i) => ({
      id: `s${i}`,
      task: `task ${i}`,
      startedAt: i,
      endedAt: i + 1,
      plannedMinutes: 25,
      focusedMs: 60_000 * i,
      completed: true,
      reflection: null,
      awayMs: 0,
      awayCount: 0,
      playlistId: null,
    }));
    const h = harness(initialState(data, T0));
    const out = JSON.parse(await h.run('get-recent-sessions', { limit: 2 }));
    expect(out.map((r: { task: string }) => r.task)).toEqual(['task 3', 'task 2']);
  });
});

describe('ended session before reflection', () => {
  it('get-recent-sessions includes the ended session exactly once', async () => {
    const h = harness();
    await h.run('start-focus-session', { task: 'deep work' });
    h.dispatch({ type: 'CONFIRM_END', now: T0 + 60_000 });
    expect(h.state.view).toBe('reflection');
    const out = JSON.parse(await h.run('get-recent-sessions'));
    expect(out).toHaveLength(1);
    expect(out[0].task).toBe('deep work');
  });
});

describe('imported records', () => {
  it('accepted legacy records are returned by get-recent-sessions without throwing', async () => {
    const r = importData(
      JSON.stringify({
        schemaVersion: 1,
        playlists: [],
        parkedThoughts: [],
        sessions: [
          { id: 's1', task: '', startedAt: 5, endedAt: 9, plannedMinutes: 25, focusedMs: 4, completed: false, reflection: null, awayMs: 0, awayCount: 0, playlistId: null },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const h = harness(initialState(r.data, T0));
    const out = JSON.parse(await h.run('get-recent-sessions'));
    expect(out).toHaveLength(1);
    expect(out[0].task).toBe('');
  });

  it('rejects a session whose date cannot be formatted', () => {
    const r = importData(
      JSON.stringify({
        schemaVersion: 1, playlists: [], parkedThoughts: [],
        sessions: [{ id: 's1', task: 'x', startedAt: 1e300, endedAt: 1e300, plannedMinutes: 25, focusedMs: 4, completed: false, reflection: null, awayMs: 0, awayCount: 0, playlistId: null }],
      }),
    );
    expect(r.ok).toBe(false);
  });
});

describe('getModelContext', () => {
  it('returns null when WebMCP is unavailable', () => {
    expect(getModelContext()).toBeNull();
  });

  it('finds document.modelContext', () => {
    const mc = { registerTool: vi.fn() };
    Object.defineProperty(document, 'modelContext', { value: mc, configurable: true });
    try {
      expect(getModelContext()).toBe(mc);
    } finally {
      delete (document as unknown as Record<string, unknown>).modelContext;
    }
  });
});

describe('registerTools', () => {
  const tool: WebMcpTool = {
    name: 't',
    description: 'd',
    execute: async () => ({ content: [{ type: 'text', text: '' }] }),
  };

  it('registers each tool with the abort signal', () => {
    const mc: ModelContextLike = { registerTool: vi.fn(() => Promise.resolve()) };
    const ctrl = new AbortController();
    registerTools(mc, [tool], ctrl.signal);
    expect(mc.registerTool).toHaveBeenCalledWith(tool, { signal: ctrl.signal });
  });

  it('calls a legacy unregister handle on abort', () => {
    const unregister = vi.fn();
    const mc: ModelContextLike = { registerTool: vi.fn(() => ({ unregister })) };
    const ctrl = new AbortController();
    registerTools(mc, [tool], ctrl.signal);
    ctrl.abort();
    expect(unregister).toHaveBeenCalled();
  });

  it('logs instead of throwing when registration fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mc: ModelContextLike = { registerTool: vi.fn(() => Promise.reject(new Error('dup'))) };
    registerTools(mc, [tool], new AbortController().signal);
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
