export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });

export const error = (message: string, status: number, headers?: Record<string, string>) =>
  json({ error: message }, status, headers);

/** True if the request came from a page on this site, so other sites can't press our buttons. */
export const sameOrigin = (request: Request) => request.headers.get('origin') === new URL(request.url).origin;

/** Read a body of at most `max` bytes, or null if it is bigger. */
export async function readText(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > max) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

/** Read a small JSON object, or null if it isn't one. */
export async function readObject(request: Request, max = 1024): Promise<Record<string, unknown> | null> {
  const text = await readText(request, max);
  try {
    const value = text && JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** Reject if a promise takes too long. */
export function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Took longer than ${ms} ms`)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
