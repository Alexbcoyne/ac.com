import type { Env } from '../../../../server/env';
import { error, json, readObject } from '../../../../server/http';
import { checkNote } from '../../../../server/store';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const note = checkNote((await readObject(request, 32768)) ?? {});
  if (typeof note === 'string') return error(note, 400);
  await env.DB!
    .prepare('INSERT INTO notes (day, tag, title, body) VALUES (?, ?, ?, ?)')
    .bind(note.day, note.tag, note.title, note.body)
    .run();
  return json({ saved: true }, 201);
};
