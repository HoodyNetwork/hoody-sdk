// Vitest: a last result that carries a time ("Last started …", "Last run ended …") names that time. No last-result
// text, long or short, ever shows an unfilled {{placeholder}}.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from '@kit/lang';
import { lastShort, lastText, loopText, whenText } from './parts/words';
import strings from './strings.en.json';

// As the kit fills: a value it is not given stays as written ({{at}}), which is what a person would see.
const t = (k: string, v?: Record<string, unknown>): string => (strings as Record<string, string>)[k]!.replace(/\{\{(\w+)\}\}/g, (m, n: string) => (v && n in v ? String(v[n]) : m));
const T = t as unknown as Parameters<typeof lastText>[0];
const AT = Date.UTC(2026, 10, 14, 5, 18);
const when = (at: number) => (at === AT ? 'Today 05:18' : 'other');

describe('last result with its time', () => {
  it('Last started and Last run ended name the time', () => {
    expect(lastText(T, { k: 'started', at: AT }, when)).toBe(t('last.started', { at: 'Today 05:18' }));
    expect(lastText(T, { k: 'ended_at', at: AT }, when)).toBe(t('last.ended_at', { at: 'Today 05:18' }));
    expect(lastShort(T, { k: 'started', at: AT }, when)).not.toContain('{{');
  });

  it('no last-result kind leaves a placeholder, with or without a time', () => {
    const kinds = ['worked', 'failed', 'running', 'lost', 'no_reports', 'results_down', 'needs_cron', 'chat', 'timeout', 'skipped', 'load_error', 'incompatible', 'problem', 'started', 'not_started', 'ended_at', 'not_yet', 'none_since', 'unknown'];
    for (const k of kinds) {
      for (const at of [AT, null]) {
        const l = { k, at } as Parameters<typeof lastText>[1];
        expect(lastText(T, l, when), k).not.toContain('{{');
        expect(lastShort(T, l, when), k).not.toContain('{{');
      }
    }
  });
});

describe('a history time on another day, in each language\u2019s own writing', () => {
  afterEach(() => installLanguage('en', null, []));
  const NOW = AT + 3 * 86400000;
  const zone = { offset: 0, mine: 'UTC' } as unknown as Parameters<typeof whenText>[3];
  const on = (tag: string) => {
    installLanguage(tag, {}, [tag]);
    return whenText(T, AT, NOW, zone);
  };

  it('says the day once and the time once (Indonesian writes 05.18, Arabic a comma before the time)', () => {
    expect(on('en')).toBe('Nov 14 05:18');
    const id = on('id');
    expect(id).toBe('14 Nov 05.18');
    expect(id.match(/05/g)).toHaveLength(1);
    const ar = on('ar');
    expect(ar.match(/05/g)).toHaveLength(1);
    expect(ar).not.toMatch(/،\s*05|،$/);
    for (const tag of ['de', 'es', 'fr', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans']) expect(on(tag).match(/\b0?5[:.]18/g), tag).toHaveLength(1);
  });
});

describe('an ended loop says how often it ran', () => {
  const row = (n: number | undefined) => ({ state: { k: 'ended', n } }) as unknown as Parameters<typeof loopText>[1];
  it('no run has its own words, an unknown count names none, and a count is counted', () => {
    expect(loopText(T, row(0))).toBe(strings['loop.endedNone']);
    expect(loopText(T, row(undefined))).toBe(strings['loop.endedUnknown']);
    expect(loopText(T, row(null as unknown as undefined))).toBe(strings['loop.endedUnknown']);
    expect(strings['loop.endedNone']).not.toMatch(/once|\{\{/);
    // The test's own t has no plural forms: the key and the count are what the page hands the kit.
    const seen: unknown[] = [];
    loopText(((k: string, v?: unknown) => { seen.push(k, v); return ''; }) as unknown as typeof T, row(3));
    expect(seen).toEqual(['loop.ended', { count: 3 }]);
  });
});

