// The Bot's own request on the map: the very card of its Messages, with a guard of its own. The page's guard watches the request that
// Messages shows, which can be a task's: it would not notice that this one changed. A request always follows something here, the button
// that opened it or the one before it, so a press meant for that never answers this one (as in TaskAskCard).
import { useGateArm } from '@kit';
import type { ComponentProps } from 'react';
import { GateCard } from '../parts/GateCard';

type Props = Omit<ComponentProps<typeof GateCard>, 'armed' | 'asked' | 'place' | 'ref'> & {
  /** This request and no other, also after the Bot's conversation started anew. */
  askKey: string;
};

export function OwnAsk({ askKey, ...card }: Props) {
  const armed = useGateArm(askKey, { after: true, ready: card.whole?.read.k !== 'loading' });
  return <GateCard key={askKey} {...card} armed={armed} asked={0} />;
}
