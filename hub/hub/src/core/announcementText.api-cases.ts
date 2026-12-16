/**
 * @file One case table for the stored-text rule of a notice's picture `alt` and second-button label, the API's
 * case table for that rule. Data only. The words the API refuses in a notice are checked when it is written, so
 * their rows are not part of this copy.
 *
 * The rule: a stored text is shown only when the write path would store it exactly as it is (one line, NFC, no
 * invisible, format, bidi or control character it would remove or refuse, no surrounding space, not empty; alt at
 * most 200 code points and 800 UTF-8 bytes, label at most 40 code points and 160 bytes). `kept`: shown as
 * stored. `dropped`: the whole picture is dropped (alt), or the label reads null (label). Nothing is ever repaired.
 */

export interface StoredTextCase {
  readonly name: string;
  readonly text: string;
  /** The picture's alt text: kept (picture shown) or dropped (no picture). */
  readonly alt: 'kept' | 'dropped';
  /** The second button's label: kept or dropped (the label reads null, the button stays). */
  readonly label: 'kept' | 'dropped';
}

export const STORED_TEXT_CASES: readonly StoredTextCase[] = [
  // Plain text, scripts and emoji that are kept as written
  { name: "plain words", text: 'Hoody on X: new releases', alt: 'kept', label: 'kept' },
  { name: "emoji ZWJ sequence", text: 'Team 👩\u200d💻', alt: 'kept', label: 'kept' },
  { name: "family emoji (ZWJ)", text: 'Family 👨\u200d👩\u200d👧\u200d👦', alt: 'kept', label: 'kept' },
  { name: "flags", text: 'Flags 🇫🇷🇯🇵', alt: 'kept', label: 'kept' },
  { name: "skin tone modifier", text: 'Wave 👋🏽', alt: 'kept', label: 'kept' },
  { name: "keycap", text: 'Keycap 1\ufe0f\u20e3', alt: 'kept', label: 'kept' },
  { name: "heart with VS16", text: '❤\ufe0f', alt: 'kept', label: 'kept' },
  { name: "subdivision flag (tag sequence)", text: 'Wales 🏴\u{e0067}\u{e0062}\u{e0077}\u{e006c}\u{e0073}\u{e007f}', alt: 'kept', label: 'kept' },
  { name: "Persian with ZWNJ", text: 'می\u200cخواهم', alt: 'kept', label: 'kept' },
  { name: "Hindi with ZWJ", text: 'क\u094d\u200dष', alt: 'kept', label: 'kept' },
  { name: "Arabic", text: 'مرحبا بك', alt: 'kept', label: 'kept' },
  { name: "Hebrew", text: 'שלום', alt: 'kept', label: 'kept' },
  { name: "Latin then Hebrew", text: 'Hoody שלום', alt: 'kept', label: 'kept' },
  { name: "CJK", text: '你好，世界', alt: 'kept', label: 'kept' },
  { name: "Thai", text: 'สว\u0e31สด\u0e35', alt: 'kept', label: 'kept' },
  { name: "precomposed é (NFC)", text: 'Café', alt: 'kept', label: 'kept' },
  { name: "mathematical bold letters", text: '𝐇𝐨𝐨𝐝𝐲', alt: 'kept', label: 'kept' },
  { name: "full-width letters", text: 'Ｈｏｏｄｙ', alt: 'kept', label: 'kept' },
  { name: "ligature", text: 'ﬁne', alt: 'kept', label: 'kept' },
  { name: "two spaces inside", text: 'a  b', alt: 'kept', label: 'kept' },
  { name: "no-break space inside", text: 'a\u00a0b', alt: 'kept', label: 'kept' },
  { name: "narrow no-break space inside", text: '1\u202f000', alt: 'kept', label: 'kept' },
  { name: "ideographic space inside", text: 'a\u3000b', alt: 'kept', label: 'kept' },
  { name: "HTML-like and quotes", text: '<b>"quoted"</b> & \'single\' \\ back', alt: 'kept', label: 'kept' },
  { name: "a URL in the words", text: 'see https://x.com/Hoody_AI', alt: 'kept', label: 'kept' },
  { name: "replacement character", text: 'a�b', alt: 'kept', label: 'kept' },
  // Invisible or format characters the write path removes: the stored text is not what it would store, so dropped
  { name: "soft hyphen inside a word", text: 'Hoo\u00addy', alt: 'dropped', label: 'dropped' },
  { name: "soft hyphen alone", text: '\u00ad', alt: 'dropped', label: 'dropped' },
  { name: "zero-width space", text: 'a\u200bb', alt: 'dropped', label: 'dropped' },
  { name: "byte order mark inside", text: 'a\ufeffb', alt: 'dropped', label: 'dropped' },
  { name: "word joiner", text: 'a\u2060b', alt: 'dropped', label: 'dropped' },
  { name: "ZWJ between Latin letters", text: 'a\u200db', alt: 'dropped', label: 'dropped' },
  { name: "ZWNJ between Latin letters", text: 'a\u200cb', alt: 'dropped', label: 'dropped' },
  { name: "ZWJ at the end", text: 'Team 👩\u200d', alt: 'dropped', label: 'dropped' },
  { name: "ZWNJ at the end", text: 'می\u200c', alt: 'dropped', label: 'dropped' },
  { name: "ZWJ alone", text: '\u200d', alt: 'dropped', label: 'dropped' },
  { name: "combining grapheme joiner", text: 'a\u034fb', alt: 'dropped', label: 'dropped' },
  { name: "variation selector on a letter", text: 'a\ufe00b', alt: 'dropped', label: 'dropped' },
  { name: "Mongolian vowel separator", text: 'a\u180eb', alt: 'dropped', label: 'dropped' },
  { name: "Hangul filler", text: 'a\u3164b', alt: 'dropped', label: 'dropped' },
  { name: "decomposed é (NFD)", text: 'Cafe\u0301', alt: 'dropped', label: 'dropped' },
  // Bidi marks and controls
  { name: "left-to-right mark at the end", text: 'Hoody\u200e', alt: 'dropped', label: 'dropped' },
  { name: "right-to-left mark at the start", text: '\u200fx', alt: 'dropped', label: 'dropped' },
  { name: "Arabic letter mark", text: 'a\u061cb', alt: 'dropped', label: 'dropped' },
  { name: "right-to-left override", text: 'Picture\u202eevil', alt: 'dropped', label: 'dropped' },
  { name: "left-to-right embedding", text: 'a\u202ab', alt: 'dropped', label: 'dropped' },
  { name: "pop directional formatting", text: 'a\u202cb', alt: 'dropped', label: 'dropped' },
  { name: "isolate pair", text: 'a\u2066b\u2069', alt: 'dropped', label: 'dropped' },
  { name: "first strong isolate", text: 'a\u2068b', alt: 'dropped', label: 'dropped' },
  // More than one line, controls, surrounding space, empty
  { name: "line feed", text: 'two\nlines', alt: 'dropped', label: 'dropped' },
  { name: "carriage return", text: 'a\rb', alt: 'dropped', label: 'dropped' },
  { name: "tab", text: 'a\tb', alt: 'dropped', label: 'dropped' },
  { name: "line separator", text: 'a\u2028b', alt: 'dropped', label: 'dropped' },
  { name: "paragraph separator", text: 'a\u2029b', alt: 'dropped', label: 'dropped' },
  { name: "trailing line feed", text: 'text\n', alt: 'dropped', label: 'dropped' },
  { name: "bell", text: 'a\u0007b', alt: 'dropped', label: 'dropped' },
  { name: "NUL", text: 'a\u0000b', alt: 'dropped', label: 'dropped' },
  { name: "escape", text: 'a\u001bb', alt: 'dropped', label: 'dropped' },
  { name: "DEL", text: 'a\u007fb', alt: 'dropped', label: 'dropped' },
  { name: "C1 next line", text: 'a\u0085b', alt: 'dropped', label: 'dropped' },
  { name: "invisible times", text: 'a\u2062b', alt: 'dropped', label: 'dropped' },
  { name: "interlinear annotation anchor", text: 'a\ufff9b', alt: 'dropped', label: 'dropped' },
  { name: "private use", text: 'a\ue000b', alt: 'dropped', label: 'dropped' },
  { name: "lone surrogate", text: 'a\uD800b', alt: 'dropped', label: 'dropped' },
  { name: "noncharacter", text: 'a\ufffeb', alt: 'dropped', label: 'dropped' },
  { name: "lone tag character", text: 'a\u{e0041}b', alt: 'dropped', label: 'dropped' },
  { name: "leading space", text: ' padded', alt: 'dropped', label: 'dropped' },
  { name: "trailing space", text: 'padded ', alt: 'dropped', label: 'dropped' },
  { name: "leading no-break space", text: '\u00a0a', alt: 'dropped', label: 'dropped' },
  { name: "empty", text: '', alt: 'dropped', label: 'dropped' },
  { name: "spaces only", text: '   ', alt: 'dropped', label: 'dropped' },
  // Length: alt 200 code points (800 bytes), label 40 code points (160 bytes)
  { name: "40 letters", text: 'x'.repeat(40), alt: 'kept', label: 'kept' },
  { name: "41 letters", text: 'x'.repeat(41), alt: 'kept', label: 'dropped' },
  { name: "40 é", text: '\u00e9'.repeat(40), alt: 'kept', label: 'kept' },
  { name: "41 é", text: '\u00e9'.repeat(41), alt: 'kept', label: 'dropped' },
  { name: "40 emoji (160 bytes)", text: '😀'.repeat(40), alt: 'kept', label: 'kept' },
  { name: "41 emoji", text: '😀'.repeat(41), alt: 'kept', label: 'dropped' },
  { name: "13 ZWJ sequences (39 code points)", text: '👩\u200d💻'.repeat(13), alt: 'kept', label: 'kept' },
  { name: "10 family emoji and a letter (71 code points)", text: '👨\u200d👩\u200d👧\u200d👦'.repeat(10) + 'x', alt: 'kept', label: 'dropped' },
  { name: "200 letters", text: 'x'.repeat(200), alt: 'kept', label: 'dropped' },
  { name: "201 letters", text: 'x'.repeat(201), alt: 'dropped', label: 'dropped' },
  { name: "200 emoji (800 bytes)", text: '😀'.repeat(200), alt: 'kept', label: 'dropped' },
  { name: "201 emoji", text: '😀'.repeat(201), alt: 'dropped', label: 'dropped' },
  { name: "200 mathematical letters", text: '𝐇'.repeat(200), alt: 'kept', label: 'dropped' },
  { name: "201 mathematical letters", text: '𝐇'.repeat(201), alt: 'dropped', label: 'dropped' },
];
