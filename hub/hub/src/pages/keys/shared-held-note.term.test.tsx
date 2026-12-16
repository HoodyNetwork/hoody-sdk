// Shared access in a terminal: once a stop of a share this page cannot manage may have gone through, its row shows
// "Not confirmed" and its ⋯ menu offers Check again with the couldn't-confirm description (never the not-managed note).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => {
  for (const n of ns) { out.push(n); flat(n.children, out); }
  return out;
};
const tree = (): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return flat(semanticsOf({ root: r.root, stdin: r.stdin }));
};
async function pressNode(pred: (n: SemNode) => boolean, why: string): Promise<string> {
  const n = tree().find(pred);
  if (!n) throw new Error(`no ${why} in\n${s!.frame}`);
  act(n, n.actions.includes('press') ? 'press' : 'click');
  return s!.settle();
}

for (const [cols, rows] of [[120, 40]] as const) {
  test(`${cols}x${rows}: a held stop of an unmanaged share shows Not confirmed and its menu keeps only the stop-unknown note`, async () => {
    s = await renderPage({ page: 'keys', fx: 'sharedStopPending', path: '/keys/shared', cols, rows });
    await s.settle();
    await pressNode((n) => n.role === 'button' && /^More for the /.test(n.name), 'row menu');
    await pressNode((n) => n.role === 'menuitem' && n.name.includes(strings['share.stopGo']), 'Stop sharing menu item');
    await pressNode((n) => n.role === 'button' && n.name === strings['share.stopGo'], 'Stop sharing confirm');
    await pressNode((n) => n.role === 'button' && n.name === 'Cancel', 'Cancel');
    const frame = await s.settle();
    expect(frame).toContain(strings['state.unknown']);
    await pressNode((n) => n.role === 'button' && /^More for the /.test(n.name), 'held row menu');
    const menuNodes = tree().filter((n) => n.role === 'menuitem');
    expect(menuNodes.some((n) => (n.description ?? '').includes(strings['share.stopUnknown']) || n.name.includes(strings['state.checkAgain']))).toBe(true);
    expect(menuNodes.some((n) => (n.description ?? '').includes(strings['share.notManaged']))).toBe(false);
    expect(s.frame).not.toContain(strings['share.notManagedShort']);
  }, 120_000);
}
