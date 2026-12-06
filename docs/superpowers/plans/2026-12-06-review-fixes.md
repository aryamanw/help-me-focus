# Code Review Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. This plan does not authorize implementation or choose a multi-agent execution method.

**Goal:** Fix all seven reproduced review findings without losing existing data or changing the core focus workflow.

**Architecture:** Gate the existing AppProvider behind exclusive tab ownership, validate data at the storage boundary, and persist ended sessions before reflection. Keep the reducer and timer helpers responsible for recovery and time calculations; keep Spotify fixes in its provider and FocusView.

**Tech Stack:** Existing React, TypeScript, Vite, Vitest/jsdom, React Testing Library, localStorage; browser Web Locks for ownership. Node.js 22.

**Spec:** `docs/superpowers/specs/2026-12-06-review-fixes-design.md` (proposed decisions for review).

## Global Constraints

- Keep the storage key `help-me-focus`, schema version `1`, and Vite base `/help-me-focus/`.
- Use Node.js 22. Add no production dependencies for these fixes.
- Accept existing valid exports and stored data; retain settings normalization.
- Keep empty tasks valid, Spotify optional, the embed host persistent, and WebMCP starts free of autoplay.
- Preserve the existing GSAP, RollingClock, and Turntable work. Stage only files belonging to each fix during later implementation.
- Tests use fake time and mocked Spotify/fetch; no live network calls. Clear storage and restore browser API mocks between tests.
- Implement Tasks 1–5 sequentially because they share persistence/state files. Tasks 6–7 can be reviewed independently after those contracts settle.

## File Responsibilities

| Files | Responsibility |
| --- | --- |
| New `src/state/StorageGate.tsx` and `.test.tsx` | Acquire/release tab ownership; loading, busy, unavailable, and retry states. |
| `src/state/AppContext.tsx`, `.test.tsx`; `src/test/setup.ts` | Mount owned state only after acquisition; persistence lifecycle; deterministic lock test double. |
| `src/lib/storage.ts`, `.test.ts`; `src/lib/types.ts` | Record guards, safe imports/loads, backward-compatible absence metadata. |
| `src/state/appReducer.ts`, `.test.ts` | Immediate record persistence, reflection recovery, completion cutoff, synchronized away totals. |
| `src/lib/timer.ts`, `.test.ts`; `src/lib/away.ts`, `.test.ts` | Pure deadline and absence calculations. |
| `src/views/SettingsView.test.tsx`, `ReflectionView.test.tsx`, `FocusView.test.tsx`; `src/hooks/useWebMcp.test.tsx`, `src/lib/webmcp.test.ts` | User/tool integration regressions. |
| `src/views/FocusView.tsx` | Respect the active session's music choice on resume; retain RollingClock changes. |
| `src/spotify/SpotifyProvider.tsx`, `.test.tsx`; `src/spotify/iframeApi.ts`; new `src/spotify/iframeApi.test.ts` | Recover from failed startup, bound script loading, ignore obsolete attempts. |
| `src/views/views.css` | Minimal layout for StorageGate notices, using existing tokens. |

## Review Focus

1. Simultaneous ownership requests, StrictMode cleanup, and a grant arriving after unmount cannot leave two writers or a leaked lock (Task 1).
2. Null records, wrong field types, non-finite/out-of-range dates, and valid legacy exports cannot crash History or WebMCP (Task 2).
3. Reload before reflection and repeated reflection/reload cannot lose or duplicate an ended record (Task 3).
4. TAB_VISIBLE before TICK after sleep, paused timers, and repeated restore cannot inflate or erase away totals (Tasks 4–5).
5. No music after failed/queued startup and a late obsolete callback cannot cause playback or duplicate controllers (Tasks 6–7).

## Before Execution

- [ ] Record `git status --short`; identify the existing animation work, current local changes, and untracked AGENTS.md. Use an isolated execution workspace when appropriate; never discard or silently stage those changes.
- [ ] Read the spec and current affected files again. The audit's 158-test result predates the WebMCP/animation changes; establish a fresh baseline with `npm test`, `npm run lint`, and `npm run build`.
- [ ] Export existing browser data before manual persistence checks; use a clean browser profile for deliberately malformed imports.

---

### Task 1: Prevent conflicting tab writes — finding 1

**Files:** Create `src/state/StorageGate.tsx`, `src/state/StorageGate.test.tsx`; modify `src/state/AppContext.tsx`, `src/state/AppContext.test.tsx`, `src/test/setup.ts`, `src/hooks/useWebMcp.test.tsx`, and `src/views/views.css`.

**Interfaces:** Produce `StorageGate({ children }: { children: ReactNode })`. Keep the public `AppProvider({ children })` and `useApp()` interfaces unchanged; move their current owned logic into an internal provider mounted by the gate. Consume `loadData()` only after lock acquisition.

- [ ] **Step 1 — Add regression tests.** Render two providers sharing one mock lock manager and park the literal thought `Keep this`. Only the owner may mount children/register tools/save; parking a thought in it must survive 10,000 ms of timers. Close it, retry the second, and assert the second loads that thought. Assert simultaneous requests grant one owner; pagehide flushes while owned; shutdown releases only after cleanup; StrictMode and late callbacks do not leak ownership. Missing/rejected lock access must never call `saveData`.

  ```ts
  // it('keeps the owner thought when a second tab autosaves')
  expect(loadData().parkedThoughts.map((thought) => thought.text)).toEqual(['Keep this'])
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/state/AppContext.test.tsx src/state/StorageGate.test.tsx src/hooks/useWebMcp.test.tsx`. Expected: the current unguarded providers overwrite data or allow two owners.
- [ ] **Step 3 — Implement ownership.** Acquire `help-me-focus:writer` with `{ mode: 'exclusive', ifAvailable: true }` and keep the callback's promise pending while owned. Use a disposed-attempt guard, not an AbortSignal combined with ifAvailable. Render the spec's busy/unavailable notice and Try again control without mounting the owned provider. Reload storage for every successful acquisition. Preserve safe pagehide/shutdown behavior; a restored document must reacquire ownership before resuming saves.
- [ ] **Step 4 — Verify.** Re-run Step 2, then `npm test` to catch timing assumptions in existing App tests. Expected: all pass, and blocked tabs expose no mutation tools.
- [ ] **Step 5 — Commit the scoped change:** `fix: prevent competing tabs from overwriting focus data`.

### Task 2: Validate imported and stored records — finding 2

**Files:** Modify `src/lib/storage.ts`, `src/lib/storage.test.ts`, `src/views/SettingsView.test.tsx`, and `src/lib/webmcp.test.ts`.

**Interfaces:** Preserve `loadData(): AppData`, `saveData(data: AppData): void`, and `importData(json: string): { ok: true; data: AppData } | { ok: false; error: string }`. Keep record guards private and shared between strict import and tolerant load.

- [ ] **Step 1 — Add regression tests.** Reject imports with `sessions: [null]`, invalid playlists/thoughts, invalid reflection/phase values, and unrepresentable dates. The Settings import must show an error without confirmation, dispatch, or replacement. Loading a mix of valid/malformed records must retain valid ones. Round-trip an existing schema-1 export with missing newer settings; allow `task: ''` and legacy active sessions without savedAt. Confirm accepted records can be rendered and returned through `get-recent-sessions` without throwing.

  ```ts
  // it('rejects a null session before replacing current data')
  expect(importData(JSON.stringify({ schemaVersion: 1, playlists: [], parkedThoughts: [], sessions: [null] })).ok).toBe(false)
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/lib/storage.test.ts src/views/SettingsView.test.tsx src/lib/webmcp.test.ts`. Expected: malformed collection entries are currently accepted.
- [ ] **Step 3 — Implement guards.** Check the fields specified by the design; require `Number.isFinite` and representable dates where appropriate. Reject invalid imports as a whole. Filter invalid already-stored entries without discarding valid siblings. Validate active-session fields beyond its timer. Normalize known fields without copying arbitrary properties; retain the current settings defaults/clamps.
- [ ] **Step 4 — Verify.** Re-run Step 2 plus `npm test -- src/state`. Expected: valid legacy fixtures and new failure cases pass; invalid imports leave storage unchanged.
- [ ] **Step 5 — Commit:** `fix: reject malformed focus data before import`.

### Task 3: Persist ended sessions before reflection — finding 3

**Files:** Modify `src/state/appReducer.ts`, `src/state/appReducer.test.ts`, `src/state/AppContext.test.tsx`, `src/views/ReflectionView.test.tsx`, and `src/lib/webmcp.test.ts`.

**Interfaces:** Retain `AppState.pendingSession`, `SessionRecord`, `REFLECT`, and `initialState(data: AppData, now: number): AppState`. A pending reflection now points to an already-persisted record in `data.sessions`.

- [ ] **Step 1 — Add regression tests.** Start at T0, end at T0 + 300,000 ms, persist/reload, and assert `view === 'reflection'`, `completed === false`, `focusedMs === 300000`, and exactly one history record with the original endedAt. Repeat for natural completion. Rate or skip reflection after reload; assert one updated record and a break. Repeated REFLECT/TICK/reload must not append duplicates. WebMCP recent sessions must include the ended session once before reflection.

  ```ts
  // it('restores the ended session before reflection exactly once')
  expect(restored.view).toBe('reflection')
  expect(restored.data.sessions).toHaveLength(1)
  expect(restored.pendingSession).toMatchObject({ completed: false, focusedMs: 300_000 })
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/state src/views/ReflectionView.test.tsx src/lib/webmcp.test.ts`. Expected: reload currently restores Focus and history is empty until reflection.
- [ ] **Step 3 — Implement the record lifecycle.** In `finishWork(s: AppState, now: number, completed: boolean)`, save the record by ID immediately and synchronize active-session totals. Make REFLECT update that ID rather than append. In initialState, restore Reflection from the matching stored record for an active work session. Preserve cycle and completion information.
- [ ] **Step 4 — Verify.** Re-run Step 2. Expected: records survive reload exactly once, and normal reflection/break flow passes.
- [ ] **Step 5 — Commit:** `fix: persist ended sessions before reflection`.

### Task 4: Bound natural completion and away time — finding 5

**Files:** Modify `src/lib/timer.ts`, `src/lib/timer.test.ts`, `src/state/appReducer.ts`, `src/state/appReducer.test.ts`, and `src/views/ReflectionView.test.tsx`.

**Interfaces:** Produce `completionAt(timer: TimerState): number | null`: null for a paused timer; otherwise `runningSince + Math.max(0, durationMs - accumulatedMs)`. Consume it when reconciling natural completion and visibility.

- [ ] **Step 1 — Add regression tests.** For a 25-minute work session hidden at minute one, process the next event at minute 120: assert `focusedMs === 1500000`, `awayMs === 1440000`, and `endedAt === T0 + 1500000`. Test both TICK→TAB_VISIBLE and TAB_VISIBLE→TICK. Repeat with a pause/resume offset. An early end before the deadline keeps its explicit timestamp/completed false; an end at/after the deadline is natural completion. Reloading a timer already expired at its saved checkpoint uses its actual deadline; closed time adds nothing.

  ```ts
  // it('caps a delayed completion at minute 25 in both event orders')
  expect(finished.pendingSession).toMatchObject({ focusedMs: 1_500_000, awayMs: 1_440_000, endedAt: T0 + 1_500_000 })
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/lib/timer.test.ts src/state/appReducer.test.ts`. Expected: the suspension example currently yields 7,140,000 ms away.
- [ ] **Step 3 — Implement the cutoff.** Share completionAt across TICK, TAB_VISIBLE, early-end reconciliation, and restoration. Cap visibility accounting before it updates totals; limiting only finishWork is insufficient when visibility fires first. Reconcile expiry at the saved checkpoint before pausing a restored timer. Update ReflectionView's early-end test fixture to end before its deadline: it currently starts 26 minutes ago for both natural and early-end cases. Keep break/continue behavior unchanged.
- [ ] **Step 4 — Verify.** Re-run Step 2 plus `npm test -- src/views/BreakView.test.tsx src/views/ReflectionView.test.tsx`. Expected: both event orders and paused cases pass.
- [ ] **Step 5 — Commit:** `fix: cap session accounting at the timer deadline`.

### Task 5: Preserve ongoing absences across reload — finding 4

**Files:** Modify `src/lib/types.ts`, `src/lib/storage.ts`, `src/lib/storage.test.ts`, `src/state/appReducer.ts`, `src/state/appReducer.test.ts`, `src/state/AppContext.tsx`, and `src/state/AppContext.test.tsx`.

**Interfaces:** Add optional `ActiveSession.hiddenSince?: number | null`, normalized to null for legacy records. Produce private `withAway(state: AppState, away: AwayState): AppState` to keep runtime and persisted totals/start time synchronized. Consume Task 4's completionAt cutoff.

- [ ] **Step 1 — Add regression tests.** Hide at minute one, save at minute ten, reload an hour later: assert nine minutes away and one absence. Save/reload that restored state again and assert unchanged totals. Legacy missing hiddenSince must load. Test 4,999 ms versus 5,000 ms. While hidden, pause through the same reducer action used by WebMCP, resume later, and assert paused time is excluded. A finished record's away totals must survive Reflection reload.

  ```ts
  // it('restores nine saved minutes away and clears the open interval')
  expect(restored.away).toMatchObject({ awayMs: 540_000, awayCount: 1, hiddenSince: null })
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/lib/storage.test.ts src/state`. Expected: ongoing absence currently restores as zero.
- [ ] **Step 3 — Implement recovery.** Synchronize hiddenSince/totals on TAB_HIDDEN, TAB_VISIBLE, pause, and finish. On restore, use `checkpoint = min(savedAt, now)` and cap it at completionAt only if a running work timer has reached that deadline; fold the open interval through that cutoff, then clear it in both runtime and saved active state. In AppContext, start an interval if work starts/resumes while the document is already hidden; do not depend on a new visibilitychange event. Keep savedAt refreshes and closed-time exclusion.
- [ ] **Step 4 — Verify.** Re-run Step 2 plus `npm test -- src/lib/away.test.ts src/hooks/useWebMcp.test.tsx`. Expected: threshold, hidden pause/resume, repeat restore, and old records pass.
- [ ] **Step 5 — Commit:** `fix: preserve in-progress away tracking on reload`.

### Task 6: Keep No music silent on resume — finding 6

**Files:** Modify `src/views/FocusView.tsx` and `src/views/FocusView.test.tsx`.

**Interfaces:** Keep SpotifyCtx unchanged. FocusView's existing `togglePause(): void` plays only when the active session's playlistId resolves to an existing playlist.

- [ ] **Step 1 — Add regression tests.** Load playlist A, pick No music, start, pause, resume: timer resumes and `spotify.play` is never called. Repeat with a removed playlist ID. Retain the selected-playlist case where resume calls play. Update the existing generic pause/resume fixture, which currently expects playback even with playlistId null, to select a real playlist explicitly.

  ```ts
  // it('keeps No music silent after pause and resume')
  expect(spotify.play).not.toHaveBeenCalled()
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/views/FocusView.test.tsx`. Expected: silent resume currently calls play once.
- [ ] **Step 3 — Implement the guard.** On pause always call spotify.pause to clear queued play. On resume play only for a valid active playlist; otherwise keep Spotify paused. Preserve current RollingClock/animation edits and tool-start behavior.
- [ ] **Step 4 — Verify.** Re-run Step 2 plus `npm test -- src/lib/webmcp.test.ts`. Expected: silent and selected-playlist paths pass; tools still do not autoplay.
- [ ] **Step 5 — Commit:** `fix: respect no-music selection when resuming focus`.

### Task 7: Allow Spotify startup to retry — finding 7

**Files:** Modify `src/spotify/SpotifyProvider.tsx`, `src/spotify/SpotifyProvider.test.tsx`, `src/spotify/iframeApi.ts`; create `src/spotify/iframeApi.test.ts`.

**Interfaces:** Preserve `loadIframeApi(): Promise<SpotifyIFrameAPI>` and SpotifyCtx. A rejected/timed-out attempt is retryable; concurrent calls during a live attempt still share it.

- [ ] **Step 1 — Add regression tests.** Reject the first API load and resolve the next: assert two loader calls and one live controller for the latest URI. Simulate a script onerror and separately a 10,000 ms no-response timeout; the next call must create a fresh attempt. During retry, pause must cancel queued play. Test rapid URI changes, a stale callback, and unmount before resolution; the host stays the same and no stale controller survives.

  ```ts
  // it('reuses the host and creates one live controller after retry')
  expect(h.createController).toHaveBeenCalledTimes(1)
  ```
- [ ] **Step 2 — Confirm failure.** Run `npm test -- src/spotify`. Expected: provider retry currently calls the loader once; a hung script never rejects.
- [ ] **Step 3 — Implement failure cleanup.** Clear the cached script promise and remove failed script/timer handlers on error or the 10,000 ms deadline. Reset the provider's started/failed state for a new explicit load. Track attempt identity so obsolete results cannot install a controller or reset a newer attempt. Preserve the latest queued URI, pause cancellation, and persistent host; remove redundant script timeout handling from the provider rather than keeping competing timers.
- [ ] **Step 4 — Verify.** Re-run Step 2 and the No music regression. Expected: rejection/timeout recover, pauses remain silent, and the host/controller persistence tests pass.
- [ ] **Step 5 — Commit:** `fix: retry Spotify after failed startup`.

## Final Verification and Handoff

- [ ] Run `npm test`, `npm run lint`, and `npm run build`. Expected: all tests and the production build pass; no new lint warnings relative to the recorded baseline.
- [ ] Run `git diff --check`; inspect the final diff and status. Confirm the patch preserves unrelated animation changes and excludes generated files.
- [ ] In two real tabs of a clean browser profile, park a thought/change a setting/finish a session in the owner; wait over ten seconds. The blocked tab must not change storage. Close the owner, retry the other, and confirm it loads the latest records. Test normal reload and browser Back/Forward restoration without stale writes.
- [ ] Manually end and reload before reflection, then rate/skip. Confirm one history entry and the correct next break. Import an old valid export and reject malformed records without replacing data.
- [ ] Verify No music across pause/resume; simulate API script failure then retry. Verify Spotify remains optional if the network stays unavailable.
- [ ] Report the seven regressions, full-suite/build/lint results, browser checks actually performed, and any remaining limitation. Do not deploy as part of this plan-only request.
