import { addDays, today, weekStart } from '../src/lib/days';
import type { Kind } from '../src/lib/render';
import type { Env } from './env';

// Only the kinds of session done this week are kept: no names, times, distances or places.

const KINDS: Record<string, Kind> = {
  Run: 'run', TrailRun: 'run',
  Ride: 'ride', GravelRide: 'ride', MountainBikeRide: 'ride', EBikeRide: 'ride', EMountainBikeRide: 'ride',
  WeightTraining: 'gym', Workout: 'gym', Crossfit: 'gym', HighIntensityIntervalTraining: 'gym',
};
const FRESH = 15 * 60;
const USABLE = 24 * 3600;

interface Activity { sport_type?: string; start_date_local?: string; visibility?: string; private?: boolean }
interface Cached { week: string; at: number; kinds: Kind[] }

/** The sessions that count in the week starting `week`. Virtual and private activities don't. */
export function sessionsIn(week: string, activities: Activity[]): Kind[] {
  const end = addDays(week, 7);
  return activities.flatMap((a) => {
    const day = (a.start_date_local ?? '').slice(0, 10);
    const kind = KINDS[a.sport_type ?? ''];
    return kind && day >= week && day < end && !a.private && a.visibility !== 'only_me' ? [kind] : [];
  });
}

const read = (db: D1Database, name: string) =>
  db.prepare('SELECT value FROM settings WHERE name = ?').bind(name).first<string>('value');

const write = (db: D1Database, name: string, value: string) =>
  db.prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2').bind(name, value).run();

// Strava can replace the refresh token at any time. The new one is kept in the database, encrypted
// with the client secret, and tied to the token in the settings so that changing that one wins.
const bytes = (text: string) => new TextEncoder().encode(text);
const toBase64 = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function tokenKey(secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', bytes(`strava-token|${secret}`));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function storedToken(db: D1Database, secret: string, original: string): Promise<string> {
  const saved = await read(db, 'strava_token');
  if (!saved) return original;
  try {
    const [iv, data] = saved.split('.').map(fromBase64);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: bytes(original) }, await tokenKey(secret), data);
    return new TextDecoder().decode(plain);
  } catch {
    return original; // The settings have changed since it was saved.
  }
}

async function saveToken(db: D1Database, secret: string, original: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(original) }, await tokenKey(secret), bytes(token));
  await write(db, 'strava_token', `${toBase64(iv)}.${toBase64(new Uint8Array(data))}`);
}

async function getJson<T>(what: string, url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Strava ${what} answered ${response.status}`);
  return response.json() as Promise<T>;
}

async function fetchWeek(env: Env, db: D1Database, week: string): Promise<Kind[]> {
  const { STRAVA_CLIENT_ID: id, STRAVA_CLIENT_SECRET: secret, STRAVA_REFRESH_TOKEN: original } = env;
  if (!id || !secret || !original) throw new Error('The Strava settings are missing');
  const token = await storedToken(db, secret, original);
  const auth = await getJson<{ access_token: string; refresh_token?: string }>('sign-in', 'https://www.strava.com/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'refresh_token', refresh_token: token }),
  });
  if (auth.refresh_token && auth.refresh_token !== token) await saveToken(db, secret, original, auth.refresh_token);

  // Ask from a day early, then go by the local date, so time zones can't lose a Monday session.
  const after = Date.parse(`${addDays(week, -1)}T00:00:00Z`) / 1000;
  const activities = await getJson<Activity[]>(
    'activities',
    `https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100`,
    { headers: { authorization: `Bearer ${auth.access_token}` } },
  );
  return sessionsIn(week, activities);
}

/** This week's sessions, asking Strava at most every 15 minutes. Throws if there is no usable answer. */
export async function weekKinds(env: Env, db: D1Database, now = Date.now()): Promise<Kind[]> {
  const time = Math.floor(now / 1000);
  const week = weekStart(today(new Date(now)));
  const saved = JSON.parse((await read(db, 'strava_week')) ?? 'null') as Cached | null;
  const cached = saved?.week === week && time - saved.at < USABLE ? saved : null;
  if (cached && time - cached.at < FRESH) return cached.kinds;

  // One request at a time, and a pause after a failure.
  const turn = await db
    .prepare("INSERT INTO settings (name, value) VALUES ('strava_wait', ?1) ON CONFLICT (name) DO UPDATE SET value = ?1 WHERE CAST(value AS INTEGER) <= ?2")
    .bind(String(time + 20), time)
    .run();
  if (turn.meta.changes) {
    try {
      const kinds = await fetchWeek(env, db, week);
      await write(db, 'strava_week', JSON.stringify({ week, at: time, kinds } satisfies Cached));
      return kinds;
    } catch (e) {
      console.error('Strava failed:', e);
      await write(db, 'strava_wait', String(time + 300));
    }
  }
  if (cached) return cached.kinds;
  throw new Error('No Strava count for this week');
}
