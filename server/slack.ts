/** Check Slack's signature on a request: an HMAC of the version, timestamp and raw body. */
export async function fromSlack(headers: Headers, body: string, secret: string, now = Date.now()): Promise<boolean> {
  const time = headers.get('x-slack-request-timestamp') ?? '';
  const hex = /^v0=([0-9a-f]{64})$/.exec(headers.get('x-slack-signature') ?? '')?.[1];
  if (!secret || !hex || !/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signature = Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', key, signature, enc.encode(`v0:${time}:${body}`));
}

export async function post(webhook: string, text: string): Promise<void> {
  const response = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Slack answered ${response.status}`);
}

/** Post as the site's Slack app, in the channel where the game is played. */
export async function say(token: string, channel: string, text: string): Promise<void> {
  const response = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', authorization: `Bearer ${token}` },
    body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false }),
    signal: AbortSignal.timeout(8000),
  });
  // Slack answers 200 even when it refuses, and gives the reason in the body.
  const answer = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!answer.ok) throw new Error(`Slack refused the message: ${answer.error ?? response.status}`);
}
