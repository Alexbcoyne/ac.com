# Setup

What has to be done in Cloudflare and Slack by hand. Preview and production each need their own
database and secrets. Never paste a secret into the repo or a chat.

## Now, for the preview
1. **Build command.** Workers & Pages > `ac-com` > Settings > Build configuration:
   `[ ! -f astro.config.mjs ] || npm run build`. Leave the other fields blank.
2. **Databases.** Storage & databases > D1: create `ac-com-preview` and `ac-com`. In each, open
   Console, paste all of `migrations/0001_init.sql` and run it once. The two database IDs are not
   secret: they go in `wrangler.jsonc`, as `DB` under `env.preview` and `env.production`.
3. **Sign-in for previews.** Settings > General > Restrict previews. Then in Zero Trust > Access
   controls > Applications, open that application and copy its Audience (AUD) tag.
4. **Preview secrets.** Settings > Variables and secrets > Preview, all as type Secret:

| Name | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `https://<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | the AUD tag from step 3 |
| `SLACK_WEBHOOK_URL` | the Slack webhook the site uses today |

## At launch, for production
1. **Sign-in for `/admin`.** Zero Trust > Access controls > Applications: add a self-hosted application
   for `alexandercoyne.com`, path `admin`, with an Allow policy for your email only. It covers
   everything under `/admin`, including the admin API. Its AUD tag goes in production's `ACCESS_AUD`.
2. **Production secrets.** The three above, plus:
   - `SLACK_SIGNING_SECRET`: Slack app > Basic Information.
   - `SLACK_USER_ID`: Slack profile > Copy member ID.
3. **The `/best` command.** Slack app > Slash Commands > Create: command `/best`, request URL
   `https://alexandercoyne.com/api/slack/best`, then reinstall the app. It can't be tried on a preview,
   because the preview's sign-in page stops Slack.

## How it behaves
- `/admin` refuses everyone if `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` is missing or wrong.
- Visitor addresses are stored only as salted hashes, for 10 minutes (nudge) or a day (cheers). Expired
  ones are removed the next time anyone presses a button.
- If the database is down, pages still load, with the built-in bests and a short message elsewhere.
