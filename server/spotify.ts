import type { Artist, Now, RangeId, Top, Track } from '../src/lib/music';
import type { Env } from './env';
import { post } from './slack';
import { saveToken, storedToken, takeTurn } from './tokens';

// Spotify allows its content to be kept only briefly, so answers live in Cloudflare's cache, which
// drops them by itself. Nothing about what was played goes in the database.

const MINUTE = 60;
const HOUR = 3600;
const SPANS: Record<RangeId, string> = { '4w': 'short_term', '6m': 'medium_term', '1y': 'long_term' };

interface RawArtist { name?: string; external_urls?: { spotify?: string } }
interface RawTrack extends RawArtist {
  type?: string;
  artists?: RawArtist[];
  album?: { name?: string; images?: { url?: string; width?: number | null }[] };
}
interface Entry<T> { at: number; next: number; busy?: boolean; value?: T }

class Refused extends Error {
  constructor(what: string, status: number, readonly pause = MINUTE) {
    super(`Spotify ${what} answered ${status}`);
  }
}

const safe = (url?: string) => (url?.startsWith('https://') ? url : undefined);

function toArtist(raw: RawArtist): Artist[] {
  return raw.name ? [{ name: raw.name, url: safe(raw.external_urls?.spotify) }] : [];
}

/** A track we can show and link to. Podcasts, adverts and local files aren't. */
export function toTrack(raw?: RawTrack | null): Track[] {
  const url = safe(raw?.external_urls?.spotify);
  if (!raw?.name || !url || (raw.type && raw.type !== 'track')) return [];
  const images = (raw.album?.images ?? []).filter((i) => safe(i.url));
  const big = images.filter((i) => (i.width ?? 0) >= 240).sort((a, b) => a.width! - b.width!)[0];
  return [{ name: raw.name, url, artists: (raw.artists ?? []).flatMap(toArtist), album: raw.album?.name, cover: (big ?? images[0])?.url }];
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Ask at most once every `fresh` seconds, and use an old answer for up to `usable` seconds if asking fails. */
async function cached<T>(site: string, name: string, fresh: number, usable: number, load: () => Promise<T>): Promise<T> {
  const key = new URL(`/_cache/spotify-${name}`, site).href;
  const now = () => Math.floor(Date.now() / 1000);
  const read = async () => (await (await caches.default.match(key))?.json()) as Entry<T> | undefined;
  const write = (entry: Entry<T>, seconds: number) =>
    caches.default.put(key, Response.json(entry, { headers: { 'cache-control': `max-age=${Math.max(1, seconds)}` } }));

  let saved = await read();
  // Someone else is asking: give them a moment.
  for (let i = 0; i < 8 && saved?.busy && saved.value === undefined && now() < saved.next; i++) {
    await wait(300);
    saved = await read();
  }
  const time = now();
  const old = saved && saved.value !== undefined && time - saved.at < usable ? { at: saved.at, value: saved.value } : { at: 0 };
  const keep = Math.max(0, old.at + usable - time);
  if (!saved || time >= saved.next) {
    await write({ ...old, next: time + 10, busy: true }, Math.max(10, keep));
    try {
      const value = await load();
      await write({ at: time, next: time + fresh, value }, usable);
      return value;
    } catch (e) {
      console.error('Spotify failed:', e);
      const pause = e instanceof Refused ? e.pause : MINUTE;
      await write({ ...old, next: time + pause }, Math.max(pause, keep));
    }
  }
  if (old.value !== undefined) return old.value;
  throw new Error(`Nothing from Spotify for ${name}`);
}

async function signIn(env: Env): Promise<string> {
  const { DB: db, SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: original } = env;
  if (!db || !id || !secret || !original) throw new Error('The Spotify settings are missing');
  const token = await storedToken(db, 'spotify', secret, original);
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token }),
    signal: AbortSignal.timeout(8000),
  });
  const answer = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (answer.error === 'invalid_grant') await askForSignIn(env, db).catch((e) => console.error('Spotify alert failed:', e));
  if (!response.ok || !answer.access_token) throw new Refused(`sign-in (${answer.error ?? 'no reason'})`, response.status);
  if (answer.refresh_token && answer.refresh_token !== token) await saveToken(db, 'spotify', secret, original, answer.refresh_token);
  return answer.access_token;
}

/** Sign-ins run out after six months. Say so in the alerts channel, once a day at most. */
async function askForSignIn(env: Env, db: D1Database) {
  if (!env.SLACK_HEALTH_WEBHOOK_URL) return;
  if (await takeTurn(db, 'spotify_alert', Math.floor(Date.now() / 1000), 24 * HOUR))
    await post(env.SLACK_HEALTH_WEBHOOK_URL, 'Spotify has signed the site out, as it does every six months. To reconnect it, follow "Spotify sign-in" in docs/SETUP.md.');
}

/** Spotify for one request, signing in only if something has to be asked. */
export function spotify(env: Env, site: string) {
  let token: Promise<string> | undefined;
  const ask = async <T>(path: string): Promise<T | null> => {
    token ??= signIn(env);
    const response = await fetch(`https://api.spotify.com/v1/me/${path}`, {
      headers: { authorization: `Bearer ${await token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 204) return null;
    if (!response.ok) {
      const pause = Number(response.headers.get('retry-after')) || MINUTE;
      throw new Refused(path.split('?')[0], response.status, Math.min(Math.max(pause, MINUTE), HOUR));
    }
    return response.json() as Promise<T>;
  };

  const loadNow = async (): Promise<Now> => {
    const current = await ask<{ is_playing?: boolean; item?: RawTrack | null }>('player/currently-playing');
    const [playing] = current?.is_playing ? toTrack(current.item) : [];
    if (playing) return { playing: true, track: playing };
    const recent = await ask<{ items?: { track?: RawTrack }[] }>('player/recently-played?limit=5');
    return { playing: false, track: (recent?.items ?? []).flatMap((i) => toTrack(i.track))[0] ?? null };
  };

  const loadTop = async (): Promise<Top> => {
    const list = async <T>(kind: 'artists' | 'tracks', read: (raw: RawTrack) => T[]) => {
      const spans = Object.entries(SPANS) as [RangeId, string][];
      const lists = await Promise.all(spans.map(async ([id, span]) => {
        const answer = await ask<{ items?: RawTrack[] }>(`top/${kind}?time_range=${span}&limit=5`);
        return [id, (answer?.items ?? []).flatMap(read)] as const;
      }));
      return Object.fromEntries(lists) as Record<RangeId, T[]>;
    };
    const [artists, tracks] = await Promise.all([list('artists', toArtist), list('tracks', toTrack)]);
    return { artists, tracks };
  };

  return {
    now: () => cached(site, 'now', 30, 2 * MINUTE, loadNow),
    top: () => cached(site, 'top', 6 * HOUR, 24 * HOUR, loadTop),
  };
}
