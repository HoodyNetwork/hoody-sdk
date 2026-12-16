// The problem strip is a collapsible heading over a compact ItemList of recurring problems (with optional folded spike),
// each row pressable with one frameless ⋯ menu holding Around this moment and Explain.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, within } from '@app/testing';
import { ProblemStrip } from './parts/Bands';
import type * as R from './rules';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => {
  const n = o?.count;
  const raw = table[k] ?? (n === undefined ? undefined : table[`${k}_${n === 1 ? 'one' : 'other'}`]) ?? k;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''));
}) as never;

const css = fs.readFileSync(path.join(__dirname, 'parts/Logs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function rules(): [string[], Map<string, string>][] {
  const out: [string[], Map<string, string>][] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1]!.trim();
    if (sel.startsWith('@')) continue;
    const decls = new Map<string, string>();
    for (const d of m[2]!.split(';')) {
      const i = d.indexOf(':');
      if (i > 0) decls.set(d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' '));
    }
    out.push([sel.split(',').map((x) => x.trim().replace(/\s+/g, ' ')), decls]);
  }
  return out;
}
const rule = (sel: string) => rules().find(([sels]) => sels.includes(sel))?.[1] ?? new Map<string, string>();

const group = (key: string, program: string, cls: string, count: number): R.ProblemGroup =>
  ({ key, program, method: 'GET', path: '/x', cls, count, newest: {} as R.ProblemGroup['newest'] });
const groups = (n: number, exact = true): R.Groups => ({
  groups: Array.from({ length: n }, (_, i) => group(`k${i}`, i === 0 ? '' : `prog${i}`, i % 2 ? '5xx' : '4xx', i + 1)),
  read: 10, total: exact ? 10 : 400, exact,
});
const strip = (g: R.Groups, closed = false, spike?: { ms: number; count: number } | null) =>
  render(<ProblemStrip t={t} groups={g} closed={closed} onToggle={() => {}} onGroup={() => {}} onAround={() => {}} onExplain={() => {}} spike={spike} />).container
    .firstElementChild as HTMLElement;

describe('problem strip layout', () => {
  afterEach(cleanup);

  it('is a column: the heading line over a compact ItemList, with no padding of its own', () => {
    const r = rule('.strip');
    expect(r.get('display')).toBe('flex');
    expect(r.get('flex-direction')).toBe('column');
    expect(r.get('padding-block')).toBe('0');
    const h = rule('.stripHead');
    expect(h.get('align-items')).toBe('center');
  });

  it('draws a collapsible heading over natural-language problem rows with frameless ⋯ menus', () => {
    const el = strip(groups(3));
    const head = el.firstElementChild as HTMLElement;
    const toggle = within(head).getByRole('button', { name: table['g.title'] });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const items = [...el.querySelectorAll('[data-hub-item]')];
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain('Web: 1 problem');
    expect(items[1]?.textContent).toContain('Prog1 failed 2 times');
    for (const row of items) {
      expect(row.querySelector('button[aria-haspopup]')).not.toBeNull();
    }
  });

  it('folds a problem spike as the first row of the list when present', () => {
    const el = strip(groups(2), false, { ms: 1_700_000_000_000, count: 41 });
    const items = [...el.querySelectorAll('[data-hub-item]')];
    expect(items).toHaveLength(3);
    expect(items[0]?.getAttribute('data-hub-item')).toBe('spike');
  });

  it('ends the heading line with the sampled-read note when the read is a sample', () => {
    const el = strip(groups(2, false));
    const head = el.firstElementChild as HTMLElement;
    expect(head.textContent).toContain('Based on the newest 10 of 400 problems.');
    expect(el.querySelectorAll('[data-hub-item]')).toHaveLength(2);
  });

  it('shows only the toggle while closed', () => {
    const el = strip(groups(3), true);
    expect(el.children).toHaveLength(1);
    expect(el.querySelectorAll('[data-hub-item]')).toHaveLength(0);
  });

  it('gives the Live switch group a 10 px gap', () => {
    expect(rule('.barActs').get('column-gap')).toBe('calc(var(--sp-2) + var(--sp-half))');
    expect(rule('.barActs').has('gap')).toBe(false);
  });
});
