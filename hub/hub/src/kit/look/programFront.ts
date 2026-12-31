// Which of a computer's programs stand in sight before the list is opened: the person's favorites, then those used last on this device,
// then the list's own order. One choice for every computer and every place that shows them; it is kept in this browser, not in the account.
import { localSetting, useLocalSetting } from '@core';
import { useState } from 'react';

// Under the lists' own prefix: kept on this device, gone at sign-out. Made at the first use, not while the files load.
type Setting = ReturnType<typeof localSetting>;
let favoritesOne: Setting | undefined, usedOne: Setting | undefined;
const favorites = (): Setting => (favoritesOne ??= localSetting('hub.v3.table.present.programs-favorites'));
const used = (): Setting => (usedOne ??= localSetting('hub.v3.table.present.programs-used'));
/** How many programs keep their place among the last used. */
const KEPT = 20;

function keysOf(raw: string | null): string[] {
  try {
    const all: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(all) ? [...new Set(all.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
}

/** The keys that stand in sight: every favorite, filled up to `first` with the last used, then in the order given. */
export function frontOf(keys: readonly string[], first: number, liked: readonly string[], lastUsed: readonly string[]): string[] {
  const known = new Set(keys);
  const chosen = liked.filter((k) => known.has(k));
  const rest = [...lastUsed.filter((k) => known.has(k)), ...keys].filter((k) => !chosen.includes(k));
  return [...chosen, ...[...new Set(rest)].slice(0, Math.max(0, first - chosen.length))];
}

export interface ProgramFront {
  front: string[];
  isFavorite: (key: string) => boolean;
  toggleFavorite: (key: string) => void;
  /** It was opened from here. */
  noteUse: (key: string) => void;
}

export function useProgramFront(keys: readonly string[], first: number): ProgramFront {
  const [raw, set] = useLocalSetting(favorites());
  const liked = keysOf(raw);
  // The last used are read once, as the place opens: a press never moves the programs under the hand.
  const [last] = useState(() => keysOf(used().get()));
  return {
    front: frontOf(keys, first, liked, last),
    isFavorite: (key) => liked.includes(key),
    toggleFavorite: (key) => {
      const now = keysOf(favorites().get());
      const next = now.includes(key) ? now.filter((k) => k !== key) : [...now, key];
      set(next.length ? JSON.stringify(next) : null);
    },
    noteUse: (key) => void used().set(JSON.stringify([key, ...keysOf(used().get()).filter((k) => k !== key)].slice(0, KEPT))),
  };
}
