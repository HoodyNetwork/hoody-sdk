// hash53 is the one copy of the cyrb53 mixing that the programs page's marks (sandbox/block.ts cyrb53, parts/edit.ts) and
// the scripts page's stored ask ids (writer.ts askIdOf) use. Their values are stored or sent (hold identities, ids in
// storage), so the numbers are pinned byte for byte here, and each page pins its own encoding (programs
// sandbox/settle.test.ts, scripts writer.askid.test.ts).
import { describe, expect, it } from 'vitest';
import { hash53 } from '@core/pure';

const PINNED: ReadonlyArray<readonly [string, string, string, string]> = [
  // text, hex (seed 0, 14 digits), base 36 seed 0, base 36 seed 1
  ['', '0bdcb81aee8d83', 'wvjl67o803', '26c8wzs8fs1'],
  ['null', '15e0da69fcb93a', '1omwfhr5hyy', '2gd2hegyqjs'],
  ['name\nweb', '11d4a53d39e9cc', '1df1lzsehu4', 'klv187hd2b'],
  ['c1\u0000/srv/a.sh\u0000\u0000', '05a8906603d821', 'foki9frf35', '1kxz7105m8r'],
  ['é😀', '016db748ff104e', '3yjaate3wu', '1283a6bp7dr'],
];

describe('hash53', () => {
  it('gives the pinned numbers for seeds 0 and 1', () => {
    for (const [s, hex, b0, b1] of PINNED) {
      expect(hash53(s).toString(16).padStart(14, '0')).toBe(hex);
      expect(hash53(s, 0)).toBe(hash53(s));
      expect(hash53(s, 0).toString(36)).toBe(b0);
      expect(hash53(s, 1).toString(36)).toBe(b1);
      expect(hash53(s)).toBeLessThan(2 ** 53);
    }
  });
});
