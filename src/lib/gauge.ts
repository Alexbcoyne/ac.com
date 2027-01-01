/** The dial drawing. Each needle is a fraction from 0 to 1. */
export interface GaugeProps { fill?: number; needles: { at: number; color?: string; long?: boolean }[]; label?: string; width?: number }

export function gauge({ fill, needles, label, width = 240 }: GaugeProps): string {
  const arc = (d: string, stroke: string, size: number, dash = '') =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${size}"${dash && ` pathLength="100" stroke-dasharray="${dash}"`}/>`;
  const outer = 'M20 100A80 80 0 0 1 180 100';
  const lines = needles.map((n) =>
    `<line x1="100" y1="100" x2="${n.long ? 30 : 40}" y2="100" stroke="${n.color ?? 'var(--ink)'}" stroke-width="5" transform="rotate(${n.at * 180} 100 100)"/>`).join('');
  return `<svg viewBox="0 0 200 118" style="width:100%;max-width:${width}px" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${arc(outer, 'var(--line)', 16)}${fill ? arc(outer, 'var(--accent)', 16, `${fill * 100} 100`) : ''}${arc('M32 100A68 68 0 0 1 168 100', 'var(--ink)', 6, '0.5 9.45')}${lines}<circle cx="100" cy="100" r="9" fill="var(--ink)"/></svg>`;
}
