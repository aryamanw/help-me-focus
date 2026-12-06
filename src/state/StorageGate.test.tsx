import { StrictMode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createLockManager } from '../test/setup';
import { StorageGate } from './StorageGate';

type Callback = (lock: unknown) => unknown;
const LOCK = 'help-me-focus:writer';

function setLocks(value: unknown) {
  Object.defineProperty(navigator, 'locks', { configurable: true, value });
}

describe('StorageGate', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('grants exactly one owner among simultaneous requests', async () => {
    render(
      <>
        <StorageGate>
          <p>child one</p>
        </StorageGate>
        <StorageGate>
          <p>child two</p>
        </StorageGate>
      </>,
    );
    expect(await screen.findByText(/already open in another tab/)).toBeTruthy();
    expect(screen.getAllByText(/^child /)).toHaveLength(1);
  });

  it('releases ownership only after children have cleaned up', async () => {
    const events: string[] = [];
    const manager = createLockManager();
    const request = manager.request.bind(manager);
    setLocks({
      request: (name: string, options: { ifAvailable?: boolean }, cb: Callback) =>
        request(name, options, async (lock) => {
          const result = await cb(lock);
          events.push('released');
          return result;
        }),
    });
    function Child() {
      useEffect(() => () => void events.push('cleanup'), []);
      return <p>owned</p>;
    }
    const { unmount } = render(
      <StorageGate>
        <Child />
      </StorageGate>,
    );
    await screen.findByText('owned');
    unmount();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(events).toEqual(['cleanup', 'released']);
  });

  it('does not leak ownership under StrictMode', async () => {
    const { unmount } = render(
      <StrictMode>
        <StorageGate>
          <p>owned</p>
        </StorageGate>
      </StrictMode>,
    );
    expect(await screen.findByText('owned')).toBeTruthy();
    unmount();
    await act(async () => {});
    const second = render(
      <StorageGate>
        <p>second owned</p>
      </StorageGate>,
    );
    expect(await second.findByText('second owned')).toBeTruthy();
  });

  it('releases a lock granted after the gate was disposed', async () => {
    let grant: Callback | undefined;
    let released = false;
    setLocks({
      request: (_name: string, _options: unknown, cb: Callback) => {
        grant = cb;
        return Promise.resolve();
      },
    });
    const { unmount } = render(
      <StorageGate>
        <p>owned</p>
      </StorageGate>,
    );
    await act(async () => {});
    unmount();
    await act(async () => {
      const result = grant!({ name: LOCK });
      expect(result).toBeUndefined();
      released = true;
    });
    expect(released).toBe(true);
    expect(screen.queryByText('owned')).toBeNull();
  });

  it.each([
    ['missing', undefined],
    [
      'rejected',
      {
        request: () => Promise.reject(new Error('denied')),
      },
    ],
    [
      'throwing',
      {
        request: () => {
          throw new Error('denied');
        },
      },
    ],
  ])('shows an unavailable notice and never writes when locks are %s', async (_label, locks) => {
    setLocks(locks);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    render(
      <StorageGate>
        <p>owned</p>
      </StorageGate>,
    );
    expect(await screen.findByText(/can.t safely save/)).toBeTruthy();
    expect(screen.queryByText('owned')).toBeNull();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('reacquires ownership when a document is restored from the back/forward cache', async () => {
    render(
      <StorageGate>
        <p>owned</p>
      </StorageGate>,
    );
    await screen.findByText('owned');
    await act(async () => {
      const event = new Event('pageshow') as Event & { persisted: boolean };
      event.persisted = true;
      window.dispatchEvent(event);
    });
    expect(await screen.findByText('owned')).toBeTruthy();
  });

  it('lets a blocked tab retry once the owner is gone', async () => {
    const owner = render(
      <StorageGate>
        <p>owner</p>
      </StorageGate>,
    );
    await owner.findByText('owner');
    const blocked = render(
      <StorageGate>
        <p>blocked</p>
      </StorageGate>,
    );
    await blocked.findByText('Try again');
    owner.unmount();
    await userEvent.click(blocked.getByText('Try again'));
    expect(await blocked.findByText('blocked')).toBeTruthy();
  });
});
