// SignLine and SurfaceBar in the terminal: the words the signs stand for, and the bar's own content. Nothing is pointed at there,
// and the control in the card that does the same as the bar is reached by the keyboard.
import type * as Web from './SignLine';

export type { SignLineProps } from './SignLine';

/** Terminal SignLine — what the signs say, in words. */
export const SignLine: typeof Web.SignLine = ({ valueLabel }) => <>{valueLabel}</>;

/** Terminal SurfaceBar — what stands on it. */
export const SurfaceBar: typeof Web.SurfaceBar = ({ children }) => <>{children}</>;
