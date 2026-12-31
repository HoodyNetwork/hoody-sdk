// Which warnings belong to a purchase, the one about this very step first.
export interface Bought {
  kind: 'plan' | 'up' | 'machine';
  /** The plan's or the term's own days; null when the API gives none. */
  holdDays: number | null;
  /** Two drives or more in one machine, set up as RAID 0. */
  raid: boolean;
}

export type MustKnowId = 'back' | 'raid' | 'unpaid';

/** What happens without a renewal always belongs to it, also when the number of days is not known. */
export function mustKnow(b: Bought): MustKnowId[] {
  return [...(b.kind === 'up' ? (['back'] as const) : []), ...(b.kind === 'machine' && b.raid ? (['raid'] as const) : []), 'unpaid'];
}
