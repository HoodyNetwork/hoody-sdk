// A computer that is off or on its way, in the terminal: the empty state with the same words.
import type { OffScreenProps } from './OffScreen';
import { EmptyState } from './States';

export type { OffScreenProps } from './OffScreen';

export function OffScreen({ title, kept, why, action, waits = false }: OffScreenProps) {
  return <EmptyState icon="computer" waiting={waits} title={title} body={why ?? kept} action={action} />;
}
