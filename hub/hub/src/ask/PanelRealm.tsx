// The realm of the side panel's next new chat, while All realms stands at the top: the same line above the message box, by the same rule,
// as on New and in Browsers (kit/chat useRealmPlace). The engine makes the chat there (opts.ownRealm); this tells it what stands chosen.
import { useEffect, useImperativeHandle, useRef, type RefObject } from 'react';
import { useRealmPlace } from '@kit/chat/useRealmPlace';
import type { AskEngine, Snapshot } from './engine';
import s from './PanelParts.module.css';

export interface RealmAsk {
  /** Send was pressed. True: no realm stands chosen, the choice opens and nothing may go. */
  ask: () => boolean;
  /** The chat started: its realm stands chosen here next time. */
  used: () => void;
}

/** What the engine stops at for want of a realm: this line says it, above a message box that takes text all the same. */
export const REALM_BLOCKS: ReadonlySet<string> = new Set(['ask.pickRealmTop', 'ask.realmsUnread']);

export function PanelRealm({ eng, snap, computer, asks }: { eng: AskEngine; snap: Snapshot; computer: string; asks: RefObject<RealmAsk | null> }) {
  const checking = snap.phase === 'checking';
  const { computer: realms, allowed } = eng.realmFacts;
  // Read again after it failed: the line stays, its button turning, until the answer is there.
  const unread = useRef(false);
  if (!checking) unread.current = realms === null;
  const { place, realm, line, ask, used } = useRealmPlace({
    computer: { id: eng.slot.computer, name: computer },
    realms: realms ?? (checking && !unread.current ? undefined : null),
    allowed, onRetry: () => eng.open(), retrying: checking,
  });
  useEffect(() => { if (realm !== null) eng.pickRealm(realm); }, [eng, realm, snap.phase]);
  const open = place.is === 'choice' && realm === null;
  useImperativeHandle(asks, () => ({
    ask: () => { if (open) ask(); return open; },
    used: () => { if (realm !== null) used(realm); },
  }), [open, ask, realm, used]);
  // While the panel opens, a chat made before may be on its way in: the question waits until a new one stands here.
  const stood = useRef(false);
  if (!checking) stood.current = true;
  return stood.current && line ? <div className={s.realm}>{line}</div> : null;
}
