// HoodyLoader: the Hub mark (the filled `logo` of kit/icons.tsx: a square with the pixel h cut out, in three parts)
// as a busy mark for a row that waits, its three parts lighting in turn. Still (reduced motion, performance mode, a
// still frame) it is the plain mark, never a broken glyph. currentColor throughout, so it follows the text colour and
// forced colours. The words of what it waits for are the page's (`text`). Spinner stays the busy mark of buttons and
// step rows.
import type { ReactNode } from 'react';
import { HUB_MARK_PATH, HUB_MARK_PARTS, HUB_MARK_VIEW_BOX } from '../hubMark.pure';
import s from './HoodyLoader.module.css';

/** The mark's outline with its parts cut out, and the h's three parts in the order they light (kit/hubMark.pure.ts,
 *  the `logo` of kit/icons.tsx). */
export { HUB_MARK_PATH as HOODY_MARK, HUB_MARK_PARTS as HOODY_PARTS } from '../hubMark.pure';

export interface HoodyLoaderProps {
  /** `sm` (default): the size of Spinner in a text row (--icon-sm). `md`: --icon-md. `lg`: a page section that waits,
   * the mark at Spinner lg's frame (--sp-10) with the line centred under it. */
  size?: 'sm' | 'md' | 'lg';
  /** As on Spinner: with a label (and no `text`) the mark is a status named by it; without either it is decorative. */
  label?: string;
  /** What it waits for, in the page's words, drawn after the mark. The loader is then a status whose content is this line. */
  text?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** Show the Hub activity mark during a wait. */
export function HoodyLoader({ size = 'sm', label, text, className }: HoodyLoaderProps) {
  const hasText = text !== undefined && text !== null && text !== false && text !== '';
  const status = hasText || Boolean(label);
  return (
    <span
      className={[s.loader, size === 'md' ? s.md : size === 'lg' ? s.lg : undefined, className].filter(Boolean).join(' ')}
      role={status ? 'status' : undefined}
      aria-label={!hasText && label ? label : undefined}
      aria-hidden={status ? undefined : true}
      data-hoody-loader=""
    >
      <svg className={s.mark} viewBox={HUB_MARK_VIEW_BOX} aria-hidden="true" focusable="false">
        <path fillRule="evenodd" d={HUB_MARK_PATH} />
        {HUB_MARK_PARTS.map((d) => (
          <path key={d} className={s.part} d={d} />
        ))}
      </svg>
      {hasText && <span className={s.text}>{text}</span>}
    </span>
  );
}
