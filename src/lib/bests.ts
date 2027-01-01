export interface BestRow { distance: string; best: string; set: string; thisYear: string }
export interface BestEntry { distance: string; seconds: number; set_on: string }

export const DISTANCES = [
  { name: '1K', km: 1, aliases: ['1k', '1km'] },
  { name: 'Mile', km: 1.609, aliases: ['mile', '1mile', '1mi'] },
  { name: '5K', km: 5, aliases: ['5k', '5km'] },
  { name: '10K', km: 10, aliases: ['10k', '10km'] },
  { name: 'Half marathon', km: 21.0975, aliases: ['half', 'hm', 'half-marathon', 'halfmarathon'] },
  { name: 'Marathon', km: 42.195, aliases: ['marathon', 'full'] },
];

export const findDistance = (text: string) => DISTANCES.find((d) => d.aliases.includes(text.toLowerCase()));

/** Seconds in 'm:ss' or 'h:mm:ss', or null. */
export function parseTime(text: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d\d)$/.exec(text);
  if (!m) return null;
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  return s > 59 || (m[1] && min > 59) ? null : h * 3600 + min * 60 + s;
}

export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'Sep 2025' from '2025-09' or '2025-09-14', or just '2025'. */
export function formatSet(setOn: string): string {
  const [year, month] = setOn.split('-');
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

export const fastest = (entries: BestEntry[]) =>
  entries.reduce<BestEntry | undefined>((a, b) => (!a || b.seconds < a.seconds ? b : a), undefined);

/** The table, with a column for the latest year that has a time in it. */
export function bestsTable(entries: BestEntry[]): { year: string; rows: BestRow[] } {
  const year = entries.reduce((y, e) => (e.set_on.slice(0, 4) > y ? e.set_on.slice(0, 4) : y), '');
  const rows = DISTANCES.flatMap(({ name }) => {
    const mine = entries.filter((e) => e.distance === name);
    const best = fastest(mine);
    if (!best) return [];
    const recent = fastest(mine.filter((e) => e.set_on.startsWith(year)));
    return [{
      distance: name,
      best: formatTime(best.seconds),
      set: formatSet(best.set_on),
      thisYear: recent ? formatTime(recent.seconds) : 'Not run',
    }];
  });
  return { year, rows };
}
