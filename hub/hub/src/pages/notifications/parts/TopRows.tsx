// The list's first groups, whose rows are no rows of the table: what needs the person (NeedsFirst.tsx) and the Bots' reports
// (BotReportRows.tsx). Each row has the places of the notices below it: the dot, a sign, two lines, then one column for the button, one for
// the time (its labels over it) and one for the three dots; a part a row does not have leaves its place free. In a list with little room
// (`isTight`, a phone) the time ends the second line and the button ends above it, beside the title where both fit, else under the words.
// The browser only: a terminal draws BotReports.tsx.
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Icon, Link, TextButton, UnreadMark, useRowFit, useStrings, type RowNeed } from '@kit';
import strings from '../strings.en.json';
import s from './NeedsFirst.module.css';

/** This many rows of a group stand open; the rest is one press away. */
export const FIRST = 3;

/** Whether all of a group of `count` rows is shown, and its last line, which changes that. `shown`: how many stand there now. */
export function useMore(): { all: boolean; more: (count: number, shown: number) => ReactNode } {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  return {
    all,
    more: (count, shown) => (count > shown || (all && count > FIRST) ? (
      <div className={s.foot}>
        <TextButton look="row" className={s.more!} aria-expanded={all} onPress={() => setAll(!all)}>
          {all ? t('needs.fewer') : t('needs.more', { n: count - shown })}
          <Icon name={all ? 'chevron-up' : 'chevron-down'} size="sm" />
        </TextButton>
      </div>
    ) : null),
  };
}

/** The rows of one group. `more`: its last line. */
export function TopRows({ label, more, children }: { label: string; more: ReactNode; children: ReactNode }) {
  return (
    <div className={s.group} data-group-meta="">
      <ul className={s.rows} aria-label={label}>{children}</ul>
      {more}
    </div>
  );
}

/** The width a row needs for its whole title beside its whole button: both give way before the row runs over. */
const wholeWords: RowNeed = (row) => {
  let width = row.scrollWidth;
  for (const part of row.querySelectorAll<HTMLElement>('[data-top-title], [data-btn-label]')) {
    const cut = part.scrollWidth - part.clientWidth;
    if (cut > 0) width += cut + 1;
  }
  return width;
};

export function TopRow({ id, sign, unread, name, href, hover, says, act, actWords = '', labels, when, menu, isHere = false, isTight = false, titleWraps = false }: {
  /** What the row is, among the rows of the list: the page finds it again by this (Inbox.tsx, after a notice is closed). */
  id: string;
  sign: ReactNode;
  /** Nobody has read it: the dot of every other row, and its bold title. false: read. Undefined: it has no read state. */
  unread?: boolean;
  name: string;
  href: string;
  /** What draws a card at the name (ThingHover). */
  hover?: (link: ReactElement) => ReactNode;
  /** The second line, on one line. */
  says: ReactNode;
  /** The one button, and its words: other words are measured again. */
  act?: ReactNode;
  actWords?: string;
  labels?: ReactNode;
  when?: ReactNode;
  /** The three dots. */
  menu?: ReactNode;
  /** The reading pane shows it. */
  isHere?: boolean;
  /** Little room: the time ends the second line, as in the rows of the table there, and the title may run over it. */
  isTight?: boolean;
  /** With little room a title that does not fit takes a second line, two at most. Beside its button it always fits on one. */
  titleWraps?: boolean;
}) {
  const t = useStrings(strings);
  const row = useRef<HTMLLIElement>(null);
  const measures = isTight && !!act;
  const isBelow = useRowFit(row, 1, measures ? `${name}\n${actWords}` : '', measures, wholeWords) > 0;
  const link = <Link variant="plain" href={href}><span>{name}</span></Link>;
  const here = isHere ? { 'aria-current': 'true' as const } : {};
  const lead = <span className={s.lead}><UnreadMark unread={unread === true} label={t('unreadDot')} />{sign}</span>;
  // What may be cut has its own direction on itself, so its end is cut, never its beginning.
  const head = <bdi className={unread === false ? `${s.head} ${s.quiet}` : s.head} data-top-title="">{hover ? hover(link) : link}</bdi>;
  const button = act && <div className={s.act}>{act}</div>;
  // The marks of a table row's dots: a finger's are larger there, so they are here.
  const dots = menu && <div className={s.menu} data-row-menu="" data-row-actions="">{menu}</div>;
  if (isTight) {
    const place = measures ? (isBelow ? s.below : s.beside) : '';
    return (
      <li ref={row} className={`${s.row} ${s.tight} ${place} ${titleWraps && !(measures && !isBelow) ? s.wraps : ''} ${dots ? '' : s.free}`} data-top-row={id} {...(measures ? { 'data-act-place': isBelow ? 'below' : 'beside' } : {})} {...here}>
        {lead}
        <div className={s.top}>{head}{labels}</div>
        <p className={s.line}><span className={s.says}>{says}</span>{when && <span className={s.when}>{' '}{when}</span>}</p>
        {button}
        {dots}
      </li>
    );
  }
  return (
    <li ref={row} className={s.row} data-top-row={id} {...here}>
      {lead}
      <div className={s.words}>
        {head}
        <p className={s.line}>{says}</p>
      </div>
      {button}
      {(labels || when) && <div className={s.end}>{labels}{when && <span className={s.when}>{when}</span>}</div>}
      {dots}
    </li>
  );
}

/** A group's head where there is no table to give it one (no notice, or the list did not load). */
export function TopGroup({ title, count, children }: { title: string; count: ReactNode; children: ReactNode }) {
  return (
    <section className={s.alone}>
      <h2 className={s.title}>{title} {count}</h2>
      {children}
    </section>
  );
}
