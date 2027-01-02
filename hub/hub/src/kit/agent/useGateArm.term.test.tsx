// useGateArm in a terminal: a key held down comes as one press after another. An Enter held while another request takes the place of
// the first answers neither the moment it comes nor later; a new press after the key was let go does.
import { afterEach, expect, test } from 'bun:test';
import { useLayoutEffect, useState } from 'react';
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

test.each([[false], [true]])('an Enter typed before the request was drawn and read only after the program stood still answers nothing; a later one does (one that comes counts: %p)', async (arrivals) => {
  let now = 1000, came = false, read = false;
  undo.push(withGateArm(600, () => now), withArrival(0));
  const answered: string[] = [];
  let show: (id: string) => void = () => {};
  function Host() {
    const [id, setId] = useState('one');
    show = setId;
    const armed = useGateArm(id, { arrivals });
    useLayoutEffect(() => { if (id === 'two') came = true; }, [id]);
    return <Box dir="column"><Text>{`Request ${id}`}</Text><Button onPress={() => { if (armed()) answered.push(id); }}>Allow</Button></Box>;
  }
  term = await drawTest(<FocusRoot><OverlayHost><Host /></OverlayHost></FocusRoot>, { width: 40, height: 6 });
  const t = term;
  // The frame is out, the program stands still for 900 ms, and then the key that waited is read.
  t.renderer.on('frame', () => { if (came && !read) { read = true; queueMicrotask(() => { now += 900; t.mockInput.pressEnter(); }); } });
  t.mockInput.pressTab();
  await t.settle();
  now += 5000;
  show('two');
  expect(await t.settle()).toContain('Request two');
  expect(read).toBe(true);
  expect(answered).toEqual([]);
  now += GATE_ARM.ms;
  t.mockInput.pressEnter();
  await t.settle();
  expect(answered).toEqual(['two']);
});

// `arrivals: false` is how a checkout, a renewal and an extension ask: another total or date in the place of the one that was shown.
test.each([[50, false, true], [300, false, true], [550, false, true], [650, true, true], [50, false, false], [300, false, false], [550, false, false], [650, true, false]])('a request drawn a second after it came: an Enter %i ms after the drawing answers: %p (one that comes counts: %p)', async (after, answers, arrivals) => {
  let now = 1000, held = false, came = false;
  undo.push(withGateArm(600, () => now), withArrival(0));
  const answered: string[] = [];
  let show: (id: string) => void = () => {};
  function Host() {
    const [id, setId] = useState('one');
    show = setId;
    const armed = useGateArm(id, { arrivals });
    useLayoutEffect(() => { if (id === 'two') came = true; }, [id]);
    return <Box dir="column"><Text>{`Request ${id}`}</Text><Button onPress={() => { if (armed()) answered.push(id); }}>Allow</Button></Box>;
  }
  term = await drawTest(<FocusRoot><OverlayHost><Host /></OverlayHost></FocusRoot>, { width: 40, height: 6 });
  const t = term;
  t.renderer.addPostProcessFn(() => { if (came && !held) { held = true; now += 1000; } });
  t.mockInput.pressTab();
  await t.settle();
  now += 5000;
  show('two');
  expect(await t.settle()).toContain('Request two');
  now += after;
  t.mockInput.pressEnter();
  await t.settle();
  expect(answered).toEqual(answers ? ['two'] : []);
});
