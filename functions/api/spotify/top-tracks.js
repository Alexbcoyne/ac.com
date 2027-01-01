import { getAccessToken, UNAVAILABLE } from '../spotify-auth.js';

export async function onRequest(context) {
  const { request } = context;

  const TOP_TRACKS_URL = 'https://api.spotify.com/v1/me/top/tracks';

  const url = new URL(request.url);
  const time_range = url.searchParams.get('time_range') || 'short_term'; // default last month

  try {
    const access_token = await getAccessToken(context);

    // Fetch top tracks
    const topRes = await fetch(`${TOP_TRACKS_URL}?limit=5&time_range=${time_range}`, {
      headers: { 'Authorization': `Bearer ${access_token}` }
    });

    if (!topRes.ok) {
      const errBody = await topRes.json().catch(() => ({}));
      throw new Error(`Top tracks fetch failed (${topRes.status}): ${JSON.stringify(errBody)}`);
    }

    const topData = await topRes.json();

    return new Response(JSON.stringify(topData), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: UNAVAILABLE }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
