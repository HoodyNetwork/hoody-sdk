// A button with no plate, line or cut of the kit's: a cross in a field, the arrow of a menu's row, Clear at the foot of a picker. Its size,
// its ink and its place are its own class's; its ground comes from here alone, so no place paints a hover of its own:
//   --bare-hover   the ground under the pointer (none: no ground)
//   --bare-fill    the ground at rest, and while it is on or open (none by default)
// Words or a sign on the page itself take the kit Button or IconButton (variant ghost), not this one.
// This is the browser's own button, for a place that reads the browser's events (onMouseDown, onClick, form); with React Aria's press it is
// BarePress (BarePress.tsx).
import type { ComponentPropsWithRef } from 'react';
import { cx } from './Button';
import s from './BareButton.module.css';

export function BareButton({ className, type = 'button', ...rest }: ComponentPropsWithRef<'button'>) {
  return <button {...rest} type={type} className={cx(s.bare, className)} />;
}
