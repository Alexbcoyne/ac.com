import { bestCommand } from '../../../server/best-command';
import type { Env } from '../../../server/env';
import { error, json, readText } from '../../../server/http';
import { fromSlack } from '../../../server/slack';

/** The /best slash command. Slack waits 3 seconds for the answer. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readText(request, 8192);
  if (body === null) return error('Too big.', 413);
  if (!(await fromSlack(request.headers, body, env.SLACK_SIGNING_SECRET ?? ''))) return error('Not signed by Slack.', 401);

  const reply = (text: string) => json({ response_type: 'ephemeral', text });
  const form = new URLSearchParams(body);
  if (!env.SLACK_USER_ID || form.get('user_id') !== env.SLACK_USER_ID) return reply('Only Alex can change these.');
  if (!env.DB) return reply("The database isn't connected yet.");
  try {
    return reply(await bestCommand(env.DB, form.get('text') ?? ''));
  } catch (e) {
    console.error('/best failed:', e);
    return reply("The database didn't answer, so nothing is confirmed. Check with `/best list`.");
  }
};
