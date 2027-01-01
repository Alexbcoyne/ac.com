import { within } from './http';
import type { Env } from './env';

export type Fill = (db: D1Database, env: Env) => Promise<Record<string, string>>;
type Context = EventContext<Env, string, unknown>;

/**
 * Serve a built page with its `data-live` parts filled in from the database, so they read without
 * JavaScript. If a part can't be filled, the built page's own text stays.
 */
export async function livePage(context: Context, fills: Fill[]): Promise<Response> {
  const headers = new Headers(context.request.headers);
  // The built file's version says nothing about the database, so never answer "not modified".
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const page = await context.next(new Request(context.request, { headers }));
  if (!page.ok || !page.headers.get('content-type')?.startsWith('text/html')) return page;

  const db = context.env.DB;
  const work = db ? fills.map((fill) => fill(db, context.env)) : [];
  // A slow part still finishes after the page has gone, so its answer is ready for the next visitor.
  context.waitUntil(Promise.allSettled(work));
  const results = await Promise.allSettled(work.map((part) => within(3000, part)));
  let rewriter = new HTMLRewriter();
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error(`Could not fill ${new URL(context.request.url).pathname}:`, result.reason);
      continue;
    }
    for (const [name, html] of Object.entries(result.value))
      rewriter = rewriter.on(`[data-live="${name}"]`, { element: (el) => void el.setInnerContent(html, { html: true }) });
  }
  const out = new Response(rewriter.transform(page).body, page);
  out.headers.delete('etag');
  out.headers.delete('last-modified');
  out.headers.set('cache-control', 'no-cache');
  return out;
}
