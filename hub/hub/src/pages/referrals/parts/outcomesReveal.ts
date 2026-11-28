// When the outcomes at the top of the page are brought into view (Outcomes, web and terminal): a note that was not
// shown before, or a hold that was not there before. A hold that goes (proved here, in another tab, or dismissed) and a
// re-render with the same note scroll nothing.

export interface RevealMemory {
  /** The holds shown at the last check, and their key (the ids in order). */
  holds: ReadonlySet<string>;
  key: string;
  /** The note shown at the last check (by identity), or null. */
  note: object | null;
  /** What the last check decided: the same outcomes checked again (an effect run twice) decide the same. */
  reveal: boolean;
}

export const NO_REVEAL: RevealMemory = { holds: new Set(), key: '[]', note: null, reveal: false };

/** Whether this outcome set brings the outcomes into view, and the memory to compare the next one with. */
export function nextReveal(last: RevealMemory, note: object | null, holds: readonly string[]): { reveal: boolean; memory: RevealMemory } {
  const key = JSON.stringify(holds);
  if (key === last.key && note === last.note) return { reveal: last.reveal, memory: last };
  const added = holds.some((h) => !last.holds.has(h));
  const reveal = added || (note !== null && note !== last.note);
  return { reveal, memory: { holds: new Set(holds), key, note, reveal } };
}
