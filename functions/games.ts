import type { Env } from '../server/env';
import { loadGame } from '../server/game';
import { livePage } from '../server/page';
import { gamePanel } from '../src/lib/game';

export const onRequestGet: PagesFunction<Env> = (context) =>
  livePage(context, [async (db) => ({ game: gamePanel((await loadGame(db)).game) })]);
