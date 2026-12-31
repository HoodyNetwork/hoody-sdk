// The Apps page in a terminal: what a person can do with an app that was opened (fixtures only). The app's own view has its
// main steps; every step stands in the three dots of its row in the list of opened apps (/apps?app=opened).
//
// | # | Behaviour |
// |---|---|
// | 1 | Stop asks first: the confirm opens on Cancel, Enter there stops nothing and the focus is back on Stop; the confirm stops it |
// | 2 | A stop whose answer was lost: "may have gone through" with Check again, never "didn't stop" or "closed" |
// | 3 | A refused stop says so and the app is still open, pressed in its view or in its row |
// | 4 | Check again whose answer is lost again: the banner stays, no failure |
// | 5 | Stop goes ahead of a Check still waiting |
// | 6 | Stop tracking (an Open not read back) asks in danger words; Esc closes it and nothing is removed |
// | 7 | Remove takes the app off the list with an Undo toast; F6, Tab, Enter on Undo brings it back |
// | 8 | A row leads to the app's own view, and its way back to the shelf (80x24, 120x40) |
// | 9 | A stop note belongs to the session that pressed: the next session starts without it |
//
// The open-app store is module state (parts/ops.ts): it is emptied before each case.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/strings.en.json';
import overlay from '../../kit/overlays/strings.en.json';
import { ops } from './parts/ops';
import shelf from './shelf/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => ops.reset());
afterEach(() => { s?.close(); s = null; ops.reset(); });

const fill = (text: string, vars: Record<string, string>): string => text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const say = (key: keyof typeof strings, vars: Record<string, string> = {}): string => fill(strings[key], vars);
const own = (key: keyof typeof shelf, vars: Record<string, string> = {}): string => fill(shelf[key], vars);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const buttons = (name: string, within: readonly SemNode[] = tree()): SemNode[] => flat(within).filter((n) => n.role === 'button' && n.name === name);
const focused = (): SemNode | null => focusedNode(tree());
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 8 && !ok(); i++) await s!.settle(); }
async function press(n: SemNode | undefined): Promise<void> {
  expect(n).toBeDefined();
  act(n!, 'press');
  await s!.settle();
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.placeholders.rendered).toEqual([]);
  expect(s!.frame).not.toContain('could not be drawn');
}

const heading = (name: string): SemNode | undefined => flat(tree()).find((n) => n.role === 'heading' && n.name === name);
/** An open confirm by its title. */
const dialog = (title: string): SemNode | undefined => flat(tree()).find((n) => n.role === 'alertdialog' && n.name === title);
/** The pending banner whose title is `title` (kit OutcomeBanner: role alert). */
const banner = (title: string): SemNode | undefined => flat(tree()).find((n) => n.role === 'alert' && flat(n.children).some((c) => c.name.includes(title)));
const isOpen = (name: string): boolean => heading(own('view.running', { name })) !== undefined;
const isClosed = (name: string): boolean => heading(own('view.closed', { name })) !== undefined;
/** The three dots of one opened app: they are there exactly while its row is. */
const dots = (name: string): SemNode | undefined => buttons(own('menuName', { name }))[0];

/** The app's own view, by the address of an older link to one opened app. */
async function details(fx: string, key: string, name: string): Promise<void> {
  s = await renderPage({ page: 'apps', fx, path: `/apps?sel=${key}`, cols: 120, rows: 40 });
  await until(() => heading(name) !== undefined);
  expect(heading(name)).toBeDefined();
  clean();
}
/** The list of every opened app. */
async function list(fx: string, name: string, cols = 120, rows = 40): Promise<void> {
  s = await renderPage({ page: 'apps', fx, path: '/apps?app=opened', cols, rows });
  await until(() => dots(name) !== undefined);
  expect(dots(name)).toBeDefined();
  clean();
}
/** One step of a row's menu. */
async function step(name: string, label: string): Promise<void> {
  await press(dots(name));
  const item = (): SemNode | undefined => flat(tree()).find((n) => n.role === 'menuitem' && n.name.includes(label));
  await until(() => item() !== undefined);
  await press(item());
}
async function asked(title: string): Promise<SemNode> {
  await until(() => dialog(title) !== undefined);
  const d = dialog(title);
  expect(d).toBeDefined();
  return d!;
}
/** The view's Stop, then its confirm. */
async function askStop(name: string): Promise<SemNode> {
  const stop = buttons(own('view.stop'));
  expect(stop.length).toBe(1);
  await press(stop[0]);
  return asked(say('stop.title', { name }));
}
async function confirmIn(title: string, label: string): Promise<void> {
  const d = dialog(title);
  expect(d).toBeDefined();
  await press(buttons(label, [d!])[0]);
  await until(() => dialog(title) === undefined);
  expect(dialog(title)).toBeUndefined();
}

test('Stop asks first: the confirm opens on Cancel, Enter there stops nothing, and the confirm stops it', async () => {
  await details('many', 'b2c3d4', 'htop');
  const title = say('stop.title', { name: 'htop' });
  const d = await askStop('htop');
  expect(flat(d.children).some((n) => n.name.includes(strings['stop.body']))).toBe(true);
  // A confirm opens on Cancel, never on its action.
  expect(flat(d.children).find((n) => n.states.focused)?.name).toBe(overlay.cancel);
  await s!.keys.press('enter');
  await until(() => dialog(title) === undefined);
  expect(dialog(title)).toBeUndefined();
  expect(isOpen('htop')).toBe(true);
  // The focus is back on the Stop that opened it.
  expect(focused()?.role).toBe('button');
  expect(focused()?.name).toBe(own('view.stop'));

  await askStop('htop');
  await confirmIn(title, strings['stop.confirm']);
  await until(() => isClosed('htop'));
  expect(isClosed('htop')).toBe(true);
  expect(isOpen('htop')).toBe(false);
  clean();
}, 240_000);

test('a stop that may have gone through says so with Check again, never "didn\'t stop" or "closed"', async () => {
  await details('stop-pending', 'c3d4e5', 'Firefox');
  await askStop('Firefox');
  await confirmIn(say('stop.title', { name: 'Firefox' }), strings['stop.confirm']);
  const title = say('outcome.stop.title', { name: 'Firefox' });
  await until(() => banner(title) !== undefined);
  const b = banner(title);
  expect(b).toBeDefined();
  expect(buttons(kit['outcome.pending.check'], [b!]).length).toBe(1);
  expect(says(strings['note.stopFailed'])).toBe(false);
  expect(says(kit['outcome.failed.title'])).toBe(false);
  expect(isClosed('Firefox')).toBe(false);
  clean();
}, 240_000);

test('Check again with no answer keeps its banner, and says nothing failed', async () => {
  await details('check-pending', 'a7b8c9', 'sqlite-web');
  const title = say('outcome.launch.title', { name: 'sqlite-web' });
  const b = banner(title);
  expect(b).toBeDefined();
  await press(buttons(kit['outcome.pending.check'], [b!])[0]);
  await s!.settle();
  const after = banner(title);
  expect(after).toBeDefined();
  // The read is over: its button is free again.
  expect(buttons(kit['outcome.pending.check'], [after!])[0]?.states.busy).toBeUndefined();
  expect(says(kit['outcome.failed.title'])).toBe(false);
  clean();
}, 240_000);

test('Stop goes ahead of a Check still waiting: its confirm opens and the stop is done', async () => {
  await list('check-slow', 'sqlite-web');
  const row = (): SemNode | undefined => flat(tree()).find((n) => n.role === 'listitem' && buttons(own('menuName', { name: 'sqlite-web' }), n.children).length > 0);
  const check = (): SemNode | undefined => buttons(strings['act.check'], [row()!])[0];
  await press(check());
  await until(() => check()?.states.busy === true);
  expect(check()?.states.busy).toBe(true);
  await step('sqlite-web', own('view.stopName', { name: 'sqlite-web' }));
  const title = say('stop.title', { name: 'sqlite-web' });
  await asked(title);
  await confirmIn(title, strings['stop.confirm']);
  await until(() => flat([row()!]).some((n) => n.name.includes(strings['short.st.closed'])));
  expect(flat([row()!]).some((n) => n.name.includes(strings['short.st.closed']))).toBe(true);
  clean();
}, 240_000);

test('Stop tracking asks first in danger words; Esc closes it and nothing is removed', async () => {
  await list('open-held', 'JupyterLab');
  await step('JupyterLab', own('view.untrack'));
  const title = say('dismiss.title', { name: 'JupyterLab' });
  const d = await asked(title);
  expect(flat(d.children).some((n) => n.name.includes(strings['dismiss.body']))).toBe(true);
  expect(flat(d.children).find((n) => n.states.focused)?.name).toBe(overlay.cancel);
  await s!.keys.press('escape');
  await until(() => dialog(title) === undefined);
  expect(dialog(title)).toBeUndefined();
  expect(dots('JupyterLab')).toBeDefined();
  // The focus is back on the dots the step was taken from.
  expect(focused()?.name).toBe(own('menuName', { name: 'JupyterLab' }));
  clean();
}, 240_000);

test('a refused stop says "Didn\'t stop. Try again." and the app is still open', async () => {
  await details('stop-failed', 'a1b2c3', 'JupyterLab');
  await askStop('JupyterLab');
  await confirmIn(say('stop.title', { name: 'JupyterLab' }), strings['stop.confirm']);
  await until(() => says(strings['note.stopFailed']));
  expect(says(strings['note.stopFailed'])).toBe(true);
  expect(isOpen('JupyterLab')).toBe(true);
  expect(banner(say('outcome.stop.title', { name: 'JupyterLab' }))).toBeUndefined();
  clean();
}, 240_000);

test('a stop pressed in the row of an app and refused is said in that row', async () => {
  await list('stop-failed', 'JupyterLab');
  await step('JupyterLab', own('view.stopName', { name: 'JupyterLab' }));
  const title = say('stop.title', { name: 'JupyterLab' });
  await asked(title);
  await confirmIn(title, strings['stop.confirm']);
  await until(() => says(strings['note.stopFailed']));
  // In that row, and in no other.
  const saying = flat(tree()).filter((n) => n.role === 'listitem' && flat(n.children).some((c) => c.name.includes(strings['note.stopFailed'])));
  expect(saying.length).toBe(1);
  expect(buttons(own('menuName', { name: 'JupyterLab' }), saying[0]!.children).length).toBe(1);
  clean();
}, 240_000);

test('Remove takes the app off the list with an Undo toast; F6, Tab and Enter on Undo bring it back', async () => {
  await list('many', 'Shared folder');
  await step('Shared folder', own('view.forget'));
  const gone = say('forgot', { name: 'Shared folder' });
  await until(() => says(gone) && dots('Shared folder') === undefined);
  expect(dots('Shared folder')).toBeUndefined();
  expect(dots('htop')).toBeDefined();
  expect(says(gone)).toBe(true);
  // The toast takes no focus by itself: F6 enters it (on its ×), Tab reaches Undo.
  await s!.keys.press('f6');
  await s!.keys.press('tab');
  const undo = buttons(strings['forgot.undo']);
  expect(undo.length).toBe(1);
  expect(undo[0]!.states.focused).toBe(true);
  await s!.keys.press('enter');
  await until(() => dots('Shared folder') !== undefined);
  expect(dots('Shared folder')).toBeDefined();
  expect(says(gone)).toBe(false);
  clean();
}, 240_000);

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: a row leads to the app's own view, and that view back to all apps`, async () => {
    await list('many', 'htop', cols, rows);
    await press(flat(tree()).find((n) => n.role === 'link' && n.name === 'htop'));
    await until(() => isOpen('htop'));
    expect(isOpen('htop')).toBe(true);
    const back = flat(tree()).find((n) => n.role === 'link' && n.name.includes(shelf.back));
    await press(back);
    await until(() => heading('htop') === undefined);
    expect(heading('htop')).toBeUndefined();
    // The shelf itself is there, not an empty or another page.
    const shelfOpen = (): boolean => flat(tree()).some((n) => n.role === 'button' && n.name === own('openName', { name: 'JupyterLab' })) || flat(tree()).some((n) => n.name === own('search'));
    await until(shelfOpen);
    expect(shelfOpen()).toBe(true);
    clean();
  }, 240_000);
}

test('a stop note does not outlive its session: the next session starts without it', async () => {
  await details('stop-failed', 'a1b2c3', 'JupyterLab');
  await askStop('JupyterLab');
  await confirmIn(say('stop.title', { name: 'JupyterLab' }), strings['stop.confirm']);
  await until(() => says(strings['note.stopFailed']));
  expect(says(strings['note.stopFailed'])).toBe(true);
  s!.close(); s = null;

  // A new session of the same process (a sign-out and back in): nothing pressed yet.
  await details('stop-failed', 'a1b2c3', 'JupyterLab');
  expect(says(strings['note.stopFailed'])).toBe(false);
  expect(isOpen('JupyterLab')).toBe(true);
}, 240_000);
