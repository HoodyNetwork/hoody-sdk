// The layout guide (layoutGuide.ts) against the catalogue: every arrangeable page, view, screen and nest reaches it,
// every other page is named default-only, the meaning tables match the catalogue both ways, and it reaches the prompt.
import { describe, expect, it } from 'vitest';
import { CURRENT, TEMPLATES, type Catalogue, type TemplateId } from '../v3/catalogue';
import { renderContract } from './contractPrompt';
import { DETAIL_MEANINGS, FACT_MEANINGS, layoutGuide, templatesUsed, VARIANT_MEANINGS } from './layoutGuide';
import { designerContract } from './v3adapter';

const guide = layoutGuide(CURRENT);
const text = guide.join('\n');

describe('the layout guide covers the catalogue', () => {
  it('names every arrangeable page with its default view, and every other page as default-only', () => {
    const arrangeable = Object.keys(CURRENT.pages);
    expect(arrangeable.length).toBeGreaterThan(0);
    for (const p of arrangeable) expect(text).toContain(`  ${p} (opens on ${CURRENT.pages[p]!.defaultView}`);
    const fixedLine = guide.find((l) => l.startsWith('- Pages you can arrange:'))!;
    expect(fixedLine).toContain(`Pages you can arrange: ${arrangeable.join(', ')}.`);
    for (const p of CURRENT.pageIds.filter((x) => !arrangeable.includes(x))) expect(fixedLine).toMatch(new RegExp(`[:,] ${p}[,.]`));
  });

  it('has one line per screen of every view, with its template and every nest', () => {
    for (const [page, spec] of Object.entries(CURRENT.pages)) {
      for (const [view, screens] of Object.entries(spec.views)) {
        for (const [screen, s] of Object.entries(screens)) {
          const line = guide.find((l) => l.startsWith(`    ${view}/${screen}: `));
          expect(line, `${page} ${view}/${screen}`).toBeDefined();
          if (s.template === 'hand') { expect(line).toContain('hand-written, only "default"'); continue; }
          expect(line).toContain(`${s.template} template`);
          for (const [nest, n] of Object.entries(s.nested)) expect(line).toContain(`nested ${nest}: ${n.template === 'hand' ? 'hand-written' : `${n.template} template`}`);
        }
      }
    }
  });

  it('says the room the reader keeps for the page, in the reader\'s own numbers', () => {
    const line = guide.find((l) => l.startsWith('The page’s room'))!;
    for (const n of ['240px', '320 (phone)', '768 (tablet)', '1280 (desktop)', '1560 (wide)', '288px on a tablet', '360px on desktop', '560px']) expect(line).toContain(n);
  });

  it('says when each screen of a view with several is drawn', () => {
    for (const spec of Object.values(CURRENT.pages)) {
      for (const [view, rules] of Object.entries(spec.screens)) {
        for (const r of rules) {
          const line = guide.find((l) => l.startsWith(`    ${view}/${r.screen}: `))!;
          expect(line).toContain(r.when === null ? 'otherwise' : FACT_MEANINGS[r.when]!);
        }
      }
    }
  });

  it('describes every template a page uses: its slots, every variant, and detail / columns where they apply', () => {
    const used = templatesUsed(CURRENT);
    expect(used.length).toBeGreaterThan(0);
    for (const id of used) {
      const t = TEMPLATES[id];
      const line = guide.find((l) => l.startsWith(`  ${id}: slots `))!;
      expect(line, id).toContain(`slots ${t.slots.join(', ')}.`);
      for (const v of t.variants) expect(line).toContain(`${v} = ${VARIANT_MEANINGS[`${id}.${v}`]}`);
      expect(line.includes('. columns: ')).toBe(t.columns);
      expect(line.includes('. detail: ')).toBe(t.detail);
    }
  });
});

describe('the meaning tables match the catalogue both ways', () => {
  it('every variant of every template has a meaning, and no meaning names a variant that does not exist', () => {
    const real = Object.entries(TEMPLATES).flatMap(([id, t]) => t.variants.map((v) => `${id}.${v}`)).sort();
    expect(Object.keys(VARIANT_MEANINGS).sort()).toEqual(real);
  });
  it('every screen-rule fact has a meaning, and no meaning is stale', () => {
    const facts = [...new Set(Object.values(CURRENT.pages).flatMap((s) => Object.values(s.screens).flat().map((r) => r.when).filter((w): w is string => w !== null)))].sort();
    expect(Object.keys(FACT_MEANINGS).sort()).toEqual(facts);
  });
  it('the detail meanings are the detail values the contract offers (besides "default")', () => {
    const r = renderContract(designerContract());
    for (const k of Object.keys(DETAIL_MEANINGS)) expect(r).toMatch(new RegExp(`detail: one of "default", (?:"[a-z]+", )*"${k}"`));
  });
  it('no text is empty', () => {
    for (const m of [...Object.values(VARIANT_MEANINGS), ...Object.values(DETAIL_MEANINGS), ...Object.values(FACT_MEANINGS)]) expect(m.trim().length).toBeGreaterThan(3);
  });
});

describe('a catalogue change reaches the guide with no designer change', () => {
  it('a page made arrangeable (a new PageSpec) gets its lines; a template it uses gets described', () => {
    const cat: Catalogue = {
      ...CURRENT,
      pages: { ...CURRENT.pages, board: { defaultView: 'main', views: { main: { main: { template: 'canvas' as TemplateId, nested: {} } } }, route: null, screens: {} } },
    };
    const g = layoutGuide(cat);
    expect(g).toContain('  board (opens on main):');
    expect(g).toContain('    main/main: canvas template');
    expect(g.some((l) => l.startsWith('  canvas: slots tiles. variant: one = '))).toBe(true);
    const line = g.find((l) => l.startsWith('- Pages you can arrange:'))!;
    expect(line).toContain('Pages you can arrange: home, programs, computers, board.');
    expect(line.slice(line.indexOf('around it: '))).not.toMatch(/\bboard\b/);
  });
  it('is deterministic', () => {
    expect(layoutGuide(CURRENT)).toEqual(guide);
  });
});

describe('the guide reaches the prompt', () => {
  it('every guide line is in the rendered contract, after the blocks', () => {
    const r = renderContract(designerContract());
    const at = r.indexOf(guide[0]!);
    expect(at).toBeGreaterThan(r.indexOf('blocks ('));
    for (const l of guide) expect(r).toContain(l);
  });
});
