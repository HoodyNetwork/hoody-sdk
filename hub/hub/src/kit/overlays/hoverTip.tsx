// More about words that are no control (the full date of "5 minutes ago"): a resting mouse shows it in the kit's own tip, in
// place of the browser's yellow `title`. Nothing is mounted until then, so a long list pays for no tip. A screen reader gets
// the same words as the description of the element. For a control or a word that opens something, use Tooltip or InfoTip.
import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Tooltip as AriaTooltip, TooltipTriggerStateContext } from 'react-aria-components';
import { useTooltipTriggerState } from 'react-stately/useTooltipTriggerState';
import { TOOLTIP_DELAY_MS } from '../controls/Button.pure';
import btn from '../controls/Button.module.css';
import './tipStyle.css';

export interface HoverTip<E extends HTMLElement> {
  /** Spread on the element. */
  on: { ref: RefObject<E | null>; onPointerEnter?: (e: PointerEvent) => void; onPointerLeave?: () => void; onPointerDown?: (e: PointerEvent) => void; onClick?: () => void; 'aria-description'?: string };
  /** Drawn beside it. */
  tip: ReactNode;
}

/** On the element while the mouse is on it: a cut table cell around it takes its own `title` away (kit/data/clipTitle.ts), so
 *  two tips never show at once. */
const RESTING = 'data-hover-tip';

/** Inside one of these a tap does what that does, and shows no tip (as titleTips.ts). */
const PRESSES = 'a, button, summary, label, [role="button"], [role="link"], [role="option"], [role^="menuitem"], [role="tab"], [role="row"]';

/** The tip itself. The library takes its state from a trigger; there is none here, so it is given. */
function Tip({ of, words, close }: { of: RefObject<HTMLElement | null>; words: string; close: () => void }) {
  const state = useTooltipTriggerState({ isOpen: true, onOpenChange: (open) => { if (!open) close(); } });
  useEffect(() => {
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [close]);
  return (
    <TooltipTriggerStateContext.Provider value={state}>
      <AriaTooltip triggerRef={of} placement="top" offset={8} className={btn.tooltip ?? ''}>{words}</AriaTooltip>
    </TooltipTriggerStateContext.Provider>
  );
}

/** The tip's clock. A press or a key ends it, also before the tip shows: a button pressed at once must not get a tip over what
 *  it opened. */
function useClock() {
  const [phase, setPhase] = useState<'off' | 'waits' | 'open'>('off');
  const [acts] = useState(() => ({ start: () => setPhase('waits'), show: () => setPhase('open'), stop: () => setPhase('off') }));
  useEffect(() => {
    if (phase === 'off') return;
    const timer = phase === 'waits' ? window.setTimeout(() => setPhase('open'), TOOLTIP_DELAY_MS) : undefined;
    window.addEventListener('keydown', acts.stop, true);
    window.addEventListener('pointerdown', acts.stop, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', acts.stop, true);
      window.removeEventListener('pointerdown', acts.stop, true);
    };
  }, [phase, acts]);
  return { open: phase === 'open', ...acts };
}

/** `host`: the element can stand inside a link or a button. The tip then shows also while that has the keyboard's focus, so the
 *  element needs no tab stop of its own. */
export function useHoverTip<E extends HTMLElement>(words: string | undefined, { host = false }: { host?: boolean } = {}): HoverTip<E> {
  const ref = useRef<E>(null);
  const { open, start, show: showNow, stop } = useClock();
  const finger = useRef(false);
  useEffect(() => {
    const at = host && words ? ref.current?.closest<HTMLElement>('a[href], button') : null;
    if (!at) return;
    const show = () => { if (at.matches(':focus-visible')) start(); };
    at.addEventListener('focus', show);
    at.addEventListener('blur', stop);
    return () => {
      at.removeEventListener('focus', show);
      at.removeEventListener('blur', stop);
    };
  }, [host, words, start, stop]);
  if (!words) return { on: { ref }, tip: null };
  return {
    on: {
      ref,
      'aria-description': words,
      onPointerEnter: (e) => {
        if (e.pointerType !== 'mouse') return;
        ref.current?.setAttribute(RESTING, '');
        start();
      },
      onPointerLeave: () => {
        ref.current?.removeAttribute(RESTING);
        stop();
      },
      // A finger has no rest: its tap shows the words, until the next tap or a scroll.
      onPointerDown: (e) => { finger.current = e.pointerType === 'touch'; },
      onClick: () => { if (finger.current && !ref.current?.closest(PRESSES)) showNow(); },
    },
    tip: open && <Tip of={ref} words={words} close={stop} />,
  };
}
