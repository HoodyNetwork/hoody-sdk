// One layout for every state a surface can be in instead of its content: empty, nothing matches, failed, unreachable,
// not yours, loading. Wherever it stands (a page, a card, a table, a drawer) it reads the same:
//
//    ✗ Programs could not be read                 the tone's mark, then the title in bold ink
//      The computer did not answer.               the body, two cells in, at most MEASURE cells wide (look.ts)
//      [Try again]   [Details]                    the actions on their own line, at the body's edge
//
// Left-aligned at the text edge of what it stands in: never centred, never framed (a frame inside a card or a drawer
// is a second box around the same words). `size: 'line'` is the one-line form for a row of a card or a table:
// "✗ Title · [Try again]". The mark says the tone without colour, so it reads in mono.
import { createElement, type ReactElement, type ReactNode } from 'react';
import { Box } from './Box';
import { Text } from './Text';
import { MEASURE } from './look';
import type { Sem } from './semantics';
import { TONE_COLOUR, TONE_MARK, type Colour } from './tokens';

export type StateTone = 'empty' | 'error' | 'warn' | 'loading' | 'info' | 'ok';

const MARK: Readonly<Record<StateTone, string>> = { empty: TONE_MARK.neutral, error: TONE_MARK.danger, warn: TONE_MARK.warn, loading: '◷', info: TONE_MARK.info, ok: TONE_MARK.ok };
const INK: Readonly<Record<StateTone, Colour>> = { empty: TONE_COLOUR.neutral, error: TONE_COLOUR.danger, warn: TONE_COLOUR.warn, loading: 'muted', info: TONE_COLOUR.info, ok: TONE_COLOUR.ok };

/** The mark of a state's tone ("·", "✗", "!", "◷", "i", "✓"). */
export const stateMark = (tone: StateTone): string => MARK[tone];
/** The colour of that mark. */
export const stateColour = (tone: StateTone): Colour => INK[tone];

/** Cells the body and the actions sit in from the block's edge (under the title's first letter). */
export const STATE_INSET = 2;

export interface StateBlockProps {
  tone: StateTone;
  title: ReactNode;
  /** Already drawn (Text or boxes): the sentences under the title. */
  body?: ReactNode;
  /** The buttons, on their own line (block) or after a "·" (line). */
  actions?: ReactNode;
  /** More under the actions, at the same edge (an error's details, a hint). */
  after?: ReactNode;
  size?: 'block' | 'line';
  /** The surface has rows to spare (the caller knows): one blank row above the block, and one between its words and
   *  its actions, so a button is not glued under the sentence. */
  air?: boolean;
  /** The title's colour in the line form (default muted: a line is secondary to what is around it). */
  lineInk?: Colour;
  sem?: Sem;
}

const shown = (n: ReactNode): boolean => n !== undefined && n !== null && n !== false && n !== '';

/** Renders a state message and its available actions. */
export function StateBlock({ tone, title, body, actions, after, size = 'block', air, lineInk = 'muted', sem }: StateBlockProps): ReactElement {
  const mark = createElement(Text, { key: 'm', colour: INK[tone], bold: true, shrink: 0 }, MARK[tone]);
  if (size === 'line') {
    // One row that never wraps as a row: the words wrap inside their own column, and the actions stay together on the
    // first line (a wrapping row put an action after the sentence's last line, or alone on a row of its own).
    return createElement(Box, { dir: 'row', gap: 1, shrink: 0, maxWidth: '100%', ...(sem ? { sem } : {}) },
      mark,
      createElement(Box, { key: 't', dir: 'column', shrink: 1, minWidth: 0 }, typeof title === 'string' || typeof title === 'number' ? createElement(Text, { colour: lineInk }, title) : title),
      shown(actions) ? createElement(Box, { key: 'a', dir: 'row', gap: 1, shrink: 0 }, createElement(Text, { key: 'd', colour: 'faint' }, '·'), actions) : null);
  }
  // Each row is held to the block's width (maxWidth 100%): where the block's width comes from its content (a dialog body
  // laid as a row), the title and the body were measured at the whole box and ran the mark's and the inset's cells past it.
  return createElement(Box, { dir: 'column', shrink: 0, maxWidth: MEASURE + STATE_INSET, alignSelf: 'start', ...(air ? { pad: { top: 1 } } : {}), ...(sem ? { sem } : {}) },
    createElement(Box, { key: 'h', dir: 'row', gap: 1, shrink: 0, maxWidth: '100%' },
      mark,
      createElement(Box, { key: 't', dir: 'column', shrink: 1, minWidth: 0 }, typeof title === 'string' || typeof title === 'number' ? createElement(Text, { bold: true, colour: 'ink' }, title) : title)),
    shown(body) ? createElement(Box, { key: 'b', dir: 'column', shrink: 0, pad: { left: STATE_INSET }, maxWidth: '100%' }, body) : null,
    shown(actions) ? createElement(Box, { key: 'a', dir: 'row', gap: 2, wrap: true, shrink: 0, pad: { left: STATE_INSET, ...(air ? { top: 1 } : {}) }, maxWidth: '100%' }, actions) : null,
    shown(after) ? createElement(Box, { key: 'f', dir: 'column', shrink: 0, pad: { left: STATE_INSET }, maxWidth: '100%' }, after) : null);
}
