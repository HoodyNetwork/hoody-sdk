// Vitest: Files formats numbers and orders names in the Hub's language (AGENTS.md "Never ask the browser for the
// locale"): no fixed 'en' number text, no number or name compare that leaves the locale to the browser. Ids and other
// machine keys (storage/generate.ts sorts ids) may compare without a locale.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = __dirname;
const MACHINE_KEYS = new Set(['storage/generate.ts']);
const sources = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return n === 'term-golden' ? [] : sources(p);
  return /\.(ts|tsx)$/.test(n) && !/\.(test|spec)\.tsx?$/.test(n) && !/fixtures/.test(n) ? [p] : [];
});

describe('Files uses the Hub locale', () => {
  it('no toLocaleString without hubLocale() and no one-argument localeCompare', () => {
    const bad: string[] = [];
    for (const p of sources(ROOT)) {
      const rel = relative(ROOT, p);
      if (MACHINE_KEYS.has(rel)) continue;
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        if (/\.toLocaleString\((?!hubLocale\(\))/.test(line) || /\.localeCompare\([^,()]*\)/.test(line)) bad.push(`${rel}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
