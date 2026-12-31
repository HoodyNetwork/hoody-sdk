// Vitest: one computer as a row of the List: its name, its project, and in the place of what runs the one press that brings a
// computer back that is off. An opened computer has the whole page: no other computer stands beside it.
// The cards are in all.tile.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { localSetting } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { cardOf } from './cards.testing';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import strings from './strings.en.json';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const REVIVE = ['menu.restart', 'menu.start', 'menu.resume'] as const;
const present = () => localSetting('hub.v3.table.present.computers-wall');
afterEach(() => present().set(null));

const openList = async () => {
  await renderPage(page, { path: '/computers' });
  await userEvent.click(await screen.findByRole('radio', { name: 'List' }, LONG));
  await screen.findByRole('table', undefined, LONG);
};

describe('computers: a row of the List', () => {
  it('has the name in a line of its own and the project in another', async () => {
    await openList();
    const row = await cardOf('atlas');
    const project = within(row).getByText('Home base');
    expect(row.querySelector('strong')).toHaveTextContent('atlas');
    expect(row.querySelector('strong')).not.toContainElement(project);
  }, LIMIT);

  it.each([['ember', 'menu.restart'], ['cedar', 'menu.start'], ['fjord', 'menu.resume'], ['atlas', null]] as const)('%s offers %s and none of the other two', async (name, own) => {
    await openList();
    const row = within(await cardOf(name));
    for (const k of REVIVE) expect(row.queryAllByRole('button', { name: `${strings[k]} ${name}` })).toHaveLength(k === own ? 1 : 0);
  }, LIMIT);
});

describe('computers: an opened computer', () => {
  it.each(['cards', 'table'])('has the whole page, also with %s chosen: no list beside it', async (form) => {
    present().set(form);
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await findOpenedPlace(LONG);
    expect(document.querySelector('[data-row-id]')).toBeNull();
  }, LIMIT);
});
