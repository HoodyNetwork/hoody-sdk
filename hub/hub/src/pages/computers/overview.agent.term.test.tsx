// "Agent" of the Overview's "Open on <computer>" in a terminal: it opens New chat, and the AI page talks to the current
// computer's agent. So a computer that is not the current one is made current first, and the current one is not chosen again.
// One outside the realm chosen at the top can't become the current one: its Agent is off and says why.
// The web's ways to pages of the current computer: oncurrent.elsewhere.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { chooseComputer, computerChoiceRev, fixtureWorld } from '@core';
import { snapshot } from '@core/ctx';
import { interpolate } from '@kit';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const AGENT = `${strings['use.agent.name']}: ${strings['use.agent.action']}`;
const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar')!;

for (const [is, moves] of [['the current one', 0], ['not the current one', 1]] as const) {
  test(`atlas, ${is}: Agent opens New chat and chooses ${moves ? 'it first' : 'nothing'}`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 120, rows: 40, ...(moves ? { afterBoot: () => { chooseComputer(cedar); } } : {}) });
    await s.settle();
    expect(snapshot().target?.container.id).toBe(moves ? cedar.id : fixtureWorld.current.id);
    expect(queryAllByRole(queryAllByRole(tree(s), 'list', { name: 'Open on atlas' }), 'button', { name: AGENT })).toHaveLength(1);
    for (let i = 0; i < 90 && focusedNode(tree(s))?.name !== AGENT; i++) await s.keys.press('tab');
    expect(focusedNode(tree(s))?.name).toBe(AGENT);
    const before = computerChoiceRev();
    await s.keys.press('enter');
    let frame = await s.settle();
    for (let i = 0; i < 30 && frame.includes('Open on atlas'); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await s.settle(); }
    expect(frame).not.toContain('Open on atlas');
    expect(computerChoiceRev() - before).toBe(moves);
    expect(snapshot().target?.container.id).toBe(fixtureWorld.current.id);
  }, 240_000);
}

test('borealis, outside the chosen realm: Agent is off and says why; a press chooses nothing and stays', async () => {
  // The state `many` has each computer in its own realm only; the default sample has them all in the chosen one as well.
  s = await renderPage({ page: 'computers', fx: 'many', path: '/computers?sel=borealis.00b2', cols: 120, rows: 40 });
  await s.settle();
  const NAME = strings['use.agent.name'];
  const [agent, ...more] = queryAllByRole(queryAllByRole(tree(s), 'list', { name: 'Open on borealis' }), 'button', { name: NAME });
  expect(more).toHaveLength(0);
  expect(agent?.states.disabled).toBe(true);
  expect(agent?.description ?? '').toContain(interpolate(strings['goto.elsewhere'], { name: 'borealis' }));
  for (let i = 0; i < 90 && focusedNode(tree(s))?.name !== NAME; i++) await s.keys.press('tab');
  expect(focusedNode(tree(s))?.name).toBe(NAME);
  const before = computerChoiceRev();
  await s.keys.press('enter');
  expect(await s.settle()).toContain('Open on borealis');
  expect(computerChoiceRev() - before).toBe(0);
}, 240_000);
