import type { Env } from '../server/env';
import { livePage } from '../server/page';
import { piPanels } from '../server/pi';

export const onRequestGet: PagesFunction<Env> = (context) => livePage(context, [(db) => piPanels(db)]);
