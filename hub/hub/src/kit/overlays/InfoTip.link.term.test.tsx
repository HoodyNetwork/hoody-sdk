// InfoTip in the terminal draws the web's one place to go (`link`) after its text, and following it runs `onPress` first
// (the web's InfoTip.link.test.tsx).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Pressable, Scroll, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { InfoTip } from './InfoTip';

const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));

function Page({ log }: { log: string[] }) {
  return (
    <>
      <Pressable autoFocus onPress={() => log.push('page')}>{({ focused }) => <Text inverse={focused}>[Page]</Text>}</Pressable>
      <InfoTip text="Set up as RAID 0." subject="RAID 0" link={{ href: '/support?new=1', label: 'Ask for RAID 1', onPress: () => log.push('prefill') }} />
    </>
  );
}

// Plans & Billing at 80x24: a plan's email line on the last row in sight, its buy button under the fold. The note opens
// beside the line, so its link stood right after the line in the Tab order: the Tab went onto the link, the note closed
// under it, and the focus was handed back up the page, so "Choose" was never reached.
function Plans({ log }: { log: string[] }) {
  return (
    <Box dir="column" height={24}>
      <Scroll followFocus height={23}>
        <Pressable onPress={() => log.push('manage')} sem={{ name: 'Manage' }}><Text>Manage</Text></Pressable>
        {Array.from({ length: 21 }, (_, i) => <Text key={i}>{`line ${i}`}</Text>)}
        <InfoTip text="Sending starts again at midnight." subject="Email" link={{ href: '/mail', label: 'See your usage', onPress: () => log.push('usage') }}>10 mailboxes</InfoTip>
        {Array.from({ length: 6 }, (_, i) => <Text key={i}>{`more ${i}`}</Text>)}
        <Pressable onPress={() => log.push('choose')} sem={{ name: 'Choose' }}><Text>Choose</Text></Pressable>
      </Scroll>
    </Box>
  );
}
const focusedName = (t: { renderer: unknown }): string | undefined => focusedNode(semanticsOf(t.renderer as never))?.name;
const drawPlans = (log: string[]) => drawTest(<FocusRoot><OverlayHost><Plans log={log} /></OverlayHost></FocusRoot>, { width: 80, height: 24 });

test('a note shown by focus alone keeps its link out of the Tab order: Tab goes on to the button below, Shift+Tab comes back', async () => {
  const t = await drawPlans([]);
  await t.settle();
  const stops: (string | undefined)[] = [];
  for (let i = 0; i < 4; i++) {
    t.mockInput.pressTab();
    await wait();
    const f = await t.settle();
    stops.push(focusedName(t));
    if (i === 1) expect(f).toContain('See your usage');
  }
  // Past the last stop Tab starts again at the first one.
  expect(stops).toEqual(['Manage', '10 mailboxes', 'Choose', 'Manage']);
  t.mockInput.pressTab({ shift: true });
  await wait();
  await t.settle();
  t.mockInput.pressTab({ shift: true });
  await wait();
  await t.settle();
  expect(focusedName(t)).toBe('10 mailboxes');
  // And on past the mark, not back onto it or into its note.
  t.mockInput.pressTab({ shift: true });
  await wait();
  await t.settle();
  expect(focusedName(t)).toBe('Manage');
  t.renderer.destroy();
});

test('a pinned note keeps Tab and Shift+Tab inside it, on its link; Esc gives the mark back, and from there both go on down and up the page', async () => {
  const t = await drawPlans([]);
  await t.settle();
  const tab = async (shift = false): Promise<string | undefined> => {
    t.mockInput.pressTab(shift ? { shift: true } : undefined);
    await wait();
    await t.settle();
    return focusedName(t);
  };
  for (const back of [false, true]) {
    if (!back) await tab();
    expect([back, await tab(back)]).toEqual([back, '10 mailboxes']);
    t.mockInput.pressEnter();
    await wait();
    expect(await t.settle()).toContain('See your usage');
    for (const shift of [false, true, false]) expect([back, shift, await tab(shift)]).toEqual([back, shift, 'See your usage']);
    t.mockInput.pressEscape();
    await wait(80);
    expect(await t.settle()).not.toContain('See your usage');
    expect([back, focusedName(t)]).toEqual([back, '10 mailboxes']);
    // Down the page from the first pin; up the page from the second.
    expect([back, await tab(back)]).toEqual([back, back ? 'Manage' : 'Choose']);
  }
  t.renderer.destroy();
});

test('the link of a note shown by focus alone still takes a click', async () => {
  const log: string[] = [];
  const t = await drawPlans(log);
  t.mockInput.pressTab();
  await wait();
  t.mockInput.pressTab();
  await wait();
  const lines = (await t.settle()).split('\n');
  const y = lines.findIndex((l) => l.includes('See your usage'));
  expect(y).toBeGreaterThan(0);
  await t.mockMouse.click(lines[y]!.indexOf('See your usage') + 2, y);
  await wait(40);
  await t.settle();
  expect(log).toEqual(['usage']);
  t.renderer.destroy();
});

test('link: a pinned tip shows the link after its text; Tab reaches it and Enter runs onPress', async () => {
  const log: string[] = [];
  const t = await drawTest(<FocusRoot><OverlayHost><Page log={log} /></OverlayHost></FocusRoot>, { width: 80, height: 24 });
  t.mockInput.pressTab();
  await wait();
  await t.mockInput.typeText('?');
  await wait();
  const f = await t.settle();
  expect(f).toContain('Set up as RAID 0.');
  expect(f).toContain('Ask for RAID 1');
  expect(f.indexOf('Set up as')).toBeLessThan(f.indexOf('Ask for RAID 1'));
  t.mockInput.pressTab();
  await wait();
  t.mockInput.pressEnter();
  await wait(40);
  await t.settle();
  expect(log).toEqual(['prefill']);
  t.renderer.destroy();
});
