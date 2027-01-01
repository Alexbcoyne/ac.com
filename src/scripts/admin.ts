import { send } from './send';
import { longDate, plural } from '../lib/format';

interface Session { id: number; day: string; kind: string }
interface Note { id: number; day: string; tag: string; title: string; body: string; cheers: number }
interface State { today: string; week: number; sessions: Session[]; notes: Note[] }

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const status = $<HTMLElement>('[data-status]');
const sessionForm = $<HTMLFormElement>('[data-form="session"]');
const noteForm = $<HTMLFormElement>('[data-form="note"]');
const cancel = $<HTMLButtonElement>('[data-cancel]');
const KINDS: Record<string, string> = { run: 'Run', ride: 'Ride', gym: 'Gym' };
let editing: number | null = null;
let today = '';

const field = (form: HTMLFormElement, name: string) => form.elements.namedItem(name) as HTMLInputElement;

function button(label: string, about: string, action: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'button';
  b.textContent = label;
  b.setAttribute('aria-label', `${label} ${about}`);
  b.addEventListener('click', action);
  return b;
}

function list(name: string, items: [text: string, ...buttons: HTMLButtonElement[]][], empty: string) {
  const rows = (items.length ? items : [[empty] as [string]]).map(([text, ...buttons]) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = text;
    li.append(span, ...buttons);
    return li;
  });
  $(`[data-list="${name}"]`).replaceChildren(...rows);
}

/** Send a change, then show what the server now has. */
async function change(message: string, path: string, data?: unknown, method?: string): Promise<boolean> {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('main button')];
  buttons.forEach((b) => (b.disabled = true));
  status.textContent = 'Saving…';
  const problem = await send(`/admin/api/${path}`, data, method);
  const loaded = problem ? false : await load();
  buttons.forEach((b) => (b.disabled = false));
  if (problem) status.textContent = problem;
  else if (loaded) status.textContent = message;
  return !problem;
}

function edit(note: Note | null) {
  editing = note?.id ?? null;
  noteForm.reset();
  field(noteForm, 'day').value = note?.day ?? today;
  if (note) for (const name of ['tag', 'title', 'body'] as const) field(noteForm, name).value = note[name];
  $('[data-note-heading]').textContent = note ? 'Edit note' : 'Write a note';
  noteForm.querySelector('button')!.textContent = note ? 'Save changes' : 'Publish';
  cancel.hidden = !note;
  if (note) field(noteForm, 'title').focus();
}

function show(state: State) {
  for (const form of [sessionForm, noteForm]) {
    const day = field(form, 'day');
    day.max = state.today;
    if (!day.value || day.value === today) day.value = state.today;
  }
  today = state.today;
  $('[data-week]').textContent = String(state.week);
  list('sessions', state.sessions.map((s) => {
    const text = `${KINDS[s.kind]}, ${longDate(s.day)}`;
    return [text, button('Delete', text, () => {
      if (confirm(`Delete "${text}"?`)) change('Session deleted.', `sessions/${s.id}`, undefined, 'DELETE');
    })];
  }), 'No sessions yet.');
  list('notes', state.notes.map((n) => [
    `${n.title} (${n.tag}, ${longDate(n.day)}), ${plural(n.cheers, 'cheer')}`,
    button('Edit', n.title, () => edit(n)),
    button('Delete', n.title, async () => {
      if (!confirm(`Delete "${n.title}"? This can't be undone.`)) return;
      if ((await change('Note deleted.', `notes/${n.id}`, undefined, 'DELETE')) && editing === n.id) edit(null);
    }),
  ]), 'No notes yet.');
}

async function load(): Promise<boolean> {
  try {
    const response = await fetch('/admin/api/state', { signal: AbortSignal.timeout(15000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    show(data);
    status.textContent = 'Up to date.';
    return true;
  } catch (e) {
    // A signed-out request is redirected to the sign-in page, which fetch can't follow.
    const reason = e instanceof Error && e.name === 'Error' ? e.message : 'You may be offline or signed out.';
    status.textContent = `Couldn't load: ${reason} Reload the page.`;
    return false;
  }
}

sessionForm.addEventListener('submit', (e) => {
  e.preventDefault();
  change('Session logged.', 'sessions', Object.fromEntries(new FormData(sessionForm)));
});

noteForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(noteForm));
  const saved = editing
    ? await change('Note updated.', `notes/${editing}`, data, 'PUT')
    : await change('Note published.', 'notes', data);
  if (saved) edit(null);
});

cancel.addEventListener('click', () => edit(null));
load();
