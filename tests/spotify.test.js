import { describe, it, expect, vi, beforeEach } from 'vitest';
import { onRequest as nowPlaying } from '../functions/api/spotify.js';
import { onRequest as topTracks } from '../functions/api/spotify/top-tracks.js';
import { onRequest as recentTracks } from '../functions/api/spotify/recent-tracks.js';

const env = { SPOTIFY_CLIENT_ID: 'id', SPOTIFY_CLIENT_SECRET: 'secret', REFRESH_TOKEN: 'refresh', SLACK_WEBHOOK_URL: 'https://slack.test/hook' };
const context = () => ({ env, request: new Request('https://example.test/api') });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

describe('Spotify endpoints', () => {
  let store;
  beforeEach(() => {
    store = new Map();
    global.caches = { default: { match: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); } } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns the current track', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'a' }))
      .mockResolvedValueOnce(json({ item: { name: 'Song', artists: [{ name: 'Band' }] } }));
    const data = await (await nowPlaying(context())).json();
    expect(data.nowPlaying).toMatchObject({ playing: true, title: 'Song', artist: 'Band' });
  });

  it('does not report a failed request as playing', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'a' }))
      .mockResolvedValueOnce(json({ error: {} }, 429));
    const data = await (await nowPlaying(context())).json();
    expect(data.nowPlaying.playing).toBe(false);
  });

  for (const [name, handler] of [['top', topTracks], ['recent', recentTracks]]) {
    it(`passes through ${name} tracks`, async () => {
      global.fetch = vi.fn()
        .mockResolvedValueOnce(json({ access_token: 'a' }))
        .mockResolvedValueOnce(json({ items: [] }));
      expect(await (await handler(context())).json()).toEqual({ items: [] });
    });
  }

  it('alerts Slack once when the refresh token has expired', async () => {
    global.fetch = vi.fn(async (url) =>
      url === env.SLACK_WEBHOOK_URL ? new Response('ok') : json({ error: 'invalid_grant' }, 400));
    const first = await (await topTracks(context())).json();
    await recentTracks(context());
    expect(first.error).toBe('Spotify is temporarily unavailable');
    expect(fetch.mock.calls.filter(([url]) => url === env.SLACK_WEBHOOK_URL)).toHaveLength(1);
  });

  it('does not alert for other token errors', async () => {
    global.fetch = vi.fn(async () => json({ error: 'invalid_client' }, 400));
    await nowPlaying(context());
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
