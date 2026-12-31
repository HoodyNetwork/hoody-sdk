// The computers that stood in the top bar, the latest first. Only a few computers' chats are read at once (pages/ai ALL_MAX, shell
// READ_MAX): the ones the person was on stay among them, so going from one Bot or chat to another does not drop the rows of the one
// just left and read them anew on the way back.
import { onBump } from './ctx';

const MOST = 16;
let recent: readonly string[] = [];

/** `current` counts as the latest from now on. The same array as long as nothing changed. */
export function recentComputers(current: string | null | undefined): readonly string[] {
  if (current && recent[0] !== current) recent = [current, ...recent.filter((id) => id !== current)].slice(0, MOST);
  return recent;
}

/** `rows` with the ones of `recent` first, in its order; the others keep theirs. */
export function recentFirst<T extends { id: string }>(rows: readonly T[], recent: readonly string[]): T[] {
  const first = recent.flatMap((id) => rows.find((r) => r.id === id) ?? []);
  return [...first, ...rows.filter((r) => !recent.includes(r.id))];
}

// Another account, or none: nothing of the old one stays. A change of realm keeps the account's computers.
onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') recent = []; });
