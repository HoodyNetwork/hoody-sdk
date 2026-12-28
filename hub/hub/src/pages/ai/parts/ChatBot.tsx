// Whose chat this is, at the start of the open chat's header line: the Bot's mark and name as an ordinary link to it. "Task of
// <Bot>" (one of its helpers' chats) leads to that Bot's Tasks, "<Bot>'s chat" (its own conversation) to the Bot.
//   - Only what the chat's own row says (its `origin`) counts, and only when it is this very Bot: on the chat's own computer, in
//     the chat's realm, and the same instance (both uids known and equal; the rule the chat list names a Bot by, chats.logic.ts).
//     A chat of no Bot, a row that does not say, and one that says too little have nothing here: no Bot is guessed.
//   - The Bot is read by core (useBotNamed: the list the side bar reads already, so its name is mostly there at once), and only
//     where this load has the Bots page. While it is read nothing is said; the header keeps its height either way.
//   - Deleted (one made again under its id is another Bot), unreadable, or in another realm than its chat: words, no link.
import { botIdOk, botKeyOf, hostEnv, isRealmId, isRealmOrGlobal, useBotNamed, useRealms, type ChatOrigin, type Target } from '@core';
import { LinkButton, Tag, usePageLink, useStrings } from '@kit';
import { botShape } from '@kit/pure';
import { links as bots } from '../../bots/links';
import strings from './ChatBot.strings.en.json';
import s from './Conversation.module.css';

export interface ChatBotProps {
  /** The chat's own computer, once it is found. */
  at: Target | null;
  /** The chat's realm. */
  realm: string;
  /** The Bot the chat's row names. */
  origin: ChatOrigin;
}

/** A Bot's mark, the same one its name has on every page (kit/botShape.ts), and the space before the name. */
function Mark({ name }: { name: string }) {
  if (hostEnv().browserPage !== true) return null;
  const [ink, path] = botShape(name);
  return (
    <>
      <svg className={s.botMark} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path fill="var(--hx-verdict-bg)" d="M0 0h16v13l-3 3H0z" />
        <path fill={ink} d={path} fillRule="evenodd" />
      </svg>
      {' '}
    </>
  );
}

export function ChatBot({ at, realm, origin }: ChatBotProps) {
  const t = useStrings(strings);
  const page = usePageLink('bots');
  const { selected: shown } = useRealms();
  // Enough is said to know the Bot again: its realm, its id and which instance of it.
  const known = page !== null && origin.uid !== '' && isRealmOrGlobal(origin.realm) && botIdOk(origin.botId);
  const here = known && origin.realm === realm;
  const read = useBotNamed(at, here ? { id: origin.botId, realm, uid: origin.uid } : null);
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
    <LinkButton variant="ghost" size="xs" literal shrink href={`${kind === 'task' ? bots.tab(key, 'work') : bots.item(key)}${other}`}>
      {name !== '' && <Mark name={name} />}
      {name === '' ? t(`${kind}Unnamed` as 'chatUnnamed') : t(kind, { bot: name })}
    </LinkButton>
  );
}
