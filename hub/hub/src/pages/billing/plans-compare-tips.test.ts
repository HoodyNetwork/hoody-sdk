// Compare plans: disk speed is no row of its own, it is the tip of each plan's Disk value; each plan's Network value
// carries the tip that its speed is an upper bound on a shared network. Bare metal's own
// column has no tip. A catalogue without a Disk row keeps Disk speed as a row (the speed is never lost).
import { describe, expect, it } from 'vitest';
import { comparison } from './logic';
import { compareTable, type CmpCell, type CmpTable } from './plans-compare-logic';
import strings from './strings.en.json';
import type { RawPlan } from './types';

const res = { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 3 };
const plan = (id: string, r: Record<string, unknown> = {}) =>
  ({ id, family_id: `f-${id}`, price_cents_per_month: 1000, hold_days: 7, ai_tier: 'plus', resources: { ...res, ...r } }) as unknown as RawPlan;
const table = (plans: RawPlan[]): CmpTable => compareTable({ cmp: comparison(plans), bare: null, regions: {} });
const cells = (tb: CmpTable, id: string): CmpCell[] => tb.rows.find((r) => r.id === id)?.cells ?? [];
const tipOf = (c: CmpCell | undefined) => (c && (c.kind === 'text' || c.kind === 'word') ? c.tip : undefined);

describe('Compare plans tips', () => {
  it('no Disk speed row; each plan Disk value carries its speed, Bare metal none', () => {
    const tb = table([plan('a'), plan('b', { disk_io_read_mib: 800, disk_io_write_mib: 200 })]);
    expect(tb.rows.map((r) => r.id)).not.toContain('io');
    const disk = cells(tb, 'disk');
    expect(tipOf(disk[0])).toEqual({ k: 'plans.cmp.diskTip', speed: expect.anything() });
    expect(tipOf(disk[1])).toEqual({ k: 'plans.cmp.diskTip', speed: { k: 'buy.resDiskIoSplit', v: { r: 800, w: 200 } } });
    expect(tipOf(disk.at(-1))).toBeUndefined();
  });

  it('each plan Network value says up to, not guaranteed; Bare metal has none', () => {
    const tb = table([plan('a')]);
    const net = cells(tb, 'net');
    const tip = tipOf(net[0]);
    expect(tip?.k).toBe('plans.cmp.netTip');
    expect(typeof tip?.speed === 'string' ? tip.speed : '').toMatch(/^500 /);
    expect(tipOf(net.at(-1))).toBeUndefined();
    expect(strings['plans.cmp.netTip']).toMatch(/^Up to \{\{speed\}\}.*not guaranteed/);
    expect(strings['plans.cmp.diskTip']).toContain('{{speed}}');
  });

  it('no tip promises a guaranteed speed, for Bare metal neither', () => {
    const tips = Object.entries(strings).filter(([k]) => /^plans\.cmp\..*tip$/i.test(k));
    expect(tips.map(([k]) => k)).toEqual(expect.arrayContaining(['plans.cmp.netTip', 'plans.cmp.diskTip', 'plans.cmp.bareLimitTip']));
    for (const [k, text] of tips) {
      expect(text.replace(/not guaranteed/gi, ''), k).not.toMatch(/guarantee/i);
    }
  });

  it('a plan without a disk speed still says what its drives are', () => {
    const tb = table([plan('a', { disk_io_read_mib: undefined, disk_io_write_mib: undefined })]);
    expect(tipOf(cells(tb, 'disk')[0])).toEqual({ k: 'plans.cmp.drivesTip' });
  });

  it.each([[true, { k: 'plans.cmp.drivesTip' }], [false, undefined]])('Bare metal, every machine with SSD and NVMe alone: %s', (ssdOnly, tip) => {
    const bare = { fromCents: 2900, cores: null, ramGb: null, diskGb: [500, 20000] as const, ssdOnly, netMbps: null, countries: 1 };
    expect(tipOf(cells(compareTable({ cmp: comparison([plan('a')]), bare, regions: {} }), 'disk').at(-1))).toEqual(tip);
  });

  it('a catalogue without a Disk row keeps Disk speed as a row', () => {
    const tb = table([plan('a', { disk_limit_gb: undefined })]);
    expect(tb.rows.map((r) => r.id)).toContain('io');
    expect(tb.rows.map((r) => r.id)).not.toContain('disk');
  });
});
