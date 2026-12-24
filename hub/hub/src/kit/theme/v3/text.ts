// The data-not-code text rule of HubTheme v3: ONE shared
// matcher, exported by the reader, which the designer calls rather than matching itself. It applies to SUPPLIED text
// only (a theme's name, reason, label texts and string block parameters); the Hub's own catalogue strings, including
// their {{name}} interpolation templates, are never run through it. Pure: nothing runs at load. Invisible characters
// in the vectors are made from their code points (kit/theme census: no file holds one raw).

export type CodeLikeCode = 'markup' | 'scheme' | 'css';
export interface CodeLike {
  code: CodeLikeCode;
  /** Index (UTF-16 units) in the FOLDED copy (foldForMatch), where the refused pattern starts. */
  at: number;
}

/** Removed from the matching copy: controls, format characters (zero-width space/joiners, soft hyphen, BOM, bidi
 *  marks) and every default-ignorable code point. Spaces are kept, so "Data: usage" stays two words. */
const STRIP = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** The matching copy: NFKC, then lower case, then STRIP. The stored text is never changed. */
export function foldForMatch(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(STRIP, '');
}

/** (a) Markup: `<` followed by a letter, `/`, `!` or `?`. "5 < 6" passes. */
const MARKUP = /<[\p{L}/!?]/u;
/** (b) A known scheme at the start or after a non-letter, then `:` and a non-space character. */
const SCHEME = /(?<![\p{L}])(?:javascript|vbscript|data|https?|file|blob|ftp):(?=\S)/u;
/** (b') javascript: and vbscript: are refused whatever follows the colon (a space, nothing). */
const SCRIPT_SCHEME = /(?<![\p{L}])(?:javascript|vbscript):/u;
/** (c) CSS that loads or evaluates: url(, @import, expression(, image-set( (also inside -webkit-image-set(). */
const CSS = /url\(|@import|expression\(|image-set\(/u;

/** The first code-like pattern in `s` (by position), or null. Bare `{` `}` and `//` are allowed: prose uses them. */
export function isCodeLikeText(s: string): CodeLike | null {
  const f = foldForMatch(s);
  const hits: CodeLike[] = [];
  const m1 = MARKUP.exec(f);
  if (m1) hits.push({ code: 'markup', at: m1.index });
  const m2 = SCHEME.exec(f);
  if (m2) hits.push({ code: 'scheme', at: m2.index });
  const m3 = SCRIPT_SCHEME.exec(f);
  if (m3) hits.push({ code: 'scheme', at: m3.index });
  const m4 = CSS.exec(f);
  if (m4) hits.push({ code: 'css', at: m4.index });
  if (!hits.length) return null;
  return hits.reduce((a, b) => (b.at < a.at ? b : a));
}

/** A zero-width space and a soft hyphen, made from their code points. */
const ZWSP = String.fromCharCode(0x200b);
const SHY = String.fromCharCode(0xad);

/** The shared vectors: the reader's tests and the designer's plants use these lists. */
export const TEXT_REFUSAL_CASES: { readonly refused: readonly string[]; readonly accepted: readonly string[] } = {
  refused: [
    '<script>alert(1)</script>',
    '<img src=x>',
    '</div>',
    '<!-- x -->',
    '<?xml version="1.0"?>',
    'Hi <b>there</b>',
    '＜script＞', // fullwidth < >
    '＜ｓｃｒｉｐｔ', // fullwidth <script
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'javascript: alert(1)',
    'javascript:',
    'vbscript:msgbox',
    'vbscript: x',
    'ｊａｖａｓｃｒｉｐｔ：alert(1)', // fullwidth javascript:
    `java${ZWSP}script:alert(1)`, // zero-width space inside the scheme
    `java${SHY}script:alert(1)`, // soft hyphen inside the scheme
    'java\nscript:alert(1)', // a control inside the scheme
    'data:text/html,<b>x</b>',
    'data:image/png;base64,AAAA',
    'https://example.org',
    'http://x',
    'HTTPS://X',
    'see https://example.org',
    '(https://example.org)',
    'file:///etc/passwd',
    'blob:https://x/1',
    'ftp://x',
    '1https://x',
    'url(https://x)',
    'URL(x)',
    'background: url(x)',
    '@import "x"',
    '@IMPORT x',
    'expression(alert(1))',
    'image-set("x" 1x)',
    '-webkit-image-set("x" 1x)',
    'ｕｒｌ（x)', // fullwidth url(
  ],
  accepted: [
    'Data: usage',
    'File: notes',
    'Profile:',
    'Metadata:',
    'and/or',
    'a{b}',
    '{ }',
    '5 < 6',
    'a < b',
    'https support',
    'https',
    'HTTPS',
    'Open file',
    'Files',
    'Data',
    'Data:',
    'Blob store',
    'FTP server',
    'Ports & aliases',
    'Mail // inbox',
    '//',
    'Notes: today',
    'Time 10:30',
    'Ratio 16:9',
    'Bots: 3 waiting',
    'Programs',
    'Computers',
    'Keys (API)',
    'Import settings',
    'URL shortener',
    'Expression',
    'Image set',
    'Billing & plans',
    'Use the theme’s arrangement',
    'ملفات', // Arabic "files"
    'ファイル', // Japanese "file"
  ],
};
