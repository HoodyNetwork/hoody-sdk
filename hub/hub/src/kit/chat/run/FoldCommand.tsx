// A command that is set up somewhere (a hook), on one line: what the line cannot show opens in place on a press. One that fits is plain
// words, no button. FoldCommand.term.tsx is the terminal's. A command that ran is a RunRow.
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { cx } from '../../controls/Button';
import s from './run.module.css';

export interface FoldCommandProps {
  /** The command as it is shown, hidden characters already marked. */
  text: string;
  /** The same as drawn, when it is more than its text (places where a long path may break). */
  children?: ReactNode;
  /** Small, muted and of one width, under words that say what it does. Without it, it has the face of its place. */
  quiet?: boolean | undefined;
  /** It stands in the name of a list row. In the terminal that is one line high, so there it is words alone. */
  inList?: boolean | undefined;
}

export function FoldCommand({ text, children = text, quiet }: FoldCommandProps) {
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  // One that was opened stays a button, so closing it keeps the keyboard there.
  const [pressed, setPressed] = useState(false);
  const code = useRef<HTMLElement>(null);
  const lines = text.trim().split('\n');
  const more = pressed || clipped || lines.length > 1;
  // Whether the line cuts it is a fact of the layout: read from the box, again whenever its size changes.
  useLayoutEffect(() => {
    const el = code.current;
    if (!el || open) return undefined;
    const read = () => setClipped(el.scrollWidth > el.clientWidth + 1);
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open, more]);
  const press = (e: MouseEvent<HTMLButtonElement>) => {
    // A drag that selects part of the command ends in a click: that one folds nothing. A key (detail 0) always does.
    const sel = window.getSelection(), el = e.currentTarget;
    if (e.detail !== 0 && sel && !sel.isCollapsed && (el.contains(sel.anchorNode) || el.contains(sel.focusNode))) return;
    setPressed(true);
    setOpen(!open);
  };
  // On one line the plain text: a place where a path may break (<wbr>) breaks it there even when lines are kept whole. Of several lines
  // the first, and a sign that more follow.
  const line = <code ref={code} translate="no" dir="ltr">{open ? children : lines.length > 1 ? `${lines[0]!.trimEnd()} …` : text}</code>;
  const face = cx(s.fold, quiet && s.quiet);
  return more
    ? <button type="button" className={face} aria-expanded={open} onClick={press}>{line}</button>
    : <span className={face}>{line}</span>;
}
