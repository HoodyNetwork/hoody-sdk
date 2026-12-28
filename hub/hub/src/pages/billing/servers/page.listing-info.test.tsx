// Vitest: everything a bare-metal listing says is shown before paying. Every field GET /servers/available
// and GET /offers return for a row is mapped below to the words the inspector shows, or to the reason it is not shown;
// a field the row leaves out reads "Not listed". Disk kind per disk group and the RAM type show on the row (the card
// at phone width), in the inspector and its order summary. Disk sizes of 1000 GB and up read in TB.
import { describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness for the inspector alone, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { listingOf } from './data';
import page from '../page';
import { Detail } from './parts/Detail';
import { placeLine, placeLines, specGroups, summaryStats } from './parts/Detail.pure';
import { searchWords } from './logic';
import { makeT } from '@kit/strings';
import strings from './strings.en.json';
import { listingRules } from '@core';

/** The inspector alone, inside a router: its closing explanation ends with a link to the page FAQ. */
async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

// The words are core's listing facts (the very list Billing's checkout shows).
const W = listingRules.listingFactWords;
const NOT_LISTED = W['fact.notListed'];

/** A stock row with every field the API serializer writes. */
const RAW_STOCK = {
  id: '64b0c0ffee0000000000c001',
  name: 'Helsinki XL',
  country: 'FI',
  region: 'Uusimaa',
  city: 'Helsinki',
  datacenter: 'Example DC 1',
  model: 'AMD EPYC 9454P',
  is_vm: false,
  category: 'storage',
  featured: true,
  popularity_rank: 3,
  setup_time_minutes: 20,
  delivery_hours: 0,
  pricing: {
    prices: { '30': '149.00' },
    price_tiers: { '30': { price: '149.00', hold_days: 5, total_first_payment: '178.00' } },
    setup_fee: '29.00',
    setup_fee_cents: 2900,
  },
  specs: {
    cpu: { model: 'AMD EPYC 9454P', cores: 48, threads: 96, score: 71000, score_type: 'geekbench_multi' },
    ram: { capacity_gb: 384, type: 'DDR5 ECC', speed_mhz: 4800 },
    disks: {
      config: [
        { count: 2, capacity_gb: 1920, type: 'nvme', interface: 'PCIe', model: 'Samsung PM9A3' },
        { count: 4, capacity_gb: 16000, type: 'HDD', interface: 'SATA', model: 'Seagate Exos X16' },
      ],
      total_gb: 67840,
      summary: '2 x 1.92 TB NVMe + 4 x 16 TB HDD',
    },
    network: { bandwidth_mbps: 10000, bandwidth_formatted: '10 Gbit/s', traffic_tb: null, traffic_unlimited: true },
    additional: { ipv4_count: 2, ipv6_enabled: true },
  },
};

/**
 * Where each field shows: the exact words, or why it is not shown on its own. A field added to RAW_STOCK without a
 * row here fails the coverage test below.
 */
const STOCK_FIELDS: Record<string, { shows: string } | { reason: string }> = {
  id: { reason: 'opaque id: addresses the listing in links and the checkout, never shown' },
  name: { reason: 'not shown in the inspector: the title is the processor, the line under it the place; search still finds it' },
  country: { reason: 'the line under the title (placeLine): "Helsinki, Uusimaa, Finland", checked below' },
  region: { reason: 'the line under the title (placeLine), checked below' },
  city: { reason: 'the line under the title (placeLine), checked below' },
  datacenter: { reason: 'the site name, not a place: the location says the city, the region when it differs and the country' },
  model: { reason: 'the inspector title and the Processor column when specs.cpu.model is missing (core\'s rule); search finds the listing by it either way (checked below)' },
  is_vm: { shows: W['value.whole'] },
  category: { shows: W['value.category.storage'] },
  featured: { reason: 'the Featured chip on the row' },
  popularity_rank: { reason: 'an order, not a fact: the API sends the rows in it, and the list\'s default order (featuredOrder: featured first, then the cheapest price) keeps it only between ties' },
  setup_time_minutes: { reason: 'the delivery line under the specs ("set up in 20 minutes")' },
  delivery_hours: { reason: 'the delivery line and the place line under the title' },
  'pricing.prices.30': { reason: 'the same price as price_tiers.30.price, which the order summary shows' },
  'pricing.price_tiers.30.price': { reason: 'the order summary\'s rental line' },
  'pricing.price_tiers.30.hold_days': { reason: 'the hold line under the perks' },
  'pricing.price_tiers.30.total_first_payment': { reason: 'the term picker and the order summary\'s total' },
  'pricing.setup_fee': { reason: 'the order summary\'s setup line (the total minus the rental)' },
  'pricing.setup_fee_cents': { reason: 'the order summary\'s setup line (the total minus the rental)' },
  'specs.cpu.model': { reason: 'the inspector title and the Processor column: the hardware model wins over the top-level model (core\'s rule)' },
  'specs.cpu.cores': { shows: '48 / 96' },
  'specs.cpu.threads': { shows: '48 / 96' },
  'specs.cpu.score': { shows: '71,000' },
  'specs.cpu.score_type': { shows: W['fact.score.geekbench_multi'] },
  'specs.ram.capacity_gb': { shows: '384 GB' },
  'specs.ram.type': { shows: 'DDR5 ECC' },
  'specs.ram.speed_mhz': { shows: '4,800 MHz' },
  'specs.disks.config.0.count': { shows: '2 × 1.92 TB NVMe (PCIe, Samsung PM9A3)' },
  'specs.disks.config.0.capacity_gb': { shows: '2 × 1.92 TB NVMe (PCIe, Samsung PM9A3)' },
  'specs.disks.config.0.type': { shows: '2 × 1.92 TB NVMe (PCIe, Samsung PM9A3)' },
  'specs.disks.config.0.interface': { shows: '2 × 1.92 TB NVMe (PCIe, Samsung PM9A3)' },
  'specs.disks.config.0.model': { shows: '2 × 1.92 TB NVMe (PCIe, Samsung PM9A3)' },
  'specs.disks.config.1.count': { shows: '4 × 16 TB HDD (SATA, Seagate Exos X16)' },
  'specs.disks.config.1.capacity_gb': { shows: '4 × 16 TB HDD (SATA, Seagate Exos X16)' },
  'specs.disks.config.1.type': { shows: '4 × 16 TB HDD (SATA, Seagate Exos X16)' },
  'specs.disks.config.1.interface': { shows: '4 × 16 TB HDD (SATA, Seagate Exos X16)' },
  'specs.disks.config.1.model': { shows: '4 × 16 TB HDD (SATA, Seagate Exos X16)' },
  'specs.disks.total_gb': { shows: '67.84 TB' },
  'specs.disks.summary': { reason: 'the API\'s own wording of the disk groups, shown instead only when the row lists no groups' },
  'specs.network.bandwidth_mbps': { shows: '10 Gbit/s' },
  'specs.network.bandwidth_formatted': { reason: 'the same bandwidth, worded by the page' },
  'specs.network.traffic_tb': { reason: 'null here: unlimited traffic shows instead' },
  'specs.network.traffic_unlimited': { shows: W['value.unlimited'] },
  'specs.additional.ipv4_count': { shows: '2' },
  'specs.additional.ipv6_enabled': { reason: 'IPv6 is not part of Hoody: a listing never says whether it has it' },
};

/** Every leaf path of a value ("a.b.0.c"); arrays by index. */
function leaves(v: unknown, at = ''): string[] {
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => leaves(x, at ? `${at}.${k}` : k));
  return [at];
}

const t = makeT(strings);
/** The inspector's detail rows, every group's rows in order. */
const rowsOf = (l: ReturnType<typeof listingOf>) => specGroups(t, l).flatMap((g) => g.items);
const rowValue = (l: ReturnType<typeof listingOf>, label: string): unknown => rowsOf(l).find((f) => f.label === label)?.value;


describe('every listing field', () => {
  it('each field of a stock row has a place it shows, or a reason it does not', () => {
    expect(leaves(RAW_STOCK).sort()).toEqual(Object.keys(STOCK_FIELDS).sort());
  });

  it('the inspector shows what each mapped field says', async () => {
    const l = listingOf('stock', RAW_STOCK, 0);
    await mount(() => <Detail listing={l} term={l.terms[0] ?? null} onDays={() => {}} />);
    for (const [field, where] of Object.entries(STOCK_FIELDS)) {
      if ('shows' in where) expect(screen.getAllByText(where.shows, { exact: true }).length, field).toBeGreaterThan(0);
    }
    // The order summary under the specs: the rental, the setup fee and the total, before anything is paid.
    expect(screen.getByText('$149')).toBeInTheDocument();
    expect(screen.getByText('$29')).toBeInTheDocument();
    // The place is said once under the title, never the datacenter or the server name; neither is in the panel.
    expect(placeLine(t, l)).toContain('Helsinki, Uusimaa, Finland');
    expect(placeLine(t, l)).not.toContain('Example DC 1');
    expect(document.body.textContent).not.toContain('Example DC 1');
    expect(document.body.textContent).not.toContain(RAW_STOCK.name);
    // The cores are said once: in the summary, not again in the Processor group.
    expect(screen.getAllByText(/^48\b/).length).toBe(1);
  });

  it('an offer row, which carries no RAM type, speed, machine kind, category, bandwidth or IPv4 count, has no row for them', () => {
    const l = listingOf('offer', { id: 'o9', name: 'O', cpu_model: 'AMD EPYC 7443P', cpu_cores: 24, ram_gb: 256, disks: [{ count: 2, capacity_gb: 3840, type: 'ssd' }], pricing_rules: { '30': 14900 }, setup_fee_cents: 0 }, 0);
    const labels = rowsOf(l).map((f) => f.label);
    expect(labels).not.toContain(strings['row.ramSpeed']);
    for (const k of ['fact.machine', 'fact.category', 'fact.bandwidth', 'fact.traffic', 'fact.ipv4'] as const) expect(labels, k).not.toContain(W[k]);
    expect(rowsOf(l).some((f) => f.value === NOT_LISTED)).toBe(false);
    expect(rowValue(l, strings['row.ram'])).toBe('256\u00a0GB');
    // The total is the summary's Storage box; the Disks row does not say it again.
    expect(rowValue(l, strings['row.disks'])).toBe('2 × 3.84\u00a0TB SSD');
    expect(summaryStats(t, l).find((x) => x.label === strings['stat.storage'])).toMatchObject({ value: '7.68\u00a0TB', detail: '2 × 3.84\u00a0TB SSD' });
    // The Machine group stays for what every whole machine adds (computers, virtual machines), without the kind rows.
    expect(specGroups(t, l).map((g) => g.id)).toEqual(['memory', 'storage', 'machine']);
    expect(specGroups(t, l).find((g) => g.id === 'machine')?.items.map((r) => r.label)).toEqual([strings['row.computers'], strings['why.vms']]);
  });

  it('a disk group that names no kind or size says so; a lone group takes the kind its summary names', () => {
    const none = listingOf('stock', { id: 's', name: 'S', specs: { disks: { config: [{ count: 2 }], total_gb: null } } }, 0);
    expect(rowValue(none, strings['row.disks'])).toBe(`2 × ${W['value.disk.sizeUnknown']} ${W['value.disk.typeUnknown']}`);
    const fromSummary = listingOf('stock', { id: 's', name: 'S', specs: { disks: { config: [{ count: 1, capacity_gb: 480 }], total_gb: 480, summary: '1 x 480 GB SAS' } } }, 0);
    // One drive that is the whole total: the size once (the summary's Storage box), its kind as the caption, no Disks row.
    expect(rowValue(fromSummary, strings['row.disks'])).toBeUndefined();
    expect(summaryStats(t, fromSummary).find((x) => x.label === strings['stat.storage'])).toMatchObject({ value: '480\u00a0GB', detail: 'SAS' });
    const noGroups = listingOf('stock', { id: 's', name: 'S', specs: { disks: { total_gb: 2000, summary: '2 x 1 TB NVMe' } } }, 0);
    // No groups: the API's own summary, drive count kept, under the total in the summary and as the Disks row.
    expect(rowValue(noGroups, strings['row.disks'])).toBe('2\u00a0x 1\u00a0TB NVMe');
    expect(summaryStats(t, noGroups).find((x) => x.label === strings['stat.storage'])).toMatchObject({ value: '2\u00a0TB', detail: '2\u00a0x 1\u00a0TB NVMe' });
  });

  it('a virtual machine says so in words; IPv6, yes or no, is never a fact', () => {
    const l = listingOf('stock', { ...RAW_STOCK, is_vm: true, specs: { ...RAW_STOCK.specs, additional: { ipv4_count: 1, ipv6_enabled: false } } }, 0);
    expect(rowValue(l, W['fact.machine'])).toBe(W['value.vm']);
    expect(rowsOf(l).some((f) => /ipv6/i.test(f.label))).toBe(false);
  });
});

describe('disk and RAM kinds on the row and in the inspector', () => {
  const rowOf = async (name: string) => {
    const table = await screen.findByRole('table', { name: strings['tab.listings'] }, { timeout: 20000 });
    await waitFor(() => expect(within(table).getByText(name)).toBeInTheDocument(), { timeout: 10000 });
    const listToggle = screen.queryByRole('radio', { name: 'List' });
    if (listToggle && listToggle.getAttribute('aria-checked') !== 'true') await userEvent.click(listToggle);
    return within(table).getByText(name).closest('tr') as HTMLElement;
  };

  it('each disk group\'s kind and the RAM type show on the row, sizes from 1000 GB in TB', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const tokyo = await rowOf('AMD EPYC 7502P'); // l03
    expect(within(tokyo).getByText('2 × 1.92 TB NVMe + 2 × 8 TB HDD')).toBeInTheDocument();
    expect(within(tokyo).getByText('256 GB DDR4 ECC')).toBeInTheDocument();
    const fra = await rowOf('AMD Ryzen 9 5950X'); // l01
    expect(within(fra).getByText('2 × 512 GB NVMe')).toBeInTheDocument();
    expect(within(fra).getByText('128 GB DDR4 ECC')).toBeInTheDocument();
  });

  it('the inspector of a mixed-disk listing lists each group with its kind, next to the order summary', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l03' });
    expect(await screen.findByText('2 × 1.92 TB NVMe (PCIe)')).toBeInTheDocument();
    expect(screen.getByText('2 × 8 TB HDD (SATA, Toshiba MG08)')).toBeInTheDocument();
    expect(screen.getByText('DDR4 ECC')).toBeInTheDocument();
    expect(screen.getByText('2,933 MHz')).toBeInTheDocument();
    // The total is the summary's Storage box, said once.
    expect(screen.getAllByText('19.84 TB')).toHaveLength(1);
    expect(screen.getByText(strings['buy.total'])).toBeInTheDocument();
  });
});

describe('the summary and the detail say each thing once, in full', () => {
  const stock = (specs: Record<string, unknown>, top: Record<string, unknown> = {}) => listingOf('stock', { id: 's', name: 'S', ...top, specs }, 0);
  const stat = (l: ReturnType<typeof listingOf>, label: string) => summaryStats(t, l).find((x) => x.label === label);

  it('the CPU box: cores / threads whenever both are given, also when equal; the threads alone keep a box', () => {
    expect(stat(stock({ cpu: { cores: 8, threads: 8 } }), strings['stat.cpu'])).toMatchObject({ value: '8 / 8', detail: strings['stat.coresThreads'] });
    expect(stat(stock({ cpu: { threads: 8 } }), strings['stat.cpu'])).toMatchObject({ value: '8', detail: strings['stat.threads'] });
    expect(stat(stock({ cpu: { cores: 8 } }), strings['stat.cpu'])).toMatchObject({ value: '8', detail: strings['stat.cores'] });
  });

  it('storage: a total alone is said once, in the summary, with no detail line and no Disks row', () => {
    const l = stock({ disks: { total_gb: 1000 } });
    expect(stat(l, strings['stat.storage'])).toEqual({ label: strings['stat.storage'], value: '1\u00a0TB', detail: undefined });
    expect(rowValue(l, strings['row.disks'])).toBeUndefined();
  });

  it('storage: a single drive of the total\'s size is said once; a summary equal to the total adds nothing', () => {
    const one = stock({ disks: { config: [{ count: 1, capacity_gb: 80, type: 'ssd' }], total_gb: 80 } });
    expect(stat(one, strings['stat.storage'])).toEqual({ label: strings['stat.storage'], value: '80\u00a0GB', detail: 'SSD' });
    expect(rowValue(one, strings['row.disks'])).toBeUndefined();
    const same = stock({ disks: { total_gb: 512, summary: '512 GB' } });
    expect(stat(same, strings['stat.storage'])).toEqual({ label: strings['stat.storage'], value: '512\u00a0GB', detail: undefined });
    expect(rowValue(same, strings['row.disks'])).toBeUndefined();
    // A summary-only listing that counts its one drive ("1 x 480 GB SAS") says the size once too.
    const counted = stock({ disks: { total_gb: 480, summary: '1 x 480 GB SAS' } });
    expect(stat(counted, strings['stat.storage'])).toEqual({ label: strings['stat.storage'], value: '480\u00a0GB', detail: 'SAS' });
    expect(rowValue(counted, strings['row.disks'])).toBeUndefined();
    // Two drives keep their count in the Disks row, from groups or from a summary.
    expect(rowValue(stock({ disks: { total_gb: 960, summary: '2 x 480 GB SAS' } }), strings['row.disks'])).toBe('2\u00a0x 480\u00a0GB SAS');
    const two = stock({ disks: { config: [{ count: 2, capacity_gb: 40, type: 'ssd' }], total_gb: 80 } });
    expect(rowValue(two, strings['row.disks'])).toBe('2 × 40\u00a0GB SSD');
  });

  it('a listing whose every fact is in the summary has no empty detail block between the summary and the order', async () => {
    const l = stock({ cpu: { cores: 8 }, disks: { total_gb: 1000 } });
    // Only the Machine group, with what every whole machine adds: never an empty group.
    expect(specGroups(t, l).map((g) => [g.id, g.items.length])).toEqual([['machine', 2]]);
    await mount(() => <Detail listing={l} term={l.terms[0] ?? null} onDays={() => {}} />);
    // The sections: the summary, that group, the order (here its delivery fact alone) and Good to know; nothing else.
    const body = screen.getByLabelText(strings['detail.summary']).closest('[class*="detailBody"]') as HTMLElement;
    expect(body.firstElementChild?.firstElementChild?.children).toHaveLength(4);
  });

  it('storage: one disk group is the Disks row without the total, which only the summary says', () => {
    const l = stock({ disks: { config: [{ count: 2, capacity_gb: 500, type: 'nvme', interface: 'PCIe' }], total_gb: 1000 } });
    expect(rowValue(l, strings['row.disks'])).toBe('2 × 500\u00a0GB NVMe');
    expect(stat(l, strings['stat.storage'])).toMatchObject({ value: '1\u00a0TB', detail: '2 × 500\u00a0GB NVMe' });
  });

  it('traffic: the detail row is "Monthly traffic"; the summary groups a large number', () => {
    expect(rowsOf(stock({ network: { traffic_tb: 20 } })).find((r) => r.value === '20\u00a0TB')?.label).toBe(W['fact.traffic']);
    expect(stat(stock({ network: { bandwidth_mbps: 1000, traffic_tb: 1000 } }), strings['stat.bandwidth'])?.detail).toBe('1,000\u00a0TB traffic a month');
  });

  it('search finds a stock listing by its top-level model when the hardware model is the one shown', () => {
    const l = stock({ cpu: { model: 'Xeon E5', cores: 14 } }, { model: 'Intel Xeon E5-2680 v4' });
    expect(l.cpu).toBe('Xeon E5');
    expect(searchWords(l, '')).toContain('Intel Xeon E5-2680 v4');
    // The same name twice is one word; a blank hardware model falls back to the top-level one.
    expect(stock({ cpu: { model: 'xeon e5' } }, { model: 'Xeon E5' }).cpuAlt).toBeUndefined();
    expect(stock({ cpu: { model: '   ' } }, { model: 'AMD EPYC 9454P' }).cpu).toBe('AMD EPYC 9454P');
  });

  it('a short header never drops the only place it knows: a place that is only its region keeps it', () => {
    const l = listingOf('offer', { id: 'o9', name: 'O', region: 'Newfoundland and Labrador', delivery_hours: 72, cpu_model: 'X', cpu_cores: 4 }, 0);
    const lines = placeLines(t, l);
    expect(lines.every((x) => x.includes('Newfoundland and Labrador'))).toBe(true);
    expect(lines[lines.length - 1]).toBe('Newfoundland and Labrador');
  });

  it('the place line names the country once', () => {
    const l = stock({}, { country: 'DE', region: 'Saxony', city: 'Falkenstein' });
    expect(placeLine(t, l).match(/Germany/g)).toHaveLength(1);
    expect(placeLine(t, l)).not.toMatch(/\bDE\b/);
  });

  it('a pre-order counts what is left in its order block, also above the list chip\'s 3', async () => {
    const l = listingOf('offer', { id: 'o9', name: 'O', cpu_model: 'AMD EPYC 7443P', cpu_cores: 24, ram_gb: 256, stock: 4, pricing_rules: { '30': 14900 }, hold_rules: { '30': 7 }, setup_fee_cents: 0 }, 0);
    expect(l.terms.map((x) => x.days)).toEqual([30]);
    await mount(() => <Detail listing={l} term={l.terms[0] ?? null} onDays={() => {}} />);
    const order = screen.getByRole('heading', { name: strings['buy.title'] }).closest('section') as HTMLElement;
    const facts = within(order).getByLabelText(strings['detail.delivery']);
    const left = within(facts).getByText(W['fact.stockLeft']);
    expect(left.nextElementSibling?.textContent).toBe('4');
  });

  it('"N left" reads singular for one in the languages that conjugate it', async () => {
    const { installLanguage, localized } = await import('@kit/lang');
    const files = { es: (await import('./strings.es.json')).default, 'pt-BR': (await import('./strings.pt-BR.json')).default, it: (await import('./strings.it.json')).default };
    const want = { es: ['Queda 1', 'Quedan 2'], 'pt-BR': ['Resta 1', 'Restam 2'], it: ['Ne resta 1', 'Ne restano 2'] };
    try {
      for (const [tag, table] of Object.entries(files)) {
        installLanguage(tag, { 'x/strings.en.json': table as Record<string, string> }, [tag]);
        const tl = makeT(localized('x/strings.en.json', strings) as Record<string, string>);
        expect([1, 2].map((n) => tl('chip.left', { n, count: n })), tag).toEqual(want[tag as keyof typeof want]);
      }
    } finally {
      installLanguage('en', null, []);
    }
  });

  it('an odd number of summary boxes is drawn one per row on a narrow panel, never with an empty half', async () => {
    // An offer with no bandwidth: CPU, Memory, Storage.
    const l = listingOf('offer', { id: 'o9', name: 'O', cpu_model: 'AMD EPYC 7443P', cpu_cores: 24, ram_gb: 256, disks: [{ count: 2, capacity_gb: 3840, type: 'ssd' }], pricing_rules: { '30': 14900 }, setup_fee_cents: 0 }, 0);
    expect(summaryStats(t, l)).toHaveLength(3);
    await mount(() => <Detail listing={l} term={l.terms[0] ?? null} onDays={() => {}} />);
    expect(screen.getByLabelText(strings['detail.summary']).getAttribute('data-narrow')).toBe('rows');
  });
});
