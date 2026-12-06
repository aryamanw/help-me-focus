# Focus Site — Design

Date: 2026-12-05
Status: Draft for approval

## Intent

A personal focus website, hosted on GitHub Pages, used by one person (the owner). Its core job is **keeping the user in a session once they've started** — the user's stated problem is drifting off partway through work, not choosing what to do or getting started.

The site combines a Pomodoro timer, a vinyl-style music interface driven by an embedded Spotify playlist, and an ambient "screensaver" break screen, plus small tools that catch and measure drift.

Origin of technique ideas: https://www.usa.edu/blog/time-management-techniques/ (Pomodoro used in v1; Eisenhower Matrix, Eat That Frog, Pickle Jar, Time Blocking, Parkinson's Law deferred to v2).

## Goals (v1)

1. Run Pomodoro work/break cycles with a calm, full-screen focus view.
2. Keep exactly one task visible per session.
3. Play music via an embedded Spotify playlist, visualized as a spinning record on a turntable.
4. Catch stray thoughts without leaving the session (parking lot).
5. Gently surface drift (mid-session check-in, tab-away detection) and record it so patterns are visible over time.

## Non-goals (v1)

- Multi-user features, accounts, or sync across devices (manual export/import only).
- Eisenhower Matrix, Eat That Frog, Pickle Jar, Time Blocking, Parkinson's countdowns — v2 candidates. The architecture should leave room for them as additional views.
- GTD, RPM, Pareto analysis.
- Spotify Web API / OAuth / Web Playback SDK. v1 uses only the public embed.
- Showing the current track's title/art (the embed doesn't expose it).

## Anti-goals

- Anything that adds things to look at during a session. If the focus screen becomes busy, the site has failed even if every feature works.
- Nagging. Check-ins and tab-away notes must be soft, brief, and dismissible; never modal alarms, never guilt copy.
- Requiring setup (API keys, developer apps, logins) to use the core flow.

## Constraints

- **Hosting:** GitHub Pages — static files only, no server.
- **Persistence:** browser `localStorage` only (single device). Export/import JSON for moving data.
- **Spotify:** Spotify iFrame embed + iFrame API. Full tracks only if the user is logged into Spotify in the same browser; otherwise 30-second previews. iFrame API provides play/pause state and position (`playback_update`), and lets the page call play/pause/toggle — this drives record spin and tonearm. Playlist cover art comes from Spotify's public oEmbed endpoint (`https://open.spotify.com/oembed?url=...`).
- **Users:** the owner only, but anyone visiting can paste their own playlist links (stored in their own browser).

## Approaches considered

1. **Plain HTML/CSS/JS, no build step.** Simplest deploy (push = live), easy to tweak. Weaker footing for v2's heavier views.
2. **React + Vite + TypeScript, deployed via GitHub Action.** More setup, but better structure for v2 (drag-and-drop matrix, time blocking, stats). **← chosen by the user.**
3. **Single self-contained HTML file.** Fastest, but turns messy once v2 arrives.

Framework choice within approach 2 (React over Svelte) was Claude's call: larger ecosystem for drag-and-drop and animation libraries that v2 will want. User can override.

## Design (decided with the user)

### Screens / flow

```
Start card ──Start──▶ Focus (work) ──timer ends──▶ Reflection tap ──▶ Break (ambient)
    ▲                     │ Esc                                          │
    └─────────────────────┴──────────────── end / next session ◀─────────┘
```

**Start card.** "What are you doing right now?" single text input; playlist picker (saved playlists + paste a new Spotify link); Start button. Defaults: 25 min work / 5 min short break / 15 min long break after every 4 work sessions; editable in settings.

**Focus screen — layout B (picked by user from mockups).** Full-screen, dark warm palette.
- Left: large monospace countdown; task text below in italic; small line "session N of 4 · break at HH:MM".
- Right: turntable — record with playlist cover art as the label, tonearm.
- Bottom hints: `[N] park a thought   [Space] pause   [Esc] end`.

```
 ┌───────────────────────────────────────────────────────┐
 │  14:32                                   ╭──────╮  ╲  │
 │  Write intro section                    │ ◉LOFI │   ╲ │
 │  session 3 of 4 · break at 10:45         ╰──────╯     │
 │                                                       │
 │  [N] park a thought   [Space] pause   [Esc] end       │
 └───────────────────────────────────────────────────────┘
```

**Behavior during focus.**
- Record spins only while music is actually playing (from iFrame API state); tonearm rests on the record while playing, lifts when paused.
- Space pauses/resumes timer and music together.
- N opens a one-line input to park a thought; Enter saves and closes it.
- At the halfway mark, a soft "still on it?" appears for a few seconds and fades on its own (setting to disable).
- Leaving the tab is recorded (Page Visibility API); on return, a quiet "you were away N min" note. Setting to disable.

**Break screen (the "screensaver").** Ambient view: record keeps spinning, break countdown, parked thoughts listed so the user can clear them or keep them for later.

**Reflection.** After each work session, one tap: *stayed with it / drifted a bit / drifted a lot*.

**History view.** Small view summarizing sessions: reflection ratings, tab-away time, by time of day and session length — so drift patterns become visible.

**Settings.** Durations, long-break interval, check-in on/off, tab-away detection on/off, saved playlists management, export/import JSON.

### Data (localStorage)

- `settings` — durations, toggles.
- `playlists` — `{ id, spotifyUrl, title, coverUrl }[]`.
- `parkedThoughts` — `{ id, text, createdAt, sessionId, done }[]`.
- `sessions` — `{ id, task, startedAt, endedAt, plannedMinutes, focusedMs, completed, reflection | null, awayMs, awayCount, playlistId | null }[]`.

Storage access should go through one module, versioned (`schemaVersion`), so v2 can migrate.

### Session lifecycle (user decisions + Claude's calls)

- **Task carries over (user decision).** The break screen ends with a one-click "Continue: <task>" plus a small "switch task" link back to the start card. The cycle counter ("session N of 4") continues across carried-over sessions.
- *Claude's call:* After the 4th work session the break is the long break, then the counter resets to 1.
- *Claude's call:* Break ends → the "Continue" button is shown; the next session doesn't auto-start (so the user consciously re-enters). The break can be skipped ("start now") but not extended.
- *Claude's call:* Esc ends the session early. Before ending, a small inline "End session? Enter / Esc" confirm guards against accidental presses. The session is saved with `completed: false`, and the reflection tap is still offered.
- *Claude's call:* Breaks aren't recorded as sessions.

### Session fields (Claude's calls)

- Paused time doesn't count toward the session. `endedAt` is wall-clock, and `focusedMs` (an added field) is time spent running.
- `awayMs`/`awayCount` only accrue while the timer is running. A tab switch under 5 seconds isn't counted.
- `reflection` is optional (nullable). Skipping it is allowed.

### Music / embed behavior (Claude's calls)

- The Spotify embed must stay **visible** (hiding it risks breaking playback and Spotify's terms). It renders as Spotify's compact player (80px tall) directly under the turntable on the focus and break screens.
- The embed is mounted **once at the app root** and persists across views (start card, focus, break, history), so playback never restarts on navigation. Views reposition and restyle it instead of remounting it.
- The Start click calls the iFrame API `play()` (it counts as a user gesture). If the browser blocks it, the user presses play in the embed.
- The timer and music are independent. Pausing the music from the embed doesn't pause the timer; the record just stops spinning. Space (handled at the page level) pauses both. Because keyboard focus can get trapped in the cross-origin iframe, there are also small on-screen pause/park/end buttons, and focus returns to the page after the user interacts with the embed where possible.
- 30-second previews (not logged in) are accepted as-is: the record stops when playback stops, and a one-time hint says "log into Spotify in this browser for full tracks."
- If the embed fails to load or no playlist is chosen, the site works fully without music. The record sits still with a plain label.

### Playlists (Claude's calls)

- oEmbed works cross-origin (verified: `access-control-allow-origin: *`). The title and cover are fetched once at paste time and cached in `playlists`. If that fails, a generic label (warm gradient) and the URL as the title are used.
- Accepts Spotify playlist and album URLs. Anything else gets an inline "That doesn't look like a Spotify playlist or album link."
- No default playlist. The start card shows "add a playlist" when the list is empty.

### Parked thoughts (Claude's calls)

- The break screen lists the thoughts parked this session. Each is checked off (`done: true`) or kept.
- Kept (not done) thoughts from earlier sessions also appear in a small collapsible list on the start card, so they aren't lost.
- The N shortcut is ignored while any text input has focus.

### History (Claude's calls)

- Last 30 days. Shows totals (sessions, focused time, completion rate), a breakdown of reflection ratings, average away-time, and drift rate by time-of-day bucket (morning/afternoon/evening/night) and by planned length. Uses simple hand-rolled SVG/CSS bars, with no chart library.

### Device support (user decision)

Laptop/desktop only. Keyboard-first, with the small on-screen buttons noted above. No mobile layout.

### Deployment

- Repo: `aryamanw/help-me-focus` (to be created via `gh`), served at `https://aryamanw.github.io/help-me-focus/`. Vite `base: '/help-me-focus/'`.
- GitHub Actions workflow builds with Vite and deploys to GitHub Pages.
- No router. Views are app state, so refresh-404s on Pages aren't an issue.
- `.superpowers/` goes in `.gitignore`.

## Left to the builder

- Component structure, state management (React state/context is likely enough; a small store is fine).
- Exact visual styling beyond layout B and the warm dark palette shown in the mockup; animation details for record spin and tonearm.
- Timer implementation (should stay accurate when the tab is backgrounded — compute from timestamps, not tick counts).
- End-of-timer signal (gentle chime and/or browser notification) — builder's call, keep it soft.
- Testing approach.
