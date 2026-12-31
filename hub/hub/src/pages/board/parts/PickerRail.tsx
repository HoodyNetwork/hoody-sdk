// The list beside the choices of "Add a tile": every kind with how many it holds. A press goes to that part of the one
// scroll, and the list follows the scroll. A narrow frame draws it as a row of buttons above the choices (board.module.css),
// and the chosen one comes into view there.
//   - A part is an element marked `data-section` in the scrolling box.
//   - A part near the end cannot reach the top: it stays the chosen one until the person moves the scroll. Until then the
//     part also keeps its place while parts above it are still being read and grow.
import { hostEnv } from '@core';
import { PixelSign, type PixelSignName } from '@kit';
import { SoftRow } from '@kit/controls/SoftRow';
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import s from './board.module.css';

export interface RailPart { id: string; label: string; sign: PixelSignName; /** Left out while it is not known. */ count?: number | undefined }

export interface PickerRailProps {
  label: string;
  parts: readonly RailPart[];
  /** The box that scrolls. */
  box: RefObject<HTMLDivElement | null>;
  /** The part being read. */
  at: string | undefined;
  onAt: (id: string) => void;
  /** The part it opens on. */
  start?: string | undefined;
  /** Words are looked for: the parts are finds, and none of them is the one being read. */
  searching: boolean;
}

/** How far down the box a part's top counts as reached. */
const READ_LINE = 0.3;

const partIn = (box: HTMLElement, id: string) => [...box.querySelectorAll<HTMLElement>('[data-section]')].find((x) => x.dataset.section === id);

/** Where the box's content starts: its top edge and its own inset, so a title never touches the edge. */
const topOf = (box: HTMLElement) => box.getBoundingClientRect().top + box.clientTop + (parseFloat(getComputedStyle(box).paddingBlockStart) || 0);

export function PickerRail({ label, parts, box, at, onAt, start, searching }: PickerRailProps) {
  // The part asked for, until the person scrolls by hand.
  const held = useRef<string | undefined>(start);
  const now = useRef({ ids: [] as string[], onAt, searching });
  now.current = { ids: parts.map((x) => x.id), onAt, searching };

  const place = useCallback(() => {
    const el = box.current;
    const part = el && held.current !== undefined ? partIn(el, held.current) : undefined;
    if (!el || !part) return;
    const by = held.current === now.current.ids[0] ? -el.scrollTop : part.getBoundingClientRect().top - topOf(el);
    if (Math.abs(by) > 1) el.scrollTop += by;
  }, [box]);
  const jump = (id: string) => {
    held.current = id;
    if (!searching) onAt(id);
    place();
    // Among finds nothing is kept: the next letter changes what stands there.
    if (searching) held.current = undefined;
  };

  // The part asked for is gone (another computer, or it turned out to hold nothing): the one shown as read is it now.
  const ids = parts.map((x) => x.id).join(' ');
  useLayoutEffect(() => {
    if (searching || held.current === undefined || ids.split(' ').includes(held.current)) return;
    held.current = at;
    place();
  }, [ids, at, searching, place]);

  useEffect(() => {
    const el = box.current;
    // A terminal has no observers and draws no such list.
    if (!el || hostEnv().browserPage !== true || typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
    const read = () => {
      const { ids, onAt: tell, searching: finds } = now.current;
      if (finds || held.current !== undefined || !ids.length) return;
      const line = el.getBoundingClientRect().top + el.clientHeight * READ_LINE;
      const end = el.scrollTop > 0 && el.scrollHeight - el.scrollTop - el.clientHeight <= 1;
      const reached = ids.filter((id) => (partIn(el, id)?.getBoundingClientRect().top ?? Infinity) <= line);
      const id = end ? ids.at(-1) : reached.at(-1) ?? ids[0];
      if (id !== undefined) tell(id);
    };
    const free = () => { held.current = undefined; };
    const byHand = ['wheel', 'touchmove', 'pointerdown'] as const;
    el.addEventListener('scroll', read, { passive: true });
    for (const k of byHand) el.addEventListener(k, free, { passive: true });
    // Any key is by hand, wherever the focus stands: Tab from the list or an arrow in the search goes into the cards, and
    // the scroll with it. (Enter on a button of the list: the key first, then the press that asks for its part.)
    const page = el.ownerDocument;
    page.addEventListener('keydown', free, { passive: true });
    // What is read later grows above the part asked for: the part keeps its place.
    const ro = hostEnv().browserPage === true ? new ResizeObserver(place) : null;
    const watch = () => { ro?.disconnect(); for (const c of el.children) ro?.observe(c); };
    const mo = hostEnv().browserPage === true ? new MutationObserver(watch) : null;
    mo?.observe(el, { childList: true });
    watch();
    return () => {
      el.removeEventListener('scroll', read);
      for (const k of byHand) el.removeEventListener(k, free);
      page.removeEventListener('keydown', free);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [box, place]);

  // It opens on the part asked for; once the words are gone, the list stands again where it was left.
  const last = useRef(at);
  if (!searching) last.current = at;
  useLayoutEffect(() => {
    if (searching) { held.current = undefined; if (box.current) box.current.scrollTop = 0; return; }
    held.current ??= last.current;
    place();
  }, [searching, box, place]);

  return (
    // On a phone it is a row of buttons: the chosen one is seen whole.
    <SoftRow as="nav" className={s.rail} aria-label={label} selector="[aria-current]" {...(searching ? {} : { current: at })}>
      {parts.map((x) => (
        <button key={x.id} type="button" className={s.railPart} aria-current={!searching && x.id === at ? 'true' : undefined} onClick={() => jump(x.id)}>
          <PixelSign name={x.sign} size={24} />
          <span className={s.railName}>{x.label}</span>
          {x.count === undefined ? null : <span className={s.railCount}>{x.count}</span>}
        </button>
      ))}
    </SoftRow>
  );
}
