import type { Env } from '../../../server/env';
import { json } from '../../../server/http';
import { notes } from '../../../server/store';
import { today } from '../../../src/lib/days';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  return json({ today: today(), notes: await notes(env.DB!) });
};
