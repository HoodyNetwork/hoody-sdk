// Re-measuring what the Board draws without a timer (the Hub's kit ways: no raw interval). A measure runs at once, then at
// most once a frame after anything that can move what it measures: a scroll anywhere (captured), a window or visual
// viewport resize (the phone keyboard), the end of a transition or animation (the Ask dock sliding in), a size change of
// the elements it names, a change inside the elements it names (a card drawn late in its tile), a change of `rev` (the
// caller's own state), and a call of the `poke` it returns (DockWatch pokes on every change of the Ask dock).
import { useAskDock, type AskDock } from '@kit';
import { useCallback, useEffect, useRef } from 'react';

export interface LayoutWatched {
  /** Elements whose size changes re-run the measure (looked up again on each run, so one drawn later is watched). */
  readonly sized?: () => readonly Element[];
  /** Elements whose content changes re-run it (their subtree: a card drawn, removed or restyled inside a tile). */
  readonly content?: () => readonly Element[];
}

const EVENTS = ['scroll', 'transitionend', 'animationend'] as const;
const same = (a: ReadonlySet<Element>, b: ReadonlySet<Element>) => a.size === b.size && [...a].every((x) => b.has(x));

/**
 * Tells `onChange` the Ask dock's state on every change of it (open, width), and nothing else: it draws nothing, so the
 * dock's edge dragged (a width a frame) draws only this, never the Board around it. Its caller pokes its measures.
 */
export function DockWatch({ onChange }: { onChange: (dock: AskDock) => void }): null {
  const d = useAskDock();
  const tell = useRef(onChange);
  tell.current = onChange;
  const now = useRef(d);
  now.current = d;
  // The draft too: Show leaves a dock open while it holds a start not taken yet.
  useEffect(() => { tell.current(now.current); }, [d.isOpen, d.width, d.draft]);
  return null;
}

/** Runs `measure` while `on` (see the file comment); returns `poke`, which runs it on the next frame. */
export function useLayoutWatch(on: boolean, rev: string, measure: () => void, watched: LayoutWatched = {}): () => void {
  const now = useRef({ measure, watched });
  now.current = { measure, watched };
  const pokeRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    let sized = new Set<Element>();
    let content = new Set<Element>();
    const later = () => {
      if (!frame) frame = requestAnimationFrame(run);
    };
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(later) : null;
    const changes = typeof MutationObserver === 'function' ? new MutationObserver(later) : null;
    function run() {
      frame = 0;
      now.current.measure();
      // Only new elements are observed (a ResizeObserver reports each once when observed), so watching never loops.
      const s = new Set(now.current.watched.sized?.() ?? []);
      for (const el of sized) if (!s.has(el)) sizes?.unobserve(el);
      for (const el of s) if (!sized.has(el)) sizes?.observe(el);
      sized = s;
      const c = new Set(now.current.watched.content?.() ?? []);
      if (!same(c, content)) {
        changes?.disconnect();
        for (const el of c) changes?.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'inert'] });
        content = c;
      }
    }
    pokeRef.current = later;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    window.addEventListener('resize', later);
    vv?.addEventListener('resize', later);
    vv?.addEventListener('scroll', later);
    for (const e of EVENTS) document.addEventListener(e, later, { capture: true, passive: true });
    run();
    return () => {
      pokeRef.current = () => undefined;
      if (frame) cancelAnimationFrame(frame);
      sizes?.disconnect();
      changes?.disconnect();
      window.removeEventListener('resize', later);
      vv?.removeEventListener('resize', later);
      vv?.removeEventListener('scroll', later);
      for (const e of EVENTS) document.removeEventListener(e, later, { capture: true });
    };
  }, [on, rev]);
  return useCallback(() => pokeRef.current(), []);
}
