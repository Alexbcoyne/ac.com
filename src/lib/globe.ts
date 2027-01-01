export type Point = [lon: number, lat: number];

export const EQUATOR_KM = 40075;
export const HOME = { lon: 10, lat: 20 };
const START_LON = -9;
const RAD = Math.PI / 180;

/** Draw lines on the near side of a globe of radius 100, centred on lon0, lat0. */
export function globePath(lines: Point[][], lon0: number, lat0: number): string {
  const s0 = Math.sin(lat0 * RAD);
  const c0 = Math.cos(lat0 * RAD);
  let d = '';
  for (const line of lines) {
    let drawing = false;
    for (const [lon, lat] of line) {
      const l = (lon - lon0) * RAD;
      const cp = Math.cos(lat * RAD);
      const sp = Math.sin(lat * RAD);
      if (s0 * sp + c0 * cp * Math.cos(l) < 0) {
        drawing = false;
        continue;
      }
      const x = (100 * cp * Math.sin(l)).toFixed(1);
      const y = (-100 * (c0 * sp - s0 * cp * Math.cos(l))).toFixed(1);
      d += `${drawing ? 'L' : 'M'}${x} ${y}`;
      drawing = true;
    }
  }
  return d;
}

/** A distance drawn eastwards from Ireland's longitude along a line of latitude. */
export function arc(km: number, lat: number): Point[] {
  const span = (km / EQUATOR_KM) * 360;
  return Array.from({ length: 61 }, (_, i): Point => [START_LON + (span * i) / 60, lat]);
}

export function grid(): Point[][] {
  const lines: Point[][] = [];
  for (let lon = -180; lon < 180; lon += 30)
    lines.push(Array.from({ length: 33 }, (_, i): Point => [lon, -80 + i * 5]));
  for (let lat = -60; lat <= 60; lat += 30)
    lines.push(Array.from({ length: 73 }, (_, i): Point => [-180 + i * 5, lat]));
  return lines;
}

export function globePaths(land: Point[][], runKm: number, rideKm: number, lon: number, lat: number) {
  return {
    grid: globePath(grid(), lon, lat),
    land: globePath(land, lon, lat),
    run: globePath([arc(runKm, 3)], lon, lat),
    ride: globePath([arc(rideKm, -4)], lon, lat),
    start: globePath([[[START_LON, 53.3], [START_LON, 53.3]]], lon, lat),
  };
}

export const share = (km: number) => `${((km / EQUATOR_KM) * 100).toFixed(1)}%`;
