// ahead.test.ts: an envelope finished without waiting is the one WebCrypto makes: WebCrypto opens it, and only it.
import { describe, expect, it } from 'vitest';
import { readyEnvelope } from './ahead';
import { asEnvelope, deriveSlotKey, newBaseKey, newKeyId, unseal, type Slot } from './envelope';

const S: Slot = { account: 'u1', part: '', key: 'hub.v3.left.' };

describe('an envelope made ready ahead', () => {
  it('opens with WebCrypto at every length around a block and at a large one', async () => {
    const base = await newBaseKey(), id = newKeyId(), k = await deriveSlotKey(base, S);
    for (const n of [0, 1, 15, 16, 17, 31, 32, 33, 1000, 100000]) {
      const text = 'é'.repeat(n >> 1) + 'x'.repeat(n & 1);
      const e = (await readyEnvelope(base, S, id, 100000)).seal(text);
      expect(asEnvelope(JSON.parse(JSON.stringify(e)))).toEqual(e);
      expect(await unseal(k, S, e!), `${n} bytes`).toBe(text);
    }
  });

  it('one changed bit of the text or the check value, another slot or another key id does not open', async () => {
    const base = await newBaseKey(), id = newKeyId(), k = await deriveSlotKey(base, S);
    const e = (await readyEnvelope(base, S, id, 64)).seal('{"n":1}')!;
    const bytes = Uint8Array.from(atob(e.ct), (c) => c.charCodeAt(0));
    for (const at of [0, bytes.length - 1]) {
      const other = bytes.slice();
      other[at]! ^= 1;
      expect(await unseal(k, S, { ...e, ct: btoa(String.fromCharCode(...other)) })).toBeNull();
    }
    expect(await unseal(k, { ...S, account: 'u2' }, e)).toBeNull();
    expect(await unseal(k, S, { ...e, k: newKeyId() })).toBeNull();
  });

  it('seals once; a text over its room is refused and leaves it usable; two never share an IV', async () => {
    const base = await newBaseKey(), id = newKeyId();
    const a = await readyEnvelope(base, S, id, 4), b = await readyEnvelope(base, S, id, 4);
    expect(a.seal('12345')).toBeNull();
    const first = a.seal('1234');
    expect(first).not.toBeNull();
    expect(a.seal('1234')).toBeNull();
    expect(b.seal('1234')!.iv).not.toBe(first!.iv);
  });
});
