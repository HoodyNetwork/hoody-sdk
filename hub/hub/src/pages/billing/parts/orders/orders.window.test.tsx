// Vitest: the window of orders on Servers (?order=all, ?order=<id>), which took over "Your reservations". The old address
// opens it, on the order it named. One order shows the terms and money of its own quote, never $0 for an amount this
// reader may not see; a late one says so; a delivered one names its server and rental, ids masked. An empty list, a failed
// read and an unknown order say so. From ten orders on: search, status and sorting. Refresh keeps the list in sight.
// Orders past what is read at once come with Load more, which says how many are read, never reads twice, and goes on after
// a failed page.
import { commerce } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import page from '../../page';
import { slowReads } from '../../servers/fixtures';
import m from '../../servers/strings.en.json';
import billing from '../../strings.en.json';
import s from './strings.en.json';

const T = { timeout: 20_000 };
const LONG = 60_000;
const at = (order: string) => `/billing?view=plans&order=${order}`;
const win = (name: string = s.title) => screen.findByRole('dialog', { name: new RegExp(name) }, T);
const rows = (d: HTMLElement) => within(d).queryAllByRole('listitem');
const hold = (n: number) => m['term.hold_other'].replace('{{count}}', String(n));
const loaded = (n: number) => s.read.replace('{{n}}', String(n)).replace('{{all}}', '450');

describe('the old address of the reservations', () => {
  it('opens the window, and closing it stays on Plans', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=servers&tab=reservations' });
    const d = await win();
    await within(d).findByText('Ashburn XL', undefined, T);
    expect(router.state.location.href).toBe('/plans?order=all');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.href).toBe('/plans'), T);
  }, LONG);

  it('opens the order it named, and Back leads to all', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=servers&tab=reservations&rsel=r03' });
    const d = await win('Singapore XL');
    expect(router.state.location.href).toBe('/plans?order=r03');
    await userEvent.click(within(d).getAllByRole('button', { name: /back/i })[0]!);
    await win();
    expect(router.state.location.href).toBe('/plans?order=all');
  }, LONG);
});

describe('one order', () => {
  it('being set up: the terms and money it was paid for, nothing delivered yet, and no sentence twice', async () => {
    await renderPage(page, { state: 'many', path: at('r01') });
    const d = await win('Frankfurt XL');
    // Its own quote (10 days, $25 setup), not the offer's terms today (14 days, $29).
    expect(within(d).getByText(hold(10))).toBeInTheDocument();
    expect(within(d).queryByText(hold(14))).toBeNull();
    // The machine it was ordered as, with the speed of its network where the order says it.
    expect(within(d).getByText(/24.*256.*3\.84.* · 1\sGbit\/s$/)).toBeInTheDocument();
    for (const amount of ['$153', '$25', '$178']) expect(within(d).getByText(amount)).toBeInTheDocument();
    expect(within(d).queryByText(m['res.detail.delivered'])).toBeNull();
    expect(within(d).queryByText(m['res.waitHint'])).toBeNull();
    expect(within(d).queryByRole('button', { name: s.open })).toBeNull();
  }, LONG);

  it('late: says so and what happens to the payment', async () => {
    await renderPage(page, { state: 'many', path: at('r02') });
    const d = await win('Ashburn XL');
    expect(within(d).getByText(m['res.lateHint'])).toBeInTheDocument();
    expect(within(d).getByText(billing['mkt.preorderProtect'])).toBeInTheDocument();
  }, LONG);

  it('delivered: names its server and rental, ids masked, and keeps the promised date', async () => {
    await renderPage(page, { state: 'many', path: at('r03') });
    const d = await win('Singapore XL');
    const part = within(d).getByText(m['res.detail.delivered']).closest('section')!;
    expect(within(part).getByText(m['res.fact.server'])).toBeInTheDocument();
    expect(within(part).getByText(m['res.fact.rentalId'])).toBeInTheDocument();
    expect(within(d).queryByText('64b0c0ffee0000000000a003')).toBeNull();
    expect(within(d).getByText(/^Promised by /)).toBeInTheDocument();
    expect(within(d).getByText(m['term.hold.none'])).toBeInTheDocument();
  }, LONG);

  it('refunded: says where the payment went', async () => {
    await renderPage(page, { state: 'many', path: at('r04') });
    const d = await win('Frankfurt XL');
    expect(within(d).getByText(m['res.returnHint'])).toBeInTheDocument();
    // What was paid stays in sight, and there is no server to open.
    expect(within(d).getByText('$419')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: s.open })).toBeNull();
  }, LONG);

  it('amounts this reader may not see are said in words, never as $0', async () => {
    await renderPage(page, { state: 'many', path: at('r05') });
    const d = await win('Tokyo L');
    expect(within(d).getByText(m['res.notShown'])).toBeInTheDocument();
    expect(d.querySelector('[data-ledger-total]')).toBeNull();
    expect(within(d).queryByText(/^\$0/)).toBeNull();
  }, LONG);

  it('one that is not in the list says so, above the others', async () => {
    await renderPage(page, { state: 'many', path: at('zzz') });
    const d = await win();
    expect(await within(d).findByText(m['res.notFound'], undefined, T)).toBeInTheDocument();
    expect(rows(d)).toHaveLength(5);
  }, LONG);
});

describe('all orders', () => {
  it('being set up on top, below it the newest first; five need no search', async () => {
    await renderPage(page, { state: 'many', path: at('all') });
    const d = await win();
    await within(d).findByText('Tokyo L', undefined, T);
    expect(rows(d).map((r) => /^(Frankfurt XL|Ashburn XL|Singapore XL|Tokyo L)/.exec(r.textContent ?? '')?.[0])).toEqual(['Frankfurt XL', 'Ashburn XL', 'Singapore XL', 'Frankfurt XL', 'Tokyo L']);
    // The amount this reader does not get is said, not left out.
    expect(within(rows(d)[4]!).getByText(m['res.notShown'])).toBeInTheDocument();
    expect(within(d).queryByRole('searchbox')).toBeNull();
    expect(within(d).queryByRole('button', { name: m['filter.sort'] })).toBeNull();
  }, LONG);

  it('none yet: says so and leads to the servers', async () => {
    const { router } = await renderPage(page, { path: at('all'), state: 'servers-res-empty' });
    const d = await win();
    await within(d).findByText(m['res.empty.body'], undefined, T);
    await userEvent.click(within(d).getByRole('button', { name: m['res.empty.action'] }));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('order'), T);
  }, LONG);

  it('a failed read says so with Try again, never that there are none', async () => {
    await renderPage(page, { path: at('all'), state: 'servers-res-error' });
    const d = await win();
    expect(await within(d).findByText(m['res.error'], undefined, T)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: s.again })).toBeEnabled();
    expect(within(d).queryByText(m['res.empty.body'])).toBeNull();
  }, LONG);

  it('Refresh reads again and keeps the list in sight', async () => {
    await renderPage(page, { state: 'many', path: at('all') });
    const d = await win();
    await within(d).findByText('Tokyo L', undefined, T);
    await userEvent.click(within(d).getByRole('button', { name: s.refresh }));
    expect(rows(d)).toHaveLength(5);
    await waitFor(() => expect(within(d).getByRole('button', { name: s.refresh })).not.toHaveAttribute('data-pending'), T);
    expect(rows(d)).toHaveLength(5);
  }, LONG);
});

describe('many orders', () => {
  // Core reads RES.maxAuto pages of 200 at once; one page here, so 450 orders need Load more.
  const auto = commerce.RES.maxAuto;
  afterEach(() => {
    commerce.RES.maxAuto = auto;
  });
  const more = (d: HTMLElement) => within(d).getByRole('button', { name: s.more });

  it('search, status and sorting find among them', async () => {
    commerce.RES.maxAuto = 1;
    await renderPage(page, { path: at('all'), state: 'servers-res-many' });
    const d = await win();
    await within(d).findByText(loaded(200), undefined, T);
    await userEvent.click(within(d).getByRole('searchbox'));
    await userEvent.paste('Server 19');
    await waitFor(() => expect(rows(d)).toHaveLength(12), T); // every word anywhere, as in every list: 19, 119 and 190 to 199
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(m['res.filter.state']) }));
    await userEvent.click(await screen.findByRole('option', { name: m['res.state.fulfilled'] }, T));
    await waitFor(() => expect(rows(d)).toHaveLength(5), T); // every third is delivered: 19, 190, 193, 196, 199
    await userEvent.click(within(d).getByRole('button', { name: m['filter.sort'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${m['col.res.name']}`) }, T));
    await waitFor(() => expect(rows(d)[0]!.textContent).toMatch(/^Server 19(?!\d)/), T);
  }, LONG);

  it('a search that finds none keeps Load more: the match may not be read yet', async () => {
    commerce.RES.maxAuto = 1;
    await renderPage(page, { path: at('all'), state: 'servers-res-many' });
    const d = await win();
    await within(d).findByText(loaded(200), undefined, T);
    await userEvent.click(within(d).getByRole('searchbox'));
    await userEvent.paste('Server 300');
    expect(await within(d).findByText(m['res.noMatch'], undefined, T)).toBeInTheDocument();
    await userEvent.click(more(d));
    await waitFor(() => expect(rows(d)).toHaveLength(1), T);
    expect(within(d).getByText(loaded(400))).toBeInTheDocument();
    await userEvent.click(more(d));
    await waitFor(() => expect(within(d).queryByRole('button', { name: s.more })).toBeNull(), T);
  }, LONG);

  it('while the next page is on its way a second press reads nothing more', async () => {
    commerce.RES.maxAuto = 1;
    slowReads.length = 0;
    // With a computer: for who has none the page reads the setup state too, and that reads the orders once more.
    await renderPage(page, { path: at('all'), state: 'servers-res-more-slow', shell: { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'atlas' }] } });
    const d = await win();
    await within(d).findByText(loaded(200), undefined, T);
    await userEvent.click(more(d));
    await waitFor(() => expect(more(d)).toHaveAttribute('data-pending'), T);
    await userEvent.click(more(d));
    await within(d).findByText(loaded(400), undefined, T);
    expect(slowReads).toEqual([0, 200]);
  }, LONG);

  it('a failed page is said, the orders read stay, and Load more goes on from there', async () => {
    commerce.RES.maxAuto = 1;
    await renderPage(page, { path: at('all'), state: 'servers-res-more-fail' });
    const d = await win();
    await within(d).findByText(loaded(200), undefined, T);
    await userEvent.click(more(d));
    expect(await within(d).findByText(m['res.moreFailed'], undefined, T)).toBeInTheDocument();
    expect(within(d).getByText(loaded(200))).toBeInTheDocument();
    await userEvent.click(more(d));
    await within(d).findByText(loaded(400), undefined, T);
    expect(within(d).queryByText(m['res.moreFailed'])).toBeNull();
  }, LONG);
});
