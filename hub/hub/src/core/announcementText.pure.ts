/**
 * The API's stored-text rule for a notice's picture alt text and second-button label, checked on read. A stored
 * text is shown only when the API's write path would store it exactly as it is: one line, NFC, no control,
 * bidi, tag, private-use or noncharacter it refuses, no invisible character it removes (a joiner or variation
 * selector is kept only in the narrow places the write path keeps it), no surrounding space, something visible,
 * and within the field's code-point and UTF-8 byte limits. Anything else reads null: the text is never repaired.
 * The words the API refuses in a notice are checked when it is written, never here. This follows the API's
 * single-line plain-text rule and its notice checks; announcementText.api-cases.ts is the API's case table for
 * this rule, and the tests run every row of it through this module and through the notice read path.
 */

export type StoredTextField = 'alt' | 'label';

/** Per field: at most this many code points and UTF-8 bytes. */
export const STORED_TEXT_LIMITS: Readonly<Record<StoredTextField, Readonly<{ codePoints: number; bytes: number }>>> = Object.freeze({
  alt: Object.freeze({ codePoints: 200, bytes: 800 }),
  label: Object.freeze({ codePoints: 40, bytes: 160 }),
});

const MAX_MARKS_PER_CLUSTER = 8;
const MAX_CODE_POINTS_PER_CLUSTER = 32;
const MAX_CLEAN_PASSES = 4;

const ZWNJ = 0x200c;
const ZWJ = 0x200d;
const VS15 = 0xfe0e;
const VS16 = 0xfe0f;
const TAG_CANCEL = 0xe007f;
const BLACK_FLAG = 0x1f3f4;

/** Every line-ending form, folded to LF before anything else (NEL is the one C1 control read as a line break). */
const LINE_BREAK_RE = /\r\n|[\r\u0085\u2028\u2029]/g;
/** Invisible copy-paste debris the write path removes everywhere. */
const NOISE_RE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200E\u200F\u2060\u3164\uFEFF\uFFA0\u{E0100}-\u{E01EF}]/u;
const NOISE_GLOBAL = new RegExp(NOISE_RE.source, 'gu');

/** Scripts in which ZWJ / ZWNJ between two letters or marks are kept. */
const JOINING_SCRIPT_RES = [
  'Arabic', 'Syriac', 'Nko', 'Mongolian', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil',
  'Telugu', 'Kannada', 'Malayalam', 'Sinhala',
].map((s) => new RegExp(`\\p{Script_Extensions=${s}}`, 'u'));

const LETTER_OR_MARK_RE = /[\p{L}\p{M}]/u;
const EXT_PICT_RE = /\p{Extended_Pictographic}/u;
const EMOJI_RE = /\p{Emoji}/u;
const EMOJI_MODIFIER_RE = /\p{Emoji_Modifier}/u;
const MONGOLIAN_LETTER_RE = /(?=\p{L})\p{Script_Extensions=Mongolian}/u;

const C0_REFUSED_RE = /[\u0001-\u0008\u000B\u000C\u000E-\u001A\u001C-\u001F]/u;
const C1_REFUSED_RE = /[\u007F\u0080-\u0084\u0086-\u009F]/u;
/** Tag characters are allowed only inside the three subdivision flags (England, Scotland, Wales). */
const SUBDIVISION_FLAG_RE = /\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}/gu;
const PRIVATE_USE_RE = /\p{Co}/u;
const NONCHARACTER_RE = /\p{Noncharacter_Code_Point}/u;
const FORMAT_OR_IGNORABLE_RE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/u;
const MARK_RE = /\p{M}/u;
/** Visible means a letter, number, punctuation or symbol that does not render as blank space. */
const VISIBLE_RE = /(?![\u2800\uFFFC\u{1D159}\u115F\u1160\u3164\uFFA0])[\p{L}\p{N}\p{P}\p{S}]/u;
const LINE_SPACE_UNIT_RE = /^[\t\p{Zs}]$/u;
/** One line: a tab, CR, LF, U+2028 or U+2029 anywhere is refused before any trim. */
const NOT_ONE_LINE_RE = /[\t\r\n\u2028\u2029]/;

const isSurrogate = (cp: number): boolean => cp >= 0xd800 && cp <= 0xdfff;
const isJoinerOrSelector = (cp: number): boolean => cp === ZWNJ || cp === ZWJ || (cp >= 0xfe00 && cp <= 0xfe0f)
  || (cp >= 0x180b && cp <= 0x180d) || cp === 0x180f;
const isNoise = (cp: number): boolean => NOISE_RE.test(String.fromCodePoint(cp));
const isTag = (cp: number): boolean => cp >= 0xe0020 && cp <= TAG_CANCEL;
const isBidi = (cp: number): boolean => (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
const isInvisibleRefused = (cp: number, ch: string): boolean =>
  FORMAT_OR_IGNORABLE_RE.test(ch) && !isNoise(cp) && !isJoinerOrSelector(cp) && !isBidi(cp) && !isTag(cp);

const codePointsOf = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0) ?? 0);
const fromCodePoints = (cps: readonly number[]): string => cps.map((cp) => String.fromCodePoint(cp)).join('');
const utf8Bytes = (cp: number): number => (isSurrogate(cp) ? 3 : cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);

/** Indices of the tag characters that belong to one of the three subdivision flags. */
function flagTagIndices(cps: readonly number[]): Set<number> {
  const allowed = new Set<number>();
  for (let i = 0; i < cps.length; i++) {
    if (cps[i] !== BLACK_FLAG) continue;
    const window = fromCodePoints(cps.slice(i, i + 7));
    SUBDIVISION_FLAG_RE.lastIndex = 0;
    const m = SUBDIVISION_FLAG_RE.exec(window);
    if (m && m.index === 0) for (let k = 1; k < 7; k++) allowed.add(i + k);
  }
  return allowed;
}

/** True when a character the write path refuses is present. */
function refusedCharacter(cps: readonly number[]): boolean {
  const any = (pred: (cp: number, ch: string, i: number) => boolean): boolean =>
    cps.some((cp, i) => pred(cp, String.fromCodePoint(cp), i));
  if (any((cp, ch) => isSurrogate(cp) || cp === 0 || cp === 0x1b || C0_REFUSED_RE.test(ch) || C1_REFUSED_RE.test(ch) || isBidi(cp))) return true;
  if (any((cp, ch) => !isSurrogate(cp) && isInvisibleRefused(cp, ch))) return true;
  if (cps.some(isTag)) {
    const allowed = flagTagIndices(cps);
    if (any((cp, _ch, i) => isTag(cp) && !allowed.has(i))) return true;
  }
  return any((cp, ch) => !isSurrogate(cp) && (PRIVATE_USE_RE.test(ch) || NONCHARACTER_RE.test(ch)));
}

let graphemes: Intl.Segmenter | undefined;

/** True when one grapheme cluster holds more than 8 marks or more than 32 code points. */
function combiningFlood(text: string): boolean {
  graphemes ??= new Intl.Segmenter('und', { granularity: 'grapheme' }); // made at the first use: the module does nothing at load
  for (const { segment } of graphemes.segment(text)) {
    const cps = Array.from(segment);
    if (cps.length > MAX_CODE_POINTS_PER_CLUSTER || cps.filter((c) => MARK_RE.test(c)).length > MAX_MARKS_PER_CLUSTER) return true;
  }
  return false;
}

/** True when the cleaned text breaks the one-line, visible or length rule of the field. */
function badShape(cps: readonly number[], text: string, field: StoredTextField): boolean {
  if (cps.includes(0x0a)) return true;
  if (!VISIBLE_RE.test(text)) return true;
  const lim = STORED_TEXT_LIMITS[field];
  if (cps.length > lim.codePoints) return true;
  return cps.reduce((n, cp) => n + utf8Bytes(cp), 0) > lim.bytes;
}

/** The character at index i, or '' outside the text (which no character class matches). */
const charAt = (cps: readonly number[], i: number): string => {
  const cp = cps[i];
  return cp === undefined ? '' : String.fromCodePoint(cp);
};

const scriptShared = (a: string, b: string): boolean => JOINING_SCRIPT_RES.some((re) => re.test(a) && re.test(b));

/** Between two letters or marks of one joining script. */
function inJoiningScript(cps: readonly number[], i: number): boolean {
  if (i === 0 || i === cps.length - 1) return false;
  const prev = charAt(cps, i - 1);
  const next = charAt(cps, i + 1);
  return LETTER_OR_MARK_RE.test(prev) && LETTER_OR_MARK_RE.test(next) && scriptShared(prev, next);
}

/** Inside an emoji ZWJ sequence: a pictograph, an optional VS16 or skin-tone modifier, ZWJ, a pictograph. */
function inEmojiSequence(cps: readonly number[], i: number): boolean {
  if (i === 0 || i === cps.length - 1) return false;
  if (!EXT_PICT_RE.test(charAt(cps, i + 1))) return false;
  const prev = charAt(cps, i - 1);
  if (EXT_PICT_RE.test(prev)) return true;
  return i >= 2 && (cps[i - 1] === VS16 || EMOJI_MODIFIER_RE.test(prev)) && EXT_PICT_RE.test(charAt(cps, i - 2));
}

/** Joiners and selectors kept only in their narrow contexts, removed everywhere else. */
function cleanContextual(cps: readonly number[]): number[] {
  const out: number[] = [];
  for (const [i, cp] of cps.entries()) {
    if (!isJoinerOrSelector(cp)) { out.push(cp); continue; }
    if (cp === ZWJ || cp === ZWNJ) {
      // A run of two or more of the same joiner goes as a whole.
      if (cps[i - 1] === cp || cps[i + 1] === cp) continue;
      if (inJoiningScript(cps, i) || (cp === ZWJ && inEmojiSequence(cps, i))) out.push(cp);
      continue;
    }
    if (cp === VS15 || cp === VS16) {
      if (i > 0 && EMOJI_RE.test(charAt(cps, i - 1))) out.push(cp);
      continue;
    }
    if (cp >= 0xfe00 && cp <= 0xfe0d) continue;
    // A Mongolian free variation selector is kept once, directly after a Mongolian letter.
    if (i > 0 && MONGOLIAN_LETTER_RE.test(charAt(cps, i - 1))) out.push(cp);
  }
  return out;
}

function trimLineEndSpace(line: string): string {
  let end = line.length;
  while (end > 0 && LINE_SPACE_UNIT_RE.test(line.charAt(end - 1))) end--;
  return end === line.length ? line : line.slice(0, end);
}

/** One cleaning pass, in the write path's order: line endings, debris, joiners, line-end space, trim, NFC. */
function cleanOnce(input: string): string {
  let text = input.replace(LINE_BREAK_RE, '\n');
  text = text.replace(NOISE_GLOBAL, '');
  text = fromCodePoints(cleanContextual(codePointsOf(text)));
  text = text.split('\n').map(trimLineEndSpace).join('\n');
  text = text.trim();
  return text.normalize('NFC');
}

/** What the write path stores for this single-line field, or null when it refuses the text. */
function cleanedForStore(raw: string, field: StoredTextField): string | null {
  if (raw.length > 4 * STORED_TEXT_LIMITS[field].bytes) return null;
  if (refusedCharacter(codePointsOf(raw)) || combiningFlood(raw)) return null;
  let text = raw;
  for (let pass = 0; pass < MAX_CLEAN_PASSES; pass++) {
    const next = cleanOnce(text);
    if (next === text) break;
    text = next;
  }
  const cps = codePointsOf(text);
  if (refusedCharacter(cps) || combiningFlood(text) || badShape(cps, text, field)) return null;
  if (cleanOnce(text) !== text) return null;
  return text;
}

/** The stored alt text or label exactly as stored, when the API's write path would store it unchanged; else null. */
export function storedAnnouncementText(v: unknown, field: StoredTextField): string | null {
  if (typeof v !== 'string' || NOT_ONE_LINE_RE.test(v)) return null;
  const cleaned = cleanedForStore(v.trim(), field);
  if (cleaned === null) return null;
  const text = cleaned.trim();
  if (text === '') return null;
  return text === v ? v : null;
}
