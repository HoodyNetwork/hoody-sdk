// New loop in the terminal: a Bot's own chat is not in its list of chats, and a line under the list says how a Bot does it instead,
// whole on a small screen too (the web's twin: Edit.test.tsx). The sample list holds one such chat ("bot work").
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../../../term/prim/semantics';
import calm from '../../calm.strings.en.json';
import strings from './Edit.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
type Role = Parameters<typeof queryAllByRole>[1];
const named = (role: Role, has: string): SemNode[] => queryAllByRole(semanticsOf(s!.renderer as never), role).filter((n) => (n.name ?? '').includes(has));
async function press(role: Role, has: string): Promise<void> {
  for (let i = 0; i < 30 && named(role, has).length === 0; i++) await s!.settle();
  const at = named(role, has)[0];
  expect(at, `${role} ${has}\n${s!.frame}`).toBeDefined();
  act(at!, 'press');
  await s!.settle();
}
/** The drawer as one line of words: the menu beside it (up to the first upright line), borders and wrapping dropped. */
const words = (): string => s!.frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1)).join(' ').replace(/[│┃▌▐█▀▄░]/g, ' ').replace(/\s+/g, ' ');

for (const [cols, rows] of [[80, 24], [120, 40]] as const)
  test(`${cols}x${rows}: New loop offers no Bot's own chat and says what to do instead`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/auto/loops', cols, rows, settleMs: 3000 });
    await press('button', strings.new.replace('…', ''));
    for (let i = 0; i < 30 && !words().includes(strings['new.askBot']); i++) await s.settle();
    expect(words(), s.frame).toContain(strings['new.askBot']);
    await press('button', strings['new.chatPick']);
    const offered = named('radio', '').map((o) => o.name ?? '');
    expect(offered.length, s.frame).toBeGreaterThan(0);
    expect(offered.filter((name) => name.includes('bot work'))).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 180_000);

// What a loop may spend is said before it starts, in the closed row's own words; opened, the field says what leaving it empty means.
test('120x60: New loop shows the spending limit before it starts, and what leaving it empty means in its row', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/auto/loops', cols: 120, rows: 60, settleMs: 3000 });
  await press('button', strings.new.replace('…', ''));
  for (let i = 0; i < 30 && !words().includes(calm['loop.stops']); i++) await s.settle();
  expect(words(), s.frame).toContain(calm['loop.noLimit']);
  expect(words(), s.frame).not.toContain(strings['f.maxWall']);
  expect(words(), s.frame).toContain(strings['new.confirm']);
  await press('button', calm['loop.stops']);
  expect(words(), s.frame).toContain(strings['f.maxCost']);
  expect(words(), s.frame).toContain(strings['f.noLimit']);
  expect(s.failures).toEqual([]);
}, 180_000);
