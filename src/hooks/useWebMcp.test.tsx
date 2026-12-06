import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { AppProvider } from '../state/AppContext';
import type { WebMcpTool } from '../lib/webmcp';

type Reg = { tool: WebMcpTool; signal: AbortSignal };

let regs: Reg[];
const live = () =>
  regs
    .filter((r) => !r.signal.aborted)
    .map((r) => r.tool.name)
    .sort();
const liveTool = (name: string) => regs.find((r) => !r.signal.aborted && r.tool.name === name)!.tool;

beforeEach(() => {
  localStorage.clear();
  regs = [];
  Object.defineProperty(document, 'modelContext', {
    configurable: true,
    value: {
      registerTool: vi.fn((tool: WebMcpTool, opts: { signal: AbortSignal }) => {
        regs.push({ tool, signal: opts.signal });
        return Promise.resolve();
      }),
    },
  });
});

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).modelContext;
});

describe('useWebMcp in AppProvider', () => {
  it('registers idle tools and swaps them when a session starts', async () => {
    render(<AppProvider>{null}</AppProvider>);
    expect(live()).toContain('start-focus-session');
    expect(live()).not.toContain('set-timer-paused');

    await act(async () => {
      await liveTool('start-focus-session').execute({ task: 'write' });
    });

    expect(live()).toContain('set-timer-paused');
    expect(live()).toContain('request-end-session');
    expect(live()).not.toContain('start-focus-session');
  });

  it('reads fresh state in long-lived tools', async () => {
    render(<AppProvider>{null}</AppProvider>);
    const status = liveTool('get-focus-status');
    await act(async () => {
      await liveTool('park-thought').execute({ text: 'later' });
    });
    const out = await status.execute({});
    expect(JSON.parse(out.content[0].text).parkedThoughts).toBe(1);
  });

  it('unregisters everything on unmount', () => {
    const { unmount } = render(<AppProvider>{null}</AppProvider>);
    unmount();
    expect(live()).toEqual([]);
  });

  it('does nothing without WebMCP', () => {
    delete (document as unknown as Record<string, unknown>).modelContext;
    expect(() => render(<AppProvider>{null}</AppProvider>)).not.toThrow();
  });
});
