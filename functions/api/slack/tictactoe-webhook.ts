import type { Env } from '../../../server/env';
import { loadGame, play, PLACES, saveGame } from '../../../server/game';
import { error, json, readText } from '../../../server/http';
import { fromSlack, say } from '../../../server/slack';
import { resultOf } from '../../../src/lib/game';

interface SlackEvent {
  type?: string;
  challenge?: string;
  event_id?: string;
  event?: { type?: string; subtype?: string; bot_id?: string; user?: string; channel?: string; text?: string };
}

/**
 * Alex's moves: a message in the game's channel that is just a number from 0 to 8.
 * Slack wants an answer within 3 seconds, and sends the same event again if it doesn't get one.
 */
export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const body = await readText(request, 65536);
  if (body === null) return error('Too big.', 413);
  if (!(await fromSlack(request.headers, body, env.SLACK_SIGNING_SECRET ?? ''))) return error('Not signed by Slack.', 401);
  let message: SlackEvent | null;
  try {
    message = JSON.parse(body) as SlackEvent | null;
  } catch {
    return error('Not JSON.', 400);
  }
  if (message?.type === 'url_verification') return json({ challenge: message.challenge });

  const ignored = json({ ok: true });
  const { event, event_id: id } = message ?? {};
  const { DB: db, SLACK_BOT_TOKEN: token, SLACK_CHANNEL_ID: channel, SLACK_USER_ID: alex } = env;
  const square = /^\s*([0-8])\s*$/.exec(event?.text ?? '')?.[1];
  if (event?.type !== 'message' || event.subtype || event.bot_id || square === undefined) return ignored;
  if (!db || !token || !channel || !alex || event.user !== alex || event.channel !== channel) return ignored;

  const tell = (text: string) => waitUntil(say(token, channel, text).catch((e) => console.error('Could not answer Alex:', e)));
  try {
    const { raw, game } = await loadGame(db);
    if (id && game.event === id) return ignored;
    const n = Number(square);
    const next = play(game, 'X', n);
    if (next === 'taken') tell(`❌ Cell ${n} is already taken!`);
    if (typeof next === 'string') return ignored;
    // If this fails, the same event arrived twice at once and the other one was saved.
    if (!(await saveGame(db, raw, { ...next, event: id }))) return ignored;
    const result = resultOf(next.board);
    const ending = result === 'alex' ? '🏆 You won!' : result === 'draw' ? '🤝 Game is a draw!' : "Waiting for The World's move...";
    tell(`✅ You played position ${n} (${PLACES[n]})!\n\n${ending}`);
    return ignored;
  } catch (e) {
    console.error("Alex's move failed:", e);
    return error('Try again.', 500);
  }
};
