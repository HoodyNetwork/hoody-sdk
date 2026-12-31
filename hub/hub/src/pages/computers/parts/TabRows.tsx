// The computer tabs' read rows: a row with a mark, a name, a quiet line and its actions (Connect's program links), and
// facts drawn as rows (Overview's Access, "On <computer>"). Own file so the terminal draws them as rows of its own
// (TabRows.term.tsx): a fact row's grid lends its cells to the row (display: contents), which cells cannot place.
import { Icon, type IconName } from '@kit';
import type { ReactNode, RefObject } from 'react';
import s from './TabA.module.css';

/** A row's lead mark: the glyph on its small plate. */
export function Mark({ icon }: { icon: IconName }) {
  return (
    <span className={s.mark} aria-hidden="true">
      <Icon name={icon} />
    </span>
  );
}

/** A row that is read, not pressed: the mark, the name, one quiet line under it, and its actions at the end.
 *  `metaWhole`: the quiet line is short and must never be cut (Connect's masked address of a running program): in a
 *  narrow row the actions move to a line of their own before the lead gets narrower than the line (TabA.module.css). */
export function Row({ icon, name, meta, actions, metaWhole }: { icon: IconName; name: ReactNode; meta?: ReactNode; actions?: ReactNode; metaWhole?: boolean }) {
  return (
    <li className={s.row} {...(metaWhole ? { 'data-meta-whole': '' } : {})}>
      <span className={s.rowLead}>
        <Mark icon={icon} />
        <span className={s.rowText}>
          <strong className={s.rowName}>{name}</strong>
          {meta ? <span className={s.rowMeta}>{meta}</span> : null}
        </span>
      </span>
      {actions}
    </li>
  );
}

/** Facts as rows of the row system: a description list whose every pair is a row (a lead glyph, the fact's name, its
 *  value as the quiet line, and what changes it at the row's end). `flat`: not in a card (a window's own body), so the
 *  rows start where the headings around them do. */
export function FactRows({ label, flat, children }: { label: string; flat?: boolean; children: ReactNode }) {
  return (
    <dl className={s.factRows} {...(flat ? { 'data-flat': '' } : {})} aria-label={label}>
      {children}
    </dl>
  );
}

/** Keep one labelled value beside its leading mark and action. `links`: the value is several links, each with its own mark,
 *  so they stand further apart than a mark from its word. */
export function FactRow({ lead, name, end, links, children }: { lead: ReactNode; name: string; end?: ReactNode; links?: boolean; children?: ReactNode }) {
  return (
    <div className={s.factRow} {...(children == null ? { 'data-single': '' } : {})}>
      <dt className={s.factName}>
        <span className={s.factLead}>{lead}</span>
        {name}
      </dt>
      <dd className={s.factBody}>
        {children != null ? <span className={s.factWords} {...(links ? { 'data-links': '' } : {})}>{children}</span> : null}
        {end ? <span className={s.factEnd}>{end}</span> : null}
      </dd>
    </div>
  );
}

/** A row's frameless actions, named as a group. `at`: the group itself, where a surface one of them opens is placed (the
 *  terminal opens its own dialog and takes no place). */
export function RowActions({ label, at, children }: { label: string; at?: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  return (
    <div ref={at} className={s.rowActions} role="group" aria-label={label}>
      {children}
    </div>
  );
}
