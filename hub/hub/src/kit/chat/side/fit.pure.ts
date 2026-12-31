// How a row of tabs with signs fits its room (ViewTabs.tsx).

export interface TabsFit {
  /** Every tab has its word; otherwise only the open one. */
  words: boolean;
  /** So many tabs stand in the row; the others are in the menu. */
  shown: number;
  /** Without the others' words: the width of the open tab, the same whichever it is. */
  open: number;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** `whole` and `signs`: what each tab needs with its word and without. It does not depend on which tab is open, so opening one changes nothing. */
export function fitTabs(room: number, whole: readonly number[], signs: readonly number[]): TabsFit {
  if (sum(whole) <= room) return { words: true, shown: whole.length, open: 0 };
  const word = Math.max(0, ...whole.map((w, i) => w - (signs[i] ?? 0)));
  let shown = signs.length;
  while (shown > 1 && sum(signs.slice(0, shown)) + word > room) shown--;
  // The first tab's sign stands further in; the open tab is as wide as the others need it.
  return { words: false, shown, open: Math.floor(Math.min(room, word + (signs[1] ?? signs[0] ?? 0))) };
}
