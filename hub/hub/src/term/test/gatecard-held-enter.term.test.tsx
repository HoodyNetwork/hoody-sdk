// GateCard.term: a question answered in a field keeps what was written there and not sent. The Enter that leads to it (it opened the Bot),
// held down or pressed twice, sends none of it; a fresh one does.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { GateCard } from '../../kit/agent/GateCard';
import { withGateArm } from '../../kit/agent/gateArm';
import { GateDraftKey, GateDrafts, type GateDraftStore } from '../../kit/agent/gateDraft';
import { Button } from '../../kit/controls/Button';
import { Box, FocusRoot } from '../prim';
import { withArrival } from '../prim/arrival';
import { focusedNode, semanticsOf } from '../prim/semantics';
import { drawTest, type TestTerm } from '../prim/testing';

const undo: Array<() => void> = [];
let term: TestTerm | null = null;
let now = 1_000;
afterEach(() => { term?.renderer.destroy(); term = null; for (const f of undo.splice(0)) f(); });

const kept = (): GateDraftStore => new Map([['k', new Map<string, unknown>([['other', new Map([['', 'use port 9090']])]])]]);

async function draw(shownFirst: boolean) {
  now += 60_000;
  undo.push(withGateArm(600, () => now), withArrival(300, () => now));
  const sent: unknown[] = [];
  const drafts = kept();
  let show: () => void = () => {}, ask: () => void = () => {};
  function Host() {
    const [shown, setShown] = useState(shownFirst);
    const [asked, setAsked] = useState(0);
    show = () => setShown(true);
    ask = () => setAsked((n) => n + 1);
    return (
      <Box width={78} dir="column">
        <Button onPress={() => sent.push('other')}>Other</Button>
        {shown ? (
          <GateDrafts.Provider value={drafts}><GateDraftKey.Provider value="k">
            <GateCard gate={{ kind: 'question', risk: '', question: 'Which port?' }} pending={false} unknown={false} typing={shownFirst} asked={asked}
              onDecide={() => {}} onAnswer={(a) => sent.push(a)} onCheck={() => {}} />
          </GateDraftKey.Provider></GateDrafts.Provider>
        ) : null}
      </Box>
    );
  }
  term = await drawTest(<FocusRoot><Host /></FocusRoot>, { width: 80, height: 22 });
  const t = term;
  await t.settle();
  const enter = async (after: number) => { now += after; t.mockInput.pressEnter(); await t.settle(); };
  return { t, sent, enter, show: async () => { show(); await t.settle(); }, ask: async () => { ask(); await t.settle(); } };
}

test.each([
  ['asked for', true],
  ['drawn, and it takes the keyboard itself', false],
] as const)('%s: Enter held for 1.5 s sends nothing, a fresh one sends the kept answer', async (_how, shownFirst) => {
  const { t, sent, enter, show, ask } = await draw(shownFirst);
  await (shownFirst ? ask() : show());
  expect(focusedNode(semanticsOf(t.renderer as never))?.role).toBe('textbox');
  expect(await t.settle()).toContain('use port 9090');
  await enter(0);
  // Held down: a pause, then one every 30 ms.
  await enter(500);
  for (let held = 500; held < 1500; held += 30) await enter(30);
  expect(sent).toEqual([]);
  await enter(900);
  expect(sent).toEqual(['use port 9090']);
});
