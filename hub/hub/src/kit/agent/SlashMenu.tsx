// The composer's menu: rows anchored to the draft box. The draft box keeps focus
// and the keys (Composer.tsx): arrows move the active row (aria-activedescendant), Enter or Tab picks it, Escape closes. A row
// picks on a click too (a screen reader's included), or on Enter or Space when an assistive tool focused it; pressing it never
// takes focus from the box. Picking only writes into the draft: nothing sends itself. One menu for both, never two popovers.
// Groups: rows that carry a group are drawn under its header, one ARIA group per header (role="group" named by the
// header); headers are no options, so the arrows, the active row and the row ids count only the rows, as before.
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import s from './SlashMenu.module.css';
import { hostEnv } from '@core';
import { cx } from '../controls/Button';
import { Icon, type IconName } from '../icons';
import corner from '../overlays/cutCorner.module.css';

/** One row: its label as shown, an optional mark beside it ("Not trusted") and an optional line under it. */
export interface ComposerMenuRow {
  /** Stable among the rows (a command or entry name). */
  key: string;
  label: string;
  mark?: string | null;
  description?: string;
  /** Shown after the label, quieter: what may follow it ("<turn>"). */
  hint?: string;
  /** Shown at the row's end: what the row opens ("Opens the TODO form"). */
  opens?: string;
  /** The header the row is listed under; consecutive rows of one group share it. */
  group?: string;
  /** What the mark means and what the pick does, under the description. */
  why?: string;
}

/** An entry of the menu's last line: always drawn, under the rows and outside what scrolls. */
export interface ComposerMenuEnd {
  key: string;
  label: string;
  icon?: IconName;
  /** Quieter, at the line's end. */
  quiet?: boolean;
}

export interface ComposerMenuProps {
  /** The listbox's id (the draft box's aria-controls); each row's id is `${id}-${index}`. */
  id: string;
  /** The listbox's name ("Commands", "Files"). */
  label: string;
  /** Rows to display in order. */
  rows: readonly ComposerMenuRow[];
  /** Index of the highlighted command. */
  active: number;
  /** A line under the rows (reading, could not be read, nothing matches); null for none. */
  note: string | null;
  /** The last line's entries; their indexes go on after the rows'. Absent or empty: none. */
  end?: readonly ComposerMenuEnd[];
  /** Accept the selected entry. */
  onPick: (i: number) => void;
  /** Report the active entry. */
  onActive: (i: number) => void;
}

export const slashRowId = (id: string, i: number): string => `${id}-${i}`;

/** The rows cut into runs of one group (undefined: rows with no group), in order; `from` is the run's first row index. */
function runsOf(rows: readonly ComposerMenuRow[]): { group: string | undefined; from: number; rows: ComposerMenuRow[] }[] {
  const out: { group: string | undefined; from: number; rows: ComposerMenuRow[] }[] = [];
  rows.forEach((r, i) => {
    const last = out[out.length - 1];
    const group = r.group || undefined;
    if (last && last.group === group) last.rows.push(r);
    else out.push({ group, from: i, rows: [r] });
  });
  return out;
}

/** One group: its header (not an option) and its rows, named by the header for assistive tools. */
function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <li role="group" aria-labelledby={id} className={s.group}>
      <span id={id} className={s.header} aria-hidden="true">{label}</span>
      <ul role="none" className={s.rows}>{children}</ul>
    </li>
  );
}

/** The stepped frame of the kit's menus, over the box; under it where the room above is too small and there is more below. */
function Frame({ children }: { children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    const box = at.current?.parentElement;
    if (!at.current || !box || hostEnv().browserPage !== true) return;
    const bar = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const over = box.getBoundingClientRect().top - Math.min(bar, 120);
    const under = window.innerHeight - box.getBoundingClientRect().bottom;
    setBelow(over < at.current.offsetHeight + 16 && under > over);
  }, []);
  return <div ref={at} className={s.menu} data-slash-menu="" data-below={below || undefined}><div className={cx(s.frame, corner.outer)}><div className={cx(s.inside, corner.inner)}>{children}</div></div></div>;
}

export function SlashMenu(p: ComposerMenuProps) {
  // A press keeps focus in the draft box.
  const keep = (e: MouseEvent) => { e.preventDefault(); };
  // The list scrolls (at most eight rows): the row the arrows chose is brought into view, so Enter never picks an unseen row.
  // Keyed on the chosen row itself (index and key), never on the rows array the host rebuilds each render: an unrelated render
  // must not pull a list the wheel has scrolled back to the chosen row.
  const activeKey = p.rows[p.active]?.key ?? null;
  useEffect(() => {
    if (activeKey === null || hostEnv().browserPage !== true) return;
    document.getElementById(slashRowId(p.id, p.active))?.scrollIntoView?.({ block: 'nearest' });
  }, [p.id, p.active, activeKey]);
  const option = (key: string, i: number) => ({
    key,
    id: slashRowId(p.id, i),
    role: 'option',
    'aria-selected': i === p.active,
    'data-focused': i === p.active ? '' : undefined,
    tabIndex: -1,
    onMouseDown: keep,
    onClick: () => p.onPick(i),
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onPick(i); } },
    onPointerMove: () => { if (i !== p.active) p.onActive(i); },
  } as const);
  const end = p.end ?? [];
  const row = (r: ComposerMenuRow, i: number) => {
    const { key, ...o } = option(r.key, i);
    return (
    <li
      key={key}
      {...o}
      className={s.item}
    >
      <span className={s.head}>
        <span className={s.name}>{r.label}</span>
        {r.hint && <span className={s.hint}>{r.hint}</span>}
        {r.mark && <span className={s.mark}>{r.mark}</span>}
        {r.opens && <span className={s.opens}>{r.opens}</span>}
      </span>
      {r.description && <span className={s.desc}>{r.description}</span>}
      {r.why && <span className={s.why}>{r.why}</span>}
    </li>
    );
  };
  const groups = runsOf(p.rows).map((run) => (run.group === undefined
    ? <Fragment key={'r' + run.from}>{run.rows.map((r, j) => row(r, run.from + j))}</Fragment>
    : <MenuGroup key={'g' + run.from} label={run.group}>{run.rows.map((r, j) => row(r, run.from + j))}</MenuGroup>));
  const note = p.note && <p className={s.note} role="status">{p.note}</p>;
  if (end.length === 0) {
    return (
      <Frame>
        {p.rows.length > 0 && <ul id={p.id} role="listbox" aria-label={p.label} className={s.list}>{groups}</ul>}
        {note}
      </Frame>
    );
  }
  // One listbox holds the rows, which scroll, and the last line, which does not: it is seen however long the list is.
  return (
    <Frame>
      {note}
      <div id={p.id} role="listbox" aria-label={p.label} className={s.box}>
        {p.rows.length > 0 && <ul role="none" className={s.list}>{groups}</ul>}
        <ul role="none" className={s.end}>
          {end.map((e, j) => {
            const { key, ...o } = option(e.key, p.rows.length + j);
            return (
              <li key={key} {...o} className={cx(s.item, s.endItem, e.quiet && s.endQuiet)}>
                <span className={s.endHead}>
                  {e.icon && <Icon name={e.icon} size="sm" />}
                  <span className={s.name}>{e.label}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Frame>
  );
}
