// A refusal handed on bare to a terminal confirm: the outcome carries its code and the answer's status and no sentence
// of the page, and the dialog says why in the kit's words, with Details (web: kit/forms/Outcome.refusal.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import type { OutcomeLike } from '../outcome';
import states from '../states/strings.en.json';
import { DangerConfirm } from './Dialog';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const noop = () => {};
const draw = async (outcome: OutcomeLike): Promise<string> => {
  t = await drawTest(
    <FocusRoot>
      <OverlayHost>
        <Text>The page behind</Text>
        <DangerConfirm isOpen onOpenChange={noop} title="Delete atlas?" confirmText="atlas" onConfirm={noop} outcome={outcome} />
      </OverlayHost>
    </FocusRoot>,
    { width: 120, height: 40 },
  );
  // The dialog wraps its sentence: read it as one line, without the frame.
  return (await t.settle()).replace(/[│┃║|]/g, ' ').replace(/\s+/g, ' ');
};

test('a refused delete says that something else is still running on the computer, with Details', async () => {
  const f = await draw({ kind: 'failed', code: 'COMPUTER_OPERATION_IN_PROGRESS', facts: { status: 409 } });
  expect(f).toContain("This didn't go through");
  expect(f).toContain(states['err.computerBusy']);
  expect(f).toContain(states['err.details']);
});

test('a failure that names nothing stays the bare title', async () => {
  const f = await draw({ kind: 'failed' });
  expect(f).toContain("This didn't go through");
  expect(f).not.toContain(states['err.noAnswer']);
  expect(f).not.toContain(states['err.details']);
});
