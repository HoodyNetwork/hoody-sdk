// The pages that keep a written field above their bar at the foot, opened in a terminal: the web's helper reads the page's own
// elements, so without its terminal version the part with the bar would stop there. (New browser with all options, the third of
// them, is opened in pages/browsers/list.term.test.tsx; the kit's own windows and forms have terminal versions.)
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { answers, bootFixtureCore, reply } from '../../core';
import { agentRules } from '../../pages/ai/autoFixtures';
import tools from '../../pages/ai/agents/Tools.strings.en.json';
import { sourceRoutes } from '../../pages/ai/agents/sourceApi';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { fieldShift, handlesField, scrollBox } from './fieldAboveFoot';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const clean = (): void => {
  expect(s!.trapsAt).toEqual([]);
  expect(s!.failures).toEqual([]);
};
const buttons = (has: string) => queryAllByRole(semanticsOf(s!.renderer as never), 'button').filter((n) => n.name.includes(has));
async function press(has: string): Promise<void> {
  for (let i = 0; i < 30 && buttons(has).length === 0; i++) await s!.settle();
  const at = buttons(has)[0];
  expect(at, `${has}\n${s!.frame}`).toBeDefined();
  act(at!, 'press');
  await s!.settle();
}

test('nothing covers a field in a terminal: no box, no move', () => {
  expect(fieldShift({ top: 90, bottom: 120 }, 0, 100)).toBe(0);
  expect(scrollBox(null as never)).toBeNull();
  expect(handlesField(null, null as never)).toBe(false);
});

for (const tab of ['overview', 'code', 'test', 'settings']) {
  test(`a script opens on its tab "${tab}"`, async () => {
    s = await renderPage({ page: 'scripts', path: `/scripts?sel=atlas.00a1~weather.ts&tab=${tab}`, cols: 120, rows: 40, settleMs: 3000 });
    await s.settle();
    expect(s.frame).toContain('weather');
    clean();
  }, 180_000);
}

for (const [cols, rows] of [[120, 50], [80, 24]] as const) {
  test(`${cols}x${rows}: changed tools of an agent bring the bar with Save at the foot of its page`, async () => {
    s = await renderPage({
      page: 'ai', path: '/ai/agents/my-app-support', cols, rows, settleMs: 5000,
      afterBoot: () => {
        bootFixtureCore({
          keepStorage: true,
          rules: [
            reply(sourceRoutes.get, answers.ok({ path: '/a/my-app-support.md', content: '---\nname: my-app-support\ntools: read, bash\n---\nYou help.\n', revision: 'r1' })),
            ...agentRules(),
          ],
        });
      },
    });
    await press(tools['fold.choose']);
    // Its tools stand off here: the first group opens, and all of it goes on.
    await press(`${tools['group.coding']} · `);
    await press(tools['group.allOn.aria'].replace('{{group}}', tools['group.coding']));
    for (let i = 0; i < 20 && buttons('Save').length === 0; i++) await s.settle();
    expect(buttons('Save').length, s.frame).toBeGreaterThan(0);
    clean();
  }, 180_000);
}
