// The edge of a message box that a person drags to make it higher or lower. It is the side the box grows to: the top one under a chat, the
// lower one where the box stands at the head of a page (New chat). At rest there is only the box's own line; a short grip shows on it while
// the mouse is on the box. A double click, or Enter, gives the box back to its words. The height itself: boxHeight.ts.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useHoverTip } from '../overlays/hoverTip';
import { useStrings } from '../strings';
import { boxHeight, heightsOf, setBoxHeight, type BoxSide } from './boxHeight';
import strings from './Conversation.strings.en.json';
import s from './boxEdge.module.css';

/** One line of words. */
const STEP = 24;

/** Gives the box a height within its limits. One that is at the upper limit, or that long words have made higher than that, is as it `was`
 *  when it is pulled higher still. */
function give(from: number, to: number, { least, most }: { least: number; most: number }, was: number): void {
  setBoxHeight(to === from || (to > from && from >= most) ? was : Math.min(most, Math.max(least, to)));
}

export interface BoxEdgeProps {
  input: RefObject<HTMLTextAreaElement | null>;
  at: BoxSide;
  /** The height chosen, 0 while the box grows by itself. */
  own: number;
}

export function BoxEdge({ input, at, own }: BoxEdgeProps) {
  const t = useStrings(strings);
  const { on, tip } = useHoverTip<HTMLDivElement>(t('agent.boxEdgeTip'));
  const drag = useRef<{ y: number; from: number; least: number; most: number; was: number } | null>(null);
  const [held, setHeld] = useState(false);
  const [is, setIs] = useState({ now: 0, least: 0, most: 0 });
  // Asked when the edge is reached and after each change (once the box has its new height): a box that grows as one types tells nobody.
  const read = useCallback(() => {
    const el = input.current;
    if (el) setIs({ now: el.offsetHeight, ...heightsOf(el, at) });
  }, [input, at]);
  useEffect(read, [read, own]);
  const up = at === 'top' ? 1 : -1;

  const start = (e: PointerEvent<HTMLDivElement>) => {
    const el = input.current;
    if (e.button !== 0 || !el) return;
    drag.current = { y: e.clientY, from: el.offsetHeight, ...heightsOf(el, at), was: boxHeight() };
    e.currentTarget.setPointerCapture(e.pointerId);
    setHeld(true);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) give(d.from, d.from + (d.y - e.clientY) * up, d, d.was);
  };
  // A cancelled or lost pointer ends the drag too, or the next move with no button down would still resize.
  const stop = () => { drag.current = null; setHeld(false); };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = input.current;
    if (!el || e.altKey || e.ctrlKey || e.metaKey) return;
    const from = el.offsetHeight, ends = heightsOf(el, at), was = boxHeight();
    const step = e.key === 'ArrowUp' ? up : e.key === 'ArrowDown' ? -up : 0;
    if (step !== 0) give(from, from + step * STEP, ends, was);
    else if (e.key === 'Home') setBoxHeight(ends.least);
    else if (e.key === 'End') give(from, Infinity, ends, was);
    else if (e.key === 'Enter') setBoxHeight(0);
    else return;
    e.preventDefault();
  };
  return (
    <>
      {/* A focusable separator is the ARIA window-splitter pattern; jsx-a11y does not know it. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        {...on}
        className={s.edge}
        data-at={at}
        data-held={held ? '' : undefined}
        role="separator"
        aria-orientation="horizontal"
        aria-label={t('agent.boxEdge')}
        aria-valuemin={is.least}
        aria-valuemax={Math.max(is.most, is.now)}
        aria-valuenow={is.now}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- as above
        tabIndex={0}
        onFocus={read}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        // A drag selects no words, and who is writing goes on writing.
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onDoubleClick={() => setBoxHeight(0)}
      />
      {!held && tip}
    </>
  );
}
