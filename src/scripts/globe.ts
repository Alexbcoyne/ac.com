import { globePaths, HOME, type Point } from '../lib/globe';

/** Lets visitors turn the globe. Without it, the globe is a still picture. */
async function start(root: HTMLElement) {
  const land = (await import('../data/land.json')).default as Point[][];
  const svg = root.querySelector('svg')!;
  const run = Number(root.dataset.run);
  const ride = Number(root.dataset.ride);
  let { lon, lat } = HOME;
  let queued = false;

  const draw = () => {
    queued = false;
    for (const [name, d] of Object.entries(globePaths(land, run, ride, lon, lat)))
      svg.querySelector(`[data-path="${name}"]`)?.setAttribute('d', d);
  };
  const redraw = () => {
    if (!queued) requestAnimationFrame(draw);
    queued = true;
  };

  let last: { x: number; y: number } | null = null;
  svg.addEventListener('pointerdown', (e) => {
    last = { x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!last) return;
    lon -= (e.clientX - last.x) * 0.4;
    lat = Math.max(-70, Math.min(70, lat + (e.clientY - last.y) * 0.4));
    last = { x: e.clientX, y: e.clientY };
    redraw();
  });
  for (const end of ['pointerup', 'pointercancel'] as const) svg.addEventListener(end, () => (last = null));

  root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((button) =>
    button.addEventListener('click', () => {
      if (button.dataset.turn === 'home') ({ lon, lat } = HOME);
      else lon += button.dataset.turn === 'east' ? 30 : -30;
      redraw();
    }),
  );

  root.querySelectorAll<HTMLElement>('[data-controls]').forEach((el) => (el.hidden = false));
  root.classList.add('ready');
}

document.querySelectorAll<HTMLElement>('[data-globe]').forEach(start);
