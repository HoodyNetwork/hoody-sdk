import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Parsed } from './result';
import type { Line } from './session';
import { amount, estimateLine, usageView } from './usage';
import { vendorWord } from './words';

const words = JSON.parse(readFileSync(join(import.meta.dirname, 'strings.en.json'), 'utf8')) as Record<string, string>;
const render = (l: Line): string => (words[l.key] ?? `<<missing ${l.key}>>`).replace(/\{\{(\w+)\}\}/g, (_, k: string) => l.vars?.[k] ?? `<<missing var ${k}>>`);

const res = (usd: number | null, source: 'provider' | 'estimated' | null, reasoning: number | null = null): Parsed => ({
  kind: 'ok', text: '{}', stop: 'end_turn',
  usage: { input: 100, output: 50, cacheRead: 10, cacheWrite: 0, reasoning },
  cost: { usd, source }, applied: { maxTokens: 1000, responseFormat: null }, durationMs: 1,
});
const first = (results: Parsed[], admitted = results.length): string => render(usageView(results, admitted).lines[0] as Line);
const all = (results: Parsed[], admitted = results.length): string[] => usageView(results, admitted).lines.map(render);

describe('the cost line', () => {
  it('provider: "$X"', () => expect(first([res(0.1234, 'provider')])).toBe('Cost: $0.12'));
  it('estimated: "about $X"', () => expect(first([res(0.5, 'estimated')])).toBe('Cost: about $0.50'));
  it('a provider and an estimate sum read as about', () => expect(first([res(0.5, 'provider'), res(0.25, 'estimated')])).toBe('Cost: about $0.75'));
  it('null: cost unknown, never zero', () => {
    expect(first([res(null, null)])).toBe('Cost unknown');
    expect(all([res(null, null)]).join(' ')).not.toMatch(/\$0\.00|Free/);
  });
  it('a failed admitted call: may still be charged', () => {
    expect(all([], 1)).toEqual(['One try failed. It may still be charged: see Usage.']);
    expect(all([res(0.1, 'provider')], 2)).toContain('One try failed. It may still be charged: see Usage.');
  });
  it('a sum with an unknown part: at least', () => expect(first([res(0.2, 'provider'), res(null, null)])).toBe("At least $0.20. One try's cost is unknown."));
  it('Free only for 0 reported by the provider', () => {
    expect(first([res(0, 'provider')])).toBe('Free');
    expect(first([res(0, 'estimated')])).toBe('Cost: about $0.00');
    expect(first([res(0, 'provider'), res(0, 'estimated')])).not.toBe('Free');
    expect(first([res(0, 'provider'), res(null, null)])).not.toBe('Free');
    // A failed try beside a provider zero may still be charged: a lower bound, not Free, not an exact amount.
    expect(first([res(0, 'provider')], 2)).toBe("At least $0.00. One try's cost is unknown.");
    expect(first([res(0.1, 'provider')], 2)).toBe("At least $0.10. One try's cost is unknown.");
  });
  it('tokens and the resent-attempt note in the details', () => {
    const lines = all([res(0.1, 'provider', 7), res(0.1, 'provider')]);
    expect(lines).toContain('200 in, 100 out, 20 cached, 7 reasoning');
    expect(lines).toContain('May not include a retried attempt.');
  });
  it('nothing admitted: no line', () => expect(usageView([], 0).lines).toEqual([]));
  it('sub-cent amounts keep four decimals', () => expect(amount(0.0012)).toBe('$0.0012'));
});

describe('the estimate', () => {
  it('is labelled an estimate and counts both calls', () => {
    // in: 3000 B/3 = 1000, plus (3000+32768+200)/3 = 11990, so 12990 tokens at $3/M; out: 2 × 16384 at $15/M.
    const l = estimateLine({ price: { in: 3, out: 15 }, inputBytes: 3000, maxTokens: 16384, replyBytes: 32768 });
    expect(render(l)).toBe('Estimate: about $0.53');
  });
  it('uses the applied cap when known (a lower cap, a lower estimate)', () => {
    const hi = estimateLine({ price: { in: 3, out: 15 }, inputBytes: 3000, maxTokens: 16384, replyBytes: 32768 });
    const lo = estimateLine({ price: { in: 3, out: 15 }, inputBytes: 3000, maxTokens: 4096, replyBytes: 32768 });
    expect(render(lo)).toBe('Estimate: about $0.16');
    expect(render(lo)).not.toBe(render(hi));
  });
  it('unpriced: Price not listed', () => expect(render(estimateLine({ price: null, inputBytes: 1, maxTokens: 1, replyBytes: 1 }))).toBe('Price not listed'));
  it('tiny: under a cent', () => expect(render(estimateLine({ price: { in: 0.01, out: 0.01 }, inputBytes: 30, maxTokens: 10, replyBytes: 10 }))).toBe('Estimate: under $0.01'));
});

describe('the panel names no AI company itself', () => {
  it('no strings.en.json value or key does, in any case', () => {
    for (const [k, v] of Object.entries(words)) {
      expect(vendorWord(k), k).toBeNull();
      expect(vendorWord(v), k).toBeNull();
      expect(vendorWord(v.replace(/[^A-Za-z]/g, '')), k).toBeNull();
    }
  });
  it('no UsageView line does', () => {
    const views = [[res(1, 'provider')], [res(1, 'estimated')], [res(null, null)], [res(0, 'provider')], [res(1, 'provider'), res(null, null)]];
    for (const v of views) for (const l of all(v, v.length + 1)) expect(vendorWord(l), l).toBeNull();
  });
  it('every key a line uses exists', () => {
    for (const l of all([res(1, 'provider', 2), res(null, null)], 3)) expect(l).not.toContain('<<missing');
  });
});
