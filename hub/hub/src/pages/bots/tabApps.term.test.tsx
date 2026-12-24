// The Chat apps tab in the terminal, some apps connected: the strip names each app after its sign (without room for the
// names the signs alone: kit/controls/Tabs.marks.term.test.tsx), and the page lists the unconnected one under the table with
// its own Set up, which opens the add flow on it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const PATH = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps';
const until = async (text: string) => {
  const end = performance.now() + 30_000;
  while (!s!.frame.includes(text) && performance.now() < end) { await new Promise((r) => setTimeout(r, 100)); await s!.settle(); }
  expect(s!.frame).toContain(text);
};

test('names and signs on the strip; Set up opens the add flow on that app (120x40)', async () => {
  s = await renderPage({ page: 'bots', fx: 'channelsSome', path: PATH, cols: 120, rows: 40 });
  await until('Can be set up');
  expect(s.frame).toContain('Chat apps ●Telegram ‖Discord ○Slack');
  const lines = s.frame.split('\n');
  const y = lines.findIndex((l) => l.includes('[Set up]'));
  expect(lines[y]).toContain('Slack');
  expect(lines.filter((l) => l.includes('[Set up]'))).toHaveLength(1);
  await s.click((lines[y] ?? '').indexOf('[Set up]') + 2, y);
  await until('App token');
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
}, 180_000);
