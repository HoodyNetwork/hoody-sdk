// AI's places as one row of tabs above the page, the open one joined to it: the same row in the same place on every AI screen. Where
// it is wider than the screen it scrolls sideways, its edges fade and an arrow at each side that has more pushes it. `end`: what
// stands at the row's other end and does not scroll away.
import { joinedTabs, Link, StripMore, useStripEdges } from '@kit';
import type { ReactNode } from 'react';
import s from './crew.module.css';

export interface DockItem {
  id: string;
  href: string;
  label: string;
  current: boolean;
  /** Something there waits for the person. */
  mark?: boolean;
}

export function Dock({ label, items, end }: { label: string; items: readonly DockItem[]; end?: ReactNode }) {
  const { ref, edges, fadeClassName } = useStripEdges<HTMLUListElement>(items.find((d) => d.current)?.id, '[aria-current]');
  return (
    <div className={`${s.dockRow} ${joinedTabs.row}`}>
      <StripMore side="start" edges={edges} scroller={ref} />
      <ul ref={ref} className={`${s.dock} ${fadeClassName}`.trim()} aria-label={label}>
        {items.map((d) => (
          // `data-tab-look`: something waits there, so a dot stands on the arrow (StripMore) while the tab is scrolled away.
          <li key={d.id} {...(d.mark ? { 'data-tab-look': '' } : {})}>
            <Link href={d.href} variant="plain" className={`${s.dockItem} ${joinedTabs.tab}`} {...(d.current ? { 'aria-current': 'page' as const } : {})}>
              {d.label}
              {d.mark && <span className={s.dockMark} aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ul>
      <StripMore side="end" edges={edges} scroller={ref} />
      {end}
    </div>
  );
}
