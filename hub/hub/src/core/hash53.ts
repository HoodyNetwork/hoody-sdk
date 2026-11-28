// hash53.ts: the Hub's one short, non-cryptographic text hash (cyrb53, 53 bits). Pages keep their own input and output
// encoding (a hold mark in hex, a stored id in base 36); the mixing lives only here.
//   - hash53(s, seed?) gives the 53-bit number; equal text and seed give an equal number in every runtime (UTF-16 code
//     units, Math.imul).
// Not a security property: it tells sends and places apart, it never protects anything.

/** cyrb53 of `s` with `seed` (0 when omitted), as a number below 2^53. */
export function hash53(s: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
