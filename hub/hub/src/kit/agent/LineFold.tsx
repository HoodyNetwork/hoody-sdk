// LineFold: a long command on a narrow approval card (a phone). It shows its first lines and "Show all (24 lines)" under them, above
// the card's buttons, so the person reads how it begins and sees that there is more before they reach Allow once. Lines are counted
// as drawn, a wrapped line for each line it takes. The whole text stays in the page (a screen reader and Copy have all of it).
// GateCard.tsx uses it for what is asked; text shown as written, with its tick, is never folded.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { TextButton } from '../controls/Link';
import { useStrings } from '../strings';
import { useFoldReport } from './folds';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

/** How many lines a folded command shows at most, and the share of the screen's height they may take: on a low screen fewer lines
 *  show, so that "Show all" is on screen with them (Conversation.module.css .lineFold reads the number as --fold-lines). */
export const FOLD_LINES = 8;
const FOLD_SHARE = 0.18;

/** The lines a fold shows on this screen, for lines `line` pixels high. The page's own height, which a phone's keyboard does not change. */
function foldOf(line: number): number {
  const height = document.documentElement.clientHeight;
  return height > 0 && line > 0 ? Math.max(3, Math.min(FOLD_LINES, Math.floor((height * FOLD_SHARE) / line))) : FOLD_LINES;
}

/** The lines a block draws now, folded or not (0 when it has no measured line: not laid out), and how many a fold of it shows. */
function linesOf(el: HTMLElement): { lines: number; fold: number } {
  const cs = getComputedStyle(el);
  const line = Number.parseFloat(cs.lineHeight) || 0;
  if (line <= 0) return { lines: 0, fold: FOLD_LINES };
  const pad = (Number.parseFloat(cs.paddingTop) || 0) + (Number.parseFloat(cs.paddingBottom) || 0);
  return { lines: Math.round((el.scrollHeight - pad) / line), fold: foldOf(line) };
}

/** Fold the block drawn by its child; with `code` that is a code block, whose own lines are folded and whose header stays. */
export function LineFold({ code = false, children }: { code?: boolean; children: ReactNode }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const [{ lines, fold }, setSeen] = useState({ lines: 0, fold: FOLD_LINES });
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const text = box.current?.querySelector<HTMLElement>(code ? 'pre' : ':scope > *');
    if (!text) return undefined;
    const measure = () => {
      const now = linesOf(text);
      setSeen((was) => (was.lines === now.lines && was.fold === now.fold ? was : now));
    };
    measure();
    // A phone that is turned changes the screen's height, and not always the block's size.
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(text);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [code]);
  // One line more than the fold shows is shown too: a fold never hides a single line.
  const long = lines > fold + 1;
  useFoldReport(long && !open ? lines - fold : 0, () => setOpen(true));
  return (
    <>
      <div ref={box} className={s.lineFold} style={{ ['--fold-lines' as string]: fold }} data-folded={long && !open ? '' : undefined}>{children}</div>
      {long && <TextButton className={s.lineFoldMore} aria-expanded={open} onPress={() => setOpen((v) => !v)}>{open ? t('agent.showLess') : t('agent.showAllLines', { n: lines })}</TextButton>}
    </>
  );
}
