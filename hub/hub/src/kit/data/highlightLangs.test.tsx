// The languages of the kit CodeBlock, one sample each (kit/gallery/codeSamples.ts): what the reading marks in it, that a
// half-written or broken text never throws, that the shown text is always exactly the source, and that a diff's lines keep
// the colours of the file's own language.
// drawn: that the shown text is exactly the source, whatever the marking splits, is read off the drawn CodeBlock
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CODE_SAMPLES } from '../gallery/codeSamples';
import { CodeBlock } from './Ids';
import { codeLines, diffLines, isHlLang } from './codeLines';
import { HL_LANGS, HL_MAX, highlight, type HlLang } from './highlight';

afterEach(cleanup);

const langOf = (lang: string) => (lang === 'bash' ? 'shell' : lang);
const marks = (line: readonly { kind: string; text: string }[]) => line.filter((t) => t.kind !== 'text' && t.kind !== 'punct').map((t) => `${t.kind}:${t.text}`).join(' | ');
const joined = (lines: readonly (readonly { text: string }[])[]) => lines.map((l) => l.map((t) => t.text).join('')).join('\n');
const sample = (name: string) => CODE_SAMPLES.find((x) => x.name === name)!;

/** Per sample: the number of a line and what is marked in it. */
const GOLD: Record<string, Record<number, string>> = {
  HTML: {
    1: 'meta:<!doctype html>', 2: 'com:<!-- The list fills itself -->', 3: 'kw:ul | key:id | str:"pcs" | key:class | str:"grid" | key:hidden | kw:ul',
    5: 'kw:.grid | kw:li | meta::hover | key:color | num:#0a5fbd | key:margin | num:0 | num:4px', 8: "kw:const | fn:querySelector | str:'#pcs'", 9: 'lit:false | com:// show it', 10: 'kw:script',
  },
  SVG: { 1: 'meta:<?xml version="1.0"?>', 4: 'kw:svg' },
  SCSS: { 1: 'key:$gap | num:8px', 2: 'meta:@media | num:40rem', 4: 'key:width | fn:calc | num:100% | lit:$gap | com:// both sides', 5: 'key:background | fn:url | str:"bg.png" | meta:!important' },
  JavaScript: { 5: 'kw:const | fn:filter | str:/^test-/i | fn:test', 6: 'fn:log | str:`${up.length} running` | num:0 | lit:null' },
  TSX: { 3: 'kw:export | kw:function | fn:Names', 6: 'kw:ul | key:className | str:"names"', 8: 'kw:li | key:key | key:aria-current | key:onClick | fn:setAt | kw:li', 10: 'kw:ul' },
  JSON: { 2: 'key:"name" | str:"web-1"', 5: 'key:"owner" | lit:null' },
  YAML: { 1: 'key:name | com:# the app', 5: 'key:enabled | lit:true' },
  Python: { 1: 'meta:@app.get | str:"/health"', 2: 'kw:def | fn:health | kw:bool | lit:False | com:# liveness' },
  Shell: { 2: 'fn:hoody | kw:--realm | lit:$HOODY_REALM | kw:-o', 3: 'fn:curl | kw:-fsSL | lit:$API | fn:jq' },
  SQL: { 1: 'com:-- The last ten deploys', 2: 'kw:SELECT | fn:count | kw:AS', 4: "kw:WHERE | str:'main' | kw:AND | num:40" },
  Go: { 5: 'com:// Server answers on one port.', 8: 'kw:func | fn:Run | kw:string | kw:error', 9: 'fn:Printf | str:"on %d\\n"', 10: 'kw:return | lit:nil' },
  Rust: { 1: 'meta:#[derive(Debug)]', 2: "kw:pub | kw:struct | fn:Job | lit:'a | lit:'a | kw:str | kw:u8", 6: 'fn:println! | str:"{:?} {}" | str:\'x\' | com:// print it' },
  C: { 1: 'meta:#include | str:<stdio.h>', 5: 'fn:printf | str:"%d\\n" | com:/* ten */' },
  'C++': { 2: 'kw:template | kw:typename', 3: 'kw:class | fn:Stack | kw:public' },
  'C#': { 2: 'kw:public | kw:record | fn:Job | kw:string', 5: 'kw:string | str:@"c:\\jobs" | str:$"{Name}.json" | com:// where it lies' },
  Java: { 1: 'meta:@Override', 4: 'fn:println | fn:size | num:1L | com:// three' },
  Kotlin: { 1: 'kw:data | kw:class | fn:Job | kw:val | kw:String | kw:var | kw:Int | num:3', 5: 'fn:println | str:"${jobs.size} jobs" | com:// two' },
  Swift: { 2: 'meta:@State | kw:private | kw:var | num:3', 4: 'fn:Text | str:"Tries: \\(tries)" | com:// live' },
  PHP: { 1: 'kw:h1 | key:class | str:"title" | meta:<?= | lit:$title | meta:?> | kw:h1', 4: 'kw:function | fn:jobs | kw:array | lit:$rows | kw:string', 7: 'meta:?>' },
  Ruby: { 2: 'kw:attr_reader | lit::name', 4: 'lit:@done | str:"yes" | kw:unless' },
  Lua: { 1: 'kw:local | num:1 | num:2 | com:-- a table', 4: 'fn:print | str:"run "' },
  TOML: { 2: 'meta:[package]', 5: 'key:retries | num:3', 6: 'key:private | lit:true' },
  '.env': { 2: 'kw:export | key:NODE_ENV', 4: 'key:BASE_URL | str:"https://example.com"' },
  Dockerfile: { 2: 'kw:FROM | kw:AS', 3: 'kw:COPY | key:--from', 6: 'kw:CMD | str:"node" | str:"server.js"' },
  Makefile: { 1: 'key:CC', 3: 'fn:all', 4: 'lit:$(CC) | lit:$@ | com:# compile' },
  Nix: { 2: 'kw:let | key:port | num:8080 | kw:in', 4: 'key:services.nginx.enable | lit:true' },
  Markdown: { 1: 'kw:# Relay', 3: 'lit:**small** | fn:[the docs] | str:(https://example.com)', 9: 'kw:const | num:8080 | com:// the default' },
  GraphQL: { 2: 'kw:query | fn:Job | lit:$id | kw:ID | meta:@cached' },
  PowerShell: { 3: 'fn:Get-ChildItem | key:-Path | lit:$Path | fn:Where-Object | lit:$_ | key:-gt | num:10' },
  HTTP: { 1: 'kw:POST | meta:HTTP/1.1', 4: 'key:"name" | str:"build" | key:"tries" | num:3' },
  'Elixir (not in the table)': { 1: 'com:# Only what is certain', 2: '', 4: 'str:"relay"' },
};

describe('one sample per language', () => {
  it('every language of the highlighter has a sample', () => {
    const shown = new Set<string>(CODE_SAMPLES.map((x) => x.lang));
    expect(HL_LANGS.filter((l) => !shown.has(l))).toEqual([]);
  });

  it.each(Object.keys(GOLD))('%s', (name) => {
    const { code, lang } = sample(name);
    const lines = codeLines(code, langOf(lang))!;
    expect(joined(lines)).toBe(code);
    for (const [n, want] of Object.entries(GOLD[name]!)) expect(marks(lines[Number(n) - 1]!), `line ${n}`).toBe(want);
  });

  it.each(CODE_SAMPLES.map((x) => [x.name, x] as const))('%s: the block on the page holds exactly the source', (_name, { code, lang }) => {
    const { container } = render(<CodeBlock code={code} lang={lang} />);
    expect(container.querySelector('pre')!.textContent).toBe(code);
    expect(container.querySelector('pre [class*="hl_"], pre [class*="sh_"]')).not.toBeNull();
  });
});

describe('a block that is still being written', () => {
  it.each(CODE_SAMPLES.map((x) => [x.name, x] as const))('%s cut after every character reads without an error, its text whole', (_name, { code, lang }) => {
    for (let n = 0; n <= code.length; n++) {
      const part = code.slice(0, n);
      const lines = codeLines(part, langOf(lang));
      if (lines) expect(joined(lines)).toBe(part);
    }
  });

  it('a script or style that is not closed yet is read in its own language', () => {
    expect(marks(highlight('<style>\na { color: red', 'html'))).toContain('key:color');
    expect(marks(highlight('<script>\nconst a = "x', 'html'))).toContain('kw:const');
  });

  it('one language read as any other keeps its text', () => {
    for (const { code } of CODE_SAMPLES) for (const lang of HL_LANGS) expect(highlight(code, lang).map((t) => t.text).join('')).toBe(code);
  });
});

/** Code whose signs mean more than one thing: what is marked in it. */
const HARD: [name: string, lang: HlLang, src: string, want: string][] = [
  ['a type parameter with a default is no element', 'ts', 'const f = <T = unknown>(a: T) => 1; const b = "</p>";', 'kw:const | kw:unknown | num:1 | kw:const | str:"</p>"'],
  ['a constant type parameter is no element', 'ts', 'const f = <const T extends A>(a: T) => 1; const b = "</p>";', 'kw:const | kw:const | kw:extends | num:1 | kw:const | str:"</p>"'],
  ['after an element a comparison is one again', 'js', 'x = <A />; y = a <b && c; d = 1;', 'kw:A | num:1'],
  ['`this` after a question mark is no property', 'js', 'v = ok ? this : x', 'kw:this'],
  ['a name that is also a type word divides', 'js', 'r = number / total * 100; // a/b', 'kw:number | num:100 | com:// a/b'],
  ['i++ and a! divide too', 'ts', 'i++ / 2; a! / b / c; !/x/.test(y)', 'num:2 | str:/x/ | fn:test'],
  ['one element after the other', 'js', '<A x="1" />\n<B y="2" />', 'kw:A | key:x | str:"1" | kw:B | key:y | str:"2"'],
  ['a closing tag without its opening one', 'js', '</div></li>\nconst a = 1;', 'kw:div | kw:li | kw:const | num:1'],
  ['a comparison is no element', 'js', 'if (a < b && c > d) x = 1;', 'kw:if | num:1'],
  ['PHP: a heredoc with an apostrophe', 'php', '<?php\n$a = <<<HTML\nDon\'t\nHTML;\nreturn "x";', 'meta:<?php | lit:$a | str:<<<HTML\nDon\'t\nHTML | kw:return | str:"x"'],
  ['PHP: a tag goes on after an echo', 'php', '<a href="<?= $u ?>" class="b">', 'kw:a | key:href | str:" | meta:<?= | lit:$u | meta:?> | str:" | key:class | str:"b"'],
  ['PHP: a called member is no keyword', 'php', '$t->string("a")->default(1);', 'lit:$t | fn:string | str:"a" | fn:default | num:1'],
  ['SQL: an escaped apostrophe, a path that ends in a backslash', 'sql', "SELECT 'It\\'s', 'C:\\', 'x';", "kw:SELECT | str:'It\\'s' | str:'C:\\' | str:'x'"],
  ['PHP: a called static member is no keyword', 'php', 'Foo::new(1); $a = new Foo;', 'fn:new | num:1 | lit:$a | kw:new'],
  ['SQL: escaped quotes up to the end of a text', 'sql', "SELECT 'He said \\'hi\\'', '\\'a\\'';", "kw:SELECT | str:'He said \\'hi\\'' | str:'\\'a\\''"],
  ['SQL: `#` begins a comment, or is XOR before a number', 'sql', '# note\nSELECT c # 2 FROM t # end', 'com:# note | kw:SELECT | num:2 | kw:FROM | com:# end'],
  ['SQL: a comment line that begins with a number', 'sql', '# 3 rows\nSELECT 1', 'com:# 3 rows | kw:SELECT | num:1'],
  ['C++: numbers in groups', 'cpp', "a = 0xFFFF'FFFF; b = 0b1010'1010; c = 1'000'000u; d = 'x';", "num:0xFFFF'FFFF | num:0b1010'1010 | num:1'000'000u | str:'x'"],
  ['C++: an arrow to a member and to a type', 'cpp', 'auto f()->int; p->string; g()->string();', 'kw:auto | fn:f | kw:int | fn:g | fn:string'],
  ['Rust: an arrow to a type', 'rust', 'fn f()->bool', 'kw:fn | fn:f | kw:bool'],
  ['Kotlin: an arrow to a value', 'kotlin', 'else->null', 'kw:else | lit:null'],
  ['PowerShell: a text block with Windows line ends', 'powershell', '$a = @"\r\nDon\'t\r\n"@\r\nWrite-Host 1', 'lit:$a | str:@"\r\nDon\'t\r\n"@ | fn:Write-Host | num:1'],
  ['nginx: an address and a quoted value name no key', 'toml', 'proxy_pass http://a:3000;\nadd_header X "max-age=1";', 'num:3000 | str:"max-age=1"'],
  ['Ruby: a value put into a text is no comment', 'ruby', 'q #{id} AND 1 # c', 'num:1 | com:# c'],
  ['SCSS: a line comment inside a value', 'css', 'a { b: c // d; e\n; f: 1px }', 'kw:a | key:b | com:// d; e | key:f | num:1px'],
  ['CSS: an escaped sign in a selector', 'css', '.md\\:flex { a: b }', 'kw:.md\\:flex | key:a'],
  ['CSS: an address without quotes, a mark in a comment', 'css', 'a { b: url(//c.d/e.png); f: g /* h; i */; j: 0 }', 'kw:a | key:b | fn:url | str://c.d/e.png | key:f | com:/* h; i */ | key:j | num:0'],
];

describe('signs with more than one meaning', () => {
  it.each(HARD)('%s', (_name, lang, src, want) => {
    const tokens = highlight(src, lang);
    expect(tokens.map((t) => t.text).join('')).toBe(src);
    expect(marks(tokens)).toBe(want);
  });
  it('a change with a blank after each sign reads as the code without it', () => {
    const lines = diffLines('- all: a.o\n+ all: a.o b.o', 'makefile');
    expect(lines.map((l) => marks(l.tokens))).toEqual(['del:-  | fn:all', 'ins:+  | fn:all']);
  });
});

describe('inside a diff', () => {
  const { code } = sample('Diff');
  it('the file named in the headers gives the language; the sign carries the change', () => {
    const lines = diffLines(code);
    expect(joined(lines.map((l) => l.tokens))).toBe(code);
    expect(lines.map((l) => l.t ?? ' ').join('')).toBe('    -++ ');
    expect(marks(lines[4]!.tokens)).toBe('del:- | kw:const | num:3000 | com:// fixed');
  });
  it('removed and added lines show their code in colours on their ground', () => {
    const { container } = render(<CodeBlock code={code} lang="diff" />);
    const pre = container.querySelector('pre')!;
    expect(pre.textContent).toBe(code);
    const added = [...pre.querySelectorAll('[class*="lineIns"]')];
    expect(added).toHaveLength(2);
    expect(pre.querySelectorAll('[class*="lineDel"]')).toHaveLength(1);
    expect(added[0]!.querySelector('[class*="hl_ins"]')!.textContent).toBe('+');
    expect([...added[0]!.querySelectorAll('[class*="hl_kw"]')].map((e) => e.textContent)).toEqual(['const']);
  });
  it('a change that names no file takes the language it is given; without one the whole line has the colour', () => {
    const change = '-a = 1\n+a = "x"';
    const given = render(<CodeBlock code={change} lang="diff" diffOf="python" />).container;
    expect(given.querySelector('[class*="hl_str"]')!.textContent).toBe('"x"');
    cleanup();
    const bare = render(<CodeBlock code={change} lang="diff" />).container;
    expect(bare.querySelector('[class*="hl_ins"]')!.textContent).toBe('+a = "x"');
  });
  it('its long lines wrap at every width and reach the edge beside Copy; a caller can still ask for one line each', () => {
    const pre = (el: HTMLElement) => el.querySelector('pre')!;
    const change = render(<CodeBlock code={code} lang="diff" />).container;
    expect(pre(change).className).toMatch(/wrap.*toEdge/);
    expect(pre(change).tabIndex).toBe(-1);
    cleanup();
    const flat = render(<CodeBlock code={code} lang="diff" wrap={false} />).container;
    expect(pre(flat).className).not.toMatch(/wrap|toEdge/i);
    expect(pre(flat).tabIndex).toBe(0);
  });
});

describe('a text too long for colours', () => {
  const long = '"a" '.repeat(HL_MAX / 4);
  it.each(['json', 'shell', 'diff'] as const)('%s: plain, whole, and it says why', (lang) => {
    const { container, getByText } = render(<CodeBlock code={`${long}b`} lang={lang} footer="First lines" />);
    expect(container.querySelector('pre')!.textContent).toBe(`${long}b`);
    expect(container.querySelector('pre [class*="hl_"], pre [class*="sh_"]')).toBeNull();
    expect(getByText('Too large for colors')).toBeInTheDocument();
    expect(getByText('First lines')).toBeInTheDocument();
  });
  it('a plain block, or one just at the bound, says nothing', () => {
    expect(render(<CodeBlock code={`${long}b`} lang="plain" />).container.querySelector('figcaption')).toBeNull();
    expect(render(<CodeBlock code={`${long}\n`} lang="json" />).container.querySelector('figcaption')).toBeNull();
  });
});

describe('other words', () => {
  it('a word that names no language is not read', () => {
    for (const w of ['', 'plain', 'constructor', '__proto__']) expect([w, isHlLang(w)]).toEqual([w, false]);
    expect(codeLines('a "b"', 'nothing')).toBeNull();
  });
  it('a general reading marks strings, numbers and comments only', () => {
    expect(new Set(highlight(sample('Elixir (not in the table)').code, 'generic' as HlLang).map((t) => t.kind))).toEqual(new Set(['com', 'text', 'punct', 'num', 'str']));
  });
});
