// A small picture of a dashboard: where its first tiles stand, their names and what kind each is.
import type { CSSProperties, ReactNode } from 'react';
import s from './List.module.css';

export type Kind = 'number' | 'chart' | 'state' | 'meter' | 'buttons' | 'rows';
export interface Shape { kind: Kind; span: number; title?: string | undefined }
function Inside({ kind }: { kind: Kind }): ReactNode {
  switch (kind) {
    case 'number': return <span className={s.big} />;
    case 'chart': return [45, 70, 55, 90, 65, 100].map((h, i) => <span key={i} className={s.bar} style={{ blockSize: `${h}%` }} />);
    case 'state': return <span className={s.lamp} />;
    case 'meter': return <span className={s.meter} />;
    case 'buttons': return <><span className={s.key} /><span className={s.key} /></>;
    case 'rows': return <span className={s.lines}><i /><i /><i /></span>;
  }
}

/** The rows a picture has room for. */
const ROWS = 4;
/** The tiles of the first rows; the last of a row fills it, as on the dashboard itself. */
function firstRows(shapes: readonly Shape[], columns: number): readonly Shape[] {
  const rows: Shape[][] = [[]];
  let used = 0;
  for (const x of shapes) {
    const span = Math.min(x.span, columns);
    if (used + span > columns) { rows.push([]); used = 0; }
    rows.at(-1)!.push({ ...x, span });
    used += span;
  }
  return rows.slice(0, ROWS).flatMap((row) => {
    const free = columns - row.reduce((n, x) => n + x.span, 0);
    return row.map((x, i) => (i === row.length - 1 ? { ...x, span: x.span + free } : x));
  });
}

/** Where the tiles stand, their names and what kind each is; their numbers are on the dashboard itself. */
export function Picture({ shapes, columns = 4, large = false }: { shapes: readonly Shape[]; columns?: number; large?: boolean }) {
  return (
    <div className={large ? `${s.picture} ${s.large}` : s.picture} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } as CSSProperties}>
      {firstRows(shapes, columns).map((x, i) => (
        <span key={i} className={s.tile} style={{ gridColumn: `span ${Math.min(x.span, columns)}` }}>
          {x.title && <span className={s.tileName}>{x.title}</span>}
          <span className={s.inside} aria-hidden="true"><Inside kind={x.kind} /></span>
        </span>
      ))}
    </div>
  );
}
