// The worked layout examples (layoutExamples.ts): each one passes the designer's whole gate (the real v3 reader in
// proposal mode, then the word rule), does what its wish says, keeps the look and menu, changes one page only, and is
// written into the prompt as the exact text tested here.
import { describe, expect, it } from 'vitest';
import { buildFull } from '../v3/documents';
import { byteLength, renderContract } from './contractPrompt';
import { layoutExamples } from './layoutExamples';
import { dashboardExamples } from '../v3/examples';
import { designerContract, promptExamples, read } from './v3adapter';
import { readGate } from './wiring.live';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FULL = buildFull() as O;
const ex = layoutExamples();
const docOf = (i: number) => ex[i]!.doc as O;
const changedPages = (d: O) => Object.entries(d.layout.pages).filter(([, v]) => v !== 'default').map(([k]) => k);

describe('every example passes the gate the model’s reply goes through', () => {
  it.each(ex.map((e, i) => [e.wish, i] as const))('%s', (_t, i) => {
    const text = JSON.stringify(docOf(i));
    const r = read(text);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(readGate(text).ok).toBe(true);
  });
});

describe('each example is a layout-only wish: the account’s look and menu, the default shell, one page changed', () => {
  it.each(ex.map((e, i) => [e.wish, i] as const))('%s', (_t, i) => {
    const d = docOf(i);
    expect(d.look).toBe('account');
    expect(d.nav).toBe('account');
    expect([d.layout.shell, d.layout.tokens, d.layout.density]).toEqual(['default', 'default', 'default']);
    expect(changedPages(d)).toHaveLength(1);
    expect(Object.keys(d.layout.pages)).toEqual(Object.keys(FULL.layout.pages));
  });
});

describe('each example does what its wish says', () => {
  it('Home: grid, two columns, the cards in reverse order, the first one full width; setup left as it is', () => {
    const d = docOf(0);
    expect(changedPages(d)).toEqual(['home']);
    const dash = d.layout.pages.home.views.main.dashboard;
    const fullCards = FULL.layout.pages.home.views.main.dashboard.slots.cards.map((e: O) => e.block);
    expect([dash.variant, dash.columns]).toEqual(['grid', 2]);
    expect(dash.slots.cards.map((e: O) => e.block)).toEqual([...fullCards].reverse());
    expect(dash.slots.cards[0].size).toBe('full');
    expect(dash.slots.cards.slice(1).every((e: O) => e.size === 'default')).toBe(true);
    expect(d.layout.pages.home.views.main.setup).toBe('default');
  });
  it('Programs: fill, the open program replaces the list, its wait and problem lines moved out of the body', () => {
    const d = docOf(1);
    expect(changedPages(d)).toEqual(['programs']);
    const running = d.layout.pages.programs.views.running.main;
    expect([running.variant, running.detail]).toEqual(['fill', 'replace']);
    const det = running.nested.detail;
    expect(det.slots.notice.map((e: O) => e.block)).toEqual(['programs.program-wait']);
    expect(det.slots.banner.map((e: O) => e.block)).toEqual(['programs.program-problem']);
    expect(det.slots.main.map((e: O) => e.block)).not.toContain('programs.program-wait');
    expect(det.slots.main.map((e: O) => e.block)).not.toContain('programs.program-problem');
  });
  it('Computers: only the table screen, compact', () => {
    const d = docOf(2);
    expect(changedPages(d)).toEqual(['computers']);
    const views = d.layout.pages.computers.views;
    expect(views.computers.table.density).toBe('compact');
    expect(views.computers.item).toBe('default');
  });
});

describe('the examples in the prompt', () => {
  it('a dashboard and a layout: each wish and its exact compact text are in the rendered contract, after the guide', () => {
    const r = renderContract(designerContract());
    const guideAt = r.indexOf('Tiles (for a dashboard');
    expect(guideAt).toBeGreaterThan(r.indexOf('Layout guide'));
    const shown = promptExamples();
    expect(shown.map((e) => e.wish)).toEqual([dashboardExamples()[0]!.wish, ex[1]!.wish]);
    for (const e of shown) {
      expect(readGate(JSON.stringify(e.doc)).ok, e.wish).toBe(true);
      const at = r.indexOf(`- ${e.wish}:\n${JSON.stringify(e.doc)}\n`);
      expect(at, e.wish).toBeGreaterThan(guideAt);
    }
  });
  it('the three together stay small (under 7 KB), so the prompt keeps its room', () => {
    expect(ex.reduce((n, e) => n + byteLength(JSON.stringify(e.doc)), 0)).toBeLessThan(7000);
  });
  it('are built fresh each time (a caller cannot change the next prompt’s examples)', () => {
    (layoutExamples()[0]!.doc as O).name = 'changed';
    expect((layoutExamples()[0]!.doc as O).name).not.toBe('changed');
  });
});
