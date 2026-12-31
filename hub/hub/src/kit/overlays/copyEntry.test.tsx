// The one row "Copy" of a menu (copyEntry.ts): what its list holds, that no whole id is ever shown, and the way in and back.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { copyList, copyShown, copyValue, useCopyEntry, type CopyThing } from './copyEntry';
import { ActionMenu } from './Menu';
import { listShown, type MenuGroup } from './Menu.model';
import words from './copyEntry.strings.en.json';

const ID = 'c0a7150000000000000000b2', PROJECT = '6a0000000000000000000002';
const THINGS: CopyThing[] = [
  { kind: 'computerId', value: ID, field: 'id' },
  { kind: 'projectId', value: PROJECT, field: 'project_id' },
  { kind: 'sshAddress', value: null, field: 'ssh_hostname' },
  { kind: 'terminalUrl', value: `https://${PROJECT}-${ID}-terminal-1.fra-7.cloud.example` },
];
let added = 0;
/** A computer without an SSH key: enough values for the small groups, and one that has to be got first. */
const MANY: CopyThing[] = [
  ...THINGS.slice(0, 2), { kind: 'computerName', value: 'box' }, { kind: 'serverName', value: 'fra-7' }, { kind: 'sshAddress', value: 'box.example' },
  { kind: 'sshCommand', value: '', missing: { reason: 'Add an SSH key first', way: { label: 'Add a key', onAction: () => { added += 1; } } } }, THINGS[3]!,
];
const word = (key: keyof typeof words) => words[key];
const spoken = (label: string) => `Copy ${label}`;

let written: string[] = [];
beforeEach(() => {
  written = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s: string) => (written.push(s), Promise.resolve()) } });
});

describe('copyList', () => {
  it('leaves out what is not known, and ends with the known fields as JSON', () => {
    const list = copyList(THINGS, word, spoken);
    expect(list.map((e) => e.id)).toEqual(['copy-computerId', 'copy-projectId', 'copy-terminalUrl', 'copy-json']);
    expect(JSON.parse(list.at(-1)!.copy!)).toEqual({ id: ID, project_id: PROJECT });
  });
  it('one field alone needs no JSON, and nothing known gives no list', () => {
    expect(copyList(THINGS.slice(0, 1), word, spoken).map((e) => e.id)).toEqual(['copy-computerId']);
    expect(copyList([{ kind: 'computerId', value: '' }], word, spoken)).toEqual([]);
  });
  it('keeps what can be had, off with what comes first, and the way there right below it', () => {
    const way = { label: 'Add a key', onAction: () => undefined };
    const rows = (value: string, given?: typeof way) => copyList([{ kind: 'sshCommand', value, missing: { reason: 'Add an SSH key first', way: given } }], word, spoken);
    expect(rows('', way)).toMatchObject([{ id: 'copy-sshCommand', isDisabled: true, disabledReason: 'Add an SSH key first' }, { id: 'copy-sshCommand-way', label: 'Add a key' }]);
    expect(rows('', way)[0]).not.toHaveProperty('copy');
    expect(rows('')).toHaveLength(1);
    expect(rows('ssh box.example', way)).toMatchObject([{ copy: 'ssh box.example' }]);
  });
  it('shows no whole id, in no address either, and copies the whole value', () => {
    for (const e of copyList(THINGS, word, spoken)) expect(e.description ?? '').not.toMatch(/[0-9a-f]{24}/);
    expect(copyShown(ID)).toBe('c0a7…00b2');
    // Cut in the middle, on one line; two addresses of one computer still differ in what is shown of them.
    const terminal = copyShown(THINGS[3]!.value!), any = copyShown(THINGS[3]!.value!.replace('terminal-1', '{program}-{number}'));
    expect(terminal).toBe('6a00…00b2-terminal-1.fra-7.c…example');
    expect(any).toBe('6a00…00b2-{program}-{number}…example');
    expect([...copyShown('x'.repeat(200))]).toHaveLength(36);
    expect(copyList(THINGS, word, spoken).filter((e) => e.description).every((e) => e.oneLine)).toBe(true);
  });
  it('at the end of a row a value is cut once at most, and never shows a whole id', () => {
    expect(copyValue(ID)).toBe('c0a7…00b2');
    expect(copyValue(THINGS[3]!.value!)).toBe('terminal-1.fra-7…example');
    expect(copyValue(`https://${PROJECT}-${ID}-terminal-1.fra-7.containers.box.dev/`)).toBe('terminal-1.fra-7…box.dev');
    expect(copyValue(THINGS[3]!.value!.replace('terminal-1', '{program}-{number}'))).toBe('{program}-{number}…example');
    expect(copyValue('ssh box.example')).toBe('ssh box.example');
    expect(copyValue(`ssh ${ID}.example`)).toBe('ssh …');
    for (const e of copyList(THINGS, word, spoken)) expect(e.value ?? '').not.toMatch(/[0-9a-f]{24}/);
  });
  it('has its small groups from six values on; the JSON always stands apart', () => {
    const parts = (things: CopyThing[]) => copyList(things, word, spoken).map((e) => e.part?.id);
    expect(parts(THINGS)).toEqual(['values', 'values', 'values', 'json']);
    expect(parts(MANY)).toEqual(['ids', 'ids', 'names', 'names', 'connect', 'connect', undefined, 'connect', 'json']);
  });
});

describe('listShown in small groups', () => {
  const items = [{ id: 'copy', label: 'Copy', list: copyList(MANY, word, spoken), onAction: () => undefined }];
  it('makes the row that lacks something and the way to get it one row, and loses no other', () => {
    const shown = listShown(items, 'copy', 'Back', true)!;
    const groups = shown.items.slice(1) as MenuGroup[];
    expect(shown.label).toBe('Copy');
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([['copy-computerId', 'copy-projectId'], ['copy-computerName', 'copy-serverName'], ['copy-sshAddress', 'copy-sshCommand', 'copy-terminalUrl'], ['copy-json']]);
    const command = groups[2]!.items[1]!;
    expect(command).toMatchObject({ label: words.sshCommand, act: 'Add a key' });
    expect(command.isDisabled).toBeUndefined();
    command.onAction();
    expect(added).toBe(1);
  });
  it('without groups (the terminal) every entry keeps its own row', () => {
    const flat = (listShown(items, 'copy', 'Back')!.items[1] as MenuGroup).items;
    expect(flat.map((i) => i.id)).toContain('copy-sshCommand-way');
    expect(flat).toHaveLength(9);
  });
});

function Menu() {
  const entry = useCopyEntry();
  return <ActionMenu label="Actions" items={[{ id: 'open', label: 'Open it', onAction: () => undefined }, ...entry(THINGS)]} />;
}
async function open() {
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
}
const rows = () => screen.getAllByRole('menuitem').map((x) => x.textContent ?? '');

describe('the row Copy in a menu', () => {
  it('opens its list in the menu, goes back, and copies the whole value', async () => {
    await open();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    await waitFor(() => expect(rows()[0]).toContain('Back'));
    expect(rows().some((x) => x.includes('Open it'))).toBe(false);
    expect(written).toEqual([]);
    await userEvent.click(screen.getByRole('menuitem', { name: /Back/ }));
    await waitFor(() => expect(rows()[0]).toContain('Open it'));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    // Read without a mouse or a screen: the row says what a press does, and the answer is said in a status line.
    expect(screen.getByRole('status')).toHaveTextContent('');
    await userEvent.click(await screen.findByRole('menuitem', { name: `Copy ${words.projectId}` }));
    await waitFor(() => expect(written).toEqual([PROJECT]));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied to clipboard'));
  });
  it('by keyboard: Enter goes to the first entry of the list, and Back to the row that led there', async () => {
    await open();
    const at = () => document.activeElement?.textContent ?? '';
    // An opening by the pointer puts the focus on the menu a moment later; only then does the row keep it.
    await act(async () => { await new Promise((go) => setTimeout(go, 50)); });
    act(() => screen.getByRole('menuitem', { name: 'Open it' }).focus());
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(at()).toBe('Copy'));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(at()).toContain(words.computerId));
    await userEvent.keyboard('{ArrowUp}');
    await waitFor(() => expect(at()).toContain('Back'));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(at()).toBe('Copy'));
  });
  it('starts with the whole menu again the next time it opens', async () => {
    await open();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    await waitFor(() => expect(rows()[0]).toContain('Back'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    expect(rows()[0]).toContain('Open it');
  });
});
