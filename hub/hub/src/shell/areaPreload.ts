// The lists some areas take from a page's own file. The file is fetched as soon as the pointer, the keyboard or a finger
// reaches the area's sign, so the list stands there when its menu opens.
import type { AreaId } from './areas';

const lists = new Map<AreaId, () => Promise<unknown>>();

/** At module level, beside the list's lazyPanel. */
export function loadsWith(area: AreaId, load: () => Promise<unknown>): void {
  lists.set(area, load);
}

/** A file that does not come is no matter here: the list itself says so and offers another try. */
export function reachArea(area: AreaId): void {
  lists.get(area)?.().catch(() => undefined);
}
