// The space before a computer's sign in a sentence ("Apps on [sign] atlas"). A space of the text is 2 to 4 px wide, by size and weight,
// and the sign keeps 5 px to the name after it, so the sign seemed to belong to the word before it. Both sides are the same width now
// (ComputerLink.module.css). It stays a space: it is read, copied and wrapped as one, and a sentence without one there (Japanese, or the
// sign first) gets none. useStringParts does it by itself; a sentence put together by hand is put together by sentence().
import { createElement, Fragment, type ReactElement, type ReactNode } from 'react';

/** The parts that start with a computer's sign. ComputerLink enters itself; the terminal's has no sign and does not. */
export const signStarts = new WeakSet<object>();
/** A part that begins with another part (the names of several computers begin with a ComputerLink). */
export const startsAs = new WeakMap<object, object>();

const startsWithSign = (part: ReactElement): boolean =>
  typeof part.type === 'function' && signStarts.has(startsAs.get(part.type) ?? part.type) && (part.props as { sign?: boolean }).sign !== false;

/** The words before `part`, their last space as wide as the one after its sign. Without a sign the words as they are. */
export const beforeSign = (words: string, part: ReactElement): ReactNode[] =>
  words.endsWith(' ') && startsWithSign(part) ? [words.slice(0, -1), createElement('span', { 'data-sign-gap': '' }, ' ')] : [words];

/** A sentence of words and parts, each space before a computer's sign as wide as the one after it. */
export function sentence(...pieces: readonly (string | ReactElement)[]): ReactElement {
  return createElement(Fragment, null, ...pieces.flatMap((piece, i): ReactNode[] => {
    const next = pieces[i + 1];
    return typeof piece === 'string' && typeof next === 'object' ? beforeSign(piece, next) : [piece];
  }));
}
