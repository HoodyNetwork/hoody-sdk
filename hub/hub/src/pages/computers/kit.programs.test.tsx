// The programs of the Hoody Kit on the first page of a computer: a few in sight, all of them one press away, each opens for this
// computer, its options are behind "..." and a right click, and one that can't be used says why.
import { fixtureWorld } from '@core';
import { interpolate } from '@kit';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import live from '@kit/live/LiveView.strings.en.json';
import { KIT_PROGRAMS } from './links';
import { selOf } from './logic';
import page from './page';
import { frontOf } from '@kit/look/programFront';
import tags from '@kit/look/programTags.strings.en.json';
import { FIRST, KIT_LIST } from './parts/inside/kit/list';
import kit from './parts/inside/kit/strings.en.json';
import overview from './parts/inside/overview/strings.en.json';

const SLOW = { timeout: 30000 };
const sel = (name: string) => selOf(fixtureWorld.computers.find((c) => c.name === name)!);
const bar = (name: string) => screen.findByRole('list', { name: interpolate(kit.title, { name }) }, SLOW);
const nameOf = (key: string) => kit[`name.${key}` as 'name.terminal'];
const optionsOf = (key: string) => interpolate(kit.options, { what: nameOf(key) });
const openAll = async (name: string) => {
  await userEvent.click(within(await bar(name)).getByRole('button', { name: kit.all }));
  return screen.findByRole('group', { name: kit.all }, SLOW);
};

describe('the programs of the Hoody Kit on a computer', () => {
  it('the list has every program with an address, once', () => {
    const keys = KIT_LIST.map((e) => e.key as string);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of KIT_PROGRAMS) if (p.key !== 'workspaces') expect(keys).toContain(p.key);
  });

  it('six in sight, each with its name; the others in groups after one press, none of them twice', async () => {
    await renderPage(page, { path: `/computers?sel=${sel('atlas')}` });
    const row = await bar('atlas');
    for (const e of KIT_LIST.slice(0, FIRST)) expect(within(row).getByRole('button', { name: new RegExp(`^${nameOf(e.key)}`) })).toBeVisible();
    expect(screen.queryByRole('group', { name: kit.all })).toBeNull();
    const all = await openAll('atlas');
    for (const e of KIT_LIST.slice(FIRST)) expect(within(all).getByRole('button', { name: nameOf(e.key) })).toBeVisible();
    for (const e of KIT_LIST.slice(0, FIRST)) expect(within(all).queryByRole('button', { name: new RegExp(`^${nameOf(e.key)}`) })).toBeNull();
  }, 60000);

  it('a press opens the program for this computer', async () => {
    const r = await renderPage(page, { path: `/computers?sel=${sel('atlas')}` });
    await userEvent.click(within(await bar('atlas')).getByRole('button', { name: nameOf('code') }));
    await waitFor(() => expect(r.router.state.location.pathname).toMatch(/^\/board\/open\/atlas[^/]*\/code-1$/));
  }, 60000);

  it('a right click has its options, in one order', async () => {
    await renderPage(page, { path: `/computers?sel=${sel('atlas')}` });
    const row = await bar('atlas');
    fireEvent.contextMenu(within(row).getByRole('button', { name: nameOf('code') }));
    const menu = await screen.findByRole('menu', {}, SLOW);
    const words = within(menu).getAllByRole('menuitem').map((x) => x.textContent ?? '');
    const order = [kit['do.open'], kit['do.tab'], kit['do.access'], kit['do.api'], kit['do.copy'], kit['do.qr']].map((w) => words.findIndex((x) => x.startsWith(w)));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  }, 60000);

  it('a computer in another realm: the sentence over the gray ones has the press that switches there', async () => {
    const realmOf = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!.realm_ids![0]!;
    const setRealm = vi.fn();
    // Every computer in its own realm only (the first sample has all of them in Personal as well).
    await renderPage(page, { state: 'many', path: `/computers?sel=${sel('borealis')}`, shell: { realms: [], realmId: realmOf('atlas'), computers: [], setRealm } });
    const all = await openAll('borealis');
    await userEvent.click(await within(all).findByRole('button', { name: kit['do.realm'] }, SLOW));
    expect(setRealm).toHaveBeenCalledWith(realmOf('borealis'));
  }, 60000);

  it('a favorite stands first, also when the page opens again, and leaves with the same press', async () => {
    const press = async (key: string, word: string) => {
      const all = screen.queryByRole('group', { name: kit.all });
      const at = [await bar('atlas'), all].flatMap((x) => (x ? within(x).queryAllByRole('button', { name: optionsOf(key) }) : []))[0]!;
      at.focus();
      await userEvent.keyboard('{Enter}');
      await userEvent.click(await screen.findByRole('menuitem', { name: word }, SLOW));
    };
    const names = async () => within(await bar('atlas')).getAllByRole('listitem').map((x) => x.textContent ?? '');
    const r = await renderPage(page, { path: `/computers?sel=${sel('atlas')}` });
    await openAll('atlas');
    await press('cron', kit['do.favorite']);
    await waitFor(async () => expect((await names())[0]).toContain(nameOf('cron')));
    expect(await names()).toHaveLength(FIRST + 1);
    // Another place of the computer and back: the row is drawn anew.
    const to = (tab: string) => act(async () => { await r.router.navigate({ to: page.path as never, search: { sel: sel('atlas'), tab } as never }); });
    await to('settings');
    await waitFor(() => expect(screen.queryByRole('list', { name: interpolate(kit.title, { name: 'atlas' }) })).toBeNull(), SLOW);
    await to('overview');
    expect((await names())[0]).toContain(nameOf('cron'));
    await press('cron', kit['do.unfavorite']);
    await waitFor(async () => expect((await names())[0]).toContain(nameOf('terminal')));
  }, 90000);

  it('without a favorite the last used come first, then the order of the list', () => {
    expect(frontOf(['a', 'b', 'c', 'd'], 3, [], ['c'])).toEqual(['c', 'a', 'b']);
    expect(frontOf(['a', 'b', 'c', 'd'], 3, ['d', 'gone'], ['c'])).toEqual(['d', 'c', 'a']);
    expect(frontOf(['a', 'b', 'c', 'd'], 2, ['d', 'c', 'b'], ['a'])).toEqual(['d', 'c', 'b']);
  });

  it('the same options are behind "..." for the keyboard', async () => {
    await renderPage(page, { path: `/computers?sel=${sel('atlas')}` });
    const row = await bar('atlas');
    within(row).getByRole('button', { name: optionsOf('files') }).focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${kit['do.copy']}`) }, SLOW)).toBeVisible();
  }, 60000);

  it('a computer that is off: its programs can not be pressed and say why; who can open one still can be looked at', async () => {
    await renderPage(page, { path: `/computers?sel=${sel('cedar')}` });
    const row = await bar('cedar');
    const files = within(row).getByRole('button', { name: new RegExp(`^${nameOf('files')}`) });
    expect(files).toHaveAttribute('aria-disabled', 'true');
    expect(files).toHaveAccessibleDescription(interpolate(kit.off, { name: 'cedar' }));
    fireEvent.contextMenu(files);
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${kit['do.open']}`) }, SLOW)).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', { name: new RegExp(`^${kit['do.access']}`) })).not.toHaveAttribute('aria-disabled', 'true');
  }, 60000);

  it('a computer made without the Hoody Kit has no row of them', async () => {
    await renderPage(page, { state: 'many', path: '/computers?sel=juniper.013a' });
    await screen.findByRole('heading', { name: 'juniper' }, SLOW);
    await screen.findByText(interpolate(overview['off.bare'], { name: 'juniper' }), {}, SLOW);
    expect(screen.queryByRole('list', { name: interpolate(kit.title, { name: 'juniper' }) })).toBeNull();
  }, 60000);

  it('all programs in the place of a desktop that is shown: nothing goes on behind them, and it opens again after them', async () => {
    // The form with the programs as a bar on the screen: there the whole list takes the desktop's place.
    await renderPage(page, { path: `/computers?sel=${sel('atlas')}&kit=bar` });
    const frame = await screen.findByRole('figure', { name: interpolate(overview['desk.of'], { name: 'atlas' }) }, SLOW);
    await userEvent.click(within(frame).getByRole('button', { name: live['show.desktop'] }));
    expect(frame).toHaveAttribute('data-live', 'on');
    await openAll('atlas');
    expect(frame).toHaveAttribute('data-live', 'rest');
    expect(within(frame).queryByRole('button', { name: live.pause })).toBeNull();
    await userEvent.click(within(await bar('atlas')).getByRole('button', { name: tags.fewer }));
    await waitFor(() => expect(frame).toHaveAttribute('data-live', 'on'));
  }, 60000);
});
