/** An address as one visitor: a whole IPv4 address, or the first half of an IPv6 one. */
export function visitorAddress(ip: string | null): string {
  if (!ip) return 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array(gap).fill('0'), ...right].map((g) => g.replace(/^0+(?=.)/, ''));
  return `${groups.slice(0, 4).join(':')}::/64`;
}

async function limitKey(db: D1Database, action: string, request: Request): Promise<string> {
  const salt = await db.prepare("SELECT value FROM settings WHERE name = 'visitor_salt'").first<string>('value');
  if (!salt) throw new Error('The visitor salt is missing: run the migration');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const address = visitorAddress(request.headers.get('cf-connecting-ip'));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${action}|${address}`)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Let a visitor do something once per window. Returns null if they already have.
 * Addresses are stored hashed, and removed once the window has passed.
 */
export async function claim(db: D1Database, action: string, request: Request, seconds: number, now = Date.now()) {
  const key = await limitKey(db, action, request);
  const time = Math.floor(now / 1000);
  const [, added] = await db.batch([
    db.prepare('DELETE FROM limits WHERE expires <= ?').bind(time),
    db.prepare('INSERT INTO limits (key, expires) VALUES (?, ?) ON CONFLICT (key) DO NOTHING').bind(key, time + seconds),
  ]);
  if (!added.meta.changes) return null;
  return { release: () => db.prepare('DELETE FROM limits WHERE key = ?').bind(key).run() };
}
