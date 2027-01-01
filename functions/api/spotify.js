import { getAccessToken, UNAVAILABLE } from './spotify-auth.js';

export async function onRequest(context) {
  const NOW_PLAYING_URL = 'https://api.spotify.com/v1/me/player/currently-playing';

  try {
    const access_token = await getAccessToken(context);

    // Fetch currently playing
    const nowRes = await fetch(NOW_PLAYING_URL, {
      headers: { 'Authorization': `Bearer ${access_token}` }
    });

    if (nowRes.status === 204) {
      return new Response(JSON.stringify({ nowPlaying: { playing: false } }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!nowRes.ok) {
      throw new Error(`Currently playing fetch failed (${nowRes.status})`);
    }

    const nowData = await nowRes.json();

    const nowPlaying = {
      playing: true,
      artist: nowData.item?.artists?.map(a => a.name).join(', ') || '',
      title: nowData.item?.name || '',
      albumArt: nowData.item?.album?.images?.[0]?.url || '',
      spotifyUrl: nowData.item?.external_urls?.spotify || ''
    };

    return new Response(JSON.stringify({ nowPlaying }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ nowPlaying: { playing: false, error: UNAVAILABLE } }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
