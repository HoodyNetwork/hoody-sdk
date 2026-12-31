// The AI layout's main region for the chat routes: /ai and /ai/new are New chat (pages/ai/new). ChatHead names
// a chat that cannot be read here: its title, computer · realm and folder (the open chat itself is
// parts/Conversation.tsx). Read-only.
import { hostEnv } from '@core';
import { Link, useContainerNarrow, useGo, useStrings } from '@kit';
import { ChatHead as Head } from '@kit/chat/ChatHead';
import { MAY } from '@kit/chat/shape';
import type { ReactNode } from 'react';
import { links } from '../links';
import { providerOf } from '../menu/list.logic';
import { NewChat } from '../new/NewChat';
import { keyOf } from './chats.logic';
import { PANE_MIN_PAGE, useAiChats, useRealmName } from './Pane';
import { whereLine } from './Pane.pure';
import strings from './Pane.strings.en.json';
import s from './Pane.module.css';

/** /ai (desktop) and /ai/new: New chat. */
export function ChatsHome() {
  return <NewChat />;
}

export interface ChatHeadProps {
  sid: string;
  /** The link's computer handle and realm (the chat's own reference, not the top bar's). */
  computer: string;
  realm: string;
  /** The chat's computer by name, once the host found it (any computer, not only the top bar's). */
  name?: string;
  /** The host found the chat's computer and it is the top bar's (useChatComputer `here`): the top bar's list may name it. Never
   *  from the handle alone (a refused or not yet found computer borrows nothing from the top bar's). */
  onTop?: boolean;
  /** The chat's title and folder as the host read them on its own computer (null / '': not read). */
  title?: string | null;
  folder?: string;
  /** Whose chat it is, with the way to it (ChatBot.tsx). */
  owner?: ReactNode;
}

/** The computer name a handle carries (name.last4, core computerHandle): what the person named it, without the id letters. A
 *  text that is not a handle is shown as it is. */
function nameOfHandle(handle: string): string {
  const dot = handle.lastIndexOf('.');
  return dot >= 1 && handle.length - dot - 1 === 4 ? handle.slice(0, dot) : handle;
}

export function ChatHead({ sid, computer, realm, name: found, onTop = false, title, folder, owner }: ChatHeadProps) {
  const t = useStrings(strings);
  const c = useAiChats();
  const realmName = useRealmName();
  const go = useGo();
  const narrow = useContainerNarrow(PANE_MIN_PAGE);
  // The top bar's list names a chat of its own computer once the host found it there; another computer's chat is named by
  // what the host read on it, else by the name its reference carries (the handle without its id letters).
  const row = onTop && c ? c.chats.rows?.find((r) => r.key === keyOf(realm, sid)) : undefined;
  const name = found || nameOfHandle(computer);
  const shown = row?.title || title || t('row.untitled');
  const cwd = row?.cwd || folder || '';
  // The head the chat keeps once it is open, so nothing jumps when its talk arrives.
  if (hostEnv().browserPage) {
    const provider = row ? providerOf(row) : 'hoody';
    return (
      <div className={s.chatLead}>
        <Head
          chat={{ kind: 'agent', key: `${realm}/${sid}`, title: shown, who: { name: shown, provider }, model: { label: '', provider }, state: 'loading', can: { folder: MAY }, place: { computer: name, realm: realmName(realm), ...(cwd ? { folder: cwd } : {}) } }}
          onChats={() => go(links.tab)} {...(owner ? { owner } : {})}
        />
      </div>
    );
  }
  return (
    <header className={s.chatHead}>
      {narrow && (
        <Link href={links.tab} variant="nav">
          {t('main.back')}
        </Link>
      )}
      <h2>{shown}</h2>
      <span className={s.chatMeta}>
        {whereLine(t, name, realmName(realm))}
        {cwd ? ` · ${cwd}` : ''}
      </span>
      {owner && <div className={s.chatOwner}>{owner}</div>}
    </header>
  );
}
