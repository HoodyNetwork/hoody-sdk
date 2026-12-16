// Lists accept immutable rows. A copied array may still contain the very same rows.
import type { PickerGroup } from './pickers/pickerLogic';

/** Compare list entries by identity and every other prop, including callbacks, by React's usual rule. */
export function sameListProps<P extends object>(prev: P, next: P): boolean {
  const keys = Object.keys(prev) as (keyof P)[];
  if (keys.length !== Object.keys(next).length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(next, key)) return false;
    const a = prev[key];
    const b = next[key];
    if (Object.is(a, b)) continue;
    if (key !== 'items' && key !== 'options' && key !== 'data' && key !== 'value') return false;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

/** Cache one grouping per list. A replacement in the same position only copies its section. */
export function memoGroups<T>(build: (rows: readonly T[]) => PickerGroup<T>[], samePlace: (a: T, b: T) => boolean) {
  let previous: readonly T[] | undefined;
  let groups: PickerGroup<T>[];
  return (rows: readonly T[]) => {
    const old = previous;
    if (old && old.length === rows.length) {
      let changed = -1;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i] === old[i]) continue;
        if (changed !== -1 || !samePlace(old[i]!, rows[i]!)) {
          changed = -2;
          break;
        }
        changed = i;
      }
      if (changed === -1) return groups;
      if (changed >= 0) {
        for (const group of groups) {
          const at = group.rows.indexOf(old[changed]!);
          if (at < 0) continue;
          const copy = group.rows.slice();
          copy[at] = rows[changed]!;
          groups = groups.map(g => g === group ? { ...g, rows: copy } : g);
          previous = rows;
          return groups;
        }
      }
    }
    groups = build(rows);
    previous = rows;
    return groups;
  };
}
