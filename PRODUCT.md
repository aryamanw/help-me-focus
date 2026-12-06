# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner of the site. They use it on a laptop to work through one task, often carrying the same task across several sessions. They tend to drift off partway through a session, so the product's main job is getting them back onto the task quickly. It is not built for other users.

## Product Purpose

Help Me Focus is a personal focus timer. A pomodoro cycle sits beside a turntable that plays the user's own Spotify playlists. Success means opening the site and starting work right away, and returning to the task fast after drifting.

## Positioning

The timer is the screen itself: no start screen, no setup step, nothing between opening the site and pressing start. The task is optional and stays out of the way. The music is a real Spotify embed shown as a turntable, which turns while music plays.

## Operating Context

- It runs in a laptop browser tab beside the user's actual work.
- Keyboard-first: Space starts and pauses. Other shortcuts open the popovers.
- Tab-away detection notices when the user leaves mid-session and offers a gentle way back.
- Thoughts that come up mid-session can be parked and dealt with later.
- After a session comes a break, then a short reflection; past sessions are kept in History.

## Capabilities and Constraints

- Pomodoro settings: work 25 min, short break, long break 15 min every 4 sessions by default; all adjustable in Settings.
- One current task that carries across sessions. It can be edited inline, and the timer runs without one.
- Music comes only from Spotify playlist embeds that the user pastes in. The embed stays visible at all times and is never hidden or collapsed.
- The core timer flow works without Spotify playback.
- State persists in localStorage behind versioned storage in `src/lib/storage.ts`.
- Core actions are exposed to AI agents through WebMCP (`src/webmcp.ts`).
- Hosted as a static site on GitHub Pages under the `/help-me-focus/` base path; pushes to `main` deploy. Built with React, Vite and TypeScript.
- Laptop only. Phone layouts are not a goal.

## Evidence on Hand

None. This is a personal tool with no testimonials, metrics or press, and future work must not invent any.

## Product Principles

1. **Timer first.** Opening the site means being ready to start. Nothing gates the timer.
2. **The task is optional and out of the way.** It helps when present and never blocks when absent.
3. **The music stays visible.** The Spotify player is part of the screen, not a hidden extra.
4. **Gentle drift recovery.** Notice the drift and bring the user back without nagging or guilt.
