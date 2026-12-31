// Outline: the person's own requests in a chat, each with where it stands, to jump to. A thin column in the free margin
// beside the conversation where there is one; else closed, and the chat's menu opens it on the conversation's upper edge (OUTLINE_SHOW).
// It also switches the conversation between all of it and its results only.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { IconButton } from '../controls/Button';
import { formatTime } from '../format';
import { readPaneFlag, writePaneFlag } from '../layouts/paneWidth';
import { useElementWidth } from '../layouts/PaneSeparator';
import { useStrings } from '../strings';
import { Lamp, type LampState } from './Lamp';
import { CHAT_NORMAL, useChatWidth } from './width/chatWidth';
import type { AskState } from './outline.pure';
import strings from './chat.strings.en.json';
import s from './outline.module.css';

/** Asks the open chat for its outline (where it stands as a column already, nothing changes). */
export const OUTLINE_SHOW = 'chat-outline-show';
/** Whether a chat is open that has an outline and no room for its column, or has it put away: its menu then offers it. */
export const outlineHides = (): boolean => {
  const el = document.querySelector('[data-outline]');
  return !!el && getComputedStyle(el).visibility === 'hidden';
};

let hides = false;
const heard = new Set<() => void>();
const tellHides = () => {
  const now = outlineHides();
  if (now === hides) return;
  hides = now;
  heard.forEach((f) => f());
};
const hear = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** outlineHides for a menu whose entries are made before it opens. */
export const useOutlineHides = (): boolean => useSyncExternalStore(hear, () => hides, () => false);

// Put away by the person: one choice for every chat, kept in this browser like a folded pane.
const AWAY = 'chat.outline';
let away: boolean | null = null;
const moved = new Set<() => void>();
const isAway = () => (away ??= readPaneFlag(AWAY, 'fold'));
const putAway = (on: boolean) => { away = on; writePaneFlag(AWAY, 'fold', on); moved.forEach((f) => f()); };
const hearAway = (f: () => void) => { moved.add(f); return () => { moved.delete(f); if (moved.size === 0) away = null; }; };

export interface OutlineItem { key: string; text: string; /** How its answer starts, beside a request too short to say what it was about. */ answer?: string; state: AskState; at: number }

const LAMP: Partial<Record<AskState, LampState>> = { needs: 'needs', running: 'working', failed: 'failed' };

const sectionOf = (log: HTMLElement, key: string): HTMLElement | undefined =>
  Array.from(log.querySelectorAll<HTMLElement>('[data-ask-key]')).find((x) => x.getAttribute('data-ask-key') === key);

/** Which request is being read: the last one whose turn starts above the log's upper third. */
function useReading(log: RefObject<HTMLElement | null>, items: readonly OutlineItem[]): string {
  const [now, setNow] = useState('');
  const keys = items.map((x) => x.key).join(' ');
  useEffect(() => {
    const el = log.current;
    if (!el) return undefined;
    const read = () => {
      const top = el.getBoundingClientRect().top;
      const all = Array.from(el.querySelectorAll<HTMLElement>('[data-ask-key]'));
      let hit = all[0];
      for (const x of all) if (x.getBoundingClientRect().top <= top + el.clientHeight / 3) hit = x;
      // At the very end the newest one is meant, however short it is.
      if (el.scrollHeight - el.clientHeight - el.scrollTop <= 2 && el.scrollTop > 0) hit = all.at(-1);
      setNow(hit?.getAttribute('data-ask-key') ?? '');
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => { el.removeEventListener('scroll', read); ro?.disconnect(); };
  }, [log, keys]);
  return now;
}

export function Outline({ log, items, short, onShort, onJump }: { log: RefObject<HTMLElement | null>; items: readonly OutlineItem[]; short: boolean; onShort: (on: boolean) => void; /** An entry was pressed: the log goes there. */ onJump?: () => void }) {
  const t = useStrings(strings);
  const now = useReading(log, items);
  const [open, setOpen] = useState(false);
  // Put away, the column leaves only its button; opened from the menu it stands there until a request is chosen.
  const folded = useSyncExternalStore(hearAway, isAway, () => false);
  const shown = open || !folded;
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OUTLINE_SHOW, show);
    return () => window.removeEventListener(OUTLINE_SHOW, show);
  }, []);
  const some = items.length > 0;
  // A column the person made wide leaves less margin than the look does where the outline first stands in it (1040 px): it folds away.
  const box = useMemo<RefObject<HTMLElement | null>>(() => ({ get current() { return root.current?.parentElement ?? null; } }), []);
  const room = useElementWidth(box, some), column = useChatWidth();
  const tight = room !== undefined && column > CHAT_NORMAL && (room - column) / 2 < (1040 - CHAT_NORMAL) / 2;
  useEffect(() => {
    const box = root.current?.parentElement;
    tellHides();
    const ro = box && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(tellHides) : null;
    if (box) ro?.observe(box);
    // Gone with this chat: asked again once it has left the page.
    return () => { ro?.disconnect(); setTimeout(tellHides); };
  }, [open, some, folded, tight]);
  // Opened from the menu, the keyboard goes to the request being read.
  useEffect(() => { if (open) (root.current?.querySelector<HTMLElement>('[aria-current]') ?? root.current?.querySelector('button'))?.focus({ preventScroll: true }); }, [open]);
  const here = items.find((x) => x.key === now) ?? items[0];
  // The entry being read stays in sight in a long outline.
  useEffect(() => {
    const el = list.current;
    if (!el) return undefined;
    const bring = () => {
      const on = el.querySelector<HTMLElement>('[aria-current]');
      if (!on || el.scrollHeight <= el.clientHeight) return;
      const a = el.getBoundingClientRect(), b = on.getBoundingClientRect();
      if (b.top < a.top || b.bottom > a.bottom) el.scrollTop += (b.top + b.bottom - a.top - a.bottom) / 2;
    };
    bring();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(bring);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [now, open, folded, items.length]);
  if (!here) return null;
  const leave = () => {
    setOpen(false);
    const el = log.current;
    // Not every browser lets a log that only scrolls take the focus by itself.
    if (el && !el.hasAttribute('tabindex')) el.tabIndex = -1;
    el?.focus({ preventScroll: true });
  };
  const jump = (key: string) => {
    const el = log.current, to = el && sectionOf(el, key);
    onJump?.();
    // A log with a head over its text says how much of its top that takes (scroll-margin).
    if (el && to) el.scrollTop += to.getBoundingClientRect().top - el.getBoundingClientRect().top - Math.max(20, Number.parseFloat(getComputedStyle(to).scrollMarginBlockStart) || 0);
    leave();
  };
  return (
    // Escape closes it where it was opened over the conversation.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <nav ref={root} className={s.outline} aria-label={t('outline.label')} data-outline="" data-tight={tight ? '' : undefined} data-open={open ? '' : undefined} data-away={shown ? undefined : ''} onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); leave(); } }}>
      <div className={s.head}>
        {/* The same button in the same place hides the column and brings it back. */}
        <span className={s.fold}><IconButton icon="sidebar-left" size="sm" label={shown ? t('outline.hide') : t('outline.show')} aria-expanded={shown} onPress={() => { setOpen(false); putAway(shown); }} /></span>
        <span className={s.title}>{t('outline.title')}</span>
        <span className={s.view} role="group" aria-label={t('outline.view')}>
          <button type="button" aria-pressed={!short} onClick={() => onShort(false)}>{t('outline.full')}</button>
          <button type="button" aria-pressed={short} onClick={() => onShort(true)}>{t('outline.results')}</button>
        </span>
        <span className={s.close}><IconButton icon="x" size="sm" label={t('outline.close')} onPress={leave} /></span>
      </div>
      <ol ref={list} className={s.list}>
        {items.map((x) => {
          const lamp = LAMP[x.state];
          return (
            <li key={x.key}>
              <button type="button" className={s.entry} aria-current={x.key === here.key ? 'true' : undefined} onClick={() => jump(x.key)} data-tip={x.answer ?`${x.text}\n${x.answer}` : x.text}>
                <span className={s.text}>{x.text}</span>
                {x.answer && <span className={s.answer}>{x.answer}</span>}
                {/* Done is the rule and needs no sign; what is not done says so in words. */}
                {x.state !== 'done' ? <span className={s.meta} data-state={x.state}>{lamp && <Lamp state={lamp} />}{t(`outline.state.${x.state}`)}</span>
                  : x.at > 0 ? <span className={s.meta}>{formatTime(x.at)}</span> : null}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
