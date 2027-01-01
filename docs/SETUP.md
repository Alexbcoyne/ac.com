# Setup

What has to be done in Cloudflare and Slack by hand. Preview and production each need their own
database and secrets. Never paste a secret into the repo or a chat.

## Now, for the preview
1. **Build command.** Workers & Pages > `ac-com` > Settings > Build configuration:
   `[ ! -f astro.config.mjs ] || npm run build`. Leave the other fields blank.
2. **Databases.** Storage & databases > D1: create `ac-com-preview` and `ac-com`. In each, open
   Console, paste all of `migrations/0001_init.sql` and run it once. `wrangler.jsonc` connects both
   as `DB`, so don't add bindings in the dashboard.
3. **Sign-in for previews.** Settings > General > Restrict previews. Then in Zero Trust > Access
   controls > Applications, open that application and copy its Audience (AUD) tag.
4. **Preview secrets.** Settings > Variables and secrets > Preview, all as type Secret:

| Name | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `https://<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | the AUD tag from step 3 |
| `SLACK_WEBHOOK_URL` | the Slack webhook the site uses today |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REFRESH_TOKEN` | the same as production |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | from the app in the Spotify developer dashboard |
| `SPOTIFY_REFRESH_TOKEN` | see "Spotify sign-in" below |
| `SLACK_HEALTH_WEBHOOK_URL` | optional: where to say that Spotify has signed the site out |
| `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`, `SLACK_USER_ID` | the same as production, for tic-tac-toe. The channel must be its ID, which starts with C, not its name |

## At launch, for production
1. **Sign-in for `/admin`.** Zero Trust > Access controls > Applications: add a self-hosted application
   for `alexandercoyne.com`, path `admin`, with an Allow policy for your email only. It covers
   everything under `/admin`, including the admin API. Its AUD tag goes in production's `ACCESS_AUD`.
2. **Production secrets.** All of the above, plus the one below. The Strava ones,
   `SPOTIFY_CLIENT_ID` and the three tic-tac-toe ones are saved as Text today: change them to Secret, or
   they stop applying. Spotify's
   `REFRESH_TOKEN` is now called `SPOTIFY_REFRESH_TOKEN`, so add it under the new name.
   - `SLACK_SIGNING_SECRET`: Slack app > Basic Information.
3. **The `/best` command.** Slack app > Slash Commands > Create: command `/best`, request URL
   `https://alexandercoyne.com/api/slack/best`, then reinstall the app. It can't be tried on a preview,
   because the preview's sign-in page stops Slack.
4. **Tic-tac-toe.** The Slack app keeps sending replies to the same address, so nothing changes there.
   Without `SLACK_SIGNING_SECRET`, Alex's replies are refused. Just before launch, check the score on the
   live site. If it is no longer Alex 3, World 0, Draws 5, change `START` in `server/game.ts`.

## How it behaves
- On a preview, a tic-tac-toe move posts to the real Slack channel, but the reply goes to the live site's
  game, because the preview's sign-in page stops Slack. So don't reply to those.
- A finished game stays up for 10 seconds, then the board clears by itself. If Slack refuses the message
  about a move, the move is taken back so the game can't get stuck.
- Changed secrets only apply to new deployments. For Preview, retry the newest deployment on the `rebuild`
  branch. Until launch, don't retry one on `main`: it fails with `Output directory "dist" not found`. The
  live site stays up when that happens.
- The weekly count comes from Strava and is cached for 15 minutes. If Strava fails, the last count is
  used for up to a day, then the page says Strava can't be reached.
- If Strava replaces the refresh token, the new one is kept in the database, encrypted. Preview and
  production share one token, so if one of them loses access, save a new token in both.
- `/admin` refuses everyone if `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` is missing or wrong.
- Visitor addresses are stored only as salted hashes, for 10 minutes (nudge) or a day (cheers). Expired
  ones are removed the next time anyone presses a button.
- If the database is down, pages still load, with the built-in bests and a short message elsewhere.

## Connecting a Raspberry Pi
After launch, on each Pi. The preview's sign-in page stops them too.

1. Make a token: `openssl rand -hex 32`. Save it in Cloudflare as the secret `PI1_TOKEN` or `PI2_TOKEN`,
   then redeploy.
2. On the Pi, save the same token where only you can read it:
   `mkdir -p ~/.config && (umask 077; cat > ~/.config/ac-heartbeat)`, paste it, press Return, then Ctrl-D.
3. Copy `pi/heartbeat.py` to the Pi's home folder. `python3 ~/heartbeat.py --show` prints what it would
   send, and `python3 ~/heartbeat.py` sends it. No message means it worked.
4. Run `crontab -e` and add `* * * * * /usr/bin/python3 $HOME/heartbeat.py`

Each Pi reports once a minute and shows as offline after three missed reports. Only the latest report is
kept: temperature, CPU, memory, disk, uptime and load. The site ignores anything else it is sent.

## Spotify sign-in
Needed once per environment, then every six months, when Spotify signs the site out. Needs only a
browser and a terminal with `curl`.

1. In the Spotify developer dashboard, check that the app's Redirect URIs include
   `http://127.0.0.1:8888/callback`.
2. Open this in a browser with the client ID filled in, and approve:
   `https://accounts.spotify.com/authorize?response_type=code&client_id=YOUR_CLIENT_ID&redirect_uri=http%3A%2F%2F127.0.0.1%3A8888%2Fcallback&scope=user-read-currently-playing%20user-read-recently-played%20user-top-read`
3. The next page fails to load, as expected. Copy what follows `code=` in the address bar.
4. Within a few minutes, run this, and paste the client secret when it asks for a password:
   `curl -u "YOUR_CLIENT_ID" -d grant_type=authorization_code -d redirect_uri=http://127.0.0.1:8888/callback -d code="PASTE_CODE" https://accounts.spotify.com/api/token`
5. Save the `refresh_token` from the answer as the secret `SPOTIFY_REFRESH_TOKEN`, then redeploy.

With Node installed, `scripts/spotify-auth.mjs` does steps 2 to 4.

- Answers from Spotify are kept only in Cloudflare's cache: 30 seconds for the song (2 minutes if
  Spotify fails), 6 hours for the top lists (24 if it fails). Nothing played goes in the database.
- The visitor's browser loads album covers from Spotify's image host. Allow it in the phase 6 headers.
