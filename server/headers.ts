/** Sent with every page and API answer. Files that skip Functions get theirs from public/_headers. */
const POLICY = [
  "default-src 'self'",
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
  'content-security-policy': POLICY,
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

export function secure(response: Response): Response {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(HEADERS)) out.headers.set(name, value);
  // Pages lets any site read its files by default. Nothing here needs that.
  out.headers.delete('access-control-allow-origin');
  return out;
}
