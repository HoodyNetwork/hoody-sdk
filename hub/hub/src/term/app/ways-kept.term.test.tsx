// Ways that a page of the Hub offers in a browser through its left menu, a card or a phone's head, which a terminal does not draw:
// in a terminal the page itself has them.
//
// | # | Page | Pins |
// |---|---|---|
// | 1 | Vault, one pane (80x24) | an opened entry has a line back to the list; Esc leads there too |
// | 2 | Files, Add storage | OneDrive's one paste is enough: its drive is not asked for again, and nothing secret is drawn |
// | 3 | Computers | one computer with a new version: the line with its two buttons stands over the list |
// | 4 | VMs | Images are one press away at every width |
// | 5 | Programs | the list of every port and short address is one press away |
// | 6 | Computers, one opened | the line under the name does not start with a dot |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import restart from '../../kit/states/RestartComputer.strings.en.json';
import computers from '../../pages/computers/strings.en.json';
import storage from '../../pages/files/storage/strings.en.json';
import programs from '../../pages/programs/strings.en.json';
import vault from '../../pages/vault/strings.en.json';
import vms from '../../pages/vms/strings.en.json';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (n: SemNode): SemNode[] => [n, ...n.children.flatMap(all)];
const pressable = (name: string) => tree().flatMap(all).find((n) => n.name === name && n.actions.includes('press'));
const flat = (frame: string) => frame.replace(/\s+/g, ' ');
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean): Promise<string> {
  let frame = await s!.settle();
  for (let i = 0; i < 40 && !ok(); i++) { await pause(250); frame = await s!.settle(); }
  return frame;
}

for (const way of ['its line', 'Esc'] as const) {
  test(`Vault at 80x24: an opened entry leads back to the list by ${way}`, async () => {
    s = await renderPage({ page: 'vault', cols: 80, rows: 24, path: '/vault?sel=deploy.notes' });
    // A row of the list that is not the opened one: in sight only where the list is.
    const other = 'db-password';
    const back = `Back to ${vault['entries.title']}`;
    const frame = await until(() => pressable(back) !== undefined);
    expect(pressable(back)?.name).toBe(back);
    expect(frame).toContain('deploy.notes');
    expect(frame).not.toContain(other);
    if (way === 'Esc') await s.keys.press('escape');
    else act(pressable(back)!, 'press');
    expect(await until(() => s!.frame.includes(other))).toContain(other);
    expect(s.failures).toEqual([]);
  }, 240_000);
}

test('OneDrive: what rclone shows is enough in one paste', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 60, path: '/files?a=atlas.00a1&tab=storage&win=storage' });
  const dialog = () => queryAllByRole(tree(), 'dialog', { name: new RegExp(storage.add) })[0];
  const inside = (role: 'combobox' | 'textbox' | 'button', name: string | RegExp) => { const d = dialog(); return d ? queryAllByRole(within(d), role, { name })[0] : undefined; };
  await until(() => inside('combobox', storage['f.type']) !== undefined);
  act(inside('combobox', storage['f.type'])!, 'setValue', 'OneDrive');
  const option = () => queryAllByRole(tree(), 'option', { name: /OneDrive/ })[0];
  await until(() => option() !== undefined);
  act(option()!, 'click', undefined, { force: true });
  const paste = () => inside('textbox', new RegExp(`^${storage['add.paste.one']}`));
  await until(() => paste() !== undefined);
  expect(paste()).toBeDefined();
  expect(inside('textbox', new RegExp(`^${storage['f.drive_id']}`))).toBeUndefined();
  const go = () => inside('button', storage['connect.go']);
  expect(go()?.states.disabled).toBe(true);
  act(paste()!, 'type', '[od]\ntype = onedrive\ntoken = {"access_token":"sample-ACCESS","token_type":"Bearer","refresh_token":"sample-REFRESH","expiry":"2026-12-30T10:00:00Z"}\ndrive_id = b!drive\ndrive_type = personal');
  const frame = await until(() => go()?.states.disabled !== true);
  expect(go()?.states.disabled ?? false).toBe(false);
  expect(frame).not.toMatch(/sample-(ACCESS|REFRESH)/);
  expect(flat(frame)).not.toContain(storage['f.token.bad']);
  act(go()!, 'press');
  await until(() => dialog() === undefined);
  expect(dialog()).toBeUndefined();
  expect(s.failures).toEqual([]);
}, 240_000);

test('Computers: a new version for one computer is said over the list, with its buttons', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40 });
  const line = restart['update.one'].replace('{{name}}', 'atlas');
  const frame = await until(() => pressable(computers['version.later']) !== undefined);
  expect(flat(frame)).toContain(line);
  expect(pressable(computers['version.ask'])).toBeDefined();
  expect(pressable(computers['version.later'])).toBeDefined();
  expect(s.failures).toEqual([]);
}, 240_000);

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`VMs at ${cols}x${rows}: Images are one press away, and VMs one press back`, async () => {
    s = await renderPage({ page: 'vms', path: '/vms', cols, rows });
    await until(() => pressable(vms['view.images']) !== undefined);
    const images = pressable(vms['view.images']);
    expect(images?.name).toBe(vms['view.images']);
    act(images!, 'press');
    const lead = vms['images.lead'].split(',')[0]!;
    await until(() => flat(s!.frame).includes(lead));
    expect(flat(await s.settle())).toContain(lead);
    act(pressable(vms['view.vms'])!, 'press');
    const frame = await until(() => !flat(s!.frame).includes(lead));
    expect(flat(frame)).not.toContain(lead);
    expect(s.failures).toEqual([]);
  }, 240_000);
}

test('Programs: every port and short address is one press away', async () => {
  s = await renderPage({ page: 'programs', path: '/programs', cols: 80, rows: 40 });
  await until(() => pressable(programs['tab.ports']) !== undefined);
  const link = pressable(programs['tab.ports']);
  expect(link?.name).toBe(programs['tab.ports']);
  act(link!, 'press');
  expect(flat(await until(() => flat(s!.frame).includes(programs['lead.ports'])))).toContain(programs['lead.ports']);
  expect(s.failures).toEqual([]);
}, 240_000);

test('a computer: the line under its name starts with its server, not with a dot', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 120, rows: 40 });
  const line = (await s.settle()).split('\n').find((l) => l.includes('Swift Otter ·'));
  expect(line).toBeDefined();
  expect(line!.replace(/^[^│]*│/, '')).toMatch(/^\s+[^\s·]/);
}, 240_000);