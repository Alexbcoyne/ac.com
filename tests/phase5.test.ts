import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { onRequestGet as readPis, onRequestPost as beat } from '../functions/api/pi';
import { onRequestPost as reply } from '../functions/api/slack/tictactoe-webhook';
import { onRequestGet as readGame, onRequestPost as move } from '../functions/api/tictactoe';
import { loadGame, play, saveGame, START } from '../server/game';
import { piPanels } from '../server/pi';
import { EMPTY, gamePanel, resultOf, statusText, turn } from '../src/lib/game';
import { agoText, piPanel, uptimeText } from '../src/lib/pi';

const SITE = 'https://alexandercoyne.com';
const schema = readFileSync('migrations/0001_init.sql', 'utf8').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);
const T1 = 'a'.repeat(64);
const T2 = 'b'.repeat(64);
let platform: Awaited<ReturnType<typeof getPlatformProxy>>;
let db: any;
let env: any;
let said: { channel: string; text: string }[];
let slackUp: boolean;
let ids = 0;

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
  env = { DB: db, SLACK_BOT_TOKEN: 'xoxb', SLACK_CHANNEL_ID: 'C1', SLACK_USER_ID: 'U1', SLACK_SIGNING_SECRET: 'sign', PI1_TOKEN: T1, PI2_TOKEN: T2 };
  said = [];
  slackUp = true;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
    if (slackUp) said.push(JSON.parse(String(init?.body)));
    return Response.json(slackUp ? { ok: true } : { ok: false, error: 'not_in_channel' });
  });
});

const world = (square: unknown, ip = '203.0.113.1', origin = SITE): Promise<Response> =>
  (move as any)({ env, request: new Request(`${SITE}/api/tictactoe`, { method: 'POST', headers: { origin, 'cf-connecting-ip': ip }, body: JSON.stringify({ square }) }) });
async function slack(body: object, secret = 'sign'): Promise<Response> {
  const text = JSON.stringify(body);
  const time = String(Math.floor(Date.now() / 1000));
  const signature = `v0=${createHmac('sha256', secret).update(`v0:${time}:${text}`).digest('hex')}`;
  const work: Promise<unknown>[] = [];
  const response = await (reply as any)({ env, waitUntil: (p: Promise<unknown>) => work.push(p), request: new Request(`${SITE}/api/slack/tictactoe-webhook`, { method: 'POST', headers: { 'x-slack-request-timestamp': time, 'x-slack-signature': signature }, body: text }) });
  await Promise.all(work);
  return response;
}
const alex = (text: string, extra = {}, id = `Ev${++ids}`) =>
  slack({ type: 'event_callback', event_id: id, event: { type: 'message', user: 'U1', channel: 'C1', text, ...extra } });
const board = async () => (await loadGame(db)).game.board;
const put = (game: object) => saveGame(db, null, { board: EMPTY, score: START, ...game });

describe('the rules', () => {
  it('knows whose turn it is and when a game ends', () => {
    expect([turn(EMPTY), turn('O........'), turn('OX.......')]).toEqual(['O', 'X', 'O']);
    expect([resultOf('OOOXX....'), resultOf('XOOOX...X'), resultOf('OXOOXXXOO'), resultOf(EMPTY)]).toEqual(['world', 'alex', 'draw', null]);
  });
  it('refuses moves out of turn, on a taken square or after the end', () => {
    const game = { board: 'O........', score: START };
    expect(play(game, 'O', 1)).toBe('turn');
    expect(play(game, 'X', 0)).toBe('taken');
    expect(play({ ...game, board: 'OOOXX....' }, 'X', 8)).toBe('over');
  });
});

describe('a move for the world', () => {
  it('is saved and sent to Alex with the board', async () => {
    const response = await world(4);
    expect(await response.json()).toEqual({ board: '....O....', score: START });
    expect(said[0]).toMatchObject({ channel: 'C1' });
    expect(said[0].text).toContain('<@U1> 🌎 *The World just played position 4* (center)');
    expect(said[0].text).toContain('3 | O | 5');
  });
  it('checks the request', async () => {
    for (const bad of [9, -1, 1.5, '4', null]) expect((await world(bad)).status).toBe(400);
    expect((await world(4, undefined, 'https://evil.test')).status).toBe(403);
    await world(4);
    expect((await world(0, '203.0.113.2')).status).toBe(409);
    expect(await board()).toBe('....O....');
  });
  it('is taken back if Slack refuses it, and can be tried again', async () => {
    slackUp = false;
    expect((await world(4)).status).toBe(502);
    expect(await board()).toBe(EMPTY);
    slackUp = true;
    expect((await world(4)).status).toBe(200);
  });
  it('goes to whoever is first', async () => {
    const answers = await Promise.all([world(0, '203.0.113.1'), world(1, '203.0.113.2'), world(2, '203.0.113.3')]);
    expect(answers.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await board()).replaceAll('.', '')).toBe('O');
    expect(said).toHaveLength(1);
  });
  it('is limited to one every few seconds', async () => {
    await world(0);
    await alex('1');
    expect((await world(2)).status).toBe(429);
    expect((await world(2, '203.0.113.2')).status).toBe(200);
  });
  it('says so when the game is not connected', async () => {
    env.SLACK_BOT_TOKEN = undefined;
    expect((await world(0)).status).toBe(503);
  });
});

describe("Alex's reply", () => {
  it('answers Slack when it checks the address', async () => {
    expect(await (await slack({ type: 'url_verification', challenge: 'abc' })).json()).toEqual({ challenge: 'abc' });
  });
  it('makes the move and confirms it', async () => {
    await world(4);
    expect((await alex(' 0 ')).status).toBe(200);
    expect(await board()).toBe('X...O....');
    expect(said[1].text).toBe("✅ You played position 0 (top-left)!\n\nWaiting for The World's move...");
  });
  it('ignores everyone else, other channels, bots, edits and chatter', async () => {
    await world(4);
    expect((await slack({ type: 'event_callback', event: { type: 'message', user: 'U1', channel: 'C1', text: '0' } }, 'wrong')).status).toBe(401);
    for (const [text, extra] of [['0', { user: 'U2' }], ['0', { channel: 'C2' }], ['0', { bot_id: 'B1' }], ['0', { subtype: 'message_changed' }], ['9', {}], ['10', {}], ['ok', {}], [undefined, {}]] as const)
      expect((await alex(text as string, extra)).status).toBe(200);
    expect(await board()).toBe('....O....');
    expect(said).toHaveLength(1);
  });
  it('counts once when Slack sends it twice', async () => {
    await world(4);
    await Promise.all([alex('0', {}, 'Ev-same'), alex('0', {}, 'Ev-same')]);
    await world(8, '203.0.113.2');
    await alex('0', {}, 'Ev-same');
    expect(await board()).toBe('X...O...O');
    expect(said.filter((s) => s.text.includes('You played'))).toHaveLength(1);
    expect(said.some((s) => s.text.includes('taken'))).toBe(false);
  });
  it('says when a square is taken', async () => {
    await world(4);
    await alex('4');
    expect(said[1].text).toBe('❌ Cell 4 is already taken!');
  });
});

describe('the end of a game', () => {
  it('adds to the score once and clears the board 10 seconds later, with no page open', async () => {
    await put({ board: 'XX.OO...O' });
    await alex('2');
    expect(said[0].text).toContain('🏆 You won!');
    const { game } = await loadGame(db);
    expect(game).toMatchObject({ board: 'XXXOO...O', score: { alex: 4, world: 0, draws: 5 } });
    expect((await world(7)).status).toBe(409);
    const after = (await loadGame(db, Date.now() + 10_000)).game;
    expect(after).toMatchObject({ board: EMPTY, last: 'alex', score: { alex: 4 } });
    expect(statusText(after)).toBe('Alex won the last one. Your move for the world, playing O. First come, first served.');
  });
  it('lets the world win without asking Alex for a move', async () => {
    await put({ board: 'XX.OO....' });
    expect(await (await world(5)).json()).toMatchObject({ last: 'world', score: { alex: 3, world: 1, draws: 5 } });
    expect(said).toHaveLength(0);
  });
  it('shows the game, or says it is down', async () => {
    expect(await (await (readGame as any)({ env })).json()).toEqual({ board: EMPTY, score: START });
    expect((await (readGame as any)({ env: {} })).status).toBe(503);
    expect(gamePanel({ board: EMPTY, score: START })).toContain('Alex 3 · World 0 · Draws 5');
    expect(gamePanel()).toContain("can't be reached");
  });
});

describe('the Pi corner', () => {
  const good = { temp: 48.312, cpu: 7, memory: 41.5, disk: 63, uptime: 93_780, load: [0.1, 0.25, 0.3] };
  const send = (body: unknown, token = T1): Promise<Response> =>
    (beat as any)({ env, request: new Request(`${SITE}/api/pi`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }) });

  it('takes a report from a known Pi and shows it', async () => {
    expect((await send({ ...good, hostname: 'secret-host', ip: '192.168.1.9' })).status).toBe(200);
    const text = await (await (readPis as any)({ env })).text();
    for (const part of ['Online', '48 °C', '42 %', '1 d 2 h 3 m', '0.10 / 0.25 / 0.30', 'Just now', 'Pi 2 status']) expect(text).toContain(part);
    expect(text).toContain('Not set up yet');
    expect(JSON.stringify((await db.prepare('SELECT * FROM settings').all()).results)).not.toMatch(/secret-host|192\.168/);
  });
  it('refuses unknown tokens and nonsense', async () => {
    expect((await send(good, 'c'.repeat(64))).status).toBe(401);
    expect((await send(good, '')).status).toBe(401);
    for (const bad of [{ ...good, temp: '48' }, { ...good, cpu: 101 }, { ...good, load: [1] }, { ...good, disk: undefined }, {}, null]) expect((await send(bad)).status).toBe(400);
    env.PI1_TOKEN = undefined;
    expect((await send(good, 'undefined')).status).toBe(401);
  });
  it('limits how often each one can report', async () => {
    expect((await send(good)).status).toBe(200);
    expect((await send(good)).status).toBe(429);
    expect((await send(good, T2)).status).toBe(200);
  });
  it('goes offline after three missed reports, and hides old readings', async () => {
    await send(good);
    const now = Math.floor(Date.now() / 1000);
    expect((await piPanels(db, now + 180)).pi1).toContain('Online');
    const off = (await piPanels(db, now + 240)).pi1;
    expect(off).toContain('Offline');
    expect(off).toContain('4 min ago');
    expect(off).not.toContain('48 °C');
  });
  it('writes times simply', () => {
    expect(uptimeText(59)).toBe('0 d 0 h 0 m');
    expect(agoText(Date.parse('2027-07-01T12:00:00Z') / 1000, Date.parse('2027-07-03T12:00:00Z') / 1000)).toMatch(/1 Jul.*13:00/);
    expect(piPanel('Pi 1')).toContain("Can't be reached");
  });
  it('gets readings the site accepts from the script', async () => {
    const code = "import sys,json; sys.path.insert(0,'pi'); sys.dont_write_bytecode=True; import heartbeat as h; r=h.read; h.read=lambda p: '48312\\n' if 'thermal' in p else r(p); print(json.dumps(h.readings()))";
    const data = JSON.parse(execFileSync('python3', ['-c', code], { encoding: 'utf8' }));
    expect(Object.keys(data).sort()).toEqual(['cpu', 'disk', 'load', 'memory', 'temp', 'uptime']);
    expect((await send(data)).status).toBe(200);
  });
});
