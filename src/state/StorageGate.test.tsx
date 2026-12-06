import { StrictMode, useContext, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createLockManager } from '../test/setup';
import { StorageGate } from './StorageGate';
import { WriterContext } from './writerContext';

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
    const manager = createLockManager();
    const grants: Array<() => void> = [];
    setLocks({
      request: (name: string, options: { ifAvailable?: boolean }, cb: Callback) =>
        new Promise((resolve) => {
          grants.push(() => resolve(manager.request(name, options, cb)));
        }),
    });
    const { unmount } = render(
      <StorageGate>
        <p>owned</p>
      </StorageGate>,
    );
    await act(async () => {});
    expect(grants).toHaveLength(1);
    unmount();
    await act(async () => {
      grants[0]();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.queryByText('owned')).toBeNull();
    const other = await manager.request(LOCK, { ifAvailable: true }, (lock) => lock !== null);
    expect(other).toBe(true);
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

  it('stops writing once the held lock request rejects', async () => {
    let reject!: (e: Error) => void;
    setLocks({
      request: (_n: string, _o: unknown, cb: Callback) => {
        const held = Promise.resolve(cb({ name: LOCK }));
        return new Promise((_res, rej) => {
          reject = rej;
          void held;
        });
      },
    });
    let seen: boolean | null = null;
    function Child() {
      const w = useContext(WriterContext);
      useEffect(() => () => void (seen = w.current), [w]);
      return <p>owned</p>;
    }
    render(
      <StorageGate>
        <Child />
      </StorageGate>,
    );
    await screen.findByText('owned');
    await act(async () => reject(new Error('lost')));
    expect(await screen.findByText(/can.t safely save/)).toBeTruthy();
    expect(seen).toBe(false);
  });

  it('reacquires ownership and reloads storage when restored from the back/forward cache', async () => {
    const manager = createLockManager();
    const request = vi.fn(manager.request.bind(manager));
    setLocks({ request });
    localStorage.setItem('probe', 'before');
    function Reader() {
      const [value] = useState(() => localStorage.getItem('probe'));
      return <p>{`probe:${value}`}</p>;
    }
    render(
      <StorageGate>
        <Reader />
      </StorageGate>,
    );
    await screen.findByText('probe:before');
    expect(request).toHaveBeenCalledTimes(1);

    localStorage.setItem('probe', 'from another tab');
    await act(async () => {
      const event = new Event('pageshow') as Event & { persisted: boolean };
      event.persisted = true;
      window.dispatchEvent(event);
    });
    expect(await screen.findByText('probe:from another tab')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
    // Our own old lock was fully released first: no false "busy" notice.
    expect(screen.queryByText(/already open/)).toBeNull();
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
