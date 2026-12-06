import { createContext, useCallback, useContext, useEffect, useReducer, useRef } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { useWebMcp } from '../hooks/useWebMcp';
import { loadData, saveData } from '../lib/storage';
import type { AppData } from '../lib/types';
import { appReducer, initialState } from './appReducer';
import type { Action, AppState } from './appReducer';
import { StorageGate } from './StorageGate';
import { WriterContext } from './writerContext';

interface AppContextValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

function persist(data: AppData): void {
  const a = data.activeSession;
  saveData(a ? { ...data, activeSession: { ...a, savedAt: Date.now() } } : data);
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <StorageGate>
      <OwnedAppProvider>{children}</OwnedAppProvider>
    </StorageGate>
  );
}

// Mounted only while this tab owns the writer lock, so it may load and save.
function OwnedAppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, () =>
    initialState(loadData(), Date.now()),
  );

  useWebMcp(state, dispatch);

  const dataRef = useRef(state.data);
  dataRef.current = state.data;

  // Never write once the gate doubts ownership (e.g. after a bfcache restore).
  const writable = useContext(WriterContext);
  const save = useCallback(() => {
    if (writable.current) persist(dataRef.current);
  }, [writable]);

  useEffect(save, [state.data, save]);

  // TICK often returns the same state, so refresh the savedAt stamp separately.
  useEffect(() => {
    const id = setInterval(save, 10_000);
    window.addEventListener('pagehide', save);
    return () => {
      save(); // shutdown flush, before the gate releases the lock
      clearInterval(id);
      window.removeEventListener('pagehide', save);
    };
  }, [save]);

  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), 250);
    return () => clearInterval(id);
  }, []);

  const awayTracking = state.data.settings.awayTrackingEnabled;
  useEffect(() => {
    if (!awayTracking) return;
    const onChange = () =>
      dispatch({
        type: document.hidden ? 'TAB_HIDDEN' : 'TAB_VISIBLE',
        now: Date.now(),
      });
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [awayTracking]);

  // Work may start or resume while the tab is already hidden, with no visibilitychange to follow.
  const { view, away } = state;
  const timer = state.data.activeSession?.timer;
  const workRunning = view === 'focus' && !!timer && timer.phase === 'work' && timer.runningSince !== null;
  useEffect(() => {
    if (awayTracking && workRunning && document.hidden && away.hiddenSince === null) {
      dispatch({ type: 'TAB_HIDDEN', now: Date.now() });
    }
  }, [awayTracking, workRunning, away.hiddenSince]);

  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
