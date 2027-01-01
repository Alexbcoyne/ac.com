import type { Env } from '../../server/env';
import { error, json } from '../../server/http';
import { spotify } from '../../server/spotify';
import { nowPanel } from '../../src/lib/music';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return json({ html: nowPanel(await spotify(env, request.url).now()) });
  } catch {
    return error("Spotify can't be reached right now.", 503);
  }
};
