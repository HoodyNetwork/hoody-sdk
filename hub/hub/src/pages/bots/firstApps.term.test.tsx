// The Chat apps tab in the terminal for a Bot without any app: under the apps to set up, who may write to it, what that costs, what
// one can do there and the example, all in words. The example's two decisions have no brackets, so they do not look like buttons.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import words from './parts/apps/apps.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const PATH = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps';
/** The screen as one line: a sentence may run over two rows. */
const said = (): string => s!.frame.replace(/[│┃█▌░▀▄]/g, ' ').replace(/\s+/g, ' ');
async function until(text: string): Promise<void> {
  const end = performance.now() + 30_000;
  while (!said().includes(text) && performance.now() < end) { await new Promise((r) => setTimeout(r, 100)); await s!.settle(); }
  expect(said()).toContain(text);
}

test('no app yet: the answers, the uses and the example stand under the apps (120x60)', async () => {
  s = await renderPage({ page: 'bots', fx: 'noChannels', path: PATH, cols: 120, rows: 60 });
  await until(words['facts.who.say']);
  for (const w of [words['facts.cost.say'], words['uses.title'], words['uses.group.say'], words['try.title'], words['try.you'], 'git push']) expect(said()).toContain(w);
  expect(said()).toContain(`${words['try.once']} · ${words['try.deny']}`);
  expect(said()).not.toContain(`[${words['try.once']}`);
  expect(s.frame.split('\n').filter((l) => l.includes('[Set up]'))).toHaveLength(3);
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
}, 180_000);

test('an app connected: none of it', async () => {
  s = await renderPage({ page: 'bots', fx: 'channelsSome', path: PATH, cols: 120, rows: 60 });
  await until('Can be set up');
  expect(said()).not.toContain(words['facts.who']);
  expect(said()).not.toContain(words['try.title']);
}, 180_000);
