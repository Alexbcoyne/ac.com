import type { Env } from '../server/env';
import { livePage } from '../server/page';
import { notes } from '../server/store';
import { notesList } from '../src/lib/render';

export const onRequestGet: PagesFunction<Env> = (context) =>
  livePage(context, [async (db) => ({ notes: notesList(await notes(db)) })]);
