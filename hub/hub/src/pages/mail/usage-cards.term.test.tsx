// Usage in a terminal at 80 columns: the page asks the kit for 44-column cards (DashboardPage cardMin), so each card has
// its own row and a mailbox's address is drawn whole on its line, never cut mid-word ("work@ada.hoody.emai" / "l").
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';

const SRC = path.resolve(import.meta.dir, '../..');
const web = JSON.parse(readFileSync(path.join(SRC, 'pages/mail/strings.en.json'), 'utf8')) as Record<string, string>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 10 && !ok(); i++) await s!.settle();
}

test('Usage at 80 columns lays out one card per row; a long address is never split mid-word', async () => {
  s = await renderPage({ page: 'mail', fx: 'usageNear', cols: 80, rows: 40, path: '/mail/usage' });
  const sending = web['usage.card.sending']!;
  const storage = web['usage.card.storage']!;
  await until(() => s!.frame.includes('work@ada.hoody.'));
  const lines = s.frame.split('\n');
  // The Sending today card's title row holds no second card.
  const head = lines.find((l) => l.includes(sending)) ?? '';
  expect(head, s.frame).not.toContain(`── ${storage} `);
  // The address is whole on every line that draws it, beside its count.
  const addr = lines.filter((l) => l.includes('work@ada.hoody.'));
  expect(addr.length, s.frame).toBeGreaterThan(0);
  expect(addr.every((l) => l.includes('work@ada.hoody.email')), s.frame).toBe(true);
  expect(lines.some((l) => l.trim() === 'l' || /^\s*l\s{2,}/.test(l)), s.frame).toBe(false);
}, 180_000);
