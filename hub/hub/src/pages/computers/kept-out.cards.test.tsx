// A computer that runs but could not be asked what runs on it: its card and its place Programs & addresses say why. Without that
// the card is an empty strip, as if nothing ran there, and the place only offers to try again.
// drawn: which sentence and which press stand there is what the page draws, and nothing else tells it
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, containersRoute, fixtureWorld, programRoutes, reply } from '@core';
import { edgeWorld } from '@core/fixtures.edge';
import { computersPage } from '@core/power';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import { PLACE, words } from './place.testing';

const LONG = { timeout: 60_000 };
vi.setConfig({ testTimeout: 100_000 });

const shell = { realms: [], realmId: 'all', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) };
const KEPT_OUT = 'Your access rules keep this Hub out of atlas.';
/** A card comes into sight at once: only then its computer is asked what runs on it. */
const allInSight = () => vi.stubGlobal('IntersectionObserver', class {
  constructor(private readonly told: IntersectionObserverCallback) {}
  observe(el: Element) { this.told([{ isIntersecting: true, target: el } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
});
const card = (name: string): HTMLElement => {
  const at = screen.getAllByRole('link', { name }).map((x) => x.closest<HTMLElement>('li[data-row-id]')).find((x) => x !== null);
  if (!at) throw new Error(`no card of ${name}`);
  return at;
};

afterEach(() => vi.unstubAllGlobals());

describe('a computer whose access rules keep this Hub out', () => {
  it('its card says so and leads to the rules, with nothing to try again', async () => {
    allInSight();
    await renderPage(page, { path: '/computers', edge: edgeWorld('six'), shell });
    await act(async () => { await computersPage.fetch(); });
    await waitFor(() => expect(card('atlas')).toHaveTextContent(KEPT_OUT), LONG);
    expect(within(card('atlas')).getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
    expect(card('atlas')).not.toHaveTextContent(words['failed.programs']);
  });

  it('its place Programs & addresses says so once, for both reads', async () => {
    await renderPage(page, { path: PLACE, edge: edgeWorld('six'), shell });
    await act(async () => { await computersPage.fetch(); });
    const place = await screen.findByRole('region', { name: words.title }, LONG);
    await waitFor(() => expect(within(place).getAllByText(KEPT_OUT, { exact: false })).toHaveLength(1), LONG);
    expect(place).not.toHaveTextContent(words['failed.programs']);
    expect(place).not.toHaveTextContent(words['failed.ports']);
  });
});

it('a card whose programs could not be read for another reason says that, with the way to read them again', async () => {
  allInSight();
  await renderPage(page, { path: '/computers', shell, rules: [reply(programRoutes.overview, () => answers.refused(500, 'SERVER_ERROR'))] });
  await waitFor(() => expect(card('atlas')).toHaveTextContent(words['failed.programs']), LONG);
  expect(within(card('atlas')).getByRole('button', { name: `${words.again}: atlas` })).toBeInTheDocument();
});

it.each([
  ['was stopped', { status: 'stopped' }],
  ['has no kit', { hoody_kit: false }],
])('a card says nothing of a failed read once its computer %s', async (_what, now) => {
  allInSight();
  let changed = false;
  const list = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => (changed && c.name === 'atlas' ? { ...c, ...now } : c)) } }));
  const { queryClient } = await renderPage(page, { path: '/computers', shell, rules: [list, reply(programRoutes.overview, () => answers.refused(500, 'SERVER_ERROR'))] });
  await waitFor(() => expect(card('atlas')).toHaveTextContent(words['failed.programs']), LONG);
  changed = true;
  // The page has a read of the list of its own beside the top bar's: both are read again.
  await act(() => queryClient.invalidateQueries());
  await waitFor(() => expect(card('atlas')).not.toHaveTextContent(words['failed.programs']), LONG);
  expect(within(card('atlas')).queryByRole('button', { name: `${words.again}: atlas` })).toBeNull();
});
