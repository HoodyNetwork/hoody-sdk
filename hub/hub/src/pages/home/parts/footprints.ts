// Card footprints on Home. A theme's resolved Home arrangement names a size class per card; Home hands it to the card's
// Widget through the kit WidgetFootprint context. Until the arrangement exists (fed by the v3 resolve), no card has
// one, so Home draws exactly as before: the default Hub is unchanged.
//
// A footprint is kept as the theme asked: the card's size class, body height and compact form never change, and the
// cards stay in the person's order (the order Customize shows). A row a card leaves part-empty is closed by the kit's
// row fill (DashboardPage useFillRows), which widens only the last card's grid span to the row's end.
import { useMemo } from 'react';
import { hostEnv } from '@core';
import { CARD_FOOTPRINTS, type CardFootprint } from '@kit';

/** Card key (`<pageId>:<widgetId>`) → its footprint, or undefined when the theme sizes nothing (the default Hub). */
export type HomeFootprints = ((key: string) => CardFootprint | undefined) | undefined;

const isFootprint = (v: string): v is CardFootprint => (CARD_FOOTPRINTS as readonly string[]).includes(v);

/** A fixture build's `?fxfp=`: one size class for every card (`fxfp=m`), or one per card key
 *  (`fxfp=computers:your-computer=xs,home:realms=s`). Anything unreadable: no footprints. */
export function parseFootprintParam(v: string | null): HomeFootprints {
  if (!v) return undefined;
  if (isFootprint(v)) return () => v;
  const byKey = new Map<string, CardFootprint>();
  for (const part of v.split(',')) {
    const at = part.lastIndexOf('=');
    const fp = part.slice(at + 1);
    if (at <= 0 || !isFootprint(fp)) return undefined;
    byKey.set(part.slice(0, at), fp);
  }
  return byKey.size ? (key) => byKey.get(key) : undefined;
}

/** The footprints of the active theme's Home arrangement. None yet: the resolved arrangement connects here. A fixture
 *  build alone reads `?fxfp=` (render passes, e2e); the ship build has no such seam, so it never sizes a card. The query
 *  is the host's page address, never window.location: a terminal Hub has none, so it gets no footprints. */
export function useHomeFootprints(): HomeFootprints {
  return useMemo(() => (__HUB_FIXTURES__ ? parseFootprintParam(new URLSearchParams(hostEnv().pageAddress?.search ?? '').get('fxfp')) : undefined), []);
}

/** The footprint of each card the theme sized, by card key, exactly as asked. `fixed` items (the install offer: not a
 *  Widget) are never sized. The cards themselves are not reordered or resized here. */
export function cardFootprints<T>(
  items: readonly T[],
  keyOf: (t: T) => string,
  footprints: NonNullable<HomeFootprints>,
  fixed: (t: T) => boolean = () => false,
): ReadonlyMap<string, CardFootprint> {
  const out = new Map<string, CardFootprint>();
  for (const t of items) {
    if (fixed(t)) continue;
    const fp = footprints(keyOf(t));
    if (fp) out.set(keyOf(t), fp);
  }
  return out;
}
