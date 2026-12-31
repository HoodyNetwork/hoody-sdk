// Vitest: Your domains, Find a domain and Prices.
// The column cases give the table its width (no layout here) and read the drawn colgroup.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { aliasRoutes, reply, type FixtureAnswer } from '@core';
import { tagMetrics, textWidth } from '@kit';
import { resetFixtureServer } from './fixtures';
import { longestOrder } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  document.getElementById('hub-main')?.remove();
  resetFixtureServer();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const lost: FixtureAnswer = { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } };
const DOMAIN = {
  id: '665f1c2ab3d4e5f6a7b8c9d0', name: 'old-name.com', tld: 'com', status: 'deleted', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', expires_at: '2026-06-01T00:00:00.000Z',
  transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null },
  dns: { zone_version: 7, etag: 'zone:v7', publish_status: 'published', published_at: null }, point: null, mail: null,
};
const tld = (t: string, o: Record<string, unknown> = {}) => ({
  tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1000, renew_cents: 1000, post_expiry_renew_cents: 1000, restore_cents: 9999,
  first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, ...o,
});
const quote = (o: Record<string, unknown>) =>
  reply(routes.quote, () => ok({
    name: 'ada-labs.dev', action: 'register', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: '2027-12-09T00:00:00.000Z',
    grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term', ...o,
  }));

const rowOf = (el: HTMLElement) => el.closest('tr, [role="row"]') as HTMLElement;
const dataRows = () => [...document.querySelectorAll('tbody tr')].filter((r) => r.querySelector('td'));

/** Find a domain: type the names and check them. */
async function check(names: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }), names);
  await user.click(screen.getByRole('button', { name: strings['find.check'] }));
  return user;
}

// The table's width (no layout under test): every observed box reports it.
let measured = 0;
const atWidth = (width: number) =>
  class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() {
      measured += 1;
      this.cb([{ contentRect: { width } }]);
    }
    unobserve() {}
    disconnect() {}
  };
const atContainer = (width: number) => {
  vi.stubGlobal('ResizeObserver', atWidth(width));
  document.getElementById('hub-main')?.remove();
  const box = document.createElement('div');
  box.id = 'hub-main';
  Object.defineProperty(box, 'clientWidth', { configurable: true, value: width });
  document.body.appendChild(box);
};
/** The drawn table: each column's header and px width, in order. */
function columns() {
  const grid = document.querySelector('table');
  if (!grid) throw new Error('no table');
  const heads = [...grid.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '');
  const widths = [...grid.querySelectorAll('colgroup col')].map((c) => Number.parseFloat((c as HTMLElement).style.width));
  const width = (name: string) => widths[heads.findIndex((h) => h.startsWith(name))] ?? Number.NaN;
  return { heads, widths, width };
}
const settled = async () => {
  await waitFor(() => expect(measured).toBeGreaterThan(0));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  await waitFor(() => expect(columns().widths.length).toBeGreaterThan(0));
  await waitFor(() => expect(columns().widths.every((w) => Number.isFinite(w))).toBe(true));
  return columns();
};

describe('Your domains', () => {
  it('an ended row shows its ended state and no auto-renew or missing-data placeholder', async () => {
    await renderPage(page, { path: '/domains?show=all&status=failed' });
    const quill = rowOf(await screen.findByText('quill-press.net'));
    expect(within(quill).getByText(strings['status.failed'])).toBeTruthy();
    expect(within(quill).queryByText(strings.notYet)).toBeNull();
    expect(quill.textContent).not.toContain(strings['portfolio.autoOff']);
    expect(within(quill).queryByText(/Auto-renews/)).toBeNull();
    cleanup();
    await renderPage(page, { path: '/domains?show=all&status=transferred_out' });
    const harbor = rowOf(await screen.findByText('harbor-sail.com'));
    expect(within(harbor).getByText(strings['status.transferred_out'])).toBeTruthy();
    expect(harbor.textContent).not.toContain(strings['portfolio.autoOff']);
    expect(within(harbor).queryByText(/Auto-renews/)).toBeNull();
  });

  it('ended rows sort last by auto-renew', async () => {
    await renderPage(page, { path: '/domains?show=all&sort=autoRenew' });
    await screen.findByText('borealis.dev');
    const first = dataRows().slice(0, 3).map((r) => r.textContent ?? '').join(' ');
    expect(first).not.toMatch(/harbor-sail|quill-press/);
  });

  it('with only ended domains, Current says so with no second Find a domain', async () => {
    // No free and no short address either: with one of those the list is not empty.
    await renderPage(page, { state: 'empty', rules: [reply(routes.domains, () => ok({ items: [DOMAIN], next_cursor: null }))] });
    expect(await screen.findByText(strings['empty.currentTitle'])).toBeTruthy();
    expect(screen.queryByText(strings['adr.empty'])).toBeNull();
  });

  it('while the short addresses are still read, a list without a current domain never says there is nothing', async () => {
    const never = new Promise<FixtureAnswer>(() => {});
    let asked = 0;
    await renderPage(page, { state: 'empty', rules: [reply(aliasRoutes.list, () => { asked += 1; return never; })] });
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(screen.queryByText(strings['adr.empty'])).toBeNull();
    expect(screen.queryByText(strings['empty.currentTitle'])).toBeNull();
  });

  it('a registering domain shows Registering with no premature expiry or auto-renew', async () => {
    await renderPage(page);
    const atlas = rowOf(await screen.findByText('atlas-notes.org'));
    expect(within(atlas).getByText(strings['status.pending'])).toBeTruthy();
    expect(within(atlas).queryByText(/Auto-renews/)).toBeNull();
    expect(within(atlas).queryByText(/Expires/)).toBeNull();
  });

  it('an access key sees where domains open, with no list of addresses', async () => {
    await renderPage(page, { state: 'accessKey' });
    expect(await screen.findByText(strings['token.title'])).toBeTruthy();
    expect(screen.queryByRole('table', { name: strings['adr.all'] })).toBeNull();
  });

  it('a new account sees the empty state alone: no Current | All switch and no search', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['adr.empty'])).toBeTruthy();
    expect(document.body.textContent).not.toContain(strings['show.current']);
    expect(document.querySelector('[data-hub-search]')).toBeNull();
  });

  it('under Current the State menu offers current states only; under All the ended ones too', async () => {
    const user = userEvent.setup();
    // The filters stand in one window behind the Filters button; its State kind holds the choices.
    const openStates = async () => {
      await waitFor(() => expect(document.querySelector('[data-filters-trigger]')).not.toBeNull());
      await user.click(document.querySelector<HTMLElement>('[data-filters-trigger]')!);
      const box = await screen.findByRole('dialog', { name: 'Filters' });
      await user.click(await within(box).findByRole('tab', { name: new RegExp(`^${strings['filter.status']}`) }));
      return within(box).findByRole('listbox', { name: strings['filter.status'] });
    };
    await renderPage(page);
    await screen.findByText('ada.dev');
    let states = await openStates();
    expect(within(states).getByRole('option', { name: strings['status.active'] })).toBeTruthy();
    expect(within(states).queryByRole('option', { name: strings['status.deleted'] })).toBeNull();
    cleanup();
    await renderPage(page, { path: '/domains?show=all' });
    await screen.findByText('ada.dev');
    states = await openStates();
    expect(within(states).getByRole('option', { name: strings['status.deleted'] })).toBeTruthy();
  });

  it('the list draws no head band under the page head that names it', async () => {
    await renderPage(page);
    const region = await screen.findByRole('region', { name: strings['adr.all'] });
    const h = within(region).getByRole('heading', { name: strings['adr.all'] });
    expect(h.closest('div')?.className).toContain('titleHidden');
  });

  it('at the domain limit, the band links to a new support ticket', async () => {
    const limits = reply(routes.limits, () => ok({
      registrations_day: { used: 0, max: 5 }, domains_held: { used: 50, max: 50 }, contacts: { used: 3, max: 20 }, years_per_order: { max: 3 },
      dns_writes_enabled: true, point_enabled: true, purchase_enabled: true,
    }));
    await renderPage(page, { rules: [limits] });
    await screen.findByText(strings['list.atLimit'].replace('{{max}}', '50'));
    expect(screen.getByRole('link', { name: strings.contactSupport }).getAttribute('href')).toContain('/support?new=1');
  });

  it('the search box says what it searches', async () => {
    await renderPage(page);
    expect(await screen.findByPlaceholderText(strings['adr.search'])).toBeTruthy();
  });

  it('a restricted domain shows its dispute label whole in the list row', async () => {
    atContainer(1440);
    const restricted = { ...DOMAIN, status: 'active', holds: [{ kind: 'payment_dispute', since: '2026-12-01T00:00:00.000Z' }] };
    await renderPage(page, { rules: [reply(routes.domains, () => ok({ items: [restricted], next_cursor: null }))] });
    const row = rowOf(await screen.findByText('old-name.com'));
    expect(within(row).getByText(strings['portfolio.problem'])).toBeTruthy();
  });

  it('a wide row says when the domain renews; a narrow one keeps what stands behind it and its state', async () => {
    atContainer(1440);
    await renderPage(page);
    expect(within(rowOf(await screen.findByText('ada.dev'))).getByText(/Auto-renews/)).toBeTruthy();
    cleanup();
    atContainer(680);
    await renderPage(page);
    const ada = rowOf(await screen.findByText('ada.dev'));
    expect(ada.textContent).toContain('atlas');
    expect(within(ada).getByText(strings['adr.online'])).toBeTruthy();
  });
});

describe('list rows on a phone', () => {
  /** The line-2 fields of the list rows and card bodies: label and value, and whether the field wraps. */
  const fields = () => [...document.querySelectorAll('[class*="listMeta"] > *, [class*="cardBody"] > *')].map((e) => ({ text: e.textContent ?? '', wraps: e.hasAttribute('data-meta-wraps') }));

  it('on a phone, the state and what stands behind an address wrap onto line 2 without colliding with the name', async () => {
    atContainer(390);
    await renderPage(page);
    await screen.findByText('ada.dev');
    await waitFor(() => expect(fields().some((f) => f.text.includes('atlas'))).toBe(true));
    expect(fields().filter((f) => f.text.includes('atlas')).every((f) => f.wraps)).toBe(true);
    expect(fields().some((f) => f.text.includes(strings['portfolio.email']) && f.wraps)).toBe(true);
  });

  it('cut labels: on a phone, Then yearly is a wrapping field (its label stays whole) and a reason never sits under "First year"', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(390));
    await renderPage(page, { path: '/domains/new' });
    await check('ada-labs.shop taken-name.com');
    await screen.findByText(strings['check.why.taken']);
    const then = fields().filter((f) => f.text.startsWith(strings['price.thenLabel']));
    expect(then.length).toBeGreaterThan(0);
    expect(then.every((f) => f.wraps)).toBe(true);
    expect(fields().some((f) => f.text.startsWith(strings['col.firstYear']) && f.text.includes(strings['check.why.taken']))).toBe(false);
  });

  it('cut labels: Prices list rows label the late price "After expiry", in a wrapping field', async () => {
    atContainer(390);
    await renderPage(page, { path: '/domains/tlds' });
    await screen.findByText('.app');
    await waitFor(() => expect(fields().some((f) => f.text.includes(strings['price.lateLabel']))).toBe(true));
    expect(fields().filter((f) => f.text.includes(strings['price.lateLabel'])).every((f) => f.wraps)).toBe(true);
  });

  it('Prices rows show the term on a phone, and no fee that the ending does not have', async () => {
    atContainer(390);
    await renderPage(page, { path: '/domains/tlds' });
    const com = rowOf(await screen.findByText('.com'));
    await waitFor(() => expect(fields().length).toBeGreaterThan(0));
    const f = fields();
    // The sample's endings have no restore fee: nothing is said of one (dns-ttl.test.tsx has an ending with a fee).
    expect(f.some((x) => x.text.includes(strings['price.notOffered']))).toBe(false);
    // The term is what one order takes here: .com allows ten years, this account orders at most three at once.
    expect(await within(com).findByText(strings['price.years'].replace('{{min}}', '1').replace('{{max}}', '3'))).toBeTruthy();
    expect(within(com).queryByText(strings['price.years'].replace('{{min}}', '1').replace('{{max}}', '10'))).toBeNull();
  });
});

describe('the longest term of an order', () => {
  it.each([
    ['the account\'s limit under the ending\'s', { minYears: 1, maxYears: 10 }, 3, 3],
    ['the ending\'s own longest under the limit', { minYears: 1, maxYears: 2 }, 3, 2],
    ['the limit not read: the ending\'s own', { minYears: 1, maxYears: 10 }, undefined, 10],
    ['a limit of zero is no limit to show', { minYears: 1, maxYears: 10 }, 0, 10],
    ['never under the ending\'s shortest', { minYears: 5, maxYears: 10 }, 3, 5],
    ['the catalogue does not say', { minYears: 1, maxYears: null }, 3, null],
  ] as const)('%s', (_, row, perOrder, want) => {
    expect(longestOrder(row, perOrder)).toBe(want);
  });
});

describe('Find a domain', () => {
  it('each answer card shows its status pill cleanly in its header', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(1440));
    await renderPage(page, { path: '/domains/new' });
    await check('ada-labs.shop slow-name.org ada.unknownending');
    await screen.findByText('slow-name.org');
    expect(screen.getByText(strings['check.status.available'])).toBeTruthy();
    expect(screen.getByText(strings['check.status.temporarily_unavailable'])).toBeTruthy();
    expect(screen.getByText(strings['check.status.unsupported_tld'])).toBeTruthy();
  });

  it('a check that failed shows its band alone: no table and no note', async () => {
    await renderPage(page, { state: 'checkDown', path: '/domains/new' });
    await check('ada-labs.shop');
    expect(await screen.findByRole('button', { name: strings.tryAgain })).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(strings['find.recheck'])).toBeNull();
  });

  it('a name without a price says why in its row and has no Buy', async () => {
    await renderPage(page, { path: '/domains/new' });
    await check('ada-labs.shop taken-name.com');
    const taken = rowOf(await screen.findByText('taken-name.com'));
    expect(within(taken).getByText(strings['check.why.taken'])).toBeTruthy();
    expect(within(rowOf(screen.getByText('ada-labs.shop'))).getByRole('button', { name: strings['buy.ctaNoPrice'] })).toBeTruthy();
    for (const name of [strings['buy.ctaNoPrice'], strings['find.seePrice']]) expect(within(taken).queryByRole('button', { name })).toBeNull();
  });

  it('the results have no second search box', async () => {
    await renderPage(page, { path: '/domains/new' });
    await check('ada-labs.shop taken-name.com');
    await screen.findByText('taken-name.com');
    expect(document.querySelector('[data-hub-search]')).toBeNull();
  });

  it('a failed read of the terms says so in the quote, with Try again', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.shop', rules: [reply(routes.limits, () => lost)] });
    // Not said whether buying is on: the checkout, its price waiting on the terms.
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-labs.shop' });
    expect(await within(dialog).findByText(strings['quote.failed'])).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: strings.tryAgain })).toBeTruthy();
    expect(within(dialog).queryByText(strings['quote.reading'])).toBeNull();
  });

  it('says nothing about HTTPS, also for an ending that needs it', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.dev', rules: [quote({ https_only: true })] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-labs.dev' });
    await within(dialog).findByText('You pay now');
    expect(within(dialog).queryByText(/HTTPS/)).toBeNull();
  });

  it('a wallet answer the page does not know reads "Unknown", never a missing row', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-labs.dev', rules: [quote({ wallet_coverage: 'covers_later' })] });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-labs.dev' });
    await within(dialog).findByText('You pay now');
    expect(within(dialog).getByText(strings['quote.wallet'])).toBeTruthy();
    expect(within(dialog).getByText(strings['renew.coverage.other'])).toBeTruthy();
  });

  it('the read-only quote closes with Close, not Cancel', async () => {
    // Buying switched off: the price only.
    await renderPage(page, { state: 'salesOff', path: '/domains/new?quote=ada-labs.shop' });
    const dialog = await screen.findByRole('dialog', { name: 'ada-labs.shop' });
    await within(dialog).findByText(strings['quote.dueNow']);
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(within(dialog).getAllByRole('button').some((b) => b.textContent?.trim() === strings.close)).toBe(true);
  });
});

describe('Prices', () => {
  it('at 1100 px Ending has room for the lowest-price tag, and both everyday prices stand beside it', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(1100));
    await renderPage(page, { path: '/domains/tlds' });
    await screen.findByText('.com');
    const c = await settled();
    // The whole "Lowest first year" tag fits (a grouped table's first cell also holds the group indent).
    const tag = textWidth([strings['price.lowest']], { ...tagMetrics(), pad: (tagMetrics().pad ?? 0) + 24 });
    expect(c.width(strings['col.ending'])).toBeGreaterThanOrEqual(tag + 24);
    for (const head of ['col.firstYear', 'col.thenYear'] as const) expect(c.heads.some((h) => h.startsWith(strings[head]))).toBe(true);
    // The fees of being late wait behind the view menu.
    expect(c.heads.some((h) => h.startsWith(strings['col.restore']))).toBe(false);
  });

  it('the price list stands under the field, so a name is checked right here', async () => {
    await renderPage(page, { path: '/domains/tlds' });
    await screen.findByText('.com');
    await check('ada-labs.shop taken-name.com');
    expect(await screen.findByText(strings['check.why.taken'])).toBeTruthy();
  });

  it('a saved address of the price list still sorts it; the HTTPS filter it may hold leaves nothing out', async () => {
    const rules = [reply(routes.tlds, () => ok({ items: [tld('aa', { register_cents: 2000 }), tld('bb', { register_cents: 500 }), tld('cc', { register_cents: 900, https_only: true })] }))];
    await renderPage(page, { path: '/domains/tlds?sort=first&https=no', rules });
    await screen.findByText('.aa');
    await waitFor(() => expect(dataRows().map((r) => r.getAttribute('data-row-id'))).toEqual(['bb', 'cc', 'aa']));
  });

  it('the order asked for the price list is not the order of the names found there', async () => {
    const order = async (path: string) => {
      await renderPage(page, { path });
      await check('ada-labs.shop slow-name.org');
      const [a, b] = [await screen.findByText('ada-labs.shop'), await screen.findByText('slow-name.org')];
      const first = !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      cleanup();
      return first;
    };
    const plain = await order('/domains/tlds');
    expect(await order('/domains/tlds?sort=name')).toBe(plain);
    expect(await order('/domains/tlds?sort=-name')).toBe(plain);
  });

  it('an empty catalogue says so in the page\'s words', async () => {
    await renderPage(page, { path: '/domains/tlds', rules: [reply(routes.tlds, () => ok({ items: [] }))] });
    expect(await screen.findByText(strings['prices.empty.title'])).toBeTruthy();
  });

  it('an unknown term says Not available yet; a single term reads as one length', async () => {
    const rules = [reply(routes.tlds, () => ok({ items: [tld('com'), tld('zz', { min_years: null, max_years: null }), tld('dev', { https_only: true, min_years: 2, max_years: 2 })] }))];
    // A narrow row says the term; a wide table keeps it for its view menu.
    atContainer(390);
    await renderPage(page, { path: '/domains/tlds', rules });
    const zz = rowOf(await screen.findByText('.zz'));
    expect(within(zz).getByText(strings.notYet)).toBeTruthy();
    const dev = rowOf(screen.getByText('.dev'));
    expect(within(dev).getByText(strings['quote.years_other'].replace('{{count}}', '2'))).toBeTruthy();
  });

  it('an ending with no price sorts last', async () => {
    const rules = [reply(routes.tlds, () => ok({ items: [tld('aa', { register_cents: null }), tld('bb', { register_cents: 2000 }), tld('cc', { register_cents: 500 })] }))];
    await renderPage(page, { path: '/domains/tlds?sort=first', rules });
    await screen.findByText('.aa');
    expect(dataRows().map((r) => r.querySelector('td, th')?.textContent?.trim() ?? r.textContent ?? '').map((s) => s.slice(0, 3))).toEqual(['.cc', '.bb', '.aa']);
  });
});
