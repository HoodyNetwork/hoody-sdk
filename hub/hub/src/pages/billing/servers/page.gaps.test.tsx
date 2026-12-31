// Vitest: what the filters of the machines read from a listing: disk kinds, traffic and RAM type, from the raw rows of both
// rails. The filters themselves are pressed in lineup/rent-list.test.tsx.
import { describe, expect, it } from 'vitest';
import { listingOf } from './data';
import { diskTypesOf, ramTypeKey, trafficValue } from './logic';

describe('what a filter reads', () => {
  it('disk kinds come from each disk, else from the summary; unlimited traffic reads as the most', () => {
    expect(diskTypesOf([{ type: 'nvme' }, { type: 'HDD' }, { type: 'tape' }], '2 x 1 TB SSD')).toEqual(['HDD', 'NVMe']);
    expect(diskTypesOf([], '2 x 1.92 TB NVMe')).toEqual(['NVMe']);
    expect(diskTypesOf([null, 3], '')).toEqual([]);
    expect(trafficValue({ trafficTb: 20, trafficUnlimited: true })).toBe(Number.MAX_SAFE_INTEGER);
    expect(trafficValue({ trafficTb: null, trafficUnlimited: false })).toBeNull();
  });

  it('RAM types of any case or spacing key alike', () => {
    expect(ramTypeKey(' ddr4   ecc ')).toBe('DDR4 ECC');
    expect(ramTypeKey('DDR5')).toBe('DDR5');
  });
});

describe('raw rows of both rails', () => {
  it('take disk kinds from each disk (stock config, offer disks), else the summary', () => {
    const stock = listingOf('stock', { id: 's1', name: 'S', specs: { disks: { config: [{ type: 'nvme', count: 2, capacity_gb: 500 }], total_gb: 1000, summary: '2 x 500 GB SSD' }, ram: { capacity_gb: 64, type: 'ddr4 ecc' } } }, 0);
    expect(stock.diskTypes).toEqual(['NVMe']);
    expect(ramTypeKey(stock.ramType)).toBe('DDR4 ECC');
    const offer = listingOf('offer', { id: 'o1', name: 'O', disks: [{ type: 'HDD', count: 1, capacity_gb: 4000 }] }, 1);
    expect(offer.diskTypes).toEqual(['HDD']);
    const summaryOnly = listingOf('stock', { id: 's2', name: 'S2', specs: { disks: { config: [{ count: 1, capacity_gb: 480 }], total_gb: 480, summary: '1 x 480 GB SAS' } } }, 2);
    expect(summaryOnly.diskTypes).toEqual(['SAS']);
  });
});
