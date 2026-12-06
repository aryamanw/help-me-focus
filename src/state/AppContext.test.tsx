import { afterEach, describe, expect, it, beforeEach, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadData, saveData } from '../lib/storage';
import { AppProvider, useApp } from './AppContext';

function Probe() {
  const { state } = useApp();
  return <div>view:{state.view}</div>;
}

function Thoughts({ id }: { id: string }) {
  const { state, dispatch } = useApp();
  return (
    <div>
      <span>{`${id} thoughts:${state.data.parkedThoughts.map((t) => t.text).join('|')}`}</span>
      <button onClick={() => dispatch({ type: 'PARK', text: 'Keep this', now: Date.now() })}>
        {`park ${id}`}
      </button>
    </div>
  );
}

describe('AppProvider', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('renders children and persists data', async () => {
    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    expect(await screen.findByText('view:start')).toBeTruthy();
    // The first save runs in an effect just after the view commits.
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
  });

  it('keeps the owner thought when a second tab autosaves', async () => {
    const tabA = render(
      <AppProvider>
        <Thoughts id="A" />
      </AppProvider>,
    );
    await screen.findByText('park A');
    const tabB = render(
      <AppProvider>
        <Thoughts id="B" />
      </AppProvider>,
    );
    expect(await screen.findByText(/already open in another tab/)).toBeTruthy();
    expect(screen.queryByText('park B')).toBeNull();

    await userEvent.click(screen.getByText('park A'));
    vi.useFakeTimers();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    vi.useRealTimers();
    expect(loadData().parkedThoughts.map((thought) => thought.text)).toEqual(['Keep this']);

    tabA.unmount();
    await userEvent.click(screen.getByText('Try again'));
    expect(await screen.findByText('B thoughts:Keep this')).toBeTruthy();
    tabB.unmount();
  });

  it('flushes on pagehide while owned', async () => {
    render(
      <AppProvider>
        <Thoughts id="A" />
      </AppProvider>,
    );
    await userEvent.click(await screen.findByText('park A'));
    localStorage.clear();
    window.dispatchEvent(new Event('pagehide'));
    await waitFor(() =>
      expect(loadData().parkedThoughts.map((thought) => thought.text)).toEqual(['Keep this']),
    );
  });

  it('does not write stale state while a restored page re-checks ownership', async () => {
    render(
      <AppProvider>
        <Thoughts id="A" />
      </AppProvider>,
    );
    await userEvent.click(await screen.findByText('park A'));

    // While the page was frozen, another tab took over and saved.
    saveData({ ...loadData(), parkedThoughts: [] });
    await act(async () => {
      const event = new Event('pageshow') as Event & { persisted: boolean };
      event.persisted = true;
      window.dispatchEvent(event);
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(await screen.findByText('A thoughts:')).toBeTruthy();
    expect(loadData().parkedThoughts).toEqual([]);
  });
  it('starts an absence when work starts or resumes in an already hidden tab', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    function Away() {
      const { state, dispatch } = useApp();
      return (
        <div>
          <span>{`hidden:${state.away.hiddenSince !== null}`}</span>
          <button onClick={() => dispatch({ type: 'START_SESSION', task: 't', playlistId: null, now: Date.now() })}>
            begin
          </button>
          <button onClick={() => dispatch({ type: 'TOGGLE_PAUSE', now: Date.now() })}>toggle</button>
        </div>
      );
    }
    render(
      <AppProvider>
        <Away />
      </AppProvider>,
    );
    await userEvent.click(await screen.findByText('begin'));
    expect(await screen.findByText('hidden:true')).toBeTruthy();
    await userEvent.click(screen.getByText('toggle'));
    expect(await screen.findByText('hidden:false')).toBeTruthy();
    await userEvent.click(screen.getByText('toggle'));
    expect(await screen.findByText('hidden:true')).toBeTruthy();
    expect(loadData().activeSession?.hiddenSince).toEqual(expect.any(Number));
    hidden.mockRestore();
  });

});
