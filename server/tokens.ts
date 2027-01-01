// A service can replace a refresh token at any time. The new one is kept in the database, encrypted
// with the client secret, and tied to the token in the settings so that changing that one wins.

const bytes = (text: string) => new TextEncoder().encode(text);
const toBase64 = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const readSetting = (db: D1Database, name: string) =>
  db.prepare('SELECT value FROM settings WHERE name = ?').bind(name).first<string>('value');

export const writeSetting = (db: D1Database, name: string, value: string) =>
  db.prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2').bind(name, value).run();

/** Take a turn that nobody else can take until `seconds` have passed. False if someone has it. */
export async function takeTurn(db: D1Database, name: string, time: number, seconds: number): Promise<boolean> {
  const turn = await db
    .prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2 WHERE CAST(value AS INTEGER) <= ?3')
    .bind(name, String(time + seconds), time)
    .run();
  return turn.meta.changes > 0;
}

export type Service = 'strava' | 'spotify';

async function tokenKey(service: Service, secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', bytes(`${service}-token|${secret}`));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function storedToken(db: D1Database, service: Service, secret: string, original: string): Promise<string> {
  const saved = await readSetting(db, `${service}_token`);
  if (!saved) return original;
  try {
    const [iv, data] = saved.split('.').map(fromBase64);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: bytes(original) }, await tokenKey(service, secret), data);
    return new TextDecoder().decode(plain);
  } catch {
    return original; // The settings have changed since it was saved.
  }
}

export async function saveToken(db: D1Database, service: Service, secret: string, original: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(original) }, await tokenKey(service, secret), bytes(token));
  await writeSetting(db, `${service}_token`, `${toBase64(iv)}.${toBase64(new Uint8Array(data))}`);
}
