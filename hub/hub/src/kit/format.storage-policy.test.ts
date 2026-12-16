// The size unit policy is two settings in format.ts, one per kind of size: disks, storage and file sizes step by 1000
// (STORAGE_STEP), memory steps by 1024 (MEMORY_STEP). Sizes given in GB, sizes given in bytes and the bytes→GB
// conversion a page needs all step by the setting of their kind, so no page decides a unit itself.
import { describe, expect, it } from 'vitest';
import { bytesToGb, bytesToMemoryGb, formatBinaryBytes, formatBytes, formatMemory, formatStorage, storageFormatters } from './format';

describe('kit: one size unit policy per kind', () => {
  it('the storage formatters are the decimal policy', () => {
    const dec = storageFormatters(1000);
    for (const b of [0, 512, 1000 ** 3, 1.5 * 1000 ** 3, 1024 ** 3, 1000 ** 4, 2.5 * 1000 ** 4, 1024 ** 4]) {
      expect(formatBytes(b)).toBe(dec.formatBytes(b));
      expect(bytesToGb(b)).toBe(dec.bytesToGb(b));
    }
    for (const gb of [480, 1000, 1024, 1920, 2048, 2880]) expect(formatStorage(gb)).toBe(dec.formatStorage(gb));
  });
  it('the memory formatters are the binary policy', () => {
    const bin = storageFormatters(1024);
    for (const b of [0, 512, 1000 ** 3, 1024 ** 3, 1.5 * 1024 ** 3, 1024 ** 4, 2.5 * 1024 ** 4]) {
      expect(formatBinaryBytes(b)).toBe(bin.formatBytes(b));
      expect(bytesToMemoryGb(b)).toBe(bin.bytesToGb(b));
    }
    for (const gb of [64, 512, 1000, 1024, 2048]) expect(formatMemory(gb)).toBe(bin.formatStorage(gb));
  });
  it('a disk reads as it is sold: 1,920 GB is 1.92 TB, 2,880 GB is 2.88 TB, 480 GB stays in GB', () => {
    expect(formatStorage(1920)).toBe('1.92 TB');
    expect(formatStorage(2880)).toBe('2.88 TB');
    expect(formatStorage(480)).toBe('480 GB');
    expect(formatStorage(960)).toBe('960 GB');
    expect(formatStorage(3840)).toBe('3.84 TB');
    expect(formatStorage(1000)).toBe('1 TB');
  });
  it('memory keeps its own step: 1,024 GB is 1 TB, never 1.02 TB, and the usual sizes read whole', () => {
    expect(formatMemory(1024)).toBe('1 TB');
    expect(formatMemory(2048)).toBe('2 TB');
    expect(formatMemory(1536)).toBe('1.5 TB');
    for (const gb of [2, 16, 64, 128, 256, 512]) expect(formatMemory(gb)).toBe(`${gb} GB`);
    expect(formatMemory(1000)).toBe('1,000 GB');
    expect(formatMemory(1000, { locale: 'de' })).toBe('1.000 GB');
  });
  it('memory given in bytes reads whole: 2,048 MiB is 2 GB, 512 MiB is 512 MB', () => {
    expect(formatBinaryBytes(2048 * 1024 ** 2)).toBe('2 GB');
    expect(formatBinaryBytes(512 * 1024 ** 2)).toBe('512 MB');
    expect(formatMemory(bytesToMemoryGb(4 * 1024 ** 3))).toBe('4 GB');
  });
  it('a disk given in bytes reads as the same disk given in GB', () => {
    expect(formatBytes(1.92e12)).toBe('1.9 TB');
    expect(formatStorage(bytesToGb(1.92e12))).toBe('1.92 TB');
    expect(formatBytes(480e9)).toBe('480 GB');
    expect(formatStorage(bytesToGb(480e9))).toBe('480 GB');
  });
  for (const step of [1024, 1000]) {
    it(`step ${step}: a size from bytes reads the same through formatStorage and formatBytes`, () => {
      const p = storageFormatters(step);
      for (const b of [step ** 3, 4 * step ** 3, step ** 4, 2 * step ** 4]) expect(p.formatStorage(p.bytesToGb(b))).toBe(p.formatBytes(b));
    });
    it(`step ${step}: used and total converted on one step keep their order and their ratio`, () => {
      const p = storageFormatters(step);
      const total = 10 * 1024 ** 3;
      for (const used of [0, 1, total / 3, total - 1, total]) {
        expect(p.bytesToGb(used)).toBeLessThanOrEqual(p.bytesToGb(total));
        expect(p.bytesToGb(used) / p.bytesToGb(total)).toBeCloseTo(used / total, 12);
      }
      expect(p.bytesToGb(total) / p.bytesToGb(total)).toBe(1);
    });
  }
  it('decimal: one trillion bytes is 1 TB, and 1000 GB is 1 TB', () => {
    const dec = storageFormatters(1000);
    expect(dec.formatStorage(dec.bytesToGb(1e12))).toBe('1 TB');
    expect(dec.formatStorage(1000)).toBe('1 TB');
    expect(dec.formatBytes(1e12)).toBe('1 TB');
  });
  it('binary: 1024 GB is 1 TB and 1000 GB stays in GB', () => {
    const bin = storageFormatters(1024);
    expect(bin.formatStorage(1024)).toBe('1 TB');
    expect(bin.formatStorage(1000)).toBe('1,000 GB');
    expect(bin.formatStorage(bin.bytesToGb(1e12))).toBe('931.3 GB');
  });
});
