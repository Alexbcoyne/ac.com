// Shared Spotify token handling. No onRequest export, so this is not a route.

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const ALERT_KEY = 'https://internal.cache/spotify-reauth-alert';

// Safe to show to visitors; the real cause goes to the logs.
export const UNAVAILABLE = 'Spotify is temporarily unavailable';

export async function getAccessToken(context) {
  const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, REFRESH_TOKEN } = context.env;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + btoa(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`)
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: REFRESH_TOKEN
    })
  });

  const data = await res.json().catch(() => ({}));
  if (res.ok && data.access_token) return data.access_token;

  // invalid_grant means the refresh token expired or was revoked.
  if (data.error === 'invalid_grant') {
    const alert = alertReauthNeeded(context.env);
    if (context.waitUntil) context.waitUntil(alert);
    else await alert;
  }

  throw new Error(
    `Spotify token request failed (${res.status}): ${data.error || 'unknown'} ${data.error_description || ''}`.trim()
  );
}

// Post to Slack at most about once a day (the cache is per Cloudflare location).
async function alertReauthNeeded(env) {
  const webhookUrl = env.SLACK_HEALTH_WEBHOOK_URL || env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    if (await caches.default.match(ALERT_KEY)) return;
  } catch (_) {
    // no cache available; send without throttling
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Spotify needs re-authorizing on alexandercoyne.com. Run scripts/spotify-auth.mjs, update REFRESH_TOKEN in Cloudflare, then redeploy.'
      })
    });
    if (!res.ok) return;
    await caches.default.put(ALERT_KEY, new Response('ok', { headers: { 'Cache-Control': 'max-age=86400' } }));
  } catch (err) {
    console.error('Spotify re-auth alert failed:', err);
  }
}
