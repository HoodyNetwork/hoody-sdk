// LineFold: a long command on an approval card. It shows its first lines and "Show all (24 lines)" under them, above
// the card's buttons, so the person reads how it begins and sees that there is more before they reach Allow once. Lines are counted
// as drawn, a wrapped line for each line it takes. The whole text stays in the page (a screen reader and Copy have all of it).
// GateCard.tsx uses it for what is asked; text shown as written, with its tick, is never folded.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { TextButton } from '../controls/Link';
import { useStrings } from '../strings';
import { useFoldReport } from './folds';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

/** How many lines a folded command shows (Conversation.module.css .lineFold reads the number as --fold-lines): enough to see how it
 *  begins, few enough that "Show all" and the buttons are on every screen with them. */
export const FOLD_LINES = 3;

/** The lines a block draws now, folded or not (0 when it has no measured line: not laid out). */
function linesOf(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  const line = Number.parseFloat(cs.lineHeight) || 0;
  if (line <= 0) return 0;
  const pad = (Number.parseFloat(cs.paddingTop) || 0) + (Number.parseFloat(cs.paddingBottom) || 0);
  return Math.round((el.scrollHeight - pad) / line);
}

/** Fold the block drawn by its child; with `code` that is a code block, whose own lines are folded. */
export function LineFold({ code = false, children }: { code?: boolean; children: ReactNode }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(0);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const text = box.current?.querySelector<HTMLElement>(code ? 'pre' : ':scope > *');
    if (!text) return undefined;
    const measure = () => setLines(linesOf(text));
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(text);
    return () => ro?.disconnect();
  }, [code]);
  // One line more than the fold shows is shown too: a fold never hides a single line.
  const long = lines > FOLD_LINES + 1;
  useFoldReport(long && !open ? lines - FOLD_LINES : 0, () => setOpen(true));
  return (
    <>
      <div ref={box} className={s.lineFold} style={{ ['--fold-lines' as string]: FOLD_LINES }} data-folded={long && !open ? '' : undefined}>{children}</div>
      {long && <TextButton className={s.lineFoldMore} aria-expanded={open} onPress={() => setOpen((v) => !v)}>{open ? t('agent.showLess') : t('agent.showAllLines', { n: lines })}</TextButton>}
    </>
  );
}
