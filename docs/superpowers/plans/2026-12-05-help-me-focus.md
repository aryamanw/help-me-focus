# Help Me Focus — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A personal, laptop-only focus site (Pomodoro + vinyl turntable driven by a visible Spotify embed + parking lot + drift tracking) deployed to GitHub Pages.

**Architecture:** React SPA with no router; the current view is app state held in a reducer. Pure logic (timer, cycle, away-tracking, history aggregation, storage, playlist parsing) lives in `src/lib/` and is unit-tested. The Spotify embed is mounted once at the app root inside a persistent host element and exposed via React context. Each view only repositions the host and never remounts it.

**Tech Stack:** Vite 6, React 18, TypeScript (strict), Vitest + @testing-library/react + jsdom, plain CSS (CSS variables), GitHub Actions → GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-05-focus-site-design.md`. Read it before starting any task.

## Global Constraints

- Hosting: GitHub Pages, static only. Repo `aryamanw/help-me-focus`, URL `https://aryamanw.github.io/help-me-focus/`, Vite `base: '/help-me-focus/'`.
- Persistence: `localStorage` only, through `src/lib/storage.ts`, versioned with `schemaVersion: 1`.
- Defaults: work 25 min, short break 5 min, long break 15 min, long break after every 4 work sessions.
- The Spotify embed is **always visible** (compact, 80px tall) on the focus and break screens. Never hide it or set `display:none`, and never remount it on view change.
- No Spotify Web API / OAuth / Web Playback SDK. Only the iFrame API (`https://open.spotify.com/embed/iframe-api/v1`) and oEmbed (`https://open.spotify.com/oembed?url=…`, CORS `*` verified).
- Desktop/laptop only; no mobile layout.
- Tab-away under 5000 ms isn't counted. Away time accrues only while the timer is running.
- Tone: soft, never nagging. No modal alarms, no guilt copy.
- No chart library, no router library, no state library.

## Review Focus

1. **Tab backgrounded for the whole session.** Browsers throttle timers, so on return the phase must be complete and the time correct. *Test in Task 3.*
2. **Corrupted, missing, or throwing localStorage** (private mode, bad JSON, old schema) → the app loads with defaults and doesn't crash. *Test in Task 2.*
3. **Importing a malformed or wrong-shape JSON file** → rejected with a message, existing data untouched. *Test in Task 2.*
4. **Typing in a text input while shortcuts are active.** Typing "n" or a space in the task box or parking lot mustn't trigger park or pause. *Test in Task 8.*
5. **Page reload mid-session** → the session is restored, paused, with time remaining intact. Spec is silent; Claude's call, stored under the `activeSession` key. *Test in Tasks 2 and 6.*

---

### Task 1: Scaffold, tooling, deploy workflow

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/test/setup.ts`, `src/App.test.tsx`, `.gitignore`, `.github/workflows/deploy.yml`

**Interfaces:**
- Produces: `npm test` (vitest run), `npm run build`, `npm run dev`. CSS tokens in `tokens.css`: `--bg:#14110f; --fg:#efe6da; --accent-1:#c2410c; --accent-2:#f59e0b; --muted:#a8a29e`; font stacks `--serif: Georgia, serif; --mono: ui-monospace, monospace`.

- [ ] **Step 1:** `git init` in the project root. Scaffold with `npm create vite@latest . -- --template react-ts`, then install `vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom` as dev deps. Set `base: '/help-me-focus/'` and `test: { environment: 'jsdom', setupFiles: './src/test/setup.ts' }` in `vite.config.ts`. `.gitignore` must include `node_modules`, `dist`, `.superpowers/`.
- [ ] **Step 2: Write failing test** `src/App.test.tsx`: `it('renders the start card prompt')` → `expect(screen.getByText('What are you doing right now?')).toBeInTheDocument()`.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL (text not found).
- [ ] **Step 4:** Make `App` render a placeholder `<h1>What are you doing right now?</h1>`. Import `tokens.css` in `main.tsx`.
- [ ] **Step 5:** `npm test` → PASS. `npm run build` → succeeds.
- [ ] **Step 6:** Write `.github/workflows/deploy.yml`. Trigger on push to `main`. Jobs: checkout, setup-node 20 with npm cache, `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact@v3` (path `dist`), `actions/deploy-pages@v4`. Permissions: `pages: write`, `id-token: write`, `contents: read`.
- [ ] **Step 7:** Commit `chore: scaffold vite react app with pages deploy` (include the spec and this plan).

### Task 2: Types and storage

**Files:**
- Create: `src/lib/types.ts`, `src/lib/storage.ts`, `src/lib/storage.test.ts`

**Interfaces:**
- Produces (`types.ts`):

```ts
export type Reflection = 'stayed' | 'drifted-bit' | 'drifted-lot';
export interface Settings { workMin: number; shortBreakMin: number; longBreakMin: number; longBreakEvery: number; checkInEnabled: boolean; awayTrackingEnabled: boolean; previewHintSeen: boolean; }
export interface Playlist { id: string; spotifyUrl: string; uri: string; title: string; coverUrl: string | null; }
export interface ParkedThought { id: string; text: string; createdAt: number; sessionId: string; done: boolean; }
export interface SessionRecord { id: string; task: string; startedAt: number; endedAt: number; plannedMinutes: number; focusedMs: number; completed: boolean; reflection: Reflection | null; awayMs: number; awayCount: number; playlistId: string | null; }
export interface ActiveSession { task: string; playlistId: string | null; cycleIndex: number; timer: TimerState; sessionId: string; awayMs: number; awayCount: number; startedAt: number; }
export interface AppData { schemaVersion: 1; settings: Settings; playlists: Playlist[]; parkedThoughts: ParkedThought[]; sessions: SessionRecord[]; activeSession: ActiveSession | null; }
```

(`TimerState` is imported from Task 3's `timer.ts`. Define `types.ts` and `timer.ts` types together if needed to avoid a cycle. Put `TimerState` in `types.ts`, and the timer functions in Task 3.)

- Produces (`storage.ts`): `DEFAULT_SETTINGS: Settings`; `loadData(): AppData`; `saveData(d: AppData): void`; `exportData(d: AppData): string` (pretty JSON); `importData(json: string): { ok: true; data: AppData } | { ok: false; error: string }`.

- [ ] **Step 1: Write failing tests** in `storage.test.ts`:
  - `loadData returns defaults when storage empty` → `settings` equals `{workMin:25, shortBreakMin:5, longBreakMin:15, longBreakEvery:4, checkInEnabled:true, awayTrackingEnabled:true, previewHintSeen:false}`, with empty arrays and `activeSession === null`.
  - `round-trips through save/load`.
  - `returns defaults when stored JSON is corrupt` (set `localStorage['help-me-focus']='{nope'`).
  - `returns defaults when localStorage.getItem throws` (spy throws). `saveData` doesn't throw when `setItem` throws.
  - `fills missing fields of partial stored data with defaults` (e.g. stored without `settings.checkInEnabled`).
  - `importData rejects non-JSON` → `ok:false`. `importData rejects wrong shape` (`'{"foo":1}'`) → `ok:false`. `importData accepts exportData output` → `ok:true`, deep-equal.
  - `preserves activeSession across save/load`.
- [ ] **Step 2:** `npx vitest run src/lib/storage.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Use a single localStorage key `help-me-focus`, wrap every access in try/catch, and shallow-merge stored data over defaults (deep-merge `settings`). Validate shape on import: `schemaVersion===1` and the arrays are arrays.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: versioned localStorage storage with import/export`.

### Task 3: Timer and cycle engine (pure)

**Files:**
- Create: `src/lib/timer.ts`, `src/lib/timer.test.ts`

**Interfaces:**
- Produces:

```ts
export type Phase = 'work' | 'shortBreak' | 'longBreak';
export interface TimerState { phase: Phase; durationMs: number; runningSince: number | null; accumulatedMs: number; } // in types.ts
export function startTimer(phase: Phase, durationMs: number, now: number): TimerState;
export function pauseTimer(t: TimerState, now: number): TimerState;
export function resumeTimer(t: TimerState, now: number): TimerState;
export function elapsedMs(t: TimerState, now: number): number;   // excludes paused time
export function remainingMs(t: TimerState, now: number): number; // clamped >= 0
export function isComplete(t: TimerState, now: number): boolean;
export function isRunning(t: TimerState): boolean;
export function nextBreak(cycleIndex: number, s: Settings): { phase: 'shortBreak' | 'longBreak'; durationMs: number }; // cycleIndex 1-based; 4th → long
export function nextCycleIndex(cycleIndex: number, s: Settings): number; // 4 → 1, else +1
export function formatMs(ms: number): string; // "14:32", ceil to whole seconds
```

- [ ] **Step 1: Write failing tests:**
  - `elapsed excludes paused time`: start at 0 (25 min), pause at 60_000, resume at 120_000, `elapsedMs(t,180_000) === 120_000`.
  - `completes after backgrounded tab`: start at 0, `isComplete(t, 25*60_000 + 1) === true`, `remainingMs === 0` (no ticks in between, so the timer is timestamp-based).
  - `nextBreak`: cycle 1–3 → `shortBreak` 300_000. Cycle 4 → `longBreak` 900_000.
  - `nextCycleIndex(4) === 1`, `nextCycleIndex(2) === 3`.
  - `formatMs(872_000) === '14:32'`, `formatMs(0) === '0:00'`, `formatMs(1) === '0:01'`.
  - `pause when already paused is a no-op`. `resume when running is a no-op`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement as pure functions.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: timestamp-based pomodoro timer engine`.

### Task 4: Away tracker

**Files:**
- Create: `src/lib/away.ts`, `src/lib/away.test.ts`

**Interfaces:**
- Produces:

```ts
export interface AwayState { hiddenSince: number | null; awayMs: number; awayCount: number; lastAwayMs: number | null; }
export const AWAY_THRESHOLD_MS = 5000;
export function initialAway(awayMs?: number, awayCount?: number): AwayState;
export function onHidden(a: AwayState, now: number, timerRunning: boolean): AwayState; // ignored if !timerRunning
export function onVisible(a: AwayState, now: number): AwayState; // adds if >= threshold, sets lastAwayMs, else lastAwayMs=null
```

- [ ] **Step 1: Write failing tests:** `ignores 4999ms absence`. `counts 5000ms absence` (awayCount 1, awayMs 5000, lastAwayMs 5000). `ignores hide while timer paused`. `accumulates two absences`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: tab-away tracking with 5s threshold`.

### Task 5: Playlist parsing and oEmbed

**Files:**
- Create: `src/lib/playlist.ts`, `src/lib/playlist.test.ts`

**Interfaces:**
- Produces:

```ts
export function parseSpotifyUrl(input: string): { kind: 'playlist' | 'album'; id: string; uri: string } | null;
export async function resolvePlaylist(input: string, fetchFn?: typeof fetch): Promise<{ ok: true; playlist: Playlist } | { ok: false; error: string }>;
export const INVALID_LINK_MSG = "That doesn't look like a Spotify playlist or album link.";
```

- [ ] **Step 1: Write failing tests:**
  - parses `https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn?si=abc` → `{kind:'playlist', id:'37i9dQZF1DWWQRwui0ExPn', uri:'spotify:playlist:37i9dQZF1DWWQRwui0ExPn'}`.
  - parses album URLs, `open.spotify.com/intl-de/playlist/…` URLs, and a raw `spotify:playlist:…` URI.
  - rejects track URLs, non-Spotify URLs, and empty strings → `null`.
  - `resolvePlaylist` with mocked fetch returning `{title:'Lofi', thumbnail_url:'https://i.scdn.co/x'}` → `ok:true`, title `'Lofi'`, coverUrl set.
  - `resolvePlaylist` when fetch rejects → `ok:true`, `title` = the input URL, `coverUrl: null`.
  - `resolvePlaylist('https://example.com')` → `ok:false`, `error === INVALID_LINK_MSG`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Fetch `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`. `id` = `crypto.randomUUID()`. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: spotify link parsing and oembed lookup`.

### Task 6: App reducer and session lifecycle

**Files:**
- Create: `src/state/appReducer.ts`, `src/state/appReducer.test.ts`, `src/state/AppContext.tsx`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:

```ts
export type View = 'start' | 'focus' | 'reflection' | 'break' | 'history' | 'settings';
export interface AppState { data: AppData; view: View; confirmingEnd: boolean; pendingSession: SessionRecord | null; away: AwayState; }
export type Action =
 | { type: 'START_SESSION'; task: string; playlistId: string | null; now: number }
 | { type: 'CONTINUE'; now: number }                 // from break: same task, next cycle
 | { type: 'SWITCH_TASK' }                           // from break → start
 | { type: 'TOGGLE_PAUSE'; now: number }
 | { type: 'REQUEST_END' } | { type: 'CANCEL_END' }
 | { type: 'CONFIRM_END'; now: number }               // early end → reflection, completed:false
 | { type: 'TICK'; now: number }                     // work complete → reflection; break complete → stays on break, timer stopped at 0
 | { type: 'REFLECT'; reflection: Reflection | null; now: number } // saves session → break
 | { type: 'SKIP_BREAK'; now: number }               // = CONTINUE
 | { type: 'PARK'; text: string; now: number } | { type: 'TOGGLE_THOUGHT'; id: string }
 | { type: 'TAB_HIDDEN'; now: number } | { type: 'TAB_VISIBLE'; now: number }
 | { type: 'ADD_PLAYLIST'; playlist: Playlist } | { type: 'REMOVE_PLAYLIST'; id: string }
 | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> } | { type: 'IMPORT'; data: AppData }
 | { type: 'NAVIGATE'; view: 'start' | 'history' | 'settings' };
export function appReducer(s: AppState, a: Action): AppState;
export function initialState(data: AppData, now: number): AppState; // restores activeSession → view 'focus' (or 'break'), timer PAUSED
export const AppProvider: React.FC<{children: React.ReactNode}>; export function useApp(): { state: AppState; dispatch: React.Dispatch<Action> };
```

`AppProvider` saves `state.data` via `saveData` on every change, runs a 250 ms interval dispatching `TICK`, and wires `visibilitychange` to `TAB_HIDDEN`/`TAB_VISIBLE` when `awayTrackingEnabled` is on.

- [ ] **Step 1: Write failing tests** (all with explicit `now`):
  - `START_SESSION` → view `focus`, `activeSession.cycleIndex===1`, timer `work` 25 min running.
  - `TICK` past 25 min → view `reflection`, `pendingSession.completed===true`, `focusedMs===1_500_000`.
  - `REFLECT('stayed')` → session appended to `data.sessions` with `reflection:'stayed'`, view `break`, timer `shortBreak` 5 min.
  - Session 4 → break is `longBreak` 15 min. `CONTINUE` afterwards → `cycleIndex===1`.
  - `CONTINUE` from break keeps `task` and increments `cycleIndex`.
  - `REQUEST_END` sets `confirmingEnd`. `CANCEL_END` clears it. `CONFIRM_END` at 10 min → view `reflection`, `completed:false`, `focusedMs===600_000`.
  - `REFLECT(null)` (skipped) saves `reflection:null`.
  - `PARK` adds a thought linked to the current `sessionId`, `done:false`.
  - `TAB_HIDDEN`/`TAB_VISIBLE` 6 s apart while running → `activeSession.awayMs===6000` (carried into the saved session).
  - **Review Focus 5:** `initialState` with a stored running `activeSession` → view `focus`, timer paused, `remainingMs` equals the remainder at save time.
  - Break timer finishing doesn't auto-start work: `TICK` past the break → still view `break`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement reducer (pure, `crypto.randomUUID()` for ids passed through actions or generated in the reducer; acceptable). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: app reducer with session lifecycle`.

### Task 7: Spotify embed host (persistent, visible)

**Files:**
- Create: `src/spotify/SpotifyProvider.tsx`, `src/spotify/iframeApi.ts`, `src/spotify/SpotifyProvider.test.tsx`

**Interfaces:**
- Produces:

```ts
// iframeApi.ts — loads https://open.spotify.com/embed/iframe-api/v1 once; resolves window.onSpotifyIframeApiReady's IFrameAPI
export function loadIframeApi(): Promise<SpotifyIFrameAPI>;
// SpotifyProvider.tsx
export interface SpotifyCtx { isPlaying: boolean; isPreview: boolean /* playback_update duration <= 31_000 */; ready: boolean; failed: boolean; load(uri: string): void; play(): void; togglePlay(): void; pause(): void; setSlot(el: HTMLElement | null): void; }
export const SpotifyProvider: React.FC<{children: React.ReactNode}>; export function useSpotify(): SpotifyCtx;
```

Mechanism: the provider renders one fixed-position host `<div>` (outside the view tree) containing the controller element. `createController(el, { uri, width: '100%', height: 80 }, cb)`. Views render an empty "slot" div and call `setSlot(ref)`. The provider positions the host over the slot's `getBoundingClientRect()` (update on resize and on slot change). With no slot (start/history/settings), the host is positioned in a small fixed corner spot, still visible. `isPlaying = !e.data.isPaused` from `playback_update`. `failed=true` if the API doesn't load within 10 s. Focus recovery: on `window` `blur` where `document.activeElement` is the embed iframe, call `window.focus()` after 1500 ms (best effort) so keyboard shortcuts work again.

- [ ] **Step 1: Write failing tests** with a mocked `loadIframeApi` (fake controller exposing `addListener`, `loadUri`, `play`, `togglePlay`, `pause`):
  - `playback_update {isPaused:false}` → `isPlaying===true`.
  - Changing slot doesn't call `createController` again (called exactly once).
  - `load(uri)` calls `controller.loadUri(uri)`.
  - The host element never has `display: none` or `visibility: hidden`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: persistent visible spotify embed host`.

### Task 8: Keyboard shortcuts hook

**Files:**
- Create: `src/hooks/useShortcuts.ts`, `src/hooks/useShortcuts.test.tsx`

**Interfaces:**
- Produces: `useShortcuts(map: Partial<Record<'n' | ' ' | 'Escape' | 'Enter', () => void>>, enabled: boolean): void`. Listens on `window` `keydown`, case-insensitive for `n`. It's ignored when `event.target` is an `input`, `textarea`, or `contenteditable` (except `Escape`, which blurs the input). It calls `preventDefault` for Space.

- [ ] **Step 1: Write failing tests:** `fires n handler on N key`. **Review Focus 4:** `does not fire n or space while typing in an input`. `does nothing when disabled`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: keyboard shortcuts that respect text inputs`.

### Task 9: Turntable component

**Files:**
- Create: `src/components/Turntable.tsx`, `src/components/Turntable.css`, `src/components/Turntable.test.tsx`

**Interfaces:**
- Produces: `<Turntable spinning: boolean; coverUrl: string | null; label: string; size?: number />`. The record has class `record` and gets `record--spinning` when spinning (CSS `animation: spin 1.8s linear infinite`, paused via `animation-play-state` so it stops in place). The tonearm has class `tonearm` and gets `tonearm--down` when spinning (rotate transition ~600 ms). Without `coverUrl`, the label is the `--accent-1`→`--accent-2` gradient with the `label` text. Record grooves use a `repeating-radial-gradient` as in the mockup.

- [ ] **Step 1: Write failing tests:** `adds spinning classes when spinning`. `shows label text when no cover`. `renders cover image when coverUrl given`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Respect `prefers-reduced-motion` (no spin, tonearm still moves). **Step 4:** PASS. **Step 5:** Commit `feat: turntable with spinning record and tonearm`.

### Task 10: Start card, focus screen, and parking lot

**Files:**
- Create: `src/views/StartView.tsx`, `src/views/FocusView.tsx`, `src/components/ParkInput.tsx`, `src/components/SoftNote.tsx`, `src/views/views.css`, `src/views/StartView.test.tsx`, `src/views/FocusView.test.tsx`
- Modify: `src/App.tsx` (wrap in `SpotifyProvider` and `AppProvider`, switch on `state.view`), `src/App.test.tsx`

**Interfaces:**
- Consumes: `useApp`, `useSpotify`, `useShortcuts`, `Turntable`, `resolvePlaylist`, `formatMs`/`remainingMs`.
- Produces: `<SoftNote text: string; durationMs?: number />`, which fades in and auto-hides after `durationMs` (default 4000), with no buttons.

StartView: heading "What are you doing right now?", task input (autofocused; Start disabled when empty/whitespace), playlist `<select>` of saved playlists plus "No music", a paste box "Paste a Spotify playlist or album link" with Add (shows `INVALID_LINK_MSG` inline), a Start button, a collapsible "Parked thoughts (N)" list of not-done thoughts with checkboxes, and footer links to History and Settings. Start dispatches `START_SESSION`, then `spotify.load(uri)` + `spotify.play()` within the click handler.

FocusView (layout B from the spec): left column has the big mono countdown, italic task, and "session N of 4 · break at HH:MM" (`HH:MM` = local time of now + remaining; while paused, show "paused" instead). Right column has the Turntable (`spinning = spotify.isPlaying`) and the Spotify slot under it. Bottom has the hint row `[N] park a thought   [Space] pause   [Esc] end` plus small buttons with the same actions. Esc → `REQUEST_END` → inline "End session? Enter / Esc" (Enter confirms, Esc cancels). Space → `TOGGLE_PAUSE` + `spotify.pause()` when pausing / `spotify.play()` when resuming. At half the work duration (once per session, if `checkInEnabled`) → `<SoftNote text="Still on it?" />`. On `TAB_VISIBLE` with `lastAwayMs` → `<SoftNote text="You were away N min" />` (round up; "under a minute" if < 60 s). Document title shows the countdown while focusing. The first time `spotify.isPreview` is true and `!settings.previewHintSeen`, show `<SoftNote text="Log into Spotify in this browser for full tracks." />` and dispatch `UPDATE_SETTINGS {previewHintSeen:true}`.

- [ ] **Step 1: Write failing tests:**
  - StartView: `Start disabled until task entered`. `Start dispatches START_SESSION and shows focus view` (render App, type task, click Start → countdown `25:00` visible). `invalid link shows message`.
  - FocusView: `pressing N opens park input, Enter saves thought and closes it`. `Esc shows end confirmation; Enter ends to reflection`. `Space toggles paused label`. `turntable spins when spotify isPlaying` (mock `useSpotify`).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** `npm run dev`. Manually check: paste a real playlist, start, the record spins with music, the embed is visible under the turntable.
- [ ] **Step 6:** Commit `feat: start card and focus screen`.

### Task 11: Reflection and break screens

**Files:**
- Create: `src/views/ReflectionView.tsx`, `src/views/BreakView.tsx`, `src/views/BreakView.test.tsx`
- Modify: `src/App.tsx`

ReflectionView: "How did that go?" with three buttons, *Stayed with it* / *Drifted a bit* / *Drifted a lot* (→ `REFLECT`), and a small "skip" link (→ `REFLECT null`). Play a soft chime when the work phase completes (WebAudio, short sine, low volume; no repeat).

BreakView (the screensaver): dark ambient background with a slow drifting radial gradient (60 s CSS animation, disabled under reduced motion). It shows a centered break countdown, the Turntable (larger) with the Spotify slot under it, and the list of thoughts parked during this session with checkboxes (`TOGGLE_THOUGHT`) and a note "Unchecked thoughts stay on your start card." Buttons: "Continue: {task}" (primary; `CONTINUE`), "switch task" link (`SWITCH_TASK`), and "start now" while the break is running (`SKIP_BREAK`). When the break hits 0 the countdown shows "Break's over" and nothing auto-starts.

- [ ] **Step 1: Write failing tests:** `shows only this session's parked thoughts`. `Continue starts work with same task and next session number` ("session 2 of 4"). `switch task returns to start view`. `break end shows "Break's over" and stays`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: reflection and ambient break screen`.

### Task 12: History

**Files:**
- Create: `src/lib/history.ts`, `src/lib/history.test.ts`, `src/views/HistoryView.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces:

```ts
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'; // 5–12, 12–17, 17–22, 22–5 (local hour of startedAt)
export interface HistorySummary {
  totalSessions: number; focusedMs: number; completionRate: number; // 0..1
  reflections: Record<Reflection | 'skipped', number>;
  avgAwayMs: number;
  driftByDayPart: Record<DayPart, { sessions: number; driftRate: number }>;   // driftRate = share of rated sessions not 'stayed'
  driftByLength: { plannedMinutes: number; sessions: number; driftRate: number }[]; // sorted asc
}
export function summarize(sessions: SessionRecord[], now: number, days?: number /* default 30 */): HistorySummary;
```

- [ ] **Step 1: Write failing tests:** `excludes sessions older than 30 days`. `completionRate counts completed/total`. `driftRate ignores skipped reflections`. `hour 4 is night, hour 5 is morning`. `empty input gives zeros without NaN`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement `summarize`. Build HistoryView: stat tiles plus horizontal CSS bars (width = rate %) for day parts and lengths, and an empty state "No sessions yet. Your patterns will show up here." **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: 30-day drift history`.

### Task 13: Settings and export/import

**Files:**
- Create: `src/views/SettingsView.tsx`, `src/views/SettingsView.test.tsx`
- Modify: `src/App.tsx`

Fields: work / short / long minutes (number inputs, 1–120, invalid values ignored), long-break interval (2–8), check-in toggle, tab-away toggle. A saved playlists list with remove buttons. "Export data" downloads `help-me-focus-YYYY-MM-DD.json` from `exportData`. "Import data" is a file input: `importData`, then on success a `confirm()` "Replace all current data?" → `IMPORT`; on failure, an inline error, with data untouched.

- [ ] **Step 1: Write failing tests:** `changing work minutes updates settings`. `out-of-range value is ignored`. **Review Focus 3:** `importing malformed file shows error and keeps data`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat: settings with export and import`.

### Task 14: Polish pass and deploy

**Files:**
- Modify: as needed for visual polish (`*.css`)

- [ ] **Step 1:** Run `npm test` and `npm run build`. Both must pass.
- [ ] **Step 2:** Do a visual pass with `npm run dev` against the mockup: warm dark palette, layout B proportions, embed visible on focus and break screens.
- [ ] **Step 3: Ask the user before this outward-facing step.** Run `gh repo create aryamanw/help-me-focus --public --source . --push`, then `gh api -X POST repos/aryamanw/help-me-focus/pages -f build_type=workflow`.
- [ ] **Step 4:** Watch the run: `gh run watch` → success. Open `https://aryamanw.github.io/help-me-focus/` and confirm it loads, assets resolve under `/help-me-focus/`, and a playlist plays.
- [ ] **Step 5:** Commit any polish changes and push.
