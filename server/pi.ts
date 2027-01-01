import { PIS, piPanel, type Beat, type PiId } from '../src/lib/pi';
import type { Env } from './env';

const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Which Pi a token belongs to. Hashes are compared in full, so timing gives nothing away. */
export async function whichPi(env: Env, header: string | null): Promise<PiId | null> {
  const given = /^Bearer (\S{32,200})$/.exec(header ?? '')?.[1];
  if (!given) return null;
  const hash = await digest(given);
  let found: PiId | null = null;
  for (const [id, token] of [['pi1', env.PI1_TOKEN], ['pi2', env.PI2_TOKEN]] as const) {
    if (!token) continue;
    const other = await digest(token);
    if (hash.reduce((diff, byte, i) => diff | (byte ^ other[i]), 0) === 0) found = id;
  }
  return found;
}

/** Keep only the numbers we show, or null if any is missing or makes no sense. */
export function checkBeat(data: Record<string, unknown> | null, at: number): Beat | null {
  const number = (value: unknown, min: number, max: number) =>
    typeof value === 'number' && value >= min && value <= max ? Math.round(value * 100) / 100 : NaN;
  const load = Array.isArray(data?.load) && data.load.length === 3 ? data.load.map((n) => number(n, 0, 1000)) : [NaN];
  const beat = {
    at,
    temp: number(data?.temp, -40, 150),
    cpu: number(data?.cpu, 0, 100),
    memory: number(data?.memory, 0, 100),
    disk: number(data?.disk, 0, 100),
    uptime: number(data?.uptime, 0, 1e9),
    load: load as Beat['load'],
  };
  return [beat.temp, beat.cpu, beat.memory, beat.disk, beat.uptime, ...load].some(Number.isNaN) ? null : beat;
}

/** Save a report. False if the same Pi reported less than 20 seconds ago. */
export async function saveBeat(db: D1Database, id: PiId, beat: Beat): Promise<boolean> {
  const saved = await db
    .prepare("INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2 WHERE json_extract(value, '$.at') <= ?3")
    .bind(id, JSON.stringify(beat), beat.at - 20)
    .run();
  return saved.meta.changes > 0;
}

/** Both Pis' panels, ready for the page. */
export async function piPanels(db: D1Database, now = Math.floor(Date.now() / 1000)): Promise<Record<PiId, string>> {
  const { results } = await db.prepare("SELECT name, value FROM settings WHERE name IN ('pi1', 'pi2')").all<{ name: string; value: string }>();
  const beats = new Map(results.map((r) => [r.name, JSON.parse(r.value) as Beat]));
  return Object.fromEntries(PIS.map(([id, name]) => [id, piPanel(name, beats.get(id) ?? null, now)])) as Record<PiId, string>;
}
