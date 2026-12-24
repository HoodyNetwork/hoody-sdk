// Dialog.term.tsx: a dialog whose body is taller than the screen (80x24).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A Band that answers the press (a refusal at the body's end) is brought into view; before the press nothing moved | 'a Band that answers ...' |
// | 2 | A neutral "Reading…" Band does not use the press up: the answer after it is shown too | 'a progress Band ...' |
// | 3 | A Band that arrives by itself, a Band drawn with the dialog, a table's flush Band and a field's quiet Band move nothing | 'a Band nobody ...' |
// | 4 | PageDown, End, Home and PageUp scroll the body; a control that takes the key keeps it | 'page keys ...' |
// | 5 | "↓ PgDn" stands on the blank row over the buttons while rows are hidden below, adds no row, and is absent otherwise | 'the mark ...' |
// | 6 | A letter typed into the focused field after it was paged away brings the field into view | 'a letter typed ...' |
// | 7 | One Band that turns from "Reading…" into the answer in place is shown again as the answer | 'one Band that turns ...' |
// | 8 | A Band left standing from an earlier press is not scrolled to by the next one | 'an old failure ...' |
//
// Attach a web page: the answer "The site answered with error 404" was drawn under the fold, and the press looked as if
// it did nothing. No key scrolled a dialog, so text with no control near it could not be read at all.
import { afterEach, expect, test } from 'bun:test';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { TextField } from '../forms/fields';
import { Band } from '../states/Band';
import { Dialog } from './Dialog';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

/** Changes what the body shows at its end, from outside. */
let say: (n: ReactNode) => void = () => {};
function Page({ rows = 30, onPrimary, first, children }: { rows?: number; onPrimary?: () => void; first?: ReactNode; children?: ReactNode }) {
  const [end, setEnd] = useState<ReactNode>(null);
  say = setEnd;
  return (
    <Dialog isOpen onOpenChange={() => {}} title="Attach a page" primaryLabel="Attach" onPrimary={onPrimary ?? (() => {})} initialFocus="primary">
      {first}
      <Text>first line</Text>
      {Array.from({ length: rows }, (_, i) => <Text key={i}>{`row ${i + 1}`}</Text>)}
      {children}
      {end}
    </Dialog>
  );
}
const draw = async (node: ReactNode, height = 24): Promise<string> => {
  t = await drawTest(<FocusRoot><OverlayHost>{node}</OverlayHost></FocusRoot>, { width: 80, height });
  return t.settle();
};
const settled = async (): Promise<string> => { await new Promise((r) => setTimeout(r, 20)); return t!.settle(); };
const press = async (k: string): Promise<string> => { t!.mockInput.pressKey(k as never); return settled(); };
const PGDN = '\x1b[6~', PGUP = '\x1b[5~';
const REFUSED = 'The site answered with error 404.';
/** The row of buttons (the focused one is drawn as a plate, without its brackets). */
const BUTTONS = /\[Cancel\] +\[?Attach/;

for (const tone of ['danger', 'warn', 'ok'] as const) {
  test(`a Band that answers the press is brought into view (${tone})`, async () => {
    let f = await draw(<Page onPrimary={() => say(<Band size="table" tone={tone}>{REFUSED}</Band>)} />);
    expect(f).toContain('first line');
    t!.mockInput.pressEnter();
    f = await settled();
    expect(f).toContain(REFUSED);
    expect(f).toMatch(BUTTONS); // the buttons stay
  });
}

test('a progress Band before the answer does not use the press up: the answer is brought into view too', async () => {
  let f = await draw(<Page onPrimary={() => say(<Band key="busy" tone="neutral">Reading the page</Band>)} />);
  t!.mockInput.pressEnter();
  f = await settled();
  expect(f).toContain('Reading the page');
  await press('HOME');
  say(<Band key="end" size="table" tone="danger">{REFUSED}</Band>);
  f = await settled();
  expect(f).toContain(REFUSED);
});

test('one Band that turns from "Reading…" into the answer, in place, is brought into view again', async () => {
  // As a page draws it: one Band whose tone and words change, no second one mounted.
  const at = (busy: boolean): ReactNode => <Band key="status" size="table" tone={busy ? 'neutral' : 'danger'}>{busy ? 'Reading the page' : REFUSED}</Band>;
  await draw(<Page onPrimary={() => say(at(true))} />);
  t!.mockInput.pressEnter();
  let f = await settled();
  expect(f).toContain('Reading the page');
  f = await press('HOME');
  expect(f).toContain('first line');
  say(at(false));
  f = await settled();
  expect(f).toContain(REFUSED);
});

test('an old failure is not scrolled to by the next press, which says its own reason at the top', async () => {
  let n = 0;
  await draw(<Page onPrimary={() => { if (n++ === 0) say(<Band key="a" size="table" tone="danger">{REFUSED}</Band>); }} />);
  t!.mockInput.pressEnter();
  let f = await settled();
  expect(f).toContain(REFUSED);
  f = await press('HOME');
  expect(f).toContain('first line');
  // The second press is refused by a field's own error (Attach a web page: a bad address); the Band still stands below.
  t!.mockInput.pressEnter();
  f = await settled();
  expect(n).toBe(2);
  expect(f).toContain('first line');
  expect(f).not.toContain(REFUSED);
});

test('a Band nobody pressed for moves nothing: drawn with the dialog, arriving by itself, or after the press\'s own answer', async () => {
  let f = await draw(<Page><Band tone="danger">There from the start</Band></Page>);
  expect(f).toContain('first line');
  expect(f).not.toContain('There from the start');
  say(<Band tone="warn">Came by itself</Band>);
  f = await settled();
  expect(f).toContain('first line');
  // The press answers; then another Band comes for its own reason.
  t!.renderer.destroy();
  await draw(<Page onPrimary={() => say(<Band key="a" size="table" tone="danger">{REFUSED}</Band>)} />);
  t!.mockInput.pressEnter();
  await settled();
  f = await press('HOME');
  expect(f).toContain('first line');
  say(<><Band key="a" size="table" tone="danger">{REFUSED}</Band><Band key="b" tone="warn">Came later</Band></>);
  f = await settled();
  expect(f).toContain('first line');
});

test('a table\'s flush Band and a field\'s Band with nothing to say leave the press to the answer', async () => {
  let f = await draw(<Page onPrimary={() => say(<><Band flush tone="warn">Group note</Band><Band attach={<Text>a field</Text>} /></>)} />);
  t!.mockInput.pressEnter();
  f = await settled();
  expect(f).toContain('first line');
  say(<Band tone="danger">{REFUSED}</Band>);
  f = await settled();
  expect(f).toContain(REFUSED);
});

test('page keys scroll a body taller than the screen: PageDown, End, PageUp, Home; the title and the buttons stay', async () => {
  let f = await draw(<Page><Text>last line</Text></Page>);
  expect(f).toContain('first line');
  expect(f).not.toContain('last line');
  f = await press(PGDN);
  expect(f).not.toContain('first line');
  f = await press('END');
  expect(f).toContain('last line');
  expect(f).toContain('Attach a page');
  expect(f).toMatch(BUTTONS);
  f = await press(PGUP);
  expect(f).not.toContain('last line');
  f = await press('HOME');
  expect(f).toContain('first line');
});

/** A field the dialog opens on; `typed`: every value it reported. */
function Address({ typed }: { typed: string[] }) {
  const [v, set] = useState('example');
  return <TextField label="Address" value={v} onChange={(n) => { typed.push(n); set(n); }} autoFocus />;
}

test('a text field keeps its own Home and End; Page keys still scroll', async () => {
  const typed: string[] = [];
  let f = await draw(<Page first={<Address typed={typed} />}><Text>last line</Text></Page>);
  await press('HOME');
  t!.mockInput.pressKey('x');
  f = await settled();
  expect(typed.at(-1)).toBe('xexample');
  expect(f).toContain('Address');
  await press('END');
  t!.mockInput.pressKey('y');
  f = await settled();
  expect(typed.at(-1)).toBe('xexampley');
  expect(f).not.toContain('last line');
  f = await press(PGDN);
  expect(f).toContain('row 15');
});

test('a letter typed after the Page keys took the field out of view brings the field back', async () => {
  const typed: string[] = [];
  let f = await draw(<Page first={<Address typed={typed} />}><Text>last line</Text></Page>);
  expect(f).toContain('Address');
  await press(PGDN);
  f = await press(PGDN);
  expect(f).not.toContain('Address');
  // Nobody pressed a key in the field before: the dialog gave it the focus as it opened.
  t!.mockInput.pressKey('x');
  f = await settled();
  expect(typed).toHaveLength(1);
  expect(f).toContain('Address');
  expect(f).toContain(typed[0]!);
});

test('the mark "↓ PgDn" stands over the buttons while rows are hidden below, and adds no row', async () => {
  const MARK = '↓ PgDn';
  let f = await draw(<Page />);
  const lines = f.split('\n');
  const at = lines.findIndex((l) => l.includes(MARK));
  expect(at).toBeGreaterThan(0);
  expect(lines[at + 1]).toMatch(BUTTONS);
  const height = lines.filter((l) => l.includes('│')).length;
  f = await press('END');
  expect(f).not.toContain(MARK);
  expect(f.split('\n').findIndex((l) => BUTTONS.test(l))).toBe(at + 1);
  expect(f.split('\n').filter((l) => l.includes('│')).length).toBe(height);
  f = await press('HOME');
  expect(f).toContain(MARK);
  // Everything in view: no mark.
  t!.renderer.destroy();
  f = await draw(<Page rows={2} />);
  expect(f).toContain('row 2');
  expect(f).not.toContain('PgDn');
});
