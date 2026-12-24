// The approval of a From GitHub run in a terminal: when one approval takes the place of another, or comes to a run that had
// none, the keyboard does not land on its Allow once, and a press on its way for what was there before answers nothing.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { makeT } from '@kit/strings';
import { withGateArm } from '@kit/agent/gateArm';
import { withArrival } from '../../../term/prim/arrival';
import { Box, FocusRoot } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { focusedNode, semanticsOf } from '../../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import strings from '../strings.en.json';
import { RunView } from './GitHubPane';
import type { Snapshot } from './run';

const words = strings as Record<string, string>;
const t = makeT(strings) as never;
const gate = (id: string) => ({ id, generation: 1, kind: 'confirm', risk: '', tool: 'bash', params: { command: `run ${id}` }, offerSession: true }) as never;
const undo: Array<() => void> = [];
let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; for (const f of undo.splice(0)) f(); });

let show: (id: string) => void = () => {};
/** The run as the page draws it, with the approval `id` waiting ('' = none). */
function Run({ said, first, wants = null }: { said: string[]; first: string; wants?: Snapshot['approvals'] }) {
  const [id, setId] = useState(first);
  const [phase, setPhase] = useState(wants);
  const [take] = useState(() => () => { said.push('take'); setPhase('held'); return Promise.resolve(true); });
  show = setId;
  const s: Snapshot = {
    phase: id ? 'waiting' : 'working', block: null, unknown: null, checking: false, steps: [], gate: id ? gate(id) : null, deciding: false,
    sent: true, onceOnly: false, result: null, effects: false, code: '', held: false, approvals: phase,
  };
  const r = { takeApprovals: take, decide: (c: string, g: { id: string }) => { said.push(`${c} ${g.id}`); return true; }, answer: () => true } as never;
  return (
    <FocusRoot><OverlayHost><Box width={78}>
      <RunView t={t} s={s} r={r} repo="acme/tool" computer="devbox" on={{} as never} shown={null} track={(_id, p) => p} onGone={() => {}} />
    </Box></OverlayHost></FocusRoot>
  );
}
const on = () => focusedNode(semanticsOf(term!.renderer as never))?.name;
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 10; i++) { term!.mockInput.pressTab(); await term!.settle(); if (on() === name) return; }
  throw new Error(`Tab never reached "${name}"`);
}

test('the next approval does not take the keyboard on Allow once: Enter and Space allow nothing until the person goes there', async () => {
  // Both time guards off: what is left is where the keyboard is.
  undo.push(withGateArm(0), withArrival(0));
  const said: string[] = [];
  term = await drawTest(<Run said={said} first="one" />, { width: 80, height: 26 });
  await tabTo(words['gh.allowOnce']!);
  show('two');
  expect(await term.settle()).toContain('run two');
  term.mockInput.pressEnter();
  term.mockInput.pressKey(' ');
  await term.settle();
  expect(said).toEqual([]);
  await tabTo(words['gh.allowOnce']!);
  term.mockInput.pressEnter();
  await term.settle();
  expect(said).toEqual(['once two']);
});

test('Take over brings the choices; the same Enter pressed again allows nothing, a later one does', async () => {
  let now = 1000;
  undo.push(withGateArm(600, () => now), withArrival(0));
  const said: string[] = [];
  term = await drawTest(<Run said={said} first="one" wants="elsewhere" />, { width: 80, height: 26 });
  now += 5000;
  const f = await term.settle();
  expect(f).toContain('Take over');
  expect(f).not.toContain(words['gh.allowOnce']!);
  await tabTo('Take over');
  term.mockInput.pressEnter();
  expect(await term.settle()).toContain(words['gh.allowOnce']!);
  term.mockInput.pressEnter();
  await term.settle();
  await tabTo(words['gh.allowOnce']!);
  term.mockInput.pressEnter();
  await term.settle();
  expect(said).toEqual(['take']);
  now += 700;
  term.mockInput.pressEnter();
  await term.settle();
  expect(said).toEqual(['take', 'once one']);
});

test.each([['in the place of another', 'one'], ['where none was', '']])('an approval %s: in the first moment no answer counts, wherever the keyboard is; after it, it does', async (_n, first) => {
  let now = 1000;
  undo.push(withGateArm(600, () => now), withArrival(0));
  const said: string[] = [];
  term = await drawTest(<Run said={said} first={first} />, { width: 80, height: 26 });
  now += 5000;
  show('two');
  expect(await term.settle()).toContain('run two');
  await tabTo(words['gh.allowOnce']!);
  term.mockInput.pressEnter();
  await term.settle();
  expect(said).toEqual([]);
  now += 700;
  term.mockInput.pressEnter();
  await term.settle();
  expect(said).toEqual(['once two']);
});
