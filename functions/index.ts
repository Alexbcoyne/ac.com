import type { Env } from '../server/env';
import { livePage } from '../server/page';
import { spotify } from '../server/spotify';
import { notes } from '../server/store';
import { weekKinds } from '../server/strava';
import { nowParts } from '../src/lib/music';
import { latestNote, rings, weekText } from '../src/lib/render';

export const onRequestGet: PagesFunction<Env> = (context) =>
  livePage(context, [
    async (db, env) => {
      const kinds = await weekKinds(env, db);
      return { 'week-count': String(kinds.length), 'week-rings': rings(kinds.length), 'week-text': weekText(kinds) };
    },
    async (db) => ({ 'latest-note': latestNote((await notes(db, 1))[0]) }),
    async () => ({ 'now-brief': nowParts(await spotify(context.env, context.request.url).now()).text }),
  ]);
