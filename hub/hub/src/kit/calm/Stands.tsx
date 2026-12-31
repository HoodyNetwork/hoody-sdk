// The settings of one connected thing: how it stands in a line with the one thing to do about it, then groups of SetRows.
import { useId, type ReactNode } from 'react';
import { Switch } from '../forms/fields';
import s from './Stands.module.css';

/** The groups of the window, one below the other. */
export function StandsHome({ children }: { children: ReactNode }) {
  return <div className={s.home}>{children}</div>;
}

/** How it stands now, in one line, a quieter one under it, and the one button that puts it right. */
export function Stands({ line, more, action }: { line: string; more?: string | undefined; action?: ReactNode }) {
  return (
    <div className={s.stands} data-app-stands="">
      <p className={s.line}>{line}</p>
      {more && <p className={s.more}>{more}</p>}
      {action && <div className={s.act}>{action}</div>}
    </div>
  );
}

/** Rows that belong together, under a quiet heading. */
export function StandsGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className={s.group}><h3>{title}</h3>{children}</section>;
}

/** A switch as one of the rows: its name, what it keeps, the switch at the end. */
export function StandsSwitch({ label, help, isSelected, isDisabled, onChange }: { label: string; help: string; isSelected: boolean; isDisabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <div className={s.switchRow}>
      <span id={id}>{label}</span>
      <span id={`${id}-help`} className={s.switchHelp}>{help}</span>
      <Switch labelledBy={id} aria-describedby={`${id}-help`} isSelected={isSelected} isDisabled={isDisabled ?? false} onChange={onChange} />
    </div>
  );
}

/** A quiet button under rows or a step: its words start where the rows' words do. */
export function QuietAct({ children }: { children: ReactNode }) {
  return <div className={s.quiet}>{children}</div>;
}

/** A list right under a section's own heading, with room to it. `on` false leaves it as it is: a terminal keeps its rows together. */
export function UnderHead({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <div className={s.under}>{children}</div> : <>{children}</>;
}
