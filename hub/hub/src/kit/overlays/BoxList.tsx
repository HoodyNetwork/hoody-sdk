// The list of a message box ("/", "@"): the stepped frame of the kit's menus, beside the element it stands in. Which side, how tall and
// how it stays there: boxListPlace.ts. What is in it, its grounds and its rows are the list's own.
import { type ReactNode, useRef } from 'react';
import { cx } from '../controls/Button';
import { type ListSize, useBoxList } from './boxListPlace';
import corner from './cutCorner.module.css';
import s from './BoxList.module.css';

export function BoxList({ tall, wide, className, children, ...data }: ListSize & { className?: string | undefined; children: ReactNode; 'data-mention-menu'?: '' }) {
  const at = useRef<HTMLDivElement>(null);
  useBoxList(at, { tall, ...(wide ? { wide } : {}) });
  return (
    <div ref={at} className={cx(s.list, className)} data-slash-menu="" {...data}>
      <div className={cx(s.frame, corner.outer)}><div className={cx(s.inside, corner.inner)}>{children}</div></div>
    </div>
  );
}
