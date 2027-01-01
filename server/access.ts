import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from './env';

const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Check the sign-in token that Cloudflare Access adds. Anything missing or wrong means no entry. */
export async function signedIn(request: Request, env: Env): Promise<boolean> {
  const token = request.headers.get('cf-access-jwt-assertion');
  const audience = (env.ACCESS_AUD ?? '').split(',').map((a) => a.trim()).filter(Boolean);
  const domain = (env.ACCESS_TEAM_DOMAIN ?? '').trim().replace(/\/+$/, '');
  if (!token || !audience.length || !domain) return false;

  const issuer = /^https?:\/\//.test(domain) ? domain : `https://${domain}`;
  let keys = keySets.get(issuer);
  if (!keys) keySets.set(issuer, (keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`))));
  try {
    await jwtVerify(token, keys, { issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp'] });
    return true;
  } catch (e) {
    console.warn('Admin sign-in refused:', e instanceof Error ? e.message : e);
    return false;
  }
}
