// The end glyph of a chip button, one rule for every place that draws or reasons about it (Button, and the floating
// action button deciding whether its glyph alone can stand for the action).
import { PX_FROM_ICON, type IconName, type PxIconName } from '../icons';

/**
 * The chip's own glyph, else the plus for a button that asks for it (`icon="plus"`: it makes or adds something), else the
 * end icon's pixel twin, else the arrow. It never sees the label: a word decides nothing, so a button has the same glyph
 * in every language (chipGlyph.test.ts).
 */
export function chipGlyph(chipIcon: PxIconName | undefined, icon: IconName | undefined, iconEnd: IconName | undefined): PxIconName {
  if (chipIcon) return chipIcon;
  if (icon === 'plus') return 'plus';
  if (!iconEnd) return 'arrow';
  // An end icon without a pixel twin falls back to the arrow; Button.glyph.css.test.ts fails on any such name in the Hub.
  return PX_FROM_ICON[iconEnd] ?? 'arrow';
}
