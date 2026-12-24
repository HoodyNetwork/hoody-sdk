// PageUp and PageDown in an editable field of several rows (prim/FieldInput.ts AreaField), and a field typed into while
// it is out of view (prim/focus.ts dispatch).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A text taller than its box pages itself; at its end the key goes on to what is around it; so with PageUp | 'a long text ...' |
// | 2 | After a page the next letter goes in where the reader looks, not where the caret was before | 'a long text ...' |
// | 3 | A text that fits takes no Page key | 'a text that fits ...' |
// | 4 | A letter typed into a field scrolled partly away brings the caret's row into view | 'typed with the caret out of view ...' |
// | 5 | Boxes of two and three rows page to both ends too, and then let the key go on | 'a box of N rows ...' |
// | 6 | A field left behind takes no Page key, editable or read-only: PageUp from below scrolls back a page, it does not jump to the field | 'PageUp from below ...' (2) |
// | 7 | A field taller than the view: a letter, or an Enter that puts the caret under the fold, shows the caret's row | 'taller than the view ...' |
// | 8 | With Shift the key goes on (a selection stays); a key that changes nothing pulls no later scroll back | 'Shift ...', 'a key that changes nothing ...' |
// | 9 | Of two keys that arrive together only the last counts: a letter with PageDown behind it does not hold the page | 'a letter and PageDown in one read ...' |
//
// The Page keys always scrolled what the field stands in: a long text could not be paged, and the field went out of view
// with the keyboard still in it, so what was typed next went in unseen.
import { afterEach, expect, spyOn, test } from 'bun:test';
import { createRef, useState, type ReactNode, type RefObject } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Scroll, Text, useKeys } from '../prim';
import type { ScrollBoxRenderable } from '../prim/otui';
import { FieldInput, type FieldHandle } from '../prim/FieldInput';
import { useBodyKeys } from '../prim/bodyKeys';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const PGDN = '\x1b[6~', PGUP = '\x1b[5~';
const linesOf = (n: number): string => Array.from({ length: n }, (_, i) => `L${String(i + 1).padStart(2, '0')}`).join('\n');
const press = async (k: string): Promise<string> => { t!.mockInput.pressKey(k as never); await t!.settle(); return t!.settle(); };

/** Records the keys the field did not take (as a drawer's body or the page gets them). */
function Passed({ seen }: { seen: string[] }) {
  useKeys((k) => { seen.push(k.name); return false; });
  return null;
}
const held = { value: '' };
function Area({ text, rows, handle }: { text: string; rows: number; handle?: RefObject<FieldHandle | null> }) {
  const [v, set] = useState(text);
  held.value = v;
  return <Box dir="row" height={rows} shrink={0}><FieldInput value={v} onChange={set} lines={rows} handle={handle} sem={{ name: 'Text' }} /></Box>;
}
/** A page's or drawer's scrolling body with the field in it and `under` rows of text after it. */
function Body({ box, under, children }: { box: RefObject<ScrollBoxRenderable | null>; under: number; children: ReactNode }) {
  useBodyKeys(box);
  return (
    <Scroll followFocus height={6} scrollRef={box}>
      {children}
      {Array.from({ length: under }, (_, i) => <Text key={i}>{`under ${i + 1}`}</Text>)}
    </Scroll>
  );
}

test('a long text pages itself first; at its end the key goes on; what is typed next goes in where the reader looks', async () => {
  const seen: string[] = [];
  t = await drawTest(<FocusRoot><Passed seen={seen} /><Area text={linesOf(12)} rows={4} /></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  let f = await t.settle();
  expect(f).toContain('L01');
  f = await press(PGDN);
  expect(f).not.toContain('L01');
  expect(f).toContain('L05');
  await press(PGDN);
  f = await press(PGDN);
  expect(f).toContain('L12');
  expect(seen).toEqual([]);
  // The end is in view: the key is the page's now, and the text stays.
  f = await press(PGDN);
  expect(seen).toEqual(['pagedown']);
  expect(f).toContain('L12');
  f = await press('x');
  const at = held.value.split('\n').findIndex((l) => l.includes('x'));
  expect(at).toBeGreaterThanOrEqual(8); // one of the four lines in view (L09 to L12)
  expect(f).toContain('x');
  for (let i = 0; i < 3; i++) f = await press(PGUP);
  expect(f).toContain('L01');
  expect(seen).toEqual(['pagedown']);
  await press(PGUP);
  expect(seen).toEqual(['pagedown', 'pageup']);
});

test('a text that fits takes no Page key', async () => {
  const seen: string[] = [];
  t = await drawTest(<FocusRoot><Passed seen={seen} /><Area text={linesOf(3)} rows={4} /></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await press(PGDN);
  await press(PGUP);
  expect(seen).toEqual(['pagedown', 'pageup']);
  expect(held.value).toBe(linesOf(3));
});

test('typed with the caret out of view while the field\'s end still shows: the caret\'s row comes into view', async () => {
  const box = createRef<ScrollBoxRenderable>();
  t = await drawTest(
    <FocusRoot><Scroll followFocus height={6} scrollRef={box}>
      <Text>head one</Text><Text>head two</Text>
      <Area text={linesOf(5)} rows={5} />
      {Array.from({ length: 12 }, (_, i) => <Text key={i}>{`under ${i + 1}`}</Text>)}
    </Scroll></FocusRoot>,
    { width: 24, height: 6 },
  );
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  box.current!.scrollTo(4);
  let f = await t.settle();
  expect(f).not.toContain('L01');
  expect(f).toContain('L05');
  f = await press('x');
  expect(held.value.startsWith('xL01')).toBe(true);
  expect(f).toContain('xL01');
});

for (const rows of [2, 3]) {
  test(`a box of ${rows} rows pages to its last line and back to its first, and lets the key go on at each`, async () => {
    const seen: string[] = [];
    t = await drawTest(<FocusRoot><Passed seen={seen} /><Area text={linesOf(8)} rows={rows} /></FocusRoot>, { width: 24, height: 6 });
    await t.settle();
    t.mockInput.pressTab();
    let f = await t.settle();
    for (let i = 0; i < 10 && seen.length === 0; i++) f = await press(PGDN);
    expect(seen).toEqual(['pagedown']);
    expect(f).toContain('L08');
    for (let i = 0; i < 10 && seen.length === 1; i++) f = await press(PGUP);
    expect(seen).toEqual(['pagedown', 'pageup']);
    expect(f).toContain('L01');
  });
}

test('PageUp from below a long text scrolls back one page: it does not jump to the field left behind', async () => {
  const box = createRef<ScrollBoxRenderable>();
  t = await drawTest(<FocusRoot><Body box={box} under={40}><Area text={linesOf(12)} rows={4} /></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  for (let i = 0; i < 3; i++) await press(PGDN); // the text's own pages
  expect(box.current!.scrollTop).toBe(0);
  for (let i = 0; i < 4; i++) await press(PGDN);
  const below = box.current!.scrollTop;
  expect(below).toBeGreaterThan(12);
  const f = await press(PGUP);
  expect(box.current!.scrollTop).toBeLessThan(below);
  expect(box.current!.scrollTop).toBeGreaterThan(below - 7);
  expect(f).not.toContain('L12');
});

test('PageUp from below a read-only text scrolls back one page too', async () => {
  const box = createRef<ScrollBoxRenderable>();
  t = await drawTest(<FocusRoot><Body box={box} under={40}><Box dir="row" height={4} shrink={0}><FieldInput value={linesOf(12)} onChange={() => {}} readOnly lines={4} sem={{ name: 'Text' }} /></Box></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  for (let i = 0; i < 3; i++) await press(PGDN); // the text's own pages
  expect(box.current!.scrollTop).toBe(0);
  for (let i = 0; i < 4; i++) await press(PGDN);
  const below = box.current!.scrollTop;
  expect(below).toBeGreaterThan(12);
  await press(PGUP);
  expect(box.current!.scrollTop).toBeLessThan(below);
  expect(box.current!.scrollTop).toBeGreaterThan(below - 7);
});

test('a letter and PageDown in one read (a slow connection): the page scrolls and is not pulled back to the field', async () => {
  const box = createRef<ScrollBoxRenderable>();
  t = await drawTest(<FocusRoot><Body box={box} under={40}><Area text="" rows={2} /></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressKey('x');
  t.mockInput.pressKey(PGDN as never);
  await t.settle();
  await t.settle();
  expect(held.value).toBe('x');
  expect(box.current!.scrollTop).toBeGreaterThan(2);
});

test('taller than the view, with its top showing: a letter shows the caret\'s row under the fold', async () => {
  const box = createRef<ScrollBoxRenderable>();
  const field = createRef<FieldHandle>();
  t = await drawTest(<FocusRoot><Body box={box} under={0}><Area text={linesOf(10)} rows={10} handle={field} /></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  field.current!.setCaret!(1000);
  box.current!.scrollTo(0);
  let f = await t.settle();
  expect(f).not.toContain('L10');
  f = await press('x');
  expect(held.value.endsWith('L10x')).toBe(true);
  expect(f).toContain('L10x');
});

test('taller than the view: an Enter on the last row shown brings the new row into view at once', async () => {
  const box = createRef<ScrollBoxRenderable>();
  const field = createRef<FieldHandle>();
  t = await drawTest(<FocusRoot><Body box={box} under={0}><Area text={linesOf(6)} rows={9} handle={field} /></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  field.current!.setCaret!(1000);
  let f = await t.settle();
  expect(f).toContain('L06');
  expect(box.current!.scrollTop).toBe(0);
  t.mockInput.pressEnter();
  await t.settle();
  f = await t.settle();
  expect(held.value.endsWith('L06\n')).toBe(true);
  expect(box.current!.scrollTop).toBe(1);
  expect(f).toContain('L06');
});

test('Shift+PageDown is not the field\'s: it goes on', async () => {
  const seen: string[] = [];
  t = await drawTest(<FocusRoot><Passed seen={seen} /><Area text={linesOf(12)} rows={4} /></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  const f = await press('\x1b[6;2~');
  expect(seen).toEqual(['pagedown']);
  expect(f).toContain('L01');
});

/** The engine editor drawn under `root`. */
type Drawn = { getChildren?: () => unknown[]; visualCursor?: unknown; requestRender(): void };
const editorIn = (root: unknown): Drawn | null => {
  const n = root as Drawn;
  if (n.visualCursor !== undefined) return n;
  for (const c of n.getChildren?.() ?? []) { const hit = editorIn(c); if (hit) return hit; }
  return null;
};

test('a key that changes nothing asks for a frame of its own, and does not pull a later scroll back to the field', async () => {
  const box = createRef<ScrollBoxRenderable>();
  t = await drawTest(<FocusRoot><Body box={box} under={40}><Area text="" rows={2} /></Body></FocusRoot>, { width: 24, height: 6 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  // F5: the field takes it and the engine's editor does nothing with it, so only the focus store asks for the frame.
  const asked = spyOn(editorIn(box.current)!, 'requestRender');
  t.mockInput.pressKey('F5');
  expect(asked).toHaveBeenCalled();
  asked.mockRestore();
  await t.settle();
  box.current!.scrollTo(12);
  await t.settle();
  await t.settle();
  expect(box.current!.scrollTop).toBe(12);
});
