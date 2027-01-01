import { getAccessToken, UNAVAILABLE } from '../spotify-auth.js';

export async function onRequest(context) {
  const RECENT_TRACKS_URL = 'https://api.spotify.com/v1/me/player/recently-played';

  try {
    const access_token = await getAccessToken(context);

    // Fetch recently played tracks (limit to 5)
    const recentRes = await fetch(`${RECENT_TRACKS_URL}?limit=5`, {
      headers: { 'Authorization': `Bearer ${access_token}` }
    });

    if (!recentRes.ok) {
      const errBody = await recentRes.json().catch(() => ({}));
      throw new Error(`Recent tracks fetch failed (${recentRes.status}): ${JSON.stringify(errBody)}`);
    }

    const recentData = await recentRes.json();

    return new Response(JSON.stringify(recentData), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: UNAVAILABLE }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
