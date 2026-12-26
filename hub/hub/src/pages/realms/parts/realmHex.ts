// The drawn colour of a realm on the web, for the picker (ColourPicker.tsx) and the summary (ColourName.tsx).
import { hostEnv, type RealmColor } from '@core';

/** The swatch colour: the drawn theme's own --hx-r-<colour> token (realm pink differs between the themes). The terminal
 *  twins (ColourPicker.term.tsx, ColourName.term.tsx) draw the shell's realm hex instead. */
export function hexOf(c: RealmColor): string | null {
  const drawn = hostEnv().browserPage === true ? getComputedStyle(document.documentElement).getPropertyValue(`--hx-r-${c}`) : '';
  return drawn.trim() || null;
}
