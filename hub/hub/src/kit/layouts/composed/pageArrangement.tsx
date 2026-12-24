// A page's arrangement for the annotation form (kit/layouts/annotate.ts): the page keeps its literal JSX, reads its
// screens' arrangements here and hands them to the templates (`arrangement`, `blocks`, DetailTab `block`) or gates a
// literal on `placed`. Without a theme every screen is FULL's, so the page draws what it drew before.
import { useMemo, type ReactNode } from 'react';
import type { PageSpec } from '../../theme/v3/catalogue';
import type { Json } from '../../theme/v3/walk';
import { nestArrangement, pageSpec, screenArrangement, themeView, type TemplateArr } from './arrangement';
import { ThemeLayoutContext, useThemeLayout } from './ThemeLayout';

type O = Record<string, Json>;

/** One screen's arrangement with its nests resolved: a nest is FULL's where the theme left it "default", null where
 *  it is hand-written (the page draws it as today). */
export type ScreenArr = Omit<TemplateArr, 'nested'> & { nested: Readonly<Record<string, TemplateArr | null>> };

export interface PageArrangement {
  /** The theme's default view (the page's own without a theme). */
  view: string;
  /** The arrangement of one screen; null for a hand-written or unknown screen. */
  screen: (view: string, screen: string) => ScreenArr | null;
  spec: PageSpec | undefined;
}

/** Tests only (renderPage takes no wrapper): the pages drawn where no theme layout gives any. A test sets it before
 *  its render and clears it after; null (the default) is FULL. */
let testPages: O | null = null;
export const arrangementTestSeam = {
  set(pages: Readonly<Record<string, unknown>> | null): void {
    testPages = pages as O | null;
  },
};

/** The arrangements a page reads under the theme in force (FULL's without one). */
export function usePageArrangement(page: string): PageArrangement {
  const pages = (useThemeLayout().pages as O | null) ?? testPages;
  return useMemo(() => {
    const screen = (view: string, sc: string): ScreenArr | null => {
      const arr = screenArrangement(pages, page, view, sc);
      if (!arr) return null;
      const full = screenArrangement(null, page, view, sc);
      const nested = Object.fromEntries(Object.keys({ ...(full?.nested ?? {}), ...arr.nested }).map((n) => [n, nestArrangement(arr, full, n)]));
      return { ...arr, nested };
    };
    return { view: themeView(pages, page), screen, spec: pageSpec(page) };
  }, [pages, page]);
}

/** A theme's page arrangements for what is below (tests; the shell provides the resolved theme itself). */
export function ArrangementProvider({ pages, children }: { pages: Readonly<Record<string, unknown>>; children?: ReactNode }) {
  const outer = useThemeLayout();
  const value = useMemo(() => ({ ...outer, pages: pages as Readonly<Record<string, Json>>, asFull: undefined }), [outer, pages]);
  return <ThemeLayoutContext.Provider value={value}>{children}</ThemeLayoutContext.Provider>;
}
