// Where the looks stand among the search's results. Many are named with everyday words, so they follow every other result,
// however well they match. Only when every typed word is one of the words for them (theme, style, look, in the language in
// use) do they come at once: after what carries the word in its name and after light, dark and system.
import { words } from './match';

interface Row {
  label: string;
}

/** Every typed word is, whole, one of `names`. */
export function asksForLooks(typed: string, names: string): boolean {
  const known = words(names);
  const asked = words(typed);
  return asked.length > 0 && asked.every((w) => known.includes(w));
}

/** The results with the looks among them. `isMode` tells light, dark and system. */
export function withLooks<T extends Row>(rows: readonly T[], looks: readonly T[], typed: string, names: string, isMode: (row: T) => boolean): T[] {
  if (!asksForLooks(typed, names)) return [...rows, ...looks];
  const asked = words(typed);
  const named = rows.filter((r) => !isMode(r) && asked.every((w) => words(r.label).some((x) => x.startsWith(w))));
  const modes = rows.filter(isMode);
  return [...named, ...modes, ...looks, ...rows.filter((r) => !isMode(r) && !named.includes(r))];
}
