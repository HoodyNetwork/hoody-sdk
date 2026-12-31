// The card's layout change lines (layoutSummary.ts) and how the summary uses them (wiring.live.ts summarize): read
// from the normalized documents, against the start document or the session's last accepted one; every page, screen and
// value named through strings.en.json, never by id.
import { describe, expect, it } from 'vitest';
import { CURRENT, SHELL_IDS, TEMPLATES } from '../v3/catalogue';
import { buildFull, buildSimple } from '../v3/documents';
import { templatesUsed } from './layoutGuide';
import { layoutChanges, nameKey, refOf } from './layoutSummary';
import { layoutExamples } from './layoutExamples';
import STRINGS from './strings.en.json';
import { read, type V3Proposal } from './v3adapter';
import { CHANGE_LINES_MAX, startDocument, summarize } from './wiring.live';
import type { Line } from './session';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const S = STRINGS as Record<string, string>;
const acc = (d: unknown): V3Proposal => {
  const r = read(JSON.stringify(d));
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r.doc;
};
const N = (d: unknown) => acc(d).normalized as O;
const FULL = buildFull() as O;
const FN = N(FULL);
const ex = layoutExamples();
const home = (f: (dash: O) => void): O => {
  const d = JSON.parse(JSON.stringify(FULL)) as O;
  f(d.layout.pages.home.views.main.dashboard);
  return d;
};
const W = (page: string, at: string) => `#${nameKey.where(page, at)}`;
/** A line as English text, the way the panel draws it (Panel.tsx line): refs looked up, count picks the plural. */
function english(l: Line): string {
  const named = (k: string) => S[k];
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(l.vars ?? {})) vars[k] = refOf(v, named);
  const n = l.vars?.count !== undefined ? Number(l.vars.count) : null;
  const tpl = (n !== null && (S[`${l.key}_${n === 1 ? 'one' : 'other'}`] ?? S[`${l.key}_other`])) || S[l.key]!;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? `{{${k}}}`);
}

describe('layoutChanges', () => {
  it('nothing changed: no lines (the Full Hub against itself, and "default" pages against the Full Hub)', () => {
    expect(layoutChanges(FN, FN)).toEqual([]);
    expect(layoutChanges(N({ ...FULL, layout: 'default' }), FN)).toEqual([]);
  });
  it('a layout that follows the account says nothing page by page', () => {
    expect(layoutChanges(N({ ...FULL, layout: 'account' }), FN)).toEqual([]);
  });
  it('the three worked examples say what they change, and only that', () => {
    expect(layoutChanges(N(ex[0]!.doc), FN)).toEqual([
      { key: 'summary.variant', vars: { where: W('home', 'main/dashboard'), value: '#variant.grid' } },
      { key: 'summary.columns', vars: { where: W('home', 'main/dashboard'), count: '2' } },
      { key: 'summary.resized', vars: { where: W('home', 'main/dashboard'), count: '1' } },
      { key: 'summary.reordered', vars: { where: W('home', 'main/dashboard') } },
    ]);
    expect(layoutChanges(N(ex[1]!.doc), FN)).toEqual([
      { key: 'summary.variant', vars: { where: W('programs', 'running/main'), value: '#variant.fill' } },
      { key: 'summary.detail', vars: { where: W('programs', 'running/main'), value: '#detail.replace' } },
      { key: 'summary.moved', vars: { where: W('programs', 'running/main/detail'), count: '2' } },
    ]);
    expect(layoutChanges(N(ex[2]!.doc), FN)).toEqual([
      { key: 'summary.density', vars: { where: W('computers', 'computers/table'), value: '#density.compact' } },
    ]);
  });
  it('they read as plain English', () => {
    expect(layoutChanges(N(ex[0]!.doc), FN).map(english)).toEqual([
      'AI & Bots: cards in a dense grid', 'AI & Bots: 2 columns', 'AI & Bots: one part resized', 'AI & Bots: parts in a new order',
    ]);
    expect(layoutChanges(N(ex[1]!.doc), FN).map(english)).toEqual([
      'Programs: a narrow list beside a large open item', 'Programs: the open item takes the list\'s place', 'An open program: 2 parts moved',
    ]);
    expect(layoutChanges(N(ex[2]!.doc), FN).map(english)).toEqual(['The computers list: tighter spacing']);
  });
  it('a block left out, and one put back, are counted', () => {
    const left = home((d) => { d.slots.cards = d.slots.cards.slice(1); });
    expect(layoutChanges(N(left), FN)).toEqual([{ key: 'summary.left', vars: { where: W('home', 'main/dashboard'), count: '1' } }]);
    expect(layoutChanges(FN, N(left))).toEqual([{ key: 'summary.added', vars: { where: W('home', 'main/dashboard'), count: '1' } }]);
  });
  it('a move is not also a reorder; a reorder alone is one line', () => {
    const rev = home((d) => { d.slots.cards = d.slots.cards.slice().reverse(); });
    expect(layoutChanges(N(rev), FN)).toEqual([{ key: 'summary.reordered', vars: { where: W('home', 'main/dashboard') } }]);
  });
  it('columns back to the standard number is its own whole line', () => {
    expect(layoutChanges(FN, N(ex[0]!.doc)).find((l) => l.key.startsWith('summary.columns'))).toEqual({ key: 'summary.columnsDefault', vars: { where: W('home', 'main/dashboard') } });
  });
  it('the view a page opens on', () => {
    const d = JSON.parse(JSON.stringify(FULL)) as O;
    d.layout.pages.programs.view = 'apps';
    const lines = layoutChanges(N(d), FN);
    expect(lines).toEqual([{ key: 'summary.view', vars: { page: '#page.programs', value: '#view.programs.apps' } }]);
    expect(english(lines[0]!)).toBe('Programs opens on Apps');
  });
  it('the whole layout’s density is one line, not one per screen', () => {
    const d = JSON.parse(JSON.stringify(FULL)) as O;
    d.layout.density = 'compact';
    expect(layoutChanges(N(d), FN)).toEqual([{ key: 'summary.layoutDensity', vars: { value: '#density.compact' } }]);
  });
  it('a missing or malformed base never throws', () => {
    expect(layoutChanges(FN, null)).toEqual([]);
    expect(layoutChanges({ layout: { pages: { home: 'x' } } }, { layout: { pages: { home: { views: {} } } } })).toEqual([{ key: 'summary.pageOther', vars: { page: '#page.home' } }]);
  });
});

describe('names, never ids', () => {
  it('refOf: a known name in the person’s table, else the id’s last part (never the key); plain values as they are', () => {
    expect(refOf('#page.home', (k) => S[k])).toBe('AI & Bots');
    expect(refOf('#page.mailx', () => undefined)).toBe('mailx');
    expect(refOf('simple', () => 'X')).toBe('simple');
  });
  it('every page, screen, view and value the catalogue can produce has an English name', () => {
    const want: string[] = [];
    for (const [page, spec] of Object.entries(CURRENT.pages)) {
      want.push(nameKey.page(page));
      for (const [view, screens] of Object.entries(spec.views)) {
        want.push(nameKey.view(page, view));
        for (const [screen, s] of Object.entries(screens)) {
          want.push(nameKey.where(page, `${view}/${screen}`));
          if (s.template !== 'hand') for (const nest of Object.keys(s.nested)) want.push(nameKey.where(page, `${view}/${screen}/${nest}`));
        }
      }
    }
    for (const t of templatesUsed(CURRENT)) for (const v of ['default', ...TEMPLATES[t].variants]) want.push(nameKey.variant(v));
    for (const v of ['default', 'side', 'replace']) want.push(nameKey.detail(v));
    for (const v of ['default', 'normal', 'compact']) want.push(nameKey.density(v));
    for (const v of SHELL_IDS) want.push(nameKey.shell(v));
    const missing = [...new Set(want)].filter((k) => S[k] === undefined);
    expect(missing).toEqual([]);
  });
  it('no name key is stale (each names something the catalogue has)', () => {
    const pages = Object.keys(CURRENT.pages);
    for (const k of Object.keys(S).filter((x) => /^(page|where|view)\./.test(x))) expect(pages, k).toContain(k.split('.')[1]);
  });
});

describe('the card summary', () => {
  it('the first card compares with the start document (the Full Hub, until the shell hands over the drawn one)', () => {
    expect(startDocument().kind).toBe('full');
    expect(startDocument().normalized).toEqual(FN);
    const s = summarize(acc(ex[2]!.doc)).summary;
    const at = s.findIndex((l) => l.key === 'summary.against');
    expect(at).toBeGreaterThan(0);
    expect(s.slice(at + 1)).toEqual(layoutChanges(N(ex[2]!.doc), FN));
  });
  it('a later card compares with the last accepted one', () => {
    const s = summarize(acc(ex[1]!.doc), acc(ex[0]!.doc)).summary;
    const at = s.findIndex((l) => l.key === 'summary.againstLast');
    expect(at).toBeGreaterThan(0);
    expect(s.slice(at + 1)).toEqual(layoutChanges(N(ex[1]!.doc), N(ex[0]!.doc)));
    expect(s.some((l) => l.key === 'summary.against')).toBe(false);
  });
  it('no layout change: no comparison line', () => {
    expect(summarize(acc(FULL)).summary.map((l) => l.key)).not.toContain('summary.against');
  });
  it(`at most ${CHANGE_LINES_MAX} change lines, then "and N more"`, () => {
    const d = JSON.parse(JSON.stringify(FULL)) as O;
    for (const page of ['home', 'programs', 'computers']) {
      for (const screens of Object.values(d.layout.pages[page].views) as O[]) {
        for (const s of Object.values(screens) as O[]) if (typeof s === 'object') { s.density = 'compact'; for (const n of Object.values(s.nested ?? {}) as O[]) if (typeof n === 'object') n.density = 'compact'; }
      }
    }
    d.layout.pages.programs.view = 'apps';
    d.layout.pages.computers.view = 'servers';
    const all = layoutChanges(N(d), FN);
    expect(all.length).toBeGreaterThan(CHANGE_LINES_MAX);
    const s = summarize(acc(d)).summary;
    const at = s.findIndex((l) => l.key === 'summary.against');
    expect(s.slice(at + 1, at + 1 + CHANGE_LINES_MAX)).toEqual(all.slice(0, CHANGE_LINES_MAX));
    expect(s[s.length - 1]).toEqual({ key: 'summary.more', vars: { count: String(all.length - CHANGE_LINES_MAX) } });
  });
  it('Simple against the Full Hub: centred home, its left-out cards counted', () => {
    const s = summarize(acc(buildSimple())).summary;
    expect(s.find((l) => l.key === 'summary.variant')?.vars).toEqual({ where: W('home', 'main/dashboard'), value: '#variant.centered' });
    expect(s.some((l) => l.key === 'summary.left')).toBe(true);
  });
});

describe('every line has its English string, with the variables it fills', () => {
  it('each line of the examples and of Simple reads whole: no {{slot}} left, no "#" ref, no raw id', () => {
    const lines = [...ex.flatMap((e) => summarize(acc(e.doc)).summary), ...summarize(acc(buildSimple())).summary];
    for (const l of lines) {
      const text = english(l);
      expect(text, l.key).not.toMatch(/\{\{|#|undefined/);
      expect(text, l.key).not.toMatch(/main\/|\/main|dashboard/);
    }
  });
  it('plural lines have their _one and _other forms', () => {
    for (const k of ['summary.page', 'summary.columns', 'summary.moved', 'summary.added', 'summary.left', 'summary.resized', 'summary.more']) {
      expect([S[`${k}_one`] !== undefined, S[`${k}_other`] !== undefined], k).toEqual([true, true]);
      expect(S[k], k).toBeUndefined();
    }
  });
});
