// The approval card under the shell keymap. The card's own `y` (Allow once) and `n` (Deny) are unchanged: a
// deliberate `y` on the focused card allows. The keymap's `g` jump and typing guard around it are the live Hub's, so
// `g y` and "guy" typed at the card reach its `y`; holding them back is STRUCTURAL-TODO "keys/pointer" (and the
// approval-card redesign). These record today's terminal behaviour; flip them there if the card's keys change.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, useKeys } from '../prim';
import { GateCard, type GateChoice, type GateView } from '../../kit/agent/GateCard';
import { withGateArm } from '../../kit/agent/gateArm';
import { createShellKeymap, type ShellActions, type ShellKeymap } from './keymap';
import { KeyCapture } from './TermShell';
import { hubKey } from './hubKey';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'npm run build', cwd: '/home/ada/dash' }, offerSession: true };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let t: TestTerm | null = null;
let restore: (() => void) | null = null;
afterEach(async () => { restore?.(); restore = null; await t?.dispose(); t = null; });

function Bubble({ keymap }: { keymap: ShellKeymap }) {
  useKeys((k) => keymap.bubble(hubKey(k), false));
  return null;
}

const went: string[] = [];
async function draw(decided: GateChoice[]): Promise<void> {
  restore = withGateArm(0);
  went.length = 0;
  const keymap = createShellKeymap({ settleMs: 0 });
  const a: ShellActions = {
    palette: () => {}, search: () => false, help: () => {}, sidebar: () => {}, realm: () => {}, computer: () => {},
    go: (p) => went.push(p), quit: () => {}, interrupt: () => {}, suspend: () => {}, cancelSwitch: () => false,
    pages: () => [{ id: 'logs', path: '/logs' }] as never, locked: () => false,
  };
  keymap.setActions(a);
  t = await drawTest(
    <>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <Bubble keymap={keymap} />
        <Box dir="column" width={78}>
          <GateCard gate={GATE} pending={false} unknown={false} typing={false}
            onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} />
        </Box>
      </FocusRoot>
    </>,
    { width: 80, height: 20 },
  );
  await t.settle();
}
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };

test('a deliberate y on the focused card allows once', async () => {
  const decided: GateChoice[] = [];
  await draw(decided);
  oneRead('y');
  await wait(40);
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test.todo('keys/pointer: g then y (y names no page): the jump takes the y, nothing is allowed');
test.todo('keys/pointer: "guy" typed at the card in one read: a word, not a jump and an Allow');
// The Ask dock (pane and sheet) is its own FocusRoot with no typing guard and no `g` jumps, so there `y`, `gy` and
// "guy" all reach the card's Allow once (as on live). Guarding it needs the dock's root to take a guard (prim/Overlay.ts
// useEnteredKeys and Layer): approval-card redesign (STRUCTURAL-TODO).
test.todo('Ask dock, pane and sheet: "gy" and "guy" typed at an armed card allow nothing; a deliberate y allows once');

test('control: g l still jumps from the card, and decides nothing', async () => {
  const decided: GateChoice[] = [];
  await draw(decided);
  oneRead('gl');
  await wait(40);
  await t!.settle();
  expect(went).toEqual(['/logs']);
  expect(decided).toEqual([]);
});
