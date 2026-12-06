import { createContext, useContext, useEffect, useReducer } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { loadData, saveData } from '../lib/storage';
import { appReducer, initialState } from './appReducer';
import type { Action, AppState } from './appReducer';

interface AppContextValue {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, () =>
    initialState(loadData(), Date.now()),
  );

  useEffect(() => {
    saveData(state.data);
  }, [state.data]);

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

  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
