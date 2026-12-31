// The one way to Bare metal's machines from the Plans view: the Bare metal card's button, and the head of its column in
// Compare plans. It buys nothing: it opens the list.
import { Button } from '@kit';
import type { T } from './Bits.pure';

export interface BrowseMachinesProps {
  t: T;
  open: () => void;
  quiet?: boolean;
  /** 'head': the compact button of a table's head, as wide as its column. */
  place?: 'card' | 'head';
}

export function BrowseMachines({ t, open, quiet, place = 'card' }: BrowseMachinesProps) {
  const head = place === 'head';
  return <Button variant={quiet ? 'secondary' : 'primary'} size={head ? 'sm' : undefined} fullWidth={head} iconEnd="arrow-right" onPress={open}>{t(head ? 'plans.seeMachines' : 'plans.browseMachines')}</Button>;
}
