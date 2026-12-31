// TitleLink: the title of a piece of work as the link to it, in a list or a table: two lines at most, by the width it has, and whole
// in the tip where it may not fit. A plain press opens it here through `onOpen`; any other press is the link's own.
import { Link } from '../controls/Link';
import { Tooltip } from '../overlays/Popover';
import s from './WorkRows.module.css';

/** From this many letters a title may not fit in two lines of a narrow row or column. */
const LONG = 60;

export interface TitleLinkProps {
  href: string;
  title: string;
  /** What the link is called: "Open task “...”". */
  name: string;
  onOpen: () => void;
  variant?: 'plain' | 'nav';
}

export function TitleLink({ href, title, name, onOpen, variant = 'plain' }: TitleLinkProps) {
  return (
    <Tooltip content={title} isolate isDisabled={title.length < LONG}>
      <Link
        variant={variant}
        href={href}
        aria-label={name}
        onClick={(e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpen();
        }}
      >
        <span className={s.two}>{title}</span>
      </Link>
    </Tooltip>
  );
}
