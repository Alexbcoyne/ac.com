import type { Env } from '../../../../server/env';
import { error, isId, json, readObject } from '../../../../server/http';
import { checkNote } from '../../../../server/store';

export const onRequestPut: PagesFunction<Env, 'id'> = async ({ request, params, env }) => {
  const id = Number(params.id);
  if (!isId(id)) return error('Which note?', 400);
  const note = checkNote((await readObject(request, 32768)) ?? {});
  if (typeof note === 'string') return error(note, 400);
  const { meta } = await env.DB!
    .prepare('UPDATE notes SET day = ?, tag = ?, title = ?, body = ? WHERE id = ?')
    .bind(note.day, note.tag, note.title, note.body, id)
    .run();
  return meta.changes ? json({ saved: true }) : error('That note is gone.', 404);
};

export const onRequestDelete: PagesFunction<Env, 'id'> = async ({ params, env }) => {
  const id = Number(params.id);
  if (!isId(id)) return error('Which note?', 400);
  await env.DB!.prepare('DELETE FROM notes WHERE id = ?').bind(id).run();
  return json({ deleted: true });
};
