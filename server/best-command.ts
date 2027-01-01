import { DISTANCES, bestsTable, fastest, findDistance, formatSet, formatTime, parseTime } from '../src/lib/bests';
import { isDay, today } from '../src/lib/days';
import { bestEntries } from './store';

const HELP = [
  '`/best 5k 20:15` saves a time set today.',
  '`/best half 1:38:20 2027-04` saves one from another month or day.',
  '`/best list` shows the table. `/best undo` removes the last time you added.',
  `Distances: ${DISTANCES.map((d) => d.aliases[0]).join(', ')}.`,
].join('\n');

/** Run the text after `/best` and return the reply. */
export async function bestCommand(db: D1Database, text: string, now = today()): Promise<string> {
  const [first = '', time = '', when = now, ...rest] = text.trim().split(/\s+/);
  const word = first.toLowerCase();

  if (word === 'list' && !time) {
    const { year, rows } = bestsTable(await bestEntries(db));
    return rows.map((r) => `*${r.distance}* ${r.best} (${r.set}), ${year}: ${r.thisYear}`).join('\n') || 'No times yet.';
  }

  if (word === 'undo' && !time) {
    const gone = await db
      .prepare("DELETE FROM bests WHERE id = (SELECT MAX(id) FROM bests WHERE source = 'slack') RETURNING distance, seconds")
      .first<{ distance: string; seconds: number }>();
    return gone ? `Removed ${gone.distance} ${formatTime(gone.seconds)}.` : 'Nothing to undo.';
  }

  const distance = findDistance(word);
  if (!distance || !time || rest.length) return HELP;
  const seconds = parseTime(time);
  if (seconds === null) return `I can't read "${time.slice(0, 20)}" as a time. Use 20:15 or 1:38:20.`;
  const pace = seconds / distance.km;
  if (pace < 130 || pace > 900) return `${formatTime(seconds)} doesn't look right for ${distance.name}. Use h:mm:ss for times over an hour.`;
  if (!isDay(when.length === 7 ? `${when}-01` : when) || when < '2000') return 'Write the date as 2027-04 or 2027-04-18.';
  if (when > now) return "That date hasn't happened yet.";

  const mine = (await bestEntries(db)).filter((e) => e.distance === distance.name);
  const best = fastest(mine);
  const year = when.slice(0, 4);
  const yearBest = fastest(mine.filter((e) => e.set_on.startsWith(year)));
  if (yearBest && yearBest.seconds <= seconds)
    return `No change: your ${year} ${distance.name} best is already ${formatTime(yearBest.seconds)}.`;

  await db.prepare('INSERT INTO bests (distance, seconds, set_on) VALUES (?, ?, ?)').bind(distance.name, seconds, when).run();
  if (best && best.seconds <= seconds)
    return `Saved: ${distance.name} ${formatTime(seconds)}, your best of ${year}. All-time is still ${formatTime(best.seconds)} (${formatSet(best.set_on)}).`;
  return `New all-time ${distance.name} best: ${formatTime(seconds)}.${best ? ` That beats ${formatTime(best.seconds)} (${formatSet(best.set_on)}).` : ''}`;
}
