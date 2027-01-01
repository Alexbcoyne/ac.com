// HTML used both when the site is built and when a page is filled in on request.
// Everything that came from a person goes through esc().
import type { BestRow } from './bests';
import { longDate } from './format';

export interface Note { id: number; day: string; tag: string; title: string; body: string }
export type Kind = 'run' | 'ride' | 'gym';

export const WEEK_TARGET = 3;

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

export const rings = (done: number) =>
  Array.from({ length: WEEK_TARGET }, (_, i) => `<span${i < done ? ' class="done"' : ''}></span>`).join('');

export function weekText(kinds: Kind[]): string {
  if (!kinds.length) return 'Nothing on Strava yet this week.';
  const names = { run: ['run', 'runs'], ride: ['ride', 'rides'], gym: ['gym session', 'gym sessions'] };
  const parts = (Object.keys(names) as Kind[]).flatMap((k) => {
    const n = kinds.filter((x) => x === k).length;
    return n ? [`${n} ${names[k][n === 1 ? 0 : 1]}`] : [];
  });
  return `So far on Strava: ${parts.join(', ')}.${kinds.length >= WEEK_TARGET ? ' Week done.' : ''}`;
}

export const bestRows = (rows: BestRow[]) =>
  rows
    .map((b) => `<tr><th scope="row">${esc(b.distance)}</th><td class="mid accent">${esc(b.best)}</td><td>${esc(b.set)}</td><td>${esc(b.thisYear)}</td></tr>`)
    .join('');

const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

export const notesList = (notes: Note[]) =>
  notes.length
    ? notes
        .map((n) => `<article id="note-${n.id}"><div class="muted">${longDate(n.day)} · ${esc(n.tag)}</div><div><h3 class="mid">${esc(n.title)}</h3>${paragraphs(n.body)}<button type="button" data-cheer="${n.id}" disabled>Cheers to that</button></div></article>`)
        .join('')
    : '<p class="mid">Nothing written yet</p><p>A few lines will turn up here when something comes to mind.</p>';

export function latestNote(note?: Note): string {
  if (!note) return '<p class="mid">Nothing written yet</p><p>Notes turn up when something comes to mind.</p>';
  const text = note.body.replace(/\s+/g, ' ').trim();
  const short = text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, '')}…` : text;
  return `<p class="mid"><a href="/media#note-${note.id}">${esc(note.title)}</a></p><p>${esc(short)}</p>`;
}
