// A signed-out agent on a page of AI that has no sign-in of its own (Rules, Models, Knowledge…): one line with the button above the page,
// only where the menu, which has it otherwise, isn't drawn (a phone, a folded menu). Never both.
import { useMemo, useState } from 'react';
import { agentLogin, agentSignedOut, useMedia, useStrings } from '@kit';
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { usePlacesInMenu } from '../menu/shown';
import { useChats, type ChatsAt } from './data';
import strings from './Pane.strings.en.json';

/** The menu's own edge: under it the menu is a drawer, there but out of sight until it is opened over the page. */
const PHONE = '(width < 768px)';

/** Once shown it stays mounted, so a change of width or an unfolded menu does not make it forget a sign-in on its way. */
export function SignInLine({ at, name }: { at: ChatsAt; name: string }) {
  const phone = useMedia(PHONE);
  const inMenu = usePlacesInMenu();
  const show = phone || !inMenu;
  const [asked, setAsked] = useState(show);
  if (show && !asked) setAsked(true);
  return asked ? <Line at={at} name={name} show={show} /> : null;
}

function Line({ at, name, show }: { at: ChatsAt; name: string; show: boolean }) {
  const t = useStrings(strings);
  const id = at.target.container.id;
  const chats = useChats(at);
  const unsure = agentLogin(chats.error) === 'unsure';
  const comp = useMemo<SignInComp>(() => ({ id, name, agent: { writer: false, writerWhy: 'login', signIn: 'offer', unsure } }), [id, name, unsure]);
  const state = useAgentSignIn(comp, null, () => chats.reread());
  if (!show || !agentSignedOut(chats.error) || !!chats.rows?.length) return null;
  return <AgentSignIn comp={comp} state={state} place="own" need={t('list.agentOut')} />;
}
