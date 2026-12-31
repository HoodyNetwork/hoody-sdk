// "Search computers" on the page Computers, cards and list: beside words it takes an id, a project's id, the name of a server (its own
// and the technical one), the short id as it is shown, and a whole pasted address.
import { afterEach, describe, expect, it } from 'vitest';
import { fixtureWorld, localSetting, routingNode } from '@core';
import { fireEvent, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import { programUrl } from './urls';
import strings from './strings.en.json';
import type { Computer } from './types';

const LIMIT = 60_000, LONG = { timeout: 20_000 };
const all = fixtureWorld.computers as unknown as readonly Computer[];
const mine = all.find((c) => c.name === 'borealis')!;
const node = routingNode(mine);
const names = (fits: (c: Computer) => boolean) => all.filter(fits).map((c) => c.name).sort();
// A name is a link in the cards and plain text in the list. The line on top of the page ("ember needs you") names one whatever is searched.
const onTop = (el: Element | null, name: string): boolean => !!el && el !== document.body && (el.textContent?.startsWith(`${name} ${strings['wall.needsOne']}`) || onTop(el.parentElement, name));
const shown = () => names((c) => screen.queryAllByText(c.name).some((el) => !onTop(el, c.name)));

afterEach(() => localSetting('hub.v3.table.present.computers-wall').set(null));

describe.each(['Cards', 'List'])('Search computers, %s', (how) => {
  it.each<[string, () => string, () => string[]]>([
    ['a computer id', () => mine.id, () => ['borealis']],
    ['the short id as it is shown', () => `${mine.id.slice(0, 4)}…${mine.id.slice(-4)}`, () => ['borealis']],
    ['a project id', () => mine.project_id!, () => names((c) => c.project_id === mine.project_id)],
    ['the technical name of a server', () => node, () => names((c) => routingNode(c) === node)],
    ['the address of its terminal', () => programUrl(mine, 'terminal'), () => ['borealis']],
    ['an id nobody has', () => 'ffffffffffffffffffffffff', () => []],
  ])('%s', async (_what, typed, found) => {
    await renderPage(page, { path: '/computers' });
    await waitFor(() => expect(shown().length).toBeGreaterThan(1), LONG);
    if (how === 'List') {
      await userEvent.click(screen.getByRole('radio', { name: 'List' }));
      await screen.findAllByRole('columnheader', {}, LONG);
    }
    expect(typed()).not.toBe('');
    fireEvent.change(screen.getByPlaceholderText(strings.search), { target: { value: typed() } });
    await waitFor(() => expect(shown()).toEqual(found()), { timeout: 10_000 });
  }, LIMIT);
});
