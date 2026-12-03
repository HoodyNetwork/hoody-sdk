// Vitest: the RAID 0 note's one rule (listing-facts diskLayout). A whole machine with two drives or more comes with its
// disks as RAID 0; one drive, a virtual machine or a drive set the row does not give whole says nothing. `pair` (two
// drives of one group with a size: a mirror keeps half the space) and `solid` (the kinds, when every one is known and SSD
// or NVMe) gate the note's clauses.
import { describe, expect, it } from 'vitest';
import { diskLayout, type FactsInput } from './listing-facts';

type Row = Pick<FactsInput, 'disks' | 'diskSummary' | 'isVm'>;
const disk = (count: number | null, gb: number | null, type: string | null) => ({ count, gb, type, iface: null, model: null });
const row = (over: Partial<Row>): Row => ({ disks: [], diskSummary: null, isVm: false, ...over });

describe('diskLayout', () => {
  it('two identical NVMe drives: RAID 0, a pair, solid', () => {
    expect(diskLayout(row({ disks: [disk(2, 512, 'NVMe')] }))).toEqual({ raid: 0, drives: 2, pair: true, solid: 'NVMe' });
  });

  it('mixed groups: RAID 0, not a pair, and not solid once an HDD is there', () => {
    expect(diskLayout(row({ disks: [disk(2, 1966, 'NVMe'), disk(2, 8192, 'HDD')] }))).toEqual({ raid: 0, drives: 4, pair: false, solid: null });
    expect(diskLayout(row({ disks: [disk(1, 960, 'SSD'), disk(1, 1920, 'nvme')] }))).toEqual({ raid: 0, drives: 2, pair: false, solid: 'SSD/NVMe' });
  });

  it('four drives of one group: RAID 0, but no claim about the mirrored space', () => {
    expect(diskLayout(row({ disks: [disk(4, 960, 'SSD')] }))).toMatchObject({ drives: 4, pair: false, solid: 'SSD' });
    // Two drives whose size the row does not give: RAID 0, but no claim about the space.
    expect(diskLayout(row({ disks: [disk(2, null, 'SSD')] }))).toMatchObject({ drives: 2, pair: false });
  });

  it('one drive, a virtual machine, or a count the row does not give: nothing to say', () => {
    expect(diskLayout(row({ disks: [disk(1, 512, 'NVMe')] }))).toBeNull();
    expect(diskLayout(row({ disks: [disk(2, 512, 'NVMe')], isVm: true }))).toBeNull();
    expect(diskLayout(row({ disks: [disk(null, 512, 'NVMe')] }))).toBeNull();
    expect(diskLayout(row({ disks: [disk(2, 512, 'NVMe'), disk(null, 512, 'NVMe')] }))).toBeNull();
    expect(diskLayout(row({}))).toBeNull();
    expect(diskLayout(row({ diskSummary: '480 GB SSD' }))).toBeNull();
  });

  it('a kind the row does not name is not solid', () => {
    expect(diskLayout(row({ disks: [disk(2, 512, null)] }))).toMatchObject({ drives: 2, solid: null });
    // The summary never fills a group's kind in: it may name one kind for mixed drives.
    expect(diskLayout(row({ disks: [disk(2, 512, null)], diskSummary: '1 x 512 GB NVMe + 1 x 512 GB' }))).toMatchObject({ solid: null, pair: true });
  });

  it('a row with only its summary: counted from the summary', () => {
    expect(diskLayout(row({ diskSummary: '2 x 1 TB NVMe' }))).toEqual({ raid: 0, drives: 2, pair: true, solid: 'NVMe' });
    expect(diskLayout(row({ diskSummary: '2x1TB SSD' }))).toMatchObject({ drives: 2, pair: true });
    expect(diskLayout(row({ diskSummary: '2 x 1.92 TB NVMe + 2 x 8 TB HDD' }))).toEqual({ raid: 0, drives: 4, pair: false, solid: null });
    expect(diskLayout(row({ diskSummary: '2 x 1 TB NVMe and 1 x 8 TB HDD' }))).toEqual({ raid: 0, drives: 3, pair: false, solid: null });
    // A count with no size: the drives are counted, the space is not claimed.
    expect(diskLayout(row({ diskSummary: '2x NVMe' }))).toEqual({ raid: 0, drives: 2, pair: false, solid: 'NVMe' });
    expect(diskLayout(row({ diskSummary: '1 x 480 GB SAS' }))).toBeNull();
    // A part that names neither a size nor a kind is not a drive group: nothing is said.
    expect(diskLayout(row({ diskSummary: '1 TB NVMe + backup included' }))).toBeNull();
    expect(diskLayout(row({ diskSummary: '1 TB SSD, 1 TB total' }))).toBeNull();
    // A decimal comma is a size, not a separator; "/" separates groups; a size of zero is no size.
    expect(diskLayout(row({ diskSummary: '2 x 1,92 TB NVMe' }))).toEqual({ raid: 0, drives: 2, pair: true, solid: 'NVMe' });
    expect(diskLayout(row({ diskSummary: '2 x 1 TB NVMe / 1 x 8 TB HDD' }))).toEqual({ raid: 0, drives: 3, pair: false, solid: null });
    expect(diskLayout(row({ diskSummary: '2 x 0 GB NVMe' }))).toMatchObject({ drives: 2, pair: false });
  });
});
