// New Bot in the terminal: the models stand in one list in the form, Claude among them by its own name; under them the one
// checkbox about the helpers; "More models" opens the whole list in the same drawer and Escape leads back to the form.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import overlay from '../../kit/overlays/strings.en.json';
import pick from '../../kit/pickers/ModelPick.strings.en.json';
import { domLedger } from '../../term/jsx/dom';
import strings from './strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}
const pressAt = async (frame: string, words: string) => {
  const rows = frame.split('\n');
  const y = rows.findIndex((r) => r.includes(words));
  expect(y).toBeGreaterThanOrEqual(0);
  await s!.click(rows[y]!.indexOf(words) + 2, y);
};

test('New Bot: the models stand in the form, and the whole list is one press away and one press back', async () => {
  s = await renderPage({ page: 'bots', path: '/bots?drawer=new&initial=c-atlas', cols: 120, rows: 60, settleMs: 3000 });
  const form = await until((f) => f.includes(pick['row.more']));
  const at = (words: string) => form.split('\n').findIndex((r) => r.includes(words));
  expect(form).toContain(strings['newbot.instructions']);
  expect(at('Hoody Free')).toBeGreaterThan(at(strings['newbot.which']));
  expect(at('Claude')).toBeGreaterThan(at('Hoody Free'));
  expect(at(pick['row.more'])).toBeGreaterThan(at('Claude'));
  expect(at(strings['helpers.followHelp'])).toBeGreaterThan(at(pick['row.more']));
  await pressAt(form, pick['row.more']);
  await until((f) => !f.includes(strings['newbot.instructions']));
  expect(s.frame).toContain(strings['newBot.model.pick']);
  await s.keys.press('escape');
  const back = await until((f) => f.includes(strings['newbot.instructions']));
  expect(back).toContain(pick['row.more']);
  // Close closes New Bot at the first press.
  const close = `[× ${overlay.close}]`;
  await pressAt(back, close);
  const shut = await until((f) => !f.includes(close));
  expect(shut).not.toContain(strings['newbot.instructions']);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
  // Every handler the form, the list and the drawer carry is one the terminal runs.
  expect(domLedger().unsupported).toEqual({});
}, 180_000);
