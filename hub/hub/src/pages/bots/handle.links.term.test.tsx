// The owner step in a terminal: the Bot's @name stands inside its sentence and a press on it opens the Bot's chat outside.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test("the @name in the owner step opens the Bot's chat", async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'bots', fx: 'appTelegramOwner', cols: 140, rows: 60, path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps&app=ch-tg', openExternal: (url) => void opened.push(url) });
  let f = (await s.settle()).split('\n');
  const line = () => f.findIndex((l) => l.includes('private chat with @atlas_helper_bot'));
  // The page draws first and its drawer comes after it, later on a loaded machine.
  for (const end = performance.now() + 20_000; line() < 0 && performance.now() < end;) {
    await new Promise((r) => setTimeout(r, 250));
    f = (await s.settle()).split('\n');
  }
  expect(line()).toBeGreaterThan(-1);
  await s.click(f[line()]!.indexOf('@atlas_helper_bot') + 2, line());
  await s.settle();
  expect(opened).toEqual(['https://t.me/atlas_helper_bot']);
}, 60_000);
