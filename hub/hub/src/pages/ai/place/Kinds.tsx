// Which part of a page's own list is shown (what waits, to do, done), as one line of words with their numbers above it. Not for the
// screens the menu lists.
import { useStripEdges } from '@kit';
import { useTabAir } from '@kit/controls/tabAir';
import s from './place.module.css';
import { mark, row, word } from './sideways';

/** `count` is '…' while the list is not read to its end: a number would be too low. */
export interface Kind<V extends string> { id: V; label: string; count: number | '…' }

export function Kinds<V extends string>({ label, items, value, onChange }: { label: string; items: readonly Kind<V>[]; value: V; onChange: (id: V) => void }) {
  const { ref, fadeClassName } = useStripEdges<HTMLDivElement>(value, '[aria-pressed="true"]');
  useTabAir(ref);
  return (
    <div ref={ref} role="group" aria-label={label} className={`${row()} ${fadeClassName}`.trim()}>
      {items.map((x) => (
        <button key={x.id} type="button" className={word} aria-pressed={x.id === value} onClick={() => onChange(x.id)}>
          {mark(x.id === value)}{x.label} <span className={s.kindCount}>{x.count}</span>
        </button>
      ))}
    </div>
  );
}
