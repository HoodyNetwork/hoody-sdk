// The palette's Recent never keeps a page's named thing: an Email mailbox found by typing its
// address is read through the navCount reader only while text is typed, so on the empty field Recent could not list it,
// yet it took one of Recent's five places. Picking one leaves Recent as it was: the five last runs still show.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The palette's rows under RECENT (the text inside its box), up to the next section title (in capitals). */
const recentRows = (f: string): string[] => {
  const lines = f.split('\n');
  const at = lines.findIndex((l) => /│ RECENT\b/.test(l));
  if (at < 0) return [];
  const left = lines[at]!.indexOf('│ RECENT');
  const rows: string[] = [];
  for (const l of lines.slice(at + 1)) {
    const text = (l.slice(left + 1).split('│')[0] ?? '').replace(/[▌›]/g, ' ').trim();
    if (!text || /^[A-Z][A-Z ]+$/.test(text)) break;
    rows.push(text);
  }
  return rows;
};

async function run(text: string, want: RegExp): Promise<void> {
  await s!.keys.press('k', { ctrl: true });
  await s!.settle();
  await s!.keys.type(text);
  let f = await s!.settle();
  for (let i = 0; i < 20 && !want.test(f); i++) f = await s!.settle();
  expect(f, f).toMatch(want);
  await s!.keys.press('return');
  await s!.settle();
}

test('a mailbox picked from the palette takes no place in Recent: the five runs before it still show', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  for (const name of ['Home', 'Bots', 'Notes', 'Computers', 'Scripts']) await run(name, new RegExp(name));
  await run('ada@hoody', /ada@hoody\.email/);
  await s.keys.press('k', { ctrl: true });
  const f = await s.settle();
  const rows = recentRows(f);
  expect(rows.length, f).toBe(5);
  expect(rows.some((r) => r.includes('ada@hoody')), f).toBe(false);
  expect(rows[0], f).toContain('Scripts');
}, 480_000);
