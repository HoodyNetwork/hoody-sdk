// The Bots page of an account with no server: the two offers and the invite code (onboarding GetServer), under what the
// person came for. The account's own setup state decides (the kit's useServerStep); an account that needs no server
// keeps `children`.
import { FreePlanAvailability, useServerStep, type ServerStep } from '@kit';
import type { ReactNode } from 'react';
import { GetServer, useSells } from '../../onboarding/links';

/** The steps where a paid server is the way on. In the others Home, a server that is there, or the read comes first. */
const SELLS: readonly ServerStep[] = ['choices', 'invite', 'unavailable', 'queue', 'status'];

/** `title`: what the person needs a server for. It stands over the ways to get one, never over a server that is there. */
export function NeedServer({ title, children }: { title: string; children: ReactNode }) {
  const step = useServerStep();
  const sells = useSells(!!step && SELLS.includes(step.mode));
  if (!step) return <>{children}</>;
  if (!sells) return <FreePlanAvailability mode={step.mode} title={title} request onRefresh={step.refresh} />;
  return (
    <GetServer
      title={title}
      closed={step.mode === 'unavailable'}
      // In line for a free server: a paid one is a second server, and the place is kept.
      intro={step.mode === 'queue' ? 'queue' : undefined}
      invite={step.mode === 'invite' ? 'home' : undefined}
      inList
    >
      {/* Its free server is in line, on hold or under review: where it stands is on Home. */}
      {(step.mode === 'queue' || step.mode === 'status') && <FreePlanAvailability compact here="offers" mode={step.mode} />}
    </GetServer>
  );
}
