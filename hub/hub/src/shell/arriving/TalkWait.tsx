// A Bot or an agent's chat opened on a phone: its face and name stand at the top at once, the talk follows. The name comes from what the
// shell has read already (menuWork.ts: the lists behind the menu, Home and the notifications), looked up by the address alone. So it is
// this talk's name or none: from a link nobody has read a list for, a quiet bar of the same height stands there.
// The same layer is drawn by the router (while the page left still stands), by the Bot's page and by the chat's page while they read, at
// the same place, so the change from one to the next is not seen.
import { hostEnv } from '@core';
import { SlimWait } from '@kit/agent/slim/SlimWait';
import { useGo } from '@kit/nav';
import { useIsPhone } from '@kit/overlays/shared';
import { type EarlyHead, EarlyHeadContext, type TalkAt } from '@kit/talkWait';
import { type ReactNode, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAllMenuChats, useMenuBots } from '../menuWork';
import { usePageLink } from '../pageLinks';
import { type HubPlace, TalkWaitSlot } from './slot';
import { sameTalk, talkAt, talkOfTail } from './talkAt.pure';

type Provider = ReturnType<typeof useAllMenuChats>[number]['provider'];
export interface KnownTalk { name: string; computer: { id: string; name: string }; state: 'needs' | 'running' | undefined; face: { kind: 'bot' } | { kind: 'agent'; provider: Provider } }

/** What the shell knows of a talk already; null when no list it has read holds it. */
export function useKnownTalk(at: TalkAt | null): KnownTalk | null {
  const bots = useMenuBots(), chats = useAllMenuChats(true);
  if (at?.kind === 'bot') {
    const b = bots.find((x) => x.key === at.key);
    return b ? { name: b.name, computer: { id: b.computer, name: b.computerName ?? '' }, state: b.waiting ? 'needs' : b.running ? 'running' : undefined, face: { kind: 'bot' } } : null;
  }
  const c = at && chats.find((x) => sameTalk(talkOfTail(x.tail), at));
  return c ? { name: c.title, computer: { id: c.computer.id, name: c.computer.name }, state: c.waiting ? 'needs' : c.active ? 'running' : undefined, face: { kind: 'agent', provider: c.provider } } : null;
}

/** Whether this window opens a talk over the whole screen: a phone's browser. */
export const useTalkFills = (): boolean => useIsPhone() && hostEnv().browserPage === true;

/** The name this layer showed last, and whose it is. */
let said: { at: TalkAt; name: string } | null = null;

/** The name that stood there for exactly this talk on the way in, for the page's own head until its read answers; null for any other. */
export const nameShown = (at: TalkAt): string | null => (said && sameTalk(said.at, at) ? said.name : null);

/** The layer itself. The caller decides that the talk is still opening, and that it fills the screen. */
export function TalkWait({ at }: { at: TalkAt }) {
  const known = useKnownTalk(at);
  const name = known?.name ?? null;
  useLayoutEffect(() => { said = name === null ? null : { at, name }; });
  const go = useGo();
  const list = usePageLink('bots')?.kind === 'hub' ? '/bots' : '/ai';
  return createPortal(
    <SlimWait face={known?.face} title={name} state={known?.state} computer={known?.computer} onChats={() => go(list)} />,
    document.body,
  );
}

/** For the router (slot.ts): only on the way into another talk, never while the talk that stands there changes its tab. */
export function RouteTalkWait({ at, drawn }: { at: HubPlace; drawn: HubPlace | null }) {
  const fills = useTalkFills();
  const next = talkAt(at.pathname, at.search);
  if (!fills || !next || sameTalk(next, drawn && talkAt(drawn.pathname, drawn.search))) return null;
  return <TalkWait at={next} />;
}

const EARLY: EarlyHead = { Layer: TalkWait, nameShown };

/** What the shell gives for it: the router's layer (slot.ts), and the pages' own on a phone (kit/talkWait.ts). */
export function TalkWaits({ children }: { children: ReactNode }) {
  return <TalkWaitSlot value={RouteTalkWait}><EarlyHeadContext value={useTalkFills() ? EARLY : null}>{children}</EarlyHeadContext></TalkWaitSlot>;
}
