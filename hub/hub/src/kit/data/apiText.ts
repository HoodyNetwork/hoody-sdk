// The API's text cleaning (its support_body and support_subject profiles), ported step for step, and the size rules it
// counts on the stored text. One copy for every page whose writes the API cleans this way (Support messages, abuse
// notice replies): a page cannot import another page's logic, so the rule lives here. Pure: no imports.

// ---- A port of the API's single cleaning pass, its steps in the API's order, repeated to a fixed point, at most
// MAX_CLEAN_PASSES.

const LINE_BREAK_RE = /\r\n|[\r\u0085\u2028\u2029]/g;
const C6_NOISE_GLOBAL = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200E\u200F\u2060\u3164\uFEFF\uFFA0\u{E0100}-\u{E01EF}]/gu;
const ZWNJ = 0x200c, ZWJ = 0x200d, VS15 = 0xfe0e, VS16 = 0xfe0f;
const JOINING_SCRIPTS = ['Arabic', 'Syriac', 'Nko', 'Mongolian', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala'];
// Built on first use: a kit module does nothing at load (kitpure.conformance).
let joiningScriptRes: readonly RegExp[] | null = null;
const joiningRes = (): readonly RegExp[] => (joiningScriptRes ??= JOINING_SCRIPTS.map((s) => new RegExp(`\\p{Script_Extensions=${s}}`, 'u')));
const LETTER_OR_MARK_RE = /[\p{L}\p{M}]/u;
const EXT_PICT_RE = /\p{Extended_Pictographic}/u;
const EMOJI_RE = /\p{Emoji}/u;
const EMOJI_MODIFIER_RE = /\p{Emoji_Modifier}/u;
const MONGOLIAN_LETTER_RE = /(?=\p{L})\p{Script_Extensions=Mongolian}/u;
const LINE_SPACE_UNIT_RE = /^[\t\p{Zs}]$/u;
export const MAX_CLEAN_PASSES = 4;

const isC7 = (cp: number): boolean => cp === ZWNJ || cp === ZWJ || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0x180b && cp <= 0x180d) || cp === 0x180f;
const ch = (cp: number | undefined): string => (cp === undefined ? '' : String.fromCodePoint(cp));
const scriptShared = (a: string, b: string): boolean => joiningRes().some((re) => re.test(a) && re.test(b));

function inJoiningScript(cps: readonly number[], i: number): boolean {
  if (i === 0 || i === cps.length - 1) return false;
  const prev = ch(cps[i - 1]), next = ch(cps[i + 1]);
  return LETTER_OR_MARK_RE.test(prev) && LETTER_OR_MARK_RE.test(next) && scriptShared(prev, next);
}
function inEmojiSequence(cps: readonly number[], i: number): boolean {
  if (i === 0 || i === cps.length - 1) return false;
  if (!EXT_PICT_RE.test(ch(cps[i + 1]))) return false;
  const prev = ch(cps[i - 1]);
  if (EXT_PICT_RE.test(prev)) return true;
  return i >= 2 && (cps[i - 1] === VS16 || EMOJI_MODIFIER_RE.test(prev)) && EXT_PICT_RE.test(ch(cps[i - 2]));
}
function cleanContextual(cps: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i] as number;
    if (!isC7(cp)) {
      out.push(cp);
      continue;
    }
    if (cp === ZWJ || cp === ZWNJ) {
      if (cps[i - 1] === cp || cps[i + 1] === cp) continue;
      if (inJoiningScript(cps, i) || (cp === ZWJ && inEmojiSequence(cps, i))) out.push(cp);
      continue;
    }
    if (cp === VS15 || cp === VS16) {
      if (i > 0 && EMOJI_RE.test(ch(cps[i - 1]))) out.push(cp);
      continue;
    }
    if (cp >= 0xfe00 && cp <= 0xfe0d) continue;
    if (i > 0 && MONGOLIAN_LETTER_RE.test(ch(cps[i - 1]))) out.push(cp);
  }
  return out;
}
function trimLineEndSpace(line: string): string {
  let end = line.length;
  while (end > 0 && LINE_SPACE_UNIT_RE.test(line[end - 1] as string)) end--;
  return end === line.length ? line : line.slice(0, end);
}
function trimNewlines(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) === 0x0a) start++;
  while (end > start && text.charCodeAt(end - 1) === 0x0a) end--;
  return text.slice(start, end);
}

/** One cleaning pass, in the server's order. */
export function cleanOnce(input: string, singleLine: boolean): string {
  let text = input.replace(LINE_BREAK_RE, '\n');
  text = text.replace(C6_NOISE_GLOBAL, '');
  text = cleanContextual(Array.from(text, (c) => c.codePointAt(0) as number))
    .map((cp) => String.fromCodePoint(cp))
    .join('');
  text = text.split('\n').map(trimLineEndSpace).join('\n');
  if (singleLine) text = text.trim();
  else text = trimNewlines(text).replace(/\n{4,}/g, '\n\n\n');
  return text.normalize('NFC');
}

/** What the server would store: cleanOnce to a fixed point, at most MAX_CLEAN_PASSES passes. */
export function cleanText(raw: string, singleLine: boolean): string {
  let text = raw;
  for (let pass = 0; pass < MAX_CLEAN_PASSES; pass++) {
    const next = cleanOnce(text, singleLine);
    if (next === text) break;
    text = next;
  }
  return text;
}

/** The real size rules of a field as the API counts them: every line break folded to LF first (CRLF once; a lone CR,
 *  NEL, LINE SEPARATOR and PARAGRAPH SEPARATOR each start a line), then code points, lines and the longest line. */
export function textSize(text: string): { chars: number; lines: number; longestLine: number } {
  const folded = text.replace(LINE_BREAK_RE, '\n');
  const lines = folded === '' ? [] : folded.split('\n');
  return { chars: Array.from(folded).length, lines: lines.length, longestLine: lines.reduce((m, l) => Math.max(m, Array.from(l).length), 0) };
}

/** The longest raw message the API scans (code units): 4x support_body's cleaned byte limit; longer is too_long. */
const BODY_RAW_MAX = 4 * 16000;
/** A message's size as the API measures it: on the text it would store (cleanText: line breaks folded, noise and
 *  line-end space dropped, NFC), so a line that cleaning brings under the limit fits. Past the raw bound the raw
 *  text is measured (over every limit, as the API refuses it before cleaning). */
export function cleanedBodySize(raw: string): { chars: number; lines: number; longestLine: number } {
  return textSize(raw.length > BODY_RAW_MAX ? raw : cleanText(raw, false));
}
