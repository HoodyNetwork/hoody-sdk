// The address field against the shared table of local parts (testdata/email-local-parts.json, the same file the API
// and the mail shim test against). The Hub checks only what it can know for every domain, and this test pins what
// really leaves the field for each refused row that holds a character outside printable ASCII:
//   - a no-break space at the edge is a separator here (as any white space is), so the field strips it and only the
//     clean address leaves it; the raw value is never sent. The API and the shim refuse raw no-break space sent as
//     typed; the Hub never sends it.
//   - a space or a line break inside cuts the entry in two, so the raw value never leaves the field as one address.
//   - any other character outside printable ASCII (an accented, Cyrillic or full-width letter, the Kelvin sign, the
//     long s, a capital I with a dot, a zero-width space) stays in one entry, and that entry is never a valid chip.
// Which ASCII local parts a domain takes is the API's answer (its refusal is shown next to the field), so the table's
// other refused rows are not asserted here. The allowed rows are all valid chips, and so are three addresses the field
// leaves to the API: ab__cd and alice+x at a Hoody domain (Hoody's own mailbox names take both), and ab__cd at an
// outside domain (two signs in a row, which the API refuses there).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isMailAddress, splitAddresses } from './AddressListField.pure';

const FILE = join(import.meta.dirname, 'testdata', 'email-local-parts.json');
const SHA256 = '55ebfbc72ea7a15b4b19a08d4bc540e86d165950e93d66e97005372422ed5d30';
const RAW = readFileSync(FILE);
const DOMAIN = '@ext.example';

interface Row { local: string; why: string }
const TABLE = JSON.parse(RAW.toString('utf8')) as { refused: Row[]; allowed: Row[] };

/** A character outside printable ASCII (U+0021..U+007E): a space, a control character or any non-ASCII letter. */
const notPrintable = (s: string) => [...s].some((c) => c.codePointAt(0)! < 0x21 || c.codePointAt(0)! > 0x7e);

/** The rows the field cuts or strips, and exactly what leaves the field for each. */
const SEPARATED: Record<string, string[]> = {
  ' ab': [`ab${DOMAIN}`],
  'a b': ['a', `b${DOMAIN}`],
  'a\r\nb': ['a', `b${DOMAIN}`],
};

/** The rows that must stay one entry and never be a valid chip (at least these). */
const KEPT_WHOLE = ['café', 'аdmin', 'ａb', 'Kate', 'ſam', 'İlker', 'a​b'];

describe('the address field and the shared local-part table', () => {
  it('reads the table this test was written against', () => {
    expect(createHash('sha256').update(RAW).digest('hex')).toBe(SHA256);
  });

  const outside = TABLE.refused.filter((r) => notPrintable(r.local));

  it('strips a no-break space at the edge and cuts at a space or line break: the raw value never leaves the field', () => {
    const rows = outside.filter((r) => r.local in SEPARATED);
    expect(rows.map((r) => r.local).sort()).toEqual(Object.keys(SEPARATED).sort());
    for (const r of rows) {
      const left = splitAddresses(`${r.local}${DOMAIN}`);
      expect({ why: r.why, left }).toEqual({ why: r.why, left: SEPARATED[r.local] });
      expect(left).not.toContain(`${r.local}${DOMAIN}`);
    }
  });

  it('keeps any other character outside printable ASCII in one entry that is never a valid chip', () => {
    const rows = outside.filter((r) => !(r.local in SEPARATED));
    expect(rows.length).toBeGreaterThanOrEqual(KEPT_WHOLE.length);
    for (const local of KEPT_WHOLE) expect(rows.map((r) => r.local)).toContain(local);
    for (const r of rows) {
      const address = `${r.local}${DOMAIN}`;
      expect({ why: r.why, left: splitAddresses(address), valid: isMailAddress(address) }).toEqual({ why: r.why, left: [address], valid: false });
    }
  });

  it('takes every allowed row', () => {
    expect(TABLE.allowed.length).toBeGreaterThanOrEqual(11);
    for (const r of TABLE.allowed) {
      const address = `${r.local}${DOMAIN}`;
      expect({ why: r.why, left: splitAddresses(address), valid: isMailAddress(address) }).toEqual({ why: r.why, left: [address], valid: true });
    }
  });

  it.each(['ab__cd@hoody.com', 'alice+x@hoody.com', 'ab__cd@ext.example'])('leaves %s to the API (a valid chip)', (address) => {
    expect(isMailAddress(address)).toBe(true);
  });
});
