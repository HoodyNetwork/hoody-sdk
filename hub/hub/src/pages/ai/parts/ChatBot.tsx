// Whose chat this is, at the start of the open chat's header line: the Bot's mark and name as an ordinary link to it: "For <Bot>"
// (an agent the Bot started), "<Bot>'s chat" (its own conversation). Both lead to the Bot.
//   - Only what the chat's own row says (its `origin`) counts, and only when it is this very Bot: on the chat's own computer, in
//     the chat's realm, and the same instance (both uids known and equal; the rule the chat list names a Bot by, chats.logic.ts).
//     A chat of no Bot, a row that does not say, and one that says too little have nothing here: no Bot is guessed.
//   - The Bot is read by core (useBotNamed: the list the side bar reads already, so its name is mostly there at once), and only
//     where this load has the Bots page. While it is read nothing is said; the header keeps its height either way.
//   - Deleted (one made again under its id is another Bot), unreadable, or in another realm than its chat: words, no link.
import { botIdOk, botKeyOf, isRealmId, isRealmOrGlobal, useBotNamed, useRealms, type ChatOrigin, type Target } from '@core';
import { SignText, LinkButton, Tag, usePageLink, useStrings } from '@kit';
import { links as bots } from '../../bots/links';
import strings from './ChatBot.strings.en.json';

export interface ChatBotProps {
  /** The chat's own computer, once it is found. */
  at: Target | null;
  /** The chat's realm. */
  realm: string;
  /** The Bot the chat's row names. */
  origin: ChatOrigin;
}

/** What is known of the Bot a chat's row names: `known` (the row says enough to ask), `here` (it is in the chat's own realm). */
function useChatBot(at: Target | null, realm: string, origin: ChatOrigin | null | undefined) {
  const page = usePageLink('bots');
  const known = !!origin && page !== null && origin.uid !== '' && isRealmOrGlobal(origin.realm) && botIdOk(origin.botId);
  const here = known && origin.realm === realm;
  const read = useBotNamed(at, here ? { id: origin.botId, realm, uid: origin.uid } : null);
  return { known, here, read };
}

/** The Bot's name for the talk, the very one the header shows; '' while it is not proven. The talk reads it by itself: on a narrow
 *  page the header names the Bot only in its card, which is mostly closed. */
export function useChatBotName(at: Target | null, realm: string, origin: ChatOrigin | null | undefined): string {
  const { here, read } = useChatBot(at, realm, origin);
  return here && at && read.k === 'found' ? read.name : '';
}

export function ChatBot({ at, realm, origin }: ChatBotProps) {
  const t = useStrings(strings);
  const { selected: shown } = useRealms();
  const { known, here, read } = useChatBot(at, realm, origin);
  if (!known) return null;
  if (!here) return <Tag>{t('elsewhere')}</Tag>;
  if (read.k === 'gone' || read.k === 'unread') return <Tag>{t(read.k)}</Tag>;
  if (read.k !== 'found' || !at) return null;
  const { name } = read;
  const kind = origin.ref ? 'task' : 'chat';
  const key = botKeyOf(at.container.id, realm, origin.botId);
  // Another realm is shown: the Bots page shows this Bot's once the link takes its realm along (All realms shows every Bot).
  const other = shown !== 'all' && shown !== realm ? `&open_realm=${isRealmId(realm) ? realm : 'all'}` : '';
  return (
    <LinkButton variant="ghost" size="xs" literal shrink href={`${bots.item(key)}${other}`}>
      <SignText sign={name ? { bot: name } : undefined} cut>
        {name === '' ? t(`${kind}Unnamed` as 'chatUnnamed') : t(kind, { bot: name })}
      </SignText>
    </LinkButton>
  );
}
