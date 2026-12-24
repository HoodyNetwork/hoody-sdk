// "Agent" of the Overview's "Open on <computer>" in a terminal: it opens New chat, and the AI page talks to the current
// computer's agent. So a computer that is not the current one is made current first, and the current one is not chosen again.
// The web half: overview.agent.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { computerChoiceRev, fixtureWorld } from '@core';
import { snapshot } from '@core/ctx';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const AGENT = 'Agent: New conversation';

for (const [name, sel, moves] of [['atlas', 'atlas.00a1', 0], ['borealis', 'borealis.00b2', 1]] as const) {
  test(`${name}: Agent opens New chat ${moves ? 'and chooses this computer first' :'and chooses nothing, it is the current one'}`, async () => {
    s = await renderPage({ page: 'computers', path: `/computers?sel=${sel}`, cols: 120, rows: 40 });
    await s.settle();
    expect(snapshot().target?.container.id).toBe(fixtureWorld.current.id);
    expect(queryAllByRole(queryAllByRole(tree(s), 'list', { name: `Open on ${name}` }), 'button', { name: AGENT })).toHaveLength(1);
    for (let i = 0; i < 90 && focusedNode(tree(s))?.name !== AGENT; i++) await s.keys.press('tab');
    expect(focusedNode(tree(s))?.name).toBe(AGENT);
    const before = computerChoiceRev();
    await s.keys.press('enter');
    let frame = await s.settle();
    for (let i = 0; i < 30 && frame.includes(`Open on ${name}`); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await s.settle(); }
    expect(frame).not.toContain(`Open on ${name}`);
    // Counted by the choices a person makes: borealis is in another realm of the sample account, whose list the shell keeps to.
    expect(computerChoiceRev() - before).toBe(moves);
  }, 240_000);
}
