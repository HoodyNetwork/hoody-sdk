// The first block of an opened computer ("Open on <name>") and its State row, for every state but running
// (overview-first.term.test.tsx has that one). An entry that is off is its name alone; the title line says the state.
//
// | # | Case | Why |
// |---|---|---|
// | 1 | starting, failed, expired: what cannot open is its name alone, and no State row repeats the title line | "Terminal: Start" on a computer that cannot be started; "Expired" stood there six times |
// | 2 | stopped: "Terminal: Start"; paused: "Terminal: Resume", the word of the title line's button | a paused computer said Start |
// | 3 | a start is out: names alone, the title says Starting, the plate says the state itself | the header's word is the operation then, so nothing else said Stopped |
// | 4 | a start whose answer was lost: names alone until it is known | a second Start would send it twice |
// | 5 | what is off is dim and not underlined, what opens is underlined and not dim | without colour the two looked the same |
import { afterEach, expect, test } from 'bun:test';
import { TextAttributes } from '../../term/prim/otui';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import rowStrings from '../../kit/data/ComputerRow.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

type Wrap = NonNullable<Parameters<typeof renderPage>[0]['wrapHoody']>;
async function open(sel: string, fx: string | null = null, wrapHoody?: Wrap): Promise<PageSession> {
  const p = await renderPage({ page: 'computers', path: `/computers?sel=${sel}`, fx, cols: 80, rows: 48, ...(wrapHoody ? { wrapHoody } : {}) });
  await p.settle();
  return p;
}
/** The rows of the first block: what stands between its title and the plate's. */
const block = (p: PageSession, name: string): string[] => {
  const lines = p.frame.split('\n');
  const from = lines.findIndex((l) => l.includes(`Open on ${name}`));
  const to = lines.findIndex((l) => l.includes(strings['ov.status']));
  expect(from, p.frame).toBeGreaterThan(0);
  expect(to, p.frame).toBeGreaterThan(from);
  return lines.slice(from + 1, to).filter((l) => l.trim() !== '');
};
/** Their words, without the scrollbar at the end of a row. */
const words = (rows: string[]): string => rows.map((r) => r.replace(/[█▄▀]\s*$/, '')).join(' ').replace(/\s+/g, ' ').trim();
const stateRows = (p: PageSession): string[] => p.frame.split('\n').filter((l) => /^\W*State {2,}\S/.test(l));
async function until(p: PageSession, ok: () => boolean): Promise<void> {
  for (let i = 0; i < 60 && !ok(); i++) { await new Promise((r) => setTimeout(r, 50)); await p.settle(); }
  expect(ok(), p.frame).toBe(true);
}
/** Clicks an entry of the first block. */
async function press(p: PageSession, entry: string): Promise<void> {
  const lines = p.frame.split('\n');
  const y = lines.findIndex((l) => l.includes(entry));
  expect(y, p.frame).toBeGreaterThan(0);
  await p.click(lines[y]!.indexOf(entry) + 1, y);
  await p.settle();
}
const OFF = 'Terminal Desktop Files Browser Agent Website';

for (const [name, sel, fx, said] of [
  ['dune', 'dune.00d4', null, strings['state.starting']],
  ['ember', 'ember.00e5', null, strings['state.failed']],
  ['atlas', 'atlas.00a1', 'detailExpired', rowStrings['state.expired']],
] as const) {
  test(`${name} (${said}): what cannot open is its name alone; the state is not said again below`, async () => {
    s = await open(sel, fx);
    const rows = words(block(s, name));
    expect(rows.startsWith(OFF), s.frame).toBe(true);
    for (const no of [strings['menu.start'], strings['menu.resume'], strings['use.expired']]) expect(rows).not.toContain(`: ${no}`);
    const title = s.frame.split('\n').findIndex((l) => l.includes(said));
    expect(title, s.frame).toBeGreaterThanOrEqual(0);
    expect(title).toBeLessThan(s.frame.split('\n').findIndex((l) => l.includes(`Open on ${name}`)));
    expect(stateRows(s), s.frame).toEqual([]);
  }, 180_000);
}

for (const [name, sel, word] of [['cedar', 'cedar.00c3', strings['menu.start']], ['fjord', 'fjord.00f6', strings['menu.resume']]] as const) {
  test(`${name}: each entry says ${word}, and nothing else is offered`, async () => {
    s = await open(sel);
    const rows = words(block(s, name));
    for (const use of ['Terminal', 'Desktop', 'Files', 'Browser', 'Agent', 'Website']) expect(rows).toContain(`${use}: ${word}`);
    expect(rows).not.toContain(`: ${word === strings['menu.start'] ? strings['menu.resume'] : strings['menu.start']}`);
    expect(stateRows(s), s.frame).toEqual([]);
  }, 180_000);
}

test('a start that is out: names alone, Starting in the title line, and the state itself in the plate', async () => {
  let sent = 0;
  s = await open('cedar.00c3', null, (inner) => (method, url, body, opts, meta) => {
    if (method.toUpperCase() === 'POST' && /\/start(\?|$)/.test(url)) { sent += 1; return new Promise(() => undefined) as never; }
    return inner(method, url, body, opts, meta);
  });
  await press(s, `Terminal: ${strings['menu.start']}`);
  await until(s, () => sent === 1 && s!.frame.includes(strings['op.busy.start']));
  expect(words(block(s, 'cedar')).startsWith(OFF), s.frame).toBe(true);
  expect(stateRows(s), s.frame).toHaveLength(1);
  expect(stateRows(s)[0]).toContain(strings['state.stopped']);
}, 180_000);

test('a start whose answer was lost: names alone, so nothing here sends it twice', async () => {
  s = await open('cedar.00c3', 'pendingOps');
  await press(s, `Terminal: ${strings['menu.start']}`);
  await until(s, () => !words(block(s!, 'cedar')).includes(`: ${strings['menu.start']}`) && !s!.frame.includes(strings['op.busy.start']));
  expect(words(block(s, 'cedar')).startsWith(OFF), s.frame).toBe(true);
}, 180_000);

test('what is off differs from what opens by more than its colour', async () => {
  const look = (entry: string): number => {
    const lines = (s!.renderer as unknown as { currentRenderBuffer: { getSpanLines(): { spans: { text: string; attributes: number }[] }[] } }).currentRenderBuffer.getSpanLines();
    const y = s!.frame.split('\n').findIndex((l) => l.includes('Terminal') && l.includes('Desktop'));
    return lines[y]!.spans.find((x) => x.text.includes(entry))!.attributes & (TextAttributes.DIM | TextAttributes.UNDERLINE);
  };
  s = await open('dune.00d4');
  expect(look('Desktop'), s.frame).toBe(TextAttributes.DIM);
  s.close();
  s = await open('atlas.00a1');
  expect(look('Desktop'), s.frame).toBe(TextAttributes.UNDERLINE);
}, 180_000);
