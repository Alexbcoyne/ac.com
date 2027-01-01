import type { Env } from '../server/env';
import { secure } from '../server/headers';

export const onRequest: PagesFunction<Env> = async ({ next }) => {
  try {
    return secure(await next());
  } catch (e) {
    console.error('Unexpected failure:', e);
    return secure(new Response('Something went wrong. Try again in a minute.', { status: 500 }));
  }
};
