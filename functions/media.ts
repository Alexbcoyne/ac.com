import type { Env } from '../server/env';
import { livePage } from '../server/page';
import { spotify } from '../server/spotify';
import { notes } from '../server/store';
import { nowPanel, topPanels } from '../src/lib/music';
import { notesList } from '../src/lib/render';

export const onRequestGet: PagesFunction<Env> = (context) => {
  const music = spotify(context.env, context.request.url);
  return livePage(context, [
    async (db) => ({ notes: notesList(await notes(db)) }),
    async () => ({ now: nowPanel(await music.now()) }),
    async () => ({ top: topPanels(await music.top()) }),
  ]);
};
