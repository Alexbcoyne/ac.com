# Site spec

Target domain: alexandercoyne.com. Already hosted on Cloudflare Pages from this repo.
The current site stays live until launch: work on `rebuild`, test on its Pages preview URL,
merge only when approved. Preview and production need their own secrets and bindings.

## Design is the source of truth
`docs/design/Main.dc.html` is the approved design. Match its layout, colours, type
(Barlow, Barlow Condensed), section order, copy and interactions.
It is a design-canvas file: `{{...}}`, `sc-for` and the `Component` class will not run
here. Read it and re-implement it in Astro; do not ship it. Screenshots in `docs/design/`,
if present, show how it looks. If this spec and the design differ on looks, the design wins;
on data, privacy or security, this spec wins.

## Pages
Nav: Home, Fitness, Media, Tech, Games, Email, LinkedIn. Use real routes, not tabs.

| Route | Sections, in order |
|---|---|
| `/` | intro, Dials, This week (with nudge), Latest |
| `/fitness` | Engine room (monthly chart, bests table), Ireland by county (with passport stamps, you vs past you), Globe |
| `/media` | Music and films, Notes |
| `/tech` | Pi corner |
| `/games` | Tic-tac-toe |
| `/admin` | not in the design: private entry page, plain styling |

## Data
| Feature | Source |
|---|---|
| Dials, monthly chart, bests, counties, countries, globe totals | static JSON built from the owner's Strava bulk data export; start with the numbers in the design |
| This week (N of 3) | sessions entered in `/admin`, D1; week starts Monday, Europe/Dublin |
| Nudge button | Slack webhook, server side |
| Notes and "Cheers to that" | notes entered in `/admin`; cheers counted in D1 |
| Now playing, top artists/tracks (4 weeks, 6 months, 1 year) | Spotify |
| Listening clock, weekly and monthly stats | Spotify plays saved on a schedule |
| Favourite films | static list |
| Pi corner | each Pi posts a heartbeat with its own secret token |
| Tic-tac-toe | D1, moves validated on the server |

Replace every `[placeholder]` with real data or an honest empty state. Never invent content.

## Integration rules
**Strava.** No Strava API on the public site: its terms limit display of a user's data to
that user. Show no routes or start times, and places only by county and country.

**Spotify.** Needs Premium. Check each endpoint is still available in Development Mode.
Follow attribution rules. Refresh token stored as a secret. Cache responses.

**Scheduled work.** Pages Functions have no cron triggers, so saving plays needs a small
separate Worker with a cron trigger, sharing the D1 database.

**Rate limits.** Nudge: one per visitor per 10 minutes plus a daily cap. Limit cheers,
game moves and heartbeats too.

**Pi heartbeat.** Show temperature, CPU, memory, disk, uptime, load, last seen. Never expose
IP addresses or hostnames. Mark offline after 3 missed heartbeats.

**Admin.** Cloudflare Access on `/admin` and its API routes, including preview URLs.
The Function also verifies the Access token.

## Open question
The current site has an AC AI chatbot at `/ai`; the design does not. Ask before keeping
or removing it. Do not build it in the meantime.

## Phases
1. Audit the existing code and Pages settings into `docs/AUDIT.md`. Flag exposed keys.
2. Scaffold, design tokens, nav, all five pages with static data.
3. `/admin`, This week, Notes, cheers, nudge.
4. Spotify and the scheduled Worker.
5. Tic-tac-toe, Pi corner.
6. Tests, security headers, accessibility, performance, launch checklist.

## Done when
- Matches the design on desktop and works on a 360px phone
- Text readable with JavaScript off
- Every widget survives its source being down
- No secrets in the repo or client bundle
- Lighthouse 90+ on mobile for performance and accessibility
