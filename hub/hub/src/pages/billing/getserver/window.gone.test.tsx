// "Get a server", opened on one certain thing: while it can be had the order opens; when it can't, the window says that
// something else stands there. A choice made in the window stays in the window.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureStore } from '@app/fixtures';
import page from '../page';
import { askHref, openHref, readAsk } from './offers.pure';
import words from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 60_000;
const FROM = { from: '/billing?view=plans' };
const at = async (path: string, state?: string) => {
  const { router } = await renderPage(page, { path, ...(state && { state }) });
  const win = await screen.findByRole('dialog', {}, WAIT);
  return { win, search: () => router.state.location.search as Record<string, string | undefined>, path: () => router.state.location.pathname };
};

describe('a link to one certain thing', () => {
  it('opens its order while it can be had', async () => {
    const { search } = await at(openHref({ kind: 'plan', plan: 'plan-plus-v2' }, FROM));
    await waitFor(() => expect(search()).toHaveProperty('checkout'), WAIT);
  }, SLOW);

  it.each([
    ['a plan', { kind: 'plan', plan: 'plan-gone' }],
    ['a machine', { kind: 'machine', id: 'gone' }],
    ['an upgrade of a server that is not there', { kind: 'up', sub: 'no-such-server', plan: 'plan-gone' }],
  ] as const)('%s that is gone: another offer stands there, and the window says so', async (_name, pick) => {
    const { win, search } = await at(openHref(pick, FROM));
    expect(await within(win).findByText(words.gone, {}, WAIT)).toBeInTheDocument();
    expect(search()).not.toHaveProperty('checkout');
  }, SLOW);

  it('its list could not be read, and is there on "Try again": the order it then opens can be closed', async () => {
    const { win, search, path } = await at(openHref({ kind: 'plan', plan: 'plan-plus-v2' }, FROM), 'plans-read-error');
    expect(await within(win).findByText(words.error, {}, WAIT)).toBeInTheDocument();
    fixtureStore.set({ state: null, latency: 'instant' });
    await userEvent.click(within(win).getByRole('button', { name: /try again/i }));
    const get = await within(win).findByRole('button', { name: words.get.replace('{{name}}', 'Plus') }, WAIT);
    expect(search()).not.toHaveProperty('checkout');
    await userEvent.click(get);
    await waitFor(() => expect(search()).toHaveProperty('checkout'), WAIT);
    await userEvent.click((await screen.findAllByRole('button', { name: /^(close|cancel)$/i }, WAIT))[0]!);
    await waitFor(() => expect(search()).not.toHaveProperty('checkout'), WAIT);
    // It stays closed: Plans stands there, and neither window comes back by itself.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    expect(path()).toBe('/plans');
    expect(search()).not.toHaveProperty('get');
    expect(search()).not.toHaveProperty('checkout');
  }, SLOW);
});

it('a plan in the address is one window: its order, also when the address says nothing more than the plan', async () => {
  const { search } = await at(askHref({ need: 'servers', from: FROM.from, sub: null, step: 'offer', pick: { kind: 'plan', plan: 'plan-plus-v2' }, city: null, months: null, days: null }));
  await waitFor(() => expect(search()).toMatchObject({ checkout: 'buy', plan: 'plan-plus-v2' }), WAIT);
  expect(await screen.findByRole('heading', { name: 'Get Plus' }, WAIT)).toBeInTheDocument();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
}, SLOW);

it('asked for one server by name, its larger plan leads: no order for a second server opens', async () => {
  const { win, search } = await at(askHref({ need: 'servers', from: FROM.from, sub: 'a1b2c3d4e5f60718293a4b01', step: 'offer', pick: null, city: null, months: null, days: null }), 'many');
  await userEvent.click(await within(win).findByRole('button', { name: /^Upgrade / }, WAIT));
  await waitFor(() => expect(search()).toMatchObject({ checkout: 'upgrade', sub: 'a1b2c3d4e5f60718293a4b01' }), WAIT);
}, SLOW);

it('a machine chosen in the window stays there: only its own button opens the order', async () => {
  const { win, search } = await at(askHref({ need: 'vm', from: FROM.from, sub: null, step: 'offer', pick: { kind: 'machine', id: 'l04' }, city: null, months: null, days: null }));
  // Its cores, RAM and storage stand beside its price, before anything is opened.
  const lead = await within(win).findByRole('region', { name: /E-2288G/ }, WAIT);
  const facts = within(lead).getAllByRole('listitem').map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim());
  expect(facts).toEqual(expect.arrayContaining(['8 cores · 64 GB RAM', '960 GB storage']));
  await userEvent.click((await within(win).findAllByRole('button', { name: new RegExp(words['other.machines']) }, WAIT))[0]!);
  await waitFor(() => expect(readAsk(search())?.step).toBe('machines'), WAIT);
  expect(search()).not.toHaveProperty('checkout');
}, SLOW);
