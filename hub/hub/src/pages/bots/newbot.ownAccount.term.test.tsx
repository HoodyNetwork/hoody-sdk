// New Bot in the terminal: the model field stands in the form, its list opens over it with every provider on top and the way to
// all models at its foot, and Escape leads back to the form.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import overlay from '../../kit/overlays/strings.en.json';
import list from '../../kit/pick/strings.en.json';
import { domLedger } from '../../term/jsx/dom';
import strings from './parts/newbot2/strings.en.json';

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
  expect(y, `${words} is not in: ${frame}`).toBeGreaterThanOrEqual(0);
  await s!.click(rows[y]!.indexOf(words) + 2, y);
};

test('New Bot: the model field stands in the form, its list is one press away and one press back', async () => {
  s = await renderPage({ page: 'bots', path: '/bots?drawer=new&initial=c-atlas', cols: 120, rows: 60, settleMs: 3000 });
  const form = await until((f) => f.includes('Hoody Free'));
  expect(form, form.replace(/\s+/g, ' ')).toContain(strings.job);
  expect(form).not.toContain(list['model.all']);
  await pressAt(form, 'Hoody Free');
  const open = await until((f) => f.includes(list['model.all']));
  for (const words of ['Claude', 'OpenAI', 'Google', list['model.all']]) expect(open, open.replace(/\s+/g, ' ')).toContain(words);
  await s.keys.press('escape');
  const back = await until((f) => !f.includes(list['model.all']));
  expect(back).toContain(strings.job);
  expect(back).toContain('Hoody Free');
  // Close closes New Bot at the first press.
  const close = `[× ${overlay.close}]`;
  await pressAt(back, close);
  const shut = await until((f) => !f.includes(close));
  expect(shut).not.toContain(strings.job);
  // Every handler the form, the list and the drawer carry is one the terminal runs.
  const { unsupported } = domLedger();
  const wrong = JSON.stringify({ traps: s.trapsAt, failures: s.failures, unsupported });
  expect({ traps: s.trapsAt, failures: s.failures, unsupported }, wrong).toEqual({ traps: [], failures: [], unsupported: {} });
}, 180_000);
