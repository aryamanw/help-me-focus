import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { Action, AppState } from '../state/appReducer';
import { buildTools, getModelContext, registerTools, toolKey } from '../lib/webmcp';

/** Registers WebMCP tools for the current state; re-registers only when the tool set changes. */
export function useWebMcp(state: AppState, dispatch: Dispatch<Action>): void {
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  });

  const key = toolKey(state);
  useEffect(() => {
    const mc = getModelContext();
    if (!mc) return;
    const ctrl = new AbortController();
    registerTools(mc, buildTools(() => stateRef.current, dispatch), ctrl.signal);
    return () => ctrl.abort();
  }, [key, dispatch]);
}
