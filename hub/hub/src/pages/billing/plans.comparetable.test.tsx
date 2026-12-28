// Compare plans: the one table of the Plans view, between the Bare metal band and the lower sections. Columns: each
// plan on sale, then Bare metal; Free is not a column (its card says what it has). Every price and limit is the page's
// own read (the catalogue, one whole market read): a catalogue whose prices differ from the website's shows its own,
// and none of the website's; only the three public terms of a rented server are named in the code (plans-bare-limits.test.tsx). What no
// read gives says "Not listed" in words; a dash is what a plan does not have. Each plan's name, price and button lead its
// column: the button is the card's own, so the table has no second way to buy.
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comparison } from './logic';
import page from './page';
import { compareMinWidth, compareTable, sharedSpan } from './plans-compare-logic';
import { bareFacts } from './plans-next';
import type * as Market from './servers/data';
import { listings as fixtureListings } from './servers/fixtures';
import { money } from './servers/logic';
import strings from './strings.en.json';
import type * as Kit from '@kit';

const fx = vi.hoisted(() => ({ plans: [] as unknown[], pending: false, error: false, paired: true, narrow: false, refetch: 0 }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlans: () => ({
    data: fx.pending || fx.error ? undefined : fx.plans,
    isPending: fx.pending,
    isError: fx.error,
    error: fx.error ? new Error('read failed') : null,
    refetch: () => {
      fx.refetch += 1;
    },
  }),
}));
// The market's machines at prices that are not the website's "from $30".
const listings = fixtureListings.map((l) => ({ ...l, terms: l.terms.map((x) => ({ ...x, priceCents: x.priceCents === null ? null : x.priceCents + 1137 })) }));
vi.mock('./servers/data', async (importOriginal) => {
  const actual = await importOriginal<typeof Market>();
  return { ...actual, usePairedListings: () => ({ ...actual.usePairedListings(), data: { listings, failed: [] }, paired: fx.paired }) };
});
vi.mock('@kit', async (importOriginal) => {
  const kit = await importOriginal<typeof Kit>();
  return { ...kit, useContainerNarrow: (px: number, ref?: Parameters<typeof kit.useContainerNarrow>[1]) => (fx.narrow ? true : kit.useContainerNarrow(px, ref)) };
});

const res = { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 7, snapshots_per_computer: 9, ai_multiplier: 4 };
const plan = (id: string, title: string, sort: number, cents: number, over: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => ({
  id: `${id}-v1`, family_id: id, price_cents_per_month: cents, hold_days: 7, ai_tier: 'plus', sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
  text: { title, type_label: 'Shared server' },
  ...over, resources: { ...res, ...r },
});

/** An AI allowance in the words the checkout uses for it. */
const allowance = (n: number) => strings['plans.aiMultStandard'].replace('{{n}}', String(n));

const WEBSITE_PRICE = /\$(?:10|25|30)(?![\d.,])/;
const section = () => screen.findByRole('region', { name: strings['plans.cmp.title'] }, { timeout: 15_000 });
const table = async () => within(await section()).findByRole('table', {}, { timeout: 15_000 });
/** A cell as read: its text, or for the no-value dash the name it carries ("Not listed", "Not included"). */
const said = (c: Element) => ((c.textContent ?? '').trim() === '' && c.querySelector('[role="img"]') ? (c.querySelector('[role="img"]')?.getAttribute('aria-label') ?? '') : (c.textContent ?? ''));
/** The table as read: one array per row, the row's label first; a cell that stands for several columns once for each. */
const grid = (tb: HTMLElement) => [...tb.querySelectorAll('tbody tr[data-row-id]')].map((tr) => [...tr.querySelectorAll<HTMLTableCellElement>('th, td')].flatMap((c) => Array.from({ length: c.colSpan }, () => said(c))));
const row = (tb: HTMLElement, label: string) => grid(tb).find((r) => r[0] === label) ?? [];
/** The columns' names, and what the head of one says and holds (its name, price, billing lines and button). */
const heads = (tb: HTMLElement) => [...tb.querySelectorAll('thead th')].map((h) => h.getAttribute('abbr') ?? '');
const head = (tb: HTMLElement, name: string) => tb.querySelector<HTMLElement>(`thead th[abbr="${name}"]`)!;

beforeEach(() => {
  fx.plans = [plan('fam-a', 'Alpha', 1, 1300, { ai_tier: 'free', max_bot_urls: 0 }, { ai_multiplier: 1, snapshots_per_computer: undefined }), plan('fam-b', 'Beta', 2, 3750, {}, { cpu_cores: 8 })];
  fx.pending = false;
  fx.error = false;
  fx.paired = true;
  fx.narrow = false;
  fx.refetch = 0;
});

describe('the Compare plans table', () => {
  it('is the one table of the Plans view, after the Bare metal card and the included tiles', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    // The plan cards hold no table: their facts are spec strips and lines.
    expect(document.querySelector('[data-section="plans"] table, [data-section="plans"] [role="table"]')).toBeNull();
    const band = screen.getByRole('group', { name: strings['plans.bareMetal'] });
    const inc = document.getElementById('plans-included') as HTMLElement;
    expect(band.compareDocumentPosition(tb) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inc.compareDocumentPosition(tb) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('columns: each plan on sale in the catalogue order, then Bare metal, no Free column; rows in the fixed order under four headings', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(heads(tb)).toEqual([strings['plans.cmp.what'], 'Alpha', 'Beta', strings['plans.bareMetal']]);
    // Headings and rows as they stand, top to bottom: nothing else, and no price row (the heads hold it).
    expect([...tb.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('th, td')?.textContent)).toEqual([
      strings['plans.cmp.group.hardware'],
      strings['buy.resComputers'],
      strings['plans.hardware'],
      strings['plans.cmp.cores'],
      strings['buy.resRam'],
      strings['buy.resDisk'],
      strings['buy.resNetwork'],
      strings['buy.resSnapshots'],
      strings['plans.cmp.vms'],
      strings['plans.regions'],
      strings['plans.cmp.group.ai'],
      strings['plans.includedAi'],
      strings['buy.resBotUrls'],
      strings['plans.cmp.group.email'],
      strings['plans.email'],
      strings['buy.resAliases'],
      strings['plans.cmp.group.account'],
      strings['plans.cmp.realms'],
    ]);
    expect(within(tb).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      strings['plans.cmp.group.hardware'], strings['plans.cmp.group.ai'], strings['plans.cmp.group.email'], strings['plans.cmp.group.account'],
    ]);
  });

  it('no price is hard-coded: the catalogue and the market read give them, and none of the website prices shows', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const from = bareFacts({ listings, failed: [] });
    expect(from).not.toBeNull();
    const bare = `From ${money((from as NonNullable<typeof from>).fromCents)} / month`;
    expect(bare).not.toMatch(WEBSITE_PRICE);
    // One precision for the heads: Beta has cents, so Alpha keeps its ".00". Each head holds exactly one price.
    for (const [name, price] of [['Alpha', '$13.00 / month'], ['Beta', '$37.50 / month'], [strings['plans.bareMetal'], bare]] as const) {
      expect(within(head(tb, name)).getByText(price)).toBeInTheDocument();
      expect(head(tb, name).textContent?.match(/\$/g)).toHaveLength(1);
    }
    expect(tb.querySelector('tbody')?.textContent).not.toContain('$');
    expect(tb.textContent).not.toMatch(WEBSITE_PRICE);
  });

  it('a market read that is not one whole read: the Bare metal column shows no number', async () => {
    fx.paired = false;
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const no = strings['plans.notListed'];
    expect(within(head(tb, strings['plans.bareMetal'])).getByText(no)).toBeInTheDocument();
    expect(head(tb, strings['plans.bareMetal']).textContent).not.toMatch(/\d/);
    expect(row(tb, strings['plans.cmp.cores']).at(-1)).toBe(no);
    expect(row(tb, strings['buy.resRam']).at(-1)).toBe(no);
    expect(row(tb, strings['buy.resDisk']).at(-1)).toBe(no);
    expect(row(tb, strings['buy.resNetwork']).at(-1)).toBe(no);
    expect(tb.textContent).not.toMatch(WEBSITE_PRICE);
  });

  it("Bare metal's network: the port speeds of the machines the same read rents for 30 days, in the plans' unit", async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const net = bareFacts({ listings, failed: [] })?.netMbps;
    expect(net).toBeTruthy();
    const [a, b] = net as readonly [number, number];
    // Written as every other number: "1,000", never "1000".
    const n = (x: number) => x.toLocaleString('en-US');
    expect(row(tb, strings['buy.resNetwork']).at(-1)).toBe(a === b ? `From ${n(a)} Mbps` : `${n(a)}–${n(b)} Mbps`);
  });

  it('Free is not compared: no Free column, no "$0", and the Free strip above still shows Free', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(heads(tb)).not.toContain(strings['plans.free']);
    expect(tb.textContent).not.toContain('$0');
    expect(tb.textContent).not.toContain(strings['plans.regionsNone']);
    const plansSec = document.querySelector<HTMLElement>('[data-section="plans"]')!;
    expect(within(plansSec).getByText(strings['story.free'].replace('{{price}}', '$0'))).toBeInTheDocument();
  });

  it('a dash is only what a plan does not have, named for a screen reader; what is not known says so in words', async () => {
    fx.paired = false;
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const cells = [...tb.querySelectorAll('tbody tr[data-row-id] td')];
    const dashes = cells.filter((c) => (c.textContent ?? '').trim() === '');
    expect(dashes.length).toBeGreaterThan(0);
    for (const d of dashes) expect(within(d as HTMLElement).getByRole('img').getAttribute('aria-label')).toBe(strings['plans.notIncluded']);
    const unknown = cells.filter((c) => (c.textContent ?? '').trim() === strings['plans.notListed']);
    expect(unknown.length).toBeGreaterThan(0);
    for (const c of unknown) expect(c.querySelector('[role="img"]')).toBeNull();
    // Nothing on the table names a value it does not know with a bare mark, and no dash is typed into the text.
    expect(cells.some((c) => /Not included|^\s*[—–-]\s*$/.test(c.textContent ?? ''))).toBe(false);
  });

  it('a plan column: the catalogue values; 0 is Not included, a field left out is Not listed; the website rows in words', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(row(tb, strings['plans.cmp.cores']).slice(1, 3)).toEqual(['2\u00a0vCPU', '8\u00a0vCPU']);
    expect(row(tb, strings['buy.resComputers']).slice(1, 3)).toEqual(['7', '7']);
    expect(row(tb, strings['buy.resBotUrls']).slice(1, 3)).toEqual([strings['plans.notIncluded'], '3']);
    expect(row(tb, strings['buy.resSnapshots']).slice(1, 3)).toEqual([strings['plans.notListed'], '9']);
    expect(row(tb, strings['plans.includedAi']).slice(1)).toEqual([allowance(1), allowance(4), strings['plans.cmp.included']]);
    expect(row(tb, strings['plans.hardware']).slice(1)).toEqual([strings['plans.cmp.shared'], strings['plans.cmp.shared'], strings['plans.cmp.dedicated']]);
    expect(row(tb, strings['plans.cmp.vms']).slice(1)).toEqual([strings['plans.notIncluded'], strings['plans.notIncluded'], strings['plans.cmp.vmsBare']]);
    // Realms per account: each paid plan 50, Bare metal 1,000 (core's one table), written as every other number.
    expect(row(tb, strings['plans.cmp.realms']).slice(1)).toEqual(['50', '50', '1,000']);
    // Each plan's locations are the API's list for that plan (the regions read; fixtures: three with room, one full).
    await waitFor(() => expect(row(tb, strings['plans.regions'])[1]).toContain('Frankfurt'));
    const regions = row(tb, strings['plans.regions']);
    // The names only: no "N locations" count line above them.
    expect(regions[1]).not.toMatch(/\d+ locations?|regionsCount/);
    // Each line holds its flag and name together (regionLine): the kit's en space with a word joiner after the flag,
    // no-break spaces inside the name.
    expect(regions[1]).toContain('🇩🇪\u2002\u2060Frankfurt,\u00a0Germany');
    expect(regions[1]).toContain('🇸🇬\u2002\u2060Singapore');
    // A location with no room for the plan now is not named.
    expect(regions[1]).not.toContain('New');
    // Bare metal: how many countries its machines are in (the market read), then how a place is picked.
    const countries = bareFacts({ listings, failed: [] })!.countries;
    expect(regions.at(-1)).toBe(`${strings['story.where_other'].replace('{{count}}', String(countries))}${strings['plans.regionsBare']}`);
  });

  it('the locations: one line per place, no separator, and said once across the plans that have the same', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    await waitFor(() => expect(row(tb, strings['plans.regions'])[1]).toContain('Frankfurt'));
    const cells = [...tb.querySelector('tr[data-row-id="regions"]')!.querySelectorAll('td')];
    // Label, one cell over both plans, Bare metal: the places stand in the table once.
    expect(cells.map((c) => c.colSpan)).toEqual([1, 2, 1]);
    expect(tb.textContent?.match(/Frankfurt/g)).toHaveLength(1);
    const lines = [...cells[1]!.firstElementChild!.children].map((l) => l.textContent ?? '');
    expect(lines).toHaveLength(3);
    for (const l of lines) expect(l).not.toContain('·');
  });

  it('the rows buy nothing: no link in the table and no button under the heads but info tips', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    // The only buttons are info tips, in table order: the row labels that explain themselves, the Hardware values, each
    // plan's Disk and Network values, Bare metal's default limits, the AI values and the Email values (the button is the
    // mailboxes part).
    await waitFor(() => expect(row(tb, strings['plans.email'])[1]).toContain('10 mailboxes'));
    const tips = within(tb.querySelector('tbody')!).queryAllByRole('button');
    expect(tips.map((b) => b.textContent)).toEqual([
      strings['buy.resComputers'],
      ...row(tb, strings['plans.hardware']).slice(1, 3),
      strings['plans.cmp.cores'],
      strings['buy.resRam'],
      strings['buy.resDisk'], ...row(tb, strings['buy.resDisk']).slice(1, 3),
      strings['buy.resNetwork'], ...row(tb, strings['buy.resNetwork']).slice(1, 3),
      strings['buy.resSnapshots'], row(tb, strings['buy.resSnapshots']).at(-1),
      strings['plans.cmp.vms'],
      strings['plans.includedAi'], ...row(tb, strings['plans.includedAi']).slice(1),
      strings['buy.resBotUrls'], row(tb, strings['buy.resBotUrls']).at(-1),
      '10 mailboxes', '10 mailboxes', '100 mailboxes',
      strings['buy.resAliases'], row(tb, strings['buy.resAliases']).at(-1),
    ]);
    for (const b of tips) expect(b).toHaveAttribute('aria-expanded', 'false');
    expect(within(tb).queryAllByRole('link')).toEqual([]);
  });

  it('each head holds one button, the card\'s own: the same words and the same checkout; Bare metal\'s opens the machines', async () => {
    const { router } = await renderPage(page, { path: '/billing' });
    const tb = await table();
    // Exactly one button per column and none over the labels.
    expect([...tb.querySelectorAll('thead th')].map((h) => within(h as HTMLElement).queryAllByRole('button').map((b) => b.textContent))).toEqual([
      [], [strings.getNamed.replace('{{plan}}', 'Alpha')], [strings.getNamed.replace('{{plan}}', 'Beta')], [strings['plans.browseMachines']],
    ]);
    const search = async (press: HTMLElement) => {
      const before = router.state.location.search;
      await userEvent.click(press);
      await waitFor(() => expect(router.state.location.search).not.toEqual(before));
      return router.state.location.search;
    };
    // Beta twice on the page, no third way: on its card and in its head. Both open one and the same checkout.
    const name = strings.getNamed.replace('{{plan}}', 'Beta');
    const both = screen.getAllByRole('button', { name });
    expect(both).toHaveLength(2);
    expect(within(screen.getByRole('group', { name: 'Beta' })).getByRole('button', { name })).toBe(both[0]);
    expect(within(head(tb, 'Beta')).getByRole('button', { name })).toBe(both[1]);
    const fromHead = await search(both[1]!);
    expect(fromHead).toMatchObject({ checkout: 'buy', plan: 'fam-b-v1' });
    cleanup();
    const again = await renderPage(page, { path: '/billing' });
    const card = await screen.findByRole('group', { name: 'Beta' });
    await userEvent.click(within(card).getByRole('button', { name }));
    await waitFor(() => expect(again.router.state.location.search).toEqual(fromHead));
  });

  it('the page\'s recommendation is said once in the table, on the plan its card recommends, with the one accent button', async () => {
    await renderPage(page, { path: '/billing?plan=fam-b' });
    const tb = await table();
    const said = [...tb.querySelectorAll<HTMLElement>('thead th')].filter((h) => within(h).queryByText(strings['story.suggest']));
    expect(said.map((h) => h.getAttribute('abbr'))).toEqual(['Beta']);
    expect(within(screen.getByRole('group', { name: 'Beta' })).getByText(new RegExp(strings['story.suggest']))).toBeInTheDocument();
    // The same look as the card's button (the kit's classes for primary and secondary), its size aside.
    const kind = (b: HTMLElement) => ['primary', 'secondary'].filter((k) => [...b.classList].some((c) => c.includes(k)));
    for (const [name, want] of [['Alpha', 'secondary'], ['Beta', 'primary']] as const) {
      const buttons = screen.getAllByRole('button', { name: strings.getNamed.replace('{{plan}}', name) });
      expect(buttons.map(kind)).toEqual([[want], [want]]);
    }
  });
});

describe('the Disk and Network tips', () => {
  it('a plan Disk value tells its disk speed, its Network value says up to, not guaranteed, Bare metal for a guarantee', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const [disk, net] = [strings['buy.resDisk'], strings['buy.resNetwork']].map((label) => within(tb).getAllByRole('button', { name: row(tb, label)[1] })[0]);
    await userEvent.click(disk!);
    expect(await screen.findByText(/^Disk speed: up to \d+ MiB\/s/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(net!);
    expect(await screen.findByText(new RegExp(`^Up to ${row(tb, strings['buy.resNetwork'])[1]}, not guaranteed.*Bare metal`))).toBeInTheDocument();
  });
});

describe('the table in each state of the catalogue', () => {
  it('loading: the kit skeleton, no rows', async () => {
    fx.pending = true;
    await renderPage(page, { path: '/billing' });
    const s = await section();
    await waitFor(() => expect(s.querySelector('[data-skeleton]')).not.toBeNull());
    expect(within(s).queryByText(strings['col.price'])).toBeNull();
  });

  it('failed: the kit error state, and Try again reads the catalogue again', async () => {
    fx.error = true;
    await renderPage(page, { path: '/billing' });
    const s = await section();
    const again = await within(s).findByRole('button', { name: /try again/i }, { timeout: 15_000 });
    expect(within(s).queryByText(strings['col.price'])).toBeNull();
    const before = fx.refetch;
    await userEvent.click(again);
    expect(fx.refetch).toBe(before + 1);
  });

  it('an empty catalogue: Bare metal still has its column', async () => {
    fx.plans = [];
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(heads(tb)).toEqual([strings['plans.cmp.what'], strings['plans.bareMetal']]);
    // Only what Bare metal itself has: the market read's ranges, the website rows; no Computers row (its count was
    // Free's) and no catalogue-only row such as Disk speed.
    const labels = grid(tb).map((r) => r[0]);
    expect(labels).toEqual([strings['plans.hardware'], strings['plans.cmp.cores'], strings['buy.resRam'], strings['buy.resDisk'], strings['buy.resNetwork'], strings['plans.cmp.vms'], strings['plans.regions'], strings['plans.includedAi'], strings['plans.email'], strings['plans.cmp.realms']]);
    expect(labels).not.toContain(strings['buy.resDiskIo']);
    expect(head(tb, strings['plans.bareMetal']).textContent).toContain('/ month');
  });
});

describe('no row counts servers per account', () => {
  it('the table has no "How many" row: no count of servers a plan allows, in a column or as a card', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    expect(grid(tb).map((r) => r[0])).not.toContain('How many');
    expect(tb.textContent).not.toMatch(/How many|One per person|Several/);
    expect(compareTable({ cmp: comparison(fx.plans as never), bare: null, regions: {} }).rows.map((r) => r.id)).not.toContain('howMany');
  });
  it('as cards too', async () => {
    fx.narrow = true;
    await renderPage(page, { path: '/billing' });
    expect((await table()).textContent).not.toMatch(/How many|One per person|Several/);
  });
});

describe('the included AI tiers', () => {
  const aiRow = (tb: HTMLElement) => [...tb.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('th, td')?.textContent === strings['plans.includedAi']) as HTMLElement;
  it('each column says its allowance in words, without square scale bars; Bare metal, with no multiple, says Included', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const tr = aiRow(tb);
    expect(within(tr).queryAllByRole('img')).toHaveLength(0);
    expect(row(tb, strings['plans.includedAi']).slice(1)).toEqual([allowance(1), allowance(4), strings['plans.cmp.included']]);
  });
  it('the multiples follow the catalogue, and no cell repeats its column\'s name or its tier', async () => {
    fx.plans = [plan('fam-a', 'Alpha', 1, 1300, {}, { ai_multiplier: 2 }), plan('fam-b', 'Beta', 2, 3750, { ai_tier: 'pro' }, { ai_multiplier: 5 })];
    await renderPage(page, { path: '/billing' });
    const cells = row(await table(), strings['plans.includedAi']).slice(1);
    expect(cells).toEqual([allowance(2), allowance(5), strings['plans.cmp.included']]);
    for (const c of cells) expect(c).not.toMatch(/Plus|Pro|Free|Bare metal|message|token/i);
  });
  it('Included Hoody AI explains itself on the table cell words (hover, focus or a tap): a model Hoody picks, no guarantee, no limit number', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const tip = within(tb).getByText(allowance(4)).closest('button') as HTMLElement;
    expect(tip).not.toBeNull();
    await userEvent.click(tip);
    expect(await screen.findByText(strings['plans.aiTip'])).toBeInTheDocument();
    expect(strings['plans.aiTip']).toMatch(/^Answered by a model Hoody picks for you\./);
    // The website's own words, its no-guarantee sentence whole: "may change or stop at any time".
    expect(strings['plans.aiTip']).toMatch(/not guaranteed and may change or stop at any time\.$/);
    expect(strings['plans.aiTip'].length).toBeLessThanOrEqual(200);
    expect(strings['plans.aiTip']).not.toMatch(/\d/);
  });
});

describe('in less room than every column needs', () => {
  it('the kit draws one card per row, every plan named beside its value: nothing dropped', async () => {
    fx.narrow = true;
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    // As a table a row holds values only (the names are the column headers); as cards each row names every plan.
    const price = [...tb.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes(strings['col.price']))?.textContent ?? '';
    for (const text of ['Alpha', '$13.00 / month', 'Beta', '$37.50 / month', strings['plans.bareMetal']]) expect(price).toContain(text);
    expect(price).not.toContain('$0 / month');
    const vms = [...tb.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes(strings['plans.cmp.vms']))?.textContent ?? '';
    for (const text of ['Alpha', 'Beta', strings['plans.cmp.vmsBare']]) expect(vms).toContain(text);
  });
  it('no head is drawn there, so the price is the first row and holds each plan\'s own button; same places are said once, named for both plans', async () => {
    fx.narrow = true;
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const first = tb.querySelector<HTMLElement>('tbody tr')!;
    expect(first).toHaveAttribute('data-row-id', 'price');
    expect(within(first).getAllByRole('button').map((b) => b.textContent)).toEqual([
      strings.getNamed.replace('{{plan}}', 'Alpha'), strings.getNamed.replace('{{plan}}', 'Beta'), strings['plans.browseMachines'],
    ]);
    expect(within(tb.querySelector('thead')!).queryAllByRole('button')).toEqual([]);
    const places = () => tb.querySelector('tr[data-row-id="regions"]')?.textContent ?? '';
    await waitFor(() => expect(places()).toContain('Frankfurt'));
    expect(places().match(/Frankfurt/g)).toHaveLength(1);
    expect(places()).toMatch(/Alpha, Beta.*Frankfurt.*Bare metal/);
  });
  it('with room for every column the rows hold values only: the names are the column headers', async () => {
    await renderPage(page, { path: '/billing' });
    const tb = await table();
    const body = tb.querySelector('tbody')?.textContent ?? '';
    for (const name of ['Alpha', 'Beta', strings['plans.bareMetal']]) expect(body).not.toContain(name);
    expect(tb.querySelector('tr[data-row-id="price"]')).toBeNull();
  });
});

describe('compareTable (pure)', () => {
  const cmp = () => comparison(fx.plans as never);
  it('each plan column shows its own list; reading, unreadable and all-full say so and name no location', () => {
    const live = [{ id: 'jp-tyo', country: 'JP', name: 'Tokyo, Japan' }];
    const of = (regions: Parameters<typeof compareTable>[0]['regions']) => compareTable({ cmp: cmp(), bare: null, regions }).rows.find((r) => r.id === 'regions')?.cells ?? [];
    const cells = of({ 'fam-a-v1': { state: 'list', regions: live }, 'fam-b-v1': { state: 'loading' } });
    expect(cells[0]).toEqual({ kind: 'regions', regions: live });
    expect(cells[1]).toEqual({ kind: 'word', word: { k: 'plans.regionsLoading' } });
    // No entry for a plan (never read), or a failed read: unknown, never a location on a guess.
    expect(of({})[0]).toEqual({ kind: 'word', word: { k: 'plans.regionsUnknown' } });
    expect(of({ 'fam-a-v1': { state: 'unknown' } })[0]).toEqual({ kind: 'word', word: { k: 'plans.regionsUnknown' } });
    // A read the Hub refused itself (an access key without the right) is not "the checkout lists them": no view will.
    expect(of({ 'fam-a-v1': { state: 'refused' } })[0]).toEqual({ kind: 'word', word: { k: 'plans.regionsRefused' } });
    expect(of({ 'fam-a-v1': { state: 'list', regions: [] } })[0]).toEqual({ kind: 'word', word: { k: 'plans.regionsFull' } });
  });
  it('nothing read at all: Bare metal alone, the AI tier, the Email dash and the rows in words, no fact row without a value', () => {
    const t = compareTable({ cmp: null, bare: null, regions: {} });
    expect(t.columns.map((c) => c.kind)).toEqual(['bare']);
    expect(t.rows.map((r) => r.id)).toEqual(['price', 'hardware', 'vms', 'regions', 'ai', 'email', 'realms']);
    expect(t.rows.find((r) => r.id === 'email')?.cells).toEqual([{ kind: 'none', why: 'notListed' }]);
  });
  it('one cell stands for every plan only where all say the same about their locations; never over Bare metal, never in another row', () => {
    const places = [{ id: 'jp-tyo', country: 'JP', name: 'Tokyo, Japan' }, { id: 'de-fra', country: 'DE', name: 'Frankfurt, Germany' }];
    const rows = (regions: Parameters<typeof compareTable>[0]['regions']) => compareTable({ cmp: cmp(), bare: null, regions }).rows;
    const spans = (regions: Parameters<typeof compareTable>[0]['regions']) => sharedSpan(rows(regions).find((r) => r.id === 'regions')!, 2);
    expect(spans({ 'fam-a-v1': { state: 'list', regions: places }, 'fam-b-v1': { state: 'list', regions: [...places].reverse() } })).toBe(2);
    expect(spans({ 'fam-a-v1': { state: 'list', regions: places }, 'fam-b-v1': { state: 'list', regions: places.slice(1) } })).toBe(1);
    expect(spans({ 'fam-a-v1': { state: 'list', regions: places }, 'fam-b-v1': { state: 'loading' } })).toBe(1);
    expect(spans({ 'fam-a-v1': { state: 'unknown' }, 'fam-b-v1': { state: 'unknown' } })).toBe(2);
    for (const r of rows({})) if (r.id !== 'regions') expect(sharedSpan(r, 2)).toBe(1);
    expect(sharedSpan(rows({}).find((r) => r.id === 'regions')!, 1)).toBe(1);
  });
  it('the least width grows with the columns, and a head with a button needs more', () => {
    expect(compareMinWidth(5)).toBeGreaterThan(compareMinWidth(2));
    expect(compareMinWidth(5, true)).toBeGreaterThan(compareMinWidth(3, true));
    for (const n of [2, 3, 4, 5]) expect(compareMinWidth(n, true)).toBeGreaterThan(compareMinWidth(n));
  });
});
