// The calm inside of a window: one leading question, and everything that has an answer already as quiet rows. A row shows its
// answer and opens in place, one at a time. The exception: every row with a mistake in it is open, all of them at once and beside the
// one the person opened, so nothing wrong is ever folded away.
import { createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import s from './calm.module.css';

/** The leading question: the field in it is drawn large. One in a window. */
export function Lead({ children }: { children: ReactNode }) {
  return <div className={s.lead}>{children}</div>;
}

/** The leading sentence of a window that asks nothing: how the thing stands now. */
export function Say({ children }: { children: ReactNode }) {
  return <p className={s.question} data-say="">{children}</p>;
}

/** What comes out of the window, shown large instead of a field: an address. */
export function Shown({ children }: { children: ReactNode }) {
  return <div className={s.shown} dir="ltr">{children}</div>;
}

export interface Door<K extends string> { id: K; mark: ReactNode; name: string; /** What stands there now, one or two short lines. */ lines: readonly string[]; /** It is signed in or has its key. */ ready?: boolean; /** It can't be opened now, and why: a short line in place of the second one. */ closed?: string; extra?: ReactNode }

/** Large equal cards that each lead on: a press goes there at once, nothing is picked first and confirmed later. */
export function Doors<K extends string>({ title, items, onOpen }: { title: string; items: readonly Door<K>[]; onOpen: (id: K) => void }) {
  const head = useId();
  return (
    <div role="group" aria-labelledby={head} className={s.doorsWrap}>
      <h3 id={head} className={s.question}>{title}</h3>
      <div className={s.doors}>
        {items.map((d) => (
          <button key={d.id} type="button" className={s.door} aria-disabled={d.closed !== undefined || undefined} data-door={d.id} data-ready={d.ready || undefined} onClick={() => { if (d.closed === undefined) onOpen(d.id); }}>
            <span className={s.doorTop}>{d.mark}<Icon name="chevron-right" size="sm" className={s.doorGo} /></span>
            <span className={s.doorName}>{d.name}</span>
            {(d.closed === undefined || d.lines.includes(d.closed) ? d.lines : [...d.lines.slice(0, 1), d.closed]).map((l, i) => <span key={i} className={i === 0 ? s.doorState : s.doorLine}>{l}</span>)}
            {d.extra}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Two short fields beside each other; below each other where it is narrow. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className={s.pair}>{children}</div>;
}

const Open = createContext<{ at: string | null; set: (id: string | null) => void }>({ at: null, set: () => undefined });

export function SetRows({ children, label }: { children: ReactNode; /** Its accessible name. */ label?: string }) {
  const [at, set] = useState<string | null>(null);
  const value = useMemo(() => ({ at, set }), [at]);
  return <Open.Provider value={value}><div className={s.rows} role="group" aria-label={label}>{children}</div></Open.Provider>;
}

export interface SetRowProps {
  id: string;
  label: string;
  /** The answer it has now, in two to five words. */
  value: ReactNode;
  /** Something in it is wrong or missing: it opens by itself and can't be closed until that is put right, whichever other row is open. */
  problem?: boolean;
  /** Opens a window of its own instead of unfolding. */
  onPress?: () => void;
  /** With onPress: the same window shows the next page, no window of its own. */
  inside?: boolean;
  isDisabled?: boolean;
  children?: ReactNode;
}

export function SetRow({ id, label, value, problem = false, onPress, inside = false, isDisabled = false, children }: SetRowProps) {
  const { at, set } = useContext(Open);
  const body = useId();
  useEffect(() => { if (problem) set(id); }, [problem, id, set]);
  const open = !onPress && (at === id || problem);
  return (
    <div className={s.row} data-open={open || undefined} data-problem={problem || undefined}>
      <button type="button" className={s.head} disabled={isDisabled} aria-expanded={onPress ? undefined : open} aria-haspopup={onPress && !inside ? 'dialog' : undefined} aria-controls={open ? body : undefined}
        {...(inside ? { 'aria-label': label, 'aria-describedby': `${body}-v` } : {})}
        onClick={() => { if (onPress) onPress(); else set(open && !problem ? null : id); }}>
        <span className={s.label}>{label}</span>
        <span id={`${body}-v`} className={s.value}>{value}</span>
        <Icon name={onPress ? 'chevron-right' : 'chevron-down'} size="sm" className={s.chevron} />
      </button>
      {open && <div id={body} className={s.body}>{children}</div>}
    </div>
  );
}

export interface PickItem { id: string; name: string; line?: string; /** A few words at the end: what it can do. */ fact?: string; /** It is the one in use. */ current?: boolean }

/** A short list to choose from: one press takes it, there is nothing to confirm. */
export function Picks({ label, items, onPick }: { label: string; items: readonly PickItem[]; onPick: (id: string) => void }) {
  return (
    <ul className={s.picks} aria-label={label}>
      {items.map((x) => (
        <li key={x.id}>
          <button type="button" className={s.pick} aria-current={x.current || undefined} onClick={() => onPick(x.id)}>
            <span className={s.pickWords}>
              <span className={s.pickName}>{x.name}</span>
              {x.line && <span className={s.pickLine}>{x.line}</span>}
            </span>
            {x.fact && <span className={s.pickFact}>{x.fact}</span>}
            <Icon name={x.current ? 'check' : 'chevron-right'} size="sm" className={s.pickMark} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A name in small letters out of somebody's own sentence: its first three longer words. '' when it has none in Latin letters. */
export function nameOf(text: string, taken: readonly string[] = []): string {
  const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  const base = words.slice(0, 3).join('-').slice(0, 40).replace(/-+$/, '');
  if (!base || !taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
