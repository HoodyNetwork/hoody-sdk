// scripts/build-single-assemble.ts: the assembled file loads nothing from outside itself, its CSP names every inline block,
// and it carries the package's notices in one comment.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BUNDLE_FONT_LICENSES, FONT_LICENSES, SIZE_BUDGET, assemble, buildCsp, externalRefs, inlineFonts, languageBlocks, listsAlternative, noticeComment, rawTextProblem, sharedForInline } from '../../scripts/build-single-assemble';
import { alertIcon } from '../core/alerts';
import { FILE_MEMORY_SCRIPT } from './fileMemory';

const STAGE = `<!DOCTYPE html>
<html data-hub-standalone="">
<head>
  <meta charset="UTF-8">
  <title>Hub</title>
  <!-- hub:single-head -->
  <script type="module" crossorigin src="../../assets/hub-AAA.js"></script>
  <link rel="stylesheet" crossorigin href="../../assets/style-BBB.css">
</head>
<body><div id="root"></div></body>
</html>`;
const sha = (t: string) => `'sha256-${createHash('sha256').update(t, 'utf8').digest('base64')}'`;
const NOTICES = [['THIRD-PARTY-NOTICES.md', '| react | MIT |'], ['LICENSE', 'Apache License, Version 2.0']] as const;

function input(js = 'const w=new URL(`voice-x.worklet-1.js`,import.meta.url).href;console.log("</script>")', extra: Record<string, string> = {}) {
  return {
    stageHtml: STAGE,
    assets: new Map(Object.entries({ 'hub-AAA.js': js, 'style-BBB.css': 'body{color:red}', 'voice-x.worklet-1.js': 'registerProcessor("x",class{})', ...extra })),
    scripts: [['shared.js', 'var a = 1;']] as const,
    fontsCss: '@font-face{src:url("data:font/woff2;base64,AA")}',
    faviconSvg: Buffer.from('<svg/>'),
    faviconPng: Buffer.from('PNG'),
    loopback: false,
    notices: NOTICES,
  };
}
const build = (js?: string, extra?: Record<string, string>) => assemble(input(js, extra));

describe('assemble', () => {
  it('one file: CSP first, every inline block hashed, the worklet as a blob URL, no outside reference', () => {
    const { html, problems } = build();
    expect(problems).toEqual([]);
    expect(html.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(html.indexOf('<script'));
    expect(html).not.toContain('assets/');
    expect(html).not.toContain('hub:single-head');
    expect(html).toContain('URL.createObjectURL(new Blob([');
    expect(html).toContain('<\\/script>');
    // The file knows its Hoody (shared.js): no runtime block names one.
    expect(html).not.toContain('hub-runtime');
    const csp = /content="([^"]+)"/.exec(html)?.[1] ?? '';
    for (const m of html.matchAll(/<(script|style)(?: type="module")?>([\s\S]*?)<\/\1>/g)) expect(csp).toContain(sha(m[2] ?? ''));
    expect(csp).not.toContain('unsafe-inline');
    expect(externalRefs(html)).toEqual([]);
  });

  it('the memory-only guard for file:// is the first script of the page, hashed like the rest', () => {
    const { html, problems } = build();
    expect(problems).toEqual([]);
    const first = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(first).toBe(FILE_MEMORY_SCRIPT);
    expect(html.indexOf(FILE_MEMORY_SCRIPT)).toBeLessThan(html.indexOf('var a = 1;'));
    expect(/content="([^"]+)"/.exec(html)?.[1]).toContain(sha(FILE_MEMORY_SCRIPT));
  });

  it('refuses an asset the bundle does not name exactly once, and a second entry', () => {
    expect(build('let a=1', {}).problems).toContainEqual(expect.stringContaining('voice-x.worklet-1.js'));
    expect(build(undefined, { 'other.js': 'x' }).problems).toContainEqual(expect.stringContaining('other.js'));
    expect(assemble({ stageHtml: STAGE.replace('</head>', '<script type="module" src="assets/two.js"></script></head>'), assets: new Map([['hub-AAA.js', 'x'], ['two.js', 'y']]), scripts: [], fontsCss: '', faviconSvg: Buffer.from(''), faviconPng: Buffer.from(''), loopback: false, notices: NOTICES }).problems)
      .toContainEqual(expect.stringContaining('one module script'));
  });

  it('refuses inline text the HTML parser would end early', () => {
    expect(rawTextProblem('a</script>b', 'script')).toMatch(/<\/script/);
    expect(rawTextProblem('a<!--b', 'script')).toMatch(/<!--/);
    expect(rawTextProblem('a</style>', 'style')).toMatch(/<\/style/);
    expect(assemble({ stageHtml: STAGE, assets: new Map([['hub-AAA.js', 'x'], ['style-BBB.css', '']]), scripts: [['shared.js', 'x="</script>"']], fontsCss: '', faviconSvg: Buffer.from(''), faviconPng: Buffer.from(''), loopback: false, notices: NOTICES }).problems)
      .toContainEqual(expect.stringContaining('shared.js'));
  });
});

describe('externalRefs', () => {
  it('names every src/href that is not data:, blob: or a fragment, and file-loading links', () => {
    expect(externalRefs('<img src="https://x.test/a.png"><a href="#/x"></a><link rel="icon" href="data:x">')).toEqual(['src="https://x.test/a.png"']);
    expect(externalRefs('<link rel="stylesheet" href="data:text/css,">')).toContainEqual(expect.stringContaining('<link>'));
    expect(externalRefs('<script src="data:text/javascript,1"></script>')).toContainEqual(expect.stringContaining('<script src>'));
    // Text inside inline code is not an attribute.
    expect(externalRefs('<script>const s = \'<img src="https://x.test">\';</script>')).toEqual([]);
  });
});

describe('inlineFonts and buildCsp', () => {
  it('turns each font file into a data: URL', () => {
    expect(inlineFonts('src:url("fonts/a.woff2") format("woff2")', () => Buffer.from('hi'))).toBe('src:url("data:font/woff2;base64,aGk=") format("woff2")');
  });
  it('the policy allows no inline code by keyword and no outside script', () => {
    const csp = buildCsp(["'sha256-a'"], ["'sha256-b'"], false);
    expect(csp).toMatch(/script-src 'sha256-a' blob:;/);
    expect(csp).toMatch(/style-src 'sha256-b';/);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("base-uri 'none'");
  });

  // Each directive in full: pictures data:/blob: only, no media, no native form submission, no ws: at all, and the
  // plain-http loopback sources only in a file that lists an alternative Hoody.
  const directives = (csp: string) => Object.fromEntries(csp.split('; ').map((d) => [d.split(' ')[0], d.slice(d.indexOf(' ') + 1)]));
  it('a file that lists one Hoody: https and wss only, nothing on this machine', () => {
    const d = directives(buildCsp(["'sha256-a'"], ["'sha256-b'"], false));
    expect(d).toEqual({
      'default-src': "'none'",
      'script-src': "'sha256-a' blob:",
      'style-src': "'sha256-b'",
      'connect-src': 'https: wss:',
      'img-src': 'data: blob:',
      'media-src': "'none'",
      'font-src': 'data:',
      'worker-src': 'blob:',
      'frame-src': 'https:',
      'form-action': "'none'",
      'base-uri': "'none'",
      'object-src': "'none'",
    });
  });
  it('a file that lists an alternative: also this machine over plain http, never ws:', () => {
    const csp = buildCsp(["'sha256-a'"], ["'sha256-b'"], true);
    expect(directives(csp)['connect-src']).toBe('https: wss: http://localhost:* http://127.0.0.1:*');
    expect(csp).not.toContain('ws://');
    expect(directives(csp)['img-src']).toBe('data: blob:');
  });
  it('assemble passes the flag through', () => {
    const csp = (loopback: boolean) => /content="([^"]+)"/.exec(assemble({ ...input(), loopback }).html)?.[1] ?? '';
    expect(csp(false)).toContain('connect-src https: wss:;');
    expect(csp(true)).toContain('connect-src https: wss: http://localhost:* http://127.0.0.1:*;');
  });
});

describe('listsAlternative', () => {
  const src = (a: string, b: string, flag = true) =>
    `'use strict';\nvar STANDALONE_ORIGIN = '${a}';\nvar STANDALONE_ALT_ORIGIN = '${b}';\n${flag ? 'var STANDALONE_ALT = STANDALONE_ALT_ORIGIN !== STANDALONE_ORIGIN;\n' : ''}var X = 1;\n`;
  it('true only when the two origin constants differ', () => {
    expect(listsAlternative(src('https://api.one.test', 'https://api.two.test'))).toEqual({ alt: true });
    expect(listsAlternative(src('https://api.one.test', 'https://api.one.test'))).toEqual({ alt: false });
    expect(listsAlternative(src('https://api.one.test', 'https://api.one.test', false))).toEqual({ alt: false });
  });
  it('refuses two different origins in a shared.js without the alternative (a published one)', () => {
    expect(listsAlternative(src('https://api.one.test', 'https://api.two.test', false))).toHaveProperty('problem');
  });
  it('a published shared.js (no STANDALONE_ALT flag, no second origin at all) lists one Hoody', () => {
    expect(listsAlternative("'use strict';\nvar STANDALONE_ORIGIN = 'https://api.one.test';\nvar X = 1;\n")).toEqual({ alt: false });
  });
  it('refuses a source where either is missing, written twice or not a plain literal', () => {
    for (const bad of [
      "var X = 1;\n",
      "var STANDALONE_ORIGIN = 'https://a.test';\nvar STANDALONE_ALT = true;\n",
      "var STANDALONE_ORIGIN = 'https://a.test';\nwindow.y = STANDALONE_ALT_ORIGIN;\n",
      "var STANDALONE_ALT_ORIGIN = 'https://b.test';\n",
      `${src('https://a.test', 'https://b.test')}var STANDALONE_ALT_ORIGIN = 'https://c.test';\n`,
      "var STANDALONE_ORIGIN = 'https://a.test';\nvar STANDALONE_ALT_ORIGIN = 'https://' + 'b.test';\n",
      'var STANDALONE_ORIGIN = "https://a.test";\nvar STANDALONE_ALT_ORIGIN = "https://b.test";\n',
    ]) expect(listsAlternative(bad), bad).toHaveProperty('problem');
  });
  it("the real shared.js reads (the build refuses a source it cannot read)", () => {
    const shared = fs.readFileSync(path.resolve(__dirname, '../../../public/auth/shared.js'), 'utf8');
    expect(listsAlternative(shared)).toHaveProperty('alt');
  });
});

describe('sharedForInline: a shared.js that lists one Hoody goes in without its unread second origin', () => {
  const src = (a: string, b: string, flag = true, tail = '') =>
    `'use strict';\nvar STANDALONE_ORIGIN = '${a}';\nvar STANDALONE_ALT_ORIGIN = '${b}';\n${flag ? 'var STANDALONE_ALT = STANDALONE_ALT_ORIGIN !== STANDALONE_ORIGIN;\n' : ''}var X = 1;\n${tail}`;
  const ONE = 'https://api.one.test';
  it('the same origins and no STANDALONE_ALT flag: the declaration line goes, every other line stays', () => {
    expect(sharedForInline(src(ONE, ONE, false))).toEqual({ text: `'use strict';\nvar STANDALONE_ORIGIN = '${ONE}';\n\nvar X = 1;\n` });
  });
  it('a published shared.js (no second origin at all) is inlined as written', () => {
    const published = `'use strict';\nvar STANDALONE_ORIGIN = '${ONE}';\nvar X = 1;\n`;
    expect(sharedForInline(published)).toEqual({ text: published });
  });
  it('a file with CRLF line ends is read the same way: the declaration with its carriage return goes', () => {
    const crlf = src(ONE, ONE, false).replace(/\n/g, '\r\n');
    expect(sharedForInline(crlf)).toEqual({ text: `'use strict';\r\nvar STANDALONE_ORIGIN = '${ONE}';\r\n\nvar X = 1;\r\n` });
    expect(sharedForInline(src(ONE, ONE).replace(/\n/g, '\r\n'))).toEqual({ text: src(ONE, ONE).replace(/\n/g, '\r\n') });
  });
  it('a shared.js that still carries the alternative is inlined as written, the same origins included', () => {
    for (const s of [src(ONE, ONE), src(ONE, 'https://api.two.test')]) expect(sharedForInline(s)).toEqual({ text: s });
  });
  it('refuses what listsAlternative refuses: two different origins without the flag, a literal that is not plain, one written twice', () => {
    for (const bad of [
      src(ONE, 'https://api.two.test', false),
      `var STANDALONE_ORIGIN = '${ONE}';\nvar STANDALONE_ALT_ORIGIN = '${ONE}' + '';\n`,
      `${src(ONE, ONE, false)}var STANDALONE_ALT_ORIGIN = '${ONE}';\n`,
    ]) {
      expect(listsAlternative(bad), JSON.stringify(bad)).toHaveProperty('problem');
      expect(sharedForInline(bad), JSON.stringify(bad)).toEqual(listsAlternative(bad));
    }
  });
  it('refuses a shared.js that lists one Hoody but still names the second origin anywhere else', () => {
    for (const tail of ['if (STANDALONE_ALT_ORIGIN) X = 2;\n', '// STANDALONE_ALT_ORIGIN is the second origin\n', `window.y = STANDALONE_ALT_ORIGIN;\n`]) {
      expect(sharedForInline(src(ONE, ONE, false, tail)), tail).toEqual({ problem: 'shared.js: it lists one Hoody, yet names STANDALONE_ALT_ORIGIN beyond its declaration' });
    }
  });
  it('the real shared.js: inlined as written while it carries the alternative or names no second origin; one that lists one Hoody loses at most the declaration and still parses', () => {
    const shared = fs.readFileSync(path.resolve(__dirname, '../../../public/auth/shared.js'), 'utf8');
    const out = sharedForInline(shared);
    expect(out).toHaveProperty('text');
    const text = 'text' in out ? out.text : '';
    if (/^var STANDALONE_ALT = /m.test(shared)) expect(text).toBe(shared);
    else {
      expect(text).not.toMatch(/STANDALONE_ALT/);
      const declared = /^var STANDALONE_ALT_ORIGIN = .*$/m.exec(shared)?.[0];
      expect(shared.split('\n').filter((l) => !text.split('\n').includes(l))).toEqual(declared === undefined ? [] : [declared]);
    }
    expect(() => new Function(text)).not.toThrow();
  });
});

describe('the alert icon', () => {
  it("the file carries the 96 px PNG icon as a data: URL, and a browser alert takes exactly that one", () => {
    const png = fs.readFileSync(path.resolve(__dirname, '../../../public/auth/favicon-96x96.png'));
    const { html, problems } = assemble({ ...input(), faviconPng: png });
    expect(problems).toEqual([]);
    const href = /<link rel="icon" href="([^"]+)" type="image\/png" sizes="96x96">/.exec(html)?.[1] ?? '';
    expect(href).toBe(`data:image/png;base64,${png.toString('base64')}`);
    expect(alertIcon(true, href)).toBe(href);
  });
});

describe('notices', () => {
  const csp = (html: string) => /content="([^"]+)"/.exec(html)?.[1];

  it('one comment right after the CSP meta carries every notice; the charset stays in the first 1024 bytes; no hash changes', () => {
    const { html, problems } = build();
    expect(problems).toEqual([]);
    const comments = html.match(/<!--[\s\S]*?-->/g) ?? [];
    expect(comments).toHaveLength(1);
    const comment = comments[0] ?? '';
    expect(comment).toContain('===== THIRD-PARTY-NOTICES.md =====\n\n| react | MIT |');
    expect(comment).toContain('===== LICENSE =====\n\nApache License, Version 2.0');
    expect(html.indexOf(comment)).toBeGreaterThan(html.indexOf('http-equiv="Content-Security-Policy"'));
    expect(html.indexOf(comment)).toBeLessThan(html.indexOf('<style'));
    expect(html.indexOf(comment)).toBeLessThan(html.indexOf('<script'));
    const charset = '<meta charset="UTF-8">';
    expect(Buffer.byteLength(html.slice(0, html.indexOf(charset) + charset.length), 'utf8')).toBeLessThanOrEqual(1024);
    // A comment is no inline code: other notices, the same policy.
    expect(csp(assemble({ ...input(), notices: [['LICENSE', 'other text']] }).html)).toBe(csp(html));
  });

  it('refuses the file without notices, with an empty one, or with text that would end the comment', () => {
    expect(assemble({ ...input(), notices: [] }).problems).toContainEqual(expect.stringContaining('notices'));
    for (const bad of ['', ' \n ', 'a --> b', 'a <!-- b', 'a --!> b']) {
      expect(assemble({ ...input(), notices: [['LICENSE', bad]] }).problems, JSON.stringify(bad)).toContainEqual(expect.stringContaining('notices: LICENSE'));
    }
    expect(noticeComment([['LICENSE', 'x']])).toEqual({ text: expect.stringContaining('===== LICENSE =====\n\nx') });
  });

  it('the real ones: every package of the Hub section of THIRD-PARTY-NOTICES.md and every license text reach the file', () => {
    const hubRoot = path.resolve(__dirname, '../../..');
    const read = (file: string) => fs.readFileSync(file, 'utf8');
    const notices = read(path.join(hubRoot, '..', 'THIRD-PARTY-NOTICES.md'));
    const start = notices.indexOf('\n## Hoody Hub');
    expect(start).toBeGreaterThan(0);
    const section = notices.slice(start, notices.indexOf('\n## ', start + 1));
    // First column of each table row whose license is MIT, ISC or Apache-2.0: the packages the one file bundles.
    const packages = [...section.matchAll(/^\| ([^|]+) \| (?:MIT|ISC|Apache-2\.0) \|/gm)].flatMap((m) => (m[1] ?? '').split(',').map((s) => s.trim()));
    expect(packages).toEqual(expect.arrayContaining(['react', 'react-dom', 'react-aria-components', '@tanstack/react-query', '@tanstack/react-router', 'qrcode']));
    // The named font licenses are the folder's, and each family hub-fonts.css inlines has one.
    const fonts = path.join(hubRoot, 'public', 'auth', 'fonts', 'LICENSES');
    expect(fs.readdirSync(fonts).filter((n) => n.endsWith('.txt')).sort()).toEqual([...FONT_LICENSES].sort());
    const families = new Set([...read(path.join(hubRoot, 'public', 'auth', 'hub-fonts.css')).matchAll(/font-family:\s*"([^"]+)"/g)].map((m) => m[1] ?? ''));
    expect(families.size).toBeGreaterThan(0);
    for (const f of families) expect(FONT_LICENSES, f).toContain(`OFL-${(f.split(' ')[0] ?? '').toLowerCase()}.txt`);
    const parts = [
      ['THIRD-PARTY-NOTICES.md', notices] as const,
      ['LICENSE', read(path.join(hubRoot, 'LICENSE'))] as const,
      ...FONT_LICENSES.map((n) => [`public/auth/fonts/LICENSES/${n}`, read(path.join(fonts, n))] as const),
      ...BUNDLE_FONT_LICENSES.map((n) => [`hub/src/${n}`, read(path.join(hubRoot, 'hub', 'src', n))] as const),
    ];
    const { html, problems } = assemble({ ...input(), notices: parts });
    expect(problems).toEqual([]);
    const comment = /<!--[\s\S]*?-->/.exec(html)?.[0] ?? '';
    for (const p of packages) expect(comment, p).toContain(p);
    expect(comment).toContain('Permission is hereby granted, free of charge'); // MIT
    expect(comment).toContain('Permission to use, copy, modify, and/or distribute'); // ISC
    expect(comment).toContain('Apache License');
    expect(comment.match(/SIL OPEN FONT LICENSE/g)).toHaveLength(FONT_LICENSES.length);
    // The country flag face (kit/base.css): its art's CC BY 4.0 credit and its build's MIT notice.
    expect(BUNDLE_FONT_LICENSES).toContain('kit/assets/flags/LICENSE.md');
    expect(comment).toContain('Creative Commons Attribution 4.0 International (CC BY 4.0)');
    expect(comment).toContain('Copyright (c) 2022 TalkJS');
  });
});

describe('language blocks', () => {
  const gzip = (t: string) => gzipSync(t);
  const FR = JSON.stringify({ 'x/strings.en.json': { hello: 'Bonjour </script><!-- <b>' } });
  const blocks = (encoding: 'gzip' | 'json') => languageBlocks([['fr', FR], ['zh-Hans', '{}']], encoding, gzip);

  it('one data block per language, which a browser never runs; gzip blocks hold the gzipped JSON as base64', () => {
    const { html, problems } = blocks('gzip');
    expect(problems).toEqual([]);
    const found = [...html.matchAll(/<script type="application\/json" data-hub-language="([^"]+)" data-hub-encoding="gzip">([A-Za-z0-9+/=]*)<\/script>/g)];
    expect(found.map((m) => m[1])).toEqual(['fr', 'zh-Hans']);
    // Keys once, in their own block; each language holds values only, in the keys' order.
    const keys = /<script type="application\/json" data-hub-language-keys data-hub-encoding="gzip">([A-Za-z0-9+/=]*)<\/script>/.exec(html)?.[1] ?? '';
    const open = (b64: string): unknown => JSON.parse(gunzipSync(Buffer.from(b64, 'base64')).toString('utf8'));
    expect(open(keys)).toEqual({ 'x/strings.en.json': ['hello'] });
    expect(open(found[0]?.[2] ?? '')).toEqual([['Bonjour </script><!-- <b>']]);
    expect(open(found[1]?.[2] ?? '')).toEqual([null]);
    expect(html.indexOf('data-hub-language-keys')).toBeLessThan(html.indexOf('data-hub-language="fr"'));
  });

  it('a JSON block cannot end itself: every < is written as an escape, and the text reads back the same', () => {
    const { html, problems } = blocks('json');
    expect(problems).toEqual([]);
    const body = /data-hub-language="fr">(.*?)<\/script>/s.exec(html)?.[1] ?? '';
    expect(body).not.toContain('<');
    expect(JSON.parse(body)).toEqual([['Bonjour </script><!-- <b>']]);
    const keys = /data-hub-language-keys>(.*?)<\/script>/s.exec(html)?.[1] ?? '';
    expect(JSON.parse(keys)).toEqual({ 'x/strings.en.json': ['hello'] });
  });

  it('refuses a tag that is not a language tag and tables that are not JSON objects', () => {
    expect(languageBlocks([['fr" onload="x', '{}']], 'gzip', gzip).problems).toContainEqual(expect.stringContaining('not a language tag'));
    expect(languageBlocks([['fr', '[1]']], 'gzip', gzip).problems).toContainEqual(expect.stringContaining('not a table set'));
    expect(languageBlocks([['fr', '{"a":']], 'json', gzip).problems).toContainEqual(expect.stringContaining('not JSON'));
    expect(languageBlocks([['fr', '{"x/strings.en.json":"hello"}']], 'gzip', gzip).problems).toContainEqual(expect.stringContaining('not a table set'));
    expect(languageBlocks([['fr', '{"x/strings.en.json":{"hello":5}}']], 'gzip', gzip).problems).toContainEqual(expect.stringContaining('is not a text'));
    // No language: no block at all, not even the keys.
    expect(languageBlocks([], 'gzip', gzip)).toEqual({ html: '', problems: [] });
  });

  it('the blocks sit at the end of <body>; the policy is the same with and without them, and nothing outside is named', () => {
    const plain = assemble(input());
    const withBlocks = assemble({ ...input(), languages: blocks('gzip').html });
    expect(withBlocks.problems).toEqual([]);
    expect(withBlocks.html).toMatch(/<div id="root"><\/div>\s*<script type="application\/json" data-hub-language-keys[^>]*>[^<]*<\/script>\s*<script type="application\/json" data-hub-language="fr"[^>]*>[^<]*<\/script>\s*<script type="application\/json" data-hub-language="zh-Hans"[^>]*>[^<]*<\/script>\s*<\/body>/);
    const csp = (h: string) => /Content-Security-Policy" content="([^"]*)"/.exec(h)?.[1];
    expect(csp(withBlocks.html)).toBe(csp(plain.html));
    expect(csp(withBlocks.html)).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(externalRefs(withBlocks.html)).toEqual([]);
    // A bundle whose text holds "</body>": the blocks still go to the page's own end, and the script's hash stands.
    const mark = 'console.log("<html><body></body></html>")';
    const tricky = `const w=new URL(\`voice-x.worklet-1.js\`,import.meta.url).href;${mark}`;
    const a = assemble(input(tricky));
    const b = assemble({ ...input(tricky), languages: blocks('gzip').html });
    expect(b.problems).toEqual([]);
    expect(csp(b.html)).toBe(csp(a.html));
    expect(b.html).toContain(`${mark}</script>`);
    expect(b.html.indexOf('data-hub-language')).toBeGreaterThan(b.html.indexOf(mark));
    // No block: the page is the one built before.
    expect(assemble({ ...input(), languages: '' }).html).toBe(plain.html);
  });

  it('the size limit of the file is 19 MiB (11 languages, keys once, as gzip blocks, with the Email page and the looks: about 17.2 MiB)', () => {
    expect(SIZE_BUDGET).toBe(19 * 1024 * 1024);
  });
});
