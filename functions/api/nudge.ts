import type { Env } from '../../server/env';
import { error, json, sameOrigin } from '../../server/http';
import { claim } from '../../server/limits';
import { post } from '../../server/slack';
import { weekSessions } from '../../server/store';
import { WEEK_TARGET } from '../../src/lib/render';

const WINDOW = 600;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!sameOrigin(request)) return error('Use the button on the site.', 403);
  if (!env.DB || !env.SLACK_WEBHOOK_URL) return error("The nudge button isn't connected yet.", 503);
  let turn;
  try {
    turn = await claim(env.DB, 'nudge', request, WINDOW);
    if (!turn) return error('You nudged Alex already. Try again in 10 minutes.', 429, { 'retry-after': String(WINDOW) });
    const done = (await weekSessions(env.DB)).length;
    await post(env.SLACK_WEBHOOK_URL, `<!channel> Someone on your site says: get out. This week: ${done} of ${WEEK_TARGET}.`);
    return json({ sent: true });
  } catch (e) {
    console.error('Nudge failed:', e);
    await turn?.release().catch(() => {});
    return error("That didn't go through. Try again in a minute.", 502);
  }
};
