// Compare plans and the Bare metal band, by the hardware each column is on. The cores row's label ("Cores") names no
// kind; each plan cell counts vCPUs ("3 vCPU") and Bare metal's cell names its own cores dedicated. A size the whole market
// agrees on (one machine on sale: the live 6, 32 GB, 1 TB) says "From", as the column's price does, so it never reads
// as one fixed machine beside "From $73.99 / month"; a range shows as the range.
import { cleanup, render, renderPage, screen, within } from '@app/testing';
import { formatStorage } from '@kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comparison } from './logic';
import page from './page';
import type { T } from './parts/Bits';
import { BareBand } from './parts/PlansExtras';
import { compareTable, type CmpCell } from './plans-compare-logic';
import { bareFacts, type BareFacts } from './plans-next';
import type * as Market from './servers/data';
import { listings as fixtureListings } from './servers/fixtures';
import strings from './strings.en.json';
import type { RawPlan } from './types';

const fx = vi.hoisted(() => ({ plans: [] as unknown[] }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlans: () => ({ data: fx.plans, isPending: false, isError: false, error: null, refetch: () => undefined }),
}));
vi.mock('./servers/data', async (importOriginal) => {
  const actual = await importOriginal<typeof Market>();
  return { ...actual, usePairedListings: () => ({ ...actual.usePairedListings(), data: { listings: fixtureListings, failed: [] }, paired: true }) };
});

const res = { cpu_cores: 3, ram_gb: 6, disk_limit_gb: 75, network_limit_mbps: 50, max_computers: 12 };
const plan = (id: string, cents: number, r: Record<string, unknown> = {}) =>
  ({ id: `${id}-v1`, family_id: id, price_cents_per_month: cents, hold_days: 7, ai_tier: 'plus', sort_order: cents, text: { title: id }, resources: { ...res, ...r } }) as unknown as RawPlan;

/** The words of one cell, as the page says them (plural by `count`, as i18next picks `_one` and `_other` in English). */
const spanOf = (s: readonly [number, number] | null | undefined, f: (n: number) => string) => (s ? (s[0] === s[1] ? `From ${f(s[0])}` : `${f(s[0])}–${f(s[1])}`) : '');
const say = (c: CmpCell | undefined): string => {
  if (!c) return '';
  if (c.kind === 'text') return c.text;
  if (c.kind !== 'word') return c.kind;
  const v = c.word.v ?? {};
  const key = 'count' in v ? `${c.word.k}_${v.count === 1 ? 'one' : 'other'}` : c.word.k;
  return String((strings as Record<string, string>)[key]).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(v[n]));
};
const one = (n: number) => [n, n] as const;
const bareOf = (over: Partial<BareFacts> = {}): BareFacts => ({ fromCents: 7399, cores: one(6), ramGb: one(32), diskGb: one(1000), netMbps: null, countries: 1, ...over });
const lastOf = (b: BareFacts | null, id: string) => compareTable({ cmp: comparison([plan('Plus', 1000), plan('Pro', 2500, { cpu_cores: 6 })]), bare: b, regions: {} }).rows.find((r) => r.id === id);

describe('Compare plans: vCPU for the plans, dedicated cores for Bare metal', () => {
  it('the cores row has a label of its own that names no kind; each plan cell counts vCPUs', () => {
    const row = lastOf(bareOf(), 'cores');
    expect(row?.label).toBe('plans.cmp.cores');
    expect(strings['plans.cmp.cores']).toBe('Cores');
    expect(row?.cells.slice(0, 2).map(say)).toEqual(['3 vCPU', '6 vCPU']);
    // Plan cards and checkout, shared hardware only, keep the "vCPU cores" label.
    expect(strings['buy.resCpu']).toBe('vCPU cores');
  });

  it('one machine on sale (the live case of 6, 32 GB, 1 TB): every Bare metal size says From, its cores dedicated', () => {
    expect(say(lastOf(bareOf(), 'cores')?.cells.at(-1))).toBe('From 6 dedicated cores');
    expect(say(lastOf(bareOf(), 'ram')?.cells.at(-1))).toBe(`From ${formatStorage(32)}`);
    expect(say(lastOf(bareOf(), 'disk')?.cells.at(-1))).toBe(`From ${formatStorage(1000)}`);
  });

  it('one dedicated core is worded as one', () => {
    expect(say(lastOf(bareOf({ cores: one(1) }), 'cores')?.cells.at(-1))).toBe('From 1 dedicated core');
  });

  it('a range on sale shows as the range, its cores dedicated', () => {
    const b = bareOf({ cores: [4, 64], ramGb: [16, 512], diskGb: [480, 8000], netMbps: [1000, 10000] });
    expect(say(lastOf(b, 'cores')?.cells.at(-1))).toBe('4–64 dedicated cores');
    expect(say(lastOf(b, 'ram')?.cells.at(-1))).toBe(`${formatStorage(16)}–${formatStorage(512)}`);
    expect(say(lastOf(b, 'disk')?.cells.at(-1))).toBe(`${formatStorage(480)}–${formatStorage(8000)}`);
    expect(say(lastOf(b, 'net')?.cells.at(-1))).toBe('1000–10000 Mbps');
  });

  it('one port speed on sale says From, in the plans\' unit', () => {
    expect(say(lastOf(bareOf({ netMbps: one(1000) }), 'net')?.cells.at(-1))).toBe('From 1000 Mbps');
  });

  it('no machine says its port speed: Network stays the one dash named Not listed (nothing is invented)', () => {
    expect(lastOf(bareOf(), 'net')?.cells.at(-1)).toEqual({ kind: 'none', why: 'notListed' });
  });

  it('a market fact still draws its row when the catalogue has none; no read draws none', () => {
    const only = (b: BareFacts | null) => compareTable({ cmp: comparison([plan('Plus', 1000, { cpu_cores: undefined, ram_gb: undefined })]), bare: b, regions: {} }).rows.map((r) => r.id);
    expect(only(bareOf())).toEqual(expect.arrayContaining(['cores', 'ram']));
    expect(only(null)).not.toContain('cores');
    expect(only(null)).not.toContain('ram');
  });

  it('a row that holds dedicated cores never has a vCPU label, with or without the catalogue', () => {
    const tables = [
      compareTable({ cmp: comparison([plan('Plus', 1000), plan('Pro', 2500, { cpu_cores: 6 })]), bare: bareOf(), regions: {} }),
      compareTable({ cmp: comparison([plan('Plus', 1000, { cpu_cores: undefined })]), bare: bareOf(), regions: {} }),
      compareTable({ cmp: comparison([plan('Plus', 1000)]), bare: bareOf({ cores: [4, 64] }), regions: {} }),
    ];
    for (const tb of tables) {
      const dedicated = tb.rows.filter((r) => /dedicated/.test(say(r.cells.at(-1))));
      expect(dedicated.map((r) => r.id)).toEqual(['cores']);
      for (const r of dedicated) expect((strings as Record<string, string>)[r.label]).not.toMatch(/vCPU/);
    }
  });

  it('Bare metal never says vCPU; the plans never say dedicated', () => {
    const words = (id: string) => lastOf(bareOf({ netMbps: one(1000) }), id)?.cells.map(say) ?? [];
    for (const id of ['cores', 'ram', 'disk', 'net']) {
      expect(words(id).at(-1)).not.toMatch(/vCPU/);
      for (const w of words(id).slice(0, -1)) expect(w).not.toMatch(/dedicated|From/);
    }
  });
});

describe('the Plans view as drawn: Compare and the Bare metal band', () => {
  beforeEach(() => {
    fx.plans = [plan('Plus', 1000), plan('Pro', 2500, { cpu_cores: 6, ram_gb: 16, disk_limit_gb: 200 })];
  });

  it('Compare: the Cores row (plans in vCPU, Bare metal in dedicated cores) and Bare metal\'s sizes over the market read', async () => {
    await renderPage(page, { path: '/billing' });
    const region = await screen.findByRole('region', { name: strings['plans.cmp.title'] }, { timeout: 15_000 });
    const tb = await within(region).findByRole('table', {}, { timeout: 15_000 });
    const rows = [...tb.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('th, td')].map((c) => (c.textContent ?? '').trim()));
    const row = (label: string) => rows.find((r) => r[0] === label) ?? [];
    const b = bareFacts({ listings: fixtureListings, failed: [] }) as BareFacts;
    expect(b.cores).not.toBeNull();
    expect(rows.map((r) => r[0] ?? '').filter((l) => /CPU/.test(l))).toEqual([]);
    const [lo, hi] = b.cores as readonly [number, number];
    expect(row('Cores')).toEqual(['Cores', '3 vCPU', '6 vCPU', lo === hi ? `From ${lo} dedicated cores` : `${lo}–${hi} dedicated cores`]);
    expect(row(strings['buy.resRam']).at(-1)).toBe(spanOf(b.ramGb, formatStorage));
    expect(row(strings['buy.resDisk']).at(-1)).toBe(spanOf(b.diskGb, formatStorage));
  });

  it('the Bare metal band: Dedicated cores, each size a range or From', async () => {
    await renderPage(page, { path: '/billing' });
    const band = (await screen.findAllByText(strings['plans.bareCores'], {}, { timeout: 15_000 }))[0]?.closest('[data-kit="plan-card"]') as HTMLElement;
    expect(band).toBeTruthy();
    const b = bareFacts({ listings: fixtureListings, failed: [] }) as BareFacts;
    const text = band.textContent ?? '';
    expect(text).toContain(`${strings['plans.bareCores']}${spanOf(b.cores, String)}`);
    expect(text).toContain(spanOf(b.ramGb, formatStorage));
    expect(text).toContain(spanOf(b.diskGb, formatStorage));
    expect(text).not.toMatch(/vCPU/);
  });
});

describe('the Bare metal band over one machine on sale (the live case)', () => {
  const t = ((k: string, v?: Record<string, unknown>) => say({ kind: 'word', word: { k, v } } as unknown as CmpCell)) as unknown as T;
  const band = (b: BareFacts) => {
    cleanup();
    render(<BareBand t={t} open={() => undefined} facts={b} />);
    return (screen.getByText(strings['plans.bareCores']).closest('[data-kit="plan-card"]') as HTMLElement).textContent ?? '';
  };

  it('each size says From, as the price does; a range stays the range', () => {
    const one = band(bareOf());
    expect(one).toContain(`${strings['plans.bareCores']}From 6`);
    expect(one).toContain(`From ${formatStorage(32)}`);
    expect(one).toContain(`From ${formatStorage(1000)}`);
    expect(one).not.toMatch(/vCPU/);
    const range = band(bareOf({ cores: [4, 64], ramGb: [32, 512] }));
    expect(range).toContain(`${strings['plans.bareCores']}4–64`);
    expect(range).toContain(`${formatStorage(32)}–${formatStorage(512)}`);
    expect(range).not.toContain('From 4');
  });
});
