// A whole machine has a manual action and an end date even without a plan.
// A phone-width terminal must retain them when the list wraps.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, within } from '../../term/prim/semantics';

let session: PageSession | null = null;
afterEach(() => {
  session?.close();
  session = null;
});

for (const cols of [80, 160]) {
  test(`${cols} columns: a dedicated machine without a plan is visible and can be extended`, async () => {
    session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx: 'wallet-dedicated', cols, rows: 60 });
    const frame = await session.settle();
    const renderer = session.renderer as unknown as { root: never; stdin: never };
    const tree = semanticsOf({ root: renderer.root, stdin: renderer.stdin });
    const regions = queryAllByRole(tree, 'region', { id: 'billing-subscriptions' });
    expect(regions.length).toBe(1);
    const list = within(regions[0]!);
    expect(queryAllByRole(list, 'switch')).toEqual([]);
    expect(queryAllByRole(list, 'button').some((n) => n.name === 'Extend rental')).toBe(true);
    expect(frame).toContain('Tokyo Workshop');
    expect(frame).toContain('Rental ends');
    expect(frame).toContain('$35.00');
    expect(frame).toContain('[Extend rental]');
    expect(frame).not.toContain('No servers to manage');
    expect(session.failures).toEqual([]);
  }, 180_000);
}
