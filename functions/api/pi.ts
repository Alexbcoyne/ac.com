import type { Env } from '../../server/env';
import { error, json, readObject } from '../../server/http';
import { checkBeat, piPanels, saveBeat, whichPi } from '../../server/pi';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    return json(await piPanels(env.DB!));
  } catch (e) {
    console.error('Could not read the Pis:', e);
    return error("The Pis can't be reached right now.", 503);
  }
};

/** A report from a Pi, sent by pi/heartbeat.py. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const id = await whichPi(env, request.headers.get('authorization'));
  if (!id) return error('Unknown token.', 401);
  const beat = checkBeat(await readObject(request), Math.floor(Date.now() / 1000));
  if (!beat) return error("Those readings don't make sense.", 400);
  try {
    return (await saveBeat(env.DB!, id, beat)) ? json({ saved: true }) : error('Too soon.', 429);
  } catch (e) {
    console.error('Heartbeat failed:', e);
    return error('Not saved.', 503);
  }
};
