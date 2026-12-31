// The programming and settings languages of kit/data/highlight.ts that need no more than a table: how a comment, a string
// and a number look, and which words are the language's own. A table is built the first time its language is shown.
import { DQ, FOLLOWED_BY_PAREN, SPACE, SQ, afterSpace, at, column0, lastWord, lineStart, words, type Kind, type Rule } from './highlightLex';

export type TableLang =
  | 'php' | 'sql' | 'go' | 'rust' | 'c' | 'cpp' | 'csharp' | 'java' | 'kotlin' | 'swift' | 'ruby' | 'lua' | 'toml' | 'dockerfile' | 'makefile' | 'nix' | 'graphql'
  | 'powershell' | 'generic';

const SLASHES: Rule = ['com', /\/\/[^\n]*/y];
const BLOCK: Rule = ['com', /\/\*[\s\S]*?(?:\*\/|$)/y];
const HASH: Rule = ['com', /#[^\n]*/y];
const TRIPLE: Rule = ['str', /"""[\s\S]*?(?:"""|$)/y];
const CLOSED_DQ = /"(?:[^"\\\n]|\\.){0,1000}"/y;
const CLOSED_SQ = /'(?:[^'\\\n]|\\.){0,1000}'(?!\w)/y;
const NUMBER: Rule = [
  'num',
  /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)(?:[uif](?:8|16|32|64|128|size)|[uUlLfFdDmM]{1,3})?(?![\w$])/y,
];
// What stands after the number rule: a digit run that is no number is taken whole, so it is never tried digit by digit.
const REST: readonly Rule[] = [['text', /\d[\w$]*/y], ['punct', /[{}()[\];,.:?=<>+\-*/%!&|^~@#$\\]/y]];

// The word after one of these is the name of what is defined.
const DEFINES = words('class struct enum interface trait impl type fn func fun function def module namespace record object protocol package');

/** The kind of a word: a keyword, a fixed value, a name that is defined or called, or plain. `ci`: in any case. `arrow`: `->`
 *  leads to a member; `'type'` where it names a result's type too (C++ `f()->int`). Elsewhere it leads to a type or a value. */
function named(kw: string, lit = 'true false null', ci = false, arrow: boolean | 'type' = false): Kind {
  const own = words(kw);
  const fixed = words(lit);
  return (m, src, end, out) => {
    const w = ci ? m.toLowerCase() : m;
    // A member is no keyword: after `.` and `->`, and after `::` where it is called.
    const from = end - m.length;
    const mark = src.slice(Math.max(0, from - 2), from);
    const member = src[from - 1] === '.'
      || (mark === '->' && arrow !== false && (arrow === true || src[from - 3] !== ')' || at(FOLLOWED_BY_PAREN, src, end)))
      || (mark === '::' && at(FOLLOWED_BY_PAREN, src, end));
    if (!member) {
      if (own.has(w)) return 'kw';
      if (fixed.has(w)) return 'lit';
    }
    const before = lastWord(out);
    if (before?.kind === 'kw' && DEFINES.has(before.text)) return 'fn';
    return at(FOLLOWED_BY_PAREN, src, end) ? 'fn' : 'text';
  };
}
const WORD = /[A-Za-z_][\w]*/y;
/** The usual shape: blanks, the language's own rules, its words, numbers, signs. */
const table = (own: readonly Rule[], word: Kind, wordRe = WORD): readonly Rule[] => [SPACE, ...own, [word, wordRe], NUMBER, ...REST];

const C_WORDS =
  'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static ' +
  'struct switch typedef union unsigned void volatile while bool size_t ssize_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t';
const C_RULES: readonly Rule[] = [
  SLASHES,
  BLOCK,
  ['meta', /#[ \t]*[a-z]+/y, lineStart],
  ['str', /<[\w./+-]+>/y, (src, i) => /#[ \t]*include[ \t]*$/.test(src.slice(Math.max(0, i - 24), i))],
  ['str', /(?:u8|[uUL])?"(?:[^"\\\n]|\\.)*"?/y],
  ['str', SQ],
];
const ANNOTATION: Rule = ['meta', /@[A-Za-z_][\w.]*/y];
const VARIABLE = /\$(?:\{[^}\n]*\}?|[A-Za-z_]\w*)/y;

// A settings file: a value starts after `=`, `:`, a bracket or a comma.
const settingValue = (src: string, i: number) => i > 0 && /[=:,[{(\s]/.test(src[i - 1]!);
const SETTING_END = String.raw`(?=[\s,\]}#;]|$)`;

const PHP_WORDS =
  'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enum extends final finally fn for foreach ' +
  'function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly ' +
  'require require_once return static switch throw trait try unset use var while xor yield bool float int string mixed void never object self parent iterable';

const TABLES: Readonly<Record<TableLang, () => readonly Rule[]>> = {
  sql: () => table(
    // MySQL: `# ` begins a comment, but `a # 2` is Postgres' XOR; `\'` is an apostrophe before a letter ('It\'s') and before
    // the quote that ends the text ('\'a\''). Elsewhere 'C:\' ends at its quote.
    [['com', /--[^\n]*/y], ['com', /#[ \t][^\n]*/y, lineStart], ['com', /#[ \t]+(?![ \t\d(])[^\n]*/y, afterSpace], BLOCK, ['str', /'(?:[^'\\]|''|\\'(?=\w|'(?:[\s,;)]|$))|\\)*'?/y], ['key', /"[^"\n]*"?|`[^`\n]*`?/y], ['lit', /[$:@][A-Za-z_]\w*|\$\d+/y, (src, i) => src[i - 1] !== ':']],
    named(
      'add all alter analyze and any as asc begin between by cascade case cast check collate column commit concurrently conflict constraint create cross current_date ' +
        'current_timestamp database declare default delete desc distinct do drop else end except execute exists explain extension false fetch filter for foreign from full ' +
        'function grant group having if ilike in index inner insert intersect into is join key language lateral left like limit materialized natural not nothing null offset ' +
        'on or order outer over partition policy primary procedure references rename replace restrict return returning returns revoke right rollback row rows schema select ' +
        'sequence set some table temporary then to transaction trigger truncate type union unique update using values view when where window with ' +
        'bigint bigserial boolean bool bytea char date decimal double float int integer interval json jsonb numeric precision real serial smallint text time timestamp ' +
        'timestamptz uuid varchar blob datetime',
      'true false null', true),
  ),
  go: () => table(
    [SLASHES, BLOCK, ['str', DQ], ['str', SQ], ['str', /`[^`]*`?/y]],
    named(
      'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var ' +
        'any bool byte comparable complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr',
      'true false nil iota'),
  ),
  rust: () => table(
    [
      SLASHES, BLOCK,
      ['str', /b?r(#{0,8})"[\s\S]*?(?:"\1|$)/y],
      ['str', /b?"(?:[^"\\]|\\[\s\S])*"?/y],
      ['str', /b?'(?:[^'\\\n]|\\(?:[^u\n]|u\{[\da-fA-F_]{1,8}\}))'/y],
      ['lit', /'[A-Za-z_]\w*/y],
      ['meta', /#!?\[[^\]\n]*\]?/y],
      ['fn', /[A-Za-z_]\w*!(?=\s*[([{])/y],
    ],
    named(
      'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait ' +
        'type union unsafe use where while bool char f32 f64 i8 i16 i32 i64 i128 isize str u8 u16 u32 u64 u128 usize String Vec Option Result Box',
      'true false None Some Ok Err'),
  ),
  c: () => table(C_RULES, named(C_WORDS, 'true false NULL', false, true)),
  cpp: () => table(
    [['str', /R"([^\s()\\"]{0,16})\([\s\S]*?(?:\)\1"|$)/y], ['num', /(?:0[xX][\da-fA-F]+(?:'[\da-fA-F]+){1,20}|0[bB][01]+(?:'[01]+){1,20}|\d+(?:'\d+){1,20}(?:\.\d+)?)[uUlLzZfF]{0,3}(?![\w'])/y], ...C_RULES],
    named(
      `${C_WORDS} alignas alignof and catch class co_await co_return co_yield concept consteval constexpr const_cast decltype delete dynamic_cast explicit export final ` +
        'friend mutable namespace new noexcept not operator or override private protected public reinterpret_cast requires static_assert static_cast template this ' +
        'thread_local throw try typeid typename using virtual wchar_t string vector',
      'true false nullptr NULL', false, 'type'),
  ),
  csharp: () => table(
    [
      SLASHES, BLOCK,
      ['str', /\${0,4}"""[\s\S]*?(?:"""|$)/y],
      ['str', /(?:\$@|@\$?)"(?:[^"]|"")*"?/y],
      ['str', /\$?"(?:[^"\\\n]|\\.)*"?/y],
      ['str', SQ],
      ['meta', /#[a-z]+/y, lineStart],
    ],
    named(
      'abstract as async await base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern ' +
        'finally fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new not object operator or and out override params ' +
        'partial private protected public readonly record ref required return sbyte set sealed short sizeof stackalloc static string struct switch this throw try typeof ' +
        'uint ulong unchecked unsafe ushort using var virtual void volatile when where while with yield'),
  ),
  java: () => table(
    [SLASHES, BLOCK, TRIPLE, ['str', DQ], ['str', SQ], ANNOTATION],
    named(
      'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import ' +
        'instanceof int interface long native new package permits private protected public record return sealed short static strictfp super switch synchronized this ' +
        'throw throws transient try var void volatile while yield String'),
  ),
  kotlin: () => table(
    [SLASHES, BLOCK, TRIPLE, ['str', DQ], ['str', SQ], ANNOTATION],
    named(
      'abstract actual as break by catch class companion const constructor continue crossinline data do else enum expect external final finally for fun get if import ' +
        'in infix init inline inner interface internal is lateinit noinline object open operator out override package private protected public reified return set sealed ' +
        'super suspend tailrec this throw try typealias val var vararg when where while Any Boolean Byte Char Double Float Int Long Short String Unit Nothing'),
  ),
  swift: () => table(
    [SLASHES, BLOCK, TRIPLE, ['str', DQ], ANNOTATION, ['meta', /#[A-Za-z]+/y]],
    named(
      'actor any as associatedtype async await break case catch class continue convenience default defer deinit do else enum extension fallthrough fileprivate final ' +
        'for func get guard if import in indirect init inout internal is isolated lazy let mutating nonisolated open operator override private protocol public repeat ' +
        'required rethrows return self Self set some static struct subscript super switch throw throws try typealias unowned var weak where while ' +
        'Any Bool Character Double Float Int String Void',
      'true false nil'),
  ),
  php: () => table(
    [SLASHES, BLOCK, ['meta', /#\[[^\]\n]*\]?/y], HASH, ['meta', /<\?(?:php|=)?|\?>/y],
      ['str', /<<<[ \t]*(["']?)([A-Za-z_]\w*)\1\r?\n(?:[\s\S]*?\n)??[ \t]*(?:\2(?!\w)|$)|<<<[ \t]*["']?[A-Za-z_]\w*["']?\r?\n[\s\S]*/y], ['str', /"(?:[^"\\]|\\[\s\S])*"?/y], ['str', /'(?:[^'\\]|\\[\s\S])*'?/y], ['lit', /\$\w+/y]],
    named(PHP_WORDS, 'true false null', true, true),
  ),
  ruby: () => table(
    [
      ['com', /=begin[\s\S]*?(?:\n=end[^\n]*|$)/y, column0],
      // `#{…}` puts a value into a text, also one these rules do not see as a string (a heredoc, `%r{…}`).
      ['com', /#(?!\{)[^\n]*/y],
      ['str', DQ], ['str', SQ], ['str', /`[^`\n]*`?/y],
      ['lit', /:[A-Za-z_]\w*[?!]?/y, (src, i) => src[i - 1] !== ':' && !/\w/.test(src[i - 1] ?? ' ')],
      ['key', /[A-Za-z_]\w*(?=:(?!:))/y],
      ['lit', /(?:@@?|\$)[A-Za-z_]\w*/y],
    ],
    named(
      'alias and begin break case class def defined? do else elsif end ensure extend for if in include module next not or prepend private protected public raise redo ' +
        'require require_relative rescue retry return self super then undef unless until when while yield attr_accessor attr_reader attr_writer',
      'true false nil'),
    /[A-Za-z_]\w*[?!]?/y,
  ),
  lua: () => table(
    [['com', /--\[\[[\s\S]*?(?:\]\]|$)/y], ['com', /--[^\n]*/y], ['str', /\[\[[\s\S]*?(?:\]\]|$)/y], ['str', DQ], ['str', SQ]],
    named('and break do else elseif end for function goto if in local not or repeat return then until while', 'true false nil'),
  ),
  toml: () => [
    SPACE,
    ['com', /[#;][^\n]*/y, afterSpace],
    ['meta', /\[\[?[^\]\n"',]*\]\]?(?=[ \t]*(?:[#;\r\n]|$))/y, lineStart],
    ['kw', /export(?=[ \t]+\w+=)/y, lineStart],
    // A colon names a key only before a blank, and a key holds quotes only around a whole part: `proxy_pass http://…;` and
    // `add_header X "max-age=1"` (nginx) have none.
    ['key', /(?:[\w.$*-]|"[^"\n]{0,200}"|'[^'\n]{0,200}')(?:[\w.\-* \t/]|\.[ \t]*(?:"[^"\n]{0,200}"|'[^'\n]{0,200}')){0,200}?(?=[ \t]*(?:=|:(?=\s|$)))/y, (src, i) => lineStart(src, i) || src.slice(Math.max(0, i - 7), i) === 'export '],
    TRIPLE,
    ['str', /'''[\s\S]*?(?:'''|$)/y],
    // Inline tables name their values too.
    ['key', /[A-Za-z_][\w-]*(?=[ \t]*=)/y, settingValue],
    ['str', DQ, settingValue],
    ['str', CLOSED_SQ, settingValue],
    ['num', new RegExp(String.raw`[+-]?(?:0x[\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)` + SETTING_END, 'y'), settingValue],
    ['lit', new RegExp(String.raw`(?:true|false|null|yes|no|on|off)` + SETTING_END, 'yi'), settingValue],
    ['lit', VARIABLE],
    ['punct', /[=[\]{},:]/y],
    ['text', /[^\s=[\]{},:$]+/y],
  ],
  dockerfile: () => [
    SPACE,
    ['com', /#[^\n]*/y, lineStart],
    ['kw', /(?:ADD|ARG|CMD|COPY|ENTRYPOINT|ENV|EXPOSE|FROM|HEALTHCHECK|LABEL|MAINTAINER|ONBUILD|RUN|SHELL|STOPSIGNAL|USER|VOLUME|WORKDIR)(?!\S)/yi, lineStart],
    ['kw', /AS(?=[ \t]+\w)/yi, (src, i) => afterSpace(src, i) && /(?:^|\n)[ \t]*FROM[ \t][^\n]*$/i.test(src.slice(Math.max(0, i - 300), i))],
    ['str', CLOSED_DQ],
    ['str', CLOSED_SQ, (src, i) => !/\w/.test(src[i - 1] ?? ' ')],
    ['key', /--?[A-Za-z][\w-]*/y, afterSpace],
    ['key', /[A-Za-z_][\w.-]*(?==)/y, afterSpace],
    ['lit', VARIABLE],
    ['num', /\d+(?:\.\d+)*(?![\w.-])/y, afterSpace],
    ['punct', /[=[\]{},:&|;\\]/y],
    ['text', /[^\s=[\]{},:&|;\\"'$]+/y],
  ],
  makefile: () => [
    SPACE,
    ['com', /#[^\n]*/y, afterSpace],
    ['kw', /(?:-?include|sinclude|define|endef|else|endif|export|ifdef|ifeq|ifndef|ifneq|override|unexport|vpath)(?![\w-])/y, (src, i) => lineStart(src, i) && src[i - 1] !== '\t'],
    ['key', /[A-Za-z_][\w.-]*(?=[ \t]*(?:[?+!]|::?:?)?=)/y, column0],
    ['fn', /[^\s:#=$][^:#=$\n]{0,200}?(?=[ \t]*:(?!=))/y, column0],
    ['lit', /\$(?:\([^)\n]*\)?|\{[^}\n]*\}?|\$?[@<^?*%+|]|\$?\w+)/y],
    ['str', CLOSED_DQ],
    ['str', CLOSED_SQ, (src, i) => !/\w/.test(src[i - 1] ?? ' ')],
    ['punct', /[=:;|&\\@+?()]/y],
    ['text', /[^\s=:;|&\\@+?()$"'#]+/y],
  ],
  nix: () => [
    SPACE, HASH, BLOCK,
    ['str', /''(?:[^']|'(?!')|'''|''\$|''\\)*(?:''|$)/y],
    ['str', /"(?:[^"\\]|\\[\s\S])*"?/y],
    ['key', /[A-Za-z_][\w'.-]{0,200}(?=\s*=(?!=))/y],
    ['str', /https?:\/\/[^\s;)"]+/y],
    [named('assert else if import in inherit let or rec then with builtins', 'true false null'), /[A-Za-z_][\w'-]*/y],
    NUMBER,
    ...REST,
  ],
  graphql: () => [
    SPACE, HASH, TRIPLE, ['str', DQ],
    ['lit', /\$\w+/y],
    ANNOTATION,
    ['key', /[A-Za-z_]\w*(?=\s*:)/y],
    [
      named(
        'directive enum extend fragment implements input interface mutation on query repeatable scalar schema subscription type union Boolean Float ID Int String'),
      WORD,
    ],
    NUMBER,
    ...REST,
  ],
  powershell: () => table(
    [
      ['com', /<#[\s\S]*?(?:#>|$)/y], ['com', /#[^\n]*/y, afterSpace],
      ['str', /@"[ \t]*\r?\n[\s\S]*?(?:\n"@|$)|@'[ \t]*\r?\n[\s\S]*?(?:\n'@|$)/y],
      ['str', /"(?:[^"`]|`[\s\S])*"?/y],
      ['str', /'(?:[^']|'')*'?/y],
      ['lit', /\$(?:\{[^}\n]*\}?|[\w:]+|[?$^_])/y],
      ['key', /-[A-Za-z]\w*/y, (src, i) => /[\s(|]/.test(src[i - 1] ?? ' ')],
      ['fn', /[A-Za-z]+-[A-Za-z]\w*/y],
    ],
    named('begin break catch class continue data do dynamicparam else elseif end enum exit filter finally for foreach function if in param process return switch throw trap try until using while', '', true),
  ),
  // A named language that is not known here: only what nearly all of them share, and only where it is closed or certain.
  generic: () => [
    SPACE,
    ['com', /\/\/[^\n]*/y, (src, i) => src[i - 1] !== ':'],
    ['com', /\/\*(?=[\s*])[\s\S]*?(?:\*\/|$)/y, afterSpace],
    ['com', /#[ \t][^\n]*|#!\/[^\n]*/y, afterSpace],
    ['com', /--[ \t][^\n]*/y, lineStart],
    ['str', CLOSED_DQ],
    ['str', CLOSED_SQ, (src, i) => !/\w/.test(src[i - 1] ?? ' ')],
    [(m) => (/^(?:true|false|null|nil)$/.test(m) ? 'lit' : 'text'), WORD],
    NUMBER,
    ...REST,
  ],
};

const built = new Map<TableLang, readonly Rule[]>();
export function rulesOf(lang: TableLang): readonly Rule[] {
  let rules = built.get(lang);
  if (!rules) built.set(lang, (rules = TABLES[lang]()));
  return rules;
}
