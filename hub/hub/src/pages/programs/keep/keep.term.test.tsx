// "Keep a program running" in the terminal. It takes over the three tests of the form before it (newprogram-taborder,
// newprogram-refused, newprogram-twice) and adds the two fields that have a terminal version of their own (kit/pick).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | 80x24 and 120x40: the window draws its own fields, no stand-in for one that can't run here | 'drawn' |
// | 2 | Tab goes Command, Folder, Computer, When it starts, the folds, and only then the button | 'fields before the button' |
// | 3 | Shift+Tab walks the same stops in reverse | 'reverse' |
// | 4 | Nothing typed: no example looks chosen, and the first one can be taken | 'example' |
// | 5 | Enter in Command sends: the typed folder and command arrive, the page says so | 'enter sends' |
// | 6 | A folder that can't be used is named with its reason, and the one from before stands and is sent | 'refused folder' |
// | 7 | The home folder is not sent, and an emptied box is the home folder | 'home folder' |
// | 8 | A bad name: Enter marks it, opens its fold and leaves the focus there; nothing is sent | 'refused name' |
// | 9 | Another computer is chosen with the keys, and the command stays | 'computer' |
// | 11 | A folder that isn't there is named, and is still sent; no note sends one to the web to browse | 'missing folder' |
// | 10 | Just once: two Enters in one chunk of input start one program | 'two enters, one run' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../../term/prim/semantics';
import { defaultAdds } from '../sandbox/fixtures';
import np from '../sandbox/strings.en.json';
import kt from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string => focusedNode(tree())?.name ?? '';
const COMMAND = np['np.command'];
const SLOW = 240_000;

/** What this test sent: the samples keep the sends of the tests before it. */
let before = 0;
const sent = () => defaultAdds.slice(before);
async function open(cols = 120, rows = 40): Promise<string> {
  s = await renderPage({ page: 'programs', path: '/programs?win=keep', cols, rows });
  const f = await s.settle();
  expect(f).toContain(COMMAND);
  before = defaultAdds.length;
  return f;
}
type Want = string | RegExp;
const is = (want: Want): boolean => (typeof want === 'string' ? focused() === want : want.test(focused()));
async function tabTo(want: Want, back = false): Promise<void> {
  const seen: string[] = [];
  for (let i = 0; i < 80 && !is(want); i++) { await s!.keys.press('tab', back ? { shift: true } : undefined); seen.push(focused()); }
  expect({ want: String(want), found: is(want), seen: is(want) ? [] : seen }).toEqual({ want: String(want), found: true, seen: [] });
}
async function walk(shift: boolean): Promise<string[]> {
  await tabTo(COMMAND);
  const seen: string[] = [];
  for (let i = 0; i < 80; i++) {
    await s!.keys.press('tab', shift ? { shift: true } : undefined);
    if (is(COMMAND)) break;
    seen.push(focused());
  }
  return seen;
}
async function retype(text: string): Promise<void> {
  await s!.keys.press('end');
  for (let i = 0; i < 40; i++) await s!.keys.press('backspace');
  if (text) await s!.keys.type(text);
}
const bodies = () => sent().map((a) => a.body as Record<string, unknown>);

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`drawn ${cols}x${rows}`, async () => {
    await open(cols, rows);
    expect(s!.placeholders.rendered).toEqual([]);
    expect(s!.failures).toEqual([]);
    expect(s!.traps).toEqual([]);
  }, SLOW);

  test(`fields before the button ${cols}x${rows}`, async () => {
    await open(cols, rows);
    await tabTo(COMMAND);
    await s!.keys.type('node server.js');
    const seen = await walk(false);
    const at = (want: RegExp) => { const i = seen.findIndex((x) => want.test(x)); expect({ want: String(want), seen, found: i >= 0 }).toEqual({ want: String(want), seen, found: true }); return i; };
    const order = [new RegExp(`${kt.folder}$`), new RegExp(`${kt.computer}$`), new RegExp(`^${kt['when.always']}`), new RegExp(`^${kt.stops}`), new RegExp(`^${kt.port}`), new RegExp(`^${kt.more}`), new RegExp(`^${kt.start}$`)].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  }, SLOW);

  test(`reverse ${cols}x${rows}`, async () => {
    await open(cols, rows);
    const fwd = await walk(false);
    const back = await walk(true);
    expect(fwd.length).toBeGreaterThan(5);
    expect(back).toEqual([...fwd].reverse());
  }, SLOW);
}

test('example', async () => {
  const f = await open();
  expect(f).not.toContain(`(•) ${kt['ex.website']}`);
  await tabTo(new RegExp(`^${kt['ex.website']}`));
  await s!.keys.press('space');
  expect(await s!.settle()).toContain(`(•) ${kt['ex.website']}`);
}, SLOW);

test('enter sends', async () => {
  await open();
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`${kt.folder}$`));
  await retype('/srv/app');
  await tabTo(COMMAND, true);
  await s!.keys.press('enter');
  await s!.settle();
  const f = await s!.releaseHeld();
  expect(sent().map((a) => a.route)).toEqual(['add']);
  expect(bodies()[0]).toMatchObject({ command: 'node server.js', directory: '/srv/app', boot: true });
  expect(f).toContain(np['np.done.keep'].replace('{{name}}', String(bodies()[0]!.name)));
}, SLOW);

test('refused folder', async () => {
  await open();
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`${kt.folder}$`));
  await retype('/srv/app');
  await tabTo(COMMAND, true);
  await tabTo(new RegExp(`${kt.folder}$`));
  await retype('/srv/caf\u00e9');
  let f = await s!.settle();
  expect(f).toContain('/srv/caf\u00e9: ');
  await tabTo(COMMAND, true);
  f = await s!.settle();
  expect(f).toContain('srv/app/');
  await s!.keys.press('enter');
  await s!.settle();
  await s!.releaseHeld();
  expect(bodies()).toHaveLength(1);
  expect(bodies()[0]).toMatchObject({ directory: '/srv/app' });
}, SLOW);

test('missing folder', async () => {
  const first = await open();
  expect(first).not.toContain('QR');
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`${kt.folder}$`));
  await retype('/srv/nosuch');
  await s!.settle();
  await tabTo(COMMAND, true);
  expect(await s!.settle()).toContain(`/srv/nosuch doesn't exist on`);
  await s!.keys.press('enter');
  await s!.settle();
  await s!.releaseHeld();
  expect(bodies()[0]).toMatchObject({ directory: '/srv/nosuch' });
}, SLOW);

test('home folder', async () => {
  await open();
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`${kt.folder}$`));
  await retype('/srv/app');
  await retype('');
  await tabTo(COMMAND, true);
  expect(await s!.settle()).toContain('home/user/');
  await s!.keys.press('enter');
  await s!.settle();
  await s!.releaseHeld();
  expect(bodies()).toHaveLength(1);
  expect(bodies()[0]).not.toHaveProperty('directory');
}, SLOW);

test('refused name', async () => {
  await open();
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`^${kt.more}`));
  await s!.keys.press('enter');
  await tabTo(np['np.name']);
  await s!.keys.type('bad name');
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(focused(), f).toBe(np['np.name']);
  expect(f).toContain(np['np.err.nameChars'].split(',')[0]!);
  expect(sent()).toEqual([]);
}, SLOW);

test('computer', async () => {
  await open();
  await tabTo(COMMAND);
  await s!.keys.type('node server.js');
  await tabTo(new RegExp(`${kt.computer}$`));
  const was = focused();
  await s!.keys.press('enter');
  await s!.settle();
  // The list opens on its search box when it is long, and Down goes from there to the chosen row first: on to the next one that is not chosen.
  const row = () => { const n = focusedNode(tree()); return n?.role === 'radio' ? n : null; };
  for (let i = 0; i < 10 && row()?.states.checked !== false; i++) await s!.keys.press('down');
  expect({ row: row()?.name, checked: row()?.states.checked }, s!.frame).toEqual({ row: expect.any(String), checked: false });
  // A row's name begins with the computer's own.
  const other = row()!.name.split(' ')[0]!;
  await s!.keys.press('enter');
  const f = await s!.settle();
  expect(other).not.toBe('');
  expect(was).not.toContain(other);
  expect(focused(), f).toMatch(new RegExp(`^${other}\\b.*${kt.computer}$`));
  expect(f).toContain('node server.js');
}, SLOW);

test('two enters, one run', async () => {
  await open();
  await tabTo(new RegExp(`^${kt['when.always']}`));
  await s!.keys.press('right');
  await s!.keys.press('right');
  await s!.keys.press('space');
  await tabTo(COMMAND, true);
  await s!.keys.type('sleep 30');
  // Both line ends in ONE chunk of input, as a terminal delivers a fast double press.
  (s!.renderer as unknown as { stdin: { emit(e: string, d: Buffer): void } }).stdin.emit('data', Buffer.from('\r\r'));
  await s!.settle();
  await s!.releaseHeld();
  expect(sent().map((a) => a.route)).toEqual(['quickStart']);
}, SLOW);
