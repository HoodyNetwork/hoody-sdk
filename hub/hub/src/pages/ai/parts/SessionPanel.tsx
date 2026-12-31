// SessionPanel: Details → Session of the open chat, the kit's SessionTab on this page's data. It mounts only while the
// Session tab is open, so the agents list is read then and not for every chat opened.
//
// The agents the chat may switch to come from the agents list of the chat's own realm (sessionAgents.ts). The models are the same list as in
// the message box, with the same way on to a new chat (useOtherPrograms). New agent under the agent picker opens New agent on the Agents page in the chat's realm
// (chatNewAgentLink against the realm the Agents page reads now, aiRealm.ts: the realm goes along when it is another; not offered when
// no link can name it). Inside the tab, after its own sections, the chat's own automatic-review and helpers settings (ChatSettings).
// The Agents page acts on the TOP BAR's computer: New agent is offered only for a chat on it (`onTop`); a chat on another computer keeps its
// own reads and switches here, without it.
import { useSyncExternalStore } from 'react';
import { useRealms, type Target } from '@core';
import { useOtherPrograms, type ChatModelBoxProps } from '../../../ask/panel/ModelBox';
import { useAiRealm } from '../aiRealm';
import { SessionTab, useGo, useStrings, type ApprovalData, type ConversationSource } from '@kit';
import { pageFaq } from '../faq';
import { chatNewAgentLink, links } from '../links';
import strings from '../strings.en.json';
import { useSessionAgents } from './sessionAgents';
import { ChatSettings } from './ChatSettings';

/** `member` … `onNewChat`: what the message box's own model list gets (ModelBox), so both lead the same way. */
export interface SessionPanelProps extends Pick<ChatModelBoxProps, 'member' | 'reading' | 'useCarry' | 'onNewChat'> {
  /** The computer whose agent runs the chat. */
  target: Target;
  /** The chat runs on the top bar's computer (the one the Agents and Models & keys pages act on). */
  onTop: boolean;
  session: string;
  /** The computer's and the realm's names as the header shows them. */
  computer: string;
  realm: string;
  /** The chat's realm as the link names it (the wire value). */
  realmId: string;
  /** The open chat's source: its capability table tells the tab when the chat is asleep on the computer (live changes wait for a message). */
  source?: ConversationSource;
  /** The page's approvals read of this chat and the source's switch of Allow everything: the tab shows and changes the same
   *  state as the composer's approval-mode chip. */
  approval?: ApprovalData;
  modelFocus?: number;
  setYolo?: (want: boolean) => boolean;
}

const none = () => () => undefined;
const nothing = () => null;

export function SessionPanel({ target, onTop, session, computer, realm, realmId, source, approval, setYolo, modelFocus, member, reading, useCarry, onNewChat }: SessionPanelProps) {
  const other = useOtherPrograms({ session, member, reading, useCarry, onNewChat });
  // Drawn again whenever the chat's facts move (asleep → awake), so the tab reads the table afresh.
  useSyncExternalStore(source ? source.subscribe : none, source ? source.snapshot : nothing);
  const { names: agents, retry: agentsAgain } = useSessionAgents(target, realmId);
  const go = useGo();
  // The approvals' Strict option ends its Why with the tab's question (the kit cannot read a page's FAQ).
  const { byId } = pageFaq(useStrings(strings));
  // For a chat on the top bar's computer, the Agents page reads the realm aiRealm decides there; another computer's chat gets no link.
  const pageRealm = useAiRealm();
  const realmPin = useRealms().pinned;
  const newAgentHref = onTop ? chatNewAgentLink(realmId, pageRealm.deciding ? '' : pageRealm.realm, realmPin !== null) : '';
  // The chat's own automatic-review and helpers settings: only for the open chat (its capability table and its key), drawn inside
  // the tab, after its own sections.
  const own = source ? <ChatSettings target={target} session={session} realm={realmId} source={source} /> : undefined;
  return <SessionTab target={target} session={session} computer={computer} realm={realm} realmId={realmId} modelFocus={modelFocus} claudeCode other={other} strictFaq={byId.strictApprovals} {...(newAgentHref ? { onNewAgent: () => go(newAgentHref) } : {})} {...(agents !== undefined ? { agents, onAgentsRetry: agentsAgain } : {})} {...(source ? { chat: source } : {})} {...(approval ? { approval } : {})} {...(setYolo ? { setYolo } : {})} {...(own ? { extra: own } : {})} />;
}
