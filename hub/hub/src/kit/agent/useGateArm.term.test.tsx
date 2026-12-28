// useGateArm in a terminal: a key held down comes as one press after another. An Enter held while another request takes the place of
// the first answers neither the moment it comes nor later; a new press after the key was let go does.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { withArrival } from '../../term/prim/arrival';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { GATE_ARM, withGateArm } from './gateArm';
import { useGateArm } from './useGateArm';

const undo: Array<() => void> = [];
let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; for (const f of undo.splice(0)) f(); });

test.each([['where only a request that goes counts', false], ['where one that comes counts too', true]])('Enter held down answers no request that took the place of another, %s', async (_, arrivals) => {
  let now = 1000;
  // The focus store's own guard off: the focus never moves here, so it would not help.
  undo.push(withGateArm(600, () => now), withArrival(0));
  const answered: string[] = [];
  let show: (id: string) => void = () => {};
  function Host() {
    const [id, setId] = useState('one');
    show = setId;
    const armed = useGateArm(id, { arrivals });
    return <Box dir="column"><Text>{`Request ${id}`}</Text><Button onPress={() => { if (armed()) answered.push(id); }}>Allow</Button></Box>;
  }
  term = await drawTest(<FocusRoot><OverlayHost><Host /></OverlayHost></FocusRoot>, { width: 40, height: 6 });
  const t = term;
  const enter = async () => { t.mockInput.pressEnter(); await t.settle(); };
  t.mockInput.pressTab();
  await t.settle();
  now += 5000;
  await enter();
  expect(answered).toEqual(['one']);
  show('two');
  expect(await t.settle()).toContain('Request two');
  // Held well past the moment: a terminal repeats it about every 30 ms.
  for (let held = 0; held < 3 * GATE_ARM.ms; held += 30) { now += 30; await enter(); }
  expect(answered).toEqual(['one']);
  // Let go, then pressed anew.
  now += GATE_ARM.ms;
  await enter();
  expect(answered).toEqual(['one', 'two']);
}, 60_000);
