// The active theme's Home arrangement: the kit's useThemeArrangement('home') (the resolved `pages.home`, undefined when
// Home draws FULL's own: no theme, the default theme, a theme that leaves Home as it is), with whether it is a designer
// preview (nothing the page stores may change under a preview). A fixture build may give one instead from `?fxhome=`
// (the resolved page arrangement as JSON: render passes and e2e).
import { hostEnv } from '@core';
import { useThemeArrangement } from '@kit';
import { useMemo } from 'react';
import { homeArrangementOf, type HomeArrangement } from './arrangement';

export interface HomeTheme {
  arrangement: HomeArrangement;
  /** The resolved page arrangement as given (Home hands its screens back to the kit, its own choices applied). */
  raw: Readonly<Record<string, unknown>>;
  /** A designer preview: the arrangement is drawn, and Customize changes nothing. */
  preview: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function themeOf(raw: unknown, preview: boolean): HomeTheme | undefined {
  const arrangement = homeArrangementOf(raw);
  return arrangement && isObj(raw) ? { arrangement, raw, preview } : undefined;
}

/** A fixture build's `?fxhome=`: the resolved Home page arrangement (`{"views":{"main":{"dashboard":{"slots":…}}}}`),
 *  plus `&fxpreview=1` for a preview. Anything unreadable: no theme. */
export function parseArrangementParam(v: string | null, preview: string | null): HomeTheme | undefined {
  if (!v || v.length > 16_384) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(v);
  } catch {
    return undefined;
  }
  return themeOf(raw, preview === '1');
}

export function useHomeArrangement(): HomeTheme | undefined {
  const fromKit = useThemeArrangement('home');
  return useMemo(() => {
    if (__HUB_FIXTURES__) {
      // The host's address, never window.location: a terminal Hub has none.
      const q = new URLSearchParams(hostEnv().pageAddress?.search ?? '');
      const fx = parseArrangementParam(q.get('fxhome'), q.get('fxpreview'));
      if (fx) return fx;
    }
    return fromKit ? themeOf(fromKit.arrangement, fromKit.preview) : undefined;
  }, [fromKit]);
}
