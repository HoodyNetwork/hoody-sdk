// giveBack (src/term/prim/focus.ts): something took the focus for a question and is answered. The focus goes back to where
// it was; when that is gone, to the first stop of the box it is told, but to nothing while an answer to a waiting request (a
// guarded stop) stands in that box: "y" there would allow it.
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import type { BoxRenderable } from '../prim/otui';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Text, useFocusable, useFocusControl, type FocusControl } from '../prim';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

interface StopProps { name: string; guarded?: boolean; /** Off until api.arm(), as a card's buttons in their first moment. */ arming?: boolean }
const api: { c: FocusControl | null; body: BoxRenderable | null; arm: () => void; ask: Map<string, () => void> } = { c: null, body: null, arm: () => undefined, ask: new Map() };

function Stop({ name, guarded, arming }: StopProps) {
  const f = useFocusable({ guarded, disabled: arming });
  api.ask.set(name, () => { f.focus(); });
  return <Box boxRef={f.ref} height={1}><Text>{(f.focused ? '>' : ' ') + name}</Text></Box>;
}

function Page({ stops }: { stops: readonly StopProps[] }) {
  const body = useRef<BoxRenderable | null>(null);
  const [armed, setArmed] = useState(false);
  api.c = useFocusControl();
  api.arm = () => { setArmed(true); };
  return (
    <Box dir="column">
      <Stop name="outside" />
      <Box dir="column" boxRef={(n: BoxRenderable | null) => { body.current = n; api.body = n; }}>
        {stops.map((s) => <Stop key={s.name} {...s} arming={s.arming && !armed} />)}
      </Box>
    </Box>
  );
}
const marked = async (): Promise<string[]> => (await t!.settle()).split('\n').filter((l) => l.startsWith('>')).map((l) => l.slice(1).trim());
const GONE = 987654 as unknown as Parameters<FocusControl['giveBack']>[0];

for (const [what, stops, want] of [
  ['the first stop of the box', [{ name: 'copy' }, { name: 'more' }], ['copy']],
  ['nothing, when the first stop is a guarded action', [{ name: 'allow', guarded: true }, { name: 'more' }], []],
  ['nothing, when a guarded action stands behind the first stop', [{ name: 'more' }, { name: 'allow', guarded: true }], []],
  ['nothing, when a guarded action there is still off', [{ name: 'more' }, { name: 'allow', guarded: true, arming: true }], []],
  ['nothing, when the box has no stop', [], []],
] as ReadonlyArray<[string, StopProps[], string[]]>) {
  test(`where it was is gone: the focus goes to ${what}`, async () => {
    t = await drawTest(<FocusRoot><Page stops={stops} /></FocusRoot>, { width: 30, height: 6 });
    await t.settle();
    api.c!.giveBack(GONE, api.body);
    expect(await marked()).toEqual([...want]);
  });
}

test('a guarded action that was asked for while it was off does not take the focus later', async () => {
  t = await drawTest(<FocusRoot><Page stops={[{ name: 'more' }, { name: 'allow', guarded: true, arming: true }]} /></FocusRoot>, { width: 30, height: 6 });
  await t.settle();
  api.ask.get('allow')!();
  api.c!.giveBack(GONE, api.body);
  api.arm();
  expect(await marked()).toEqual([]);
});

test('where it was still stands: it goes back there', async () => {
  t = await drawTest(<FocusRoot><Page stops={[{ name: 'more' }, { name: 'allow', guarded: true }]} /></FocusRoot>, { width: 30, height: 6 });
  await t.settle();
  api.c!.moveFocus(1); api.c!.moveFocus(1);
  expect(await marked()).toEqual(['more']);
  const from = api.c!.current();
  api.c!.moveFocus(-1);
  api.c!.giveBack(from, api.body);
  expect(await marked()).toEqual(['more']);
});

// The rule of the store (focus.ts onlyByPerson): only the person puts the focus on a choice that allows, also back on it.
test('where it was is a guarded action the person had chosen: it does not go back by itself, one Tab reaches it', async () => {
  t = await drawTest(<FocusRoot><Page stops={[{ name: 'more' }, { name: 'allow', guarded: true }]} /></FocusRoot>, { width: 30, height: 6 });
  await t.settle();
  api.c!.moveFocus(1); api.c!.moveFocus(1); api.c!.moveFocus(1);
  expect(await marked()).toEqual(['allow']);
  const from = api.c!.current();
  api.c!.moveFocus(-1);
  api.c!.giveBack(from, api.body);
  expect(await marked()).toEqual([]);
  api.c!.moveFocus(1);
  expect(await marked()).toEqual(['allow']);
});
