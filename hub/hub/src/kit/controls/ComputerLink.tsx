// A computer's name as a link to that computer's page: use it wherever a line names a computer, instead of plain text.
// The target names that one computer (core computerSel, never the full id). A page this load does not serve, or a computer
// the caller cannot name (a deleted one), keeps the name as plain text; inside a button or another link the caller
// passes `plain` (no nested interactive element). `cut` clips in the link itself: a clipping wrapper would cut its focus ring.
// The link says on hover and on keyboard focus which server the computer runs on: the server's name, its exact name, then its city. The
// facts come from the computers the shell has listed (serverTip.ts), so a name never sends a request. No tip where that list
// does not hold the computer or tells nothing about its server, for a computer that is gone, and on a name that is text
// (nothing there takes the focus: a tip on it would be for a mouse only). A touch screen shows no tip: the link goes to the
// computer's page, which names the server. A screen reader hears the tip as the link's description while the link has the
// focus; reading down a table it hears the name alone.
import { computerByHandle, computerHref, computerSel } from '@core';
import { useShellData } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { Tooltip } from '../overlays/Popover';
import { CountryFlag } from './CountryFlag';
import { Link } from './Link';
import { serverTip } from './serverTip';
import s from './ComputerLink.module.css';

export interface ComputerLinkProps {
  /** The computer's display name: the label, shown as given. */
  name: string;
  /** The computer as a link names it (core computerSel), when the caller has it. */
  handle?: string;
  /** The computer's full id, when the caller has no handle; the link is made from it and the id is never shown. */
  id?: string;
  /** The flag of the place it runs in (a country code or the flag itself), drawn before the name inside the link. With
   *  `cut` the caller draws the flag beside the link: only words are cut with an ellipsis. */
  flag?: string;
  /** `inline` (default) inside a sentence; `nav` for a name standing on its own (a table cell, a fact). */
  variant?: 'inline' | 'nav';
  /** Keep the name as text: the caller is inside a button or a link. */
  plain?: boolean;
  /** One line, cut at the end with an ellipsis (a table cell); the text form cuts the same way. */
  cut?: boolean;
  /** Underlined at rest (Link `underlined`): the name inside a line of muted text. */
  underlined?: boolean;
}

/** Link a computer name to its destination. */
export function ComputerLink({ name, handle, id, flag, variant = 'inline', plain = false, cut = false, underlined = false }: ComputerLinkProps) {
  const link = usePageLink('computers');
  const { computers } = useShellData();
  const h = handle || (id ? computerSel({ id, name }) : '');
  const label = flag === undefined ? name : <CountryFlag code={flag}>{name}</CountryFlag>;
  if (plain || !h || !name || !link) return cut ? <span className={s.cut}>{label}</span> : <>{label}</>;
  const [server, ...more] = serverTip(id ? computers.find((c) => c.id === id) : computerByHandle(computers, h));
  // The tip wraps the link also while it has nothing to say: the list can answer later, and the link keeps its element
  // and the focus.
  return (
    <Tooltip content={server ?? ''} lines={more} isolate isDisabled={!server}>
      <Link href={computerHref(h)} variant={variant} underlined={underlined} {...(cut ? { className: s.cut } : {})}>
        {label}
      </Link>
    </Tooltip>
  );
}
