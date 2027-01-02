// Vitest: the one list of what a bare-metal listing says, shared by the Market and Billing's checkout.
// Every fact is present in a fixed order; one the row left out reads "Not listed"; sizes from 1024 GB read in TB.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from '../kit/lang';
import type { MarketRow } from './commerce-pure';
import { computerPresentation, rentalPresentation, subscriptionPresentation } from './server-display';
import { NOT_LISTED, bandwidthLine, cityHere, coresLine, countryHere, countryName, locationLine, disksLine, factText, instantPromise, isInstant, landHere, listingFactWords as W, listingFacts, ramLine, type FactsInput } from './listing-facts';

const empty: FactsInput = {
  kind: 'offer', model: null, cores: null, threads: null, cpuScore: null, cpuScoreType: null, ramGb: null, ramType: null, ramMhz: null,
  disks: [], diskGb: null, diskSummary: null, bandwidthMbps: null, trafficTb: null, trafficUnlimited: false, ipv4Count: null,
  isVm: null, category: null, datacenter: null, city: null, region: null, country: null, deliveryHours: null, setupMinutes: null, stockLeft: null,
};
const full: FactsInput = {
  ...empty, kind: 'stock', model: 'AMD EPYC 9454P', cores: 48, threads: 96, cpuScore: 71000, cpuScoreType: 'geekbench_multi', ramGb: 384, ramType: 'DDR5 ECC',
  ramMhz: 4800, disks: [{ count: 2, gb: 1920, type: 'nvme', iface: 'PCIe', model: 'Samsung PM9A3' }, { count: 4, gb: 16000, type: 'HDD', iface: null, model: null }],
  diskGb: 67840, bandwidthMbps: 10000, trafficUnlimited: true, ipv4Count: 2, isVm: false, category: 'storage', datacenter: 'HEL1', city: 'Helsinki',
  country: 'FI', deliveryHours: 0, setupMinutes: 20, stockLeft: 0,
};
const val = (row: FactsInput, key: string) => listingFacts(row).find((f) => f.key === key)?.value;

describe('listingFacts', () => {
  it('reads core\'s MarketRow directly', () => {
    const asRow: Pick<MarketRow, keyof FactsInput> = full;
    expect(listingFacts(asRow).length).toBeGreaterThan(0);
  });

  it('a full stock row: every fact in words, disk groups one per line, sizes in TB from 1000 GB', () => {
    expect(listingFacts(full).map((f) => [f.key, f.label, f.value])).toEqual([
      ['cpu', W['fact.cpu'], 'AMD EPYC 9454P'],
      ['cores', W['fact.cores'], '48\u00a0cores · 96\u00a0threads'],
      ['score', W['fact.score.geekbench_multi'], '71,000'],
      ['ram', W['fact.ram'], '384\u00a0GB'],
      ['ramType', W['fact.ramType'], 'DDR5 ECC'],
      ['ramSpeed', W['fact.ramSpeed'], '4,800\u00a0MHz'],
      ['disks', W['fact.disks'], ['2 × 1.92\u00a0TB NVMe (PCIe, Samsung PM9A3)', '4 × 16\u00a0TB HDD']],
      ['diskTotal', W['fact.diskTotal'], '67.84\u00a0TB'],
      ['bandwidth', W['fact.bandwidth'], '10\u00a0Gbit/s'],
      ['traffic', W['fact.traffic'], W['value.unlimited']],
      ['ipv4', W['fact.ipv4'], '2'],
      ['machine', W['fact.machine'], W['value.whole']],
      ['category', W['fact.category'], W['value.category.storage']],
      ['location', W['fact.location'], 'Helsinki, Finland'],
      ['delivery', W['fact.delivery'], W['promise.label']],
      ['stockLeft', W['fact.stockLeft'], W['value.stockLeft.none']],
    ]);
  });

  it('the setup is a fact of a pre-order only: one in stock is ready within the time its delivery promises', () => {
    expect(val({ ...full, kind: 'offer' }, 'setup')).toBe('About 20 minutes');
    expect(listingFacts(full).map((f) => f.key)).not.toContain('setup');
  });

  it('a row that says nothing: each fact reads "Not listed", never 0 or blank; no score or stock count is invented', () => {
    const facts = listingFacts(empty);
    expect(facts.map((f) => f.key)).not.toContain('score');
    expect(facts.map((f) => f.key)).not.toContain('stockLeft');
    for (const f of facts) if (f.key !== 'traffic') expect(f.value, f.key).toBe(NOT_LISTED);
    expect(val(empty, 'traffic')).toBe(NOT_LISTED);
    expect(factText(NOT_LISTED)).toBe(W['fact.notListed']);
  });

  it('an unknown category or score type falls back; a disk group without size or kind says so', () => {
    expect(val({ ...full, category: 'quantum' }, 'category')).toBe(NOT_LISTED);
    expect(listingFacts({ ...full, cpuScoreType: 'other' }).find((f) => f.key === 'score')?.label).toBe(W['fact.score']);
    expect(val({ ...empty, disks: [{ count: 2, gb: null, type: null, iface: null, model: null }] }, 'disks')).toBe(`2 × ${W['value.disk.sizeUnknown']} ${W['value.disk.typeUnknown']}`);
    expect(val({ ...empty, disks: [{ count: 1, gb: 480, type: null, iface: null, model: null }], diskSummary: '1 x 480 GB SAS' }, 'disks')).toBe('480\u00a0GB SAS');
    expect(val({ ...empty, diskSummary: '2 x 1 TB NVMe' }, 'disks')).toBe('2 x 1 TB NVMe');
  });

  it('a disk group whose count is not listed says so, never reads as one disk', () => {
    const unknown = { ...empty, disks: [{ count: null, gb: 480, type: 'SSD', iface: null, model: null }] };
    expect(val(unknown, 'disks')).toBe(`480\u00a0GB SSD, ${W['value.disk.countUnknown']}`);
    expect(val(unknown, 'disks')).not.toBe(val({ ...empty, disks: [{ count: 1, gb: 480, type: 'SSD', iface: null, model: null }] }, 'disks'));
    expect(disksLine(unknown)).toBe(`480\u00a0GB SSD, ${W['value.disk.countUnknown']}`);
  });

  it('a score type or category named like an object property falls back, never reads that property', () => {
    for (const k of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      expect(listingFacts({ ...full, cpuScoreType: k }).find((f) => f.key === 'score')?.label, k).toBe(W['fact.score']);
      expect(val({ ...full, category: k }, 'category'), k).toBe(NOT_LISTED);
    }
  });

  it('a partial row (built without disks or machine kind) lists them as not listed, never crashes or says "not included"', () => {
    const partial = { ...empty } as Partial<FactsInput>;
    delete partial.disks;
    delete partial.isVm;
    const row = partial as FactsInput;
    expect(val(row, 'disks')).toBe(NOT_LISTED);
    expect(val(row, 'machine')).toBe(NOT_LISTED);
    expect(disksLine(row)).toBe('');
  });

  it('offers deliver later, worded in hours or days; the stock rail is instant', () => {
    expect(val({ ...empty, deliveryHours: 1 }, 'delivery')).toBe('About 1 hour after payment');
    expect(val({ ...empty, deliveryHours: 72 }, 'delivery')).toBe('About 3 days after payment');
    expect([isInstant(full), isInstant(empty)]).toEqual([true, false]);
  });
});

describe('one-line words and the promise', () => {
  it('disksLine joins every group; ramLine gives size and type; both are empty when the row says nothing', () => {
    expect(disksLine(full)).toBe('2 × 1.92\u00a0TB NVMe + 4 × 16\u00a0TB HDD');
    expect(disksLine({ disks: [], diskGb: 2000, diskSummary: '2 x 1 TB nvme' })).toBe('2\u00a0TB NVMe');
    expect(disksLine({ disks: [], diskGb: 2880, diskSummary: null })).toBe('2.88\u00a0TB');
    expect(disksLine({ disks: [{ count: 6, gb: 480, type: 'SSD', iface: null, model: null }], diskGb: 2880, diskSummary: null })).toBe('6 × 480\u00a0GB SSD');
    expect(ramLine(full)).toBe('384\u00a0GB DDR5 ECC');
    // Memory keeps its own step: 1,024 GB of memory is 1 TB, where a 1,024 GB disk is 1.02 TB.
    expect(ramLine({ ramGb: 1024, ramType: 'DDR5' })).toBe('1\u00a0TB DDR5');
    expect(disksLine({ disks: [], diskGb: 1024, diskSummary: null })).toBe('1.02\u00a0TB');
    expect([disksLine(empty), ramLine(empty)]).toEqual(['', '']);
  });

  it('locationLine says each place once, city first, and never a datacenter code', () => {
    expect(locationLine({ city: 'Singapore', region: 'Singapore', country: 'SG' })).toBe('Singapore');
    expect(locationLine({ city: 'Falkenstein', region: 'Saxony', country: 'DE' })).toBe('Falkenstein, Saxony, Germany');
    expect(locationLine({ city: 'Falkenstein', region: 'Germany', country: 'DE' })).toBe('Falkenstein, Germany');
    expect(locationLine({ city: 'Helsinki', region: 'helsinki', country: 'FI' })).toBe('Helsinki, Finland');
    expect(locationLine({ city: null, region: 'Virginia', country: 'US' })).toBe('Virginia, United States');
    expect(locationLine({ city: null, region: null, country: null })).toBe('');
    // A region that is only the country's code or its name, in any case, is left out; the country keeps its own name.
    expect(locationLine({ city: 'Frankfurt', region: 'DE', country: 'DE' })).toBe('Frankfurt, Germany');
    expect(locationLine({ city: 'Frankfurt', region: 'germany', country: 'DE' })).toBe('Frankfurt, Germany');
    expect(locationLine({ city: ' Frankfurt ', region: ' de ', country: ' DE ' })).toBe('Frankfurt, Germany');
    expect(listingFacts({ ...full, datacenter: 'sgp1', city: 'Singapore', region: 'Singapore', country: 'SG' }).find((f) => f.key === 'location')!.value).toBe('Singapore');
  });

  describe('a place in the Hub’s language', () => {
    afterEach(() => installLanguage('en', null, []));
    const SG = { city: 'Singapore', region: 'Singapore', country: 'SG' };
    it.each([['de', 'Singapur', 'Deutschland'], ['ja', 'シンガポール', 'ドイツ'], ['ar', 'سنغافورة', 'ألمانيا']])('%s: the country is named in it, a city that is its country too, and no other city', (tag, singapore, germany) => {
      installLanguage(tag, {}, [tag]);
      expect([countryHere('SG'), countryHere('de')]).toEqual([singapore, germany]);
      expect(locationLine(SG)).toBe(singapore);
      expect(locationLine({ city: null, region: null, country: 'SG' })).toBe(singapore);
      expect(locationLine({ city: 'Frankfurt', region: 'Germany', country: 'DE' })).toBe(`Frankfurt, ${germany}`);
      expect([cityHere('Singapore', 'SG'), cityHere(' singapore ', 'sg'), cityHere('Frankfurt', 'DE')]).toEqual([singapore, singapore, 'Frankfurt']);
      // Without its country, or beside another, the name stays as it came.
      expect([cityHere('Singapore', undefined), cityHere('Singapore', 'US'), cityHere(undefined, 'SG'), cityHere(7, 'SG')]).toEqual(['Singapore', 'Singapore', '', '']);
      // Its country: by its code; without one, and in English, the API's own name.
      expect([landHere('Germany', 'DE'), landHere('Singapore', ' SG '), landHere('Germany', undefined), landHere(undefined, undefined)]).toEqual([germany, singapore, 'Germany', '']);
      installLanguage('en', null, []);
      expect(landHere('Hong Kong', 'HK')).toBe('Hong Kong');
      installLanguage(tag, {}, [tag]);
      // The rows a server's place is read from: a computer's, a rental's, a paid plan's.
      expect(computerPresentation({ server: SG }).city).toBe(singapore);
      expect(rentalPresentation({ server: SG }).city).toBe(singapore);
      expect(subscriptionPresentation({ region: SG }).city).toBe(singapore);
      // Comparing and searching stay with the API's English.
      expect(countryName('SG')).toBe('Singapore');
    });
  });

  it('coresLine says cores and threads as the Cores fact does; either alone when the other is not given', () => {
    expect(coresLine({ cores: 16, threads: 32 })).toBe('16\u00a0cores · 32\u00a0threads');
    expect(coresLine({ cores: 16, threads: 32 })).toBe(factText(listingFacts({ ...full, cores: 16, threads: 32 }).find((f) => f.key === 'cores')!.value));
    expect(coresLine({ cores: 4, threads: null })).toBe('4');
    expect(coresLine({ cores: null, threads: 8 })).toBe('8\u00a0threads');
    expect(factText(listingFacts({ ...full, cores: null, threads: 8 }).find((f) => f.key === 'cores')!.value)).toBe('8\u00a0threads');
    expect(coresLine({ cores: null, threads: null })).toBe('');
  });

  it('bandwidthLine: Mbit/s below 1 Gbit/s, Gbit/s from there with at most one decimal', () => {
    expect(bandwidthLine(300)).toBe('300\u00a0Mbit/s');
    expect(bandwidthLine(999)).toBe('999\u00a0Mbit/s');
    expect(bandwidthLine(1000)).toBe('1\u00a0Gbit/s');
    expect(bandwidthLine(1500)).toBe('1.5\u00a0Gbit/s');
    expect(bandwidthLine(2500)).toBe('2.5\u00a0Gbit/s');
    expect(bandwidthLine(10000)).toBe('10\u00a0Gbit/s');
    expect(bandwidthLine(1234)).toBe('1.2\u00a0Gbit/s');
  });

  it('the instant-delivery promise: one label with its asterisk, the footnote and the checkout line from one body', () => {
    expect(instantPromise.label).toBe('Instant delivery*');
    expect(instantPromise.footnote).toBe(`*${W['promise.body']}`);
    expect(instantPromise.review).toBe(`Instant delivery*: ${W['promise.body']}`);
    expect(W['promise.body']).toMatch(/under 15 seconds.*longer than 60 minutes.*voucher/);
  });
});

describe('no IPv6 fact (IPv6 is not part of Hoody)', () => {
  it('a row that says IPv6 yes, no or nothing lists no IPv6 fact, and the words have no IPv6 label', () => {
    for (const ipv6 of [true, false, null]) {
      const row = { ...full, ipv6 } as FactsInput;
      const facts = listingFacts(row);
      expect(facts.map((f) => f.key as string)).not.toContain('ipv6');
      expect(facts.some((f) => /ipv6/i.test(f.label))).toBe(false);
    }
    expect(Object.keys(W).filter((k) => /ipv6/i.test(k))).toEqual([]);
  });
});
