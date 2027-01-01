import type { Env } from '../../server/env';
import { error, json, sameOrigin } from '../../server/http';
import { claim } from '../../server/limits';
import { post } from '../../server/slack';
import { weekKinds } from '../../server/strava';
import { WEEK_TARGET } from '../../src/lib/render';

const WINDOW = 600;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!sameOrigin(request)) return error('Use the button on the site.', 403);
  if (!env.DB || !env.SLACK_WEBHOOK_URL) return error("The nudge button isn't connected yet.", 503);
  let turn;
  try {
    turn = await claim(env.DB, 'nudge', request, WINDOW);
    if (!turn) return error('You nudged Alex already. Try again in 10 minutes.', 429, { 'retry-after': String(WINDOW) });
    const week = await weekKinds(env, env.DB).then((k) => ` This week: ${k.length} of ${WEEK_TARGET}.`).catch(() => '');
    await post(env.SLACK_WEBHOOK_URL, `<!channel> Someone on your site says: get out.${week}`);
    return json({ sent: true });
  } catch (e) {
    console.error('Nudge failed:', e);
    await turn?.release().catch(() => {});
    return error("That didn't go through. Try again in a minute.", 502);
  }
};
