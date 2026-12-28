// Vitest: the Feed's Map and "Improve this Feed" ask before an address of this page without them takes what was typed; an
// untouched one goes at once.
import { afterEach, beforeEach } from 'vitest';
import { keepsWords, typed, WAIT, type Filled } from '@app/testing.kept';
import { cleanup, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const start = () => { dropDecks(); resetFixtureServer(); };
beforeEach(start);
afterEach(() => { cleanup(); start(); });

const price = typed(strings['map.value'].replace('{{question}}', 'Price'));
const changed: Filled = {
  ...price,
  fill: async (d) => {
    await userEvent.click(await within(d).findByRole('button', { name: strings['map.changeWhat'].replace('{{question}}', 'Price') }, WAIT));
    await price.fill(d);
  },
};

keepsWords(page, [
  { what: 'an answer changed on the Map', at: '/feed?sheet=map', without: '/feed', title: strings['map.title'], open: { state: 'played' }, ...changed },
  { what: 'a wish for the Feed', at: '/feed?sheet=improve', without: '/feed', title: strings['improve.title'], open: { state: 'running' }, ...typed(strings['improve.label']) },
]);
