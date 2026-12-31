// The way on from a limit, in the terminal. A terminal has no second tab: the link leaves the form, which asks first once
// something is typed in it, and the limit is read again when the form is opened next.
import { LinkButton } from './Button';
import { Link } from './Link';
import type * as Web from './WayOn';

export const useOnReturn: typeof Web.useOnReturn = () => undefined;

export const WayOn: typeof Web.WayOn = ({ href, inline = false, children }) =>
  inline ? <Link href={href}>{children}</Link> : <LinkButton size="sm" href={href}>{children}</LinkButton>;
