// Files in the terminal: the Add storage window (storage/AddStorage.term.tsx), one form where the web has three steps. It opens from the
// Storage tab: the terminal has no Add a place page.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | Add storage opens on Amazon S3 | Connect stays off until both keys are typed; the key is never drawn; Connect closes it |
// | 2 | iCloud Drive chosen from the list | the trust token's field is in sight, with the command that makes it |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import strings from './storage/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const SECRET = 'sample-secret-value';
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const windowOf = (p: PageSession, name: string) => queryAllByRole(tree(p), 'dialog', { name: new RegExp(name) })[0];
const box = (p: PageSession, name: string, label: string) => { const d = windowOf(p, name); return d ? queryAllByRole(within(d), 'textbox', { name: new RegExp(`^${label}`) })[0] : undefined; };
const ADD = strings.add;
const open = () => renderPage({ page: 'files', cols: 120, rows: 60, path: '/files?a=atlas.00a1&tab=storage&win=storage' });

test('Amazon S3: Connect is off until both keys are typed, the secret is never drawn, and connecting closes the window', async () => {
  s = await open();
  const p = s;
  const opened = await until(p, () => box(p, ADD, strings['f.access_key_id']) !== undefined);
  expect(opened).toContain("atlas's files program");
  const go = () => { const d = windowOf(p, ADD); return d ? queryAllByRole(within(d), 'button', { name: strings['connect.go'] })[0] : undefined; };
  expect(go()?.states.disabled).toBe(true);
  act(box(p, ADD, strings['f.access_key_id'])!, 'type', 'AKIAEXAMPLE');
  await p.settle();
  act(box(p, ADD, strings['f.secret_access_key'])!, 'type', SECRET);
  const frame = await until(p, () => go()?.states.disabled !== true);
  expect(go()?.states.disabled ?? false).toBe(false);
  expect(frame).toContain('AKIAEXAMPLE');
  expect(frame).not.toContain(SECRET);
  act(go()!, 'press');
  await until(p, () => windowOf(p, ADD) === undefined);
  expect(windowOf(p, ADD)).toBeUndefined();
  expect(p.failures).toEqual([]);
}, 240_000);

test('iCloud Drive: the trust token is asked for at once, with the command that makes it', async () => {
  s = await open();
  const p = s;
  const kind = () => { const d = windowOf(p, ADD); return d ? queryAllByRole(within(d), 'combobox', { name: strings['f.type'] })[0] : undefined; };
  await until(p, () => kind() !== undefined);
  expect({ step: 'the list of services', found: kind() !== undefined }).toEqual({ step: 'the list of services', found: true });
  act(kind()!, 'setValue', 'iCloud');
  const option = () => queryAllByRole(tree(p), 'option', { name: /iCloud/ })[0];
  await until(p, () => option() !== undefined);
  expect({ step: 'iCloud in the list', found: option() !== undefined }).toEqual({ step: 'iCloud in the list', found: true });
  // The list holds the focus, not its options: the mouse press is sent to the option's own cells, as a person's.
  expect(option()!.states.disabled ?? false).toBe(false);
  act(option()!, 'click', undefined, { force: true });
  const frame = await until(p, () => box(p, ADD, 'Trust token') !== undefined);
  expect({ step: 'the trust token', found: box(p, ADD, 'Trust token') !== undefined }).toEqual({ step: 'the trust token', found: true });
  expect(frame).toContain('rclone config show iclouddrive');
  expect(p.failures).toEqual([]);
}, 240_000);
