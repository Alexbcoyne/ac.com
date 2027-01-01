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

Agreed changes from the design (1 January 2027):
- No listening clock, weekly or monthly listening stats, or bars beside top artists and
  tracks. Spotify's policy bans derived listening metrics, and it gives ranks, not counts.
- Spotify sections carry the Spotify logo and link each item to Spotify.
- Ireland is a real map with counties filled in, not a grid of tiles. It must be readable
  at 360px, with a text list of active counties. Use openly licensed boundaries and credit them.
- Ireland's passport stamp shows 161, not 164: the other 3 are believed to be Zwift rides,
  which don't count. Confirm against the Strava export.
- Tic-tac-toe marks stay as on the live site: Alex is X, The World is O and moves first.

## Pages
Nav: Home, Fitness, Media, Tech, Games, Email, LinkedIn. Use real routes, not tabs.

| Route | Sections, in order |
|---|---|
| `/` | intro, Dials, This week (with nudge), Latest |
| `/fitness` | Engine room (monthly chart, bests table), Ireland by county (with passport stamps, you vs past you), Globe |
| `/media` | Music and films, Notes |
| `/tech` | Pi corner |
| `/games` | Tic-tac-toe |
| `/admin` | not in the design: private page for writing notes, plain styling |

## Data
| Feature | Source |
|---|---|
| Dials, monthly chart, counties, countries, globe totals | static JSON built from the owner's Strava bulk data export; start with the numbers in the design |
| Bests table | D1, updated by a Slack command; starts with the numbers in the design |
| This week (N of 3) | counted from Strava, see below; week starts Monday, Europe/Dublin; two in one day count as two |
| Nudge button | Slack webhook, server side |
| Notes and "Cheers to that" | notes entered in `/admin`; cheers counted in D1 |
| Now playing, top artists/tracks (4 weeks, 6 months, 1 year) | Spotify |
| Favourite films | static list: Primer, Sunshine, Drive, Role Models. Styled title cards, no posters |
| Pi corner | each Pi posts a heartbeat with its own secret token |
| Tic-tac-toe | D1, moves validated on the server. Alex moves by replying 0-8 in Slack, as on the live site. Carry over the live score |

Replace every `[placeholder]` with real data or an honest empty state. Never invent content.

## Integration rules
**Strava.** No Strava API on the public site, with one exception chosen by the owner on 1 January
2027, knowing that Strava's terms limit display of a user's data to that user: the weekly count.
Show only how many runs, rides and gym sessions. Never fetch or show more on the site, leave out
virtual and private activities, and cache for 15 minutes. Show no routes or start times, and places
only by county and country.

**Spotify.** Needs Premium. Check each endpoint is still available in Development Mode.
Follow attribution rules. Refresh token stored as a secret. Cache responses. Do not store plays.
The refresh token expires six months after authorising: alert on Slack, as the live site does.

**Slack.** Incoming requests (moves, bests command) must have a valid Slack signature, and
only the owner's Slack user ID may act.

**Rate limits.** Nudge: one per visitor per 10 minutes, no daily cap for now. Limit cheers,
game moves and heartbeats too.

**Pi heartbeat.** Show temperature, CPU, memory, disk, uptime, load, last seen. Never expose
IP addresses or hostnames. Mark offline after 3 missed heartbeats.

**Admin.** Cloudflare Access on `/admin` and its API routes, including preview URLs.
The Function also verifies the Access token.

## Later, not in this rebuild
- AC AI chatbot (`/ai`): left out until the owner rebuilds it on a Raspberry Pi.
- Health check page: left out until the Pis are set up.

## Phases
1. Audit the existing code and Pages settings into `docs/AUDIT.md`. Flag exposed keys.
2. Scaffold, design tokens, nav, all five pages with static data.
3. `/admin`, This week, Notes, cheers, nudge, bests Slack command.
4. Spotify.
5. Tic-tac-toe, Pi corner.
6. Tests, security headers, accessibility, performance, launch checklist.

## Done when
- Matches the design on desktop and works on a 360px phone
- Text readable with JavaScript off
- Every widget survives its source being down
- No secrets in the repo or client bundle
- Lighthouse 90+ on mobile for performance and accessibility
