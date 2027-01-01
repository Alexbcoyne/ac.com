import type { Env } from '../../../server/env';
import { json } from '../../../server/http';
import { notes, recentSessions, weekSessions } from '../../../server/store';
import { today } from '../../../src/lib/days';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const db = env.DB!;
  const [week, sessions, all] = await Promise.all([weekSessions(db), recentSessions(db), notes(db)]);
  return json({ today: today(), week: week.length, sessions, notes: all });
};
