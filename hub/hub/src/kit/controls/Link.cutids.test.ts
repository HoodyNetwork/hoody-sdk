// autolinkPieces with `cutIds` (a support message): an id hides only itself, so the rest of the message can be read.
// Nothing of the id but its first and last four characters shows, in words or in an address, and no address that holds
// one becomes a link. Without the option, and for an id hidden in any other way, the text is masked whole as before.
import { describe, expect, it } from 'vitest';
import { autolinkPieces, BULLETS, holdsId } from './Link.pure';

const ID = '0123456789abcdef01234567';
const cut = { cutIds: true } as const;

describe('autolinkPieces: cutIds', () => {
  it('cuts the id short and leaves the words around it', () => {
    expect(autolinkPieces(`Computer ${ID} does not start.\nSince monday.`, cut)).toBe('Computer 0123…4567 does not start.\nSince monday.');
    expect(autolinkPieces(`${ID} and ${ID.toUpperCase()}`, cut)).toBe('0123…4567 and 0123…4567');
  });

  it('cuts a longer run of hex digits as one', () => {
    expect(autolinkPieces(`commit ${ID}89abcdef89abcdef`, cut)).toBe('commit 0123…cdef');
  });

  it('keeps a link beside an id', () => {
    expect(autolinkPieces(`${ID}: see https://docs.example.com/start now`, cut)).toEqual([
      '0123…4567: see ', { url: 'https://docs.example.com/start', key: ID.length + 6 }, ' now',
    ]);
  });

  it('never links or cuts an address that holds an id: its host and bullets, or bullets alone when the id is before the path', () => {
    expect(autolinkPieces(`open https://example.com/c/${ID}/x please`, cut)).toBe(`open https://example.com/${BULLETS} please`);
    expect(autolinkPieces(`open https://${ID}-terminal-1.example.com/ please`, cut)).toBe(`open https://${BULLETS} please`);
    expect(autolinkPieces(`open https://user:${ID}@example.com/ please`, cut)).toBe(`open https://${BULLETS} please`);
  });

  it('masks the text whole when an id is split or encoded', () => {
    for (const text of [`key ${ID.slice(0, 12)}\n${ID.slice(12)} here`, `key ${ID.slice(0, 12)}\u200b${ID.slice(12)}`, `see https://example.com/${ID.replace(/a/g, '%61')}`, `${ID} and ${ID.slice(0, 12)}\n${ID.slice(12)}`]) {
      expect({ text, read: autolinkPieces(text, cut) }).toEqual({ text, read: BULLETS });
    }
  });

  it('shows no id in anything it returns', () => {
    for (const text of [`a ${ID} b`, `https://example.com/${ID}`, `https://${ID}.example.com/${ID} ${ID}`, `"https://a"b@${ID}.example.com" ${ID}`]) {
      const read = autolinkPieces(text, cut);
      for (const piece of typeof read === 'string' ? [read] : read) expect(holdsId(typeof piece === 'string' ? piece : piece.url)).toBe(false);
    }
  });

  it('without the option a text that holds an id is masked whole', () => {
    expect(autolinkPieces(`Computer ${ID} does not start.`)).toBe(BULLETS);
  });
});
