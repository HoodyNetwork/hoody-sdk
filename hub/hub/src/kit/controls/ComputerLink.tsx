// A computer's name as a link to that computer's page: use it wherever a line names a computer, instead of plain text. Its sign
// stands before the name, so the word is known as a computer's; in a sentence too, by useStringParts.
// The target names that one computer (core computerSel, never the full id). A page this load does not serve, or a computer
// the caller cannot name (a deleted one), keeps the name as plain text; inside a button or another link the caller
// passes `plain` (no nested interactive element). `cut` clips in the link itself: a clipping wrapper would cut its focus ring.
// From the name one gets to the computer's other places: at rest on it, or with the keyboard's focus, a card says its state and
// its server and has its places (kit/thing); three dots after a name that stands on its own, and "." open its menu.
// The facts come from the computers the shell has listed, so a name never sends a request; one that list does not hold is a plain
// link. A touch screen shows no card: the name opens the computer's page, and the dots stand beside it.
import { computerByHandle, computerHref, computerSel } from '@core';
import { useShellData } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { ComputerSign } from '../data/ComputerSign';
import { saysItsName } from '../overlays/plainText.pure';
import { signStarts } from '../signGap';
import { ThingHover } from '../thing/Thing';
import { useComputerThing } from '../thing/computerThing';
import { cx } from './Button';
import { CountryFlag } from './CountryFlag';
import { Link } from './Link';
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
  /** `inline` (default) inside a sentence; `nav` for a name standing on its own (a table cell, a fact); `quiet` for one repeated in
   *  many tiles or rows: the colour of the words around it, underlined under the pointer. */
  variant?: 'inline' | 'nav' | 'quiet';
  /** Keep the name as text: the caller is inside a button or a link. */
  plain?: boolean;
  /** One line, cut at the end with an ellipsis (a table cell); the text form cuts the same way. */
  cut?: boolean;
  /** Underlined at rest (Link `underlined`): the name inside a line of muted text. */
  underlined?: boolean;
  /** The three dots after the name. As it is: with `nav`, not in a sentence. Off in a row that has its own "...". */
  dots?: boolean;
  /** The computer's sign before the name. `false` only where the row shows its sign already. */
  sign?: boolean;
}

/** Link a computer name to its destination. */
export function ComputerLink({ name, handle, id, flag, variant = 'inline', plain = false, cut = false, underlined = false, dots = variant !== 'inline', sign = true }: ComputerLinkProps) {
  const link = usePageLink('computers');
  const { computers } = useShellData();
  const thingOf = useComputerThing();
  const h = handle || (id ? computerSel({ id, name }) : '');
  const computer = id ? computers.find((c) => c.id === id) : computerByHandle(computers, h);
  const signed = sign && !!name;
  const label = (
    <>
      {signed && <ComputerSign color={computer?.color} size={16} className={s.sign} />}
      {flag === undefined ? name : <CountryFlag code={flag}>{name}</CountryFlag>}
    </>
  );
  if (plain || !h || !name || !link) return cut || signed ? <span className={cx(cut && s.cut, signed && s.signed)}>{label}</span> : <>{label}</>;
  const thing = thingOf(computer);
  // The card's holder stands around the link also while there is nothing to say: the list can answer later, and the link keeps
  // its element and the focus.
  const look = cx(cut && s.cut, variant === 'quiet' && s.quiet, signed && s.signed, variant === 'nav' && s.alone);
  return (
    <ThingHover thing={thing ?? { kind: 'computer', name }} dots={dots}>
      <Link href={computerHref(h)} variant={variant === 'quiet' ? 'plain' : variant} underlined={underlined} {...(look ? { className: look } : {})}>
        {label}
      </Link>
    </ThingHover>
  );
}
saysItsName.add(ComputerLink);
signStarts.add(ComputerLink);
