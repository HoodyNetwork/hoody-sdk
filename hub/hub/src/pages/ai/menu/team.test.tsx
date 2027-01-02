// "Your Bots" on top of the menu of AI & Bots: which figures stand there, and what the list below still says of them.
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the menu, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, botKeyOf, chooseComputer, fixtureWorld, queryClient } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import '@app/fixtures';
import { ChatsMenu } from '../menu';
import { chatRules, chatWorld } from '../parts/fixtures.chats';
import type { MenuBot, Show } from './list.logic';
import strings from './menu.strings.en.json';
import { tilesOf, underFigure } from './Team';
import s from './Team.module.css';

const atlas = fixtureWorld.computers[0]!;
const realm = fixtureWorld.realms[0]!.id;
const bot = (name: string, over: Partial<MenuBot> = {}): MenuBot => {
  const key = botKeyOf(atlas.id, realm, name.toLowerCase());
  return { key, name, href: '/bots?sel=' + encodeURIComponent(key), waiting: false, running: false, at: 1, computer: atlas.id, ...over } as MenuBot;
};
const many = (n: number) => Array.from({ length: n }, (_, i) => bot('Bot' + (i + 1)));

const flags = { has: () => false, toggle: () => {} };
/** The next answer of the Bots' list, in the menu that is shown. */
let later: (bots: MenuBot[]) => void = () => {};
async function show(bots: MenuBot[], o: { show?: Show; sel?: string } = {}) {
  bootFixtureCore({ rules: chatRules({ world: { ...chatWorld(), gates: [], bots: [], sessions: [] }, computersOnly: [atlas.name] }), realm: 'all' });
  act(() => chooseComputer(atlas));
  const Menu = () => {
    const [now, setNow] = useState(bots);
    later = setNow;
    return <ChatsMenu query="" path={o.sel ? '/bots' : '/ai/new'} search={o.sel ? { sel: o.sel } : {}} go={() => {}} follow={() => {}} flags={flags} touch={false} bots={now} show={o.show ?? 'all'} />;
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  const shell: ShellData = { realms: [], realmId: 'all', computers: [{ id: atlas.id, name: atlas.name, running: true }] as ShellData['computers'] };
  await act(async () => {
    render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
}
const team = () => screen.getByRole('region', { name: strings.team });
const names = () => within(team()).getAllByRole('link').map((x) => x.textContent?.trim());

afterEach(() => { cleanup(); queryClient.clear(); });

describe('which Bots stand on top', () => {
  const tiles = (n: number, open = -1) => Array.from({ length: n }, (_, i) => ({ id: String(i), opened: i === open }));
  const ids = (l: readonly { id: string }[]) => l.map((x) => Number(x.id));

  it('the same six while the pointer is there, until one is gone or another one is opened', () => {
    const before = ['0', '1', '2', '3', '4', '20'];
    expect(ids(tilesOf(tiles(30, 1), before))).toEqual([0, 1, 2, 3, 4, 20]);
    expect(ids(tilesOf(tiles(30, 9), before))).toEqual([0, 1, 2, 3, 4, 9]);
    expect(ids(tilesOf(tiles(10, 1), before))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('all up to six, the first six of more, and the open one always', () => {
    expect(ids(tilesOf(tiles(0)))).toEqual([]);
    expect(ids(tilesOf(tiles(6)))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ids(tilesOf(tiles(7)))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ids(tilesOf(tiles(30, 20)))).toEqual([0, 1, 2, 3, 4, 20]);
    expect(ids(tilesOf(tiles(30, 2)))).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('the name under a figure', () => {
  it('stands as it is, unless another long one begins alike: then its beginning and its end', () => {
    const three = ['gentle-thunder-ferret', 'gentle-thunder-falcon'];
    expect(three.map((x) => underFigure(x, three))).toEqual(three);
    const all = ['Chief', 'keen-jade-ferret', 'support-for-the-early-access-group', 'support-for-the-early-access-team', 'nightly-integration-tests'];
    expect(all.map((x) => underFigure(x, all))).toEqual(['Chief', 'keen-jade-ferret', 'suppor…ss-group', 'suppor…ess-team', 'nightly-integration-tests']);
  });

  it('is said whole to a screen reader', async () => {
    await show([bot('support-for-the-early-access-group'), bot('support-for-the-early-access-team')]);
    expect(within(team()).getByRole('link', { name: 'support-for-the-early-access-group' })).toHaveTextContent('suppor…ss-group');
    expect(within(team()).getByRole('link', { name: 'support-for-the-early-access-team' })).toHaveTextContent('suppor…ess-team');
  });
});

describe('the menu', () => {
  it('without a Bot there are the ways to all Bots and to a new one', async () => {
    await show([]);
    expect(names()).toEqual([strings['team.all'], strings['team.new']]);
  });

  it('those that need the person first, each with why under its name, then those at work; none of them stands below again', async () => {
    await show([bot('Rest'), bot('Busy', { running: true }), bot('Asks', { waiting: true, why: 'answer' })]);
    expect(names()).toEqual([`Asks, ${strings.needs}, ${strings['short.answer']}`, `Busy, ${strings.working}`, 'Rest', strings['team.all'], strings['team.new']]);
    for (const name of ['Rest', 'Busy', 'Asks']) expect(screen.getAllByText(name)).toHaveLength(1);
    expect(screen.queryByRole('region', { name: strings.needs })).toBeNull();
  });

  it('why it needs the person: how many of its tasks wait, a message, somebody new', async () => {
    await show([bot('A', { waiting: true, why: 'tasks', needs: 2, open: 5 }), bot('B', { waiting: true, why: 'limit' }), bot('C', { waiting: true, why: 'people' }), bot('D', { needs: 1 })]);
    expect(names().slice(0, 4).map((x) => x?.split(', ').at(-1))).toEqual(['2 tasks', strings['short.limit'], strings['short.people'], '1 task']);
  });

  it('the card of a figure says what it asks or is there for, never the state a second time', async () => {
    await show([bot('A', { waiting: true, why: 'answer', ask: 'npm install' }), bot('B', { running: true, role: 'Writes the notes' }), bot('C', { running: true })]);
    const link = (name: string) => within(team()).getByRole('link', { name: new RegExp(`^${name}\\s*,`) });
    expect(link('A')).toHaveAccessibleDescription(`${strings.needs}. npm install`);
    expect(link('B')).toHaveAccessibleDescription(`${strings.working}. Writes the notes`);
    expect(link('C')).toHaveAccessibleDescription(strings.working);
  });

  it('two of one name on two computers each say theirs, also when one needs the person; a name that is there once says none', async () => {
    const chief = (id: string, computer: string, over: Partial<MenuBot> = {}) => ({ ...bot('Chief', over), key: id, computer, computerName: computer });
    await show([chief('a', 'atlas'), chief('b', 'cedar', { waiting: true, why: 'answer' }), bot('Scout')]);
    expect(names().slice(0, 3)).toEqual([`Chief, ${strings.needs}, cedar`, 'Chief, atlas', 'Scout']);
    cleanup();
    // On one computer its name would tell nothing.
    await show([chief('a', 'atlas'), chief('b', 'atlas')]);
    expect(names().slice(0, 2)).toEqual(['Chief', 'Chief']);
    cleanup();
    await show([chief('a', 'atlas'), chief('b', 'cedar')], { show: 'bots' });
    expect(screen.getByText(`atlas, ${strings['bot.idle']}`)).toBeInTheDocument();
    expect(screen.getByText(`cedar, ${strings['bot.idle']}`)).toBeInTheDocument();
  });

  it('the "..." of a figure stands in its line, where the menu key looks for it, and outside of what opens the card', async () => {
    await show([bot('A')]);
    const link = within(team()).getAllByRole('link')[0]!;
    expect(link.closest('[data-line]')!.querySelector(':scope > [data-more] button')).not.toBeNull();
    expect(link.parentElement!.querySelector('button')).toBeNull();
  });

  it('with many, six, the way to all with their number, and a new one', async () => {
    await show([...many(29), bot('Late', { waiting: true, why: 'answer' })]);
    expect(names()).toHaveLength(8);
    expect(names()[0]).toBe(`Late, ${strings.needs}, ${strings['short.answer']}`);
    expect(within(team()).getByRole('link', { name: new RegExp(`^30\\s*${strings['team.all']}$`) })).toHaveAttribute('href', expect.stringContaining('/bots?view=all'));
  });

  it('when more of them need the person than stand there, the way to all says how many', async () => {
    await show(many(9).map((b) => ({ ...b, waiting: true, why: 'answer' as const })));
    expect(within(team()).getAllByRole('link')[6]).toHaveAccessibleName('9 ' + strings['team.all'] + ' , 3 need you');
  });

  it('the open Bot is marked once, on its figure, whether it rests or works', async () => {
    const rest = bot('Rest'), busy = bot('Busy', { running: true });
    for (const one of [rest, busy]) {
      await show([rest, busy], { sel: one.key });
      expect(document.querySelectorAll('[aria-current]')).toHaveLength(1);
      expect(team().querySelector('[aria-current]')).toHaveTextContent(one.name);
      cleanup();
    }
  });

  it('the open Bot has its figure among many', async () => {
    const list = [...many(9), bot('Tenth', { running: true })].map((b, i) => (i < 8 ? { ...b, waiting: true, why: 'answer' as const } : b));
    await show(list, { sel: list[9]!.key });
    expect(team().querySelector('[aria-current]')).toHaveTextContent('Tenth');
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1);
  });

  it('under the pointer the figures say a new state and its reason at once, and keep their places until it leaves', async () => {
    await show([bot('One', { running: true }), bot('Two')]);
    fireEvent.pointerEnter(team().parentElement!, { pointerType: 'mouse' });
    act(() => later([bot('One'), bot('Two', { waiting: true, why: 'answer' })]));
    expect(names().slice(0, 2)).toEqual(['One', `Two, ${strings.needs}, ${strings['short.answer']}`]);
    fireEvent.pointerLeave(team().parentElement!, { pointerType: 'mouse' });
    expect(names().slice(0, 2)).toEqual([`Two, ${strings.needs}, ${strings['short.answer']}`, 'One']);
  });

  it('the dots stay for the keyboard when a mouse crosses the figure, and a finger does not bring them', async () => {
    await show([bot('One')]);
    const tile = within(team()).getByRole('link', { name: /^One/ }), li = tile.closest('li')!;
    // The button always stands in the figure, so a press never meets a moved row; the class is what shows it.
    const shown = () => li.classList.contains(s.hot!);
    expect(within(li).getByRole('button')).toBeInTheDocument();
    fireEvent.pointerDown(tile, { pointerType: 'touch' });
    act(() => tile.focus());
    expect(shown()).toBe(false);
    act(() => tile.blur());
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => tile.focus());
    expect(shown()).toBe(true);
  });

  it('"Bots" alone is the whole list, without the figures', async () => {
    await show([bot('Rest')], { show: 'bots' });
    expect(screen.queryByRole('region', { name: strings.team })).toBeNull();
    expect(screen.getByText('Rest')).toBeInTheDocument();
  });
});

describe('a Bot has written something nobody has seen', () => {
  const bots = () => [bot('Ada'), bot('Helper', { news: 'The app answers again.', role: 'Watches the app' }), bot('Nora', { news: 'Done.', waiting: true, why: 'answer', ask: 'May I?' })];

  it('its figure says so, with the first words where nothing waits; the order stays', async () => {
    await show(bots());
    expect(within(team()).getByRole('link', { name: /^Helper.*New message/ })).toHaveTextContent('The app answers again.');
    expect(within(team()).getByRole('link', { name: /^Nora/ })).not.toHaveTextContent('Done.');
    expect(within(team()).getByRole('link', { name: /^Ada/ })).not.toHaveAccessibleName(/New message/);
    const before = names().map((x) => x?.slice(0, 3));
    act(() => later(bots().map(({ news: _, ...b }) => b)));
    expect(names().map((x) => x?.slice(0, 3))).toEqual(before);
  });

  it('the first words come and go in a place that is always there, so no row below moves', async () => {
    const places = () => within(team()).getAllByRole('link').map((x) => x.querySelectorAll('[class*="short"]').length);
    await show([bot('Ada'), bot('Helper')]);
    const before = places();
    expect(before).toEqual([1, 1, 1, 1]);
    act(() => later([bot('Ada'), bot('Helper', { news: 'Done.' })]));
    expect(within(team()).getByRole('link', { name: /^Helper/ })).toHaveTextContent('Done.');
    expect(places()).toEqual(before);
  });

  it('its row under Bots says it too, before its role', async () => {
    await show(bots(), { show: 'bots' });
    const row = screen.getByRole('link', { name: /^Helper.*New message/ });
    expect(row).toHaveTextContent('The app answers again.');
    expect(row).not.toHaveTextContent('Watches the app');
  });
});
