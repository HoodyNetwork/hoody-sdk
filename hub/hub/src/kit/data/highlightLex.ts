// The reading under kit/data/highlight.ts: a list of rules, tried in order at each place, cuts a text into tokens. Every
// character ends up in exactly one token, so the tokens always join back to the text. A pattern is sticky, reads forward
// only, and never looks further back than a fixed number of characters: the time grows with the length of the text.

/** kw keyword, type word, tag or selector · str string · num number · lit true/false/null and variables · com comment ·
 *  key an object key, attribute, property or header name · fn a called or defined name · meta a decorator, directive,
 *  HTTP version or diff hunk line · ins / del an added / removed diff line · punct and text are not coloured. */
export type HlKind = 'kw' | 'str' | 'num' | 'lit' | 'com' | 'key' | 'fn' | 'meta' | 'ins' | 'del' | 'punct' | 'text';

export interface HlToken {
  kind: HlKind;
  text: string;
}

export type Kind = HlKind | ((m: string, src: string, end: number, out: readonly HlToken[]) => HlKind);
/** A rule: its kind, a sticky pattern, and when it may start at `i` (default: anywhere). */
export type Rule = readonly [Kind, RegExp, ((src: string, i: number) => boolean)?];

export function push(out: HlToken[], kind: HlKind, text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.kind === kind && (kind === 'text' || kind === 'punct')) last.text += text;
  else out.push({ kind, text });
}

/** Reads one token at `i` into `out` and gives the place after it. A character no rule takes is plain text. */
export function step(src: string, i: number, rules: readonly Rule[], out: HlToken[]): number {
  for (const [kind, re, when] of rules) {
    if (when && !when(src, i)) continue;
    re.lastIndex = i;
    const m = re.exec(src);
    if (m && m[0].length > 0) {
      const end = i + m[0].length;
      push(out, typeof kind === 'function' ? kind(m[0], src, end, out) : kind, m[0]);
      return end;
    }
  }
  push(out, 'text', src[i]!);
  return i + 1;
}

export function lex(src: string, rules: readonly Rule[], out: HlToken[] = []): HlToken[] {
  for (let i = 0; i < src.length; ) i = step(src, i, rules, out);
  return out;
}

/** The token before the white space that ends `out`. Only a short white-space token is looked through: a text token
 *  grows by merging, and testing a long one at every word would make the reading quadratic. */
export function lastWord(out: readonly HlToken[]): HlToken | undefined {
  const last = out[out.length - 1];
  if (last && last.kind === 'text' && last.text.length <= 64 && /^\s+$/.test(last.text)) return out[out.length - 2];
  return last;
}

/** Whether `re` (sticky) matches at `end`. */
export const at = (re: RegExp, src: string, end: number) => ((re.lastIndex = end), re.test(src));

export const FOLLOWED_BY_PAREN = /\s*\(/y;
export const SPACE: Rule = ['text', /\s+/y];
export const DQ = /"(?:[^"\\\n]|\\.)*"?/y;
export const SQ = /'(?:[^'\\\n]|\\.)*'?/y;

/** Only blanks stand between `i` and the start of its line. The look-back stops after 200 characters. */
export function lineStart(src: string, i: number): boolean {
  for (let j = i - 1, n = 0; n < 200; j--, n++) {
    if (j < 0 || src[j] === '\n') return true;
    if (src[j] !== ' ' && src[j] !== '\t') return false;
  }
  return false;
}
/** `i` is the first character of its line. */
export const column0 = (src: string, i: number) => i === 0 || src[i - 1] === '\n';
/** A blank, a line break or nothing stands before `i`. */
export const afterSpace = (src: string, i: number) => i === 0 || /\s/.test(src[i - 1]!);

/** A word list as a set. */
export const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));
