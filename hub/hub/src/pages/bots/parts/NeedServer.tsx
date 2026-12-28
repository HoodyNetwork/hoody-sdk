// The Bots page of an account with no server: the two offers and the invite code (onboarding GetServer), under what the
// person came for. The account's own setup state decides (the kit's useServerStep); an account that needs no server
// keeps `children`.
import { hostEnv } from '@core';
import { FreePlanAvailability, LinkButton, Row, useServerStep, type ServerStep } from '@kit';
import type { ReactNode } from 'react';
import { GetServer, useFirstOffer, useSells } from '../../onboarding/links';

/** The steps where a paid server is the way on. In the others Home, a server that is there, or the read comes first. */
const SELLS: readonly ServerStep[] = ['choices', 'invite', 'unavailable', 'queue', 'status'];

/** `title`: what the person needs a server for. It stands over the ways to get one, never over a server that is there. */
export function NeedServer({ title, children }: { title: string; children: ReactNode }) {
  const step = useServerStep();
  const sells = useSells(!!step && SELLS.includes(step.mode));
  // Its free server is in line, on hold or under review: where it stands is on Home. In a terminal that line pushes the
  // offers down, so the first offer's button stands with it. On a web page the accent stands at the offers alone.
  const stands = step?.mode === 'queue' || step?.mode === 'status';
  const buy = useFirstOffer(hostEnv().browserPage !== true && sells && stands);
  if (!step) return <>{children}</>;
  if (!sells) return <FreePlanAvailability mode={step.mode} title={title} request onRefresh={step.refresh} />;
  return (
    <GetServer
      title={title}
      closed={step.mode === 'unavailable'}
      accent={!buy}
      // In line for a free server: a paid one is a second server, and the place is kept.
      intro={step.mode === 'queue' ? 'queue' : undefined}
      invite={step.mode === 'invite' ? 'home' : undefined}
      inList
    >
      {buy && <Row><LinkButton variant="primary" literal iconEnd="arrow-right" href={buy.href}>{buy.label}</LinkButton></Row>}
      {stands && <FreePlanAvailability compact here="offers" mode={step.mode} />}
    </GetServer>
  );
}
