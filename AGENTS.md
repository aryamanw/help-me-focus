# Repository Guidelines

## Project Structure & Module Organization

Help Me Focus is a static React + TypeScript app built with Vite.

- `src/views/` contains screens; `src/components/` contains reusable UI.
- `src/lib/` holds timer, storage, playlist, history, and tab-away logic.
- `src/state/` manages the reducer and context; `src/hooks/` contains keyboard shortcuts; `src/spotify/` integrates the persistent Spotify embed.
- `src/styles/tokens.css` defines shared design tokens; view and component CSS live alongside their modules. Visuals use CSS and remote playlist artwork.
- `docs/superpowers/` contains specifications and plans; distinguish proposed changes from implemented behavior.

## Build, Test, and Development Commands

Use Node.js 22, matching the deployment workflow.

- `npm ci`: install dependencies from `package-lock.json`.
- `npm run dev`: start the Vite development server.
- `npm run build`: run TypeScript checks and generate `dist/`.
- `npm run preview`: serve the production build locally after building.
- `npm test`: run the Vitest suite once.
- `npm run lint`: check code with Oxlint.

## Coding Style & Naming Conventions

Use two-space indentation and single quotes. Match the surrounding file's semicolon style; both styles exist. Use PascalCase for React components and types, camelCase for functions and variables, and `use` prefixes for hooks. Prefer type-only imports for types. Reuse existing CSS tokens. Oxlint is configured in `.oxlintrc.json`; no dedicated formatter is configured.

## Testing Guidelines

Tests use Vitest, jsdom, React Testing Library, and user-event. Colocate tests as `*.test.ts` or `*.test.tsx`; shared cleanup and matchers live in `src/test/setup.ts`. Run a focused file with `npm test -- src/lib/timer.test.ts`. Cover changed behavior, especially timer transitions, persistence, and reducer actions. Mock Spotify integrations and control time for deterministic tests. No coverage threshold is configured.

## Commit & Pull Request Guidelines

Follow the history's concise, imperative commit subjects with prefixes such as `feat:`, `fix:`, `docs:`, `style:`, and `chore:`. PRs should describe the change and rationale, link relevant issues, report validation results, and include screenshots for UI changes. Run tests, lint, and build before review. Pushes to `main` run tests and build, then deploy to GitHub Pages.

## Configuration & Persistence

Preserve the `/help-me-focus/` Vite base path for GitHub Pages. Keep versioned persistence behind `src/lib/storage.ts`. The core flow must work without Spotify playback.
