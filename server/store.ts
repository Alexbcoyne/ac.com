import { addDays, isDay, today, weekStart } from '../src/lib/days';
import type { BestEntry } from '../src/lib/bests';
import type { Kind, Note } from '../src/lib/render';

export interface Session { id: number; day: string; kind: Kind }
export type NoteInput = Omit<Note, 'id'>;
type Input = Record<string, unknown>;

const KINDS: unknown[] = ['run', 'ride', 'gym'];

export async function weekSessions(db: D1Database, day = today()): Promise<Session[]> {
  const from = weekStart(day);
  const { results } = await db
    .prepare('SELECT id, day, kind FROM sessions WHERE day >= ? AND day < ? ORDER BY day, id')
    .bind(from, addDays(from, 7))
    .all<Session>();
  return results;
}

export async function recentSessions(db: D1Database): Promise<Session[]> {
  return (await db.prepare('SELECT id, day, kind FROM sessions ORDER BY day DESC, id DESC LIMIT 15').all<Session>()).results;
}

/** A valid session, or what is wrong with it. */
export function checkSession(input: Input, now = today()): { day: string; kind: Kind } | string {
  if (!KINDS.includes(input.kind)) return 'Choose run, ride or gym.';
  if (!isDay(input.day)) return 'Choose a date.';
  if (input.day > now) return "That date hasn't happened yet.";
  if (input.day < addDays(now, -366)) return 'That date is more than a year ago.';
  return { day: input.day, kind: input.kind as Kind };
}

export async function notes(db: D1Database, limit = 50): Promise<(Note & { cheers: number })[]> {
  const { results } = await db
    .prepare('SELECT id, day, tag, title, body, cheers FROM notes ORDER BY day DESC, id DESC LIMIT ?')
    .bind(limit)
    .all<Note & { cheers: number }>();
  return results;
}

/** A valid note, or what is wrong with it. */
export function checkNote(input: Input, now = today()): NoteInput | string {
  const text = (name: string) => (typeof input[name] === 'string' ? (input[name] as string).replace(/\r\n/g, '\n').trim() : '');
  const note = { day: input.day, tag: text('tag'), title: text('title'), body: text('body') };
  if (!isDay(note.day)) return 'Choose a date.';
  if (note.day > now) return "That date hasn't happened yet.";
  if (!note.tag || note.tag.length > 30) return 'The label needs 1 to 30 characters.';
  if (!note.title || note.title.length > 120) return 'The heading needs 1 to 120 characters.';
  if (!note.body || note.body.length > 5000) return 'The note needs 1 to 5,000 characters.';
  return { ...note, day: note.day };
}

export async function bestEntries(db: D1Database): Promise<BestEntry[]> {
  return (await db.prepare('SELECT distance, seconds, set_on FROM bests').all<BestEntry>()).results;
}
