// The one handle between two panes measured in pixels (the list beside a detail, an inspector, the AI rail), and the
// remembered width behind it. kit Splitter (percentages, the board's panes) is a different tool.
import { type KeyboardEvent, type PointerEvent, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../controls/Button';
import { useStoredPaneWidth, type PaneRange } from './paneWidth';
import s from './PaneSeparator.module.css';

export type { PaneRange } from './paneWidth';

const STEP = 16;

/** A pane's width, remembered on this device under `hub.v3.pane.<key>.<kind>`; a stored value outside the range reads as
 *  the default, and another key or kind reads its own width (paneWidth.ts, shared with the terminal). */
export function usePaneWidth(key: string | undefined, kind: string, range: PaneRange): [number, (w: number) => void] {
  return useStoredPaneWidth(key, kind, range);
}

/** An element's content width while `on` (undefined before it is measured or without ResizeObserver). */
export function useElementWidth(ref: RefObject<HTMLElement | null>, on: boolean): number | undefined {
  const [w, setW] = useState<number>();
  const [el, setEl] = useState<HTMLElement | null>(null);
  // A ref holds no signal: the element can come after the first commit, or be replaced, so each commit looks.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs each commit on purpose; the same element is no update, so it settles at once
  useLayoutEffect(() => setEl(on ? ref.current : null));
  useLayoutEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const put = () => setW(el.clientWidth);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return w;
}

export interface PaneSeparatorProps {
  /** The drawn width, which is what keys, a drag and ARIA work from: a stored width wider than the room never makes it lag. */
  value: number;
  /** Permitted adjustment range. */
  range: PaneRange;
  /** Receive the next value after a user edit. */
  onChange: (w: number) => void;
  /** 1: the pane is on the handle's start side; -1: on its end side. */
  dir: 1 | -1;
  /** Label that identifies this control. */
  label: string;
  /** Extra class for the component root. */
  className?: string;
  /** 2: the pane stands around its middle and grows on both sides, so its edge stays under the pointer. */
  gain?: 1 | 2;
  /** The other edge of such a pane: for the pointer only, one of the two is enough for the keyboard and a screen reader. */
  mirror?: boolean;
  /** A drag began (true) or ended (false). */
  onDrag?: (on: boolean) => void;
}

/** A focusable window splitter: drag, ←/→ in 16 px steps, Home and End, Enter and double-click reset. */
export function PaneSeparator({ value, range, onChange, dir, label, className, gain = 1, mirror, onDrag }: PaneSeparatorProps) {
  const drag = useRef<{ x: number; w: number } | null>(null);
  const clamp = (w: number) => Math.min(range.max, Math.max(range.min, w));
  const rtl = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // Only the primary button drags (a right press opens the menu, a middle press scrolls).
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, w: value };
    e.currentTarget.setPointerCapture(e.pointerId);
    onDrag?.(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onChange(clamp(drag.current.w + (e.clientX - drag.current.x) * dir * gain * rtl()));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    stop();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  // A cancelled or lost pointer ends the drag too, or the next move with no button down would still resize.
  const stop = () => {
    if (drag.current) onDrag?.(false);
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (k !== 0) onChange(clamp(value + k * STEP * dir * rtl()));
    else if (e.key === 'Enter') onChange(range.def);
    else if (e.key === 'Home') onChange(range.min);
    else if (e.key === 'End') onChange(range.max);
    else return;
    e.preventDefault();
  };
  return (
    // A focusable separator is the ARIA window-splitter pattern; jsx-a11y does not know it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      className={cx(s.handle, className)}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={Math.round(value)}
      aria-hidden={mirror}
      tabIndex={mirror ? -1 : 0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={onKeyDown}
      onDoubleClick={() => onChange(range.def)}
    />
  );
}
