// HTML for the music section, used when the site is built and when it is filled in from Spotify.
// Spotify's rules: show its full logo, link everything back, and leave names and covers unaltered.
import { esc } from './render';

export interface Artist { name: string; url?: string }
export interface Track { name: string; url: string; artists: Artist[]; album?: string; cover?: string }
export interface Now { playing: boolean; track: Track | null }
export type RangeId = '4w' | '6m' | '1y';
export interface Top { artists: Record<RangeId, Artist[]>; tracks: Record<RangeId, Track[]> }

const RANGES: [RangeId, string][] = [['4w', 'Last 4 weeks'], ['6m', 'Last 6 months'], ['1y', 'Last year']];
const DOWN = "Spotify can't be reached right now.";
const RECORD = '<svg viewBox="0 0 100 100" width="120" height="120" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="var(--bg-deep)"/><g fill="none" stroke="var(--line)"><circle cx="50" cy="50" r="40"/><circle cx="50" cy="50" r="31"/></g><circle cx="50" cy="50" r="17" fill="var(--accent)"/><circle cx="50" cy="50" r="3" fill="var(--ink)"/></svg>';
const LOGO = '<img class="logo" src="/spotify-logo.svg" alt="Spotify" width="98" height="27">';

const link = (name: string, url?: string) => (url ? `<a href="${esc(url)}">${esc(name)}</a>` : esc(name));
const names = (artists: Artist[]) => artists.map((a) => link(a.name, a.url)).join(', ');

/**
 * What's playing, or the last thing that was: the picture and the words. Leave `now` out if Spotify
 * can't be reached. The home page shows only the words.
 */
export function nowParts(now?: Now): { art: string; text: string } {
  const track = now?.track;
  if (!track) {
    const [title, text] = now ? ['Nothing just now', 'The next song will show up here.'] : ['No signal', DOWN];
    return { art: RECORD, text: `<div><h3 class="muted">Now playing</h3><p class="mid">${title}</p><p>${text}</p></div>` };
  }
  const art = track.cover
    ? `<a class="cover" href="${esc(track.url)}" tabindex="-1" aria-hidden="true"><img src="${esc(track.cover)}" alt="" width="120" height="120"></a>`
    : RECORD;
  const text = `<div><h3 class="muted">${now.playing ? 'Now playing' : 'Last played'}</h3><p class="mid">${link(track.name, track.url)}</p><p>${names(track.artists)}</p><a class="listen" href="${esc(track.url)}" aria-label="Listen on Spotify">${LOGO}</a></div>`;
  return { art, text };
}

export function nowPanel(now?: Now): string {
  const { art, text } = nowParts(now);
  return art + text;
}

/** Top artists and tracks. Every range is in the page, and the tabs pick one with CSS alone. */
export function topPanels(top?: Top): string {
  const panel = (title: string, lists: (id: RangeId) => string[]) => {
    const body = top
      ? RANGES.map(([id, label]) => {
          const items = lists(id).map((item, i) => `<li><span class="rank" aria-hidden="true">${i + 1}</span><div>${item}</div></li>`);
          return items.length
            ? `<ol role="list" data-range="${id}" aria-label="${title}, ${label.toLowerCase()}">${items.join('')}</ol>`
            : `<p class="muted" data-range="${id}">Not enough listening yet.</p>`;
        }).join('')
      : `<p class="muted">${DOWN}</p>`;
    return `<div class="panel top"><h3>${title}</h3>${body}</div>`;
  };
  const tabs = RANGES.map(([id, label], i) => `<label><input type="radio" name="range" value="${id}"${i ? '' : ' checked'}>${label}</label>`).join('');
  const bar = top ? `<div class="bar"><fieldset class="tabs"><legend class="visually-hidden">Time range for top artists and tracks</legend>${tabs}</fieldset>${LOGO}</div>` : '';
  const artists = panel('Top artists', (id) => top!.artists[id].map((a) => link(a.name, a.url)));
  const tracks = panel('Top tracks', (id) => top!.tracks[id].map((t) => `${link(t.name, t.url)}<span class="muted">${t.artists.map((a) => esc(a.name)).join(', ')}</span>`));
  return `${bar}<div class="row">${artists}${tracks}</div>`;
}
