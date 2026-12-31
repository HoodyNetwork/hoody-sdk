// A button that opens another page of the Hub, and is not there when this load does not serve that page (the kit's
// PageLinkTo, as a button).
import { LinkButton, usePageLink } from '@kit';
import { pageIdOf } from '@kit/firstPage';

interface PageButtonProps {
  /** The place inside the Hub ('/computers?sel=x'). */
  href: string;
  children: string;
  size?: 'sm';
  variant?: 'ghost';
  /** Only where the page itself is this Hub's own: the classic one has no such place (the welcome of Home). */
  hubOnly?: boolean;
}

export function PageButton({ href, hubOnly, children, ...look }: PageButtonProps) {
  const link = usePageLink(pageIdOf(href));
  if (!link || (hubOnly && link.kind !== 'hub')) return null;
  return <LinkButton href={href} {...look}>{children}</LinkButton>;
}
