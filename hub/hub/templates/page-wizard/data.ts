// The __ID__ page's data: its queries and mutations, declared in one place.
// The scaffold reads fixtures through fixtureSource. A live page moves these hooks onto @core (coreSource over
// its routes, or defineQuery/defineMutation) and keeps their names and types. Here a send's hold is the mutation's
// own state, held by this page alone; on @core it is a stored hold that another tab or an earlier session can also
// hold. The live page then adds its own test with two holds: Stop tracking frees the one shown, and the other stays
// with its token unchanged.
import { fixtureSource } from '@app/fixtures';

export interface Plan {
  id: string;
  name: string;
  /** Monthly price in cents. */
  priceCents: number;
  /** One line on what the plan gives ("2 cores, 4 GB"). */
  detail: string;
}

export interface Existing {
  id: string;
  name: string;
  /** The create key of the create that made it (logic.ts newCreateKey): how a lost create proves itself. */
  createKey?: string;
}

export interface CreateRequest {
  name: string;
  planId: string;
  /** This create's own identity (logic.ts newCreateKey), kept on the row it makes. */
  createKey: string;
}

const source = fixtureSource('__ID__');

export function usePlans() {
  return source.useQuery<Plan[]>('plans');
}

/** What already exists: name checks before sending, and the read-back of an unknown create. */
export function useExisting() {
  return source.useQuery<Existing[]>('existing');
}

/** Create the item. Its answer is a change outcome: `pending` means "may have gone through". */
export function useCreate() {
  return source.useMutation<Existing, CreateRequest>('create');
}
