import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { onRequestPost as cheers } from '../functions/api/cheers';
import { onRequestPost as nudge } from '../functions/api/nudge';
import { onRequestPost as best } from '../functions/api/slack/best';
import { signedIn } from '../server/access';
import { bestCommand } from '../server/best-command';
import { claim, visitorAddress } from '../server/limits';
import { bestEntries, checkNote } from '../server/store';
import { sessionsIn, weekKinds } from '../server/strava';
import bestsJson from '../src/data/bests.json';
import { bestsTable, parseTime } from '../src/lib/bests';
import { isDay, today, weekStart } from '../src/lib/days';
import { latestNote, notesList, weekText } from '../src/lib/render';

const SITE = 'https://alexandercoyne.com';
const schema = readFileSync('migrations/0001_init.sql', 'utf8').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);
let platform: Awaited<ReturnType<typeof getPlatformProxy>>;
let db: any;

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
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const call = (fn: any, request: Request, env: object): Promise<Response> => fn({ request, env });
const press = (path: string, body?: unknown, ip = '203.0.113.1', origin = SITE) =>
  new Request(SITE + path, {
    method: 'POST',
    headers: { origin, 'cf-connecting-ip': ip },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('days', () => {
  it('uses the date in Dublin and weeks that start on Monday', () => {
    expect(today(new Date('2027-07-01T23:30:00Z'))).toBe('2027-07-02');
    expect(today(new Date('2027-01-01T23:30:00Z'))).toBe('2027-01-01');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-04');
    expect(isDay('2027-02-30')).toBe(false);
  });
});

describe('this week', () => {
  const NOW = Date.parse('2027-01-01T12:00:00Z');
  const MIN = 60_000;
  const env = { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'client-secret', STRAVA_REFRESH_TOKEN: 'first' };
  const act = (sport_type: string, day: string, extra = {}) => ({ sport_type, start_date_local: `${day}T07:00:00Z`, name: 'Secret route', ...extra });
  const strava = (activities: () => object[], refresh = 'first') => {
    const calls: { url: string; body: string }[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body ?? '') });
      return Response.json(String(url).includes('/oauth/') ? { access_token: 'a', refresh_token: refresh } : activities());
    });
    return calls;
  };

  it('counts Monday to Sunday, two in a day as two, and skips virtual and private', () => {
    const kinds = sessionsIn('2026-12-28', [
      act('Run', '2026-12-27'), act('Run', '2026-12-28'), act('WeightTraining', '2026-12-28'), act('WeightTraining', '2027-01-03'),
      act('Run', '2027-01-04'), act('VirtualRide', '2027-01-01'), act('Walk', '2027-01-01'), act('Ride', '2027-01-01', { visibility: 'only_me' }),
    ]);
    expect(weekText(kinds)).toBe('So far on Strava: 1 run, 2 gym sessions. Week done.');
  });
  it('asks Strava every 15 minutes at most, and keeps only the kinds', async () => {
    const calls = strava(() => [act('Run', '2026-12-30')]);
    expect(await weekKinds(env, db, NOW)).toEqual(['run']);
    expect(await weekKinds(env, db, NOW + 14 * MIN)).toEqual(['run']);
    expect(calls).toHaveLength(2);
    await weekKinds(env, db, NOW + 16 * MIN);
    expect(calls).toHaveLength(4);
    expect(JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results)).not.toMatch(/Secret route|T07/);
  });
  it('uses the last count if Strava fails, but not for long or for a new week', async () => {
    strava(() => [act('Run', '2026-12-30')]);
    await weekKinds(env, db, NOW);
    const down = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('no', { status: 500 }));
    down.mockClear();
    expect(await weekKinds(env, db, NOW + 20 * MIN)).toEqual(['run']);
    expect(await weekKinds(env, db, NOW + 21 * MIN)).toEqual(['run']);
    expect(down).toHaveBeenCalledTimes(1);
    await expect(weekKinds(env, db, NOW + 25 * 60 * MIN)).rejects.toThrow();
    await expect(weekKinds(env, db, Date.parse('2027-01-04T00:10:00Z'))).rejects.toThrow();
  });
  it('keeps a replaced token, encrypted, until the setting changes', async () => {
    const calls = strava(() => [], 'second-token');
    await weekKinds(env, db, NOW);
    await weekKinds(env, db, NOW + 20 * MIN);
    await weekKinds({ ...env, STRAVA_REFRESH_TOKEN: 'new-setting' }, db, NOW + 40 * MIN);
    expect(calls.filter((c) => c.body).map((c) => new URLSearchParams(c.body).get('refresh_token'))).toEqual(['first', 'second-token', 'new-setting']);
    expect(JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results)).not.toContain('second-token');
  });
  it('fails cleanly when not set up', async () => {
    await expect(weekKinds({}, db, NOW)).rejects.toThrow();
  });
});

describe('notes', () => {
  it('escapes everything', () => {
    const evil = { id: 1, day: '2027-01-01', tag: '<b>', title: '<script>x</script>', body: 'a & "b"\n\n<img onerror=x>' };
    for (const html of [notesList([evil]), latestNote(evil)]) expect(html).not.toMatch(/<(script|img|b)\b/);
    expect(notesList([evil])).toContain('<p>a &amp; &quot;b&quot;</p><p>&lt;img');
  });
  it('checks length and date', () => {
    const ok = { day: '2027-01-01', tag: 'Now', title: 'Hi', body: 'Text' };
    expect(checkNote(ok, '2027-01-01')).toEqual(ok);
    for (const bad of [{ ...ok, title: ' ' }, { ...ok, body: 'x'.repeat(5001) }, { ...ok, day: '2027-01-02' }, { ...ok, tag: 1 }])
      expect(typeof checkNote(bad, '2027-01-01')).toBe('string');
  });
});

describe('limits', () => {
  it('treats an IPv6 /64 as one visitor', () => {
    expect(visitorAddress('2001:db8:0:1::1')).toBe(visitorAddress('2001:0db8:0000:0001:aaaa::9'));
    expect(visitorAddress('2001:db8:0:1::1')).not.toBe(visitorAddress('2001:db8:0:2::1'));
  });
  it('allows one per window, and stores no address', async () => {
    const r = press('/');
    expect(await claim(db, 'x', r, 600, 1_000_000)).not.toBeNull();
    expect(await claim(db, 'x', r, 600, 1_599_000)).toBeNull();
    expect(JSON.stringify((await db.prepare('SELECT * FROM limits').all()).results)).not.toContain('203.0.113.1');
    expect(await claim(db, 'x', r, 600, 1_600_000)).not.toBeNull();
  });
  it('lets only one of several at once through', async () => {
    const all = await Promise.all(Array.from({ length: 8 }, () => claim(db, 'x', press('/'), 600)));
    expect(all.filter(Boolean)).toHaveLength(1);
  });
});

describe('nudge', () => {
  const env = () => ({ DB: db, SLACK_WEBHOOK_URL: 'https://slack.test/hook' });
  it('sends once per visitor', async () => {
    const slack = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('ok'));
    expect((await call(nudge, press('/api/nudge'), env())).status).toBe(200);
    expect((await call(nudge, press('/api/nudge'), env())).status).toBe(429);
    expect((await call(nudge, press('/api/nudge', undefined, '203.0.113.2'), env())).status).toBe(200);
    expect(slack).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(slack.mock.calls[0][1]?.body)).text).toBe('<!channel> Someone on your site says: get out.');
  });
  it('includes the count when there is one', async () => {
    const slack = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('ok'));
    await db.prepare("INSERT INTO settings (name, value) VALUES ('strava_week', ?)")
      .bind(JSON.stringify({ week: weekStart(today()), at: Math.floor(Date.now() / 1000), kinds: ['run', 'gym'] })).run();
    await call(nudge, press('/api/nudge'), env());
    expect(String(slack.mock.calls[0][1]?.body)).toContain('This week: 2 of 3.');
  });
  it('gives the turn back if Slack fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('no', { status: 500 })).mockResolvedValueOnce(new Response('ok'));
    expect((await call(nudge, press('/api/nudge'), env())).status).toBe(502);
    expect((await call(nudge, press('/api/nudge'), env())).status).toBe(200);
  });
  it('refuses other sites, and says when it is not set up', async () => {
    const slack = vi.spyOn(globalThis, 'fetch');
    expect((await call(nudge, press('/api/nudge', undefined, '203.0.113.1', 'https://evil.test'), env())).status).toBe(403);
    expect((await call(nudge, press('/api/nudge'), {})).status).toBe(503);
    expect(slack).not.toHaveBeenCalled();
  });
});

describe('cheers', () => {
  const count = () => db.prepare('SELECT cheers FROM notes').first('cheers');
  it('counts one per visitor per note each day', async () => {
    await db.prepare("INSERT INTO notes (day, tag, title, body) VALUES ('2027-01-01', 'Now', 'a', 'b')").run();
    for (const ip of ['203.0.113.1', '203.0.113.1', '203.0.113.2'])
      expect((await call(cheers, press('/api/cheers', { note: 1 }, ip), { DB: db })).status).toBe(200);
    expect(await count()).toBe(2);
  });
  it('refuses bad input', async () => {
    for (const [body, status] of [[{ note: 9 }, 404], [{ note: '1' }, 400], [{ note: -1 }, 400], ['nope', 400], [`{"note":1,"x":"${'x'.repeat(2000)}"}`, 400]] as const)
      expect((await call(cheers, press('/api/cheers', body), { DB: db })).status).toBe(status);
  });
});

describe('bests', () => {
  it('starts with the same table as the built page', async () => {
    expect(bestsTable(await bestEntries(db))).toEqual({ year: '2026', rows: bestsJson });
  });
  it('reads times', () => {
    expect(parseTime('20:15')).toBe(1215);
    expect(parseTime('1:38:20')).toBe(5900);
    for (const bad of ['20:75', '20', '1:75:00', 'x']) expect(parseTime(bad)).toBeNull();
  });
  it('saves, compares, lists and undoes', async () => {
    const run = (t: string) => bestCommand(db, t, '2027-04-18');
    expect(await run('5k 21:00')).toContain('your best of 2027. All-time is still 20:32 (Apr 2024)');
    expect(await run('5K 21:30')).toContain('No change');
    expect(await run('5k 20:15')).toContain('New all-time 5K best: 20:15. That beats 20:32');
    expect(await run('list')).toContain('*5K* 20:15 (Apr 2027), 2027: 20:15');
    expect(await run('list')).toContain('*Mile* 5:36 (Sep 2025), 2027: Not run');
    expect(await run('undo')).toBe('Removed 5K 20:15.');
    expect(await run('undo')).toBe('Removed 5K 21:00.');
    expect(await run('undo')).toBe('Nothing to undo.');
    expect(await run('half 1:38:20 2027-03')).toContain('New all-time');
  });
  it('explains mistakes and saves nothing', async () => {
    for (const t of ['', '3k 10:00', '5k', '5k 2:15', 'half 1:38', '5k 20:15 2027-05', '5k 20:15 2027-13', '5k 20:15 2027-04 x', '5k abc'])
      expect(await bestCommand(db, t, '2027-04-18')).toMatch(/`\/best|can't read|look right|Write the date|happened yet/);
    expect(await bestEntries(db)).toHaveLength(11);
  });

  const env = () => ({ DB: db, SLACK_SIGNING_SECRET: 'shh', SLACK_USER_ID: 'U1' });
  const slash = (body: string, { secret = 'shh', age = 0 } = {}) => {
    const t = String(Math.floor(Date.now() / 1000) - age);
    return new Request(`${SITE}/api/slack/best`, {
      method: 'POST',
      body,
      headers: { 'x-slack-request-timestamp': t, 'x-slack-signature': `v0=${createHmac('sha256', secret).update(`v0:${t}:${body}`).digest('hex')}` },
    });
  };
  it('takes commands only from Slack, and only from the owner', async () => {
    const text = async (r: Request, e: object = env()) => ((await (await call(best, r, e)).json()) as any).text;
    expect(await text(slash('user_id=U1&text=5k+20%3A15'))).toContain('New all-time');
    expect(await text(slash('user_id=U2&text=undo'))).toBe('Only Alex can change these.');
    expect((await call(best, slash('user_id=U1&text=undo', { secret: 'wrong' }), env())).status).toBe(401);
    expect((await call(best, slash('user_id=U1&text=undo', { age: 400 }), env())).status).toBe(401);
    expect((await call(best, slash('user_id=U1&text=undo', { secret: '' }), { DB: db, SLACK_USER_ID: 'U1' })).status).toBe(401);
    expect(await text(slash('text=undo'), { DB: db, SLACK_SIGNING_SECRET: 'shh' })).toBe('Only Alex can change these.');
    expect(await bestEntries(db)).toHaveLength(12);
  });
});

describe('admin sign-in', () => {
  let server: Server;
  let team: string;
  let key: CryptoKey;
  let other: CryptoKey;
  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    key = pair.privateKey;
    other = (await generateKeyPair('RS256')).privateKey;
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k', alg: 'RS256', use: 'sig' };
    server = createServer((_, res) => res.setHeader('content-type', 'application/json').end(JSON.stringify({ keys: [jwk] })));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    team = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.close());

  const token = (o: { aud?: string; iss?: string; exp?: string; key?: CryptoKey } = {}) =>
    new SignJWT({ email: 'a@example.com' })
      .setProtectedHeader({ alg: 'RS256', kid: 'k' })
      .setAudience(o.aud ?? 'aud1').setIssuer(o.iss ?? team).setExpirationTime(o.exp ?? '5m').sign(o.key ?? key);
  const check = (jwt: string | null, env: object = { ACCESS_TEAM_DOMAIN: `${team}/`, ACCESS_AUD: 'aud1, aud2' }) =>
    signedIn(new Request(`${SITE}/admin`, { headers: jwt ? { 'cf-access-jwt-assertion': jwt } : {} }), env);

  it('lets a valid token in', async () => {
    expect(await check(await token())).toBe(true);
    expect(await check(await token({ aud: 'aud2' }))).toBe(true);
  });
  it('keeps everything else out', async () => {
    expect(await check(null)).toBe(false);
    expect(await check('junk')).toBe(false);
    expect(await check(await token({ aud: 'other' }))).toBe(false);
    expect(await check(await token({ iss: 'https://evil.test' }))).toBe(false);
    expect(await check(await token({ exp: '-5m' }))).toBe(false);
    expect(await check(await token({ key: other }))).toBe(false);
    expect(await check(await token(), { ACCESS_TEAM_DOMAIN: team })).toBe(false);
    expect(await check(await token(), { ACCESS_AUD: 'aud1' })).toBe(false);
  });
});
