// Why a Bot does not answer in groups, with the way out beside it, and how one group stands. Shown at the chats of a chat app, in the
// question before a group is approved, and at the steps for adding the Bot to a group.
import { useCore, useCurrentComputer } from '@core';
import { Band, Button, RowNote, StatusPill, useGo, useStringParts, useStrings } from '@kit';
import { Suspense, useState, type ReactNode } from 'react';
import { TakeOut, fromBot, links as feedLinks } from '../../feed/links';
import { chatStatus, onlyOwnerInGroups } from '../chatStatus';
import type { ClosedByFeed } from '../closed';
import { rereadBotAndFeeds, type BotView, type Channel, type ChatRow } from '../data';
import { botLinks } from '../links';
import { parseBotKey } from '../logic';
import pageWords from '../strings.en.json';
import strings from './GroupClosed.strings.en.json';

type ClosedBot = Pick<BotView, 'key' | 'id' | 'name' | 'closed'>;

/** The reason as one sentence with the Feed's name in it. Its parts, no component of its own: the terminal lets only parts flow as one line. */
function useReason(name: string, closed: ClosedByFeed | undefined): ReactNode {
  const tp = useStringParts(strings);
  if (!closed) return null;
  const feed = closed.feeds.find((f) => f.name !== '')?.name;
  const parts = { bot: <span data-literal="">{name}</span>, feed: <strong data-literal="">{feed}</strong> };
  if (closed.why === 'history') return tp(feed ? 'history' : 'historySome', parts);
  return tp(!feed ? 'inSome' : closed.feeds.length > 1 ? 'inMany' : 'in', parts);
}

/** The band, or nothing while no Feed stands against answers in groups. */
export function GroupClosed({ bot }: { bot: ClosedBot }): ReactNode {
  const t = useStrings(strings);
  const go = useGo();
  const shown = useCurrentComputer();
  const { realm } = useCore();
  const [asking, setAsking] = useState(false);
  const { closed } = bot;
  const reason = useReason(bot.name || bot.id, closed);
  if (!closed) return null;
  const at = parseBotKey(bot.key);
  // A change of a Feed goes to the computer and the realm the Hub shows. For a Bot of another one its tab "Feed" leads there first.
  const isShown = at !== null && at.computerId === shown?.container.id && at.realm === (realm === 'all' ? 'global' : realm);
  // One Feed can be left with one press. Of several the person chooses, in that Feed's settings.
  const only = closed.feeds.length === 1 ? closed.feeds[0] : undefined;
  const leave = (): void => {
    if (!isShown) go(botLinks.tab(bot.key, 'feed'));
    else if (only) setAsking(true);
    else go(closed.feeds[0] ? fromBot(feedLinks.sheet(closed.feeds[0].id, 'settings'), bot.key) : feedLinks.list);
  };
  return (
    <>
      <Band
        tone="warn"
        size="table"
        actsBelow
        /* noDetails: what the agent says of the Bot, not a rejection of a request */
        actions={(
          <>
            {closed.why === 'in'
              ? <Button size="sm" variant="secondary" onPress={leave}>{t('takeOut')}</Button>
              : <Button size="sm" variant="secondary" onPress={() => go(botLinks.action(bot.key, 'forget'))}>{t('clear')}</Button>}
            <Button size="sm" variant="ghost" onPress={() => go(botLinks.newBot(at?.computerId))}>{t('another')}</Button>
          </>
        )}
      >
        {reason}
      </Band>
      {asking && only && (
        <Suspense fallback={null}>
          <TakeOut feed={only.id} feedName={only.name} bot={bot.id} botName={bot.name || bot.id} onClose={() => { setAsking(false); rereadBotAndFeeds(); }} />
        </Suspense>
      )}
    </>
  );
}

/** What others in the group could get to read once the Bot answers there: said before every yes, on its own and with an approval. */
export function useFeedWarning(bot: ClosedBot | undefined, app: string): ReactNode {
  const tp = useStringParts(strings);
  if (!bot) return null;
  const feeds = bot.closed?.feeds ?? [];
  const feed = feeds.length === 1 ? feeds[0]?.name : undefined;
  return tp(feed ? 'ask.read' : 'ask.readSome', { bot: <span data-literal="">{bot.name || bot.id}</span>, app, feed: <strong data-literal="">{feed}</strong> });
}

/** The state of one group, in place of "Approved": approval alone does not say that the Bot answers. `shut` (BotView.shut): nor can
 *  this page then: such a Bot answers in no group, so a group says only whether it is approved. */
export function GroupStatusPill({ channel, chat, closed, shut = false }: { channel: Channel; chat: ChatRow; closed: ClosedByFeed | undefined; shut?: boolean | undefined }): ReactNode {
  const t = useStrings(strings);
  const p = useStrings(pageWords);
  const { code, tone, title } = chatStatus(channel, chat, closed);
  if (shut && tone === 'ok') return chat.state === 'approved' ? <StatusPill tone="ok" dot>{p('chan.chat.approved')}</StatusPill> : <StatusPill tone="warn" dot>{t('status.waiting')}</StatusPill>;
  // The dot of a warning is drawn as "?", which fits a group that asks. Before a reason it would make a question of it.
  const mark = tone === 'warn' && code !== 'waiting' ? { icon: 'warn' as const } : { dot: true };
  return <StatusPill tone={tone} {...mark}>{t(title)}</StatusPill>;
}

/** Whom the Bot answers in a group the owner approved: not every member. Nothing where any member is answered, or nobody is (`shut`, BotView.shut). */
export function GroupWho({ channel, shut = false }: { channel: Channel; shut?: boolean | undefined }): ReactNode {
  const t = useStrings(strings);
  const only = onlyOwnerInGroups(channel);
  return shut || only === null ? null : <RowNote>{t(only ? 'who.onlyYou' : 'who.known')}</RowNote>;
}
