import type { Env } from '../../../../server/env';
import { error, isId, json } from '../../../../server/http';

export const onRequestDelete: PagesFunction<Env, 'id'> = async ({ params, env }) => {
  const id = Number(params.id);
  if (!isId(id)) return error('Which session?', 400);
  await env.DB!.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
  return json({ deleted: true });
};
