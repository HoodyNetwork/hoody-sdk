// The focus a closing layer gives back to the page is followed through the layout's moves only until the person acts
// (focus.ts `uncovered`): a scroll they make after the layer closed (PageDown, the wheel) is theirs to keep, and a band
// drawn above the control afterwards does not pull the page back to it. Without a layer this is how the page behaves
// anyway (the control cases). The follow also ends on its own after a short while.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | No layer: PageDown or the wheel scrolls the focused control away and a later band leaves it there | '<how> after no layer' |
// | 2 | The same after a layer gave the focus back | '<how> after a layer gave the focus back' |
// | 3 | A band drawn above the given-back focus after the follow has ended does not scroll the page | 'a band long after the layer closed' |
// | 4 | A key that scrolls nothing ends the follow too | 'a key after the layer closed' |
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Pressable, Text } from '../../term/prim';
import { withArrival } from '../../term/prim/arrival';
import { PageOutlet } from './termScroll';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });
const PAGE_DOWN = '\x1b[6~';
type Api = { cover: () => void; uncover: () => void; band: () => void };
function Page({ api, pre = 0 }: { api: Api; pre?: number }) {
  const [active, setActive] = useState(true);
  const [band, setBand] = useState(false);
  api.cover = () => setActive(false);
  api.uncover = () => setActive(true);
  api.band = () => setBand(true);
  return (
    <FocusRoot active={active}><Box dir="column" height={10}><PageOutlet>
      <Text>page top</Text>
      {Array.from({ length: pre }, (_, i) => <Text key={'p' + i}>{`above ${i + 1}`}</Text>)}
      {band ? <Text>BAND</Text> : null}
      <Pressable onPress={() => {}}>{({ focused }) => <Text inverse={focused}>[target]</Text>}</Pressable>
      {Array.from({ length: 60 }, (_, i) => <Text key={i}>{`line ${i + 1}`}</Text>)}
    </PageOutlet></Box></FocusRoot>
  );
}
const settle = async (n = 3): Promise<string> => { let f = ''; for (let i = 0; i < n; i++) f = await t!.settle(); return f; };

for (const layer of [false, true]) for (const how of ['pagedown', 'wheel'] as const) {
  test(`${how} after ${layer ? 'a layer gave the focus back' : 'no layer'}: the scroll stays the person's, a later band pulls nothing back`, async () => {
    const api: Api = { cover: () => {}, uncover: () => {}, band: () => {} };
    t = await drawTest(<Page api={api} />, { width: 40, height: 10 });
    await settle(1);
    t.mockInput.pressTab(); await settle(2);
    if (layer) { api.cover(); await settle(1); api.uncover(); await settle(2); }
    if (how === 'pagedown') t.mockInput.pressKey(PAGE_DOWN); else for (let i = 0; i < 3; i++) await t.mockMouse.scroll(5, 5, 'down');
    expect(await settle(4)).not.toContain('[target]');
    api.band();
    expect(await settle(3)).not.toContain('[target]');
  });
}

test('a band long after the layer closed: the follow has ended, the page does not move to the given-back focus', async () => {
  let now = 1000;
  undo = withArrival(0, () => now);
  const api: Api = { cover: () => {}, uncover: () => {}, band: () => {} };
  // The control on the view's last row: one band row above it pushes it out of view unless the page follows it.
  t = await drawTest(<Page api={api} pre={8} />, { width: 40, height: 10 });
  await settle(1);
  t.mockInput.pressTab(); expect(await settle(2)).toContain('[target]');
  api.cover(); await settle(1); api.uncover(); await settle(2);
  now += 5000;
  await settle(1);
  api.band();
  const f = await settle(3);
  expect(f).toContain('BAND');
  expect(f).not.toContain('[target]');
});

test('a key after the layer closed: a key that scrolls nothing still ends the follow, so a later band moves no page', async () => {
  const api: Api = { cover: () => {}, uncover: () => {}, band: () => {} };
  t = await drawTest(<Page api={api} pre={8} />, { width: 40, height: 10 });
  await settle(1);
  t.mockInput.pressTab(); expect(await settle(2)).toContain('[target]');
  api.cover(); await settle(1); api.uncover(); await settle(2);
  t.mockInput.pressKey('z'); await settle(2);
  api.band();
  const f = await settle(3);
  expect(f).toContain('BAND');
  expect(f).not.toContain('[target]');
});
