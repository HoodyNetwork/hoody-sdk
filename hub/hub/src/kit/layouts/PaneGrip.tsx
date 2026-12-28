// The grip on the line between two panes: seen before the pointer is on it, a press folds or shows the pane, a drag that
// starts on it sets the width as the line itself does (PaneSeparator). It is at least 24 px wide to press and reaches over the
// free start of the pane after it, never over the scrollbar of the pane before it.
import { type PointerEvent, useEffect, useRef } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { Icon } from '../icons';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Tooltip } from '../overlays/Popover';
import type { PaneRange } from './paneWidth';
import s from './PaneSeparator.module.css';

export interface PaneGripProps {
  /** Its words: what a press does ("Hide list", "Show list"). */
  label: string;
  /** Shorter words for the hint, where it would lie over the text beside it. */
  hint?: string;
  /** The pane is folded away. */
  folded: boolean;
  /** Folds or shows it. */
  onToggle: () => void;
  /** The key that does the same. */
  shortcut?: string;
  /** 1: the pane is on the grip's start side; -1: on its end side. */
  dir: 1 | -1;
  /** The drawn width, in px. Without `onChange` (or folded) the grip takes a press only. */
  value?: number;
  /** The width's limits. */
  range?: PaneRange;
  /** What a drag sets. */
  onChange?: (w: number) => void;
  /** Its line starts under a detail's header and tabs: the grip then stands level with the list's. */
  underTabs?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** Less than this is a press with an unsteady hand, not a drag. */
const DRAG_FROM = 4;

/** Folds a pane, shows it again, and drags its width. */
export function PaneGrip({ label, hint = label, folded, onToggle, shortcut, dir, value, range, onChange, underTabs, className }: PaneGripProps) {
  const guarded = useDisabledPressRef<HTMLButtonElement>();
  const dragged = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const width = value !== undefined && range && onChange ? { value, range, onChange } : undefined;
  const now = useRef(width);
  now.current = width;
  const onPointerDown = (e: PointerEvent<HTMLSpanElement>) => {
    dragged.current = false;
    const from = now.current;
    if (e.button !== 0 || folded || !from) return;
    stop.current?.();
    const x = e.clientX;
    const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
    const move = (m: globalThis.PointerEvent) => {
      if (!dragged.current && Math.abs(m.clientX - x) < DRAG_FROM) return;
      dragged.current = true;
      const r = now.current?.range ?? from.range;
      now.current?.onChange(Math.min(r.max, Math.max(r.min, from.value + (m.clientX - x) * dir * rtl)));
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stop.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    stop.current = end;
  };
  const press = () => {
    // The release of a drag is no press.
    if (dragged.current) dragged.current = false;
    else onToggle();
  };
  // `dir` is the pane's side, not the text's direction: right to left the Icon turns its chevron itself.
  const toEnd = (dir === 1) === folded;
  return (
    <span className={cx(s.grip, className)} data-folded={folded || undefined} data-under-tabs={underTabs || undefined} data-at-end={(folded && dir === -1) || undefined} onPointerDownCapture={onPointerDown}>
      {/* Towards the pane it folds, never over what one reads or is asked beside it; at the window's end there is only above. */}
      <Tooltip content={hint} shortcut={shortcut} placement={dir === 1 ? 'start' : folded ? 'top' : 'end'}>
        <AriaButton ref={guarded} className={s.gripButton} aria-label={label} aria-expanded={!folded} onPress={press}>
          <span className={s.gripPlate}>
            <Icon name={toEnd ? 'chevron-right' : 'chevron-left'} size="sm" />
          </span>
        </AriaButton>
      </Tooltip>
    </span>
  );
}
