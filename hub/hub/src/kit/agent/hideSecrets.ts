import { scrubSecrets } from './code';

// URL() decodes %XX in a host name and maps full-width letters to ASCII, so a key the written text hides from a scrub can
// surface in the href or the host tooltip: the normalised address is what is checked.
// It also percent-encodes an invisible character inside a key, which the scrub reads past only once decoded. Each run of escapes is
// decoded on its own, never failing: one malformed escape elsewhere must not leave the rest encoded.
// One decoder for every run (a new one per run was most of the cost on text full of escapes), made at the
// first use: a kit module does nothing at load (kitpure).
let utf8: TextDecoder | undefined;
const decodeRun = (run: string): string => (utf8 ??= new TextDecoder()).decode(Uint8Array.from(run.slice(1).split('%'), (h) => parseInt(h, 16)));
// The marked decode, for the key check only, beside the plain one: a run that decodes to a word character just before a key
// (`%41sk%2D…`, "Ask-…") would glue to it, where no key can start, so a zero-width space goes between the two; the scrub reads past
// the break between key characters. Only where a decoded run ending in a word character meets a word
// character: never after an ESC, a 0x9B, an intermediate or a string terminator, where a break would end the
// scrub's reading of an escape inside a key (code.ts INVISIBLE, START's lookbehinds and the READERS: clean's skipEscape/skipCsi and
// stripAnsi). So the only escape it can fall inside is a CSI (ESC [ or C1 0x9B), between two parameter digits or before the final
// byte (`%1B%5B3%31m`): MARKED_ESC is the CSI grammar with breaks allowed there, and the breaks it finds are taken out again.
// It can never follow the ESC itself or sit in a string terminator, and an OSC/DCS body, which the scrub reads past
// whatever it holds, needs no repair. Its repeats never share a character (a break between the parameters and the intermediates
// belongs to the parameters), so a long sequence with no end is read in linear time. The plain decode is checked too
// (decodesToKey).
const RUN_END = '\u200b';
const MARKED_ESC = /(?:\u001b\[|\u009b)[0-?\u200b]*(?:[ -/][ -/\u200b]*)?[@-~]/g;
const WORD_END = /\w$/, WORD_START = /^\w/;
const decoded = (href: string, marked = false): string => {
  const d = href.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run, at: number, all: string) => {
    const r = decodeRun(run);
    return marked && WORD_END.test(r) && WORD_START.test(all.charAt(at + run.length)) ? r + RUN_END : r;
  });
  return marked ? d.replace(MARKED_ESC, (e) => e.replaceAll(RUN_END, '')) : d;
};
// Decoded again while that changes it, at most DECODE_ROUNDS times: a key written %252D (encoded twice) shows after two decodes.
const DECODE_ROUNDS = 4;
/** Whether the text, decoded once or more (DECODE_ROUNDS), shows a key. The text as written is not part of the question. */
export const decodesToKey = (s: string): boolean => {
  let t = s;
  for (let i = 0; i < DECODE_ROUNDS && t.includes('%'); i++) {
    const d = decoded(t);
    if (d === t) return false;
    if (scrubSecrets(d) !== d) return true;
    const seen = decoded(t, true);
    if (seen !== d && scrubSecrets(seen) !== seen) return true;
    t = d;
  }
  return false;
};
/** The text with what decodes to a key shown as [hidden]: a scrub of the written text leaves such a key one decode
 *  away. The smallest part that holds it goes: a word (split at the scrub's own breaks, space, tab and line break), else a line (an
 *  encoded escape sequence the scrub reads past can hold a space), else the whole text (a reader can run a sequence across a
 *  line break). Each part is checked with what its written text shows hidden, so a key written plainly, which the caller's scrub hides
 *  in place, never takes its word, its line or the text with it (a key joined by markup beside an
 *  ordinary escape). The whole text is checked first: text whose escapes decode to no key needs no look at its parts. */
function hideEncoded(s: string): string {
  if (!s.includes('%')) return s;
  const encodedKey = (t: string): boolean => t.includes('%') && decodesToKey(scrubSecrets(t));
  if (!encodedKey(s)) return s;
  const words = s.split(/([ \t\r\n]+)/).map((w) => (encodedKey(w) ? '[hidden]' : w)).join('');
  if (!encodedKey(words)) return words;
  const lines = words.split('\n').map((l) => (encodedKey(l) ? '[hidden]' : l)).join('\n');
  return encodedKey(lines) ? '[hidden]' : lines;
}
/** The text with every key hidden as the Prose hides it: written (scrubSecrets) or percent-encoded (hideEncoded). What a reply gives
 *  away outside the Prose (Copy, what a screen reader is told) goes through it too, so it never holds a key the page hides. */
export function hideSecrets(s: string): string {
  return scrubSecrets(hideEncoded(s));
}
