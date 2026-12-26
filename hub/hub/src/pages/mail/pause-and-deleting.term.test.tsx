// Email in a terminal: outgoing email stopped for everybody says so and never blames the account; a mailbox being deleted
// is no inbox of the rail, and its own page says until when it can be restored; a throwaway's last day stands in its row,
// whole; a DNS record's value is shown whole.
// Words are read from the files on disk: the terminal app writes its own wording into the imported string tables.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { freezeClock, thawClock } from '../../../scripts/term/clock';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { WORLD_NOW } from '@core';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
const WORK = '7b0000000000000000000002';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The frame as one line of words: borders and line breaks out, so a wrapped sentence reads whole. */
const words = (): string => s!.frame.replace(/[│┃▌▐█─━╭╮╰╯┌┐└┘├┤┬┴┼]/g, ' ').replace(/\s+/g, ' ');
/** The page's own words: without the two lists left of it at 120 columns, and without the buttons (one that stands at the
 *  end of a wrapped sentence's first line is no part of it). */
const said = (cols: number): string => s!.frame.split('\n').map((l) => (cols === 120 ? l.split('│').slice(2).join(' ') : l)).join(' ')
  .replace(/\[[^\]]*\]/g, ' ').replace(/[│┃▌▐█▀▄─━]/g, ' ').replace(/\s+/g, ' ');
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 14 && !ok(); i++) await s!.settle();
}
const first = (sentence: string): string => sentence.split(/[.,:]/)[0]!;

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: a stop of everybody says so, and nothing about this account or support`, async () => {
    s = await renderPage({ page: 'mail', fx: 'pausedForAll', cols, rows, path: '/mail' });
    await until(() => words().includes(first(web['sus.everyone']!)));
    expect(words(), s.frame).toContain(first(web['sus.everyone']!));
    expect(words(), s.frame).not.toContain(first(web['sus.other']!));
    expect(words(), s.frame).not.toContain(web['sus.ask']!);
  }, 240_000);

  test(`${cols}x${rows}: a mailbox being deleted says until when it can be restored`, async () => {
    s = await renderPage({ page: 'mail', fx: 'workDeleting', cols, rows, path: `/mail/addresses/${WORK}` });
    await until(() => words().includes(web['box.deleting']!));
    expect(words(), s.frame).toContain(web['box.deleting']!);
    expect(said(cols), s.frame).toContain(web['box.restoreUntil']!.split('{{when}}')[0]!.trim());
    expect(words(), s.frame).toContain(web['addr.restore']!);
  }, 240_000);
}

test('the rail leaves a mailbox being deleted out', async () => {
  s = await renderPage({ page: 'mail', fx: 'workDeleting', cols: 120, rows: 40, path: '/mail' });
  const rail = (): string => s!.frame.split('\n').map((l) => l.split('│')[1] ?? '').join('\n');
  await until(() => rail().includes('ada@'));
  expect(rail(), s.frame).toContain('ada@');
  expect(rail(), s.frame).not.toContain('work@');
}, 240_000);

test('a throwaway with an end says its last day in the row, whole', async () => {
  // The day the sample addresses are dated from: on the frames' own day, 19 days later, this one has ended.
  freezeClock(WORLD_NOW);
  try {
    s = await renderPage({ page: 'mail', cols: 120, rows: 70, path: '/mail/addresses?q=quiet-otter' });
    const day = /Until [A-Z][a-z]{2} \d{1,2}, \d{4}/;
    await until(() => day.test(s!.frame));
    expect(s.frame, s.frame).toMatch(day);
  } finally {
    s?.close();
    s = null;
    thawClock();
  }
}, 240_000);

test('80 columns: the proof a person publishes is shown whole', async () => {
  s = await renderPage({ page: 'mail', cols: 80, rows: 60, path: '/mail/domains/d00000000000000000000002' });
  const whole = /hoody-verify=[0-9a-f]{32}/;
  await until(() => whole.test(s!.frame));
  expect(s.frame, s.frame).toMatch(whole);
}, 240_000);
