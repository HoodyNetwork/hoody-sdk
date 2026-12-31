// The button that leads back: to the list, to the step before, to the page one came from. Its arrow stands before the words and
// points back (mirrored right to left, kit/icons.tsx); the end arrow of the other buttons would point on.
import { Button, type ButtonProps } from './Button';

export type BackButtonProps = Pick<ButtonProps, 'size' | 'fullWidth' | 'isDisabled' | 'className' | 'onPress' | 'children'> & {
  variant?: 'primary' | 'secondary' | 'ghost';
};

/** Go back: a button with the back arrow before its words. */
export function BackButton({ variant = 'secondary', ...rest }: BackButtonProps) {
  // A ghost never draws the end arrow, so it takes no `chip`.
  return variant === 'ghost' ? <Button {...rest} variant="ghost" icon="arrow-left" /> : <Button {...rest} variant={variant} chip={false} icon="arrow-left" />;
}
