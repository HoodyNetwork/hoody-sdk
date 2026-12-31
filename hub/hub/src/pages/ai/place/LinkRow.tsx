// A row of links to the screens inside a place, joined to the page under it. Where it is wider than the screen its edges fade, an
// arrow at each side that has more pushes it, and the open one is scrolled into view.
import { hostEnv } from '@core';
import { joinedTabs, Link, StripMore, useStripEdges } from '@kit';
import { useTabAir } from '@kit/controls/tabAir';
import s from './place.module.css';
import { mark, word } from './sideways';

export interface Screen { id: string; href: string; label: string; current: boolean }

export function LinkRow({ label, screens }: { label: string; screens: readonly Screen[] }) {
  const { ref, edges, fadeClassName } = useStripEdges<HTMLUListElement>(screens.find((x) => x.current)?.id, '[aria-current]');
  useTabAir(ref);
  const web = hostEnv().browserPage === true;
  const list = (
    <ul ref={ref} role="list" /* reason: without its dots Safari no longer calls it a list */ className={web ? `${s.inside} ${s.sideways} ${fadeClassName}`.trim() : s.inside} aria-label={label}>
      {screens.map((x) => (
        <li key={x.id}>
          <Link href={x.href} variant="plain" className={word} {...(x.current ? { 'aria-current': 'page' as const } : {})}>{mark(x.current)}{x.label}</Link>
        </li>
      ))}
    </ul>
  );
  if (!web) return list;
  return (
    <div className={`${s.linkRow} ${joinedTabs.row}`}>
      <StripMore side="start" edges={edges} scroller={ref} />
      {list}
      <StripMore side="end" edges={edges} scroller={ref} />
    </div>
  );
}
