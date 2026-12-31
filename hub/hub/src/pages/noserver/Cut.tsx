// A wide cut of a page as a sample, for `wide` of ServerPitch: the page's list at the start and what is open beside it, from edge to
// edge. A pane with `third` is there only where the cut has the width for it. Looked at only: ServerPitch takes press and focus away.
import type { ReactNode } from 'react';
import s from './Cut.module.css';

export function Cut({ list, children }: { list: ReactNode; children: ReactNode }) {
  return (
    <div className={s.cut}>
      <div className={s.list}>{list}</div>
      {children}
    </div>
  );
}

/** What is open beside the list. `flush`: the content brings its own ground up to the edges (a Desk). */
export function CutPane({ name, end, flush = false, third = false, children }: { name: string; end?: ReactNode; flush?: boolean; third?: boolean; children: ReactNode }) {
  return (
    <div className={s.pane} data-third={third ? '' : undefined}>
      <div className={s.head}><b><bdi>{name}</bdi></b>{end != null && <span className={s.end}>{end}</span>}</div>
      <div className={s.body} data-flush={flush ? '' : undefined}>{children}</div>
    </div>
  );
}
