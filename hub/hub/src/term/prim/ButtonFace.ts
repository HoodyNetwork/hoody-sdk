// A button's cells, drawn in one place so every button of the Hub reads the same (look.ts):
//   [Label]     a button: the brackets muted, the label in ink (in the danger colour for a danger button);
//    Label      the one primary action of a surface: bold on the accent fill, a cell of pad each side, no brackets
//               (the filled danger: on the danger fill). In mono the fill is reverse video, still bold;
//   [… Label]   busy; [✓ Label] pressed; [c Label] with the key that presses it from anywhere on its surface;
//   Label ▾     PickerFace: a trigger that opens a list to pick from (a filter, a view menu, a switcher).
// A focused face stands on the focus plate (focusInk: bold and underlined in mono); an unfilled face under the pointer
// stands on the hover ground. Off (disabled) is faint and dim, brackets kept. The caller owns the press, the focus and
// the semantics (a Pressable or SoftPress around the face); these functions only draw.
import { createElement, type ReactElement, type ReactNode } from 'react';
import { focusInk } from './FocusInk';
import { cellWidth } from './TableCells';
import { Text } from './Text';
import { GLYPH } from './look';
import { colourTier, type Colour } from './tokens';

export type ButtonKind = 'primary' | 'secondary' | 'danger' | 'dangerSolid';

export interface ButtonFaceProps {
  label: ReactNode;
  kind?: ButtonKind;
  /** A glyph before the words / after them. */
  icon?: string;
  iconEnd?: string;
  /** The key that presses it ("c"), drawn muted before the label. Only for a key that works from anywhere on the
   *  button's surface. */
  keyHint?: string;
  /** A shortcut drawn after the label ("Ctrl+S"): muted beside it, the fill's own ink on a fill. */
  shortcut?: string;
  busy?: boolean;
  /** Pressed (a toggle that is on, an action that was taken). */
  done?: boolean;
  off?: boolean;
  focused: boolean;
  /** The pointer is on it and a press would act. */
  hovered?: boolean;
  /** Never the fill, whatever the kind (a button inside a strip of equal buttons). */
  flat?: boolean;
  /** Wrap the words over several lines instead of one line cut with "…". */
  wrap?: boolean;
  /** An outside web address the button goes to: the face is a terminal hyperlink (OSC 8) to it (Text `href`; safe.ts
   *  admits http(s) only). Never set for a disabled face. */
  href?: string;
}

/** True when this kind draws as a fill (not `flat`): a coloured plate in the colour tiers, reverse video in mono. */
const filled = (kind: ButtonKind, flat?: boolean): boolean => !flat && (kind === 'primary' || kind === 'dangerSolid');

/** Draws the visible contents of a terminal button. */
export function ButtonFace({ label, kind = 'secondary', icon, iconEnd, keyHint, shortcut, busy, done, off, focused, hovered, flat, wrap, href }: ButtonFaceProps): ReactElement {
  const solid = !flat && (kind === 'primary' || kind === 'dangerSolid');
  const fill = filled(kind, flat);
  const mono = colourTier() === 'mono';
  const fg: Colour = off ? 'faint' : kind === 'danger' ? 'danger' : fill ? (kind === 'primary' ? 'accInk' : 'dangerInk') : 'ink';
  const bg: Colour | undefined = off || !fill ? (hovered && !off ? 'hover' : undefined) : kind === 'primary' ? 'acc' : 'danger';
  // The quiet parts (brackets, key, shortcut): muted beside the label, the plate's own ink while focused or on a fill.
  const quiet: Colour | undefined = off ? 'faint' : focused || fill ? undefined : 'muted';
  const part = (key: string, text: string): ReactNode => (quiet ? createElement(Text, { key, colour: quiet }, text) : text);
  return createElement(Text, { colour: fg, bg, bold: solid && !off, dim: off, inverse: fill && mono && !off, truncate: !wrap, ...(href && !off ? { href } : {}), ...focusInk(focused) },
    fill ? ' ' : part('o', '['),
    done ? '✓ ' : '',
    busy ? '… ' : icon ? `${icon} ` : '',
    keyHint ? part('k', `${keyHint} `) : '',
    label,
    iconEnd ? ` ${iconEnd}` : '',
    shortcut ? part('s', ` ${shortcut}`) : '',
    fill ? ' ' : part('c', ']'));
}

/** Cells a face with a plain label takes (its brackets or pads, marks, key and shortcut included). */
export const buttonCells = (p: { label: string; icon?: string; iconEnd?: string; keyHint?: string; shortcut?: string; busy?: boolean; done?: boolean }): number =>
  2 + (p.done ? 2 : 0) + (p.busy ? 2 : p.icon ? cellWidth(p.icon) + 1 : 0) + (p.keyHint ? cellWidth(p.keyHint) + 1 : 0) + cellWidth(p.label)
  + (p.iconEnd ? cellWidth(p.iconEnd) + 1 : 0) + (p.shortcut ? cellWidth(p.shortcut) + 1 : 0);

export interface PickerFaceProps {
  label: ReactNode;
  focused: boolean;
  off?: boolean;
  hovered?: boolean;
  /** The list is open. */
  open?: boolean;
}

/** "Label ▾": opens a list to pick from. Muted; on the focus plate while focused. */
export function PickerFace({ label, focused, off, hovered }: PickerFaceProps): ReactElement {
  return createElement(Text, { colour: off ? 'faint' : 'muted', bg: hovered && !off ? 'hover' : undefined, dim: off, truncate: true, ...focusInk(focused) }, label, ` ${GLYPH.picker}`);
}
