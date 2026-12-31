// The Feed of one Bot, on that Bot's page (page.ts tileViews; the Bots page draws it in the Bot's tab "Feed", or beside its
// conversation where a wide window has room for both). `target` is the Bot's row key, and after it the Feed that is meant where one
// is: `computer~realm~bot~feed` (links.ts NEW for one that is begun). It is the page's own Feed in little room, not a second one:
// the same questions of a new one, the same Start, the same card and deck, so an answer given here is given there. Which sheet is
// open is kept here, and which Feed is shown is said to the host; the address is the Bots page's.
//
// The person may be writing to the Bot beside it. Nothing here takes the keyboard from them (Run's `beside`), and no answer leaves
// the Bot's page: only the line about the other Bots' questions leads to the Feed's page, and Gate where this computer has no Feeds.
import { Button, ErrorState, IconButton, SettingGroup, SettingRow, Stack, useDrawer, useGo, useSearchParam, useStrings } from '@kit';
import { useCore } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBots, useOpenToVisitors, type FeedBots } from './bots';
import { changes, feedsNow, useAccess, useAt, useChange, useFeeds, useWaitingAnswers, type At } from './data';
import { useHere } from './here';
import { useKept } from './keep';
import { EXAMPLE, NEW, byNeed, links, type FeedSheet } from './links';
import { BOTS_MOST, refusalWords } from './parts/AboutFields';
import { Begin } from './parts/Begin';
import { BotSignIn } from './parts/BotWaits';
import { EmptyFeed, Example } from './parts/Example';
import { Frame, Reading, Said, Stop } from './parts/Frame';
import { Instead } from './parts/Panel';
import { Run } from './parts/Run';
import { SettingsSheet, useBegunActions, type FeedGone } from './parts/SettingsSheet';
import { Start } from './parts/Start';
import type { Feed } from './types';
import pageStrings from './strings.en.json';
import strings from './parts/Beside.strings.en.json';
import first from './parts/First.strings.en.json';

interface Which {
  bot: string;
  /** The Feed the host means; '' where it means none. */
  named: string;
  /** What is shown now (NEW while a new one is begun, '' while the Bot is in none), so the host's own ways lead to the same. */
  onShown: (feed: string) => void;
  end?: ReactNode;
  menuAt?: HTMLElement | null | undefined;
}

/** `end`: what the host draws on the line over the cards, before "More" (its own way to close this, for one). `menuAt`: the place
 *  in the host's own head where "More" stands instead, null until that head is drawn. */
export default function Beside({ target, onTarget, end, menuAt }: { target: string; onTarget?: (target: string) => void; end?: ReactNode; menuAt?: HTMLElement | null }) {
  const { gen } = useCore();
  // The Bot's key is core's botKeyOf: computer~realm~id.
  const [computer = '', realm = '', bot = '', named = ''] = target.split('~');
  const key = `${computer}~${realm}~${bot}`;
  // Only what a Feed looks like: it reads nothing, so the host can show it for a Bot of another computer or realm too.
  if (named === EXAMPLE) return <Example />;
  return <Place key={`${gen} ${key}`} bot={bot} named={named} end={end} menuAt={menuAt} onShown={(feed) => onTarget?.(feed === '' ? key : `${key}~${feed}`)} />;
}

function Place(which: Which) {
  const at = useAt();
  // The Bots page draws this only for a Bot of the computer and the realm that are shown.
  if (at === 'none' || which.bot === '') return null;
  // Another computer is another view, as on the Feed's page: what waits here for a read never goes on with that one's list.
  return <Frame><Gate key={at.key} at={at} {...which} /></Frame>;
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

/** The Feeds this Bot is in, one of them shown, or the new one that is begun for it. */
function Mine({ at, bot, named, onShown, end, menuAt }: Which & { at: At }) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const list = useFeeds();
  const kept = useKept(at.target.container.id);
  useWaitingAnswers(at, kept);
  const bots = useBots(at);
  // The Feed on show: the one the host names, until another is chosen here.
  const [win, setWin] = useSearchParam('win');
  const shownWindow = useRef(win);
  useEffect(() => { shownWindow.current = win; }, [win]);
  const [pick, setPick] = useState({ named, id: named });
  const id = pick.named === named ? pick.id : named;
  /** The sheet that is open, and the Feed it was opened over. */
  const [open, setOpen] = useState<{ feed: string; sheet: FeedSheet } | null>(null);
  /** In a drawer already (a phone): no second one opens over it. */
  const inDrawer = useDrawer() !== null;
  /** The Feed made here: it stays in sight also when the agent put another Bot into it than this one. */
  const [made, setMade] = useState('');
  const mine = (list.data ?? []).filter((f) => f.bots.includes(bot) || f.id === made);
  // Its own questions, as the Bots page counts them: both name the same Feed then.
  const need = (f: Feed) => ({ state: f.state, waiting: f.attached?.find((a) => a.bot === bot)?.waiting ?? 0 });
  const here = useHere();
  const { begun: drafts, clear } = useBegunActions(at);
  // A Bot in no Feed resumes its questions automatically until the person presses Close.
  const begun = drafts.some((b) => b.bot === bot);
  const [left, setLeft] = useState(false);
  /** The questions were opened by a press in here: the first one gets the keyboard then, else it stays where it is. */
  const [began, setBegan] = useState(false);
  const [asking, setAsking] = useState(bot);
  const isVisited = useOpenToVisitors(at)(bot);
  const isNew = !isVisited && (id === NEW || (mine.length === 0 && begun && !left));
  const feed = isNew ? undefined : mine.find((f) => f.id === id) ?? [...mine].sort((a, b) => byNeed(need(a), need(b)))[0];
  // The Bots page has a list of its own, which can be newer than this one: a Feed it names that is not in here is looked for
  // once more before another one takes its place, or the next answer would go to a Feed nobody opened.
  // `since`: a list read after that is the answer, whichever read brought it. The end of this one read says nothing: when another
  // takes its place it is given up, and answers with the list from before.
  const [sought, setSought] = useState({ feed: '', since: 0 });
  const isSought = sought.feed === named;
  const isMissing = list.data !== undefined && named !== '' && named !== NEW && id === named &&!mine.some((f) => f.id === named) && !(isSought && list.dataUpdatedAt >= sought.since);
  const { refetch } = list;
  useEffect(() => {
    if (!isMissing || isSought) return;
    setSought({ feed: named, since: Date.now() });
    void refetch();
  }, [isMissing, isSought, named, refetch]);
  // Once chosen it stays: each answer changes how many wait, and the card on show may not jump to another Feed for that.
  const now = isNew ? NEW : feed?.id;
  if (!isMissing && (pick.named !== named || (now !== undefined && now !== id))) setPick({ named, id: now ?? id });
  // A sheet ends with its Feed: over the one that comes in its place (the Bot was taken out of the first, or the host names
  // another) the next change in Settings would go to a Feed nobody opened them for.
  if (open && open.feed !== feed?.id) setOpen(null);
  // Start over can let another Bot ask, the first one of that Feed. Once those questions are left the next ones are this Bot's
  // again, also when the host opens them.
  if (!isNew && asking !== bot) setAsking(bot);
  const shown = list.data && !isMissing ? now ?? '' : null;
  useEffect(() => { if (shown !== null && shown !== named) onShown(shown); }, [shown, named, onShown]);
  if (list.isError && (!list.data || isMissing)) return <Said><ErrorState size="sm" title={p('read.failed')} error={list.error} onRetry={() => void refetch()} /></Said>;
  if (!list.data || !kept || isMissing) return <Reading />;
  const show = (next: string): void => { setOpen(null); setPick({ named, id: next }); };
  const begin = (asker = bot): void => { setAsking(asker); setLeft(false); setBegan(true); show(NEW); };
  const gone: FeedGone = (target, restart) => {
    if (!here() || shownWindow.current !== win) return;
    if (win?.startsWith('feed-')) setWin(undefined, { replace: true });
    if (restart) {
      const asker = target.bots[0] ?? '';
      clear(asker);
      begin(asker);
    } else if (target.id === feed?.id) show('');
  };
  const started = mine.find((f) => f.id !== feed?.id && f.state !== 'new');
  if (isNew) {
    /** Close returns to a Feed this Bot is in, or to its page for starting one. */
    const other = started ?? mine[0];
    const leave = (): void => { setLeft(true); show(other?.id ?? ''); };
    return (
      <Begin
        at={at}
        key={asking}
        bot={asking}
        onGone={gone}
        feeds={list.data}
        bots={bots}
        onFeed={show}
        onNewFeed={begin}
        onMade={(id) => { setMade(id); onShown(id); }}
        onLeave={leave}
        takesFocus={began}
      />
    );
  }
  if (!feed) return <NoFeed at={at} bot={bot} bots={bots} feeds={list.data} onBegin={() => begin()} />;
  const sheet = open?.feed === feed.id ? open.sheet : null;
  if (feed.state === 'new') {
    const settings = sheet === 'settings' && <SettingsSheet at={at} feed={feed} inline={inDrawer} onClose={() => setOpen(null)} onGone={gone} />;
    if (settings && inDrawer) return <Instead title={p('set.title')} onBack={() => setOpen(null)}>{settings}</Instead>;
    return (
      <>
        <Start
          key={feed.id}
          at={at}
          feed={feed}
          feeds={mine}
          bots={bots}
          onFeed={show}
          onNewFeed={begin}
          onGone={gone}
          onSettings={() => setOpen({ feed: feed.id, sheet: 'settings' })}
          {...(started ? { onLeave: () => show(started.id), leaveSays: t('backTo', { feed: started.name }) } : {})}
        />
        {settings}
      </>
    );
  }
  return (
    <Run
      key={feed.id}
      beside={bot}
      end={end}
      menuAt={menuAt}
      at={at}
      feed={feed}
      feeds={mine}
      sheet={sheet}
      onSheet={(next) => setOpen(next && { feed: feed.id, sheet: next })}
      onFeed={show}
      onNewFeed={begin}
      onGone={gone}
    />
  );
}

function GoOn({ onPress }: { onPress: () => void }) {
  const t = useStrings(pageStrings);
  return <Button size="sm" chip={false} onPress={onPress}>{t('top.goOn')}</Button>;
}

/** The Bot is in no Feed: an example of one, a new one with it, or into one that is there. One that is open to visitors can be in none. */
function NoFeed({ at, bot, bots, feeds, onBegin }: { at: At; bot: string; bots: FeedBots; feeds: readonly Feed[]; onBegin: () => void }) {
  const p = useStrings(pageStrings);
  const t = useStrings(strings);
  const tf = useStrings(first);
  const { begun: drafts, clear } = useBegunActions(at);
  const begun = drafts.find((b) => b.bot === bot);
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
    // Only a list the computer gave after the press counts, never the one from before; and nothing is sent once this is gone.
    const now = await feedsNow();
    if (!isHere.current) return;
    setReading(now ? null : 'failed');
    const f = now?.find((x) => x.id === id);
    // Gone, full or done already: the row, or the Feed in its place, says so by itself.
    if (!f || f.bots.includes(bot) || f.bots.length >= BOTS_MOST) return;
    await update.run({ feed: id, edit: { bots: [...f.bots, bot] } });
  };
  const busy = reading === 'now' || update.running;
  if (feeds.length === 0) {
    return <EmptyFeed title={t('none', { bot: name })} body={t('noneBody')} bot={name} action={<Button variant="primary" literal onPress={onBegin}>{t('start', { bot: name })}</Button>} />;
  }
  return (
    <EmptyFeed title={t('none', { bot: name })} body={t('noneBody')} bot={name} action={begun ? undefined : <Button variant="primary" literal onPress={onBegin}>{t('start', { bot: name })}</Button>}>
      <Stack gap={5}>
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
                actions={<Button size="sm" chip={false} busy={busy && asked === f.id} isDisabled={isFull || (busy && asked !== f.id)} {...(isFull ? { disabledReason: p('start.botsMost') } : {})} aria-label={t('putName', { bot: name, feed: f.name })} onPress={() => void put(f.id)}>{t('put')}</Button>}
              />
            );
          })}
          {begun && (
            <SettingRow
              label={tf('begunNew', { n: begun.said.length })}
              actions={<><GoOn onPress={onBegin} /><IconButton size="sm" icon="trash" label={tf('drop')} onPress={() => clear(bot)} /></>}
            />
          )}
        </SettingGroup>
        {update.outcome === 'failed' && <BotSignIn key={update.attempt} at={at} error={update.error} onAgain={() => void put(asked)} />}
      </Stack>
    </EmptyFeed>
  );
}
