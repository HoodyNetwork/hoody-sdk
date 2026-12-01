// CardFrame measures its title with a hidden copy of it. A section title holding a control (its InfoTip) must still be
// ONE tab stop: Tab visits each stop once, in order, and never lands on the copy (nothing on screen focused, its
// glance tip popping up at the screen's edge).
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest } from './testing';
import { Box, FocusRoot, Pressable, Text } from '.';
import { OverlayHost } from './Overlay';
import { focusedNode, semanticsOf, type SemRoot } from './semantics';
import { layoutFaults } from './layoutcheck';
import { PageBody } from '../../kit/layouts/termScroll';
import { AnatomySection } from '../../kit/layouts/anatomy/Section';

const Btn = ({ label }: { label: string }) => <Pressable sem={{ name: label }} onPress={() => {}}>{({ focused: on }) => <Text inverse={on}>[{label}]</Text>}</Pressable>;
async function walk(el: ReactNode, n: number, width: number, corners: number): Promise<string[]> {
  const t = await drawTest(el, { width, height: 16 });
  const out: string[] = [];
  try {
    const f = await t.settle();
    expect(f.split('┌').length - 1).toBe(corners); // framed: its own card; open: only the card around it
    for (let i = 0; i < n; i++) {
      t.mockInput.pressTab(); await t.settle();
      out.push(focusedNode(semanticsOf(t.renderer as unknown as SemRoot))?.name ?? 'none');
    }
  } finally { t.renderer.destroy(); }
  return out;
}
const agents = <AnatomySection key="s" id="a" title="Agents" info="What an agent is."><Btn label="Inside" /></AnatomySection>;
const body = (section: ReactNode) => [<Btn key="b" label="Before" />, section, <Btn key="a" label="After" />];
// A card is framed in a pane of 100 columns or more, open (a titled rule) in a narrower one or inside another card.
const outer = <AnatomySection key="o" id="o" title="Team">{agents}</AnatomySection>;
const cases: [string, ReactNode, number, number][] = [
  ['framed section', <Box dir="column" width={60}>{body(agents)}</Box>, 120, 1],
  ['framed section in a page body', <Box dir="column" width={60} height={14}><PageBody>{body(agents)}</PageBody></Box>, 120, 1],
  ['open section inside a framed card', <Box dir="column" width={60}>{body(outer)}</Box>, 120, 1],
  ['open section in a narrow pane', <Box dir="column" width={60}>{body(agents)}</Box>, 70, 0],
];
for (const [name, tree, width, corners] of cases) {
  test(`${name}: Tab visits Before, the title's InfoTip, Inside, After, once each`, async () => {
    const seq = await walk(<FocusRoot><OverlayHost>{tree}</OverlayHost></FocusRoot>, 5, width, corners);
    expect(seq).not.toContain('none');
    expect(seq.slice(0, 4)).toEqual(['Before', 'About Agents', 'Inside', 'After']);
    expect(seq[4]).toBe('Before');
  });
}

// The copy is laid far off the card, where every box around the card clips it. That is a declared cut, not a popup cut
// by its boxes: the layout gate reports nothing for a card in a clipping box (a settings section).
test('the measuring copy is no layout fault inside a clipping box', async () => {
  const t = await drawTest(<FocusRoot><OverlayHost><Box dir="column" width={60} raw={{ overflow: 'hidden' }}>{body(agents)}</Box></OverlayHost></FocusRoot>, { width: 120, height: 16 });
  try {
    await t.settle();
    const faults = layoutFaults(t.renderer.root as unknown as Parameters<typeof layoutFaults>[0], { cols: 120, rows: 16 });
    expect(faults.map((f) => `${f.kind} ${f.detail}`)).toEqual([]);
  } finally { t.renderer.destroy(); }
});
