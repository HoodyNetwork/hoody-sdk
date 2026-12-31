// The lists of a computer's storage came, but not whole: nothing is being read then, so the page says what it waits for and offers to read again.
// drawn: the notice and the services only show on the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, expect, it } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { megaClosed } from '../places.fixtures';
import { storageRules } from '../storage/fixtures';
import storage from '../storage/strings.en.json';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const at = (rest: string) => `/files?a=${computerHandle(ATLAS)}&${rest}`;
const WAIT = { timeout: 15_000 };
/** A row the Hub cannot read, until `whole` is set. */
const lists = () => {
  const o = { whole: false };
  const seed = { ...megaClosed, backends: [...(megaClosed.backends ?? []), { connected: true }] } as never;
  return { o, rules: storageRules({ seed, seedOnly: ATLAS.id, meanwhile: (st) => { if (o.whole) st.backends = st.backends.filter((b) => !!b.id); } }) };
};

beforeEach(() => resetFiles());

it.each([['a new place', 'place=add'], ['a storage that is closed', `place=b%3A${'5e'.repeat(8)}`]])('%s: said as it is, and read again on a press', async (_what, rest) => {
  const { o, rules } = lists();
  await renderPage(page, { state: 'megaClosed', path: at(rest), rules });
  const again = await screen.findByRole('button', { name: 'Check again' }, WAIT);
  expect(screen.queryByText(storage['why.reading'])).toBeNull();
  expect(screen.getByText('The storage of atlas could not be read')).toBeInTheDocument();
  o.whole = true;
  await userEvent.click(again);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull(), WAIT);
}, 60_000);
