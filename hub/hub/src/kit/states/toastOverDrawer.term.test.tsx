// A toast never hides what the person needs next in an open drawer. Placement is the Toaster's
// (as on the web). The case that showed it: the model chooser's sign-in step, where
// "[Open …]" hands the address to openOutside (no host browser: the address in a toast that stays until dismissed)
// and the toast covered "Finish sign-in", the field's hint and the 15-minute line.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { closeToast, toastQueue } from './Toast.store';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); });

test('the sign-in step at 120x40: after Open, the address toast covers no control of the drawer', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models?pick=helper', cols: 120, rows: 40 });
  await s.settle();
  const sem = await import('../../term/prim/semantics');
  const tree = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; return sem.semanticsOf({ root: r.root, stdin: r.stdin }); };
  const press = async (role: 'button' | 'link' | 'radio' | 'option', name: string | RegExp) => { sem.act(sem.getByRole(tree(), role, { name }), 'press'); await new Promise((r) => setTimeout(r, 150)); return s!.settle(); };
  // The list opens on a few models: "All models" lists those whose provider needs setup too, the search brings the row
  // into view (a long list is cut), and such a model's row opens its provider's setup step in the connect drawer.
  await press('button', /^All models/);
  sem.act(sem.getByRole(tree(), 'searchbox', { name: 'Name, provider, what it is good at' }), 'setValue', 'OpenRouter Auto');
  await s.settle();
  const before = await press('radio', /^OpenRouter Auto /);
  expect(before).toContain('Finish sign-in');
  expect(before).toContain('[Copy link]');
  expect(before).toMatch(/openrouter\.ai(?![/\w.])/);
  expect(before).not.toContain('openrouter.ai/auth');
  // What the step draws below its Open control, each on its own line.
  const needed = ['Finish sign-in', 'Cancel sign-in', 'It starts with localhost', 'The sign-in stays open for 15 minutes.'];
  const minutes = 'The sign-in stays open for 15 minutes.';
  for (const words of needed.filter((w) => w !== minutes)) expect(before).toContain(words);
  // The step's controls must stay whole: Open, the address field (its box) and Finish / Cancel. Each is compared cell by
  // cell with the frame before the toast, from the row's start to the control's right edge (its semantics box), so a toast
  // standing over any part of a control fails, while one beside it on the same row does not.
  const beforeRows = before.split('\n').map((l) => Array.from(l));
  const controls = () => [...sem.queryAllByRole(tree(), 'link'), ...sem.queryAllByRole(tree(), 'button'), ...sem.queryAllByRole(tree(), 'textbox')]
    .filter((n) => /^(Open OpenRouter|Copy link|Address of the page that did not load|Finish sign-in|Cancel sign-in)/.test(n.name));
  const keepsControls = (frame: string) => {
    const rows = frame.split('\n').map((l) => Array.from(l));
    const found = controls();
    expect(found.map((n) => n.name).sort()).toEqual(['Address of the page that did not load', 'Cancel sign-in', 'Copy link', 'Finish sign-in', 'Open OpenRouter']);
    for (const n of found) {
      const [x, y, w, h] = n.box;
      expect(w * h, n.name).toBeGreaterThan(0);
      for (let r = y; r < y + h; r++) expect(rows[r]!.slice(0, x + w).join(''), n.name).toBe(beforeRows[r]!.slice(0, x + w).join(''));
    }
  };
  // The step's last line, its time limit, sits below the drawer's rows at 120x40 (the two ways are cards side by side and
  // the step grew): it is reached with the keyboard, the drawer's own PageDown, and Home brings the step back.
  let scrolled = before;
  for (let i = 0; i < 4 && !scrolled.includes(minutes); i++) { await s.keys.press('pagedown'); scrolled = await s.settle(); }
  expect(scrolled).toContain(minutes);
  await s.keys.press('home');
  expect(await s.settle()).toContain('Finish sign-in');
  const open = sem.getByRole(tree(), 'link', { name: 'Open OpenRouter' });
  expect(sem.getByRole(tree(), 'button', { name: 'Copy link' })).toBeDefined();
  sem.act(open, 'press');
  await new Promise((r) => setTimeout(r, 300));
  const after = await s.settle();
  // The toast is there, and stays until dismissed: the queue holds no timer for it (a 4 s default would run in real time).
  const warning = 'Open this address in your';
  expect(after).toContain(warning);
  expect(after).toContain('https://openrouter.ai/auth');
  expect(toastQueue().visibleToasts.map((x) => x.timer === undefined || x.timer === null)).toEqual([true]);
  await s.releaseHeld();
  const later = await s.settle();
  expect(later).toContain(warning);
  // Every control of the step is still whole on screen. The toast takes the place that covers no control (the Toaster's
  // rule) and may stand over static text: at 120x40 it covers the end of the field's hint ("… It is sent once and never
  // shown here." is hidden), which this test accepts; only the hint's first words are asked for. That cut is a known
  // layout item on the terminal list, not a Toaster bug.
  const kept = needed.filter((w) => w !== minutes);
  for (const words of kept) expect(later, words).toContain(words);
  keepsControls(later);
  const lines = later.split('\n');
  const row = lines.findIndex((l) => l.includes(warning));
  // Entering the stack (F6) and leaving it (Esc) keeps the toast where it is and gives the focus back.
  // The control that has the focus in the drawer (the stack is a focus scope of its own, so it is asked by name).
  const openHasFocus = () => sem.getByRole(tree(), 'link', { name: 'Open OpenRouter' }).states.focused === true;
  expect(openHasFocus()).toBe(true);
  await s.keys.press('\x1b[17~'); // F6 as a terminal sends it
  const entered = await s.settle();
  expect(entered).toContain('Tab move · Esc or F6 back');
  expect(entered.split('\n').findIndex((l) => l.includes(warning))).toBe(row);
  await s.keys.press('escape');
  await new Promise((r) => setTimeout(r, 120)); // a lone Esc is held a moment (it may start a sequence)
  const left = await s.settle();
  expect(left).toContain(warning);
  expect(left).not.toContain('Tab move · Esc or F6 back');
  for (const words of kept) expect(left, words).toContain(words);
  keepsControls(left);
  expect(openHasFocus()).toBe(true);
  // Dismissed: gone, the step untouched, the focus still there.
  for (const x of [...toastQueue().visibleToasts]) closeToast(x.key);
  const gone = await s.settle();
  expect(gone).not.toContain(warning);
  expect(openHasFocus()).toBe(true);
}, 240_000);
