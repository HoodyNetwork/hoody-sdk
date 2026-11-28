// The __ID__ page's data: its queries and mutations, declared in one place.
// The scaffold reads fixtures through fixtureSource. A live page moves these hooks onto @core (coreSource over
// its routes, or defineQuery/defineMutation) and keeps their names and types. Here a send's hold is the mutation's
// own state, held by this page alone; on @core it is a stored hold that another tab or an earlier session can also
// hold. The live page then adds its own test with two holds: Stop tracking frees the one shown, and the other stays
// with its token unchanged.
import { fixtureSource } from '@app/fixtures';

export type ItemStatus = 'active' | 'paused' | 'failed';

export interface Item {
  id: string;
  name: string;
  status: ItemStatus;
  owner: string;
  /** ISO time. */
  updatedAt: string;
  sizeBytes: number;
  /** The create key of the create that made it (logic.ts newCreateKey): how a lost create proves itself. */
  createKey?: string;
}

const source = fixtureSource('__ID__');

export function useItems() {
  return source.useQuery<Item[]>('items');
}

/** Rename or create an item (a create sends its own createKey). Its answer is a change outcome: `pending` means "may have gone through". */
export function useSaveItem() {
  return source.useMutation<Item, { id: string; name: string; createKey?: string }>('save');
}
