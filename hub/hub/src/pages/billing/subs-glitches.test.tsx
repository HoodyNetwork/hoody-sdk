// Vitest: the Wallet subscriptions layout. The Price and action columns' floors come from the rows' own text (a long
// translated label or a long price widens them, nothing is cut). Amounts and UTC dates are isolated (LRI…PDI) in a
// right-to-left language, so "$290.00" never reorders inside Arabic text, and the whole-dollar short price still drops
// its ".00". The Arabic mono stack falls back to a proportional face before any monospace one (Arabic joins). The
// GitHub bonus row goes inline with room, stacked when narrow. The banners' dates share one style. The rows' Upgrade
// button chevron mirrors right to left.
import { render, screen } from '@testing-library/react';
import { Button } from '@kit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installLanguage } from '@kit/lang';
import { afterEach, describe, expect, it } from 'vitest';
import { cents, isolate, priceShort, usd, utcMoment, type SubRow } from './logic';
import { subsColumnFloors } from './parts/SubscriptionsSection';
import type { T } from './parts/Bits';
import strings from './strings.en.json';

const SRC = join(import.meta.dirname, '..', '..');
const css = (p: string) => readFileSync(join(SRC, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const table = (over: Record<string, string> = {}) => ({ ...(strings as Record<string, string>), ...over });
const tOf = (over: Record<string, string> = {}): T => {
  const all = table(over);
  return ((k: string, v?: Record<string, unknown>) => {
    const key = typeof v?.count === 'number' && all[`${k}_other`] !== undefined ? `${k}_${v.count === 1 ? 'one' : 'other'}` : k;
    return (all[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(v?.[n] ?? ''));
  }) as T;
};
const sub = (over: Partial<SubRow>): SubRow => ({ price: { k: 'term.short.year', v: { price: '$290.00' } }, priceTag: null, pay: null, upgrade: null, ...over }) as SubRow;

afterEach(() => installLanguage('en', null, []));

describe('subscriptions column floors', () => {
  it('no rows: the plain floors', () => {
    expect(subsColumnFloors([], tOf())).toEqual({ price: 100, action: 154 });
  });

  it('a longer action label widens the action floor; a longer price or tag widens the price floor', () => {
    const rows = [sub({ upgrade: 'ok', priceTag: 'switching' })];
    const en = subsColumnFloors(rows, tOf());
    const de = subsColumnFloors(rows, tOf({ 'up.button': 'Jetzt hochstufen lassen', 'subs.tagSwitching': 'Wechsel ist eingeplant und kommt' }));
    expect(de.action).toBeGreaterThan(en.action);
    expect(de.price).toBeGreaterThan(en.price);
    const long = subsColumnFloors([sub({ price: { k: 'term.short.months', v: { price: '$12,345,678.00', count: 24 } } })], tOf());
    expect(long.price).toBeGreaterThan(subsColumnFloors([sub({})], tOf()).price);
  });
});

describe('amount and date isolates in right to left', () => {
  it('left to right: plain text', () => {
    expect(cents(29000)).toBe('$290.00');
    expect(priceShort(29000)).toBe('$290');
    expect(isolate('$1')).toBe('$1');
  });

  it('right to left: LRI…PDI around money and UTC dates; a dash stays bare; whole dollars still drop ".00"', () => {
    installLanguage('ar', {}, ['ar']);
    expect(cents(29000)).toBe('⁦$290.00⁩');
    expect(priceShort(29000)).toBe('⁦$290⁩');
    expect(priceShort(1250)).toBe('⁦$12.50⁩');
    expect(usd('5.00')).toMatch(/^⁦.*⁩$/);
    expect(cents(null)).toBe('—');
    // A date: first-strong isolate around the language's own date, "UTC" left to right after it.
    expect(utcMoment('2026-12-01T00:00:00Z')).toMatch(/^\u2068[^\u2066]+\u2069 \u2066UTC\u2069$/);
  });

  it('Arabic UTC dates keep their own order: the right-to-left marks between the parts are never inside a left-to-right isolate', () => {
    installLanguage('ar', {}, ['ar']);
    for (const m of [utcMoment('2026-12-02T00:00:00Z'), utcMoment('2026-11-26T20:00:00Z', true)] as string[]) {
      const date = /^\u2068([^]*)\u2069 /.exec(m)?.[1] ?? '';
      // The date as the language writes it, marks included, in an isolate that takes its direction from them.
      expect(date).toContain('\u200f');
      expect(date).toBe(new Intl.DateTimeFormat('ar', { dateStyle: 'medium', ...(m.includes(':') ? { timeStyle: 'short', hourCycle: 'h23' } : {}), timeZone: 'UTC' }).format(new Date(m.includes(':') ? '2026-11-26T20:00:00Z' : '2026-12-02T00:00:00Z')));
      // No right-to-left mark anywhere inside a left-to-right isolate.
      for (const run of m.matchAll(/\u2066([^\u2069]*)\u2069/g)) expect(run[1]).not.toMatch(/[\u200e\u200f]/);
    }
  });
});

describe('one date style in the banners', () => {
  it('a date, and a moment with its time, both medium dates in UTC', () => {
    expect(utcMoment('2026-12-01T00:00:00Z')).toBe('Dec 1, 2026 UTC');
    expect(utcMoment('2026-11-26T20:00:00Z', true)).toBe('Nov 26, 2026, 20:00 UTC');
    expect(utcMoment('not a date')).toBeNull();
  });
});

describe('the Upgrade chevron in right to left', () => {
  it('a row button\'s end chevron is a mirrored glyph, and the one rule flips it under :dir(rtl)', () => {
    render(
      <Button size="sm" onPress={() => undefined}>
        {strings['up.button']}
      </Button>,
    );
    const svg = screen.getByRole('button', { name: strings['up.button'] }).querySelector('svg[data-px]');
    expect(svg?.getAttribute('data-px')).toBe('arrow');
    expect(svg).toHaveAttribute('data-px-mirror');
    expect(css('kit/icons.module.css')).toMatch(/\.px\[data-px-mirror\]:dir\(rtl\)\s*\{[^}]*scaleX\(-1\)/);
  });
});

describe('stylesheets', () => {
  it('the Arabic mono stack falls back to a proportional face before any monospace one', () => {
    const ar = /:lang\(ar\)\s*\{[^}]*--font-mono:\s*([^;]+);/.exec(css('kit/tokens.css'))?.[1] ?? '';
    expect(ar).toMatch(/system-ui, sans-serif, ui-monospace/);
    expect(ar.indexOf('sans-serif')).toBeLessThan(ar.indexOf('monospace'));
  });

  it('the GitHub bonus goes inline with room (600px and up), never by a max width', () => {
    const parts = css('pages/billing/parts/parts.module.css');
    expect(parts).toMatch(/@container detailbody \(width >= 600px\) \{\s*\.walletBonus \{/);
    expect(parts).not.toMatch(/@container detailbody \(width < 1180px\) \{\s*\.walletBonus/);
  });
});
