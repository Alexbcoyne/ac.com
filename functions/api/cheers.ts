import type { Env } from '../../server/env';
import { error, isId, json, readObject, sameOrigin } from '../../server/http';
import { claim } from '../../server/limits';

const DAY = 86400;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!sameOrigin(request)) return error('Use the button on the site.', 403);
  const note = (await readObject(request))?.note;
  if (!isId(note)) return error('Which note?', 400);
  if (!env.DB) return error("Cheers aren't connected yet.", 503);
  try {
    const found = await env.DB.prepare('SELECT 1 FROM notes WHERE id = ?').bind(note).first();
    if (!found) return error('That note is gone.', 404);
    // A second cheer the same day is fine, it just isn't counted.
    const turn = await claim(env.DB, `cheer:${note}`, request, DAY);
    if (turn) {
      try {
        await env.DB.prepare('UPDATE notes SET cheers = cheers + 1 WHERE id = ?').bind(note).run();
      } catch (e) {
        await turn.release().catch(() => {});
        throw e;
      }
    }
    return json({ sent: true });
  } catch (e) {
    console.error('Cheers failed:', e);
    return error("That didn't go through. Try again in a minute.", 502);
  }
};
