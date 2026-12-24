// useThemeArrangement: a page's arrangement under a theme, or nothing when the page draws FULL's own.
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { blockIds, CURRENT } from '../../theme/v3/catalogue';
import { buildFull } from '../../theme/v3/documents';
import { normalize, resolve } from '../../theme/v3/read';
import type { Json } from '../../theme/v3/walk';
import { FULL_LAYOUT, ThemeLayoutContext, useThemeArrangement, type ThemeLayout } from './ThemeLayout';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SERVED = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
const layoutOf = (doc: Json, preview = false): ThemeLayout => {
  const r = resolve(normalize(doc, 2), normalize(buildFull(), 2), SERVED, CURRENT, 'desktop', {});
  return { pages: r.pages, asFull: r.asFull, density: r.density, preview };
};
const hook = (layout: ThemeLayout | null, page = 'home') =>
  renderHook(() => useThemeArrangement(page), {
    wrapper: ({ children }: { children: ReactNode }) => (layout ? <ThemeLayoutContext.Provider value={layout}>{children}</ThemeLayoutContext.Provider> : <>{children}</>),
  }).result.current;

describe('useThemeArrangement', () => {
  it('nothing without a provider, under the default layout, and under FULL resolved', () => {
    expect(hook(null)).toBeUndefined();
    expect(hook(FULL_LAYOUT)).toBeUndefined();
    expect(hook(layoutOf(buildFull()))).toBeUndefined();
    expect(hook(layoutOf(buildFull(), true))).toBeUndefined();
  });
  it("a theme that changes Home hands Home its arrangement (and the preview flag), and other pages nothing", () => {
    const d = JSON.parse(JSON.stringify(buildFull())) as O;
    d.layout.pages.home.views.main.dashboard.slots.cards.reverse();
    const l = layoutOf(d, true);
    const got = hook(l);
    expect(got).toEqual({ arrangement: l.pages!.home, preview: true });
    expect(hook(l, 'computers')).toBeUndefined();
  });
  it('a layout that says nothing of which pages are FULL\'s hands every arranged page its arrangement', () => {
    const l = layoutOf(buildFull());
    expect(hook({ ...l, asFull: undefined })).toEqual({ arrangement: l.pages!.home, preview: false });
  });
});
