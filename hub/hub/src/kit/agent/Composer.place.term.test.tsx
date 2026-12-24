// With `keepPlace` the message box keeps its place when the focus leaves it: the key line under it goes, the rows it took stay, empty.
// The terminal's Tab order is by drawn row, so a box that moves when it is left sends Tab round between it and the list beside it.
// Without `keepPlace`, and in another chat than the one it names, no row is kept.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, faultsOf, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Spacer, Text } from '../../term/prim';
import { Composer, type ComposerProps } from './Composer';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const slash = { items: [{ name: 'review', description: 'Review the changes' }] };
const mention = { dir: '', entries: [{ name: 'notes', dir: false }], reading: false, failed: false, outside: false, want: () => {} };
let otherChat: () => void = () => {};
function Held({ keepPlace }: { keepPlace: boolean }) {
  const [draft, setDraft] = useState('');
  const [chat, setChat] = useState('one');
  otherChat = () => setChat('two');
  const props = { draft, setDraft, inputRef: { current: null }, placeholder: 'Message your agent', max: 8000, canSend: true, onSend: () => {}, notes: [], attachments: [], flash: false, onTyping: () => {}, stop: null, slash, mention, ...(keepPlace ? { keepPlace: chat } : {}) } as unknown as ComposerProps;
  return <Composer {...props} />;
}
/** The row of Send, right under the box: the box stands at the bottom, so what is drawn under it moves both. */
const row = (f: string): number => f.split('\n').findLastIndex((l) => l.includes('Send ↵'));
/** All that is drawn under Send. */
const under = (f: string): string => f.split('\n').slice(row(f) + 1).join(' ').replace(/\s+/g, ' ').trim();
const inBox = (f: string): boolean => f.includes('Enter send');

async function open(w: number, keepPlace: boolean): Promise<string> {
  t = await drawTest(<FocusRoot><Box dir="column" width={w} height={30}><Text>above</Text><Spacer /><Held keepPlace={keepPlace} /></Box></FocusRoot>, { width: w, height: 30 });
  const f = await t.settle();
  expect(inBox(f), f).toBe(false);
  return f;
}
async function enter(): Promise<string> {
  let f = '';
  for (let i = 0; i < 8 && !inBox(f); i++) { t!.mockInput.pressTab(); f = await t!.settle(); }
  expect(inBox(f), f).toBe(true);
  return f;
}
async function leave(): Promise<string> {
  t!.mockInput.pressTab({ shift: true });
  const f = await t!.settle();
  expect(inBox(f), f).toBe(false);
  return f;
}

test('without it the box goes back to where it stood', async () => {
  const before = row(await open(100, false));
  expect(row(await enter())).toBeLessThan(before);
  expect(row(await leave())).toBe(before);
});

// 44 to 63 cells: the line takes one row less while a list is open than after it.
for (const w of [30, 44, 60, 63, 100]) for (const [what, text] of [['empty', ''], ['with text', 'hello'], ['with the "/" list open', '/'], ['with the "@" list open', '@']] as const) {
  test(`${w} cells, ${what}: left, the box is on the row it had; back in it the key line is whole`, async () => {
    const before = row(await open(w, true));
    let f = await enter();
    if (text) { await t!.mockInput.typeText(text); f = await t!.settle(); }
    // The list is really open: its one entry is drawn.
    if (text === '/' || text === '@') expect(f, f).toContain(text === '/' ? 'review' : 'notes');
    const focused = row(f);
    const keys = under(f);
    expect(focused).toBeLessThan(before);
    f = await leave();
    expect(row(f)).toBe(focused);
    expect(under(f)).toBe('');
    expect(faultsOf(t!, { width: w, height: 30 })).toEqual([]);
    // Leaving shuts the list, so back in the box the line names the Page keys again; else it is the line it was.
    f = await enter();
    if (text === '/' || text === '@') expect(under(f)).toContain('PgUp scroll');
    else expect(under(f)).toBe(keys);
    const back = row(f);
    expect(row(await leave())).toBe(back);
  });
}

test('another chat in the same place: its box, not used yet, keeps no row', async () => {
  const before = row(await open(60, true));
  await enter();
  expect(row(await leave())).toBeLessThan(before);
  otherChat();
  expect(row(await t!.settle())).toBe(before);
});
