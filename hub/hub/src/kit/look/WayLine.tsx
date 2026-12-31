// The last line of an area: what it is about, then a few counts that each open their list. One without an address is plain words.
import { LinkButton } from '../controls/Button';
import type { IconName } from '../icons';
import s from './WayLine.module.css';

export interface Way {
  id: string;
  icon: IconName;
  words: string;
  href?: string | undefined;
}

export function WayLine({ items, label }: { items: readonly Way[]; label: string }) {
  if (items.length === 0) return null;
  return (
    <div className={s.line}>
      <span className={s.label} aria-hidden="true">{label}</span>
      <ul className={s.ways} aria-label={label}>
        {items.map((x) => <li key={x.id}>{x.href ? <LinkButton literal size="sm" variant="ghost" icon={x.icon} iconEnd="chevron-right" href={x.href}>{x.words}</LinkButton> : x.words}</li>)}
      </ul>
    </div>
  );
}
