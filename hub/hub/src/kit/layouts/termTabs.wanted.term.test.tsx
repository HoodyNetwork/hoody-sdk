// A key move to a tab out of view waits for that tab to be drawn, and only while it is still the move to follow: a
// selection the page refused, a later press or a later selection ends it, so a strip that widens afterwards never
// pulls the focus to a tab nobody is on.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { act, focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { TabStrip } from './termTabs';

const items = ['Overview', 'Connect', 'Permissions', 'Ports', 'Desktop', 'Network', 'Run', 'Programs', 'Backups', 'Storage'].map((l) => ({ id: l.toLowerCase(), label: l }));
let setW: (n: number) => void = () => {};
let select: (id: string) => void = () => {};
function Strip({ refuse }: { refuse?: string }) {
  const [w, set] = useState(50); setW = set;
  const [v, setV] = useState('overview'); select = setV;
  return <Box width={w} dir="column"><TabStrip items={items} value={v} onChange={(id) => { if (id !== refuse) setV(id); }} label="Tabs" /></Box>;
}
async function run(refuse: string | undefined, between: (t: Awaited<ReturnType<typeof drawTest>>, tree: () => ReturnType<typeof semanticsOf>) => Promise<void>): Promise<string> {
  const t = await drawTest(<FocusRoot><Strip refuse={refuse} /></FocusRoot>, { width: 120, height: 4 });
  try {
    await t.settle();
    const tree = () => semanticsOf(t.renderer as never);
    act(queryAllByRole(tree(), 'tab', { name: 'Overview' })[0]!, 'focus'); await t.settle();
    t.mockInput.pressKey('END'); await t.settle();
    await between(t, tree);
    setW(110); await t.settle(); await t.settle();
    return focusedNode(tree())?.name ?? 'none';
  } finally { t.renderer.destroy(); }
}

test('a refused move, then a click on another tab: widening keeps the focus on the clicked tab', async () => {
  expect(await run('storage', async (t, tree) => { act(queryAllByRole(tree(), 'tab', { name: 'Connect' })[0]!, 'click', undefined, { force: true }); await t.settle(); })).toBe('Connect');
});

test('a refused move: widening leaves the focus where it was', async () => {
  expect(await run('storage', async () => {})).toBe('Overview');
});

test('a refused move, then later selections by the page: the tab it went to does not take the focus when it opens', async () => {
  expect(await run('storage', async (t) => { select('network'); await t.settle(); select('storage'); await t.settle(); })).not.toBe('Storage'); // (Overview leaves the view: no tab has the focus)
});

test('a refused move, then the focus on another tab, then the page opens the tab it went to: the focus stays', async () => {
  expect(await run('storage', async (t, tree) => { act(queryAllByRole(tree(), 'tab', { name: 'Connect' })[0]!, 'focus'); await t.settle(); select('storage'); await t.settle(); })).not.toBe('Storage');
});

test('a move the page replaces with another tab: widening does not pull the focus to the tab it went to', async () => {
  expect(await run(undefined, async (t) => { select('connect'); await t.settle(); })).not.toBe('Storage');
});
