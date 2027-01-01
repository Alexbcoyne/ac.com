import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { onRequestGet as nowPlaying } from '../functions/api/now-playing';
import { spotify, toTrack } from '../server/spotify';
import { nowPanel, topPanels, type Top } from '../src/lib/music';

const SITE = 'https://alexandercoyne.com';
const ALERTS = 'https://slack.test/alerts';
const MIN = 60_000;
const schema = readFileSync('migrations/0001_init.sql', 'utf8').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);
let platform: Awaited<ReturnType<typeof getPlatformProxy>>;
let db: any;
let cache: Map<string, { text: string; until: number }>;
let env: any;

beforeAll(async () => {
  platform = await getPlatformProxy({ configPath: 'tests/wrangler.jsonc', persist: false });
  db = platform.env.DB;
});
afterAll(() => platform.dispose());
beforeEach(async () => {
  for (const t of ['sessions', 'notes', 'bests', 'limits', 'settings']) await db.prepare(`DROP TABLE IF EXISTS ${t}`).run();
  await db.batch(schema.map((s) => db.prepare(s)));
  vi.restoreAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-01T12:00:00Z') });
  cache = new Map();
  vi.stubGlobal('caches', { default: {
    match: async (key: string) => {
      const hit = cache.get(key);
      return hit && hit.until > Date.now() ? new Response(hit.text) : undefined;
    },
    put: async (key: string, r: Response) => {
      const age = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control')!)![1]);
      cache.set(key, { text: await r.text(), until: Date.now() + age * 1000 });
    },
  } });
  env = { DB: db, SPOTIFY_CLIENT_ID: 'id', SPOTIFY_CLIENT_SECRET: 'client-secret', SPOTIFY_REFRESH_TOKEN: 'first', SLACK_HEALTH_WEBHOOK_URL: ALERTS };
});
afterEach(() => vi.useRealTimers());

const song = (name = 'Song', extra = {}) => ({
  name, type: 'track', external_urls: { spotify: `https://open.spotify.com/track/${name}` },
  artists: [{ name: 'Band', external_urls: { spotify: 'https://open.spotify.com/artist/b' } }],
  album: { name: 'Album', images: [{ url: 'https://i.test/640', width: 640 }, { url: 'https://i.test/300', width: 300 }, { url: 'https://i.test/64', width: 64 }] },
  ...extra,
});
type Answers = { token?: () => Response; now?: () => Response; recent?: () => Response; top?: (url: URL) => Response };
function fake(answers: Answers) {
  const calls: { url: string; body: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url: url.href, body: String(init?.body ?? '') });
    if (url.href === ALERTS) return new Response('ok');
    if (url.pathname === '/api/token') return answers.token?.() ?? Response.json({ access_token: 'a' });
    if (url.pathname.endsWith('currently-playing')) return answers.now?.() ?? new Response(null, { status: 204 });
    if (url.pathname.endsWith('recently-played')) return answers.recent?.() ?? Response.json({ items: [] });
    return answers.top?.(url) ?? Response.json({ items: [] });
  });
  return calls;
}
const count = (calls: { url: string }[], part: string) => calls.filter((c) => c.url.includes(part)).length;
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('now playing', () => {
  it('shows the song, and asks at most every 30 seconds', async () => {
    const calls = fake({ now: () => Response.json({ is_playing: true, item: song() }) });
    const now = await spotify(env, SITE).now();
    expect(now).toMatchObject({ playing: true, track: { name: 'Song', cover: 'https://i.test/300' } });
    later(29_000);
    await spotify(env, SITE).now();
    expect(count(calls, 'currently-playing')).toBe(1);
    later(2_000);
    await spotify(env, SITE).now();
    expect(count(calls, 'currently-playing')).toBe(2);
  });
  it('shows the last song when nothing, a paused song or a podcast is on', async () => {
    const recent = () => Response.json({ items: [{ track: song('Local', { external_urls: {} }) }, { track: song('Earlier') }] });
    for (const now of [() => new Response(null, { status: 204 }), () => Response.json({ is_playing: false, item: song() }), () => Response.json({ is_playing: true, item: null })]) {
      cache.clear();
      fake({ now, recent });
      expect(await spotify(env, SITE).now()).toMatchObject({ playing: false, track: { name: 'Earlier' } });
    }
  });
  it('copes with nothing ever played', async () => {
    fake({});
    expect(await spotify(env, SITE).now()).toEqual({ playing: false, track: null });
  });
  it('keeps the last answer for two minutes if Spotify fails, then gives up', async () => {
    let up = true;
    const calls = fake({ now: () => (up ? Response.json({ is_playing: true, item: song() }) : new Response('', { status: 500 })) });
    await spotify(env, SITE).now();
    up = false;
    later(40_000);
    expect((await spotify(env, SITE).now()).track?.name).toBe('Song');
    later(40_000);
    await spotify(env, SITE).now();
    expect(count(calls, 'currently-playing')).toBe(2);
    later(60_000);
    await expect(spotify(env, SITE).now()).rejects.toThrow();
  });
  it('waits as long as Spotify asks', async () => {
    const calls = fake({ now: () => new Response('', { status: 429, headers: { 'retry-after': '600' } }) });
    await expect(spotify(env, SITE).now()).rejects.toThrow();
    later(9 * MIN);
    await expect(spotify(env, SITE).now()).rejects.toThrow();
    expect(count(calls, 'currently-playing')).toBe(1);
    later(2 * MIN);
    await expect(spotify(env, SITE).now()).rejects.toThrow();
    expect(count(calls, 'currently-playing')).toBe(2);
  });
  it('asks once when two people arrive together', async () => {
    const calls = fake({ now: () => Response.json({ is_playing: true, item: song() }) });
    const first = spotify(env, SITE).now();
    await new Promise((done) => setTimeout(done, 1));
    expect((await spotify(env, SITE).now()).track?.name).toBe('Song');
    await first;
    expect(count(calls, 'currently-playing')).toBe(1);
  });
  it('answers the page, or says it is down', async () => {
    fake({ now: () => Response.json({ is_playing: true, item: song() }) });
    const ask = (e: object) => (nowPlaying as any)({ request: new Request(`${SITE}/api/now-playing`), env: e });
    expect((await (await ask(env)).json()).text).toContain('Now playing');
    cache.clear();
    const down = await ask({});
    expect(down.status).toBe(503);
    expect(await down.text()).not.toMatch(/settings|token/i);
  });
});

describe('top artists and tracks', () => {
  it('gets five of each for three ranges with one sign-in, and keeps them six hours', async () => {
    const calls = fake({ top: (url) => Response.json({ items: [song(url.searchParams.get('time_range')!)] }) });
    const top = await spotify(env, SITE).top();
    expect([top.artists['4w'][0].name, top.tracks['6m'][0].name, top.tracks['1y'][0].name]).toEqual(['short_term', 'medium_term', 'long_term']);
    expect([count(calls, '/top/'), count(calls, '/api/token')]).toEqual([6, 1]);
    later(5 * 60 * MIN);
    await spotify(env, SITE).top();
    expect(calls).toHaveLength(7);
  });
  it('puts nothing that was played in the database', async () => {
    fake({ top: () => Response.json({ items: [song('Secret tune')] }), now: () => Response.json({ is_playing: true, item: song('Secret tune') }) });
    await spotify(env, SITE).top();
    await spotify(env, SITE).now();
    expect(JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results)).not.toContain('Secret tune');
  });
});

describe('signing in', () => {
  it('keeps a replaced token, encrypted, until the setting changes', async () => {
    const calls = fake({ token: () => Response.json({ access_token: 'a', refresh_token: 'second-token' }) });
    for (const t of ['first', 'first', 'new-setting']) {
      await spotify({ ...env, SPOTIFY_REFRESH_TOKEN: t }, SITE).now();
      later(MIN);
    }
    expect(calls.filter((c) => c.body).map((c) => new URLSearchParams(c.body).get('refresh_token'))).toEqual(['first', 'second-token', 'new-setting']);
    expect(JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results)).not.toContain('second-token');
  });
  it('sends one alert a day when the sign-in has run out, and none for other errors', async () => {
    let reason = 'invalid_client';
    const calls = fake({ token: () => Response.json({ error: reason }, { status: 400 }) });
    const tries = async () => {
      await expect(spotify(env, SITE).now()).rejects.toThrow();
      later(2 * MIN);
    };
    await tries();
    expect(count(calls, ALERTS)).toBe(0);
    reason = 'invalid_grant';
    await tries();
    await tries();
    expect(count(calls, ALERTS)).toBe(1);
    later(24 * 60 * MIN);
    await tries();
    expect(count(calls, ALERTS)).toBe(2);
  });
});

describe('the music section', () => {
  const nasty = '<script>"&';
  it('escapes names and drops links that are not https', () => {
    const [track] = toTrack(song(nasty, { artists: [{ name: nasty, external_urls: { spotify: 'javascript:alert(1)' } }], external_urls: { spotify: 'https://open.spotify.com/track/1' } }));
    const html = nowPanel({ playing: true, track });
    expect(html).not.toMatch(/<script|javascript:/);
    expect(html).toContain('&lt;script&gt;&quot;&amp;');
    expect(toTrack(song('x', { external_urls: { spotify: 'javascript:alert(1)' } }))).toEqual([]);
  });
  it('carries the logo and links everything back', () => {
    const [track] = toTrack(song());
    const none = { '4w': [], '6m': [], '1y': [] };
    const top: Top = { artists: { ...none, '4w': track.artists }, tracks: { ...none, '4w': [track] } };
    for (const html of [nowPanel({ playing: false, track }), topPanels(top)]) expect(html).toContain('/spotify-logo.svg');
    expect(topPanels(top)).toContain('href="https://open.spotify.com/track/Song"');
    expect(topPanels(top)).toContain('Not enough listening yet.');
    expect(topPanels()).not.toContain('type="radio"');
  });
});
