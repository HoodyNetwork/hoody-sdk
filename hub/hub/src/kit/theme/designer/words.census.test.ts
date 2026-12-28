// The provider-word census: every provider id in the agent's provider list is classified exactly once (refused as a
// single word, refused as a punctuated id, or exempted with a reason), and the classification agrees with the pinned
// dictionary verdicts. In the monorepo a missing file fails, it never skips; only a copy of the Hub outside the monorepo
// has no such file to read, and skips the census.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { siblingPath } from '@core/test/monorepo';
import { ENGLISH, NOT_ENGLISH, PROPER_NOUNS } from './fixtures/en-words';
import { BRANDS, EXEMPT, partsOf, REFUSED_PUNCTUATED, REFUSED_SINGLE, vendorWord } from './words';

const PROVIDERS = siblingPath(process.env.HUB_MODEL_CATALOGUE, 'model-catalogue');
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

function agentIds(file: string): string[] {
  expect(existsSync(file), `the agent's provider list must exist at ${file}`).toBe(true);
  const doc = JSON.parse(readFileSync(file, 'utf8')) as { providers?: { id?: unknown }[] };
  expect(Array.isArray(doc.providers)).toBe(true);
  const ids = (doc.providers ?? []).map((p) => p.id);
  expect(ids.every((i): i is string => typeof i === 'string' && i.length > 0)).toBe(true);
  return ids as string[];
}

const isSingle = (id: string): boolean => /^[a-z0-9]+$/.test(id);
const english = new Set(ENGLISH);
const notEnglish = new Set(NOT_ENGLISH);
const isEnglish = (w: string): boolean => {
  expect(english.has(w) || notEnglish.has(w), `"${w}" has no dictionary verdict: regenerate fixtures/en-words.ts`).toBe(true);
  return english.has(w);
};

describe.skipIf(PROVIDERS === null)('provider-word census', () => {
  const ids = PROVIDERS === null ? [] : agentIds(PROVIDERS);

  it('classifies every agent id exactly once, and nothing else', () => {
    const single = new Set(REFUSED_SINGLE);
    const punct = new Set(REFUSED_PUNCTUATED);
    for (const id of ids) {
      const where = [single.has(id), punct.has(id), id in EXEMPT].filter(Boolean).length;
      expect(where, `${id} must be classified exactly once`).toBe(1);
    }
    const known = new Set(ids);
    for (const id of [...single, ...punct, ...Object.keys(EXEMPT)]) expect(known.has(id), `${id} is not an agent id (stale)`).toBe(true);
    expect(ids.length).toBe(single.size + punct.size + Object.keys(EXEMPT).length);
  });

  it('agrees with the dictionary verdicts, fail-closed on any id they do not cover', () => {
    for (const w of ENGLISH) expect(notEnglish.has(w), w).toBe(false);
    for (const id of ids) {
      const reason = EXEMPT[id];
      if (isSingle(id)) {
        const eng = isEnglish(id);
        if (id.length < 5) {
          expect(reason, `${id}: short ids are exempted with a short-* reason`).toMatch(/^short-/);
        } else if (eng) {
          // An English word is exempted, or kept refused as a brand: never silently listed.
          expect(reason === 'english' || BRANDS.includes(id), `${id} is an English word: exempt it or keep it as a brand`).toBe(true);
        } else if (PROPER_NOUNS.includes(id)) {
          // A capitalised place or person name in the dictionary: exempted by name.
          expect(reason, `${id} is a dictionary proper noun: it is exempted as a common name`).toBe('common-name');
        } else {
          expect(reason, `${id} is not an English word and is 5+ characters: it is refused`).toBeUndefined();
        }
        if (reason === 'english') expect(eng, `${id} is exempted as English but the dictionary disagrees`).toBe(true);
        if (reason === 'common-name') expect(PROPER_NOUNS.includes(id), `${id} is not a pinned proper noun`).toBe(true);
      } else {
        const parts = partsOf(id);
        const allEnglish = parts.every(isEnglish) || isEnglish(parts.join(''));
        if (reason === 'own-product') continue;
        if (allEnglish) expect(reason, `${id}: every part is English, so it is exempted`).toBe('english-parts');
        else {
          expect(reason, `${id} has a non-English part: it is refused`).toBeUndefined();
          expect(parts.join('').length).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });

  it('pins the 25 short ids', () => {
    const short = Object.entries(EXEMPT).filter(([, r]) => r.startsWith('short-')).map(([id]) => id).sort();
    expect(short).toEqual(ids.filter((i) => isSingle(i) && i.length < 5).sort());
    expect(short.length).toBe(25);
  });
});

// From the Hub's own lists alone, so it runs in every checkout.
it('keeps every brand refused, and every brand is an English word (else it needs no brand entry)', () => {
  expect(BRANDS.length).toBeGreaterThan(0);
  for (const b of BRANDS) {
    expect(REFUSED_SINGLE.includes(b), b).toBe(true);
    expect(english.has(b), b).toBe(true);
  }
});

describe('vendorWord', () => {
  it.each([
    ['OpenRouter theme', 'openrouter'],
    ['ＯｐｅｎＲｏｕｔｅｒ', 'openrouter'],
    ['MyOpenRouterLook', 'openrouter'],
    ['Mistral-inspired', 'mistral'],
    ['Anthropic dusk', 'anthropic'],
    ['like Perplexity', 'perplexity'],
    ['Fireworks AI night', 'fireworks-ai'],
    ['fireworksai', 'fireworks-ai'],
    ['Alibaba coding plan', 'alibaba'],
    ['DeepSeek blue', 'deepseek'],
    ['Poolside calm', 'poolside'],
    ['Google colours', 'google'],
  ])('refuses %j', (text, word) => {
    expect(vendorWord(text)).toBe(word);
  });

  it.each([
    'Hoody AI', 'hoody-ai', 'Liquid glass', 'Prime time', 'A modal-free layout', 'reopen routers', 'Fireworks',
    'AI router', 'Stepping stone', 'Social', 'banana', 'income', 'poem', 'Mimosa', 'Data: usage', 'Profile:',
    'Venice dusk', 'Pareto', 'Agnes', 'Crusoe island',
  ])('passes %j', (text) => {
    expect(vendorWord(text)).toBeNull();
  });

  it('passes every nav.* label in every locale, and the Hoody AI name', () => {
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/^strings\.[A-Za-z-]+\.json$/.test(e.name)) files.push(p);
      }
    };
    walk(SRC);
    let labels = 0;
    for (const f of files) {
      const table = JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>;
      for (const [k, v] of Object.entries(table)) {
        if (!k.startsWith('nav.') || typeof v !== 'string') continue;
        labels++;
        expect(vendorWord(v), `${f} ${k}: ${v}`).toBeNull();
      }
      for (const [k, v] of Object.entries(table)) if (k === 'name.hoody' && typeof v === 'string') expect(vendorWord(v), `${f} ${k}`).toBeNull();
    }
    expect(labels).toBeGreaterThan(100);
  });
});
