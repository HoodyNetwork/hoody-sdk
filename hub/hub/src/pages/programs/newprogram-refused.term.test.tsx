// New program in the terminal: a refused send and the Enter key.
// The drawer marked its fields after a refused Add program, then looked for the first marked input in the DOM to focus
// it. The terminal has no such element, so the focus stayed on Add program with the marked Name scrolled out of sight
// at 80x24. And Enter in Name or Command did nothing: the fields stood in no form.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | 80x24: Add program on an empty form puts the focus on Name, marked and in sight | 'refused: Name' |
// | 2 | With a name typed, the refused send puts the focus on Command, the first marked field | 'refused: Command' |
// | 3 | Enter in Name runs the page's own check, as the button does: a bad name is marked and keeps the focus, with no kit "required" line | 'enter' |
// | 4 | Enter in Name with a good name and no command goes to Command | 'enter: Command' |
// | 5 | Enter in Command with both typed sends: the drawer closes and the page says the program was added | 'enter sends' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/forms/term.strings.en.json';
import np from './sandbox/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string => focusedNode(tree())?.name ?? '';
const NAME = np['np.name'], COMMAND = np['np.command'], ADD = np['np.add'];

async function open(cols: number, rows: number): Promise<void> {
  s = await renderPage({ page: 'programs', cols, rows });
  await s.settle();
  for (let i = 0; i < 200 && focused() !== np['np.new']; i++) await s.keys.press('tab');
  expect(focused()).toBe(np['np.new']);
  await s.keys.press('enter');
  await s.settle();
  expect(s.frame).toContain(np['np.mode']);
}
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 80 && focused() !== name; i++) await s!.keys.press('tab');
  expect(focused()).toBe(name);
}

test('refused: Name', async () => {
  await open(80, 24);
  await tabTo(ADD);
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(focused(), f).toBe(NAME);
  // The marked field is on screen with its error, not scrolled away above the buttons.
  expect(f).toContain(NAME);
  expect(f).toContain(np['np.fixFirst']);
}, 240_000);

test('refused: Command', async () => {
  await open(80, 24);
  await tabTo(NAME);
  await s!.keys.type('my-app');
  await tabTo(ADD);
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(focused(), f).toBe(COMMAND);
}, 240_000);

test('enter', async () => {
  await open(120, 40);
  await tabTo(NAME);
  // A name the page's own check refuses, and no command: Enter runs that check, as the Add button does.
  await s!.keys.type('bad name');
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(focused(), f).toBe(NAME);
  // The error wraps in the drawer: its first words are enough to know it.
  expect(f).toContain(np['np.err.nameChars'].split(',')[0]!);
  expect(f).toContain(np['np.fixFirst']);
  expect(f).not.toContain(kit['field.required']);
}, 240_000);

test('enter: Command', async () => {
  await open(120, 40);
  await tabTo(NAME);
  await s!.keys.type('my-app');
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(focused(), f).toBe(COMMAND);
  expect(f).toContain(np['np.fixFirst']);
}, 240_000);

test('enter sends', async () => {
  await open(120, 40);
  await tabTo(NAME);
  await s!.keys.type('my-app');
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await s!.keys.press('enter');
  await s!.settle();
  const f = await s!.releaseHeld();
  // Sent: the drawer is gone (its fields with it).
  expect(f).not.toContain(np['np.mode']);
  // And it was sent, with the typed name: only an accepted add says so.
  expect(f).toContain(np['np.done.keep'].replace('{{name}}', 'my-app'));
}, 240_000);
