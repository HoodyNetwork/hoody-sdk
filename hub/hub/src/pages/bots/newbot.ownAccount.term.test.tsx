// New Bot in the terminal: "use your own account" is said beside the model and opens the chooser at the three account cards,
// and the instructions are a plain field of the form.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import mc from '../../kit/pickers/ModelChooser.strings.en.json';
import strings from './strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('New Bot: the own-account line opens the chooser at Claude, OpenAI and Google', async () => {
  s = await renderPage({ page: 'bots', path: '/bots?drawer=new&initial=c-atlas', cols: 120, rows: 60, settleMs: 3000 });
  const form = await until((f) => f.includes(strings['newbot.ownAccount']));
  expect(form).toContain(strings['newBot.model.changeName']);
  expect(form).toContain(strings['newbot.ownAccount']);
  expect(form).toContain(strings['newbot.instructions']);
  const rows = form.split('\n');
  const y = rows.findIndex((r) => r.includes(strings['newbot.ownAccount']));
  // One left edge: the line starts under the field's label.
  expect(rows[y]!.indexOf(strings['newbot.ownAccount'])).toBe(rows.find((r) => r.includes(strings['newbot.instructions']))!.indexOf(strings['newbot.instructions']));
  await s.click(rows[y]!.indexOf(strings['newbot.ownAccount']) + 2, y);
  const list = await until((f) => f.includes(mc['mc.accounts']) && f.includes(mc['mc.account.chatSign']));
  const at = (words: string) => list.split('\n').findIndex((r) => r.includes(words));
  expect(at(mc['mc.accounts'])).toBeGreaterThan(at('Hoody Free'));
  expect(at(mc['mc.account.title.claude'])).toBeGreaterThan(at(mc['mc.accounts']));
  expect(at(mc['mc.account.title.chatgpt'])).toBeGreaterThanOrEqual(at(mc['mc.account.title.claude']));
  expect(at(mc['mc.account.title.antigravity'])).toBeGreaterThanOrEqual(at(mc['mc.account.title.chatgpt']));
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 180_000);
