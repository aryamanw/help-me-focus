# No start screen: design

Date: 2026-12-05 · Status: approved by user (option A from the idle-screen mockups)

## Intent
The user doesn't want a "starting screen". Opening the site should land directly on the focus screen, idle and ready, so there's no step between arriving and working. The task is **optional and out of the way**.

## Goals
- The separate start card (`StartView`) is removed. View `'start'` renders the focus screen in an **idle** state.
- The idle screen uses layout A: big clock (25:00, or the configured work length), a faint italic task line "what's this one for? (optional)", the hint "space · start", the turntable with the always-visible Spotify bar on the right, line icons for History and Settings in the top-right, and "● N parked" in the bottom-left.
- Space starts the session in place. The task line is optional: click it, or press T, to type. Enter starts, and Esc leaves the field.
- Click the record to open a playlist popover: saved playlists, a "Paste a Spotify link" box (Enter adds), and "No music". Choosing one loads it into the embed without playing and remembers it (`settings.lastPlaylistId`). That playlist is preselected on the next idle screen and loaded on page load, so Space's `play()` is more likely to succeed.
- "● N parked" opens a small popover of undone parked thoughts with checkboxes. N parks a thought while idle too.
- New type and texture on every screen: JetBrains Mono for the clock and mono text (tabular digits), Lora for serif text, and a faint film-grain overlay (pointer-events none, off under reduced motion is not needed since it's static).
- History and Settings icons: inline SVG (Lucide-style "history" and "settings"), `aria-label` plus `title`, at least a 44px hit area. They're visible on idle and dimmed to ~0.15 opacity while a session runs. NAVIGATE is still only allowed from start/history/settings, so they're hidden or disabled while running.

## Non-goals
- No changes to the reflection, break, history or settings layouts beyond fonts and grain.
- No change to the session lifecycle except: an empty task is allowed, and PARK works with no active session.

## Decisions (Claude's calls)
- A session with an empty task is stored with `task: ""`. The running screen shows no task line in that case, and BreakView's Continue button reads "Continue" with no task name.
- A thought parked while idle uses `sessionId: ""`.
- Fonts load from Google Fonts with `display=swap`, with fallbacks to the current stacks.
- The popovers close on Esc and on an outside click. Escape in a popover doesn't trigger end-session (there's no session while idle anyway).

## Approaches
1. **Focus screen owns its idle state, StartView deleted (chosen).** One screen for idle and running, so there's no jump when you start.
2. Restyle StartView to look like the focus screen. Rejected: it's still a separate screen, which swaps views on start and keeps two copies of the layout.
