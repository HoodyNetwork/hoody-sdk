// The computer tabs' read rows: a row with a mark, a name, a quiet line and its actions (Connect's program links), and
// facts drawn as rows (Overview's Access, "On <computer>"). Own file so the terminal draws them as rows of its own
// (TabRows.term.tsx): a fact row's grid lends its cells to the row (display: contents), which cells cannot place.
import { Icon, type IconName } from '@kit';
import type { ReactNode } from 'react';
import s from './TabA.module.css';

/** A row that is read, not pressed: the mark, the name, one quiet line under it, and its actions at the end. */
export function Row({ icon, name, meta, actions }: { icon: IconName; name: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <li className={s.row}>
      <span className={s.rowLead}>
        <span className={s.mark} aria-hidden="true">
          <Icon name={icon} />
        </span>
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
 *  value as the quiet line, and what changes it at the row's end). */
export function FactRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <dl className={s.factRows} aria-label={label}>
      {children}
    </dl>
  );
}

/** Keep one labelled value beside its leading mark and action. */
export function FactRow({ lead, name, end, children }: { lead: ReactNode; name: string; end?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.factRow} {...(children == null ? { 'data-single': '' } : {})}>
      <dt className={s.factName}>
        <span className={s.factLead}>{lead}</span>
        {name}
      </dt>
      <dd className={s.factBody}>
        {children != null ? <span className={s.factWords}>{children}</span> : null}
        {end ? <span className={s.factEnd}>{end}</span> : null}
      </dd>
    </div>
  );
}

/** A row's frameless actions, named as a group. */
export function RowActions({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.rowActions} role="group" aria-label={label}>
      {children}
    </div>
  );
}
