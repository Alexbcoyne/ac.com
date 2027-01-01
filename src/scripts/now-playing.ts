// Keep the song current while someone is looking at the page.
const panel = document.querySelector<HTMLElement>('[data-live="now"], [data-live="now-brief"]')!;
const brief = panel.dataset.live === 'now-brief';
let shown = '';

async function refresh() {
  if (document.hidden || panel.contains(document.activeElement)) return;
  try {
    const response = await fetch('/api/now-playing', { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(String(response.status));
    const { art, text } = (await response.json()) as { art: string; text: string };
    const html = brief ? text : art + text;
    if (html !== shown) panel.innerHTML = shown = html;
  } catch {
    // Keep the last song, but don't claim it's still on.
    if (panel.querySelector('a')) panel.querySelector('h3')!.textContent = 'Last played';
    shown = '';
  }
}

if (!panel.querySelector('a')) refresh();
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange', refresh);

export {};
