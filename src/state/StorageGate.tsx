import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { WriterContext } from './writerContext';

const LOCK_NAME = 'help-me-focus:writer';

type Status = 'checking' | 'owned' | 'busy' | 'unavailable';

/**
 * Lets exactly one tab own the saved data. The lock is held for as long as the
 * children are mounted; a second tab shows a notice instead of competing.
 */
export function StorageGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [attempt, setAttempt] = useState(0);
  const writable = useRef(false);
  // Settles when the previous attempt's lock (if any) has really been released.
  const previous = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let disposed = false;
    let release: (() => void) | null = null;
    const unavailable = () => {
      if (!disposed) setStatus('unavailable');
    };

    // Deferred so a StrictMode throwaway mount never asks for the lock, and
    // until our own previous lock is gone so we never block ourselves.
    previous.current.then(() => {
      if (disposed) return;
      if (!navigator.locks?.request) return unavailable();
      try {
        const request = navigator.locks
          .request(LOCK_NAME, { mode: 'exclusive', ifAvailable: true }, (lock) => {
            if (!lock) {
              if (!disposed) setStatus('busy');
              return;
            }
            // Granted after disposal: returning at once releases it again.
            if (disposed) return;
            return new Promise<void>((resolve) => {
              release = resolve;
              writable.current = true;
              setStatus('owned');
            });
          })
          .catch(() => {
            writable.current = false;
            unavailable();
          });
        previous.current = request.catch(() => {});
      } catch {
        unavailable();
      }
    });

    return () => {
      disposed = true;
      // Release after React has finished cleaning up the owned children.
      queueMicrotask(() => release?.());
    };
  }, [attempt]);

  // A restored page may have lost the lock while frozen: reacquire it first.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      writable.current = false;
      setStatus('checking');
      setAttempt((n) => n + 1);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const retry = () => {
    setStatus('checking');
    setAttempt((n) => n + 1);
  };

  if (status === 'owned') {
    return <WriterContext.Provider value={writable}>{children}</WriterContext.Provider>;
  }
  if (status === 'checking') return null;
  return (
    <main className="gate">
      <p>
        {status === 'busy'
          ? 'This app is already open in another tab. Close that tab, then try again.'
          : 'This browser can’t coordinate tabs, so Help Me Focus can’t safely save your data here. Try again.'}
      </p>
      <button onClick={retry}>Try again</button>
    </main>
  );
}
