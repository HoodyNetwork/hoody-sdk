// A link to a public repository that asks for a star: the star icon, the words and, once it is known, the number of stars
// after a thin divider. Quiet at rest; under the pointer or with the keyboard on it the plate lights up and the star fills.
import { LinkButton } from '../controls/Button';
import { formatNumber } from '../format';
import s from './StarButton.module.css';

/** The room of a usual number is kept while none is there. */
const USUAL = 1000;

export interface StarButtonProps {
  /** The repository's address (opens in a new tab). */
  href: string;
  /** The words on the button. */
  label: string;
  /** The number of stars as shown (formatted). Leave it out while it is not known: its room beside the button stays
   *  free, so nothing around the button moves when it comes. */
  count?: string;
  /** The whole button in words for assistive tech: starts with `label`, and names the number while one is shown. */
  name: string;
  /** Runs once each time the link is followed, right after the browser has opened it. */
  onPress?: () => void;
  /** The page's one highlighted button (the web only; a terminal keeps its plain one). */
  primary?: boolean;
}

/** Ask for a star on a public repository, with its number of stars. */
export function StarButton({ href, label, count, name, onPress, primary = false }: StarButtonProps) {
  // The browser's own click says that the link was followed. React Aria's onPress does not always: Enter opens the new tab
  // as the key goes down, the key comes up in that tab, and onPress waits for it here; and it never comes for the middle
  // mouse button, which opens a new tab too (auxclick, button 1). A task later, so that a caller who takes the button away
  // does not take the link from under the click.
  const followed = onPress && (() => { setTimeout(onPress, 0); });
  return (
    <span className={s.root} data-star-button="">
      <LinkButton variant={primary ? 'primary' : 'secondary'} literal chip={false} icon="star" href={href} aria-label={name} onClickCapture={followed} onAuxClickCapture={(e) => { if (e.button === 1) followed?.(); }}>
        {label}
        {count !== undefined && <span className={s.count}>{count}</span>}
      </LinkButton>
      {count === undefined && <span className={`${s.count} ${s.room}`} aria-hidden="true">{formatNumber(USUAL)}</span>}
    </span>
  );
}
