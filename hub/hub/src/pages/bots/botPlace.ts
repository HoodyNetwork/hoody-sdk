// Where a new Bot goes under All realms. Nobody chose Global there: it is meant as "anywhere". An agent signed in with a key for some
// realms answers 404 for every other one, Global too, so its own status is asked first, and
// everything about the new Bot (its name, its models, the proof of a lost answer) then means one and the same realm.
import { useEffect, useState } from 'react';
import { agentSignInRoutes, api, capture, parseAgentStatus, useCore, type Ctx } from '@core';
import { computerTarget, newBotRealm } from './data';

export interface BotPlace {
  /** 'global' or a realm's id. */
  readonly realm: string;
  /** The agent serves several realms and not Global: which one is never guessed, the person chooses it at the top. */
  readonly pick?: true;
}

/** How long an open window waits before it asks an agent again that did not answer, or is not signed in yet. */
export const ASK_AGAIN_MS = 4000;

/** What the agent says; null: nothing to go by (not reached, not signed in, another account). */
async function placeSaid(computerId: string, ctx: Ctx, realm: string): Promise<BotPlace | null> {
  try {
    const says = parseAgentStatus(await api(agentSignInRoutes.status, { ctx, target: computerTarget(computerId) }), ctx.account);
    if (says.login !== 'ready') return null;
    if (!says.restricted) return { realm };
    return says.realmIds.length === 1 ? { realm: says.realmIds[0]! } : { realm, pick: true };
  } catch {
    return null;
  }
}

/** Reads it for one computer. An agent that says nothing to go by is taken to serve Global, as before. */
export async function botPlace(computerId: string, ctx: Ctx): Promise<BotPlace> {
  const realm = newBotRealm(ctx.realm);
  return realm === undefined ? { realm: ctx.realm } : await placeSaid(computerId, ctx, realm) ?? { realm };
}

/** The same for a window that is open on `computerId` (undefined: it asks nothing); Global until the agent has answered. `ask` asks again:
 *  a press goes by what the agent says then, not by an answer from before its sign-in, or by none. */
export function useBotPlace(computerId: string | undefined): BotPlace & { ask(on: string): Promise<BotPlace> } {
  const { realm: shown } = useCore();
  const [read, setRead] = useState<{ on: string; place: BotPlace } | null>(null);
  useEffect(() => {
    const realm = newBotRealm(shown);
    if (computerId === undefined || realm === undefined) return;
    let here = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    // Until it has answered: its address may still be on its way, and it may be signed in from this very window.
    const look = () => void placeSaid(computerId, capture(), realm).then((place) => {
      if (!here) return;
      if (place) setRead({ on: computerId, place });
      else again = setTimeout(look, ASK_AGAIN_MS);
    });
    look();
    return () => { here = false; clearTimeout(again); };
  }, [computerId, shown]);
  const plain = newBotRealm(shown);
  const ask = async (on: string): Promise<BotPlace> => {
    const place = await botPlace(on, capture());
    setRead({ on, place });
    return place;
  };
  return { ...(plain === undefined ? { realm: shown } : read !== null && read.on === computerId ? read.place : { realm: plain }), ask };
}
