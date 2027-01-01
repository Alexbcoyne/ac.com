import { signedIn } from '../../server/access';
import type { Env } from '../../server/env';
import { error, sameOrigin } from '../../server/http';

/** Guards /admin and everything under it. */
export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  if (!(await signedIn(request, env))) return error('Sign in first.', 403);
  if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request)) return error('Use the admin page.', 403);
  if (new URL(request.url).pathname.startsWith('/admin/api/') && !env.DB) return error("The database isn't connected yet.", 503);
  try {
    const response = await next();
    const out = new Response(response.body, response);
    out.headers.set('cache-control', 'private, no-store');
    return out;
  } catch (e) {
    console.error('Admin request failed:', e);
    return error("The database didn't answer. Reload to see what was saved.", 502);
  }
};
