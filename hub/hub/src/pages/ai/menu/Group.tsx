// A group of the menu's list that folds: its head says how many it holds, so folded it still tells what is going on. What the person
// folded stays so (the menu's own flags). Folded, the open row alone stays in sight.
import { useId, useState, type ReactNode } from 'react';
import { Button, Link, type PressEvent } from 'react-aria-components';
import { useStrings } from '@kit';
import { Icon, type IconName } from '@kit/icons';
import strings from './menu.strings.en.json';
import s from './ChatsMenu.module.css';

/** So many rows of a group stand open where it can grow without end; the rest is one press away. */
export const GROUP_MAX = 3;

/** `open`: its page is open. */
export interface GroupRow { open: boolean; row: ReactNode }
interface GroupProps {
  id: string;
  title: string;
  /** The page its words open; the arrow before them folds it. Without one the whole head folds. */
  to?: { href: string; go: (href: string, event: PressEvent) => void };
  rows: readonly GroupRow[];
  /** How many it holds, where that is not the number of `rows`; null: not known, so no number. */
  count?: number | null;
  /** What the person folded, or opened where it starts folded. */
  flags: { has: (id: string) => boolean; toggle: (id: string) => void };
  /** It starts folded. */
  folded?: boolean;
  /** Its number calls the person. */
  calls?: boolean;
  /** Rows shown at once; the others behind "3 more". Without it all stand. */
  max?: number;
  /** At the end of its head: what one can do with all of it. */
  end?: ReactNode;
  /** Instead of rows, while it is open: lists of its own. Folded, `rows` still gives the open one. */
  children?: ReactNode;
  /** What must be seen folded too: a sign-in, a read that failed. */
  always?: ReactNode;
  /** With nothing in it its head is a quiet line with this sign, not a heading over nothing. */
  idle?: IconName;
}

export function Group({ id, title, to, rows, count = rows.length, flags, folded = false, calls, max = Infinity, end, children, always, idle }: GroupProps) {
  const t = useStrings(strings);
  const list = useId();
  const name = useId();
  const folds = rows.length > 0 || !!children;
  const [all, setAll] = useState(false);
  const flag = (folded ? 'open:' : 'fold:') + id;
  const open = flags.has(flag) === folded;
  // One more than that stands too: a line that says "1 more" takes the same room.
  const long = rows.length > max + 1;
  const few = rows.filter((x, i) => x.open || (open && (all || !long || i < max)));
  const words = <><span>{title}</span>{' '}{!!count && <span className={calls ? s.calls : s.count}>{count}</span>}</>;
  return (
    <section className={`${s.group} ${s.folding}`} aria-label={title}>
      <div className={s.head} data-menu-title="">
        {/* With nothing in it there is nothing to fold. */}
        {to ? <h3 className={s.split} aria-labelledby={name}>
          {folds && <Button className={s.foldArrow} aria-label={title} aria-expanded={open} aria-controls={list} data-arrow="" onPress={() => flags.toggle(flag)}><Icon name="chevron-right" size="sm" /></Button>}
          <Link id={name} className={`${s.fold} ${folds ? s.leads : idle ? s.idle : ''}`} href={to.href} data-row="" onPress={(event) => to.go(to.href, event)}>{!folds && idle && <Icon name={idle} size="sm" />}{words}</Link>
        </h3> : <h3>{folds ? <Button className={s.fold} aria-expanded={open} aria-controls={list} data-row="" onPress={() => flags.toggle(flag)}><Icon name="chevron-right" size="sm" />{words}</Button>
          : <span className={idle ? `${s.fold} ${s.idle}` : s.fold}>{idle && <Icon name={idle} size="sm" />}{words}</span>}</h3>}
        {end}
      </div>
      <div id={list}>
        {open && children ? children : few.length > 0 && <ul className={s.list}>{few.map((x) => x.row)}</ul>}
        {open && !children && long && <Button className={s.quiet} data-row="" onPress={() => setAll(!all)}>{all ? t('less') : t('more', { count: rows.length - few.length })}</Button>}
      </div>
      {always}
    </section>
  );
}
