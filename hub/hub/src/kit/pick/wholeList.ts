// A list shows whole rows only: no name is cut at its lower or upper edge as it opens, or after its rows changed. Measured, because a
// line may wrap and the page may leave less room than the list would like. Where rows go on past an edge, that edge is soft
// (data-more, data-before): the list has Pick's .list, or `softEdges` beside a class of its own.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { afterFrames } from '../overlays/shared';
import { wholeRows } from './pick.pure';
import s from './wholeList.module.css';

export const softEdges = s.soft;

const markMore = (el: HTMLElement) => {
  el.toggleAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  el.toggleAttribute('data-before', el.scrollTop > 4);
};

export interface WholeRows {
  /** One line for each row on show. Its first line is what else the list depends on: the words searched for, the folder, what changes the
   *  room. While that line stays, rows that only join at the end (as one scrolls) move nothing. */
  rows: string;
  /** Finds the headings and rows, in groups or not. */
  isRow: string;
  /** Finds the row to be seen as the list opens and after its rows changed; it may find none. */
  chosen?: string;
  /** The list keeps the room it had: what the last whole row leaves free stays empty under it. */
  steady?: boolean;
}

export function useWholeRows(ref: RefObject<HTMLElement | null>, { rows, isRow, chosen = '[data-hot]', steady = false }: WholeRows): void {
  /** The rows last measured in a list that was too long for its room. */
  const long = useRef<{ list: HTMLElement; rows: string } | null>(null);
  /** Its height as last measured, and how often the room changed since it opened: a phone's keyboard takes half of it and gives it back. */
  const tall = useRef(0);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const list = ref.current;
    if (!list || !steady || typeof ResizeObserver === 'undefined') return undefined;
    // The list's own trimming changes only what is inside its border, so this hears the room alone.
    const ro = new ResizeObserver(() => {
      if (tall.current > 0 && list.offsetHeight > 0 && Math.abs(list.offsetHeight - tall.current) > 1) { long.current = null; setRoom((n) => n + 1); }
    });
    ro.observe(list, { box: 'border-box' });
    return () => ro.disconnect();
  }, [ref, steady]);
  useEffect(() => afterFrames(() => {
    const list = ref.current;
    if (!list) return;
    const was = long.current;
    if (was?.list === list && was.rows !== rows && rows.startsWith(`${was.rows}\n`)) { long.current = { list, rows }; markMore(list); return; }
    long.current = null;
    // The room there is, before anything was trimmed.
    if (steady) list.style.borderBlockEnd = ''; else list.style.maxBlockSize = '';
    tall.current = list.offsetHeight;
    const zero = list.getBoundingClientRect().top - list.scrollTop;
    const pieces = [...list.querySelectorAll<HTMLElement>(isRow)].map((x) => { const b = x.getBoundingClientRect(); return { x, top: Math.round(b.top - zero), bottom: Math.round(b.bottom - zero) }; });
    const full = Math.max(0, ...pieces.map((y) => y.bottom));
    const has = list.clientHeight;
    if (pieces.length > 0 && has > 0 && full > has) {
      const { start, height } = wholeRows(pieces.map((y) => y.top), full, has, pieces.find((y) => y.x.matches(chosen)) ?? null, list.scrollTop);
      // The height before the scroll, which needs its final room. Steady: the free room is a clear border, so the list itself stays as tall
      // as it was, and its soft edge stands where the room ends.
      if (steady) list.style.borderBlockEnd = `${has - height}px solid transparent`; else list.style.maxBlockSize = `${height}px`;
      list.scrollTop = start;
      long.current = { list, rows };
    }
    markMore(list);
  }), [ref, rows, isRow, chosen, steady, room]);
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const onScroll = () => markMore(list);
    list.addEventListener('scroll', onScroll, { passive: true });
    return () => list.removeEventListener('scroll', onScroll);
  }, [ref, rows]);
}
