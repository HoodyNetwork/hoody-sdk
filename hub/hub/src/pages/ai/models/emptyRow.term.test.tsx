// Models & keys in the terminal: a model's row says how its last change ended only when there was one. Its bare label ("AI helper and tasks",
// a second "Bots") stood there with nothing under it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import strings from '../strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('/ai/models at 100x60: no heading without anything under it', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models', cols: 100, rows: 60, settleMs: 3000 });
  await s.settle();
  expect(s.frame).toContain('Which AI answers');
  expect(s.frame).not.toContain(strings['def.helper']);
  expect(s.failures).toEqual([]);
}, 120_000);
