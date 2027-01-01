import type { Env } from '../../../../server/env';
import { error, json, readObject } from '../../../../server/http';
import { checkSession } from '../../../../server/store';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = checkSession((await readObject(request)) ?? {});
  if (typeof session === 'string') return error(session, 400);
  await env.DB!.prepare('INSERT INTO sessions (day, kind) VALUES (?, ?)').bind(session.day, session.kind).run();
  return json({ saved: true }, 201);
};
