/** Send JSON to our own server. Returns null if it worked, or a message to show. */
export async function send(path: string, data?: unknown, method = 'POST'): Promise<string | null> {
  try {
    const response = await fetch(path, {
      method,
      headers: data === undefined ? {} : { 'content-type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return null;
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    return error ?? "That didn't go through. Try again in a minute.";
  } catch {
    return "Can't reach the site. Check your connection and try again.";
  }
}
