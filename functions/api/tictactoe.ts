import type { Env } from '../../server/env';
import { loadGame, play, PLACES, saveGame, slackBoard, view } from '../../server/game';
import { error, json, readObject, sameOrigin } from '../../server/http';
import { claim } from '../../server/limits';
import { say } from '../../server/slack';
import { isSquare, resultOf } from '../../src/lib/game';

const REASONS = {
  over: 'That game is over. A new one starts in a few seconds.',
  turn: "It's Alex's move.",
  taken: 'That square is taken.',
};
const OVERTAKEN = 'Someone else got there first.';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    return json(view((await loadGame(env.DB!)).game));
  } catch (e) {
    console.error('Could not read the game:', e);
    return error("The game can't be reached right now.", 503);
  }
};

/** A move for the world. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!sameOrigin(request)) return error('Play from the page.', 403);
  const square = (await readObject(request))?.square;
  if (!isSquare(square)) return error('Which square?', 400);
  const { DB: db, SLACK_BOT_TOKEN: token, SLACK_CHANNEL_ID: channel, SLACK_USER_ID: alex } = env;
  if (!db || !token || !channel || !alex) return error("The game isn't connected to Alex yet.", 503);
  try {
    const { raw, game } = await loadGame(db);
    const next = play(game, 'O', square);
    if (typeof next === 'string') return error(REASONS[next], 409);
    const move = await claim(db, 'move', request, 5);
    if (!move) return error('One move at a time. Try again in a few seconds.', 429);
    const saved = await saveGame(db, raw, next);
    if (!saved) return error(OVERTAKEN, 409);
    if (!resultOf(next.board)) {
      try {
        await say(token, channel, `<@${alex}> 🌎 *The World just played position ${square}* (${PLACES[square]})\n\n${slackBoard(next.board)}\n*Your turn!* Reply with a number (0-8) to make your move.`);
      } catch (e) {
        // Alex would never know, and the game would be stuck, so take the move back.
        console.error('Could not tell Alex:', e);
        await saveGame(db, saved, game);
        await move.release().catch(() => {});
        return error("That didn't reach Alex. Try again in a minute.", 502);
      }
    }
    return json(view(next));
  } catch (e) {
    console.error('Move failed:', e);
    return error("That didn't go through. Try again in a minute.", 502);
  }
};
