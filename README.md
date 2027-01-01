# alexandercoyne.com

My personal site: training, music, films, notes, Raspberry Pis and a game of tic-tac-toe against the world.

## How it's built
- Astro and TypeScript, served by Cloudflare Pages
- Pages Functions in `functions/`, with shared code in `server/`
- D1 for notes, personal bests, the game and the Pis' latest readings
- Strava for the weekly count, Spotify for music, Slack for nudges, moves and the `/best` command

Every page reads without JavaScript, and every live part has a fallback for when its source is down.

## Working on it
```bash
npm install
npm run dev     # pages only
npm run check   # types
npm test
npm run build
```

To run the whole site with its Functions and a local database, copy `.dev.vars.example` to `.dev.vars`, then:

```bash
npx wrangler d1 migrations apply DB --local
npx wrangler pages dev
```

Pushing to `main` publishes the site. Any other branch gets a preview.

## Docs
- [Spec](docs/SPEC.md)
- [Setup](docs/SETUP.md): accounts, secrets, launch and how things behave
- [Audit](docs/AUDIT.md): the old site, and where the map data comes from
