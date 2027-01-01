// BareButton with React Aria's press (onPress, slot), for menus, dialogs and calendars. In a file of its own: the terminal has no React
// Aria, and draws a part that takes BareButton as it stands.
import type { Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import { cx } from './Button';
import { useDisabledPressRef } from './disabledPress';
import s from './BareButton.module.css';

export interface BarePressProps extends Omit<AriaButtonProps, 'className' | 'style'> {
  className?: string | undefined;
  ref?: Ref<HTMLButtonElement>;
}
export function BarePress({ className, ref, ...rest }: BarePressProps) {
  // Off at the first month and on again a month later: the first press after that counts too.
  const guarded = useDisabledPressRef<HTMLButtonElement>(ref);
  return <AriaButton {...rest} ref={guarded} className={cx(s.bare, className)} />;
}
