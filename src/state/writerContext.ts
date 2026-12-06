import { createContext } from 'react';

// True while this tab is known to hold the writer lock. The gate clears it as
// soon as ownership is in doubt (a persisted pageshow), before any re-render.
export const WriterContext = createContext<{ current: boolean }>({ current: true });
