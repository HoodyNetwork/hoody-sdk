// The approval card under the shell keymap. The card holds the keyboard itself when it arrives, and words typed there decide
// nothing; `y` (Allow once) and `n` (Deny) count on its buttons, after Tab.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../prim/testing';
import { focusedNode, semanticsOf } from '../prim/semantics';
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
    go: (p) => went.push(p), quit: () => { went.push('quit'); }, interrupt: () => {}, suspend: () => {}, cancelSwitch: () => false,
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
/** Tab from the card to its Deny button. */
async function toDeny(): Promise<void> {
  const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
  for (let i = 0; i < 6 && at() !== 'Deny'; i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(at()).toBe('Deny');
}
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };

// A new card for each: after one stray key the keymap holds the next ones back for a second, which would hide a card that
// lets them through.
for (const words of ['yes, but', 'gy', 'guy', 'gl', 'q']) {
  test(`"${words}" typed at the card as it arrives allows nothing and goes nowhere`, async () => {
    const decided: GateChoice[] = [];
    await draw(decided);
    oneRead(words);
    await wait(40);
    await t!.settle();
    expect(decided).toEqual([]);
    expect(went).toEqual([]);
  });
}

test('a deliberate y on one of its buttons allows once', async () => {
  const decided: GateChoice[] = [];
  await draw(decided);
  await toDeny();
  oneRead('y');
  await wait(40);
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('control: g l still jumps from one of its buttons, and decides nothing', async () => {
  const decided: GateChoice[] = [];
  await draw(decided);
  await toDeny();
  oneRead('gl');
  await wait(40);
  await t!.settle();
  expect(went).toEqual(['/logs']);
  expect(decided).toEqual([]);
});
