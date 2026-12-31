// The rows the realms page is made of: a computer with its state, and a key or a person with what it reaches.
import { computerShownState } from '@core';
import { ComputerLetter, ErrorState, Skeleton, useComputerStateWord, useStrings } from '@kit';
import { useComputerLight, type ComputerLight } from '@kit/data/ComputerRow.pure';
import { Rows, ThingRow, type ThingState } from '@kit/look';
import type { ReactNode } from 'react';
import { links as accountLinks } from '../../account/links';
import { links as keyLinks } from '../../keys/links';
import type { BotCount } from '../bots';
import type { PickRow } from '../logic';
import type { Reach } from '../reach';
import strings from '../strings.en.json';
import { computerHref, nameOf, type RealmWorld, type Room } from '../account';

const TONE: Partial<Record<ComputerLight, ThingState['tone']>> = { running: 'on', silent: 'unsure',starting: 'soon', failed: 'bad', expired: 'bad', unknown: 'unsure' };

/** "3 Bots"; nothing while a computer of the realm did not answer, since the number is not known then. */
export const botWords = (t: ReturnType<typeof useStrings<typeof strings>>, b: BotCount | undefined): string | undefined =>
  !b || b.least ? undefined : b.n === 0 ? t('all.botsNone') : t('all.bots', { count: b.n });

export function ComputerLine({ c, realm, place = false, actions, line }: { c: PickRow; realm?: string | undefined; place?: boolean; actions?: ReactNode; line?: string | undefined }) {
  const word = useComputerStateWord();
  const shown = useComputerLight()(computerShownState({ status: c.status, server_expired: c.expired }), c.id);
  return (
    <ThingRow
      mark={<ComputerLetter name={c.name} color={c.color ?? null} />}
      name={c.name}
      state={{ tone: TONE[shown] ?? 'off', label: word(shown) }}
      href={computerHref(c, realm)}
      {...(line ? { line } : {})}
      {...(place && c.server ? { place: { country: c.country ?? null, name: c.server } } : {})}
      {...(actions ? { actions } : {})}
    />
  );
}

export function KeyLine({ k, realm }: { k: Reach; realm?: string }) {
  const t = useStrings(strings);
  const others = k.realms.filter((r) => r !== realm).map(nameOf).join(', ');
  const name = k.name || t(k.kind === 'person' ? 'who.unnamedShare' : 'who.unnamedKey');
  const reaches = k.everywhere ? t('who.every') : others ? t('who.also', { realms: others }) : t('who.only');
  return (
    <ThingRow
      {...(k.kind === 'agent' ? { bot: k.name } : { sign: k.kind === 'person' ? 'account' as const : 'key' as const })}
      name={name}
      line={t('who.line', { kind: t(k.kind === 'person' ? 'who.person' : k.kind === 'agent' ? 'who.kindAgent' : 'who.kindKey'), reaches })}
      href={k.kind === 'person' ? keyLinks.shared : keyLinks.find(k.name)}
      {...(k.paused ? { state: { tone: 'off' as const, label: t('who.paused') } } : {})}
    />
  );
}

/** The keys and people that get into a realm; without one, those that reach every realm. Undefined while the keys are not read. */
const keysOf = (world: RealmWorld, room: Room | undefined): readonly Reach[] | undefined => {
  const everywhere = world.reach?.filter((k) => k.everywhere);
  return room ? room.keys && everywhere && [...room.keys, ...everywhere] : everywhere;
};

/** How many get in now, the person signed in among them. A paused key opens nothing. Undefined: not read. */
export const whoCount = (world: RealmWorld, room?: Room): number | undefined => {
  const keys = world.reachError ? undefined : keysOf(world, room);
  return keys && keys.filter((k) => !k.paused).length + 1;
};

/** Who gets into a realm: the person signed in first, then its own keys and people, then those that reach every realm. */
export function WhoRows({ world, room }: { world: RealmWorld; room?: Room | undefined }) {
  const t = useStrings(strings);
  if (world.reachError) return <ErrorState size="sm" error={world.reachError} title={t('who.error')} onRetry={world.again} />;
  const keys = keysOf(world, room);
  if (!keys) return <Skeleton variant="list" rows={3} />;
  return (
    <Rows label={room ? t('who.of', { name: room.name }) : t('who.everywhere')}>
      <ThingRow sign="account" name={t('who.you')} line={t('who.youLine')} href={accountLinks.account} />
      {keys.map((k) => <KeyLine key={k.id} k={k} {...(room ? { realm: room.id } : {})} />)}
    </Rows>
  );
}
