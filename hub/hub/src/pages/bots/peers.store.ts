// The Bot-to-Bot section's read memory (what peers.data.ts last read of each Bot's messaging and pairs), kept apart from
// peers.data.ts so the Link and keys tab can ask whether a link carries an active pair without loading the SDK helper:
// the section (parts/Peers.tsx, with peers.data.ts and the helper) is its own chunk, loaded where it shows. Only
// peers.data.ts writes here; its sign-out and teardown hooks clear it (nothing is stored before it loads).
import { alive, type AgentLogin, type Ctx } from '@core';
import { useSyncExternalStore } from 'react';
import type { PeerFailure } from './peers.logic';
import type { BotMessagingState, BotPeerView } from './peers.sdk';

export interface PeerRead {
  /** Messaging on this Bot, or why it could not be read. */
  messaging: BotMessagingState | null;
  messagingError: PeerFailure | null;
  /** Read only while messaging says the agent does not know its owner: what the agent's own sign-in status says for this
   *  account (`ready` and `identity`: signed in, still looking its owner up). Null: not read, or no answer to go by. */
  agentLogin: AgentLogin | null;
  /** The pairs this Bot asks or answers in, merged with both Bots' contacts; null until read or when the read failed. */
  views: BotPeerView[] | null;
  listError: PeerFailure | null;
  loading: boolean;
  /** When the last read finished (ms), 0 before. */
  at: number;
}

export interface ReadEntry extends PeerRead {
  /** The read's order (a later read is never replaced by an earlier one) and the context it was made in. */
  seq: number;
  ctx: Ctx | null;
}

/** The section's memory for this page life, by Bot key (outside any render: a remount keeps it, a reload forgets it). */
export const reads = new Map<string, ReadEntry>();
const listeners = new Set<() => void>();
let version = 0;
export const emit = (): void => {
  version++;
  listeners.forEach((l) => l());
};
export const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The store's change count, for a hook that follows every change. */
export const storeVersion = (): number => version;

/** Whether a Bot's link answers a permission that is on, from the page's last read of that Bot's permissions (no read of
 *  its own): turning the link off pauses those questions too. */
export function useLinkCarriesPairs(key: string | undefined, linkId: string | null): boolean {
  useSyncExternalStore(subscribe, () => (key ? reads.get(key) : undefined));
  return linkCarriesPairs(key, linkId);
}
export function linkCarriesPairs(key: string | undefined, linkId: string | null): boolean {
  const entry = key ? reads.get(key) : undefined;
  if (!entry || !linkId || (entry.ctx !== null && !alive(entry.ctx))) return false;
  return (entry.views ?? []).some((v) => v.pair.state === 'active' && v.pair.answerer.bot_url_id === linkId);
}
