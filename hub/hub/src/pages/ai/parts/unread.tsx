// The computers whose chats a list could not read, for the kit's one row (UnreadComputers): the menu, the menu of one computer and See
// all say it the same way. A read still in flight is no gap to tell.
import { useMemo } from 'react';
import { computerHref, computerSel } from '@core';
import { agentLogin, agentSignedOut, useShellData, type UnreadComputer, type UnreadReason } from '@kit';
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import type { AllChatsRead } from './AllReads';
import type { ComputerGap } from './allChats.logic';

/** `tells`: which computers the list speaks of here (default: every one with a gap). */
export function useUnreadChats(all: AllChatsRead, tells: (id: string, gap: ComputerGap) => boolean = () => true): UnreadComputer[] {
  const { computers } = useShellData();
  return (all.followed ?? []).flatMap((c): UnreadComputer[] => {
    const gap = all.gapOf(c.id);
    if (!gap || gap.kind === 'reading' || !tells(c.id, gap)) return [];
    const error = all.errorOf?.(c.id);
    const login = agentLogin(error);
    const again = () => all.refreshOf(c.id);
    const reason: UnreadReason = login === 'signedOut' ? 'signedOut' : login ? 'unsure'
      : gap.kind !== 'notRead' ? 'noAnswer' : gap.why === 'stopped' ? 'off' : gap.why === 'cap' ? 'limit' : gap.why;
    return [{
      id: c.id, name: c.name, reason, href: computerHref(computerSel(c)), color: computers.find((x) => x.id === c.id)?.color,
      refresh: gap.kind === 'notRead' ? undefined : again,
      ...(agentSignedOut(error) ? { signIn: () => <SignIn id={c.id} name={c.name} unsure={login === 'unsure'} again={again} /> } : {}),
    }];
  });
}

/** It runs, so an agent may be at work there that no list shows. */
export const mayWork = (c: UnreadComputer): boolean => c.reason !== 'off' && c.reason !== 'attention' && c.reason !== 'starting';

/** Signs the agent of one computer in, inside the panel of those that could not be read. */
function SignIn({ id, name, unsure, again }: { id: string; name: string; unsure: boolean; again: () => void }) {
  const comp = useMemo<SignInComp>(() => ({ id, name, agent: { writer: false, writerWhy: 'login', signIn: 'offer', unsure } }), [id, name, unsure]);
  // Its row goes as soon as its chats are read; this read only starts that.
  const state = useAgentSignIn(comp, null, async () => { again(); return false; });
  return <AgentSignIn comp={comp} state={state} place="own" />;
}
