// The country flag font (base.css, assets/flags/): a flag drawn by countryFlag is a pair of regional indicators, which
// Windows draws as two letters. base.css declares one face for exactly those code points, from a file in this tree
// (never a remote address: the served Hub's CSP allows fonts from its own origin, the one-file Hub inlines every url()
// as data:), and every font stack in tokens.css names it right after its first face, so a flag draws on every system
// and no other character changes face. kit/flagFont.spec.ts checks that a browser without an emoji font draws it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { creditedStylesheets, flagCreditComment, flagCreditProblems, withFlagCredit } from '../../scripts/build-credits';
import { BUNDLE_FONT_LICENSES } from '../../scripts/build-single-assemble';
import { CELL_FONT, LABEL_FONT } from './data/DataTableLayout';
import { countryFlag } from './flag';

// Read from disk: the test runner hands stylesheets to the CSS pipeline, never as text.
const KIT = import.meta.dirname;
const SRC = join(KIT, '..');
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const read = (f: string) => readFileSync(f, 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(join(dir, e.name))) : [join(dir, e.name)]));

const FLAG_FAMILY = 'Twemoji Country Flags';
const FONT = join(KIT, 'assets/flags/TwemojiCountryFlags.woff2');
/** country-flag-emoji-polyfill 0.1.10, dist/TwemojiCountryFlags.woff2, as published (assets/flags/README.md). */
const FONT_SHA256 = '9f04f14429bb6a9f415c7a4dd902a918d7e81a4f7526c415496fdb063954e3b8';
const FONT_BYTES = 78_292;

interface Face { file: string; body: string; family: string; prop: (name: string) => string }
function faces(file: string): Face[] {
  return [...strip(read(file)).matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
    const body = m[1] ?? '';
    const prop = (name: string) => (new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(body)?.[1] ?? '').trim();
    return { file, body, family: prop('font-family').replace(/["']/g, ''), prop };
  });
}

/** Does a unicode-range claim any regional indicator (U+1F1E6-1F1FF)? A `?` wildcard counts as its whole span (0 at
 *  the low end, F at the high end); anything that is not a range throws, so a typo never passes as "no claim". */
function claimsIndicators(unicodeRange: string): boolean {
  const parts = unicodeRange.split(',').map((r) => r.trim());
  if (parts.length === 0 || parts.some((r) => r === '')) throw new Error(`no range: "${unicodeRange}"`);
  return parts.some((r) => {
    const m = /^U\+([0-9A-F?]{1,6})(?:-([0-9A-F]{1,6}))?$/i.exec(r);
    if (!m || (m[2] !== undefined && m[1]!.includes('?'))) throw new Error(`not a range: "${r}"`);
    const lo = parseInt(m[1]!.replace(/\?/g, '0'), 16);
    const hi = parseInt((m[2] ?? m[1]!).replace(/\?/g, 'F'), 16);
    return lo <= 0x1f1ff && hi >= 0x1f1e6;
  });
}

const base = join(KIT, 'base.css');
const flagFaces = faces(base).filter((f) => f.family === FLAG_FAMILY);

describe('the flag face (kit/base.css)', () => {
  it('is declared once, for the regional indicators only, and swaps', () => {
    expect(flagFaces).toHaveLength(1);
    const f = flagFaces[0]!;
    expect(f.prop('unicode-range')).toBe('U+1F1E6-1F1FF');
    expect(f.prop('font-display')).toBe('swap');
    expect(f.prop('font-style')).toBe('normal');
  });

  it('loads one woff2 from a file in this tree, never a remote or root address', () => {
    const src = flagFaces[0]!.prop('src');
    const urls = [...src.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((u) => u[1] ?? '');
    expect(urls).toEqual(['./assets/flags/TwemojiCountryFlags.woff2']);
    expect(src).toMatch(/format\(["']woff2["']\)\s*$/);
    expect(src).not.toMatch(/local\(/);
    for (const u of urls) {
      expect(u).not.toMatch(/^[a-z][a-z0-9+.-]*:|^\/\//i);
      expect(u.startsWith('./')).toBe(true);
      expect(join(dirname(base), u)).toBe(FONT);
    }
  });

  it('comes right after its legal comment: the MIT (TalkJS) and CC BY 4.0 (Twemoji) credit', () => {
    const raw = read(base);
    const at = raw.indexOf('@font-face');
    const before = raw.slice(0, at).trimEnd();
    expect(before.endsWith('*/')).toBe(true);
    const comment = before.slice(before.lastIndexOf('/*'));
    expect(comment.startsWith('/*!')).toBe(true);
    for (const w of ['CC BY 4.0', 'TalkJS', 'Twemoji', 'https://creativecommons.org/licenses/by/4.0/']) expect(comment, w).toContain(w);
    expect(raw.slice(at)).toMatch(/^@font-face\s*\{[^}]*font-family:\s*"Twemoji Country Flags"/);
  });

  it('the build puts that comment first in the CSS that names the font, where the minifier keeps it (build-credits.ts)', () => {
    const credit = flagCreditComment(read(base));
    expect(credit.startsWith('/*!') && credit.endsWith('*/')).toBe(true);
    for (const w of ['CC BY 4.0', 'TalkJS']) expect(credit).toContain(w);
    const built = ':root{--a:1}@font-face{font-family:Twemoji Country Flags;src:url(/auth/hub/assets/TwemojiCountryFlags-Bymva2JV.woff2)}';
    expect(withFlagCredit(built, credit)).toBe(`${credit}\n${built}`);
    expect(withFlagCredit(withFlagCredit(built, credit), credit)).toBe(`${credit}\n${built}`);
    expect(withFlagCredit(':root{--a:1}', credit)).toBe(':root{--a:1}');
    // A base.css whose face has no legal comment right before it (or a plain comment) is refused.
    const face = '@font-face { font-family: "Twemoji Country Flags"; src: url("./x.woff2"); }';
    expect(() => flagCreditComment(face)).toThrow();
    expect(() => flagCreditComment(`/* plain */\n${face}`)).toThrow();
    expect(() => flagCreditComment(`/*! credit */\n/* note */\n${face}`)).toThrow();
    expect(flagCreditComment(`/*! credit */\n${face}`)).toBe('/*! credit */');
  });

  it('a build where no CSS names the font (no flag face) is left as it is: base.css is not even read', () => {
    let reads = 0;
    const readBase = () => (reads++, 'body { margin: 0; }');
    expect(creditedStylesheets([['boot-AAAAAAAA.css', ':root{--a:1}'], ['page-BBBBBBBB.css', 'a{color:red}']], readBase)).toEqual([]);
    expect(creditedStylesheets([], readBase)).toEqual([]);
    expect(reads).toBe(0);
  });

  it('a build that names the font gets the credit first in exactly those files, and a face without its comment fails it', () => {
    const credit = flagCreditComment(read(base));
    const naming = '@font-face{src:url(/auth/hub/assets/TwemojiCountryFlags-Bymva2JV.woff2)}';
    let reads = 0;
    const out = creditedStylesheets([['boot-AAAAAAAA.css', naming], ['page-BBBBBBBB.css', 'a{color:red}']], () => (reads++, read(base)));
    expect(out).toEqual([['boot-AAAAAAAA.css', `${credit}\n${naming}`]]);
    expect(reads).toBe(1);
    expect(creditedStylesheets([['boot-AAAAAAAA.css', `${credit}\n${naming}`]], () => read(base))).toEqual([]);
    const bare = '@font-face { font-family: "Twemoji Country Flags"; src: url("./x.woff2"); }';
    expect(() => creditedStylesheets([['boot-AAAAAAAA.css', naming]], () => bare)).toThrow(/no \/\*! credit/);
  });

  it('the served build refuses a stylesheet that names the flag font without that credit (build-credits.ts)', () => {
    const font = 'TwemojiCountryFlags-Bymva2JV.woff2';
    const css = (text: string) => [['boot-AAAAAAAA.css', text]] as const;
    const credited = `/*! Country flags: MIT, Copyright (c) 2022 TalkJS. Flag art: Twemoji, CC BY 4.0 */@font-face{src:url(/auth/hub/assets/${font})}`;
    expect(flagCreditProblems([font, 'boot-AAAAAAAA.css'], css(credited))).toEqual([]);
    expect(flagCreditProblems([font], css(`@font-face{src:url(/auth/hub/assets/${font})}`))).toEqual([
      'boot-AAAAAAAA.css names the flag font without "CC BY 4.0"',
      'boot-AAAAAAAA.css names the flag font without "TalkJS"',
    ]);
    expect(flagCreditProblems([font], css('body{}'))).toEqual([`no stylesheet names ${font}`]);
    expect(flagCreditProblems(['boot-AAAAAAAA.css'], css('body{}'))).toEqual([]);
  });

  it('every countryFlag glyph is inside its range', () => {
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        for (const cp of [...countryFlag(String.fromCharCode(a, b))].map((c) => c.codePointAt(0)!)) {
          expect(cp >= 0x1f1e6 && cp <= 0x1f1ff).toBe(true);
        }
      }
    }
  });

  it('is the vendored file, as published, with its licence beside it', () => {
    expect(existsSync(FONT)).toBe(true);
    const bytes = readFileSync(FONT);
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('wOF2');
    expect(statSync(FONT).size).toBe(FONT_BYTES);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(FONT_SHA256);
    const licence = read(join(KIT, 'assets/flags/LICENSE.md'));
    expect(licence).toMatch(/Copyright \(c\) 2022 TalkJS/);
    expect(licence).toMatch(/Permission is hereby granted, free of charge/);
    expect(licence).toMatch(/Creative Commons Attribution 4\.0 International \(CC BY 4\.0\)/);
    expect(read(join(KIT, 'assets/flags/README.md'))).toContain(FONT_SHA256);
    // The one-file Hub inlines the face, so it carries this licence too (build-single.ts noticeFiles).
    expect(BUNDLE_FONT_LICENSES).toContain('kit/assets/flags/LICENSE.md');
  });

  it('no stylesheet in the Hub declares a remote font, or the flag family a second time', () => {
    const all = walk(SRC).filter((f) => f.endsWith('.css')).flatMap(faces);
    expect(all.filter((f) => f.family === FLAG_FAMILY).map((f) => relative(SRC, f.file))).toEqual(['kit/base.css']);
    const remote = all.filter((f) => /url\(\s*["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(f.body)).map((f) => `${relative(SRC, f.file)}: ${f.family}`);
    expect(remote).toEqual([]);
  });
});

describe('the font stacks (kit/tokens.css)', () => {
  const tokens = strip(read(join(KIT, 'tokens.css')));
  const stacks = [...tokens.matchAll(/(--font-(?:head|text|mono))\s*:\s*([^;]+);/g)].map((m) => ({ name: m[1] ?? '', families: (m[2] ?? '').split(',').map((x) => x.trim().replace(/^"|"$/g, '')) }));

  it('every stack, the Arabic mono one included, names the flag face right after its first face', () => {
    expect(stacks.map((s) => s.name).sort()).toEqual(['--font-head', '--font-mono', '--font-mono', '--font-text']);
    for (const s of stacks) {
      expect(s.families[1], `${s.name}: ${s.families.join(', ')}`).toBe(FLAG_FAMILY);
      expect(s.families[0], s.name).not.toBe(FLAG_FAMILY);
      expect(s.families.filter((x) => x === FLAG_FAMILY), s.name).toHaveLength(1);
    }
  });

  it('the face before it never claims a regional indicator, so the flag face is reached', () => {
    // The first faces are the Hub fonts of public/auth/hub-fonts.css (latin and latin-ext ranges); a face with no
    // unicode-range there would take every character it has.
    const firsts = new Set(stacks.map((s) => s.families[0]));
    const hubFonts = faces(join(SRC, '../../public/auth/hub-fonts.css'));
    for (const family of firsts) {
      const own = hubFonts.filter((f) => f.family === family);
      expect(own.length, family).toBeGreaterThan(0);
      for (const f of own) {
        expect(claimsIndicators(f.prop('unicode-range')), `${family} ${f.prop('unicode-range')}`).toBe(false);
      }
    }
  });

  it('reads a range as the browser does: wildcards are their whole span, and a malformed range is refused', () => {
    expect(claimsIndicators('U+1F1??')).toBe(true);
    expect(claimsIndicators('U+1F1E?')).toBe(true);
    expect(claimsIndicators('U+1F???')).toBe(true);
    expect(claimsIndicators('U+1F1E6-1F1FF')).toBe(true);
    expect(claimsIndicators('U+1F1E6')).toBe(true);
    expect(claimsIndicators('U+0000-00FF, U+1F1FF')).toBe(true);
    expect(claimsIndicators('U+0000-00FF,U+0131,U+2000-206F')).toBe(false);
    expect(claimsIndicators('U+1F1D?')).toBe(false);
    expect(claimsIndicators('U+1F200-1F2FF')).toBe(false);
    for (const bad of ['', 'U+', '1F1E6', 'U+1F1??-1F1FF', 'U+XYZ', 'U+0000-00FF,']) expect(() => claimsIndicators(bad), bad).toThrow();
  });

  it('the table measures text in the same faces (DataTableLayout canvas fonts): the first face, then the flag face', () => {
    const familiesOf = (font: string) => font.replace(/^(?:\d+\s+)?[\d.]+px\s+/, '').split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
    const stack = (name: string) => stacks.find((s) => s.name === name)!.families;
    for (const [what, font, token] of [['CELL_FONT.sans', CELL_FONT.sans, '--font-text'], ['CELL_FONT.mono', CELL_FONT.mono, '--font-mono'], ['LABEL_FONT', LABEL_FONT, '--font-mono']] as const) {
      expect(familiesOf(font).slice(0, 2), what).toEqual(stack(token).slice(0, 2));
    }
  });
});
