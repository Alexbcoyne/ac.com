# Audit of the current site

Done 1 January 2027, against `main` at `e648060`. "Live" means checked on
alexandercoyne.com. "Inferred" means worked out from the repo or the live site, and still to be
confirmed in the Cloudflare dashboard.

## Summary
- No real keys found anywhere in the git history.
- This repo feeds two Pages projects. The rebuild must not break the second one.
- Live and preview share build settings, so switching to an Astro build needs care.

## What exists

| Feature | Files | State | In the rebuild |
|---|---|---|---|
| Home page | `index.html`, `style.css`, `portrait.jpg`, `no-music.png` | Live, working | Replaced |
| Spotify | `functions/api/spotify.js`, `spotify/*`, `spotify-auth.js`, `scripts/spotify-auth.mjs` | Live, working | Kept, rewritten in phase 4 |
| Strava latest run and streaks | `functions/api/strava.js` | Live, working | Removed (API terms) |
| Tic-tac-toe | `functions/api/tictactoe.js`, `tictactoe/*`, `slack/tictactoe-webhook.js` | Live; page loads, Slack replies not tested | Kept, moved to D1 in phase 5 |
| Ping Alex | `functions/api/slack/ping-alex.js` | Live, in use | Becomes the nudge in phase 3 |
| AC AI | `ai/index.html`, `functions/api/ai/*` | Live page, API returns 502: Pi disconnected | Left out for now |
| Health check | `health-check.html`, `functions/api/health-*` | Live, working | Left out for now |
| Bar templates | `templates/index.html`, `functions/templates/[[path]].js` | Separate site, see below | Removed at the owner's request |

Tests: 6 Spotify tests pass. 6 older Strava and Slack tests fail because they expect behaviour the
code no longer has. They go when the code they cover goes.

### Tic-tac-toe behaviour to keep
- One shared game. The World is O and moves first; Alex is X.
- A visitor's move posts the board to Slack. Alex replies with a single digit, 0-8.
- The score carries over between games. It was Alex 3, World 0, Draws 5 on audit day.
- After a game ends, an open browser resets it 10 seconds later. With no page open it never
  resets, so the rebuild should reset on the server.

## Cloudflare Pages

| Setting | `ac-com` | `ac-templates` |
|---|---|---|
| Domain | alexandercoyne.com | templates.alexandercoyne.com (from a code comment) |
| Deploys from | this repo, including branches | this repo, including branches |
| Production branch | `main` | `main` (inferred) |
| Build command | blank | not checked |
| Output folder | blank, so the repo root | not checked |
| Root folder | blank | not checked |

The `ac-com` column was confirmed from the dashboard on 1 January 2027. `ac-templates` is being
retired: its files are gone from `rebuild`, and the owner deletes the Cloudflare project and its
DNS record.

### Variables the code reads
Names only. Whether each is set, and for which environment, is to confirm.

| Name | Used by | In the rebuild |
|---|---|---|
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Spotify | Keep |
| `REFRESH_TOKEN` | Spotify | Renamed `SPOTIFY_REFRESH_TOKEN` |
| `SLACK_WEBHOOK_URL`, `SLACK_HEALTH_WEBHOOK_URL` | Ping, alerts | Keep both: the first for the nudge, the second for the Spotify sign-in alert |
| `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`, `SLACK_USER_ID` | Tic-tac-toe | Keep |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REFRESH_TOKEN` | Strava | Keep, for the weekly count |
| `PI_AI_HOST`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`, `AC_AI_API_KEY` | AC AI | Remove at launch |
| `TICTACTOE_KV` (KV binding) | Tic-tac-toe | Remove at launch. The rebuild starts from its score |
| `HEALTH_TOGGLE_KV` (KV binding) | Health check | Remove at launch |

New: `SLACK_SIGNING_SECRET`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `PI1_TOKEN`, `PI2_TOKEN`, a D1
database and a cache KV namespace, each separately for preview and production.

### Switching to an Astro build without breaking `main`
The build command and output folder in the dashboard apply to every branch. Proposal:

1. Set the `ac-com` build command to `[ ! -f astro.config.mjs ] || npm run build`. On `main` this
   runs nothing.
2. Leave the dashboard output folder alone, and set `pages_build_output_dir = "dist"` in a
   Wrangler config file on `rebuild`.

**Found on 1 January 2027:** with a build command set and the output folder blank, Cloudflare looks for
`dist`, so any new build of the old `main` fails. The live site stays on its last good deployment, and
the rebuild isn't affected. If the old site needs a fix before launch, sort this out first.

With that file, bindings and plain variables are set in the file instead of the dashboard for
builds from that branch. Secrets stay in the dashboard.

At launch this applies to production too. Plain "Text" variables set in the dashboard stop applying,
and so does the KV binding. Several are set as Text today, including `SLACK_BOT_TOKEN`. Before
merging, save every variable the rebuild keeps as a Secret, and list the bindings in the file.

## Map data
`src/data/counties.json` is a simplified drawing of the 32 counties. The Republic comes from Ordnance
Survey Ireland (CC BY 4.0) and the outline of the North from OSNI (Open Government Licence), both
through github.com/brendanjodowd/maps. The county lines inside the North are approximate: they group
Natural Earth districts (public domain), split along the Lagan and the Newry canal. 41 northern towns
were checked to fall in the right county. Swap in OSNI's own county boundaries if the file can be had.

## Security and privacy

### Keys
Scanned every version of every text file in all 164 commits, including the `node_modules` that was
committed for a time on 9 November 2025, for common key formats and hard-coded secrets. Only
placeholders and test values were found. Nothing needs rotating because of the repo.

The repo is public, so everything committed is too, including these docs. A Slack channel ID is
hard-coded in `functions/api/tictactoe.js`. It is not a secret, but it moves to a variable.

### What the rebuild must do
The repo is public, so this lists requirements only. Details of anything still open on the live
site were given to the owner directly.

1. No routes or maps of activities anywhere. The Strava API only for the weekly count (see SPEC).
2. Verify Slack's signature and the sender's user ID on every incoming Slack request.
3. Drop `tictactoe/alex-move`. Reset finished games on the server, not from the browser.
4. Validate and rate limit every endpoint that writes or calls out. The nudge takes no text.
5. Publish only `dist/`. Today the whole repo folder is served, including `/README.md` (live).
6. Add a real 404. Today unknown addresses show the home page with status 200 (live).
7. Add a content security policy and frame protection (phase 6).

## Launch checklist seeds
- Redirect or retire `/ai`, `/health-check` and `/health-check.html`.
- Point Slack's event URL at the new endpoint, or keep `/api/slack/tictactoe-webhook`.
- Copy the tic-tac-toe score at switchover.
- Set production secrets before merging.
- Save the variables the rebuild keeps as Secrets, and list bindings in `wrangler.jsonc`.
