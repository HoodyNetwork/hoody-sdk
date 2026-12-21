// One tab of a strip, as drawn: " Label badge " and one cell that parts it from the next tab. The open tab is bold ink
// over the heavy run of the strip's rule (TabRule); the others are muted. A tab takes the same cells open or not
// (tabFaceCells), so picking a tab moves nothing on the row. The label stands on the focus plate while the keys are on it.
import { createElement, Fragment, type ReactElement } from 'react';
import { focusInk } from './FocusInk';
import { cellWidth } from './TableCells';
import { Text } from './Text';
import { TAB_FRAME_CELLS } from './look';
import { TONE_MARK } from './tokens';

export interface TabFaceProps {
  label: string;
  /** Words after the label, muted ("3 tasks"). */
  badge?: string | null;
  /** A badge that is not words: one muted dot after the label. */
  dot?: boolean;
  /** The open tab of its strip. */
  open: boolean;
  /** The keys are on this tab. */
  focused: boolean;
  /** A tab that cannot be opened. */
  off?: boolean;
  /** Something on this tab needs a look (the web's TabItem.warn): the warn mark after the label, in the warn tone. */
  warn?: boolean;
}

/** Cells one tab takes on its strip, open or not. */
export const tabFaceCells = (label: string, badge?: string | null, dot?: boolean, warn?: boolean): number =>
  TAB_FRAME_CELLS + cellWidth(label) + (warn ? 1 + cellWidth(TONE_MARK.warn) : 0) + (badge !== undefined && badge !== null && badge !== '' ? cellWidth(badge) + 1 : dot ? 2 : 0);

/** Draws the visible label of a terminal tab. */
export function TabFace({ label, badge, dot, open, focused, off, warn }: TabFaceProps): ReactElement {
  const after = badge !== undefined && badge !== null && badge !== '' ? ` ${badge}` : dot ? ' •' : '';
  return createElement(Fragment, null,
    createElement(Text, { key: 'w', colour: off ? 'faint' : open ? 'ink' : 'muted', bold: open, dim: off, shrink: 0, ...focusInk(focused) },
      ` ${label}`,
      warn ? createElement(Text, { colour: 'warn' }, ` ${TONE_MARK.warn}`) : null,
      after !== '' ? createElement(Text, { colour: 'muted' }, after) : null,
      ' '),
    createElement(Text, { key: 'g', shrink: 0 }, ' '));
}
