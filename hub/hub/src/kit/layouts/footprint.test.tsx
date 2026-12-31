// Vitest: card footprints. The span table clamps to every tier's tracks; the CSS rules say the same spans and
// body heights as footprint.ts; a Widget with no footprint carries no data-footprint at all (the default Hub is drawn as
// before), and one under WidgetFootprint (or with the prop) carries it, the prop winning.
import fs from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CARD_FOOTPRINTS, FOOTPRINT_BODY, FOOTPRINT_SPAN, FOOTPRINT_XS_MAX, WidgetFootprint, compactFootprint, dashTracks, footprintSpan, useCardFootprint, type CardFootprint } from './footprint';
import { Widget } from './Layouts';

const CSS = fs.readFileSync(path.join(__dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('footprintSpan', () => {
  // Tracks per tier: 4 (≥ 1560), 3 (1180–1559), 2 (600–1179), 1 (< 600).
  const expected: Record<number, Record<CardFootprint, number>> = {
    4: { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 4 },
    3: { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 3 },
    2: { xs: 1, s: 1, m: 2, l: 2, xl: 2, full: 2 },
    1: { xs: 1, s: 1, m: 1, l: 1, xl: 1, full: 1 },
  };
  it.each([4, 3, 2, 1])('never spans more than the %i tracks there are', (tracks) => {
    for (const fp of CARD_FOOTPRINTS) {
      expect(footprintSpan(fp, tracks), fp).toBe(expected[tracks]![fp]);
      expect(footprintSpan(fp, tracks)).toBeLessThanOrEqual(tracks);
    }
  });
  it('maps content widths to the dashboard tracks at the CSS lines', () => {
    expect([1600, 1560, 1559, 1180, 1179, 600, 599, 320].map(dashTracks)).toEqual([4, 4, 3, 3, 2, 2, 1, 1]);
  });
  it('the table: xs and s one track, m two, l and xl three, full the row', () => {
    expect(FOOTPRINT_SPAN).toEqual({ xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 'row' });
  });
});

/** Declarations of the first rule whose selector list contains `sel` exactly (at-rules looked into). */
function decl(sel: string, prop: string, within?: string): string | undefined {
  const scope = within ? CSS.slice(CSS.indexOf(within)) : CSS;
  for (const m of scope.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    // Split the selector list on commas outside parentheses (`:not(.a, .b)` stays whole).
    const sels: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of m[1]!) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        sels.push(cur);
        cur = '';
      } else cur += ch;
    }
    sels.push(cur);
    for (let i = 0; i < sels.length; i++) sels[i] = sels[i]!.trim().replace(/\s+/g, ' ');
    if (!sels.includes(sel)) continue;
    const d = m[2]!.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`));
    if (d) return d[1]!.trim();
  }
  return undefined;
}

describe('the CSS says what footprint.ts says', () => {
  it('spans at the widest grid', () => {
    expect(decl('.widget[data-footprint=xs]', 'grid-column')).toBe('span 1');
    expect(decl('.widget[data-footprint=s]', 'grid-column')).toBe('span 1');
    expect(decl('.widget[data-footprint=m]', 'grid-column')).toBe('span 2');
    expect(decl('.widget[data-footprint=l]', 'grid-column')).toBe('span 3');
    expect(decl('.widget[data-footprint=xl]', 'grid-column')).toBe('span 3');
    expect(decl('.widget[data-footprint=full]', 'grid-column')).toBe('1 / -1');
  });
  it('clamps: two tracks take l and xl across both; one track takes every footprint across the row', () => {
    const two = '@container content (width < 1180px) {\n  .widget[data-footprint';
    const one = '@container content (width < 600px) {\n  .widget[data-footprint]';
    expect(CSS.indexOf(two)).toBeGreaterThan(0);
    expect(CSS.indexOf(one)).toBeGreaterThan(CSS.indexOf(two));
    expect(decl('.widget[data-footprint=l]', 'grid-column', two)).toBe('span 2');
    expect(decl('.widget[data-footprint]', 'grid-column', one)).toBe('1 / -1');
  });
  it('on a phone every footprint, including xs, shows the whole body without scrolling', () => {
    const one = '@container content (width < 600px) {\n  .widget[data-footprint]';
    const body = '.widget[data-footprint] > .widgetBody:not(.levelRows, .levelFill)';
    expect(decl(body, 'block-size', one)).toBe('auto');
    expect(decl(body, 'max-block-size', one)).toBe('none');
    expect(decl(body, 'overflow', one)).toBe('visible');
    expect(decl(body, 'scrollbar-gutter', one)).toBe('auto');
  });
  it('body heights: s 240, m 320, l (and xl, full) 360', () => {
    expect(FOOTPRINT_BODY).toEqual({ xs: 'fit', s: 240, m: 320, l: 360, xl: 360, full: 360 });
    for (const fp of CARD_FOOTPRINTS) {
      const want = FOOTPRINT_BODY[fp];
      if (want === 'fit') continue;
      const own = decl(`.widget[data-footprint=${fp}]`, '--fp-body') ?? decl('.widget[data-footprint]', '--fp-body');
      expect(own, fp).toBe(`${want}px`);
    }
    expect(decl('.widget[data-footprint=xs] > .widgetBody:not(.levelRows, .levelFill)', 'max-height')).toBe(`${FOOTPRINT_XS_MAX}px`);
    // A level body (Realms, Shortcuts) keeps its own height: the fixed body rule leaves it out.
    expect(decl('.widget[data-footprint] > .widgetBody:not(.levelRows, .levelFill)', 'height')).toBe('var(--fp-body)');
  });
  it('a footprinted card is never stretched by its row (a level card beside it, or a taller card)', () => {
    expect(decl('.widget[data-footprint]', 'align-self')).toBe('start');
  });
});

describe('compactFootprint (the compact switch)', () => {
  it('no footprint: never compact (the default Hub draws every card as before)', () => {
    expect(compactFootprint(undefined)).toBe(false);
    expect(compactFootprint(undefined, 's')).toBe(false);
  });
  it('xs only by default; up to s for a card that asks (Your computer)', () => {
    expect(CARD_FOOTPRINTS.filter((fp) => compactFootprint(fp))).toEqual(['xs']);
    expect(CARD_FOOTPRINTS.filter((fp) => compactFootprint(fp, 's'))).toEqual(['xs', 's']);
  });
});

describe('Widget', () => {
  it('without a footprint carries no data-footprint (the default Hub is unchanged)', () => {
    const { container } = render(<Widget size="s" title="A">x</Widget>);
    expect(container.querySelector('section')!.hasAttribute('data-footprint')).toBe(false);
  });
  it('takes the footprint from WidgetFootprint, and its own prop wins', () => {
    const { container } = render(
      <WidgetFootprint.Provider value="l">
        <Widget size="s" title="A">x</Widget>
        <Widget size="s" title="B" footprint="xs">y</Widget>
      </WidgetFootprint.Provider>,
    );
    const [a, b] = container.querySelectorAll('section');
    expect(a!.getAttribute('data-footprint')).toBe('l');
    expect(b!.getAttribute('data-footprint')).toBe('xs');
  });
  it('its contents read the footprint it is drawn at: the prop over the one above, none when it has none', () => {
    function Reads({ id }: { id: string }) {
      return <i data-reads={id}>{useCardFootprint() ?? 'none'}</i>;
    }
    const { container } = render(
      <>
        <WidgetFootprint.Provider value="l">
          <Widget size="s" title="A"><Reads id="a" /></Widget>
          <Widget size="s" title="B" footprint="xs"><Reads id="b" /></Widget>
        </WidgetFootprint.Provider>
        <Widget size="s" title="C"><Reads id="c" /></Widget>
      </>,
    );
    const read = (id: string) => container.querySelector(`[data-reads="${id}"]`)!.textContent;
    expect([read('a'), read('b'), read('c')]).toEqual(['l', 'xs', 'none']);
  });
});
