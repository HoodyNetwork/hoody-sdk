// crypt/ahead.ts: an envelope whose slow part is done ahead, so that it can be finished without waiting. WebCrypto only
// answers later, and a page that is being left gets no answer any more (cryptStore.ts writes its note with this then).
//
//   - The result is the envelope envelope.ts seal() makes: AES-256-GCM under the slot's key, a fresh 96-bit IV, the same
//     AAD. unseal() opens it, and refuses it when anything in it was changed.
//   - AES-GCM is AES in counter mode plus a check value (GHASH) over the result (NIST SP 800-38D). WebCrypto runs the
//     block cipher ahead, over zeros: that gives the key stream for one IV and the hash key. What is left for seal() is an
//     XOR and the hash, plain arithmetic that needs no key object.
//   - One IV seals one text: seal() answers once and wipes the key stream. Nothing of it is ever stored.
// Nothing here logs.
import { aad, deriveCounterKey, toB64, type Envelope, type Slot } from './envelope';

export interface ReadyEnvelope {
  /** The id of the key it is made under. */
  readonly k: string;
  /** The text sealed, at once. Null when it was used before or the text is longer than the room it was made with (it can
   *  still be used then). */
  seal(text: string): Envelope | null;
}

const BLOCK = 16;

/** The hash key times x^0 ... x^127 in GCM's field, four words each: a product is the XOR of the rows its bits name. */
function hashRows(h: Uint8Array): Int32Array {
  const v = new DataView(h.buffer, h.byteOffset, BLOCK), rows = new Int32Array(512);
  let a = v.getInt32(0), b = v.getInt32(4), c = v.getInt32(8), d = v.getInt32(12);
  for (let i = 0; i < 512; i += 4) {
    rows[i] = a; rows[i + 1] = b; rows[i + 2] = c; rows[i + 3] = d;
    const out = d & 1;
    d = (d >>> 1) | (c << 31);
    c = (c >>> 1) | (b << 31);
    b = (b >>> 1) | (a << 31);
    a = (a >>> 1) ^ (out ? 0xe1000000 : 0);
  }
  return rows;
}

/** GHASH of the parts, each filled up with zeros to whole blocks. */
function ghash(rows: Int32Array, parts: readonly Uint8Array[]): Uint8Array {
  const y = new Int32Array(4);
  for (const part of parts) {
    for (let at = 0; at < part.length; at += BLOCK) {
      for (let j = 0; j < BLOCK; j++) y[j >> 2]! ^= (part[at + j] ?? 0) << (24 - 8 * (j & 3));
      let a = 0, b = 0, c = 0, d = 0;
      for (let bit = 0; bit < 128; bit++) {
        if ((y[bit >> 5]! << (bit & 31)) >= 0) continue;
        const r = bit * 4;
        a ^= rows[r]!; b ^= rows[r + 1]!; c ^= rows[r + 2]!; d ^= rows[r + 3]!;
      }
      y[0] = a; y[1] = b; y[2] = c; y[3] = d;
    }
  }
  const out = new Uint8Array(BLOCK), v = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) v.setInt32(i * 4, y[i]!);
  return out;
}

/** An envelope for slot `s` under base key `keyId`, ready for a text of up to `room` bytes. */
export async function readyEnvelope(base: CryptoKey, s: Slot, keyId: string, room: number): Promise<ReadyEnvelope> {
  const key = await deriveCounterKey(base, s);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12)), first = new Uint8Array(BLOCK);
  first.set(iv);
  first[BLOCK - 1] = 1;
  const run = async (counter: Uint8Array<ArrayBuffer>, length: number) =>
    new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-CTR', counter, length: 32 }, key, new Uint8Array(length)));
  // The first block of the stream covers the check value, the rest the text.
  const [h, stream] = await Promise.all([run(new Uint8Array(BLOCK), BLOCK), run(first, BLOCK + room)]);
  let used = false;
  return {
    k: keyId,
    seal(text) {
      const plain = new TextEncoder().encode(text), n = plain.length;
      if (used || n > room) return null;
      used = true;
      const ct = new Uint8Array(n + BLOCK), extra = aad(s, keyId), lengths = new Uint8Array(BLOCK), v = new DataView(lengths.buffer);
      for (let i = 0; i < n; i++) ct[i] = plain[i]! ^ stream[BLOCK + i]!;
      v.setUint32(4, extra.length * 8);
      v.setUint32(12, n * 8);
      const check = ghash(hashRows(h), [extra, ct.subarray(0, n), lengths]);
      for (let i = 0; i < BLOCK; i++) ct[n + i] = check[i]! ^ stream[i]!;
      stream.fill(0);
      h.fill(0);
      return { v: 1, k: keyId, iv: toB64(iv), ct: toB64(ct) };
    },
  };
}
