// Vitest: the parts of "Add a tile" (programs, apps, pages of the Hub, Bots, the rest). They stand under one another in one
// scroll; the list beside them names each with its count and goes to it, a start can ask for one, and typed words find in all.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import strings from '../strings.en.json';
import { groupNames, queryTile, tile, tileNames } from './browse.testkit';
import { Picker, type PickerProps } from './Picker';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));
vi.mock('@kit', async (orig) => ({
  ...(await orig<object>()),
  usePageTiles: () => ({ pages: [{ id: 'logs', title: 'Logs', path: '/logs', sign: 'list' }, { id: 'files', title: 'Files', path: '/files', sign: 'files' }, { id: 'billing', title: 'Billing', path: '/billing', sign: 'billing' }, { id: 'referrals', title: 'Referrals', path: '/referrals', sign: 'list' }], View: () => null }),
}));

const S = strings as Record<string, string>;
const C1 = 'c0a7150000000000000000a1';
const pc = { id: C1, name: 'atlas', project_id: 'p1', server_name: 'n12', status: 'running' } as BoardComputer;
const picker = (p: Partial<PickerProps>) => (
  <CoreQueryProvider>
    <Picker computers={[pc]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} {...p} />
  </CoreQueryProvider>
);
const rail = () => screen.getByRole('navigation', { name: S['picker.ways']! });
const part = (key: string) => within(rail()).getByRole('button', { name: new RegExp('^' + S[key]!) });
const rowsOf = (name: string) => within(screen.getByRole('grid', { name })).getAllByRole('row');

beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

describe('the parts of Add a tile', () => {
  it('programs stand first and are the part being read; the pages stand below in their groups', () => {
    render(picker({ start: { step: 'program', computer: C1 } }));
    expect(part('picker.kit')).toHaveAttribute('aria-current', 'true');
    expect(groupNames()[0]).toBe(S['picker.kit']);
    expect(groupNames()).toContain(S['picker.pages']);
    // The group of one computer's pages carries that computer's name.
    expect(rowsOf('atlas').map((r) => r.getAttribute('aria-label')?.split(',')[0])).toEqual(expect.arrayContaining(['Logs', 'Files']));
    expect(rowsOf(S['picker.pages.account']!).map((r) => r.getAttribute('aria-label')?.split(',')[0])).toEqual(['Billing']);
    // A page of no named group is there as well.
    expect(rowsOf(S['picker.pages.rest']!).map((r) => r.getAttribute('aria-label')?.split(',')[0])).toEqual(['Referrals']);
  });

  it('each count is the number of tiles that stand in its part', () => {
    render(picker({ start: { step: 'program', computer: C1 } }));
    const inPart = (id: string) => [...document.querySelectorAll(`[data-section="${id}"]`)].reduce((n, x) => n + x.querySelectorAll('[role="row"]').length, 0);
    const ids = [...new Set([...document.querySelectorAll<HTMLElement>('[data-section]')].map((x) => x.dataset.section!))];
    const counts = within(rail()).getAllByRole('button').map((b) => b.lastElementChild!.textContent);
    expect(ids.length).toBeGreaterThan(2);
    for (const id of ids) if (inPart(id)) expect(counts).toContain(String(inPart(id)));
  });

  it('a press in the list makes that part the one being read and chooses nothing', async () => {
    const user = userEvent.setup(), onPick = vi.fn();
    render(picker({ start: { step: 'program', computer: C1 }, onPick }));
    await user.click(part('picker.pages'));
    expect(part('picker.pages')).toHaveAttribute('aria-current', 'true');
    expect(part('picker.kit')).not.toHaveAttribute('aria-current');
    expect(part('picker.pages')).toHaveFocus();
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('{Enter}');
    expect(onPick).not.toHaveBeenCalled();
    // Words then find in the part being read first.
    await user.keyboard('files{Enter}');
    expect(onPick.mock.calls[0]![0]).toMatchObject({ name: 'Files' });
  });

  it('a start on the pages opens there, and a page chosen becomes the tile with its own name', async () => {
    const onPick = vi.fn();
    render(picker({ start: { step: 'program', computer: C1, tab: 'pages' }, onPick }));
    expect(part('picker.pages')).toHaveAttribute('aria-current', 'true');
    await userEvent.setup().click(rowsOf('atlas').find((r) => r.getAttribute('aria-label')?.startsWith('Files'))!);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick.mock.calls[0]![0]).toMatchObject({ name: 'Files' });
  });

  it('before a computer is chosen: words that find only a page show the page and no "no computer"', async () => {
    const user = userEvent.setup();
    render(picker({}));
    await user.type(screen.getByRole('searchbox'), 'billing');
    expect(tile(/^Billing/)).toBeVisible();
    expect(screen.queryByText(S['picker.noMatchTitle']!.replace('{{q}}', 'billing'))).toBeNull();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText(S['picker.noMatchTitle']!.replace('{{q}}', 'zzz'))).toBeVisible();
  });

  it('every kind has its sign; among finds the list stands in the order of the results, and none is marked as read', async () => {
    const user = userEvent.setup();
    render(picker({ start: { step: 'program', computer: C1 } }));
    for (const b of within(rail()).getAllByRole('button')) expect(b.querySelector('svg')).not.toBeNull();
    // The finds of the part being read come first: from the pages on, that is another order than the list's own.
    await user.click(part('picker.pages'));
    await user.type(screen.getByRole('searchbox'), 'files');
    await waitFor(() => expect(tileNames().filter((n) => n.startsWith('Files'))).toHaveLength(2));
    const kinds = within(rail()).getAllByRole('button');
    expect(kinds.filter((b) => b.hasAttribute('aria-current'))).toHaveLength(0);
    const names = kinds.map((b) => b.querySelector('span')!.textContent!);
    const heads = groupNames();
    const at = names.map((n) => heads.indexOf(n)).filter((i) => i >= 0);
    expect(at.length).toBeGreaterThan(1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(names.indexOf(S['picker.pages']!)).toBeLessThan(names.indexOf(S['picker.kit']!));
  });

  it('back at the choice of a computer, the pages of all computers do not carry the name of the last one', async () => {
    const user = userEvent.setup();
    render(picker({ start: { step: 'program', computer: C1 } }));
    expect(rowsOf('atlas').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('{Backspace}');
    expect(await screen.findByRole('grid', { name: S['picker.pages.computers']! })).toBeVisible();
    expect(screen.queryByRole('grid', { name: 'atlas' })).toBeNull();
  });

  it('typed words find in every part; Files, found twice, says which is which', async () => {
    const user = userEvent.setup();
    render(picker({ start: { step: 'program', computer: C1 } }));
    await user.type(screen.getByRole('searchbox'), 'billing');
    expect(tile(/^Billing/)).toBeVisible();
    expect(queryTile(/^Terminal/)).toBeNull();
    await user.clear(screen.getByRole('searchbox'));
    await user.click(part('picker.pages'));
    await user.type(screen.getByRole('searchbox'), 'terminal');
    expect(tile(/^Terminal/)).toBeVisible();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'files');
    await waitFor(() => expect(tileNames().filter((n) => n.startsWith('Files'))).toHaveLength(2));
    const found = tileNames().filter((n) => n.startsWith('Files'));
    expect(found.some((n) => n.includes(S['picker.here.files']!))).toBe(true);
    expect(found.some((n) => n.includes(S['picker.page.files']!))).toBe(true);
  });
});
