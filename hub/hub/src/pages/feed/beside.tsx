// The Feed beside a Bot's conversation (page.ts tileViews; the Bots page draws it at the side of the chat, on a phone in a drawer
// over it). `target` is the Bot's row key, and after it the Feed that is meant where one is: `computer~realm~bot~feed`. It is the
// page's own Feed in little room, not a second one: the same card, the same deck, so an answer given here is given there. Which
// sheet is open is kept here, and which Feed is shown is said to the host; the address is the Bots page's.
//
// The person came to talk to the Bot. Nothing here takes the keyboard from them (Run's `beside`), and what needs a page of its own
// (a new Feed, one that is not started) leads to the Feed's.
import { Button, Drawing, ErrorState, Heading, SettingGroup, SettingRow, Stack, artFeed, useDrawer, useGo, useStrings } from '@kit';
import { useCore } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBots, useOpenToVisitors, type FeedBots } from './bots';
import { changes, useAccess, useAt, useChange, useFeeds, useWaitingAnswers, type At } from './data';
import { useKept } from './keep';
import { byNeed, links, type FeedSheet } from './links';
import { keepOpening } from './own';
import { BOTS_MOST, refusalWords } from './parts/AboutFields';
import { Frame, Reading, Said, Stop } from './parts/Frame';
import { Run } from './parts/Run';
import type { Feed } from './types';
import pageStrings from './strings.en.json';
import strings from './parts/Beside.strings.en.json';
import s from './feed.module.css';

interface Which {
  bot: string;
  /** The Feed the host means; '' where it means none. */
  named: string;
  /** What is shown now ('' while the Bot is in no Feed), so the host's own ways lead to the same one. */
  onShown: (feed: string) => void;
}

export default function Beside({ target, onTarget }: { target: string; onTarget?: (target: string) => void }) {
  const { gen } = useCore();
  // The Bot's key is core's botKeyOf: computer~realm~id.
  const [computer = '', realm = '', bot = '', named = ''] = target.split('~');
  const key = `${computer}~${realm}~${bot}`;
  return <Place key={`${gen} ${key}`} bot={bot} named={named} onShown={(feed) => onTarget?.(feed === '' ? key : `${key}~${feed}`)} />;
}

function Place(which: Which) {
  const at = useAt();
  // The Bots page draws this only for a Bot of the computer and the realm that are shown.
  if (at === 'none' || which.bot === '') return null;
  return <Frame><Gate at={at} {...which} /></Frame>;
}

/** Whether this computer has Feeds. Why not, and what helps, is on the Feed's page: here is only the way there. */
function Gate({ at, ...which }: Which & { at: At }) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const go = useGo();
  const access = useAccess();
  if (access.state === 'on') return <Mine at={at} {...which} />;
  if (access.state === 'reading') return <Reading />;
  if (access.state === 'failed') return <Said><ErrorState size="sm" title={p('read.failed')} error={access.error} onRetry={access.retry} /></Said>;
  return <Stop size="sm" icon="page-feed" title={p(`${access.state}.title`)} action={<Button onPress={() => go(links.list)}>{t('openPage')}</Button>} />;
}

/** The Feeds this Bot is in, one of them shown. */
function Mine({ at, bot, named, onShown }: Which & { at: At }) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const go = useGo();
  const list = useFeeds();
  const kept = useKept(at.target.container.id);
  useWaitingAnswers(at, kept);
  const bots = useBots(at);
  // The Feed on show: the one the host names, until another is chosen here.
  const [pick, setPick] = useState({ named, id: named });
  const id = pick.named === named ? pick.id : named;
  /** The sheet that is open, and the Feed it was opened over. */
  const [open, setOpen] = useState<{ feed: string; sheet: FeedSheet } | null>(null);
  // In a drawer already (a phone): no second one opens over it, the Feed's page has the sheets.
  const inDrawer = useDrawer() !== null;
  const mine = (list.data ?? []).filter((f) => f.bots.includes(bot));
  const need = (f: Feed) => ({ state: f.state, waiting: f.counts.waiting });
  const feed = mine.find((f) => f.id === id) ?? [...mine].sort((a, b) => byNeed(need(a), need(b)))[0];
  // The Bots page has a list of its own, which can be newer than this one: a Feed it names that is not in here is looked for
  // once more before another one takes its place, or the next answer would go to a Feed nobody opened.
  const [looked, setLooked] = useState('');
  const isMissing = list.data !== undefined && named !== '' && id === named && looked !== named && !mine.some((f) => f.id === named);
  const { refetch } = list;
  const look = useCallback((): void => { void refetch().then((r) => { if (!r.isError) setLooked(named); }); }, [refetch, named]);
  useEffect(() => { if (isMissing) look(); }, [isMissing, look]);
  // Once chosen it stays: each answer changes how many wait, and the card on show may not jump to another Feed for that.
  if (!isMissing && (pick.named !== named || (feed && feed.id !== id))) setPick({ named, id: feed?.id ?? id });
  // A sheet ends with its Feed: over the one that comes in its place (the Bot was taken out of the first, or the host names
  // another) the next change in Settings would go to a Feed nobody opened them for.
  if (open && open.feed !== feed?.id) setOpen(null);
  const shown = list.data && !isMissing ? feed?.id ?? '' : null;
  useEffect(() => { if (shown !== null && shown !== named) onShown(shown); }, [shown, named, onShown]);
  if (list.isError && (!list.data || isMissing)) return <Said><ErrorState size="sm" title={p('read.failed')} error={list.error} onRetry={look} /></Said>;
  if (!list.data || !kept || isMissing) return <Reading />;
  if (!feed) return <NoFeed at={at} bot={bot} bots={bots} feeds={list.data} />;
  const show = (next: string): void => { setOpen(null); setPick({ named, id: next }); };
  if (feed.state === 'new') {
    const other = mine.find((f) => f.state !== 'new');
    return (
      <Stop
        size="sm"
        icon="page-feed"
        picture={<Drawing art={artFeed} />}
        title={t('notStarted', { feed: feed.name })}
        body={t('notStartedBody')}
        action={<Button variant="primary" literal onPress={() => go(links.item(feed.id))}>{t('openFeed', { feed: feed.name })}</Button>}
        {...(other ? { secondary: <Button chip={false} literal onPress={() => show(other.id)}>{t('backTo', { feed: other.name })}</Button> } : {})}
      />
    );
  }
  return (
    <Run
      key={feed.id}
      beside
      at={at}
      feed={feed}
      feeds={mine}
      sheet={open?.feed === feed.id ? open.sheet : null}
      onSheet={(next, opens) => {
        if (!next || !inDrawer) return setOpen(next && { feed: feed.id, sheet: next });
        keepOpening(`${at.key}/${feed.id}`, opens ?? null);
        go(links.sheet(feed.id, next));
      }}
      onFeed={show}
      onNewFeed={() => go(links.beginWith(bot))}
      onGone={() => show('')}
    />
  );
}

/** The Bot is in no Feed: put into one that is there, or a new one with it. One that is open to visitors can be in none. */
function NoFeed({ at, bot, bots, feeds }: { at: At; bot: string; bots: FeedBots; feeds: readonly Feed[] }) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const go = useGo();
  const update = useChange(changes.update);
  const list = useFeeds();
  const [asked, setAsked] = useState('');
  /** The list is read once more before the press is sent; `failed`: it could not be. */
  const [reading, setReading] = useState<'now' | 'failed' | null>(null);
  /** false once this is gone from the page. */
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => { isHere.current = false; };
  }, []);
  const isOpen = useOpenToVisitors(at)(bot);
  const name = bots.nameOf(bot) ?? bot;
  if (isOpen) return <Stop size="sm" icon="page-feed" title={t('visitors', { bot: name })} body={t('visitorsBody')} />;
  const put = async (id: string): Promise<void> => {
    setAsked(id);
    setReading('now');
    // The Bots of a Feed are sent as one list: with the ones it has now, so one put in from another device meanwhile stays.
    // A read that is given up (the panel is closed, or another read takes its place) answers with the list from before and
    // without an error. That list is never sent: closed, nothing is; else it counts as not read.
    const from = Date.now();
    const now = await list.refetch();
    if (!isHere.current) return;
    const isUnread = now.isError || now.dataUpdatedAt < from;
    setReading(isUnread ? 'failed' : null);
    const f = isUnread ? undefined : now.data?.find((x) => x.id === id);
    // Gone, full or done already: the row, or the Feed in its place, says so by itself.
    if (!f || f.bots.includes(bot) || f.bots.length >= BOTS_MOST) return;
    await update.run({ feed: id, edit: { bots: [...f.bots, bot] } });
  };
  const busy = reading === 'now' || update.running;
  const begin = (): void => go(links.beginWith(bot));
  if (feeds.length === 0) {
    return <Stop size="sm" icon="page-feed" picture={<Drawing art={artFeed} />} title={t('none', { bot: name })} body={t('noneBody')} action={<Button variant="primary" literal onPress={begin}>{t('start', { bot: name })}</Button>} />;
  }
  return (
    <div className={s.besideNone}>
      <Stack gap={5}>
        {/* On the edge of the rows below it: one column, from the first word to the last button. */}
        <div className={s.besideHead}>
          <div className={s.besideArt}><Drawing art={artFeed} /></div>
          <Heading>{t('none', { bot: name })}</Heading>
          <span className={s.sideText}>{t('noneBody')}</span>
        </div>
        <SettingGroup title={t('putTitle', { bot: name })}>
          {feeds.map((f) => {
            const isFull = f.bots.length >= BOTS_MOST;
            const names = f.bots.flatMap((b) => bots.nameOf(b) ?? []);
            return (
              <SettingRow
                key={f.id}
                label={f.name}
                {...(names.length > 0 ? { help: t('with', { bots: names.join(', ') }) } : {})}
                {...(asked !== f.id ? {}
                  : reading === 'failed' ? { outcome: 'failed' as const, error: list.error, detail: p('read.failed') }
                  : { outcome: update.outcome, error: update.error, detail: update.outcome === 'failed' ? refusalWords(update.error, p) : undefined, onCheck: update.check, onStop: update.dismiss })}
                // Without the arrow of the one below: it is done here, no other page opens.
                actions={<Button size="sm" chip={false} busy={busy && asked === f.id} isDisabled={isFull || (busy && asked !== f.id)} {...(isFull ? { disabledReason: p('start.botsMost') } : {})} aria-label={t('putName', { bot: name, feed: f.name })} onPress={() => void put(f.id)}>{t('put')}</Button>}
              />
            );
          })}
          <SettingRow label={t('newFeed')} help={t('newHelp', { bot: name })} actions={<Button size="sm" aria-label={t('startNew', { bot: name })} onPress={begin}>{t('begin')}</Button>} />
        </SettingGroup>
      </Stack>
    </div>
  );
}
