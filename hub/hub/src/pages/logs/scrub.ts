// HubLogsScrub: the browser port of the agent's own scrub
// (the agent's memory scrubber). Everything the Logs
// section shows, copies, sends to Explain or exports from a non-agent source passes through it.
// scrub.test.ts holds it byte-equal to a Go-generated golden of the agent's scrub when that golden file is
// present: a change to the agent's rules is a change here, in the same order.
//
// The patterns below are the agent's RE2 sources; `re2` compiles each one to a JavaScript RegExp
// with RE2's meaning, which differs from a plain JS RegExp:
//   - (?i) folds ſ (U+017F) with s and K (U+212A) with k, in literals and classes;
//   - \s is [\t\n\f\r ] and \w, \b are ASCII only (NBSP and \v are not spaces); a JS RegExp
//     without the u flag already keeps \b ASCII, (?i)\w gains ſ and K; inside a class, \S adds
//     back the characters JS counts as spaces and RE2 does not;
//   - (?m) ^ and $ see only \n; `.` excludes only \n; \z is the end of the text;
//   - the entropy fallback measures its 40-byte proximity in UTF-8 bytes.
// RE2 runs in linear time; a JS RegExp backtracks. The agent keeps every rule but one linear as a
// plain RegExp too (goldens v2: a bounded URL scheme, a bounded .env name, [\t\f\r ]* at line
// starts), so those sources are the agent's, unchanged; the golden's hostile section pins the time.
// The JWT rule is not: here it runs as a scanner with RE2's matches (jwtSpans), never as a RegExp.
// Every value is scrubbed whole first; cut() comes after. Lone surrogates (no Go equivalent)
// become U+FFFD first, as Go's JSON decoding does; a snapshot (stripSnapshot) drops them instead,
// in both of its views (U+FFFD would join nothing an escape split).

type Span = [number, number];
type Scanner = (s: string) => Span[];
/** One strip rule: a RegExp with its replacement, or a scanner that finds the spans to redact whole. */
type Rule = [RegExp | Scanner, string, Keep?];
/** Whether a match stays as it is: `head` is the match's first group, `from` the place in s behind it. Spans are parts of a match that stays which go nevertheless. */
type Keep = (head: string, from: number, s: string, m: RegExpExecArray) => boolean | Span[];
/** A text with, for each UTF-16 unit, the raw interval [lo, hi) it came from, and the intervals redacted so far. */
interface View { t: string; lo: Int32Array; hi: Int32Array; red: Span[] }
interface Edit { a: number; b: number; head: string; tail: string }

const R = '[REDACTED]';
const TRUNC = '[truncated]';
const MAX_DEPTH = 16;
const W = 'A-Za-z0-9_';

function foldChar(c: string): string {
  const l = c.toLowerCase(), u = c.toUpperCase(), s = l === u ? c : l + u;
  return s + (l === 's' ? 'ſ' : l === 'k' ? 'K' : '');
}
function letter(c: string | undefined): boolean { return /^[A-Za-z]$/.test(c || ''); }
// RE2 source → RegExp (global and Unicode by default; RE2's own flags are spelled out instead, see the header). The u flag
// makes a bounded repeat count code points, as RE2 counts runes: without it `[^"\\]{0,128}` stops after 64 emoji, so a
// credential name or value past that bound escaped the rule. \b, \w and \d stay ASCII
// under u without the i flag, which re2 never sets.
function re2(src: string, flags?: string): RegExp {
  const m = /^\(\?([ims]+)\)/.exec(src), f = m ? (m[1] as string) : '';
  if (m) src = src.slice(m[0].length);
  const I = f.indexOf('i') !== -1, M = f.indexOf('m') !== -1, S = f.indexOf('s') !== -1;
  let out = '', cls = false, i = 0;
  while (i < src.length) {
    const c = src.charAt(i++);
    if (c === '\\') {
      const d = src.charAt(i++);
      if (d === 'z') out += '(?![\\s\\S])';
      else if (d === 's') out += cls ? '\\t\\n\\f\\r ' : '[\\t\\n\\f\\r ]';
      else if (d === 'S') out += cls ? '\\S\\v\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff' : '[^\\t\\n\\f\\r ]';
      else if (d === 'w') out += (cls ? '' : '[') + W + (I ? 'ſK' : '') + (cls ? '' : ']');
      else out += '\\' + d;
    } else if (cls) {
      if (c === ']') { cls = false; out += c; }
      else if (I && letter(c) && src.charAt(i) === '-' && letter(src.charAt(i + 1))) {
        const e = src.charAt(i + 1), lo = c.toLowerCase(), hi = e.toLowerCase();
        i += 2;
        out += c + '-' + e + (c === lo ? c.toUpperCase() + '-' + e.toUpperCase() : lo + '-' + hi);
        if (lo <= 's' && hi >= 's') out += 'ſ';
        if (lo <= 'k' && hi >= 'k') out += 'K';
      } else out += I && letter(c) ? foldChar(c) : c;
    } else if (c === '[') {
      cls = true;
      out += c;
      if (src.charAt(i) === '^') { out += '^'; i++; }
    } else if (c === '^') out += M ? '(?<![^\\n])' : '(?<![\\s\\S])';
    else if (c === '$') out += M ? '(?![^\\n])' : '(?![\\s\\S])';
    else if (c === '.') out += S ? '[\\s\\S]' : '[^\\n]';
    else if (c === '(' && src.charAt(i) === '?') { out += '(?' + src.charAt(i + 1); i += 2; }
    else if (I && letter(c)) out += '[' + foldChar(c) + ']';
    else out += c;
  }
  return new RegExp(out, flags == null ? 'gu' : flags);
}
// Go's $1 / ${3} expansions in JS replacement syntax.
// SRC keeps each pattern's RE2 source, in order. WHOLE keeps the sources of the rules that redact their whole
// match (the credential formats): embedded() below finds those anywhere.
const SRC: string[] = [];
const WHOLE: string[] = [];
function P(src: string, repl: string, keep?: Keep): Rule {
  SRC.push(src);
  if (repl.indexOf(R) === 0) WHOLE.push(src);
  const rule: Rule = [re2(src), repl.replace(/\$\{(\d+)\}/g, '$$$1')];
  if (keep) rule[2] = keep;
  return rule;
}
// What stays of a match of the rules for a key in an answer, in the agent's words and order (its keepsSentence): an
// explanation, the steps of an instruction, a command in a code block.
const one = (src: string): RegExp => re2(src, 'u');
const KEY_STEMS = '(?:api[ _-]?key|client[ _-]?secret|access[ _-]?key|secret[ _-]?key|private[ _-]?key|token|[._-]pat)';
const KEY_CLOSE = '["\'`*]{0,3}';
const PROGRAM_LANGS = 'bash|sh|shell|zsh|fish|console|powershell|ps1|cmd|bat|json|jsonc|json5|yaml|yml|toml|ini|env|dotenv|conf|sql|ts|tsx|typescript|js|jsx|javascript|mjs|py|python|go|rust|rs|html|xml|css|http|diff|md|markdown|dockerfile|nginx|graphql|php|ruby|rb|java|c|cpp';
const TEXT_LANGS = 'text|txt|plain|plaintext';
const BOLD_KEY_END = one('(?:[*`][\\t ]*[:=][*`]{0,3}|:[\\t ]{0,3}[*`]{1,3})[\\t\\n\\f\\r ]*$');
const HEAD_MARKS = one('^(?:[\\t ]|[-*+>(\\[`]|\\d{1,3}[.)])*');
const KEY_LABEL = one('(?i)' + KEY_STEMS + KEY_CLOSE + '[\\t ]*:[*`]{0,3}$');
const PAIR_KEY_LABEL = one('(?i)' + KEY_STEMS + KEY_CLOSE + '[\\t\\n\\f\\r |,;]');
// A heading that tells what to do. The words of the second list are names too ("Reset token:"), so they want an article.
const INSTRUCTS = one('(?i)^(?:(?:create|get|generate|copy|add|use|set|make|choose|enter|paste|save|request|obtain|find|provide|creating|getting|generating|adding|using|setting)|(?:reset|change|update|rotate|revoke|delete|remove|replace|renew|export|open|read|check|verify|test|store|pass|send|type|put|see|show|run|print|list|keep|give|try|issue|sign|resetting|changing)[\\t ]+(?:an?|the|your|my|our|their|its|new|another|one|any|each|both))[\\t ]');
const POINTS_AT = one('(?i)^[a-z]+[\\t ]+(?:this|that|these|those)[\\t ]');
const FREE_WORD = one('(?i)^(?:an?|with|without|wrong|invalid|no|for)[\\t ]');
const ONE_OWN = one('(?i)^[a-z]+[\\t ]+(?:the|this|that|your|my|our|his|her|their|its)[\\t ]');
const OWN_BLANK =one('(?i)^[\\w.-]*(?:api|client|access|refresh|secret|private|pass)[\\t ](?:access[\\t ])?(?:key|secret|token|phrase)');
const FENCE_LINE = one('(?i)^`{3,8}[\\t ]*(?:' + PROGRAM_LANGS + '|' + TEXT_LANGS + ')?[\\t ]*$');
const PROGRAM = one('(?i)^(?:' + PROGRAM_LANGS + ')$');
// No pattern of one() may match nothing at all: between the two halves of an emoji both ^ and $ hold for it.
const LANG_NAME = one('(?i)^(?:' + PROGRAM_LANGS + '|' + TEXT_LANGS + ')$');
const isKnownInfo = (info: string): boolean => !info || LANG_NAME.test(info);
const COMMAND_LINE = one('^(?:[$#>]|curl|wget|npm|npx|pnpm|bunx|deno|pip3?|python3|hoody|ssh|scp|sftp|rsync|sudo|export|docker|podman|kubectl|git|gh|openssl|psql|mysql|redis-cli|sqlite3|mongosh|systemctl|apt|apt-get|cd|ls|mkdir|chmod|chown|htpasswd|ssh-keygen|gpg|aws|gcloud|terraform)[\\t ]');
const ONLY_MARKS = one('^[(){}\\[\\],;]+$');
const QUOTE_MARKS = one('^[\\t ]*(?:>[\\t ]*){0,4}');
const LIST_POINT = one('^(?:[-+*]|\\d{1,3}[.)])(?:[\\t ]+|$)');
const BOLD_NAME = one('^[*`]{1,3}[^*`:=]{1,64}(?:[*`]{1,3}[\\t ]*:|:[\\t ]{0,3}[*`]{1,3})(?:[\\t ]|$)');
const BLANK_IN = /[ \t]/;
const trim = (t: string): string => t.replace(/^[ \t\r]+/, '').replace(/(?<![ \t\r])[ \t\r]+$/, '');

// Six or more words of letters only are an explanation and stay ("**Token:** what the server gives you when you sign
// in"); fewer are a value, as is a line with a digit, a capital inside a word, quotes or code. -1: a word is not plain.
// Reads the line from `at` up to the first word that is not plain, and no more of a word than a plain one can have: a
// line can hold thousands of keys, and each match asks.
const SENTENCE = 6, WORD_MOST = 58;
const isBlank = (c: number): boolean => c === 32 || c === 9;
function plainWords(s: string, at = 0): number {
  for (let words = 0; ; words++) {
    while (isBlank(s.charCodeAt(at))) at++;
    let b = at;
    while (b < s.length && b - at <= WORD_MOST && !isBlank(s.charCodeAt(b)) && s.charCodeAt(b) !== 10) b++;
    if (b - at > WORD_MOST) return -1;
    const last = b === s.length || s.charCodeAt(b) === 10, word = last ? s.slice(at, b).replace(/\r$/, '') : s.slice(at, b);
    if (!word) return words;
    at = b;
    const w = word.replace(/^\(/, '').replace(/[.,;:!?]$/, '').replace(/\)$/, '').replace(/[.,;:!?]$/, '').replace(/^([^']+)'(?=.)|^([^’]+)’(?=.)/su, '$1$2');
    const n = [...w].length;
    if (!n || n > 24 || !/^[\p{L}\p{M}]+$/u.test(w) || (/^.+\p{Lu}/su.test(w) && !/^\p{Lu}+$/u.test(w))) return -1;
  }
}
// Whether the line that opens a code block begins at `at`; no further read than such a line can be long.
function opensBlock(s: string, at: number): boolean {
  if (!s.startsWith('```', at)) return false;
  const part = s.slice(at, at + 64), n = part.indexOf('\n');
  return (n >= 0 || part.length < 64) && FENCE_LINE.test((n < 0 ? part : part.slice(0, n)).replace(/\r$/, ''));
}
function restOfLine(s: string, from: number): string {
  const end = s.indexOf('\n', from);
  return s.slice(from, end < 0 ? s.length : end).replace(/\r$/, '');
}
// Whether a line up to its key is an instruction and not a label ("Use this password:" names the value below).
function tellsToDo(head: string): boolean {
  const label = head.replace(HEAD_MARKS, '');
  return INSTRUCTS.test(label) && !POINTS_AT.test(label);
}
// The line below a bold key is no value of it below an instruction, nor as a list point of several words or the next name.
function keepsBelow(s: string, at: number, head: string, line: string): boolean {
  const point = LIST_POINT.exec(line);
  line = line.slice(point ? point[0].length : 0).replace(/^[ \t]+/, '').replace(/(?<![ \t])[ \t]+$/, '');
  if (!line || BOLD_NAME.test(line)) return true;
  const blank = BLANK_IN.test(line), digit = /[0-9]/.test(line);
  if (point && blank && !digit) return true;
  // One piece with a digit below "Use the token:" is the token; "Open" is a step.
  return (blank || !digit) && tellsToDo(s.slice(s.lastIndexOf('\n', at) + 1, at + head.length));
}
// What a line or a cell says about a key instead of giving it ("**API key:** missing").
const STATE = one('(?i)^(?:(?:not|already)[\\t ])?(?:set|missing|none|empty|expired|valid|invalid|required|optional|changed|unchanged|needed|found|configured|specified|revoked)$');
const isState = (value: string): boolean => value.length <= 80 && STATE.test(value.replace(/^[ \t*`]+/, '').replace(/(?<![ \t\r*`.])[ \t\r*`.]+$/, ''));
// Behind an instruction that is the key's own bold, a line that begins with a word and goes on is a step ("**Create a
// token:** run `hoody …`"). Not when a piece with a digit in it stands there, outside of links and code of several words:
// it can be the value. Behind a password the word must be one that leads somewhere ("open Settings"). It looks back 240
// bytes and no further.
const STEP = one('^[\\t *`]*(\\p{L}+)[,:]?[\\t ]+[^\\s]');
const STEP_ASIDE = re2('\\[[^\\]\\n]*\\]\\([^)\\n]*\\)|https?://[^\\s]+|`[^`\\n]*[\\t ][^`\\n]*`'), STEP_NUMBER = re2('(?:^|[\\t ])\\(?\\d{1,3}[.,)%]{0,2}(?:[\\t ]|$)');
const STEP_LEADS = one('(?i)^(?:open|go|click|tap|press|run|visit|see|follow|sign|log|choose|pick|select|ask|check|contact|in|under|on|from|via|with|at)$');
const PASS_NAME = one('(?i)pass(?:word|wd|phrase|[ _-]phrase)|pwd'), OWN_BOLD = one('^[*`]{1,3}[^*`:=\\n]+[:=]?[*`]{1,3}[\\t ]*[:=]?[*`\\t ]*$');
function isStep(s: string, from: number, line: string): boolean {
  const word = STEP.exec(line)?.[1];
  if (!word || /[0-9]/.test(line.replace(STEP_ASIDE, ' ').replace(STEP_NUMBER, ' '))) return false;
  const back = lastBytes(s, from, 240), end = back.lastIndexOf('\n'), head = back.slice(end + 1);
  if ((end < 0 && back.length < from) || !tellsToDo(head) || (PASS_NAME.test(head) && !STEP_LEADS.test(word))) return false;
  return OWN_BOLD.test(head.replace(LIST_MARKS, ''));
}
const LIST_MARKS = one('^[\\t ]*(?:(?:[-+>]|\\*[\\t ]|\\d{1,3}[.)])[\\t ]*){0,12}');
const keepsLine: Keep = (head, from, s, m) => {
  if (opensBlock(s, from)) return true;
  if (head.includes('\n') && keepsBelow(s, m.index, head, restOfLine(s, from))) return true;
  const line = restOfLine(nextBytes(s, from, 400), 0);
  return isState(line) || (!head.includes('\n') && isStep(s, from, line)) || plainWords(s, from) >= SENTENCE;
};
// A table's row stays when every cell beside the key explains it: a sentence, three words or more that name a credential
// ("Invalid authentication token"), a state ("Required", "missing"), advice beside a sentence ("Sign in again"), or, in a
// list of fields, a type. In such a list a cell may name the field ("User password"), and a sentence may hold numbers and
// code ("string | Yes | Account password, 8 to 128 characters").
const FIELD_TYPE = one('(?i)^(?:string|number|integer|boolean|object|array)(?:`?(?:,? or |, ?)`?(?:string|number|integer|boolean|object|array|null))*$');
const FIELD_WORD = one('(?i)^(?:yes|no|none|required|optional|conditional|true|false|null|query|header|path|body|""|-|–|—)$');
const FIELD_NEED = one('(?i)^(?:yes|no)$'); // tells by itself, as a state does
const FIELD_START = one('(?i)^(?:used|must|may|can|should|needed|required|only|for|see|sent|returned|shown|leave|defaults?|at[\\t ](?:least|most)|minimum|maximum)[\\t ]');
const FIELD_DEFAULT = one('(?i)\\bdefaults?\\b'), DEFAULT_CODE = re2('(?i)`(?:true|false|null|none|""|\'\'|\\d{1,5})?`');
const ADVICE = one('(?i)^(?:sign|log|try|retry|use|check|send|get|obtain|create|request|refresh|renew|see|contact|provide|include|add|generate)[\\t ]');
const CREDENTIAL_WORD = one('(?i)\\b(?:password|passphrase|token|secret|cookie|credential|authorization|authentication|key)s?\\b');
const CREDENTIAL_CODE = re2('(?i)`"?(?:authorization(?:: bearer <token>)?|bearer <token>|[a-z_.]*(?:password|token|secret|key|cookie)s?)"?`|\\bsign-in\\b');
// A cell in a list of fields is read more kindly: code, links, numbers and names such as SHA-256 or pCloud are words of it.
const FIELD_CODE = re2('`[^`0-9]{1,200}`|`(?:https?://|/)[^`\\s]{1,200}`|`\\d{1,5}`|`[A-Z]{2,6}-?\\d{1,3}`|\\bhttps?://[^\\s`0-9]{1,200}|\\b(?:[Bb]ase(?:32|64)|SHA-?\\d{1,3}|MD5|2FA|OAuth2|PKCS-?\\d{1,2}|[Ee]d25519|UTF-?8)\\b|\\b\\d{1,5}\\b|\\b[A-Z]+-?\\d{1,3}\\b');
const FIELD_JOIN = re2('([A-Za-z])[-/._+]([A-Za-z])'), FIELD_MARK = re2('["“”()\\[\\]{},;:<>][.!?]?|[\\t ][-–—][\\t ]');
const FIELD_SHORT = one('(?i)^[^0-9;,:=`]*\\b(?:password|passphrase|token|secret|cookie|credential|authorization|authentication|key)s?(?:[\\t ](?:value|name|id|string|header|file))?\\.?$'); // "Login password.", "Cookie value"
const fieldText = (c: string): string => c.replace(FIELD_CODE, 'code').replace(FIELD_MARK, ' ').replace(FIELD_JOIN, '$1$2').toLowerCase();
const keepsRow: Keep = (_head, from, s) => {
  const cells = restOfLine(s, from).split('|'), bare = cells.map((c) => c.replace(/^[ \t*`]+/, '').replace(/(?<![ \t*`])[ \t*`]+$/, ''));
  const field = bare.some((c) => FIELD_TYPE.test(c));
  let tells = field || bare.some((c) => FIELD_NEED.test(c) || isState(c)), advice = false, sentence = false;
  for (let i = 0; i < cells.length; i++) {
    const b = bare[i] as string;
    if (!b || FIELD_TYPE.test(b) || FIELD_WORD.test(b) || isState(b)) continue;
    let c = (cells[i] as string).replace(CREDENTIAL_CODE, 'token');
    if (field && FIELD_DEFAULT.test(c) && c.replace(DEFAULT_CODE, '').includes('`')) return false; // "default `changeme`"
    if (field) c = fieldText(c);
    const n = plainWords(c);
    if (n >= SENTENCE) sentence = true;
    else if (n < 3 ? !field || n < 1 || !FIELD_SHORT.test(b) : !CREDENTIAL_WORD.test(c) && !(field && FIELD_START.test(b))) {
      if (n < 2 || !ADVICE.test(b)) return false;
      advice = true;
    }
    tells = true;
  }
  return tells && (!advice || sentence);
};
// What a rule of PATTERNS would take and a later one needs (the agent's holds). None of it is ever a value: of the line
// that opens a code block only a language name from the list stays, any other word in it goes.
const OPENER = one('^(?:>[\\t ]*){0,4}`{3,8}[\\t ]*([^`\\r\\n]*?)[\\t ]*\\r?$');
const SIGN_BEFORE = one(':[*`]{0,3}[\\t ]*$'); // "=>" is an arrow
// Whether the line up to `at` is a key whose block YAML_BLOCK takes. It looks back 200 bytes and no further (a line
// can hold thousands of keys); a longer line is none.
function beginsBlock(s: string, at: number): boolean {
  const line = lastBytes(s, at, 200), end = line.lastIndexOf('\n');
  return (end >= 0 || line.length === at) && BLOCK_KEY.test(line.slice(end + 1));
}
// The line that opens a code block, or the sign of a YAML block that a later rule takes; a remark behind the sign goes.
const opener = (isPair: boolean): Keep => (_head, at, s) => {
  const rest = nextBytes(s, at, 2000);
  const sign = SIGN_BEFORE.test(s.slice(Math.max(0, at - 20), at)) && (isPair || beginsBlock(s, at)) ? SCALAR.exec(rest) : null;
  if (sign) {
    const note = sign[1] ? at + rest.indexOf('#') : 0;
    return !sign[1] || [[note + 1, note + sign[1].length]];
  }
  const end = rest.indexOf('\n'), info = end < 0 ? undefined : OPENER.exec(rest.slice(0, end))?.[1];
  if (info === undefined || (s[at] === '>' && !inQuoteOrTable(s, at))) return false;
  const word = at + rest.slice(0, end).lastIndexOf(info);
  return isKnownInfo(info) || [[word, word + info.length]];
};
const keepsFence = opener(false), keepsPairFence = opener(true);
// At most n bytes of s in front of `at`, and from `at` on: the agent counts bytes, and both must see the same.
const bytesOf = (c: number): number => c < 0x80 ? 1 : c < 0x800 || (c >= 0xd800 && c < 0xe000) ? 2 : 3;
function lastBytes(s: string, at: number, n: number): string {
  let a = at;
  while (a > 0 && (n -= bytesOf(s.charCodeAt(a - 1))) >= 0) a--;
  return s.slice(s.charCodeAt(a) >> 10 === 0x37 ? a + 1 : a, at);
}
function nextBytes(s: string, at: number, n: number): string {
  let b = at;
  while (b < s.length && (n -= bytesOf(s.charCodeAt(b))) >= 0) b++;
  return s.slice(at, b);
}
// Whether s closes a bracket that it has not opened.
function closesBracket(s: string): boolean {
  let open = 0;
  for (const c of s) if (c === '(') open++; else if (c === ')' && --open < 0) return true;
  return false;
}
// How many marks at the start of a value close the bold or the code of its key ("**password:** x"): each run must be as
// long as the last one of its kind in front of the key on that line, and that one must open something. Any other mark is
// a part of the value, and so is one between a blank and a letter ("password: *x"): it closes nothing. `before` ends
// with the key's colon; it looks back 240 bytes and no further.
function closingMarks(before: string, value: string, isCut: boolean): number {
  const isSpaced = ' \t\r\f'.includes(before.slice(-1));
  let line = before.length, n = 0;
  while (line > 0 && ' \t\r\f:='.includes(before[line - 1] as string)) line--;
  before = before.slice(0, line);
  const start = before.lastIndexOf('\n') + 1;
  for (let k = 0; k < 2; k++) {
    const mark = value[n];
    if (mark !== '*' && mark !== '`') break;
    let end = n;
    while (value[end] === mark) end++;
    const last = before.lastIndexOf(mark);
    let first = last;
    while (first > start && before[first - 1] === mark) first--;
    // ":" and the like between the two: the run opens something else ("*note: password=*x").
    if (last < start || /[:=,;|]/.test(before.slice(last)) || (isCut && !first) || last - first !== end - n - 1 || end - n > 3) break;
    // A bracket closes between the two: "(*optional) password:* x".
    if (closesBracket(before.slice(last))) break;
    if (isBlank(before.charCodeAt(last + 1)) || (first > start && /[:=A-Za-z0-9\u0080-\uffff]/.test(before[first - 1] as string))) break;
    n = end;
  }
  return isSpaced && n < value.length ? 0 : n;
}
// Whether the ">" or "|" at `at` is a sign of the quote or the table that its line begins with (the agent's
// inQuoteOrTable).
function inQuoteOrTable(s: string, at: number): boolean {
  const back = lastBytes(s, at, 240), end = back.lastIndexOf('\n');
  if (end < 0 && back.length < at) return false;
  const front = back.slice(end + 1).replace(QUOTE_MARKS, '');
  return !front || (s[at] === '|' && front[0] === '|');
}
// One word behind a key: not the marks that close the bold key, nor a lone ">" or "|" behind a blank, which belongs to
// the quote or the table that its line begins with and that goes on behind it.
const MORE_BEHIND = one('^[\\t ]+[^\\s]');
const keepsMarks: Keep = (head, from, s, m) => {
  const value = m[0].slice(head.length), to = from + value.length;
  if ((value === '>' || value === '|') && isBlankEnd(head) && inQuoteOrTable(s, from) && MORE_BEHIND.test(s.slice(to, to + 200))) return true;
  const open = keepsFence(head, from, s, m);
  if (open !== false) return open;
  const before = lastBytes(s, from, 240), marks = closingMarks(before, value, before.length < from);
  return marks > 0 && value[marks] !== '[' && (marks === value.length || [[from + marks, to]]);
};
const isBlankEnd = (head: string): boolean => '\t\n\f\r '.includes(head.slice(-1));
// The sign of a pair's block and the indent of its first line wait, the lines go; the rule for the whole block, over
// blank lines too, comes later.
const PAIR_SIGN = one('^[|>][-+0-9]{0,2}[\\t ]*\\r?\\n[\\t ]+');
const keepsSign: Keep = (head, from, _s, m) => {
  const sign = PAIR_SIGN.exec(m[0].slice(head.length))?.[0];
  return sign !== undefined && [[from + sign.length, m.index + m[0].length]];
};
// A code block below a key, line by line (the agent's blockParts). Without a line that stays the whole match goes. Under
// a name for a key a line with blanks stays: a key has none. Under a password only one that begins like a command does.
const keepsBlock = (isPair: boolean): Keep => (head, from, s, m) => {
  const to = m.index + m[0].length;
  let open = s.indexOf('```', from), end = to;
  while (s[open] === '`') open++;
  if (s.slice(open, to).endsWith('```')) while (s[end - 1] === '`') end--;
  const infoEnd = s.indexOf('\n', open), info = trim(s.slice(open, infoEnd));
  const quoted = s.slice(m.index, open).includes('>'), label = head.replace(HEAD_MARKS, '');
  const hasKey = (isPair ? PAIR_KEY_LABEL : KEY_LABEL).test(head);
  const ordinary = !isPair && (tellsToDo(head) || (PROGRAM.test(info) && !BOLD_KEY_END.test(head) && FREE_WORD.test(label) && !ONE_OWN.test(label) && !OWN_BLANK.test(label)));
  const hide: Span[] = [];
  let stays = false, goesOn = false, joins = false, empty = true, pieces = true;
  const take = (a: number, b: number): void => {
    const t = trim(s.slice(a, b));
    if (!t) return;
    a = s.indexOf(t, a);
    const blank = BLANK_IN.test(t), only = ONLY_MARKS.test(t);
    empty = false;
    pieces &&= !blank && !only;
    if (ordinary || goesOn || only || (blank && (hasKey || COMMAND_LINE.test(t)))) {
      stays = true;
      joins = false;
      goesOn = t.endsWith('\\');
      return;
    }
    if (joins) (hide[hide.length - 1] as Span)[1] = a + t.length;
    else hide.push([a, a + t.length]);
    joins = true;
  };
  // A word behind the fence that is no language name goes, whatever the heading says.
  if (!isKnownInfo(info)) {
    const at = s.indexOf(info, open);
    empty = false;
    pieces = !BLANK_IN.test(info);
    hide.push([at, at + info.length]);
  }
  for (let a = infoEnd + 1; a < end;) {
    const n = s.indexOf('\n', a), b = n < 0 || n > end ? end : n;
    take(quoted ? a + (QUOTE_MARKS.exec(s.slice(a, b)) as RegExpExecArray)[0].length : a, b);
    a = b + 1;
  }
  // Nothing but single pieces, one or more, are values, whatever the heading says.
  return empty || (!pieces && stays && hide);
};
function keeps(keep: Keep, s: string, m: RegExpExecArray): boolean | Span[] {
  const head = m[1] ?? '';
  return keep(head, m.index + head.length, s, m);
}
// A rule run by a scanner (spans(s): its matches, ascending and disjoint) instead of its RegExp; it redacts whole.
function L(src: string, spans: (s: string) => Span[]): Rule {
  SRC.push(src);
  WHOLE.push(src);
  return [spans, R];
}
const JWT = 'eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}';
// The agent's JWT rule is linear in RE2 but not as a RegExp: tried from every eyJ, a backtracking engine reads the
// rest of the run each time ('eyJ_' repeated took seconds at 64 KiB). jwtSpans finds RE2's matches in one walk over
// the runs of [A-Za-z0-9_-]. No segment holds a '.', so each one is a whole run: a match starts in a run that a '.'
// follows, at its leftmost eyJ with 10 or more characters after it in that run, and takes the next two runs whole,
// each right after its '.', 10 or more long, the first followed by '.'. A failed run leaves the next run to start
// one; a match resumes after its third run (leftmost, greedy, no overlap: RE2's ReplaceAll). Every character is
// read a fixed number of times, whatever the text. embed (the display pass): eyJ in any case, only at the start of
// a run or after a character that is not a letter or digit; its runs count ſ and K, as (?i) RE2
// classes do.
const RUN = /[A-Za-z0-9_-]+/g, RUN_I = /[A-Za-z0-9_\-\u017f\u212a]+/g, HEAD = /eyJ/g, HEAD_I = /eyj/gi, ALNUM = /[A-Za-z0-9]/;
function jwtSpans(s: string, embed: boolean): Span[] {
  const run = embed ? RUN_I : RUN, head = embed ? HEAD_I : HEAD, runs: number[] = [], spans: Span[] = [];
  let at = -1, m: RegExpExecArray | null;
  const r = (i: number): number => runs[i] as number;
  run.lastIndex = 0;
  while ((m = run.exec(s))) runs.push(m.index, m.index + m[0].length);
  // The first eyJ at or after i. `at` is kept until i passes it, so each part of s is searched once.
  function next(i: number): number {
    if (at >= i) return at;
    head.lastIndex = i;
    m = head.exec(s);
    return at = m ? m.index : Infinity;
  }
  for (let k = 0; k + 5 < runs.length; k += 2) {
    const e = r(k + 1);
    if (s.charCodeAt(e) !== 46 || r(k + 2) !== e + 1) continue;
    let p = next(r(k));
    while (embed && p < e && p > r(k) && ALNUM.test(s.charAt(p - 1))) p = next(p + 1);
    const b = r(k + 3);
    if (p > e - 13 || b - r(k + 2) < 10 || s.charCodeAt(b) !== 46 || r(k + 4) !== b + 1 || r(k + 5) - r(k + 4) < 10) continue;
    spans.push([p, r(k + 5)]);
    k += 4;
  }
  return spans;
}

// The long credential stems of the quoted-key and config-line rules.
const LONG = 'api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|authorization|pass[_-]?phrase';
// What may stand in front of a key on its line (list mark or number, quote mark, bracket, star, backtick), up to twelve.
const LINE_MARK = '(?:[-*+>(\\[`]|\\d{1,3}[.)])';
const MARKS = '(?:' + LINE_MARK + '[\\t ]*){0,12}';
// From a name to its value: on in the same line, over a bar, a comma or a semicolon; or to the next line, over one blank.
const BESIDE = '(?:[\\t ]+|[\\t ]*[|,;][\\t ]*)' + MARKS;
const NEXT = '(?:[\\t ]*\\r?\\n(?:[\\t ]*(?:>[\\t ]*){0,4}\\r?\\n)?[\\t ]*' + MARKS + '|' + BESIDE + ')';
// The indent of a line that belongs to the value above it: in a quote the first blank behind the last ">" is the quote's;
// in a list of changes the sign stands in front of it. Then the blank lines inside a value.
const INDENT = String.raw`(?:[\t ]*(?:>[\t ]?){0,3}>(?:\t| [\t ])[\t ]*|[\t ]+|\+[\t ]+|-[\t ]{2,})`;
const BLANKS = String.raw`(?:\r?\n[\t ]*(?:[+-][\t ]*|(?:>[\t ]*){1,4})?\r?$)*`;
// `name: DB_PASSWORD` and the `value:` after it, up to the value; both words and the name may be bold or code. `bar` is
// what else the name may not hold: in a table cell a bar, or a row of such cells would be read again from each.
const STEMS = 'api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|pass[_-]?phrase';
const pair = (bar: string, next: string) => pairName(bar) + next + 'value[*`]{0,3}:[*`]{0,3}[\\t ]*';
const pairName = (bar: string) => 'name[*`]{0,3}:["\'`*\\t ]*(?:(?:[^\\s"\'`*' + bar + '][^\\s"\'' + bar + ']{0,127}?)?(?:' + STEMS + ')|(?:(?:[^\\s"\'`*' + bar + '][^\\s"\'' + bar + ']{0,127}?)?[._/:-])?(?:pass|pwd|pat|auth)|(?:(?:set|http|session|auth)[_-]?)?cookies?)["\'`*]{0,3}';
// A value to the end of its line: not the marks alone, which close the key's bold or code when the value stands below.
// Marks with a blank behind them may come first ("* hunter two").
const MARKED_VALUE = '(?:[*`]+(?:[\\t ]+(?:[*`]{1,8}[\\t ]*)?)?)?[^\\s*`][^\\r\\n]*';
const PAIR_LINE = '(?im)^([\\t ]*' + MARKS + pair('', NEXT) + '|[\\t ]*' + MARKS + pairName('') + NEXT + 'value(?:[*`]{1,3}:[*`]{0,3}|:[*`]{1,3})[\\t ]*\\r?\\n[\\t ]*)' + MARKED_VALUE;
const YAML_CELL = '(?i)(\\|[\\t ]*' + MARKS + pair('|', BESIDE) + ')(?:[^\\s|]|\\|[^\\s|])[^\\r\\n]*';
// One line of a credential-key YAML block scalar: any blank lines, then an indented line that does not read as the
// next mapping key or list item. A blank line belongs to the block only when an indented line follows it.
const YAML_LINE = BLANKS + String.raw`\r?\n${INDENT}(?:[^\s\w-][^\r\n]*|-[^\s][^\r\n]*|[\w.-]+(?:[^\w.:\r\n-][^\r\n]*|:[^\s][^\r\n]*)?)\r?$`;
// The sign of a block scalar, which may carry a `# comment`, and its lines. At most 64 non-blank lines; when a 65th
// indented line follows, the rest of the text is redacted (fail closed).
const YAML_REST = String.raw`[|>][-+0-9]{0,2}(?:[\t ]+(?:#[^\r\n]*)?)?` + '(?:' + YAML_LINE + '){1,63}(?:' + YAML_LINE + '(?:' + BLANKS + String.raw`\r?\n${INDENT}\S[\s\S]*)?)?`;
const PAIR_BLOCK = '(?im)^([\\t ]*' + MARKS + pair('', NEXT) + ')' + YAML_REST;
const SCALAR = re2('(?m)(?<![\\s\\S])[|>][-+0-9]{0,2}(?:[\\t ]+(#[^\\r\\n]*)?)?' + YAML_LINE, 'u');
// A YAML block scalar under a credential key (`password: |-`, the value on the indented lines below).
const BLOCK_HEAD = String.raw`[\t\f\r ]*${MARKS}["']?(?:[\w.-]*(?:${LONG})|[\w.-]*[._-](?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?)` + '["\'`*]{0,3}[\\t ]*:[*`]{0,3}[\\t ]*';
const BLOCK_KEY = one('(?i)^' + BLOCK_HEAD + '$');
const YAML_BLOCK = '(?im)^(' + BLOCK_HEAD + ')' + YAML_REST;
// A credential as an answer writes it for a reader: `**DB password:** hunter two`, "- `token`: abc", or the value in a
// code block below the key (keepsBlock). The whole line goes, unless it is plainly a sentence (keepsLine). Behind a
// plain list mark only the unambiguous names take the whole line: `- token: expired` is ordinary text.
// A name begins with a letter, behind three digits at most, so that a dash or "1." in front of it is read as a list mark.
const MARKED_KEY_WORD = String.raw`\d{0,3}[a-z_][\w.-]*`;
const MARKED_KEY = String.raw`(?:(?:${MARKED_KEY_WORD}[\t ]){0,2}(?:(?:${MARKED_KEY_WORD})?(?:api[ _-]?key|client[ _-]?secret|access[ _-]?token|refresh[ _-]?token|secret[ _-]?access[ _-]?key|secret[ _-]?key|private[ _-]?key|secret|token|password|passwd|credential|authorization|pass[ _-]?phrase)|${MARKED_KEY_WORD}[._-](?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?))`;
const MARKED_NAME = String.raw`(?:(?:${MARKED_KEY_WORD})?(?:api[ _-]?key|client[ _-]?secret|access[ _-]?token|refresh[ _-]?token|secret[ _-]?access[ _-]?key|secret[ _-]?key|private[ _-]?key|password|passwd|pass[ _-]?phrase))`;
// The bold or code key inside a line (one word goes), and a key in the first cell of a table's row (the other cells go).
const MARKED_WORD = '(?i)((?:password|passwd|client[ _-]?secret|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|private[ _-]?key|secret[ _-]?access[ _-]?key|secret[ _-]?key|(?:^|[^A-Za-z0-9])pass[ _-]?phrase)(?:[*`]{1,3}[\\t ]*[:=][*`]{0,3}|[\\t ]*:(?:[*`]{1,3}|[\\t ]{1,3}[*`]{1,3}[\\t ]))\\s*)("(?:[^"\\\\\\r\\n]|\\\\.)*"?|\'(?:[^\'\\\\\\r\\n]|\\\\.)*\'?|[*`]*[^\\s"\',;*`][^\\s"\',;]*)';
const MARKED_ROW = '(?im)^([\\t ]*(?:>[\\t ]*){0,4}\\|[\\t ]*(?:[*`]{1,3}' + MARKED_KEY + '[*`:]{1,4}|(?:' + MARKED_KEY_WORD + '[\\t ]){0,2}' + MARKED_NAME + ':?)[\\t ]*\\|[\\t ]*)[^\\s|][^\\r\\n]*';
const MARKED_LINE = '(?im)^([\\t ]*' + MARKS + '(?:' + MARKED_KEY + '["\']?(?:[*`]{1,3}[\\t ]*[:=][*`]{0,3}|[\\t ]*:(?:[*`]{1,3}|[\\t ]{1,3}[*`]{1,3}[\\t ]))[\\t ]*(?:\\r?\\n[\\t ]*)?|' + MARKED_NAME + '["\']?[\\t ]*:[\\t ]*))' + MARKED_VALUE;
// A code block below a key, over one blank line, or begun on the key's own line, up to its end or the end of the text.
const CODE_BELOW = ')[\\t ]*(?:\\r?\\n(?:[\\t ]*(?:>[\\t ]*){0,4}\\r?\\n)?[\\t ]*(?:>[\\t ]*){0,4})?`{3,8}[^\\r\\n`]*\\r?\\n[\\s\\S]*?(?:`{3,8}|\\z)';
const MARKED_CODE = '(?im)^([\\t ]*' + MARKS + '(?:for[\\t ])?' + MARKED_KEY + '["\'`*]{0,3}[\\t ]*:[*`]{0,3}' + CODE_BELOW;
const PAIR_CODE = '(?im)^([\\t ]*' + MARKS + pairName('') + NEXT + 'value[*`]{0,3}:[*`]{0,3}' + CODE_BELOW;
// The same block as the rules below have it, which run before those for an answer: behind one dash at most, no quote.
const PLAIN_LINE = String.raw`(?:\r?\n[\t ]*\r?$)*\r?\n[\t ]+(?:[^\s\w-][^\r\n]*|-[^\s][^\r\n]*|[\w.-]+(?:[^\w.:\r\n-][^\r\n]*|:[^\s][^\r\n]*)?)\r?$`;
const PLAIN_BLOCK = String.raw`(?im)^([\t\f\r ]*(?:-[\t ]+)?["']?(?:[\w.-]*(?:${LONG})|[\w.-]*[._-](?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?)["']?[\t ]*:[\t ]*)[|>][-+0-9]{0,2}(?:[\t ]+(?:#[^\r\n]*)?)?` +
  '(?:' + PLAIN_LINE + '){1,63}(?:' + PLAIN_LINE + String.raw`(?:(?:\r?\n[\t ]*\r?$)*\r?\n[\t ]+\S[\s\S]*)?)?`;
// The agent's secret patterns, in order; those of LATER follow after the entropy rule.
const KEYS = 'api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|private[_-]?key|secret|token|password|passwd|pass[_-]?phrase|credential';
const PATTERNS: Rule[] = [
  // A credential assignment whose quoted value spans lines: the whole value, through its closing
  // quote or the end of the text. An escaped quote does not close it, and a backslash-newline
  // continuation counts as the line break; an unclosed value takes a final lone backslash too
  // (the agent's rule, matched by the shared vectors).
  P('(?i)((?:' + KEYS + '|_(?:pass|pwd|pat|auth))[\\w.-]{0,40}\\s*[:=]\\s*)(?:"(?:[^"\\\\\\n]|\\\\[^\\n])*\\\\?\\n(?:[^"\\\\]|\\\\[\\s\\S])*(?:"|\\\\?\\z)|' +
    '\'(?:[^\'\\\\\\n]|\\\\[^\\n])*\\\\?\\n(?:[^\'\\\\]|\\\\[\\s\\S])*(?:\'|\\\\?\\z))', '$1"' + R + '"'),
  P('(?i)(api[_-]?key|secret|token|password|credential|auth)\\s*[=:]\\s*["\']?[A-Za-z0-9_\\-/.+]{20,}["\']?', '$1=' + R),
  P('(?i)\\bBearer\\s+[A-Za-z0-9._\\-+/=]{20,}', 'Bearer ' + R),
  P('sk-proj-[A-Za-z0-9\\-_]{20,}', R),
  P('\\b(?:sk|pk|rk|ak)-[A-Za-z0-9][A-Za-z0-9\\-_]{19,}', R),
  P('sk-ant-[A-Za-z0-9\\-_]{20,}', R),
  P('hdy_[A-Za-z0-9]{20,32}_[A-Za-z0-9]{16,48}', R),
  P('hbk_[A-Za-z0-9]{20,43}', R),
  P('gh[opusr]_[A-Za-z0-9]{36,}', R),
  P('github_pat_[A-Za-z0-9_]{22,}', R),
  P('xox[baprse]-[A-Za-z0-9\\-]{10,}', R),
  P('\\b((?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16})([^0-9A-Z]|$)', R + '$2'),
  P('AIza[A-Za-z0-9\\-_]{35}', R),
  L(JWT, function (s) { return jwtSpans(s, false); }),
  P('npm_[A-Za-z0-9]{36}', R),
  P('glpat-[A-Za-z0-9\\-_]{20,}', R),
  P('dop_v1_[A-Za-z0-9]{64}', R),
  // A .env name whose stem starts in its first 64 characters (the stem may start the name: PASSWORD_DB, export SECRET),
  // or any name of 65+ (fail closed).
  // A cookie name is matched whole here and in the key rules below (cookie, cookies, and those after set, http, session
  // or auth), never as a stem after a free prefix: fortune_cookie and cookie_consent keep their values.
  P('(?m)^([\\t\\f\\r ]*(?:export\\s+)?(?:(?:[A-Z][A-Z0-9_]{0,63})?(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PASSPHRASE|CREDENTIAL)[A-Z0-9_]*|[A-Z](?:[A-Z0-9_]{0,63}_(?:PASS|PWD|PAT|AUTH)|[A-Z0-9_]{64,})|(?:(?:SET|HTTP|SESSION|AUTH)_?)?COOKIES?)\\s*=\\s*)(?:"(?:[^"\\\\\\r\\n]|\\\\.)*"?\\S*|\'[^\'\\r\\n]*\'?\\S*|\\S+)', '$1' + R),
  // URL credentials; the scheme is the last 1–32 scheme characters before "://".
  P('(?i)([a-z0-9+.-]{1,32}://[^/\\s:@]*):([^\\s/?#]+)@([^@\\s/?#,;]+)', '$1:' + R + '@${3}'),
  // Folded continuation lines (a line that starts with a space or a tab) belong to the header.
  // A complete quoted header word after a header option keeps the rest of the command.
  P('(?i)(-(?:[a-z]*h[\\t ]*|-?header(?:[\\t ]+|=))"(?:proxy-)?authorization)[\\t ]*:[\\t ]*(?:\\[REDACTED\\]|\\$[a-z_][a-z0-9_]*|\\$\\{[a-z_][a-z0-9_]*\\}|[a-z][a-z0-9._~+/-]*[\\t ]+(?:[^"\'\\\\$`\\s%]|\\\\[^\\r\\n]|\\$[a-z_]|\\$\\{[a-z_][a-z0-9_]*\\})+)[\\t ]*("(?:[;&|<>)]|[\\t ]+\\S|[\\t ]*\\z))|(-(?:[a-z]*h[\\t ]*|-?header(?:[\\t ]+|=))\'(?:proxy-)?authorization)[\\t ]*:[\\t ]*(?:\\[REDACTED\\]|[a-z][a-z0-9._~+/-]*[\\t ]+[^\'\\s%]+)[\\t ]*(\'(?:[;&|<>)]|[\\t ]+\\S|[\\t ]*\\z))|\\b((?:proxy-)?authorization)\\s*:\\s*[^\\r\\n]+(?:\\r?\\n[\\t ][^\\r\\n]*)*', '${1}${3}${5}: ' + R + '${2}${4}'),
  P('(?i)\\b(set-cookie|cookie)\\s*:\\s*[^\\r\\n]+(?:\\r?\\n[\\t ][^\\r\\n]*)*', '$1: ' + R),
  P('(?i)\\b((?:session|sess|sid|csrf|xsrf)[_-]?(?:id|token)?=)[^;&\\s"\']+', '$1' + R),
  P('(?i)\\b((?:access|refresh)[_-]token=)[^;&\\s"\']+', '$1' + R),
  // A percent-encoded assignment (key%3Dvalue), through an encoded & (%26).
  P('(?i)((?:' + KEYS + ')%3D)(?:[^%&\\s"\';,]|%(?:[013-9A-F][0-9A-F]|2[0-57-9A-F]))+', '$1' + R),
  P('\\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}', R),
  P('\\bSG\\.[A-Za-z0-9_.\\-]{32,}', R),
  P('\\bSK[0-9a-fA-F]{32}\\b', R),
  P('sk-or-[A-Za-z0-9\\-_]{20,}', R),
  P('\\bhf_[A-Za-z0-9]{20,}', R),
  // HashiCorp Vault service, batch and recovery tokens.
  P('\\bhv[sbr]\\.[A-Za-z0-9_-]{24,}', R),
  P('(?i)\\b(AccountKey=)[A-Za-z0-9+/=]{40,}', '$1' + R),
  P('(?i)("(?:[\\w.-]*(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|authorization|pass[_-]?phrase)|(?:[\\w.-]*[._-])?(?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?)"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*(?:"|\\\\?\\z)', '$1"' + R + '"'),
  // A JSON number under a quoted long-stem credential key becomes a redacted JSON string; the short stems pass, pwd
  // and pat keep a number (a test count), as shortStemKeeps does.
  P(String.raw`(?i)("(?:[\w.-]*(?:${LONG})|(?:(?:set|http|session|auth)[_-]?)?cookies?)"\s*:\s*)-?\d[\w.+-]*`, '$1"' + R + '"'),
  // A YAML block scalar under a credential key (PLAIN_BLOCK).
  P(PLAIN_BLOCK, '$1' + R),
  P('(?im)^([\\t\\f\\r ]*(?:[\\w.-]*(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|authorization|pass[_-]?phrase)|[\\w.-]*[._-](?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?)\\s*[:=]\\s*)\\S[^\\r\\n]*', '$1' + R, keepsFence),
  P('(?i)((?:password|passwd|client[_-]?secret|api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key|secret[_-]?access[_-]?key|secret[_-]?key|(?:^|[^A-Za-z0-9])pass[_-]?phrase)\\s*[:=]\\s*)("(?:[^"\\\\\\r\\n]|\\\\.)*"?|\'(?:[^\'\\\\\\r\\n]|\\\\.)*\'?|[^\\s"\',;]+)', '$1' + R, keepsMarks),
  // --- escaped backslash runs ---
  // A JSON document inside a JSON string (`\"password\":\"…\"`): the quoted-key rule with `\"` for each quote; runs of
  // backslashes are read in groups of four, so each run parses one way.
  P('(?i)(\\\\"(?:[\\w.-]*(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|authorization|pass[_-]?phrase)|(?:[\\w.-]*[._-])?(?:pass|pwd|pat)|(?:(?:set|http|session|auth)[_-]?)?cookies?)\\\\"\\s*:\\s*)\\\\"(?:[^"\\\\]|(?:\\\\{4})+[^"\\\\]|(?:\\\\{4})*(?:\\\\[^"\\\\]|\\\\{2}[^"\\\\]|\\\\{3}[^\\\\]))*(?:(?:\\\\{4})*\\\\"|\\\\*\\z)', '$1\\"' + R + '\\"'),
  // The escaped form's number under a long-stem key (`{\"password\":123456}` inside a JSON string).
  P(String.raw`(?i)(\\"(?:[\w.-]*(?:${LONG})|(?:(?:set|http|session|auth)[_-]?)?cookies?)\\"\s*:\s*)-?\d[\w.+-]*`, '$1\\"' + R + '\\"'),
  // Vendor tokens with no credential word near them: Slack app-level, whsec_ webhook signing secrets, Telegram bot
  // (bare or in a Bot API path, `bot` prefix included), Discord bot; incoming-webhook URL secrets (ids kept).
  P('xapp-\\d-[A-Za-z0-9]{1,15}-\\d{6,}-[A-Za-z0-9]{20,}', R),
  P('\\bwhsec_[A-Za-z0-9+/=]{24,}', R),
  P('\\b(?:bot)?\\d{8,10}:[A-Za-z0-9_-]{35}([^A-Za-z0-9_-]|$)', R + '$1'),
  P('\\b[MNO][A-Za-z\\d]{23,27}\\.[\\w-]{6}\\.[\\w-]{27,40}', R),
  P('(hooks\\.slack\\.com/services/T[A-Z0-9]{6,}/B[A-Z0-9]{6,}/)[A-Za-z0-9]{20,}', '$1' + R),
  P('(discord(?:app)?\\.com/api/webhooks/\\d{15,25}/)[A-Za-z0-9_-]{50,}', '$1' + R),
  // A name/value pair whose sibling name field ends in a credential stem (k8s env, SSM): value after or before
  // the name, then the YAML forms (a `|`/`>` block first, then the inline value). Every run is bounded.
  P('(?i)("(?:name|key)"\\s*:\\s*"(?:[^"\\\\\\r\\n]{0,128}?(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|pass[_-]?phrase)|(?:[^"\\\\\\r\\n]{0,128}?[._/:-])?(?:pass|pwd|pat|auth)|(?:(?:set|http|session|auth)[_-]?)?cookies?)"(?:\\s*,\\s*"\\w{1,32}"\\s*:\\s*(?:"[^"\\\\\\r\\n]{0,128}"|[\\w.+-]{1,32})){0,4}\\s*,\\s*"value"\\s*:\\s*)(?:"(?:[^"\\\\]|\\\\.)*(?:"|\\\\?\\z)|-?\\d[\\w.+-]{0,63})', '$1"' + R + '"'),
  P('(?i)("value"\\s*:\\s*)(?:"(?:[^"\\\\\\r\\n]|\\\\.){0,1000}"|-?\\d[\\w.+-]{0,63})((?:\\s*,\\s*"\\w{1,32}"\\s*:\\s*(?:"[^"\\\\\\r\\n]{0,128}"|[\\w.+-]{1,32})){0,4}\\s*,\\s*"(?:name|key)"\\s*:\\s*"(?:[^"\\\\\\r\\n]{0,128}?(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|secret[_-]?key|private[_-]?key|secret|token|password|passwd|credential|pass[_-]?phrase)|(?:[^"\\\\\\r\\n]{0,128}?[._/:-])?(?:pass|pwd|pat|auth)|(?:(?:set|http|session|auth)[_-]?)?cookies?)")', '$1"' + R + '"$2'),
  P('(?im)^([\\t ]*(?:-[\\t ]+)?name:[\\t ]*["\']?(?:[^\\s"\']{0,128}?(?:' + STEMS + ')|(?:[^\\s"\']{0,128}?[._/:-])?(?:pass|pwd|pat|auth)|(?:(?:set|http|session|auth)[_-]?)?cookies?)["\']?[\\t ]*\\r?\\n[\\t ]*value:[\\t ]*)[|>][-+0-9]{0,2}[\\t ]*(?:\\r?\\n[\\t ]+(?:[^\\s\\w-][^\\r\\n]*|-[^\\s][^\\r\\n]*|[\\w.-]+(?:[^\\w.:\\r\\n-][^\\r\\n]*|:[^\\s][^\\r\\n]*)?)\\r?$){1,64}', '$1' + R, keepsSign),
  P('(?im)^([\\t ]*(?:-[\\t ]+)?name:[\\t ]*["\']?(?:[^\\s"\']{0,128}?(?:' + STEMS + ')|(?:[^\\s"\']{0,128}?[._/:-])?(?:pass|pwd|pat|auth)|(?:(?:set|http|session|auth)[_-]?)?cookies?)["\']?[\\t ]*\\r?\\n[\\t ]*value:[\\t ]*)\\S[^\\r\\n]*', '$1' + R, keepsPairFence),
  // Credential flags with a space-separated value; curl basic credentials after a `curl` head (the user is kept),
  // one rule per quoting.
  P('(?i)((?:^|[\\s"\'])--?(?:password|passwd|pass[_-]?phrase|pwd|pass|token|secret|api[_-]?key|mount-encryption-key|access[_-]?token|auth[_-]?token|client[_-]?secret|cookie)(?:=|[\\t ]+))(?:"(?:[^"\\\\\\r\\n]|\\\\.)*"?|\'[^\'\\r\\n]*\'?|(?:[^\\s"\'\\\\-]|\\\\.)(?:[^\\s"\'\\\\]|\\\\.)*)', '$1' + R),
  P('(?i)(\\bcurl\\b[^\\r\\n;&|]{0,256}?[\\t ](?:-u[\\t ]*|--user(?:=|[\\t ]+))"[^"\\s:]{1,64}:)(?:[^"\\\\\\r\\n]|\\\\.)*"?', '$1' + R + '"'),
  P('(?i)(\\bcurl\\b[^\\r\\n;&|]{0,256}?[\\t ](?:-u[\\t ]*|--user(?:=|[\\t ]+))\'[^\'\\s:]{1,64}:)[^\'\\r\\n]*\'?', '$1' + R + '\''),
  P('(?i)(\\bcurl\\b[^\\r\\n;&|]{0,256}?[\\t ](?:-u[\\t ]*|--user(?:=|[\\t ]+))[^\\s:"\']{1,64}:)[^\\s"\']+', '$1' + R),
];
// What an answer writes for a reader. These run last, on what every rule above and the entropy rule have left, so they
// can only hide more: run earlier they would take a key away from a rule that needs it for the line below.
const LATER: Rule[] = [
  P(PAIR_BLOCK, '$1' + R), // these two first: a sign is held for them (claimed), no other rule may take its name
  P(YAML_BLOCK, '$1' + R),
  P(MARKED_CODE, '$1 ' + R, keepsBlock(false)), // before the rules for one line
  P(PAIR_CODE, '$1 ' + R, keepsBlock(true)),
  P(MARKED_LINE, '$1' + R, keepsLine),
  P(MARKED_ROW, '$1' + R, keepsRow),
  P(MARKED_WORD, '$1' + R, keepsLine),
  P(PAIR_LINE, '$1' + R, keepsPairFence),
  P(YAML_CELL, '$1' + R),
];
const PEM = re2('(?s)-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----.*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|\\z)');
const SENSITIVE_KEY = re2('(?i)(?:(?:^|[._-])(?:api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|secret|token|password|passwd|pass[_-]?phrase|credential|authorization|auth|pass|pwd|pat)|^(?:(?:set|http|session|auth)[_-]?)?cookies?)$');
// SENSITIVE_KEY without the short stems pass, pwd and pat (the agent's long-key rule).
const SENSITIVE_LONG_KEY = re2('(?i)(?:(?:^|[._-])(?:api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key|(?:aws[_-]?)?secret[_-]?access[_-]?key|secret[_-]?key|secret|token|password|passwd|pass[_-]?phrase|credential|authorization|auth)|^(?:(?:set|http|session|auth)[_-]?)?cookies?)$');
const CRED_KEYWORD = re2('(?i)(api[_-]?key|secret|token|password|passwd|pass[_-]?phrase|credential|auth|\\bkey\\b|(?:\\b|_)(?:pass|pwd|pat)(?:\\b|_))');
const ENTROPY_BITS = 4.5, ENTROPY_NEAR = 40;

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
function wellFormed(s: unknown): string { return String(s).replace(LONE, '�'); }

// Each span [a, b) of s (ascending, disjoint) becomes [REDACTED].
function replaceSpans(s: string, spans: Span[]): string {
  if (!spans.length) return s;
  let out = '', last = 0;
  for (let i = 0; i < spans.length; i++) {
    const [a, b] = spans[i] as Span;
    out += s.slice(last, a) + R;
    last = b;
  }
  return out + s.slice(last);
}

// <private>…</private>, case-insensitive (ASCII only, so offsets stay put), nested blocks
// redacted at the outermost open tag, an unclosed one through the end of the text. One pass over
// the tags in order: a close tag outside a block is text.
function privateSpans(s: string): Span[] {
  const low = s.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); }), spans: Span[] = [];
  if (low.indexOf('<private>') === -1) return spans;
  const TAG = /<(\/?)private>/g;
  let from = 0, depth = 0, m: RegExpExecArray | null;
  while ((m = TAG.exec(low))) {
    if (!m[1]) {
      if (depth++ === 0) from = m.index;
    } else if (depth > 0 && --depth === 0) spans.push([from, m.index + m[0].length]);
  }
  if (depth > 0) spans.push([from, s.length]);
  return spans;
}
function stripPrivateTags(s: string): string { return replaceSpans(s, privateSpans(s)); }

// UTF-8 byte offset of every UTF-16 index of s.
function byteOffsets(s: string): number[] {
  const off = [0];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    off.push((off[i] as number) + (c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdfff ? 2 : 3));
  }
  return off;
}
// Summed in byte order, as shannonBitsPerChar does.
function bitsPerChar(t: string): number {
  const freq: number[] = [], n = t.length;
  let bits = 0;
  for (let i = 0; i < n; i++) freq[t.charCodeAt(i)] = (freq[t.charCodeAt(i)] || 0) + 1;
  for (let c = 0; c < freq.length; c++) {
    const f = freq[c];
    if (f) bits -= (f / n) * Math.log2(f / n);
  }
  return bits;
}
// Runs of [A-Za-z0-9+/=_-] of 32+ above 4.5 bits/char, within 40 bytes of a credential
// keyword (or with one inside the run), become [REDACTED].
function entropySpans(s: string): Span[] {
  const toks: Span[] = [], spans: Span[] = [], re = /[A-Za-z0-9+/=_-]{32,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) toks.push([m.index, m.index + m[0].length]);
  if (!toks.length) return spans;
  const kws: Span[] = [];
  CRED_KEYWORD.lastIndex = 0;
  while ((m = CRED_KEYWORD.exec(s))) { kws.push([m.index, m.index + m[0].length]); if (!m[0].length) CRED_KEYWORD.lastIndex++; }
  if (!kws.length) return spans;
  // Tokens and keywords both ascend. Keywords are spelled in token characters and tokens are
  // whole runs of them, so a keyword lies wholly inside a token or wholly outside it. One cursor
  // q, the first keyword starting at or after the token, is then the nearest keyword inside or
  // after it (the distance is negative inside), and q-1 the nearest one before it.
  const off = byteOffsets(s), at = (i: number): number => off[i] as number, kw = (i: number): Span => kws[i] as Span;
  let q = 0;
  toks.forEach(function (t) {
    while (q < kws.length && kw(q)[0] < t[0]) q++;
    const near = (q > 0 && at(t[0]) - at(kw(q - 1)[1]) <= ENTROPY_NEAR) ||
      (q < kws.length && at(kw(q)[0]) - at(t[1]) <= ENTROPY_NEAR);
    if (near && bitsPerChar(s.slice(t[0], t[1])) > ENTROPY_BITS) spans.push(t);
  });
  return spans;
}
function stripHighEntropy(s: string): string { return replaceSpans(s, entropySpans(s)); }

// The agent's held: until the entropy rule is through, a placeholder stands for each part that a later rule needs, as
// long and of the same shape as R, because that rule measures its way to a name.
const HELD_LETTERS = 'BCDFGHJKLMNPQRST'; // no vowel: a placeholder spells no name
const HELD = new RegExp('\\[ZQ([' + HELD_LETTERS + ']{6})\\]', 'g'), IS_HELD = new RegExp('^' + HELD.source + '$');
const hasHeld = (s: string): boolean => s.search(HELD) >= 0;
function heldName(n: number): string {
  let name = '';
  for (let i = 0; i < 6; i++) { name = HELD_LETTERS.charAt(n % 16) + name; n = Math.floor(n / 16); }
  return '[ZQ' + name + ']';
}
const heldNumber = (name: string): number => [...name].reduce((n, c) => n * 16 + HELD_LETTERS.indexOf(c), 0);
// The values [a, b) a rule takes from s: whole (hide null), or held but for the parts in hide.
interface Taken { a: number; b: number; hide: Span[] | null }
function takes(s: string, rule: RegExp, keep: Keep): Taken[] {
  const out: Taken[] = [];
  for (const m of s.matchAll(rule)) {
    const a = m.index + (m[1] ?? '').length, b = m.index + m[0].length, value = s.slice(a, b);
    if (value === R || IS_HELD.test(value)) continue;
    const kept = keeps(keep, s, m);
    // A rule can take less than the line: a part that begins behind its value is none of its own.
    out.push({ a, b, hide: kept === false ? null : kept === true ? [] : kept.filter(([i]) => i < b).map(([i, j]) => [i, Math.min(j, b)]) });
  }
  return out;
}
function runFirst(s: string): string {
  const held: string[] = [], isOwn = hasHeld(s);
  for (const [rule, repl, keep] of PATTERNS) {
    if (typeof rule === 'function') s = replaceSpans(s, rule(s));
    else if (!keep || isOwn) s = s.replace(rule, repl); // the text has such a placeholder itself: nothing is held
    else {
      let out = '', last = 0;
      for (const { a, b, hide } of takes(s, rule, keep)) {
        out += s.slice(last, a) + (hide ? heldName(held.push(partOf(s, a, b, hide)) - 1) : R);
        last = b;
      }
      s = out + s.slice(last);
    }
  }
  s = stripHighEntropy(s);
  // A held part can hold another one. The signs come last, and a sign holds none.
  const part = (name: string): string => held[heldNumber(name)] ?? R;
  for (let i = 0; held.length && i < 8 && hasHeld(s); i++) s = s.replace(HELD, (all, name: string, at: number, t: string) => isSign(part(name), t, at + all.length) ? all : part(name));
  if (!held.length || !hasHeld(s)) return s;
  const keep = claimed(s, part);
  let n = 0;
  return s.replace(HELD, (_all, name: string) => keep[n++] ? part(name) : R);
}
// Whether the held part is the sign of a YAML block, and not a lone ">" or "|" with something behind it on its line.
const isSign = (part: string, s: string, end: number): boolean => /^[|>]/.test(part) && !(part.length === 1 && MORE_BEHIND.test(s.slice(end, end + 200)));
/** For each placeholder in s, all of them signs: whether a rule for a YAML block takes the sign once it is back. Any other goes: its name may be gone by now. */
function claimed(s: string, partOfName: (name: string) => string): boolean[] {
  const at: number[] = [], spans: Span[] = [];
  let full = '', last = 0;
  for (const m of s.matchAll(HELD)) { full += s.slice(last, m.index); at.push(full.length); full += partOfName(m[1] as string); last = m.index + m[0].length; }
  full += s.slice(last);
  for (const [rule] of LATER.slice(0, 2)) for (const m of full.matchAll(rule as RegExp)) spans.push([m.index + (m[1] ?? '').length, m.index + m[0].length]);
  spans.sort((a, b) => a[0] - b[0]);
  let i = 0, end = 0;
  return at.map((n) => { for (; i < spans.length && (spans[i] as Span)[0] <= n; i++) end = Math.max(end, (spans[i] as Span)[1]); return n < end; });
}
const partOf = (s: string, a: number, b: number, hide: Span[]): string => replaceSpans(s.slice(a, b), hide.map(([i, j]) => [i - a, j - a]));
// The agent's own scrub: private tags, PEM private keys, the pattern list in order, the entropy fallback, the later rules.
function goStrip(input: unknown): string {
  if (input === '' || input == null) return '';
  let s = runFirst(stripPrivateTags(wellFormed(input)).replace(PEM, R));
  for (const [rule, repl, keep] of LATER) {
    let out = '', last = 0;
    for (const e of ruleEdits(s, rule, repl, keep)) { out += s.slice(last, e.a) + e.head + R + e.tail; last = e.b; }
    s = out + s.slice(last);
  }
  return s;
}

// The credential formats (WHOLE) found inside a word: after any character but a letter or digit (after '_', '-',
// '.': copy_AKIA…), case ignored, and no guard after the match (AWS wants no
// [0-9A-Z] after its key). TAIL is such a guard: a final group that may end the text ('…|$)'), a lookahead, or
// a final '$' or '\z'. A key glued to a letter or digit (xAKIA…) is not looked for, so kebab-case names such as
// desk-booking-service-production stay as they are. The JWT format is found by
// jwtSpans(s, true), never by a RegExp (see jwtSpans).
const TAIL = /(?:\((?:\?:)?(?:[^()\\]|\\.)*\|\$\)|\(\?[=!](?:[^()\\]|\\.)*\)|\$|\\z)$/;
let EMBED: RegExp | undefined;
function embedSource(src: string): string {
  const f: string[] = /^\(\?([a-z]+)\)/.exec(src) || ['', ''];
  return '(?' + (f[1] as string).replace('i', '') + 'i)' + src.slice((f[0] as string).length).replace(/((?:^|[^\\])(?:\\\\)*)\\b/g, '$1').replace(TAIL, '');
}
function embedRe(): RegExp {
  return EMBED = EMBED || new RegExp(WHOLE.filter(function (src) { return src !== JWT; })
    .map(function (src) { return '(?<![A-Za-z0-9])(?:' + re2(embedSource(src), 'u').source + ')'; }).join('|'), 'gu');
}
function embedded(v: unknown): boolean {
  const re = embedRe(), text = String(v);
  re.lastIndex = 0;
  return re.test(text) || jwtSpans(text, true).length > 0;
}
// A token: a run between spaces, quotes, brackets and the separators of paths, pairs and lists.
const TOKEN = /[^\s"'`<>()[\]{},;\/\\|=:]+/g;
// What the agent's scrub left, with each token that holds an embedded credential replaced whole; a match across
// separators (no format has one today) is replaced as matched.
function redactEmbedded(input: unknown): string {
  if (typeof input !== 'string' || !embedded(input)) return input as string;
  let s: string = input;
  s = s.replace(TOKEN, function (t) { return embedded(t) ? R : t; });
  if (!embedded(s)) return s;
  s = s.replace(embedRe(), R);
  return replaceSpans(s, jwtSpans(s, true));
}
// Every Logs output of log text (rows, program output, Explain, export, copy) is scrubbed by strip, stripDeep
// or stripSnapshot: each is the shared scrub rules' port (goStrip) plus redactEmbedded.
function strip(s: unknown): string { return redactEmbedded(goStrip(s)); }

// Inserts '_' at each ASCII lower/digit → upper hump, so camelCase keys meet the key rule.
function splitCamel(k: string): string { return k.replace(/([a-z0-9])(?=[A-Z])/g, '$1_'); }
function keyIsSensitive(k: string): boolean {
  SENSITIVE_KEY.lastIndex = 0;
  if (SENSITIVE_KEY.test(k)) return true;
  const s = splitCamel(k);
  SENSITIVE_KEY.lastIndex = 0;
  return s !== k && SENSITIVE_KEY.test(s);
}
// keyIsSensitive without the short stems: the key names a credential through a longer stem, raw or camel-split.
function longKeyIsSensitive(k: string): boolean {
  SENSITIVE_LONG_KEY.lastIndex = 0;
  if (SENSITIVE_LONG_KEY.test(k)) return true;
  const s = splitCamel(k);
  SENSITIVE_LONG_KEY.lastIndex = 0;
  return s !== k && SENSITIVE_LONG_KEY.test(s);
}
// strings.EqualFold with an ASCII word: ASCII case, and K (U+212A) folds with k, ſ (U+017F) with s.
function foldEq(k: string, word: string): boolean {
  if (k.length !== word.length) return false;
  for (let i = 0; i < k.length; i++) {
    const c = k.charAt(i), f = c === '\u212a' ? 'k' : c === '\u017f' ? 's' : /[A-Z]/.test(c) ? c.toLowerCase() : c;
    if (f !== word.charAt(i)) return false;
  }
  return true;
}
// Short stems, as the agent keeps them: pass, pwd and pat are ordinary words too (a test summary's "pass": 12, an environment's
// "PWD": "/work"), so under a key sensitive ONLY through one of them a number is kept, and so is an absolute or home
// path under a bare pwd key. A long stem (db_password) still redacts every value but a boolean.
function shortStemKeeps(k: string, v: unknown): boolean {
  if (longKeyIsSensitive(k)) return false;
  if (typeof v === 'number') return true;
  return typeof v === 'string' && foldEq(k, 'pwd') && (v.charAt(0) === '/' || v.charAt(0) === '~');
}
// The agent's pair-name rule: the NAME of a name/value pair names a credential when the same word as a key would, or the
// last segment of an SSM path or ARN does. A name over 256 UTF-8 bytes is not scanned and counts as one (fail closed).
const PAIR_NAME_MAX = 256;
function pairNameIsSecret(name: string): boolean {
  if (new TextEncoder().encode(name).length > PAIR_NAME_MAX) return true;
  if (keyIsSensitive(name)) return true;
  const i = Math.max(name.lastIndexOf('/'), name.lastIndexOf(':'));
  return i >= 0 && i + 1 < name.length && keyIsSensitive(name.slice(i + 1));
}
// The agent's name/value pair rule: an object whose name field (`name` or `key`, any case) is a string naming a
// credential (k8s env lists, SSM parameters, {"key":…,"value":…} settings); its `value` fields are redacted.
function pairSecret(rec: Record<string, unknown>): boolean {
  return Object.keys(rec).some(function (k) {
    const n = rec[k];
    return (foldEq(k, 'name') || foldEq(k, 'key')) && typeof n === 'string' && pairNameIsSecret(n);
  });
}
// Order of Go's sort.Strings: UTF-8 bytes, which is code point order.
function byteCompare(a: string, b: string): number {
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const x = a.codePointAt(i) as number, y = b.codePointAt(j) as number;
    if (x !== y) return x < y ? -1 : 1;
    i += x > 0xffff ? 2 : 1;
    j += y > 0xffff ? 2 : 1;
  }
  return i < a.length ? 1 : j < b.length ? -1 : 0;
}
function own(o: object, k: string): boolean { return Object.prototype.hasOwnProperty.call(o, k); }
// An own, enumerable key even for "__proto__", which plain assignment turns into a prototype.
function put(o: object, k: string, v: unknown): void { Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); }

// The agent's deep scrub over a JSON value: strings stripped, a credential key
// redacts its whole value unless it is a boolean (or shortStemKeeps keeps it), the value of a name/value pair whose
// name is a credential is redacted (pairSecret), a key that holds a secret is stripped too
// (collisions get #2, #3… in byte order of the original keys), containers past depth 16 become
// "[truncated]". Returns a new value; the input is not changed.
function deepWith(strip: (s: unknown) => string): (v: unknown, depth?: number) => unknown {
  return function stripDeep(v: unknown, depth = 0): unknown {
    const obj = v !== null && typeof v === 'object';
    if (depth > MAX_DEPTH && obj) return TRUNC;
    if (typeof v === 'string') return strip(v);
    if (!obj) return v;
    if (Array.isArray(v)) return v.map(function (e) { return stripDeep(e, depth + 1); });
    const rec = v as Record<string, unknown>, out = {}, secret: string[] = [], pair = pairSecret(rec);
    const value = (k: string): unknown => (keyIsSensitive(k) && typeof rec[k] !== 'boolean' && !shortStemKeeps(k, rec[k]) ? R : stripDeep(rec[k], depth + 1));
    Object.keys(rec).forEach(function (k) {
      if (strip(k) !== k) secret.push(k);
      else put(out, k, pair && foldEq(k, 'value') && typeof rec[k] !== 'boolean' ? R : value(k));
    });
    secret.sort(byteCompare).forEach(function (k) {
      const sk = wellFormed(strip(k));
      let name = sk, n = 2;
      while (own(out, name)) name = sk + '#' + n++;
      put(out, name, value(k));
    });
    return out;
  };
}
const stripDeep = deepWith(strip), goStripDeep = deepWith(goStrip);

// A snapshot as plain text, before any rule sees it, with the lines kept.
// Escape sequences are dropped as they are scanned (CSI to a final 0x40-0x7e,
// OSC/DCS/SOS/PM/APC to BEL or ESC \, otherwise ESC plus one; an unterminated run goes to the
// end), \t becomes a space, other C0, DEL, C1, bidi controls and lone surrogates are dropped;
// \n stays. A secret an escape split in two, even over a line break, is whole again before
// strip, and the window-edge rules see the text as it shows.
const BIDI = /^[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]$/;
// In a snapshot's atom view (plainView with marks) each "[REDACTED]" is one atom: an ESC before it drops only the ESC,
// and an escape body (CSI parameters, OSC text) swallows it whole like any other character, so a marker
// inside an escape never splits the text around it. plain() itself, and plainView without marks, never has one.
function cp(a: string[], i: number): number { return a[i] === R ? 0x110000 : (a[i] as string).codePointAt(0) as number; }
function skipEsc(a: string[], i: number): number {
  const n = a.length;
  let j = i + 2;
  if (i + 1 >= n) return n;
  if (a[i + 1] === R) return i + 1;
  if (a[i + 1] === '[') {
    while (j < n && (cp(a, j) < 0x40 || cp(a, j) > 0x7e)) j++;
    return j < n ? j + 1 : j;
  }
  if (']PX^_'.indexOf(a[i + 1] as string) === -1) return i + 2;
  for (; j < n; j++) {
    if (a[j] === '\u0007') return j + 1;
    if (a[j] === '\u001b' && a[j + 1] === '\\') return j + 2;
  }
  return n;
}
// What plain keeps of atom a[i] (not an ESC): \n, a space for \t, nothing for a control, else the atom.
function kept(a: string[], i: number): string {
  const c = cp(a, i);
  if (c === 10) return '\n';
  if (c === 9) return ' ';
  return c >= 0x20 && c !== 0x7f && !(c >= 0x80 && c <= 0x9f) && !(c >= 0xd800 && c <= 0xdfff) && !BIDI.test(a[i] as string) ? (a[i] as string) : '';
}
function plain(s: unknown): string {
  const a = Array.from(String(s == null ? '' : s));
  let out = '', i = 0;
  while (i < a.length) {
    if (cp(a, i) === 0x1b) i = skipEsc(a, i);
    else out += kept(a, i++);
  }
  return out;
}

// pre-pass for a program-output snapshot, which may start inside a key block. Both
// rules only add redaction:
//   R-END: an `-----END … KEY-----` marker with no BEGIN of the same label before it: the text
//   from the start through that marker's line becomes [REDACTED].
//   R-B64RUN: 3 or more consecutive lines that are each 40+ base64 characters become one
//   [REDACTED] line.
const MARK = /-----(BEGIN|END) ([A-Z0-9 ]*KEY(?: BLOCK)?)-----/g;
// R-END: where the redaction ends (before the line break after the last orphan END), or -1.
function orphanEnd(s: string): number {
  const open: Record<string, number> = {};
  let end = -1, m: RegExpExecArray | null;
  MARK.lastIndex = 0;
  while ((m = MARK.exec(s))) {
    const label = m[2] as string;
    if (m[1] === 'BEGIN') open[label] = (open[label] || 0) + 1;
    else if (open[label]) open[label]--;
    else end = m.index + m[0].length;
  }
  if (end === -1) return -1;
  const eol = s.slice(end).search(/[\r\n]/);
  return eol === -1 ? s.length : end + eol;
}
// R-B64RUN: each run as a span, without the last line's \r.
function base64Runs(s: string): Span[] {
  const lines = s.split('\n'), spans: Span[] = [];
  let from = 0, end = 0, count = 0, pos = 0;
  for (let i = 0; i <= lines.length; i++) {
    const line = lines[i] as string;
    if (i < lines.length && /^[A-Za-z0-9+/=]{40,}\r?$/.test(line)) {
      if (count++ === 0) from = pos;
      end = pos + line.length;
    } else {
      if (count >= 3) spans.push([from, s.charCodeAt(end - 1) === 13 ? end - 1 : end]);
      count = 0;
    }
    if (i < lines.length) pos += line.length + 1;
  }
  return spans;
}
function windowEdges(input: string): string {
  const o = orphanEnd(input);
  const s = o !== -1 ? R + input.slice(o) : input;
  return replaceSpans(s, base64Runs(s));
}
// A snapshot (program output, exec output) is read three ways, and each way alone misses something:
//   - as it came: a secret an escape split in two is not whole here;
//   - made plain, each "[REDACTED]" one atom: an ESC eats the next character, so `ESC-----BEGIN` is no marker
//     and `ESC<private>` no tag;
//   - made plain as plain() makes it: the `[` of a "[REDACTED]" ends a CSI before it, so a marker inside CSI
//     parameters, which the atom view lets the CSI run past, cannot carry the CSI over a line break or a name.
// Each view runs the window-edge rules and the port, and each text a rule removes is recorded as an interval
// of the raw snapshot. The output is the atom view with each merged interval shown as one [REDACTED], so
// nothing any view removed survives. The escapes are parsed once, on the raw text, so a redaction never
// moves where an escape ends; a "[REDACTED]" already in the text is never a boundary of the output (see cp).
//
// A view is its text plus, for each UTF-16 unit, the raw interval [lo, hi) it came from. The intervals
// ascend, so a view range [a, b) came from [lo[a], hi[b - 1]).
// The text as it came, its lone surrogates dropped (U+FFFD, as strip would make them, would join nothing an
// escape split).
function rawView(raw: string): View {
  const t = raw.replace(LONE, ''), lo = new Int32Array(t.length), hi = new Int32Array(t.length);
  let k = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && (raw.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      lo[k] = i; hi[k] = i + 1; lo[k + 1] = i + 1; hi[k + 1] = i + 2; k += 2; i++;
    } else if (c < 0xd800 || c > 0xdfff) { lo[k] = i; hi[k] = i + 1; k++; }
  }
  return { t, lo, hi, red: [] };
}
// plain()'s pass over the raw text; with marks, each "[REDACTED]" is one atom. A lone surrogate is an atom too
// (an ESC may eat it, as in plain), then dropped. plain never lengthens an atom, so raw.length bounds the view.
function plainView(raw: string, marks: boolean): View {
  const a: string[] = [], at: number[] = [];
  let i = 0, next = marks ? raw.indexOf(R) : -1;
  while (i < raw.length) {
    let w: number;
    if (i === next) {
      w = R.length;
      next = raw.indexOf(R, i + w);
    } else {
      const c = raw.charCodeAt(i);
      w = c >= 0xd800 && c <= 0xdbff && (raw.charCodeAt(i + 1) & 0xfc00) === 0xdc00 ? 2 : 1;
    }
    a.push(raw.substr(i, w));
    at.push(i);
    i += w;
  }
  at.push(raw.length);
  const lo = new Int32Array(raw.length), hi = new Int32Array(raw.length);
  let t = '', k = 0;
  i = 0;
  while (i < a.length) {
    if (cp(a, i) === 0x1b) { i = skipEsc(a, i); continue; }
    const keep = kept(a, i);
    for (let j = 0; j < keep.length; j++) { lo[k] = at[i] as number; hi[k] = at[i + 1] as number; k++; }
    t += keep;
    i++;
  }
  return { t, lo: lo.subarray(0, k), hi: hi.subarray(0, k), red: [] };
}
// Writes each edit {a, b, head, tail} of v (ascending, disjoint) as head + [REDACTED] + tail, as strip
// writes it. What of [a, b) already reads as head at its start, or as tail at its end, stays (a `"`, a
// `Bearer `); the rest is recorded in v.red. The written text maps to the raw interval of what it replaced.
function edit(v: View, edits: Edit[]): View {
  if (!edits.length) return v;
  const t = v.t, n = t.length, cuts: [number, number, string][] = [];
  const lo0 = (i: number): number => v.lo[i] as number, hi0 = (i: number): number => v.hi[i] as number;
  let size = n;
  for (const e of edits) {
    let s0 = e.a, s1 = e.b;
    while (s0 < s1 && s0 - e.a < e.head.length && t.charCodeAt(s0) === e.head.charCodeAt(s0 - e.a)) s0++;
    while (s1 > s0 && e.b - s1 < e.tail.length && t.charCodeAt(s1 - 1) === e.tail.charCodeAt(e.tail.length - 1 - (e.b - s1))) s1--;
    const mid = e.head.slice(s0 - e.a) + R + e.tail.slice(0, e.tail.length - (e.b - s1));
    if (s0 < s1) v.red.push([lo0(s0), hi0(s1 - 1)]);
    cuts.push([s0, s1, mid]);
    size += mid.length - (s1 - s0);
  }
  let out = '', k = 0, last = 0;
  const lo = new Int32Array(size), hi = new Int32Array(size);
  for (const [s0, s1, mid] of cuts) {
    out += t.slice(last, s0) + mid;
    for (let j = last; j < s0; j++) { lo[k] = lo0(j); hi[k] = hi0(j); k++; }
    // an empty cut (nothing removed) maps its text to the point where it stands
    const l = s0 < s1 || s0 < n ? lo0(s0) : n ? hi0(n - 1) : 0;
    const h = s0 < s1 ? hi0(s1 - 1) : l;
    for (let j = 0; j < mid.length; j++) { lo[k] = l; hi[k] = h; k++; }
    last = s1;
  }
  out += t.slice(last);
  for (let j = last; j < n; j++) { lo[k] = lo0(j); hi[k] = hi0(j); k++; }
  return { t: out, lo, hi, red: v.red };
}
function spanEdits(spans: Span[]): Edit[] { return spans.map(function (sp) { return { a: sp[0], b: sp[1], head: '', tail: '' }; }); }
// The matches of a strip rule as edits; the replacement's text before and after [REDACTED], groups filled in.
function ruleEdits(s: string, re: RegExp | Scanner, repl: string, keep?: Keep): Edit[] {
  if (typeof re === 'function') return spanEdits(re(s));
  const k = repl.indexOf(R), edits: Edit[] = [];
  let m: RegExpExecArray | null = null;
  const fill = (tpl: string): string => tpl.replace(/\$(\d)/g, function (_x, g: string) { const v = (m as RegExpExecArray)[Number(g)]; return v === undefined ? '' : v; });
  re.lastIndex = 0;
  while ((m = re.exec(s))) {
    const kept = keep ? keeps(keep, s, m) : false;
    if (kept !== false) {
      if (kept !== true) for (const e of spanEdits(kept)) edits.push(e); // no spread: a block can hold 100,000 parts
      continue;
    }
    edits.push({ a: m.index, b: m.index + m[0].length, head: fill(repl.slice(0, k)), tail: fill(repl.slice(k + R.length)) });
    if (!m[0].length) re.lastIndex++; // as String.replace steps past an empty match
  }
  return edits;
}
// runFirst's held parts on a view: each character of a part keeps the place in the raw text it stands for.
type Piece = Pick<View, 't' | 'lo' | 'hi'>;
const pieceOf = (v: View, a: number, b: number): Piece => ({ t: v.t.slice(a, b), lo: v.lo.slice(a, b), hi: v.hi.slice(a, b) });
function joined(pieces: Piece[]): Piece {
  let n = 0;
  for (const p of pieces) n += p.t.length;
  const lo = new Int32Array(n), hi = new Int32Array(n);
  n = 0;
  for (const p of pieces) { lo.set(p.lo, n); hi.set(p.hi, n); n += p.t.length; }
  return { t: pieces.map((p) => p.t).join(''), lo, hi };
}
// The view with each [a, b) (ascending, disjoint) replaced by a piece.
function patch(v: View, cuts: [number, number, Piece][]): View {
  const pieces: Piece[] = [];
  let last = 0;
  for (const [a, b, piece] of cuts) { pieces.push(pieceOf(v, last, a), piece); last = b; }
  pieces.push(pieceOf(v, last, v.t.length));
  return { ...joined(pieces), red: v.red };
}
function holdView(v: View, rule: RegExp, keep: Keep, held: Piece[]): View {
  // t in the place of [a, b), every character of it for the whole of what stood there
  const mark = (t: string, a: number, b: number): Piece => ({ t, lo: new Int32Array(t.length).fill(v.lo[a] as number), hi: new Int32Array(t.length).fill(v.hi[b - 1] as number) });
  const gone = (a: number, b: number): Piece => { v.red.push([v.lo[a] as number, v.hi[b - 1] as number]); return mark(R, a, b); };
  return patch(v, takes(v.t, rule, keep).map(({ a, b, hide }) => {
    if (!hide) return [a, b, gone(a, b)];
    const pieces: Piece[] = [];
    let last = a;
    for (const [i, j] of hide) { pieces.push(pieceOf(v, last, i)); if (j > i) pieces.push(gone(i, j)); last = j; }
    pieces.push(pieceOf(v, last, b));
    return [a, b, mark(heldName(held.push(joined(pieces)) - 1), a, b)];
  }));
}
// strip's steps on a view, in strip's order (a view has no lone surrogates, so wellFormed has nothing to do).
function stripView(v: View): View {
  v = edit(v, spanEdits(privateSpans(v.t)));
  v = edit(v, ruleEdits(v.t, PEM, R));
  const held: Piece[] = [], isOwn = hasHeld(v.t);
  for (const [rule, repl, keep] of PATTERNS) v = keep && !isOwn ? holdView(v, rule as RegExp, keep, held) : edit(v, ruleEdits(v.t, rule, repl));
  v = edit(v, spanEdits(entropySpans(v.t)));
  for (let i = 0; held.length && i < 8 && hasHeld(v.t); i++) {
    v = patch(v, [...v.t.matchAll(HELD)].flatMap((m): [number, number, Piece][] => {
      const end = m.index + m[0].length, part = held[heldNumber(m[1] as string)];
      return !part || isSign(part.t, v.t, end) ? [] : [[m.index, end, part]];
    }));
  }
  if (held.length && hasHeld(v.t)) {
    const keep = claimed(v.t, (name) => held[heldNumber(name)]?.t ?? R), names = [...v.t.matchAll(HELD)];
    const whole = v;
    v = patch(v, names.flatMap((m, i): [number, number, Piece][] => {
      const end = m.index + m[0].length, part = held[heldNumber(m[1] as string)];
      if (keep[i] && part) return [[m.index, end, part]];
      const lo = whole.lo[m.index] as number, hi = whole.hi[end - 1] as number;
      whole.red.push([lo, hi]);
      return [[m.index, end, { t: R, lo: new Int32Array(R.length).fill(lo), hi: new Int32Array(R.length).fill(hi) }]];
    }));
  }
  for (const [rule, repl, keep] of LATER) v = edit(v, ruleEdits(v.t, rule, repl, keep));
  return v;
}
// windowEdges' steps on a view.
function windowView(v: View): View {
  const o = orphanEnd(v.t);
  const w = o !== -1 ? edit(v, [{ a: 0, b: o, head: '', tail: '' }]) : v;
  return edit(w, spanEdits(base64Runs(w.t)));
}
function stripSnapshot(s: unknown): string { return redactEmbedded(goStripSnapshot(s)); }
function goStripSnapshot(input: unknown): string {
  const raw = String(input == null ? '' : input), shown = plainView(raw, true), merged: Span[] = [];
  const iv = stripView(windowView(rawView(raw))).red.concat(stripView(windowView(shown)).red, stripView(windowView(plainView(raw, false))).red);
  iv.sort(function (p, q) { return p[0] - q[0]; });
  for (const [a, b] of iv) {
    const top = merged[merged.length - 1];
    if (b <= a) continue; // written text only: nothing of the raw snapshot
    if (top && a <= top[1]) top[1] = Math.max(top[1], b);
    else merged.push([a, b]);
  }
  // the atom view, each run of units inside one merged interval written as one [REDACTED]
  const t = shown.t, lo = (i: number): number => shown.lo[i] as number, mg = (i: number): Span => merged[i] as Span;
  let out = '', from = 0, j = 0, k = 0;
  while (j < t.length) {
    while (k < merged.length && mg(k)[1] <= lo(j)) k++;
    if (k === merged.length || mg(k)[0] >= (shown.hi[j] as number)) { j++; continue; }
    out += t.slice(from, j) + R;
    while (j < t.length && lo(j) < mg(k)[1]) j++;
    from = j;
    k++;
  }
  return out + t.slice(from);
}

// Cut an already-scrubbed string to max UTF-16 units without splitting a surrogate pair; a cut
// string ends with '…'. Returns {text, cut}.
function cut(input: unknown, max: number): { text: string; cut: boolean } {
  const s = String(input == null ? '' : input);
  if (s.length <= max) return { text: s, cut: false };
  let n = Math.max(0, max - 1);
  const c = s.charCodeAt(n - 1);
  if (n > 0 && c >= 0xd800 && c <= 0xdbff) n--;
  return { text: s.slice(0, n) + '…', cut: true };
}

/** The scrubber Logs shows, copies, exports and sends to Explain through (the display pass adds redactEmbedded). */
export const HubLogsScrub = {
  REDACTED: R,
  strip,
  stripDeep: stripDeep as <T>(v: T) => T,
  stripSnapshot,
  windowEdges,
  plain,
  sources: SRC,
  embedded,
  /** The Go-equal ports alone, without the display pass (what the golden compares). */
  go: { strip: goStrip, stripDeep: goStripDeep, stripSnapshot: goStripSnapshot },
  embedSource,
  whole: WHOLE,
  jwtSpans,
  keyIsSensitive,
  byteCompare,
  put,
  privateTags: stripPrivateTags,
  entropy: stripHighEntropy,
  wellFormed,
  cut,
  re2,
};
