// The Servers page's comparison names a price of Bare metal only from a market read that both rails answered clean in one
// read cycle (usePairedListings paired). During a refetch the cached answer of one rail can stand beside the new answer of
// the other: then the column has no price. Its other figures: parts/included/Compare.facts.test.tsx; the read cycle itself,
// with rails read again independently through the real queries: plans.band-cycle.live.test.tsx.
import { renderPage, screen, waitFor, within } from '@app/testing';
import { expect, it, vi } from 'vitest';
import page from './page';
import words from './parts/included/strings.en.json';
import type * as Data from './servers/data';
import { listings } from './servers/fixtures';

const fx = vi.hoisted(() => ({ paired: false }));

vi.mock('./servers/data', async (importOriginal) => {
  const actual = await importOriginal<typeof Data>();
  // One and the same answer at every render, as the real read keeps it.
  let read: { listings: typeof listings; failed: [] } | null = null;
  return {
    ...actual,
    usePairedListings: () => ({ ...actual.usePairedListings(), data: (read ??= { listings, failed: [] }), paired: fx.paired }),
  };
});

const head = async () => {
  await renderPage(page, { state: 'plans-live', path: '/billing?view=plans' });
  const table = await screen.findByRole('table', { name: /^Compare / }, { timeout: 15_000 });
  return within(table).getByRole('columnheader', { name: new RegExp(words.bare) });
};

it('a read still going (not paired) with whole cached data: Bare metal has no price there', async () => {
  fx.paired = false;
  // The head as it is read: the print on the machine's drawing ("METAL") is hidden from readers and is no word of the head.
  const said = (await head()).cloneNode(true) as HTMLElement;
  said.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
  expect(said.textContent).toBe(words.bare);
}, 60_000);

it('the same data once both rails answered clean in one cycle: the price shows', async () => {
  fx.paired = true;
  const h = await head();
  await waitFor(() => expect(h).toHaveTextContent(/\$\d/), { timeout: 10_000 });
}, 60_000);
