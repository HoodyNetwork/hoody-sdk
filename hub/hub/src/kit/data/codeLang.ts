// One table for the languages the kit CodeBlock colours: a language word (a Markdown fence tag such as `bash`) or a file
// extension (`deploy.sh`) gives its CodeBlock `lang`. Ask's fenced blocks and Files' text previews both read it, so a
// file colours the same in both places. A word not in the table is plain (undefined).
import type { CodeLang } from './Ids';

/** The CodeBlock languages a word or extension can name (CodeBlock also takes 'plain' and the shell aliases). */
export type ColouredLang = Exclude<CodeLang, 'plain' | 'bash' | 'sh'>;

/** The table: each language with the words and extensions that name it. */
export const CODE_LANG_WORDS: readonly (readonly [ColouredLang, string])[] = [
  ['json', 'json jsonc json5 jsonl ndjson webmanifest'],
  ['shell', 'sh bash shell zsh ksh console fish shellsession'],
  ['js', 'js javascript jsx mjs cjs node'],
  ['ts', 'ts typescript tsx mts cts'],
  ['yaml', 'yaml yml'],
  ['http', 'http'],
  ['python', 'py python python3 pyi'],
  ['diff', 'diff patch'],
  ['html', 'html htm xhtml xml svg vue svelte astro rss plist xsd xsl csproj'],
  ['css', 'css scss less'],
  ['sql', 'sql psql mysql postgres postgresql plpgsql sqlite'],
  ['go', 'go golang'],
  ['rust', 'rs rust'],
  ['c', 'c h'],
  ['cpp', 'cpp c++ cc cxx hpp hh hxx ino'],
  ['csharp', 'cs csharp c# csx'],
  ['java', 'java'],
  ['kotlin', 'kt kts kotlin'],
  ['swift', 'swift'],
  ['php', 'php phtml'],
  ['ruby', 'rb ruby rake gemspec'],
  ['lua', 'lua'],
  ['toml', 'toml ini cfg conf env dotenv properties editorconfig service'],
  ['dockerfile', 'dockerfile docker containerfile'],
  ['makefile', 'makefile make mk'],
  ['nix', 'nix'],
  ['markdown', 'md markdown mdx'],
  ['graphql', 'graphql gql graphqls'],
  ['powershell', 'powershell ps1 pwsh psm1 psd1'],
];

const BY_WORD: Record<string, ColouredLang> = Object.create(null) as Record<string, ColouredLang>;
for (const [lang, words] of CODE_LANG_WORDS) for (const w of words.split(' ')) BY_WORD[w] = lang;

/** The name a person reads over a block, where it is not the language's word with a capital letter. A word has a name of
 *  its own (`tsx`) or its language's (`mjs` is JavaScript). */
const NAMES: Readonly<Record<string, string>> = Object.assign(Object.create(null) as Record<string, string>, {
  json: 'JSON', js: 'JavaScript', ts: 'TypeScript', yaml: 'YAML', http: 'HTTP', html: 'HTML', css: 'CSS', sql: 'SQL', cpp: 'C++', csharp: 'C#', php: 'PHP',
  toml: 'TOML', graphql: 'GraphQL', powershell: 'PowerShell',
  xml: 'XML', svg: 'SVG', vue: 'Vue', svelte: 'Svelte', astro: 'Astro', scss: 'SCSS', less: 'Less', ini: 'INI', env: '.env', dotenv: '.env', conf: 'Config', cfg: 'Config', properties: 'Properties',
});

/** Words that name no language: text as it is, never coloured. */
const PLAIN_WORDS = new Set('text txt plain plaintext none raw ascii output out log logs csv tsv prompt'.split(' '));

/** The language part of a fence's word: `language-js`, `js{1,3}` and `html:src/index.html` name js and html. */
const bare = (word: unknown): string => (/^\.*(?:lang(?:uage)?-)?([a-z0-9][a-z0-9+#_-]{0,23})(?=$|[{:,;[(])/.exec(String(word || '').slice(0, 64).toLowerCase())?.[1] ?? '');

/** The language a word names (case-insensitive, leading dots ignored: `.YML` is yaml); undefined = plain. */
export function codeLangOfWord(word: unknown): ColouredLang | undefined {
  const w = bare(word);
  return w ? BY_WORD[w] : undefined;
}

/** As codeLangOfWord, for the word on a fenced block: a word that names a language not in the table is 'generic' (its
 *  strings, numbers and comments show); undefined = no language named. */
export function codeLangOfFence(word: unknown): ColouredLang | undefined {
  const w = bare(word);
  return w ? (BY_WORD[w] ?? (PLAIN_WORDS.has(w) || !/^[a-z]/.test(w) ? undefined : 'generic')) : undefined;
}

/** The name to show for a word or extension of the table ("TypeScript" for `mts`); '' for any other one. */
export function codeLangName(word: unknown): string {
  const w = bare(word);
  const lang = w ? BY_WORD[w] : undefined;
  return lang ? (NAMES[w] ?? NAMES[lang] ?? lang[0]!.toUpperCase() + lang.slice(1)) : '';
}

/** Files known by their whole name, or by its start (`Dockerfile.dev`, `.env.local`). */
const FILE_NAMES: readonly (readonly [RegExp, ColouredLang])[] = [
  [/^(?:docker|container)file(?:\.[\w-]+)?$/, 'dockerfile'],
  [/^(?:gnu)?makefile$/, 'makefile'],
  [/^\.env(?:\.[\w-]+)?$|^\.(?:gitconfig|npmrc)$/, 'toml'],
  [/^\.(?:bash|zsh)(?:rc|_profile|_aliases|env)$|^\.profile$/, 'shell'],
  [/^(?:gem|rake)file$/, 'ruby'],
];

/** The language of a file name or path by its extension (1 to 12 letters or digits after the last dot) or, for a file that
 *  has a fixed name, by that name; undefined = plain. */
export function codeLangOfPath(path: unknown): ColouredLang | undefined {
  const name = (/[^/\\]*$/.exec(String(path || '').slice(-80))?.[0] ?? '').toLowerCase();
  for (const [re, lang] of FILE_NAMES) if (re.test(name)) return lang;
  const m = /\.([a-z0-9]{1,12})$/.exec(name);
  return m ? BY_WORD[m[1]!] : undefined;
}

/** The interpreter a script's first line names. */
const SHEBANG = /^#![ \t]*\/\S{0,80}?(?:\/env(?:[ \t]+-S)?[ \t]+|\/)(ba|z|k|da|fi)?(sh|node|bun|deno|python|ruby|php|lua|pwsh)[\d.]*(?:[ \t\r\n]|$)/;
const INTERPRETER: Readonly<Record<string, ColouredLang>> = { sh: 'shell', node: 'js', bun: 'ts', deno: 'ts', python: 'python', ruby: 'ruby', php: 'php', lua: 'lua', pwsh: 'powershell' };
/** Longer texts are not looked at. */
const GUESS_MAX = 100_000;

/** The language of a text nobody named, only where the text itself leaves no doubt: a script's first line, an XML or HTML
 *  document or one closed element, `<?php`, whole valid JSON, a diff with its headers, an HTTP message. Else undefined. */
export function codeLangOfText(text: string): ColouredLang | undefined {
  if (text.length > GUESS_MAX) return undefined;
  const t = text.trim();
  const script = SHEBANG.exec(t);
  if (script) return INTERPRETER[script[2]!];
  if (t.startsWith('<?php')) return 'php';
  if (/^(?:<!doctype html|<\?xml[ \t]|<html[\s>])/i.test(t)) return 'html';
  const tag = /^<([a-z][a-z0-9-]*)(?:\s[^<>]*)?>/.exec(t)?.[1];
  if (tag && t.endsWith('>') && t.includes(`</${tag}>`)) return 'html';
  if (/^diff --git a\/|^--- \S[^\n]*\n\+\+\+ \S[^\n]*\n@@ /.test(t)) return 'diff';
  if (/^(?:(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS) \S+ HTTP\/[\d.]+|HTTP\/[\d.]+ \d{3})(?:[ \t][^\n]*)?(?:\r?\n|$)/.test(t)) return 'http';
  if ((t[0] === '{' && t.endsWith('}')) || (t[0] === '[' && t.endsWith(']'))) {
    try {
      JSON.parse(t);
      return /^\[[\s\d,.-]*\]$/.test(t) ? undefined : 'json';
    } catch {
      return undefined;
    }
  }
  return undefined;
}
