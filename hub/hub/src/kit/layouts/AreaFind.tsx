// The search over all things of an area, in the menu's panel or over the list on a phone: one field, and under it what it finds. One part for
// all pages, which hand it data alone; what is searched, and when, is theirs.
//   AreaFind       the field over its finds. Enter opens the first find, or goes to the ask row and sends nothing. The arrows walk
//                  from the field through the rows and back.
//   AreaFindAsk    the second way: the same words as a question to an agent or a Bot. Nothing is sent before it is pressed.
//   AreaFinds      the finds, each with the line around the words, where it stands and when it changed.
//   AreaFindNotes  quiet lines under them: what was not searched, with Try again where that can help.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { ComputerLetter } from '../data/ComputerRow';
import { Face } from '../chat/Face';
import { SearchField } from '../forms/fields';
import { Icon } from '../icons';
import { Pick } from '../pick/Pick';
import type { PickRow } from '../pick/pick.pure';
import { Spinner } from '../states/Spinner';
import { Skeleton } from '../states/States';
import s from './AreaFind.module.css';

export interface AreaFindProps {
  /** Its name and its placeholder. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The longest text it takes (default 200). */
  maxLength?: number;
  /** It stands on the page, over the list, where no menu is beside it (a phone). */
  onPage?: boolean;
  /** AreaFindAsk, AreaFinds and AreaFindNotes, while there is something to look for. */
  children?: ReactNode;
}

export function AreaFind({ label, value, onChange, maxLength = 200, onPage, children }: AreaFindProps) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const enter = () => {
    const first = box.current?.querySelector<HTMLElement>('[data-find]');
    if (first) first.click();
    else box.current?.querySelector<HTMLElement>('[data-ask]')?.focus();
  };
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof HTMLElement)) return;
    const stops: (HTMLElement | null)[] = [input.current, ...(box.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];
    const at = stops.indexOf(e.target);
    const to = at < 0 ? undefined : stops[at + (e.key === 'ArrowDown' ? 1 : -1)];
    if (to) { e.preventDefault(); to.focus(); }
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows between the field and the rows inside
    <div ref={box} className={cx(s.finds, onPage && s.onPage)} onKeyDown={walk}>
      <SearchField label={label} placeholder={label} value={value} onChange={onChange} onSubmit={enter} inputRef={input} maxLength={maxLength} width="full" />
      {children}
    </div>
  );
}

export interface AreaFindAskProps {
  /** "Ask AI about my notes". */
  title: string;
  /** The question, as it is sent. */
  question: string;
  /** On its way: a second press does nothing. */
  busy?: boolean;
  onAsk: () => void;
  /** Who can answer: the agent on a computer, or a Bot. */
  who: {
    /** Before the choice, and the name of its window. */
    label: string;
    title: string;
    agents: { heading: string; name: (computer: string) => string; computers: readonly { id: string; name: string; color?: string | null | undefined }[] };
    /** `off`: why it cannot be asked now. */
    bots: { heading: string; list: readonly { id: string; name: string; computer?: string | undefined; off?: string | undefined }[] };
    value: string;
    onChange: (id: string) => void;
  };
}

export function AreaFindAsk({ title, question, busy, onAsk, who }: AreaFindAskProps) {
  const rows: PickRow[] = [
    ...who.agents.computers.map((c): PickRow => ({ id: c.id, name: who.agents.name(c.name), mark: <ComputerLetter name={c.name} color={c.color} />, group: 'agents', groupLabel: who.agents.heading })),
    ...who.bots.list.map((b): PickRow => ({
      id: b.id, name: b.name, mark: <Face kind="bot" name={b.name} />, group: 'bots', groupLabel: who.bots.heading,
      bits: b.computer ? [{ text: b.computer }] : [],
      ...(b.off ? { disabledReason: b.off } : {}),
    })),
  ];
  return (
    <div className={s.ask}>
      <button type="button" className={s.askGo} data-row="" data-ask="" aria-busy={busy || undefined} onClick={() => { if (!busy) onAsk(); }}>
        <span className={s.askSign}>{busy ? <Spinner size="sm" /> : <Icon name="ai" size="sm" />}</span>
        <span className={s.askWords}><b>{title}</b> <bdi>{question}</bdi></span>
        <Icon name="arrow-right" size="sm" className={s.askEnd} />
      </button>
      <div className={s.who}>
        <span>{who.label}</span>
        <Pick label={who.title} size="toolbar" className={s.pick} rows={rows} value={who.value} onChange={who.onChange} plain />
      </div>
    </div>
  );
}

/** A text in pieces; `hit`: one of the words looked for. */
export type FindText = readonly { text: string; hit: boolean }[];

export interface FindRow {
  id: string;
  title: FindText;
  /** The line around the words; without it only the name holds them. */
  line?: FindText | undefined;
  /** Before the line, when it is not the thing's own text: "Comment:". */
  kind?: string | undefined;
  /** Where it stands: "atlas / Work". */
  place: string;
  /** When it changed, finished text. */
  when?: string | undefined;
}

export interface AreaFindsProps {
  /** Said over the finds, and read out when it changes: "12 notes found". */
  said: string;
  rows: readonly FindRow[];
  /** Still looking: with no find yet, lines stand in their place. */
  busy?: boolean;
  /** The open one. */
  current?: string | undefined;
  onOpen: (id: string) => void;
}

const pieces = (text: FindText) => text.map((x, i) => (x.hit ? <mark key={i} className={s.hit}>{x.text}</mark> : x.text));

export function AreaFinds({ said, rows, busy, current, onOpen }: AreaFindsProps) {
  return (
    <>
      {/* The finds change while the caret stays in the field. */}
      <p className={s.count} role="status">{said}</p>
      {busy && !rows.length && <Skeleton variant="rows" rows={3} />}
      {rows.length > 0 && <ul className={s.list}>
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" data-row="" data-find="" className={s.row} aria-current={r.id === current ? 'page' : undefined} onClick={() => onOpen(r.id)}>
              <bdi className={s.title}>{pieces(r.title)}</bdi>{' '}
              {r.line && <span className={s.line}>{r.kind && <span className={s.kind}>{r.kind} </span>}<bdi>{pieces(r.line)}</bdi></span>}{' '}
              <span className={s.place}>
                <bdi>{r.place}</bdi>
                {r.when && <span>{r.when}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>}
    </>
  );
}

export interface AreaFindNotesProps {
  notes: readonly { id: string; text: string; retry?: { label: string; onPress: () => void } | undefined }[];
}

export function AreaFindNotes({ notes }: AreaFindNotesProps) {
  return <>{notes.map((n) => <p key={n.id} className={s.quiet}>{n.text}{n.retry && <> <TextButton literal onPress={n.retry.onPress}>{n.retry.label}</TextButton></>}</p>)}</>;
}
