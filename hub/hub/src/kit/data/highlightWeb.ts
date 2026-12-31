// The languages of a web page for kit/data/highlight.ts, which hold one another: HTML (also XML, SVG, Vue and Svelte) with
// CSS in <style> and a script in <script>, JavaScript and TypeScript with JSX, CSS with SCSS and Less, JSON, and Markdown
// with its fenced blocks. Each function adds tokens to `out` that join back to exactly `src`, also when `src` is broken or
// half written.
import { DQ, FOLLOWED_BY_PAREN, SPACE, SQ, at, lex, push, step, words, type HlToken, type Rule } from './highlightLex';

// JSON: a string followed by `:` is a key. Comments are read too (settings files have them).
const FOLLOWED_BY_COLON = /\s*:/y;
export const JSON_RULES: readonly Rule[] = [
  SPACE,
  [(_m, src, end) => (at(FOLLOWED_BY_COLON, src, end) ? 'key' : 'str'), DQ],
  ['num', /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y],
  ['lit', /(?:true|false|null)(?![\w$])/y],
  ['com', /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ['punct', /[{}[\],:]/y],
];

// JavaScript and TypeScript.
const JS_KW = words(
  'async await break case catch class const continue debugger default delete do else export extends finally for from ' +
    'function get if import in instanceof let new of return set static super switch this throw try typeof var void while ' +
    'with yield as declare enum implements interface keyof namespace private protected public readonly satisfies type ' +
    'any bigint boolean never number object string symbol unknown',
);
const JS_LIT = words('true false null undefined NaN Infinity');
// Words that are names as often as keywords: a `/` after one divides.
const JS_NAMES = words('this super any bigint boolean never number object string symbol unknown type from get set async declare namespace readonly');
// `type:` in an object names a property; `default:` ends a case, and `a ? this : b` names nothing.
const NAMES_A_KEY = /\??[ \t]*:/y;
const afterQuestion = (src: string, i: number): boolean => {
  let j = i - 1;
  while (j >= 0 && i - j < 64 && /\s/.test(src[j]!)) j--;
  return src[j] === '?';
};
const JS_RULES: readonly Rule[] = [
  SPACE,
  ['com', /\/\/[^\n]*/y],
  ['com', /\/\*[\s\S]*?(?:\*\/|$)/y],
  ['str', SQ],
  ['str', DQ],
  ['str', /`(?:[^`\\]|\\[\s\S])*`?/y],
  ['meta', /@[A-Za-z_$][\w$.]*/y],
  [
    (m, src, end) => {
      const member = src[end - m.length - 1] === '.' && src[end - m.length - 2] !== '.';
      if (!member && JS_KW.has(m) && (m === 'default' || !at(NAMES_A_KEY, src, end) || afterQuestion(src, end - m.length))) return 'kw';
      if (!member && JS_LIT.has(m)) return 'lit';
      return at(FOLLOWED_BY_PAREN, src, end) ? 'fn' : 'text';
    },
    /[A-Za-z_$][\w$]*/y,
  ],
  ['num', /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)n?(?![\w$])/y],
  // A digit run that is not a number (`9a`) is taken whole as text, so the number rule never retries each of its digits.
  ['text', /\d[\w$]*/y],
  ['punct', /[{}()[\];,.:?=<>+\-*/%!&|^~@#]/y],
];
// Bounded: an unclosed one is given up after 300 characters.
const JS_REGEX = /\/(?![*/])(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.){0,300}\]){1,300}\/[a-z]*/y;
const JSX_START = /<(?:(?=>)|[A-Za-z][\w.:-]*(?=[\s/>]|$))/y;
// `<T>(x: T)`, `<T, U>`, `<T extends …>` and an old-style cast are types, not elements.
const TS_GENERIC = /<(?:(?:const\s+)?[A-Z]\w*(?:\s+extends\b|\s*[,=]|>\s*\()|(?:string|number|boolean|any|unknown|const|void|object)>)/y;
const JSX_TAG = /<\/?([A-Za-z][\w.:-]*)?/y;
const JSX_TAG_END = /\/?>/y;
// A closing tag whose element began outside the text (a part of a file, a hunk of a diff).
const JSX_CLOSE = /<\/(?:[A-Za-z][\w.:-]*)?\s*>/y;
const JSX_REST: readonly Rule[] = [SPACE, ['str', /"[^"]*"?|'[^']*'?/y], ['key', /[^\s={}"'<>/]+/y], ['punct', /[=/<}]/y]];
const JSX_TEXT = /[^<{]+/y;

/** Where the reading of a script stands: in code, counting its braces, or in an element: in a tag or in its text. */
type Level = { braces: number } | { open: number; tag: boolean; closing: boolean };

export function jsTokens(src: string, out: HlToken[], ts = false): HlToken[] {
  // TypeScript has `<` where JavaScript cannot: elements are read only in a text that closes one.
  const jsx = !ts || /<\/|\/>/.test(src);
  const levels: Level[] = [{ braces: 0 }];
  // Whether what was read last ends a value: a `/` or `<` after one divides or compares.
  let value = false;
  // What `value` was before the last sign: `i++` and `a!` leave the value they stand after.
  let held = false;
  // An element was read last: a `<` after it begins the next one.
  let element = false;
  let i = 0;
  const tagName = (re: RegExp) => {
    re.lastIndex = i;
    const m = re.exec(src)![0];
    const mark = m.startsWith('</') ? 2 : 1;
    push(out, 'punct', m.slice(0, mark));
    push(out, 'kw', m.slice(mark));
    i += m.length;
    return mark === 2;
  };
  while (i < src.length) {
    const l = levels[levels.length - 1]!;
    const c = src[i]!;
    if ('open' in l) {
      if (c === '{') {
        push(out, 'punct', c);
        i++;
        levels.push({ braces: 0 });
        value = false;
      } else if (!l.tag) {
        if (c === '<') {
          l.closing = tagName(JSX_TAG);
          l.tag = true;
        } else {
          JSX_TEXT.lastIndex = i;
          const text = JSX_TEXT.exec(src)![0];
          push(out, 'text', text);
          i += text.length;
        }
      } else if (at(JSX_TAG_END, src, i)) {
        const self = c === '/';
        push(out, 'punct', self ? '/>' : '>');
        i += self ? 2 : 1;
        l.tag = false;
        if (!self) l.open += l.closing ? -1 : 1;
        if (l.open <= 0) {
          levels.pop();
          value = true;
          element = true;
        }
      } else i = step(src, i, JSX_REST, out);
      continue;
    }
    if (c === '{') l.braces++;
    else if (c === '}') {
      if (l.braces > 0) l.braces--;
      else if (levels.length > 1) {
        push(out, 'punct', c);
        i++;
        levels.pop();
        continue;
      }
    } else if (c === '<' && jsx && at(JSX_CLOSE, src, i)) {
      tagName(JSX_TAG);
      levels.push({ open: 1, tag: true, closing: true });
      continue;
    } else if (c === '<' && jsx && (!value || element) && at(JSX_START, src, i) && !at(TS_GENERIC, src, i)) {
      tagName(JSX_START);
      levels.push({ open: 0, tag: true, closing: false });
      continue;
    } else if (c === '/' && !value) {
      JS_REGEX.lastIndex = i;
      const m = JS_REGEX.exec(src);
      if (m) {
        push(out, 'str', m[0]);
        i += m[0].length;
        value = true;
        continue;
      }
    }
    const from = i;
    i = step(src, i, JS_RULES, out);
    const kind = out[out.length - 1]!.kind;
    if (kind === 'com' || (kind === 'text' && /\s/.test(src[i - 1]!))) continue;
    element = false;
    if (kind === 'punct') {
      const twice = (c === '+' || c === '-') && src[from - 1] === c;
      if (twice) value = held;
      else if (c === '!' && value && src[i] !== '=') continue;
      else {
        held = value;
        value = ')]}'.includes(c);
      }
    } else if (kind === 'kw') value = JS_NAMES.has(src.slice(from, i));
    else value = true;
  }
  return out;
}

// CSS, SCSS and Less. A statement that reaches a `{` before a `;` or `}` is a selector, any other one a declaration.
const CSS_COM: Rule = ['com', /\/\*[\s\S]*?(?:\*\/|$)|(?<!:)\/\/[^\n]*/y];
const CSS_START: readonly Rule[] = [
  SPACE,
  CSS_COM,
  ['meta', /@[A-Za-z-]+(?![\w-]*\s*:)/y],
  ['punct', /[{};]/y],
];
const CSS_SELECTOR: readonly Rule[] = [
  SPACE,
  CSS_COM,
  ['str', DQ],
  ['str', SQ],
  ['num', /\d+(?:\.\d+)?(?:%|[a-z]{1,5})?/y],
  ['meta', /::?[a-z-]+/y],
  ['kw', /[.#%&]?-?[A-Za-z_](?:[\w-]|\\[^\n])*|&[\w-]*|\*/y],
  ['punct', /[>+~,()[\]=^$|.:#%{}@!-]/y],
];
const CSS_NAME = /[$@]?[A-Za-z_-][\w-]*(?=\s*:)/y;
const CSS_VALUE: readonly Rule[] = [
  SPACE,
  // An address without quotes: its `//` begins no comment.
  ['str', /[^\s"'()$#]+/y, (src, i) => /url\($/i.test(src.slice(Math.max(0, i - 4), i))],
  CSS_COM,
  ['str', DQ],
  ['str', SQ],
  ['num', /#[\da-fA-F]{3,8}(?![\w-])/y],
  ['num', /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:%|[A-Za-z]{1,5})?(?![\w-])/y],
  ['text', /\d[\w-]*/y],
  ['meta', /![a-z]+/y],
  ['lit', /[$@][A-Za-z_-][\w-]*|--[\w-]+/y],
  [(_m, src, end) => (src[end] === '(' ? 'fn' : 'text'), /-?[A-Za-z_][\w-]*/y],
  ['punct', /[(),:/*+\-=<>|{}#%&.]/y],
];

/** The end of the statement at `from`, before its `{`, `;` or `}`: a mark in quotes, brackets or `#{…}` does not end it. */
function cssEnd(src: string, from: number): number {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    const c = src[i]!;
    if (c === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      if (close < 0) return src.length;
      i = close + 1;
    } else if (c === '/' && src[i + 1] === '/' && depth === 0 && src[i - 1] !== ':') {
      const nl = src.indexOf('\n', i);
      if (nl < 0) return src.length;
      i = nl;
    } else if (c === '"' || c === "'") {
      const re = c === '"' ? DQ : SQ;
      re.lastIndex = i;
      i += re.exec(src)![0].length - 1;
    } else if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === '#' && src[i + 1] === '{') {
      const close = src.indexOf('}', i);
      if (close < 0) return src.length;
      i = close;
    } else if (depth === 0 ? c === '{' || c === ';' || c === '}' : c === '{') return i;
  }
  return src.length;
}

export function cssTokens(src: string, out: HlToken[]): HlToken[] {
  let i = 0;
  while (i < src.length) {
    if (/[\s{};]/.test(src[i]!) || at(CSS_COM[1], src, i)) {
      i = step(src, i, CSS_START, out);
      continue;
    }
    const end = cssEnd(src, i);
    const part = src.slice(i, end);
    i = end;
    if (part[0] === '@' && !at(CSS_NAME, part, 0)) {
      const name = /^@[\w-]*/.exec(part)![0];
      push(out, 'meta', name);
      lex(part.slice(name.length), CSS_VALUE, out);
    } else if (src[end] !== '{' && at(CSS_NAME, part, 0)) {
      CSS_NAME.lastIndex = 0;
      const name = CSS_NAME.exec(part)![0];
      push(out, 'key', name);
      lex(part.slice(name.length), CSS_VALUE, out);
    } else lex(part, CSS_SELECTOR, out);
  }
  return out;
}

// HTML and XML.
const HTML_TEXT = /[^<&]+/y;
const HTML_ENTITY = /&(?:#\w{1,8}|[A-Za-z]\w{1,30});/y;
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/y;
const HTML_CDATA = /<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/y;
const HTML_DECL = /<[!?][^>]*>?/y;
const HTML_TAG = /<\/?[A-Za-z_][\w:.-]*/y;
const HTML_ATTR = /[^\s=>/"'{}]+/y;
const HTML_BARE = /[^\s>"'{]+/y;

/** The end of the `{…}` that opens at `from` (Svelte), or the end of the text. */
function braceEnd(src: string, from: number): number {
  for (let i = from, depth = 0; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return i + 1;
  }
  return src.length;
}

export function htmlTokens(src: string, out: HlToken[]): HlToken[] {
  let i = 0;
  /** Takes what `re` matches here as `kind`; the text taken, or nothing. */
  const take = (kind: HlToken['kind'], re: RegExp): string => {
    re.lastIndex = i;
    const m = re.exec(src)?.[0] ?? '';
    push(out, kind, m);
    i += m.length;
    return m;
  };
  while (i < src.length) {
    if (take('text', HTML_TEXT) || take('lit', HTML_ENTITY) || take('com', HTML_COMMENT) || take('text', HTML_CDATA) || take('meta', HTML_DECL)) continue;
    if (!at(HTML_TAG, src, i)) {
      push(out, 'text', src[i]!);
      i++;
      continue;
    }
    HTML_TAG.lastIndex = i;
    const m = HTML_TAG.exec(src)![0];
    const closing = m[1] === '/';
    push(out, 'punct', closing ? '</' : '<');
    push(out, 'kw', m.slice(closing ? 2 : 1));
    i += m.length;
    const name = m.slice(1).toLowerCase();
    const tagFrom = i;
    let self = false;
    let open = false;
    while (i < src.length) {
      const c = src[i]!;
      if (c === '>') {
        push(out, 'punct', c);
        self = src[i - 1] === '/';
        open = true;
        i++;
        break;
      }
      if (c === '<') break; // the tag was never closed: another one begins
      if (/\s/.test(c)) push(out, 'text', c);
      else if (c === '"' || c === "'") {
        // A value may span lines. A quote that nothing after it closes ends with its line.
        const close = src.indexOf(c, i + 1);
        const nl = src.indexOf('\n', i);
        const end = close >= 0 ? close + 1 : nl >= 0 ? nl : src.length;
        push(out, 'str', src.slice(i, end));
        i = end;
        continue;
      } else if (c === '{') {
        const end = braceEnd(src, i);
        jsTokens(src.slice(i, end), out);
        i = end;
        continue;
      } else if (c === '=') {
        push(out, 'punct', c);
        i++;
        take('str', HTML_BARE);
        continue;
      } else if (take('key', HTML_ATTR)) continue;
      else push(out, 'punct', c);
      i++;
    }
    if (open && !closing && !self && (name === 'script' || name === 'style')) {
      const attrs = src.slice(tagFrom, i);
      const close = name === 'script' ? /<\/script/gi : /<\/style/gi;
      close.lastIndex = i;
      const end = close.exec(src)?.index ?? src.length;
      const body = src.slice(i, end);
      const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attrs)?.[1]?.toLowerCase() ?? '';
      if (name === 'style') cssTokens(body, out);
      else if (/json|importmap/.test(type)) lex(body, JSON_RULES, out);
      else if (type === '' || /module|script|babel|jsx/.test(type)) jsTokens(body, out, /\blang\s*=\s*["']?ts/i.test(attrs) || type.includes('typescript'));
      else push(out, 'text', body);
      i = end;
    }
  }
  return out;
}

// Markdown. A fenced block is read as the language it names (`read`), front matter as YAML. The bounds keep an unclosed
// mark on a very long line cheap.
const MD_INLINE: readonly Rule[] = [
  ['str', /`{1,3}[^`\n]{1,500}`{1,3}/y],
  ['fn', /!?\[[^\]\n]{0,300}\](?=\()/y],
  ['str', /\((?:https?:|mailto:|[#./])[^)\s]{0,500}\)/y, (src, i) => src[i - 1] === ']'],
  ['lit', /\*\*[^*\n]{1,300}\*\*|__[^_\n]{1,300}__/y],
  ['text', /[^`![(*_\n]+/y],
];
const MD_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*(\S*)/;

export function markdownTokens(src: string, out: HlToken[], read: (code: string, word: string) => readonly HlToken[]): HlToken[] {
  const lines = src.split('\n');
  const put = (n: number, kind: HlToken['kind'], text: string) => push(out, kind, n < lines.length - 1 ? `${text}\n` : text);
  /** The lines from `n` up to the first one `ends` takes, read as `word`; gives that line's number. */
  const inner = (n: number, word: string, ends: (line: string) => boolean): number => {
    let e = n;
    while (e < lines.length && !ends(lines[e]!)) e++;
    if (e > n) for (const t of read(lines.slice(n, e).join('\n') + (e < lines.length ? '\n' : ''), word)) push(out, t.kind, t.text);
    return e;
  };
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n]!;
    const fence = MD_FENCE.exec(line);
    const front = n === 0 && /^---\s*$/.test(line);
    if (fence || front) {
      put(n, 'meta', line);
      const mark = fence?.[1] ?? '---';
      n = front ? inner(n + 1, 'yaml', (x) => /^---\s*$/.test(x)) : inner(n + 1, fence![2]!, (x) => x.trim().startsWith(mark) && /^[`~]+$/.test(x.trim()));
      if (n < lines.length) put(n, 'meta', lines[n]!);
      continue;
    }
    if (/^ {0,3}#{1,6}(?:\s|$)/.test(line)) put(n, 'kw', line);
    else if (/^ {0,3}>/.test(line)) put(n, 'com', line);
    else {
      const mark = /^\s{0,40}(?:[-*+]|\d{1,9}[.)])(?=\s)/.exec(line)?.[0] ?? '';
      push(out, 'meta', mark);
      lex(line.slice(mark.length), MD_INLINE, out);
      if (n < lines.length - 1) push(out, 'text', '\n');
    }
  }
  return out;
}
