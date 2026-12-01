// The successor rule of the focus store: once a person has moved the focus, a scope never drops it to nothing.
//  1. The focused control is removed: the stop drawn at its place in its region takes the focus, and it is brought
//     into view (a replacement inherits that the person asked for the focus).
//  2. The last stop of a region removed: the one before it takes the focus (never another region's stop).
//  3. Before any key or click, a removal hands nothing on: only an explicit ask fills an empty focus.
//  4. forget() (a route change) drops the pending hand-off: the removal never focuses what replaces the page.
//  5. A focus the page asked for itself, before the person pressed or clicked anything on it, is not handed on when
//     its control is removed (a view shown only while the data loads): nothing is marked that nobody chose.
//  6. The control handed the focus says so (handed()) until the person does anything: a note shown on focus stays shut.
//  7. A successor already on screen scrolls nothing.
//  8. A quiet focus (the web's preventScroll) scrolls nothing until the person types into the control.
//  9. After forget() an autoFocus is an opening again: it takes no focus from the control that has it.
// 10. A guarded action (an answer to a waiting request) is on screen: a removed focus goes to nothing.
// 11. A removal while the scope is not active (the Ask pane beside the page has the keys) hands nothing on until the
//     scope is active again: a page that redraws behind the pane never takes the keyboard from it.
// 12. After forget() the first Tab starts from the top of the new page, not from where the old page's focus was.
// 13. No stop of the region is on screen: a guarded action below the fold is still never handed the focus (a plain
//     stop there is).
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useRef, useState } from 'react';
import type { BoxRenderable } from '../prim/otui';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRegion, FocusRoot, Pressable, Scroll, Text, useFocusControl, type FocusControl } from '../prim';
import { REVEAL_FRAME } from '../prim/Scroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function P({ n, seen, autoFocus }: { n: string; seen: string[]; autoFocus?: boolean }) {
  return <Pressable onPress={() => {}} autoFocus={autoFocus} onKey={(k) => { if (k.name === 'x') seen.push(n); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[{n}]</Text>}</Pressable>;
}
function Ctl({ into }: { into: { c: FocusControl | null } }): null { into.c = useFocusControl(); return null; }
/** As the shell on a route change: forgets a lost focus in the commit that swapped the page. */
function ForgetOn({ mark }: { mark: unknown }): null {
  const ctl = useFocusControl();
  useEffect(() => { ctl.forget(); }, [mark, ctl]);
  return null;
}

function Shell({ seen, rows, api, tall, firstAuto, route }: { seen: string[]; rows: string[]; api: { remove: (n: string) => void; swap: (to: string[]) => void; ctl: { c: FocusControl | null }; active?: (on: boolean) => void }; tall?: boolean; firstAuto?: boolean; route?: boolean }) {
  const [list, setList] = useState(rows);
  const [active, setActive] = useState(true);
  api.active = setActive;
  api.remove = (n) => setList((l) => l.filter((x) => x !== n));
  api.swap = (to) => setList(to);
  return (
    <FocusRoot active={active}>
      <Ctl into={api.ctl} />
      {route ? <ForgetOn mark={list} /> : null}
      <Box dir="row" width="100%" height="100%">
        <FocusRegion order={0}><Box dir="column" width={10}><P n="side1" seen={seen} /></Box></FocusRegion>
        <FocusRegion order={2}>
          <Scroll followFocus grow={1}>
            {list.map((n) => <Box key={n} dir="column" shrink={0}>{tall ? <Text>{`about ${n}`}</Text> : null}<P n={n} seen={seen} autoFocus={firstAuto === true && n === rows[0]} /></Box>)}
          </Scroll>
        </FocusRegion>
      </Box>
    </FocusRoot>
  );
}
const mk = () => ({ remove: (_: string) => {}, swap: (_: string[]) => {}, ctl: { c: null as FocusControl | null }, active: (_: boolean) => {} });

async function focusedName(seen: string[]): Promise<string | undefined> {
  seen.length = 0;
  t!.mockInput.pressKey('x'); await t!.settle();
  return seen[0];
}
async function tabTo(seen: string[], name: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    t!.mockInput.pressTab(); await t!.settle();
    if ((await focusedName(seen)) === name) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

test('a removed focused control hands the focus to the stop at its place, shown on screen', async () => {
  const seen: string[] = [];
  const api = mk();
  const rows = Array.from({ length: 12 }, (_, i) => `row${i + 1}`);
  t = await drawTest(<Shell seen={seen} rows={rows} api={api} tall />, { width: 40, height: 6 });
  await tabTo(seen, 'row9');
  api.remove('row9');
  await t.settle();
  const f = await t.settle();
  expect(await focusedName(seen)).toBe('row10');
  // The successor is in view: the scroll followed it as it follows a focus the person moved.
  expect(f).toContain('[row10]');
});

test('the last stop of a region removed: the stop before it, never another region', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['row1', 'row2', 'row3']} api={api} />, { width: 40, height: 6 });
  await tabTo(seen, 'row3');
  api.remove('row3');
  await t.settle();
  expect(await focusedName(seen)).toBe('row2');
});

test('before any key or click a removal hands nothing on', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['row1', 'row2', 'row3']} api={api} firstAuto />, { width: 40, height: 6 });
  await t.settle();
  expect(api.ctl.c!.current()).not.toBeNull();
  api.remove('row1');
  await t.settle();
  await t.settle();
  expect(api.ctl.c!.current()).toBeNull();
});

test('forget() drops the pending hand-off: a removal with the old page never focuses the new one', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['row1', 'row2', 'row3']} api={api} route />, { width: 40, height: 6 });
  await tabTo(seen, 'row2');
  // The whole list is replaced in one commit (a route change) and the shell forgets the lost focus in that commit.
  api.swap(['new1', 'new2']);
  await t.settle();
  await t.settle();
  expect(api.ctl.c!.current()).toBeNull();
});

/** A view that asks for the focus itself when it is drawn (an arrival focus), with no key and no click. */
function Arrival({ seen }: { seen: string[] }) {
  const ctl = useFocusControl();
  const box = useRef<BoxRenderable | null>(null);
  useEffect(() => { ctl.focusFirst(box.current, 'asked'); }, [ctl]);
  return <Box dir="column" shrink={0} boxRef={box}><P n="arrival" seen={seen} /></Box>;
}

test('a focus the page set itself, removed before the person acted, is not handed on', async () => {
  const seen: string[] = [];
  let hide = (): void => {};
  const into: { c: FocusControl | null } = { c: null };
  function Page() {
    const [loading, setLoading] = useState(true);
    hide = () => setLoading(false);
    return (
      <FocusRoot>
        <Ctl into={into} />
        <Box dir="column" width="100%" height="100%">
          {loading ? <Arrival seen={seen} /> : null}
          <P n="row1" seen={seen} />
          <P n="row2" seen={seen} />
        </Box>
      </FocusRoot>
    );
  }
  t = await drawTest(<Page />, { width: 40, height: 6 });
  await t.settle();
  expect(into.c!.current()).not.toBeNull();
  hide();
  await t.settle();
  await t.settle();
  expect(into.c!.current()).toBeNull();
  // Once the person acts, the rule is back: Tab takes a row, and its removal would hand the focus on.
  expect(await (async () => { t!.mockInput.pressTab(); await t!.settle(); return focusedName(seen); })()).toBe('row1');
});

test('the control handed the focus says so until the person does anything', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['a', 'b', 'c']} api={api} />, { width: 40, height: 8 });
  await tabTo(seen, 'b');
  expect(api.ctl.c!.handed()).toBe(false);
  api.remove('b');
  await t.settle(); await t.settle();
  expect(api.ctl.c!.handed()).toBe(true);
  expect(await focusedName(seen)).toBe('c');
  expect(api.ctl.c!.handed()).toBe(false);
});

/** A form (`a`) that is replaced by a two-line note when it is refused; below it a field-like frame (its control and
 *  two lines of help) that a focus scroll brings into view whole. */
function Part({ seen, api }: { seen: string[]; api: { drop: () => void } }) {
  const [a, setA] = useState(true);
  api.drop = () => setA(false);
  const frame = useRef<BoxRenderable | null>(null);
  useEffect(() => { if (frame.current) (frame.current as unknown as Record<string, unknown>)[REVEAL_FRAME] = true; });
  return (
    <FocusRoot>
      <Scroll followFocus grow={1}>
        {Array.from({ length: 3 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
        {a ? <P n="a" seen={seen} /> : <Box dir="column" shrink={0}><Text>note 1</Text><Text>note 2</Text></Box>}
        <Box dir="column" shrink={0} boxRef={frame}><P n="b" seen={seen} /><Text>help 1</Text><Text>help 2</Text></Box>
      </Scroll>
    </FocusRoot>
  );
}
test('a successor already on screen scrolls nothing', async () => {
  const seen: string[] = [];
  const api = { drop: () => {} };
  t = await drawTest(<Part seen={seen} api={api} />, { width: 40, height: 6 });
  await tabTo(seen, 'a');
  expect(await t.settle()).toContain('line 1 .');
  api.drop();
  await t.settle();
  const f = await t.settle();
  // b is on the last row of the view, its help below the fold. It is on screen: the page stays at its top and the
  // note that replaced the form stays in view.
  expect(f).toContain('line 1 .');
  expect(f).toContain('[b]');
  expect(await focusedName(seen)).toBe('b');
});

function Quiet({ seen, api }: { seen: string[]; api: { go: () => void } }) {
  const far = useRef<{ focus(o?: { quiet?: boolean }): void } | null>(null);
  api.go = () => far.current?.focus({ quiet: true });
  return (
    <FocusRoot>
      <Scroll followFocus grow={1}>
        {Array.from({ length: 12 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
        <Pressable onPress={() => {}} handle={far as never} onKey={(k) => { if (k.name === 'x') seen.push('far'); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[far]</Text>}</Pressable>
      </Scroll>
    </FocusRoot>
  );
}
test('a quiet focus scrolls nothing until the person types into the control', async () => {
  const seen: string[] = [];
  const api = { go: () => {} };
  t = await drawTest(<Quiet seen={seen} api={api} />, { width: 40, height: 6 });
  await t.settle();
  api.go();
  await t.settle();
  let f = await t.settle();
  expect(f).toContain('line 1 .');
  expect(f).not.toContain('[far]');
  t.mockInput.pressKey('x'); await t.settle();
  f = await t.settle();
  expect(seen).toEqual(['far']);
  expect(f).toContain('[far]');
});

function Late({ seen, api }: { seen: string[]; api: { show: () => void; ctl: { c: FocusControl | null } } }) {
  const [late, setLate] = useState(false);
  api.show = () => setLate(true);
  return (
    <FocusRoot>
      <Ctl into={api.ctl} />
      <P n="a" seen={seen} />
      {late ? <P n="late" seen={seen} autoFocus /> : null}
    </FocusRoot>
  );
}
test('after forget() an autoFocus is an opening again: it takes no focus from the control that has it', async () => {
  for (const forgot of [false, true]) {
    const seen: string[] = [];
    const api = { show: () => {}, ctl: { c: null as FocusControl | null } };
    t = await drawTest(<Late seen={seen} api={api} />, { width: 40, height: 6 });
    await tabTo(seen, 'a');
    if (forgot) api.ctl.c!.forget();
    api.show();
    await t.settle(); await t.settle();
    // A reveal under the person's press takes the focus; on a new page (forget) it is an opening and leaves it.
    expect(await focusedName(seen)).toBe(forgot ? 'a' : 'late');
    t.renderer.destroy(); t = null;
  }
});

test('a removal while the scope is not active hands nothing on until it is active again', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['row1', 'row2', 'row3']} api={api} />, { width: 40, height: 6 });
  await tabTo(seen, 'row2');
  // Another scope has the keys (the Ask pane); the page redraws and its focused row goes away.
  api.active(false);
  await t.settle();
  api.remove('row2');
  await t.settle(); await t.settle();
  expect(api.ctl.c!.current()).toBeNull();
  // Back on the page: the row now at its place has the focus.
  api.active(true);
  await t.settle(); await t.settle();
  expect(await focusedName(seen)).toBe('row3');
});

test('after forget() the first Tab starts from the top of the new page', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Shell seen={seen} rows={['row1', 'row2', 'row3']} api={api} route />, { width: 40, height: 6 });
  await tabTo(seen, 'row3');
  api.swap(['new1', 'new2', 'new3']);
  await t.settle(); await t.settle();
  expect(api.ctl.c!.current()).toBeNull();
  t.mockInput.pressTab(); await t.settle();
  // Tab from nothing on a new page: its first stop (the side bar here), not the row after the old page's focus.
  expect(await focusedName(seen)).toBe('side1');
});

/** A view drawn again around a guarded action (a card that waits for an answer): `again` is the control pressed, removed
 *  by its own press; the card's buttons and a row beside them take its place. */
function Guarded({ seen, log, api, guard }: { seen: string[]; log: string[]; api: { redraw: () => void; ctl: { c: FocusControl | null } }; guard: boolean }) {
  const [card, setCard] = useState(false);
  api.redraw = () => setCard(true);
  return (
    <FocusRoot>
      <Ctl into={api.ctl} />
      {card
        ? <Box dir="column">
            <Pressable guarded={guard} onPress={() => log.push('deny')} onKey={(k) => { if (k.name === 'x') seen.push('deny'); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[deny]</Text>}</Pressable>
            <P n="row" seen={seen} />
          </Box>
        : <P n="again" seen={seen} />}
    </FocusRoot>
  );
}
test('a guarded action on screen: a removed focus is handed to nothing, neither to it nor to its neighbours', async () => {
  for (const guard of [false, true]) {
    const seen: string[] = []; const log: string[] = [];
    const api = { redraw: () => {}, ctl: { c: null as FocusControl | null } };
    t = await drawTest(<Guarded seen={seen} log={log} api={api} guard={guard} />, { width: 40, height: 6 });
    await tabTo(seen, 'again');
    api.redraw();
    await t.settle(); await t.settle();
    // Unguarded (the control case): the stop at the removed one's place takes the focus. Guarded: nothing has it.
    expect(api.ctl.c!.current() === null).toBe(guard);
    expect(await focusedName(seen)).toBe(guard ? undefined : 'deny');
    // Tab still reaches the guarded action.
    if (guard) { await tabTo(seen, 'deny'); expect(await focusedName(seen)).toBe('deny'); }
    t.renderer.destroy(); t = null;
  }
});

function Far({ seen, api, guard }: { seen: string[]; api: { drop: () => void }; guard: boolean }) {
  const [a, setA] = useState(true);
  api.drop = () => setA(false);
  return (
    <FocusRoot>
      <Scroll followFocus grow={1}>
        {a ? <P n="again" seen={seen} /> : <Text>gone</Text>}
        {Array.from({ length: 14 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
        <Pressable guarded={guard} onPress={() => {}} onKey={(k) => { if (k.name === 'x') seen.push('deny'); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[deny]</Text>}</Pressable>
      </Scroll>
    </FocusRoot>
  );
}

test('no stop of the region on screen: a guarded action below the fold is never handed the focus', async () => {
  for (const guard of [false, true]) {
    const seen: string[] = [];
    const api = { drop: () => {} };
    t = await drawTest(<Far seen={seen} api={api} guard={guard} />, { width: 40, height: 6 });
    await t.settle();
    const at = async (): Promise<string | undefined> => { seen.length = 0; t!.mockInput.pressKey('x'); await t!.settle(); return seen[0]; };
    for (let i = 0; i < 5 && (await at()) !== 'again'; i++) { t.mockInput.pressTab(); await t.settle(); }
    expect(await at()).toBe('again');
    api.drop();
    await t.settle(); await t.settle(); await t.settle();
    // The plain stop is the control: the hand-off does reach below the fold, so the guarded case is not passing by distance.
    expect(await at()).toBe(guard ? undefined : 'deny');
    t.renderer.destroy(); t = null;
  }
});
