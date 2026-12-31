// LiveMark: the one sign that something works, drawn on the picture of who works (a Bot's mark, the Hub mark in the AI chat): a
// short run of sharp pixels in the highlight walks round the picture's own dark plate, one pixel at a time. The plate is dark in
// both themes, so the highlight reads the same on it in light and dark. Decoration: the words beside the picture carry the
// meaning. Only `transform` moves. Off, with reduced motion or in performance mode it is the plain picture; while the page is out
// of sight the pixels are not there at all.
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../controls/Button.pure';
import { usePageSeen } from './pageSeen';
import s from './LiveMark.module.css';

export interface LiveMarkProps {
  /** Who the picture is about works now. */
  on: boolean;
  /** The picture's side: `sm` 20 px (beside a message), `md` 24 px (a small list row), `row` 28 px (a row of the Bots'
   *  list), `lg` 32 px (a header, a bar's plate). The pixels stand on its 2 px grid. */
  size?: 'sm' | 'md' | 'row' | 'lg';
  /** The picture is a Bot (kit/botBody.tsx): the pixels walk on its screen, round its sign, never beside its body. */
  bot?: boolean;
  /** The picture. */
  children: ReactNode;
}

/** The pixels of the run, the first ones whole, each next one fainter. */
const RUN = [1, 1, 0.85, 0.65, 0.4, 0.2] as const;

/** A picture, alive while `on` (see the head of this file). */
export function LiveMark({ on, size = 'sm', bot = false, children }: LiveMarkProps) {
  const seen = usePageSeen(on);
  return (
    <span className={cx(s.mark, size === 'md' && s.md, size === 'row' && s.row, size === 'lg' && s.lg)} data-live-mark={on ? '' : undefined} data-bot={bot ? '' : undefined}>
      {children}
      {on && seen && (
        <span className={s.track} aria-hidden="true">
          {RUN.map((o, i) => <span key={i} className={s.px} style={{ '--live-i': i, '--live-o': o } as CSSProperties} />)}
        </span>
      )}
    </span>
  );
}
