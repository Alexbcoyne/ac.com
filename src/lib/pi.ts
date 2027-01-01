// What a Raspberry Pi reports, and the HTML that shows it. Never names, addresses or hosts.
import { fraction } from './format';
import { gauge } from './gauge';

export type PiId = 'pi1' | 'pi2';
export interface Beat { at: number; temp: number; cpu: number; memory: number; disk: number; uptime: number; load: [number, number, number] }

export const PIS: [PiId, string][] = [['pi1', 'Pi 1'], ['pi2', 'Pi 2']];
/** A Pi reports every minute, and is offline once three reports have been missed. */
export const EVERY = 60;
const LATE = EVERY * 3 + 15;

export const isOnline = (beat: Beat, now: number) => now - beat.at <= LATE;

export function uptimeText(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${Math.floor(m / 1440)} d ${Math.floor(m / 60) % 24} h ${m % 60} m`;
}

export function agoText(at: number, now: number): string {
  const m = Math.floor(Math.max(0, now - at) / 60);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  return new Date(at * 1000).toLocaleString('en-IE', { timeZone: 'Europe/Dublin', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** One Pi. `null` means it has never reported. Leave `beat` out if that can't be found out. */
export function piPanel(name: string, beat?: Beat | null, now = 0): string {
  const live = beat && isOnline(beat, now) ? beat : null;
  const dials: [string, number | undefined, string][] = [
    ['CPU temperature', live?.temp, '°C'], ['CPU use', live?.cpu, '%'], ['Memory used', live?.memory, '%'], ['Disk used', live?.disk, '%'],
  ];
  const cells = dials.map(([label, value, unit]) => {
    const at = fraction(value ?? 0, 100);
    const needles = [{ at, color: value === undefined ? 'var(--muted)' : undefined }];
    return `<li class="panel">${gauge({ fill: at, needles, width: 220 })}<div class="big">${value === undefined ? '-' : `${Math.round(value)} ${unit}`}</div><div class="muted">${label}</div></li>`;
  }).join('');
  const status = beat === undefined ? "Can't be reached" : beat === null ? 'Not set up yet' : live ? 'Online' : 'Offline';
  const facts = [
    [`${name} status`, status],
    ['Uptime', live ? uptimeText(live.uptime) : '-'],
    ['Load average', live ? live.load.map((n) => n.toFixed(2)).join(' / ') : '-'],
    ['Last heartbeat', beat ? agoText(beat.at, now) : '-'],
  ].map(([label, value]) => `<div><dt class="muted">${label}</dt><dd class="mid">${value}</dd></div>`).join('');
  return `<ul class="row">${cells}</ul><dl class="panel">${facts}</dl>`;
}
