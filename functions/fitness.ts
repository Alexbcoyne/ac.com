import type { Env } from '../server/env';
import { livePage } from '../server/page';
import { bestEntries } from '../server/store';
import { bestsTable } from '../src/lib/bests';
import { bestRows } from '../src/lib/render';

export const onRequestGet: PagesFunction<Env> = (context) =>
  livePage(context, [
    async (db) => {
      const { year, rows } = bestsTable(await bestEntries(db));
      const live: Record<string, string> = rows.length ? { 'bests-year': year, 'bests-rows': bestRows(rows) } : {};
      return live;
    },
  ]);
