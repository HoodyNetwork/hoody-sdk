// ServiceTiles: services to choose from by their own mark (a storage to connect), three beside each other. The whole tile is the
// press. `layout="over"`: the mark over the name, for a window; `"beside"`: the mark before the name and a line, for a page.
// Use ThingTiles (kit/look) for the person's own things with a state, Pick for more services than fit in sight.
import type { ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import s from './ServiceTiles.module.css';

export interface ServiceTile {
  id: string;
  name: string;
  /** A few words under the name (what connecting takes); drawn beside the mark only. */
  line?: string;
  /** Its mark at 32 px (StorageMark). Decorative: the name says what it is. */
  mark: ReactNode;
  isDisabled?: boolean;
  /** Takes a whole line under the others (the way to all the rest). */
  isWide?: boolean;
}

export interface ServiceTilesProps {
  /** The list's accessible name. */
  label: string;
  items: readonly ServiceTile[];
  layout?: 'over' | 'beside';
  onPress: (id: string) => void;
}

/** Services as tiles, each one press. */
export function ServiceTiles({ label, items, layout = 'over', onPress }: ServiceTilesProps) {
  const press = useDisabledPressRef<HTMLButtonElement>();
  return (
    <ul className={s.tiles} data-layout={layout} aria-label={label}>
      {items.map((x) => (
        <li key={x.id} className={s.item} data-wide={x.isWide ? '' : undefined}>
          <AriaButton ref={press} className={s.tile!} data-service={x.id} isDisabled={!!x.isDisabled} onPress={() => onPress(x.id)}>
            <span className={s.mark} aria-hidden="true">{x.mark}</span>
            <span className={s.words}>
              <span className={s.name}>{x.name}</span>
              {layout === 'beside' && x.line ? <> <span className={s.line}>{x.line}</span></> : null}
            </span>
          </AriaButton>
        </li>
      ))}
    </ul>
  );
}
