// A row of things of one kind with a "+" after the last: the person's own terminals beside a chat, and every other place where one terminal,
// browser or desktop is not enough. The row knows names and numbers only; the page opens, reads and draws.
//
//   - The "+" opens a menu: a new one first, then those that already run on the computer, so nothing is opened twice.
//   - Closing takes a tab out of the row and never ends what runs in it, as on the Board: the x says so, and Undo puts it back.
//   - Many tabs shrink first; those that no longer fit wait behind "3 more". The one in front always stands in the row.
//   - Keys on a tab: arrows, Home and End walk, Enter opens, F2 (or a double press) renames, Delete closes.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BareButton } from '../../../controls/BareButton';
import { Button, IconButton } from '../../../controls/Button';
import { isOwnEnter } from '../../../forms/ime';
import { Icon } from '../../../icons';
import { ActionMenu, Tooltip } from '../../../overlays/Overlays';
import { useStrings } from '../../../strings';
import { NAME_MAX } from './useOwn';
import strings from './more.strings.en.json';
import s from './more.module.css';

export interface RunningOne { readonly n: number; readonly fact?: string | undefined }
export interface MoreRowProps {
  label: string;
  /** What stands before the person's own ("The agent ran 12"). */
  first?: { label: ReactNode; on: boolean; onPick: () => void } | undefined;
  /** `short`: what stands for the name where many share the row ("13"). */
  tabs: readonly { readonly n: number; readonly name: string; readonly short?: string | undefined }[];
  /** The number in front; undefined while `first` is. */
  front: number | undefined;
  onPick: (n: number) => void;
  onRename: (n: number, name: string) => void;
  /** Left out: this row's last one stays. */
  onClose?: ((n: number) => void) | undefined;
  words: { add: string; running: string; none: string; reading: string; failed: string };
  /** The "+": a new one, and what runs on the computer now, read when the menu opens. Left out: no "+". */
  more?: { onNew: () => void; running: (signal: AbortSignal) => Promise<readonly RunningOne[]>; /** The last row: really ends the one in front; the page asks first. */ end?: { label: string; onEnd: () => void } | undefined };
  /** One that runs already, chosen from the menu: it comes into the row. */
  onOpen: (n: number) => void;
  nameOf: (n: number) => string;
}

/** The room of a tab with its whole name; where that is not there, the others show their short form and only the one in front its name. Then
 *  the room that name takes, a short one, and the word "3 more". */
const TAB_MIN = 104;
const FRONT = 124;
const SHORT = 38;
const MORE = 76;

export function MoreRow({ label, first, tabs, front, onPick, onRename, onClose, words, more, onOpen, nameOf }: MoreRowProps) {
  const t = useStrings(strings);
  const row = useRef<HTMLDivElement>(null), lead = useRef<HTMLButtonElement>(null);
  const [fits, setFits] = useState(tabs.length);
  const [tight, setTight] = useState(false);
  const count = tabs.length, hasFirst = first !== undefined;
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return undefined;
    const measure = () => {
      const room = el.clientWidth - (lead.current ? lead.current.offsetWidth + 12 : 0) - 36;
      // Hidden: what was measured stays, so nothing jumps when the panel comes back.
      if (el.clientWidth === 0) return;
      setTight(room < count * TAB_MIN);
      setFits(room >= Math.min(count * TAB_MIN, FRONT + (count - 1) * SHORT) ? count : Math.max(1, 1 + Math.floor((room - MORE - FRONT) / SHORT)));
    };
    // Another number of tabs, and no room known to count with: none waits behind "more" until it is measured.
    if (el.clientWidth === 0) { setTight(false); setFits(count); }
    else measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (lead.current) ro.observe(lead.current);
    return () => ro.disconnect();
  }, [count, hasFirst]);
  // The one in front takes the last place where it would wait behind "more".
  const at = tabs.findIndex((x) => x.n === front);
  const shown = at >= fits ? [...tabs.slice(0, fits - 1), tabs[at]!] : tabs.slice(0, fits);
  const rest = tabs.filter((x) => !shown.includes(x));

  const [editing, setEditing] = useState<number | null>(null);
  const focus = (n: number) => requestAnimationFrame(() => row.current?.querySelector<HTMLElement>(`[data-more-n="${n}"]`)?.focus());
  const endEdit = (n: number, name: string | null) => { setEditing(null); if (name !== null) onRename(n, name); };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const own = (e.target as HTMLElement).dataset.moreN;
    if (own === undefined) return;
    const n = Number(own);
    if (e.key === 'F2' && n) { e.preventDefault(); setEditing(n); return; }
    if (e.key === 'Delete' && n && onClose) { e.preventDefault(); const i = tabs.findIndex((x) => x.n === n), next = tabs[i + 1] ?? tabs[i - 1]; onClose(n); focus(next?.n ?? 0); return; }
    const all = [...(row.current?.querySelectorAll<HTMLElement>('[data-more-n]') ?? [])];
    const i = all.indexOf(e.target as HTMLElement), rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? i + 1 : e.key === (rtl ? 'ArrowRight' : 'ArrowLeft') ? i - 1 : -1;
    if (to < 0 || !all[to]) return;
    e.preventDefault();
    all[to].focus();
  };

  const [menu, setMenu] = useState(false);
  const [found, setFound] = useState<readonly RunningOne[] | 'reading' | 'failed'>('reading');
  const read = useRef(more?.running);
  useEffect(() => { read.current = more?.running; });
  useEffect(() => {
    if (!menu || !read.current) return undefined;
    const ac = new AbortController();
    setFound('reading');
    read.current(ac.signal).then((x) => { if (!ac.signal.aborted) setFound(x); }, () => { if (!ac.signal.aborted) setFound('failed'); });
    return () => ac.abort();
  }, [menu]);
  const others = typeof found === 'string' ? [] : found.filter((x) => !tabs.some((y) => y.n === x.n));
  const say = found === 'reading' ? words.reading : found === 'failed' ? words.failed : others.length === 0 ? words.none : '';

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys belong to the tabs inside
    <div ref={row} className={s.row} role="group" aria-label={label} onKeyDown={keys}>
      {first && <button ref={lead} type="button" data-more-n="0" className={s.first} aria-pressed={first.on} onClick={first.onPick}>{first.label}</button>}
      {shown.map((x) => (
        <span key={x.n} className={s.tab} data-on={x.n === front || undefined} data-short={(tight && x.n !== front) || undefined}>
          {editing === x.n
            ? <Rename name={x.name} label={t('rename', { name: x.name })} onEnd={(name, back) => { endEdit(x.n, name); if (back) focus(x.n); }} />
            : <Tooltip content={x.name}><button type="button" data-more-n={x.n} className={s.name} aria-pressed={x.n === front} aria-keyshortcuts={onClose ? 'F2 Delete' : 'F2'} onClick={() => onPick(x.n)} onDoubleClick={() => setEditing(x.n)} aria-label={x.name}><bdi>{tight && x.n !== front ? (x.short ?? x.name) : x.name}</bdi></button></Tooltip>}
          {onClose && editing !== x.n && <Tooltip content={t('close', { name: x.name })}><BareButton tabIndex={-1} className={s.close} aria-label={t('close', { name: x.name })} onClick={() => onClose(x.n)}><Icon name="x" size="sm" /></BareButton></Tooltip>}
        </span>
      ))}
      {rest.length > 0 && (
        <ActionMenu label={t('moreName', { n: rest.length })} trigger={<Button size="sm" variant="ghost">{t('more', { n: rest.length })}</Button>}
          items={rest.map((x) => ({ id: String(x.n), label: x.name, onAction: () => onPick(x.n) }))} />
      )}
      {more && <ActionMenu label={t('add')} trigger={<IconButton size="sm" icon="plus" label={t('add')} />} placement="bottom start" isOpen={menu} onOpenChange={setMenu} items={[
        { id: 'new', label: words.add, icon: 'plus', onAction: more.onNew },
        { id: 'running', label: words.running, items: say ? [{ id: 'say', label: say, isDisabled: true, onAction: () => undefined }] : others.map((x) => ({ id: `n${x.n}`, label: nameOf(x.n), ...(x.fact ? { description: x.fact } : {}), onAction: () => onOpen(x.n) })) },
        ...(more.end ? [{ id: 'end', label: more.end.label, icon: 'stop' as const, tone: 'danger' as const, onAction: more.end.onEnd }] : []),
      ]} />}
    </div>
  );
}

function Rename({ name, label, onEnd }: { name: string; label: string; onEnd: (name: string | null, back: boolean) => void }) {
  const el = useRef<HTMLInputElement>(null), done = useRef(false);
  useEffect(() => { el.current?.focus(); el.current?.select(); }, []);
  const end = (v: string | null, back: boolean) => { if (done.current) return; done.current = true; onEnd(v === name ? null : v, back); };
  return (
    <input ref={el} type="text" className={s.rename} aria-label={label} defaultValue={name} maxLength={NAME_MAX}
      onBlur={(e) => end(e.target.value, false)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (isOwnEnter(e)) end(e.currentTarget.value, true);
        else if (e.key === 'Escape') end(null, true);
      }} />
  );
}
