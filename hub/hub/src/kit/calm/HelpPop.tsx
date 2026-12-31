// The (?) beside a place's title: what the place is for, in a picture, two sentences and a few short facts, then where to read on.
// About 60 words at most. For one sentence about a label take InfoTip; for what must be known before a step, say it on the page.
import type { ReactNode } from 'react';
import { IconButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { Popover } from '../overlays/Popover';
import look from '../look/look.module.css';
import s from './HelpPop.module.css';

export interface HelpPopProps {
  /** The button's name, and the small window's: "About chat apps". */
  label: string;
  title: string;
  /** Decorative: the words say it. */
  art?: ReactNode;
  /** One or two sentences. */
  children: ReactNode;
  /** Short facts, a line each. */
  facts?: readonly string[];
  /** Where to read on: one word before it, then the places. */
  more?: { label: string; links: readonly { href: string; name: string }[] };
}

export function HelpPop({ label, title, art, children, facts = [], more }: HelpPopProps) {
  return (
    <Popover label={label} title={title} width="lg" trigger={<IconButton icon="help" size="sm" variant="ghost" label={label} />}>
      <div className={s.help} data-help-pop="">
        {art && <div className={`${look.world} ${s.art}`}>{art}</div>}
        <p>{children}</p>
        {facts.length > 0 && <ul className={s.facts}>{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
        {more && <p className={s.more}><span>{more.label}</span>{more.links.map((l) => <Link key={l.href} href={l.href} variant="nav">{l.name}</Link>)}</p>}
      </div>
    </Popover>
  );
}
