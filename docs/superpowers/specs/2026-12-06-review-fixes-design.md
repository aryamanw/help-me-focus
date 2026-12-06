# Code Review Fixes: Design

Date: 2026-12-06
Status: Proposed implementation decisions; planning requested, implementation not started.

## Intent and scope

Fix all seven issues reproduced in the repository review: conflicting tab saves, invalid imported records, lost reflection state, lost ongoing absences, inflated absence after suspension, playback overriding No music, and Spotify startup that cannot retry. Preserve the existing personal Pomodoro workflow and saved data.

## Constraints

- Keep React, TypeScript, Vite, Vitest, localStorage, and static GitHub Pages hosting.
- Use Node.js 22. Add no production dependencies for these fixes.
- Keep the storage key `help-me-focus`, schema version `1`, and Vite base `/help-me-focus/`.
- Accept existing valid exports and stored data; retain settings normalization.
- Keep empty tasks valid, Spotify optional, the embed host persistent, and WebMCP starts free of autoplay.
- Preserve the existing GSAP, RollingClock, and Turntable work. Stage only files belonging to each fix during later implementation.

## Approaches and recommendation

**Cross-tab writes:** Use one active writer tab. Automatic merging needs rules for concurrent timers, imports, and settings; a revision check without an atomic boundary still has a race. A browser lock makes ownership explicit without changing the stored format. This is the plan author's recommendation, not a previously approved product decision.

**Reflection recovery:** Save the ended record immediately, then update its reflection by ID. Persisting the whole React state or adding a second persisted pending record would introduce another source of truth.

**Validation:** Use small TypeScript guards shared by load and import. A new schema library is unnecessary for the existing record types.

## Proposed behavior

### One writer

A `StorageGate` acquires the exclusive lock `help-me-focus:writer` before mounting the state provider. Only that provider loads mutable app state, saves, ticks, or registers WebMCP tools. A second tab shows: “This app is already open in another tab. Close that tab, then try again.” Its Try again button acquires ownership and loads fresh storage before enabling the app.

Hold ownership for the mounted provider's lifetime; do not release merely because a tab becomes hidden. Flush on pagehide and provider shutdown while ownership remains held. Cleanup must safely handle StrictMode, late grants, and document restoration. Missing or rejected lock access shows an unavailable notice with retry and leaves storage untouched; do not silently revert to competing writers.

Use `{ mode: 'exclusive', ifAvailable: true }`; handle late callbacks with disposal tracking, without combining `signal` and `ifAvailable`. The lock lifetime and option restrictions follow the [W3C Web Locks specification](https://www.w3.org/TR/web-locks/#api-lock-manager).

### Import and storage validation

Validate every playlist, parked thought, session record, and active-session timer. Check required field types, finite nonnegative durations/timestamps/counters, allowed phase/reflection values, and string-or-null fields. Validate timestamps as representable dates because WebMCP formats them with `toISOString()`. Permit empty task text and legacy optional settings. Retain the existing load-time fallback when an older active session lacks savedAt; missing hiddenSince defaults to null.

Reject an entire malformed import before confirmation or dispatch; keep current data unchanged. When loading already-stored partial data, keep valid records, discard malformed entries individually, and normalize missing settings. Do not assert new cross-field relationships that reject previously valid exports. Reconstruct known fields rather than spreading arbitrary imported properties.

### Ended sessions and reflection

`finishWork` writes one history record before showing Reflection. `REFLECT` updates that record in place by ID. On reload, an active work session with a matching history record restores Reflection and its original completion flag, timestamps, and away totals. Repeated ticks, reflections, and reloads must not duplicate a record.

### Timer and away recovery

For a running timer, its finish instant is `runningSince + max(0, durationMs - accumulatedMs)`. Natural completion uses that instant for both `endedAt` and closing an absence. Apply the same cutoff when TAB_VISIBLE arrives before the first timer tick after waking.

Add optional `ActiveSession.hiddenSince: number | null` metadata; legacy data defaults to null. Keep it synchronized with the runtime away tracker. On reload, close the saved absence at the earlier of `savedAt`, load time, and a reached work deadline. Clear the interval after restoring so it is counted once. Never count time after the last save as focus or away time. Keep the existing five-second threshold and exclude paused time, including pauses made by WebMCP while hidden.

### Music and retry

FocusView resumes music only when the active session references an existing playlist. No music and removed playlists stay silent; pause also cancels queued playback.

API script errors and a 10,000 ms script timeout clear the cached load attempt. The next explicit playlist load can retry; preserve only the latest URI and honor any pause that cancels queued play. Ignore stale startup callbacks and avoid duplicate live controllers. Do not add automatic autoplay or background retry loops.

## Acceptance and limits

Each finding gets a regression test that fails before its fix and passes afterward. Also verify legacy exports, both wake-up event orders, repeated reloads, simultaneous tab acquisition, and failure/retry followed by No music. Finish with the full test suite, lint, build, and a real two-tab browser check.

Already-lost data cannot be reconstructed. A tab running the old deployed code does not participate in the new lock protocol; close old-version tabs before the first verification of the upgrade. Full multi-tab editing and a broader redesign remain outside this repair.
