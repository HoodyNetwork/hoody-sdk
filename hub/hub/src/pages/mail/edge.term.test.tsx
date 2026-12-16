// Email in a terminal: first use, failed reads and the first mailbox.
//   - the Inbox keeps its When column at 120x40 (the shell's sidebar and the rail leave about 70 columns), and a
//     conversation's "+1" stays after a long sender at 80x24 (the address is cut, the count never, as on the web);
//   - Usage at 80 columns keeps a mailbox's "Almost at the limit" (a fact row's warn tag wraps, it never vanishes);
//   - Addresses at 80x24 keeps the State column;
//   - a recipient in Compose is drawn once, with a short remove mark whose name says what it removes.
// Words are read from the files on disk: the terminal app writes its own wording into the imported string tables.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';

const SRC = path.resolve(import.meta.dir, '../..');
const read = (name: string) => JSON.parse(readFileSync(path.join(SRC, name), 'utf8')) as Record<string, string>;
const web = read('pages/mail/strings.en.json');
const field = read('kit/forms/AddressListField.strings.en.json');

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function one(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 8 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n, `${role} ${String(name)}`).toBeDefined();
  return n!;
}
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 10 && !ok(); i++) await s!.settle();
}
/** The frame's lines that hold `text`. */
const linesWith = (text: string): string[] => s!.frame.split('\n').filter((l) => l.includes(text));

test('the Inbox at 120x40 keeps its When column', async () => {
  s = await renderPage({ page: 'mail', cols: 120, rows: 40, path: '/mail' });
  await until(() => s!.frame.includes('billing@acme.example.test'));
  expect(s.frame, s.frame).toContain(` ${web['col.when']!}`);
  expect(linesWith('billing@acme.example.test').every((l) => /\b20\d\d\b/.test(l)), s.frame).toBe(true);
});

test('the Inbox at 80x24 keeps a conversation\'s +1 after a long sender', async () => {
  s = await renderPage({ page: 'mail', cols: 80, rows: 24, path: '/mail' });
  await until(() => s!.frame.includes('billing@acme'));
  // The first conversation: billing@acme.example.test and one more, "Your invoice for October".
  const row = linesWith('billing@acme')[0] ?? '';
  expect(row, s.frame).toMatch(/\+1/);
});

test('Usage at 80 columns keeps "Almost at the limit" on the mailbox near its limit', async () => {
  // 80 columns is what cut the tag (then two cards side by side; now one card a row, as Usage asks for 44-column cards);
  // 48 rows keep the Storage card's per-mailbox rows in the frame below the Sending card, the cache help and Show all realms.
  s = await renderPage({ page: 'mail', fx: 'usageNear', cols: 80, rows: 48, path: '/mail/usage' });
  await until(() => s!.frame.includes('Storage per mailbox'));
  // The words may wrap on a narrow row: what counts is that the tag is drawn, not dropped.
  expect(s.frame, s.frame).toContain(web['usage.nearLimit']!.split(' ')[0]!);
});

test('Addresses at 80x24 keeps the State column', async () => {
  s = await renderPage({ page: 'mail', cols: 80, rows: 24, path: '/mail/addresses' });
  await until(() => s!.frame.includes('ada@hoody.email'));
  const head = linesWith(web['col.address']!).find((l) => l.includes(web['col.kind']!)) ?? '';
  expect(head, s.frame).toContain(web['col.state']!);
});

test('a recipient in Compose is drawn once, with a short remove mark named for it', async () => {
  s = await renderPage({ page: 'mail', cols: 80, rows: 24, path: '/mail?new=1' });
  const to = await one('textbox', new RegExp(`^${web['compose.to']!}`));
  act(to, 'focus');
  await s.settle();
  await s.keys.type('bob@example.test');
  await s.keys.press('enter');
  await until(() => all('button', field['remove']!.replace('{{address}}', 'bob@example.test')).length > 0);
  expect(all('button', field['remove']!.replace('{{address}}', 'bob@example.test')).length, s.frame).toBe(1);
  const line = linesWith('bob@example.test')[0] ?? '';
  expect(line.split('bob@example.test').length - 1, s.frame).toBe(1);
  expect(line, s.frame).not.toContain('[Remove');
});
