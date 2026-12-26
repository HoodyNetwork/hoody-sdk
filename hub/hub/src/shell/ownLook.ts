// The drawn theme's own look on the whole Hub (a theme that replaces Home, and any preview): its sheet
// (kit/theme/look/sheet.ts) loads on first use and is drawn before the next paint once it is there. A theme that keeps
// the account's look, the default Hub, Simple and every build with the designer's flag off load nothing and keep the
// person's Style.
import { useLayoutEffect } from 'react';
import type * as SheetModule from '@kit/theme/look/sheet';
import type { Json } from '@kit/theme/v3/walk';
import { setOwnLook } from './prefs';

type Sheet = typeof SheetModule;
let sheet: Sheet | null = null;

/** Draws `look` while the caller is mounted; null draws nothing. */
export function useOwnLook(look: Json | null): void {
  useLayoutEffect(() => {
    if (!__HUB_DESIGNER__ || look === null) return;
    let gone = false;
    let drop: (() => void) | null = null;
    const draw = (m: Sheet) => {
      drop = m.drawHubLook(look, setOwnLook);
    };
    if (sheet) draw(sheet);
    else
      import('@kit/theme/look/sheet').then(
        (m) => {
          sheet = m;
          if (!gone) draw(m);
        },
        () => {}, // not loaded: the person's Style stays
      );
    return () => {
      gone = true;
      drop?.();
    };
  }, [look]);
}
