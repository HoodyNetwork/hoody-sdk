// useRealmPlace: the realm a new chat starts in, for New, the side panel and Browsers alike. The rule is realmPlace; this adds what it rests
// on: the realm at the top, the one last used on this computer (kept with the account), and which realms are shared with somebody. The place
// draws `line` above its message box, calls ask() where Send is pressed with none chosen (nothing is sent, the text stays), and used() once
// a chat has started.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { defineQuery, defineRoute, realmLabel, useAccountPref, useCan, useCore, useRealms } from '@core';
import { RealmChoice, RealmUnread } from './RealmChoice';
import { lastRealm, realmIn, realmPlace, realmsUsedOf, sharedRealms, withRealm, type RealmPlace } from './realmChoice.pure';

export const REALMS_USED_KEY = 'hub_chat_realms_v1';
/** Every key of the account: a realm somebody holds a share of shows here. Only with the right to read them. */
export const keysOfAccountRoute = defineRoute<unknown>({ method: 'GET', path: '/auth/tokens', scope: 'base', baseOnly: true });
const sharedQ = defineQuery<unknown, ReturnType<typeof sharedRealms>>(keysOfAccountRoute, { select: (raw) => sharedRealms(raw, Date.now()) });

export interface RealmPlaceAsk {
  computer: { id: string; name: string };
  /** The realms the computer is in. undefined: still being read. null: they could not be read. */
  realms: readonly string[] | null | undefined;
  /** The realms the agent's login is limited to; null: it is not limited, or not known yet. */
  allowed?: readonly string[] | null | undefined;
  /** The realm of the place the person comes from: it stands chosen, before the one last used, until they pick another. */
  from?: string | null | undefined;
  /** Reads the computer's realms again. */
  onRetry: () => void;
  retrying?: boolean | undefined;
  /** A chat is being started: the choice stands still. */
  isDisabled?: boolean | undefined;
  /** The choice stands in the message box (RealmChoice `inBox`): the place draws `line` there and says itself what is `missing`. */
  inBox?: boolean | undefined;
}

export interface RealmPlaceView {
  place: RealmPlace;
  /** The realm the chat starts in; null while there is none. */
  realm: string | null;
  /** The person picked a realm for this computer themselves. */
  picked: boolean;
  /** The choice, or that the realms could not be read; null where there is nothing to ask. */
  line: ReactNode;
  /** Send was pressed with none chosen, and none is yet. With `inBox` the place says so itself. */
  missing: boolean;
  /** Send was pressed with none chosen: opens the choice. */
  ask: () => void;
  /** A chat started in this realm: next time it stands chosen here. */
  used: (realm: string) => void;
}

export function useRealmPlace({ computer, realms, allowed, from, onRetry, retrying, isDisabled, inBox = false }: RealmPlaceAsk): RealmPlaceView {
  const top = useCore().realm;
  const known = useRealms().rows;
  const [used, setUsed] = useAccountPref(REALMS_USED_KEY, realmsUsedOf);
  const [pick, setPick] = useState<{ computer: string; realm: string } | null>(null);
  const [asked, setAsked] = useState(0);
  // What was picked or asked for belongs to this computer: with another one it starts afresh.
  useEffect(() => { setPick(null); setAsked(0); }, [computer.id]);

  const mayRead = useCan('resources.create_tokens');
  const several = top === 'all' && !!realms && new Set(realms).size > 1;
  const { data: shares } = sharedQ.use(undefined, { enabled: several && mayRead });
  const shared = useCallback((id: string) => shares?.(id), [shares]);

  const picked = pick?.computer === computer.id ? pick.realm : from;
  const last = lastRealm(used, computer.id);
  const place = useMemo(() => realmPlace({ top, computer: realms, allowed, picked, last, shared }), [top, realms, allowed, picked, last, shared]);

  const line = place.is === 'choice' ? (
    <RealmChoice
      rows={place.realms.map((id) => {
        const row = known?.find((r) => r.id === id), name = row?.name ?? realmLabel(id);
        return { id, name: 'text' in name ? name.text : id, color: row?.tint || undefined, shared: shared(id) };
      })}
      chosen={place.chosen} asked={asked} inBox={inBox} isDisabled={isDisabled} onPick={(realm) => { setPick({ computer: computer.id, realm }); setAsked(0); }}
    />
  ) : place.is === 'failed' ? <RealmUnread computer={computer.name} onRetry={onRetry} busy={retrying} /> : null;

  return {
    place, realm: realmIn(place), picked: pick?.computer === computer.id, line,
    missing: asked > 0 && place.is === 'choice' && place.chosen === null,
    ask: useCallback(() => setAsked((n) => n + 1), []),
    // Only where it was a choice: the one realm there is needs no remembering.
    used: useCallback((realm: string) => { if (several && last !== realm) setUsed(withRealm(used, computer.id, realm)); }, [several, last, used, setUsed, computer.id]),
  };
}
