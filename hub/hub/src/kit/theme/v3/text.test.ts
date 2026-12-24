// The data-not-code text rule against the shared vectors and the real catalogue corpus (false positives). The corpus
// is test-only data, built here IN MEMORY from the strings files at test time (it is not in catalogue.gen.json).
//
// Two paths, so the tests also run in a read-only vendored copy:
//   default             reads only: builds the corpus in memory and asserts; nothing is written.
//   U0_WRITE_OUT=1      also WRITES the corpus report text.out.json beside this file (counts and samples of what the
//                       rule catches; informational, nothing reads it back).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit';
import { LOCALES } from './catalogue';
import { TEXT_REFUSAL_CASES, foldForMatch, isCodeLikeText } from './text';

const SRC = join(import.meta.dirname, '..', '..', '..');
const mods = import.meta.glob('../../../pages/*/page.ts', { eager: true }) as Record<string, { default: PageManifest }>;
type Row = { text: string; loc: string; key?: string; page?: string };
function strings(dir: string, loc: string): Record<string, unknown> {
  const f = join(dir, `strings.${loc}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>) : {};
}
function buildCorpus(): Record<'navLabels' | 'cmdLabels' | 'shellStrings' | 'allPageStrings', Row[]> {
  const pages = Object.entries(mods)
    .map(([p, m]) => ({ dir: join(SRC, 'pages', p.split('/')[4]!), m: m.default }))
    .filter((x) => x.m.id !== 'demo');
  const navLabels: Row[] = [];
  const cmdLabels: Row[] = [];
  const shellStrings: Row[] = [];
  const allPageStrings: Row[] = [];
  for (const x of pages)
    for (const loc of LOCALES) {
      const s = strings(x.dir, loc);
      const nav = x.m.nav && s[x.m.nav.label as string];
      if (typeof nav === 'string') navLabels.push({ page: x.m.id, loc, text: nav });
      for (const c of x.m.commands ?? []) {
        const v = s[c.label as string];
        if (typeof v === 'string') cmdLabels.push({ page: x.m.id, loc, text: v });
      }
      for (const [key, v] of Object.entries(s)) if (typeof v === 'string') allPageStrings.push({ page: x.m.id, loc, key, text: v });
    }
  for (const loc of LOCALES) {
    for (const [key, v] of Object.entries(strings(join(SRC, 'shell'), loc))) if (typeof v === 'string') shellStrings.push({ loc, key, text: v });
    for (const [key, v] of Object.entries(strings(join(SRC, 'shell', 'navigation'), loc))) if (typeof v === 'string') shellStrings.push({ loc, key: `navigation:${key}`, text: v });
  }
  return { navLabels, cmdLabels, shellStrings, allPageStrings };
}
const CORPUS = buildCorpus();

describe('isCodeLikeText vectors', () => {
  it.each(TEXT_REFUSAL_CASES.refused.map((s) => [s]))('refuses %j', (s) => {
    expect(isCodeLikeText(s)).not.toBeNull();
  });
  it.each(TEXT_REFUSAL_CASES.accepted.map((s) => [s]))('accepts %j', (s) => {
    expect(isCodeLikeText(s)).toBeNull();
  });
  it('codes and positions', () => {
    expect(isCodeLikeText('x <b>')).toEqual({ code: 'markup', at: 2 });
    expect(isCodeLikeText('go javascript: x')).toEqual({ code: 'scheme', at: 3 });
    expect(isCodeLikeText('a url(x) <i>')).toEqual({ code: 'css', at: 2 });
    expect(foldForMatch(`Ｄａｔａ:${String.fromCharCode(0x200b)} x`)).toBe('data: x');
  });
  it('every refused vector is refused in any surrounding text, every accepted vector stays accepted in a sentence', () => {
    for (const s of TEXT_REFUSAL_CASES.refused) expect(isCodeLikeText(`Label ${s} end`)).not.toBeNull();
    for (const s of TEXT_REFUSAL_CASES.accepted) expect(isCodeLikeText(`My ${s} here`)).toBeNull();
  });
  it('the vectors with invisible characters are written as escapes and still carry them', () => {
    expect(TEXT_REFUSAL_CASES.refused).toContain(`java${String.fromCodePoint(0x200b)}script:alert(1)`);
    expect(TEXT_REFUSAL_CASES.refused).toContain(`java${String.fromCodePoint(0xad)}script:alert(1)`);
  });
});

describe('false positives on the real catalogue (supplied-text rule run over the Hub own strings)', () => {
  const report: Record<string, unknown> = {};
  for (const name of ['navLabels', 'cmdLabels', 'shellStrings'] as const) {
    it(`${name}: none refused`, () => {
      const hits = CORPUS[name].filter((x) => isCodeLikeText(x.text));
      report[name] = { scanned: CORPUS[name].length, refused: hits.length, sample: hits.slice(0, 5) };
      expect(CORPUS[name].length).toBeGreaterThan(100);
      expect(hits).toEqual([]);
    });
  }
  it('braces: interpolation templates in shell strings (exempt; allowed anyway)', () => {
    const t = CORPUS.shellStrings.filter((x) => /\{|\}/.test(x.text));
    report.shellTemplatesWithBraces = { count: t.length, locales: new Set(t.map((x) => x.loc)).size };
    expect(t.length).toBeGreaterThan(0);
  });
  it('all page strings (informational: not supplied text; shows what the rule would catch in prose)', () => {
    const hits = CORPUS.allPageStrings.filter((x) => isCodeLikeText(x.text));
    const byCode: Record<string, number> = {};
    for (const h of hits) byCode[isCodeLikeText(h.text)!.code] = (byCode[isCodeLikeText(h.text)!.code] ?? 0) + 1;
    report.allPageStrings = { scanned: CORPUS.allPageStrings.length, refused: hits.length, byCode, sample: hits.filter((h) => h.loc === 'en').slice(0, 8).map((h) => `${h.page}:${h.key}`) };
    if (process.env.U0_WRITE_OUT === '1') writeFileSync(join(import.meta.dirname, 'text.out.json'), JSON.stringify(report, null, 1));
    expect(CORPUS.allPageStrings.length).toBeGreaterThan(1000);
  });
});
