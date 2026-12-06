# No Start Screen: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the start card. The site opens on an idle focus screen (layout A) with an optional task, a record-click playlist popover, corner icons, a parked popover, new fonts and film grain.

**Architecture:** `FocusView` renders both idle (view `'start'`, no activeSession) and running (view `'focus'`). `StartView` is deleted, and its pieces become popovers under `src/components/`. The reducer allows an empty task and idle parking, and `Settings` gains `lastPlaylistId`.

**Tech Stack:** existing (React 19, Vite, TS, Vitest + RTL). Google Fonts: JetBrains Mono, Lora.

**Spec:** `docs/superpowers/specs/2026-12-05-no-start-screen-design.md` (and the original `2026-12-05-focus-site-design.md` for everything not changed).

## Global Constraints
- The Spotify embed is always visible, never hidden or remounted. On idle and running, the slot sits directly under the turntable (`spotify.setSlot`).
- Desktop only. Soft tone, no modals except the existing import confirm.
- The task is optional. Never block Start on an empty task.
- Tests never hit the network (mock `src/spotify/iframeApi` and `fetch`). Clear localStorage between tests.
- Every commit ends with the harness-provided Co-Authored-By trailer.
- Copy (verbatim): task placeholder `what's this one for? (optional)`, hint `space · start`, parked chip `● {n} parked`, paste box placeholder `Paste a Spotify link`, option `No music`, icon labels `History` and `Settings`.

## Review Focus
1. **Typing in the task line.** Space, N or T typed there must not start, park or refocus. *(test, Task 3)*
2. **Pressing Space while idle with no playlist chosen.** The session must start silently and call `spotify.pause()`. *(test, Task 3)*
3. **An old stored `settings` without `lastPlaylistId`, or a `lastPlaylistId` pointing at a removed playlist.** Load must default to null, with no crash. *(test, Task 1)*
4. **Ending a session, or "switch task", returns to the idle screen** with the clock reset to the work length and the previous task cleared. *(test, Task 3)*
5. **The popover's Escape must not reach end-session logic,** and outside clicks close it. *(test, Task 2)*

---

### Task 1: State: empty task, idle parking, lastPlaylistId

**Files:** Modify `src/lib/types.ts`, `src/lib/storage.ts`, `src/state/appReducer.ts`, and tests `src/lib/storage.test.ts` and `src/state/appReducer.test.ts`.

**Interfaces:** Produces `Settings.lastPlaylistId: string | null` (default `null`). `REMOVE_PLAYLIST` clears it when it matches. `START_SESSION` accepts `task: ''` (trimmed). `PARK` with no activeSession stores `sessionId: ''`.

- [ ] Step 1: Write failing tests:
  - `START_SESSION with empty task starts focus with task ""`.
  - `PARK while idle adds thought with sessionId ""`.
  - `loadData without lastPlaylistId → null`.
  - `REMOVE_PLAYLIST clears matching lastPlaylistId`.
  - `UPDATE_SETTINGS sets lastPlaylistId`.
  - `merge: non-string lastPlaylistId → null`.
- [ ] Step 2: Run `npx vitest run src/state src/lib`. Expected: FAIL.
- [ ] Step 3: Implement.
- [ ] Step 4: Run the tests again. Expected: PASS.
- [ ] Step 5: Commit `feat: optional task, idle parking, remembered playlist`.

### Task 2: Popovers and corner nav

**Files:**
- Create `src/components/Popover.tsx`, `src/components/PlaylistPopover.tsx`, `src/components/ParkedPopover.tsx`, `src/components/CornerNav.tsx`, `src/components/popovers.css`, and `src/components/Popovers.test.tsx`.
- Delete `src/components/PlaylistPicker.tsx` and `src/components/ParkedList.tsx` (move their logic).

**Interfaces:**
- `<Popover open onClose anchor="right"|"top-left" label>`: a positioned panel with `role="dialog"` and `aria-label`. It closes on Escape (calls `stopPropagation()` and `preventDefault()` on the keydown so the window shortcut handler never sees it) and on a pointerdown outside it. Focus moves into it on open.
- `<PlaylistPopover open onClose value onPick(id|null)>`: lists saved playlists (the current one marked), "No music", and a paste box (Enter or Add uses `resolvePlaylist`, shows `INVALID_LINK_MSG` inline, and auto-picks the new playlist).
- `<ParkedPopover open onClose>`: the undone thoughts list with checkboxes (`TOGGLE_THOUGHT`), plus the empty text "Nothing parked."
- `<CornerNav dimmed: boolean>`: two 44px icon buttons with inline SVG (Lucide `history` and `settings` paths, stroke 1.5, currentColor), `aria-label` and `title`. Clicking dispatches `NAVIGATE`. When `dimmed`, opacity is 0.15 and the buttons are `disabled`.

- [ ] Step 1: Write failing tests:
  - `PlaylistPopover pick calls onPick`.
  - `paste + Enter adds and picks` (mock fetch).
  - `invalid link shows message`.
  - `Escape closes popover and does not reach window handler` (a window keydown spy is not called).
  - `outside pointerdown closes`.
  - `ParkedPopover toggles thought`.
  - `CornerNav dimmed disables buttons`.
- [ ] Step 2: FAIL. Step 3: Implement. Step 4: PASS.
- [ ] Step 5: Commit `feat: playlist/parked popovers and corner nav`.

### Task 3: Idle focus screen, StartView removed

**Files:**
- Modify `src/views/FocusView.tsx`, `src/views/views.css`, `src/App.tsx` (`'start'` → `<FocusView />`), `src/views/BreakView.tsx` (Continue label without a task), and `src/views/FocusView.test.tsx`.
- Delete `src/views/StartView.tsx`, `StartView.test.tsx` and `StartView.nomusic.test.tsx`, porting their still-relevant cases into FocusView tests.

**Interfaces:** Consumes Task 1 (`lastPlaylistId`) and Task 2 components.

Behavior:
- **Idle** (no activeSession):
  - The clock shows `formatMs(settings.workMin*60_000)`.
  - The task line is an `<input aria-label="Task">` styled as faint italic text, with placeholder `what's this one for? (optional)`. It is not autofocused.
  - Under it sits the hint `space · start`.
  - The turntable is clickable: a button with aria-label `Choose music`, which opens the PlaylistPopover. Its label and cover come from the selected playlist.
  - The slot is under the turntable. CornerNav is not dimmed. `● {n} parked` (only when n > 0) opens the ParkedPopover.
  - The selected playlist is `settings.lastPlaylistId` if it still exists, else null.
  - Picking a playlist dispatches `UPDATE_SETTINGS {lastPlaylistId}`, then `spotify.load(uri)` with no play. "No music" sets null and calls `spotify.pause()`.
  - On mount, if a selected playlist exists, it calls `spotify.load(uri)`, once per uri.
- **Start** happens on Space (not in a text target), on Enter in the task input, or on clicking the hint. It dispatches `START_SESSION {task: input.trim(), playlistId: selected}`, then plays if there's a playlist, else pauses. The task input blurs on start.
- **T** (not in a text target) focuses the task input. **N** parks, in both idle and running.
- **Running:** the same layout. The task shows as plain italic text, or nothing if empty. The meta line and footer are unchanged. CornerNav is `dimmed`. The record is not clickable while running.
- **Fonts and grain:**
  - In `src/styles/tokens.css`, set `--mono: 'JetBrains Mono', ui-monospace, monospace` and `--serif: 'Lora', Georgia, serif`.
  - Add a Google Fonts `<link>` in `index.html` (with preconnect, `display=swap`, weights mono 200/300/400 and Lora 400/italic).
  - Add `font-variant-numeric: tabular-nums` on clocks.
  - Add a `body::after` film-grain overlay: SVG feTurbulence data URI, opacity 0.06, pointer-events none, fixed, z-index below the Spotify host and above the background.
- **BreakView:** the Continue button reads `Continue` when the task is empty.

- [ ] Step 1: Write failing tests, all in FocusView.test.tsx, rendering `<App/>`:
  - `opens on idle screen with 25:00 and the optional task line` (no "What are you doing right now?").
  - `Space on idle starts session with empty task`.
  - `typing a task then Enter starts with that task`.
  - **Review Focus 1:** `typing space/n/t in task input does not start, park or refocus` (input value contains them, view stays idle).
  - **Review Focus 2:** `Space with no playlist calls spotify.pause and not play`.
  - `clicking the record opens the playlist popover, picking loads without play and persists lastPlaylistId`.
  - **Review Focus 4:** `end session → reflection → break → switch task returns to idle with clock reset and empty task line`.
  - `CornerNav dimmed while running`.
  - `N parks while idle and the parked chip shows 1`.
- [ ] Step 2: FAIL. Step 3: Implement and delete the StartView files. Step 4: run `npx vitest run` (all pass), then `npm run build`.
- [ ] Step 5: Commit `feat: open straight onto the idle focus screen`.

### Task 4: Visual verification

- [ ] Step 1: The controller runs the dev server and captures idle, running and break screenshots in headless Chrome at 1440×900 and 1280×800. Check them against mockup A in `.superpowers/brainstorm/3110-1796542913/content/idle-screen-v2.html`, and that the embed sits under the turntable.
- [ ] Step 2: Fix any visual issues found, in one polish dispatch. Run `npx vitest run` and `npm run build`. Commit `style: idle screen polish`.
