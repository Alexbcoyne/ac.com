# Personal site rebuild

A complete rebuild of the owner's personal site: one place for spare-time
activities, for friends, recruiters and enthusiasts, which also keeps the
owner accountable.

## Read first
- `docs/SPEC.md`: what to build
- `docs/design/`: the approved design, for layout, style, copy and interactions
- The existing code in this repo: it is the current live site. Audit it before replacing it.

## Stack
- Astro + TypeScript, on the existing Cloudflare Pages project
- API routes as Pages Functions (`functions/`)
- D1 for streak and game state, KV for cached API responses
- Plain CSS with custom properties. No UI framework unless asked.

## Rules
- Text content must render without JavaScript. Live widgets enhance it.
- Every widget has loading, ready, empty and offline states. Never leave "Loading..." stuck.
- Secrets live only in Pages secrets / `.dev.vars` (make sure `.gitignore` covers it). Never in client code or git.
- Validate input and rate limit every endpoint that writes or calls out.
- No live location, maps, or run start/finish points.
- Mobile first. Keyboard accessible. Visible focus. WCAG AA contrast.
- Check current official docs before coding against any third-party API.

## Way of working
- One phase at a time (see SPEC). Stop for review after each.
- All work on a `rebuild` branch. Never push to the production branch; it deploys the live site.
- Small commits. Run type check, tests and build before saying done.
- Ask before deploying to production, changing DNS, or deleting anything.
