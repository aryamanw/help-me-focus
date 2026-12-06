# WebMCP tools: design

Date: 2026-12-06 · Status: approved by user (option 1, "build it now")

## Intent
Expose Help Me Focus to in-browser AI agents through [WebMCP](https://github.com/webmachinelearning/webmcp), so an agent can start a focus session, pause it, park a thought or read status for the user. WebMCP is a W3C Community Group draft (origin trial in Chrome 149 / Edge 150; `about:flags#enable-webmcp-testing` for local dev).

## Goals
- When `document.modelContext` exists (or the older `navigator.modelContext`), the app registers tools with `registerTool(tool, { signal })`. Otherwise nothing happens: no errors, no UI change. The core flow is unaffected.
- Tools are registered per state, as the WebMCP README recommends, so an agent only sees what it can do right now:

| Tool | Available when | Does |
|---|---|---|
| `get-focus-status` | always | Read-only. View, task, phase, remaining time, paused, cycle, undone parked count. |
| `get-recent-sessions` | always | Read-only. Last N (default 5, max 20) completed/ended sessions. |
| `park-thought` | always | `PARK` with `text`. |
| `start-focus-session` | no active session | `START_SESSION` with optional `task`, using the remembered playlist. |
| `set-timer-paused` | focus or break view | Idempotent pause/resume via `TOGGLE_PAUSE` only if state differs. |
| `request-end-session` | focus view | `REQUEST_END`: shows the existing confirm dialog. `consequentialHint: true`. |

- Each `execute` validates input itself (schemas are loose), reads the latest state, dispatches through the reducer, and returns `{ content: [{ type: 'text', text }] }`.

## Non-goals
- No `IMPORT`, settings, playlist or history-deleting tools.
- No polyfill dependency and no `webmcp-types` dependency; minimal local types.
- Agent-started sessions do not start Spotify playback (that needs a user gesture).

## Decisions (Claude's calls)
- Ending a session is never done directly by an agent: it opens the confirm dialog, so the user decides. WebMCP has no consent prompt yet.
- All logic lives in `src/lib/webmcp.ts` (pure tool builder + registration) and a `useWebMcp` hook called from `AppProvider`. The tool set is re-registered only when its key (which tools are available) changes; `execute` reads state through a ref so it is never stale.
- Registration failures are logged with `console.warn` and otherwise ignored.
