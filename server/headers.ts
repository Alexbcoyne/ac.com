/** Sent with every page and API answer. Files that skip Functions get theirs from public/_headers. */
const policy = (nonce: string) => [
  "default-src 'self'",
  // Cloudflare adds two scripts of its own: visitor stats, and a bot check that it marks with the nonce.
  `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com`,
  // The dials, globe and charts set sizes and angles with style attributes.
  "style-src-attr 'unsafe-inline'",
  // Album covers come from Spotify's image hosts.
  "img-src 'self' https://*.scdn.co https://*.spotifycdn.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const HEADERS = {
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

export function secure(response: Response): Response {
  const out = new Response(response.body, response);
  out.headers.set('content-security-policy', policy(crypto.randomUUID()));
  for (const [name, value] of Object.entries(HEADERS)) out.headers.set(name, value);
  // Pages lets any site read its files by default. Nothing here needs that.
  out.headers.delete('access-control-allow-origin');
  return out;
}
