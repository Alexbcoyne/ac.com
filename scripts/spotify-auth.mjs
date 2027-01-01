// Gets a new Spotify refresh token. Run on your own computer (Node 18+):
//   SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node scripts/spotify-auth.mjs
// First add http://127.0.0.1:8888/callback to the app's Redirect URIs in the
// Spotify developer dashboard.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first.');
  process.exit(1);
}

const redirectUri = 'http://127.0.0.1:8888/callback';
const state = randomBytes(16).toString('hex');
const authorizeUrl = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
  response_type: 'code',
  client_id: id,
  scope: 'user-read-currently-playing user-read-recently-played user-top-read',
  redirect_uri: redirectUri,
  state
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirectUri);
  if (url.pathname !== '/callback' || url.searchParams.get('state') !== state) {
    res.writeHead(404).end();
    return;
  }

  const done = (message) => {
    res.end(message);
    server.close();
    server.closeAllConnections();
  };

  const code = url.searchParams.get('code');
  if (!code) {
    console.error('Authorization failed:', url.searchParams.get('error'));
    process.exitCode = 1;
    return done('Authorization failed. See the terminal.');
  }

  try {
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64')
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
    });
    const data = await tokenRes.json();
    if (!data.refresh_token) throw new Error(`${tokenRes.status} ${data.error || ''}`);
    console.log('\nSet SPOTIFY_REFRESH_TOKEN in Cloudflare to:\n\n' + data.refresh_token + '\n');
    done('Done. The token is in your terminal; you can close this tab.');
  } catch (err) {
    console.error('Token exchange failed:', err.message);
    process.exitCode = 1;
    done('Token exchange failed. See the terminal.');
  }
});

server.listen(8888, '127.0.0.1', () => {
  console.log('Open this URL in your browser:\n\n' + authorizeUrl + '\n');
});
