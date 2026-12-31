// A Bot and its Feed, from the Bot's side: the tab "Feed" with its cards, the same cards beside the conversation where a wide
// window has room for both, over the chat box one framed line that says how many questions wait there, and in Details one row that
// names its Feeds. The line and the row open them beside it, or in the tab. None of them changes anything: that is the Feed's own view
// (pages/feed/beside.tsx), which the tab and the side show, never both at once.
import { chooseComputer, computerHref, computerSel, isRealmId, useCore, useCurrentComputer } from '@core';
import { Band, Button, Drawing, EmptyState, ErrorState, IconButton, LinkButton, PanelFrame, Row, Skeleton, TextButton, artFeed, useContributions, useGo, usePageLink, usePaneWidth, useStringParts, useStrings, type EmptyStateProps, type PaneRange } from '@kit';
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { WithExample, WithExampleCard, WithExampleHead } from '../../../kit/steps/TryCard';
import { EXAMPLE, NEW, fromBot, links as feedLinks } from '../../feed/links';
import { computerTarget, rereadBotFeeds, useBotFeeds, useFeedsThere, type Computer } from '../data';
import { PUT } from '../fromFeed';
import { feedsWith, type BotFeed, type OwnFeed } from '../inFeed';
import { botLinks } from '../links';
import { parseBotKey } from '../logic';
import { AgentTooOld } from './AgentTooOld';
import strings from './InFeed.strings.en.json';
import { PanelEdge, type PanelWidth } from './PanelEdge';
import { focusLost } from './paneFocus';
import s from './pane.module.css';

/** Until the Feeds are read and the Feed's own view is loaded. */
const READING = <Skeleton variant="card" rows={3} />;

/** The Feed page's own view for a Bot, as the shell hands it on; undefined where this Hub has none. */
const useView = () => useContributions().tileViews.find((v) => v.pageId === 'feed' && v.id === 'beside');

interface Here {
  /** The Feeds this Bot is in, first the one that is meant where nobody named one (feed/links.ts byNeed). */
  mine: readonly OwnFeed[];
  all: readonly BotFeed[];
}

/** null: nothing is known of Feeds there, or this Hub has no Feed page. */
function useHere(botKey: string): Here | null {
  const feeds = useBotFeeds(botKey);
  const page = usePageLink('feed');
  const view = useView();
  const at = parseBotKey(botKey);
  return feeds && page && view && at ? { mine: feedsWith(feeds, at.id), all: feeds } : null;
}

/** The tab "Feed" and its number: how many questions wait in this Bot's Feeds. null: this Hub has no Feed page, so no such tab. */
export function useFeedTab(botKey: string): { waits: number } | null {
  const here = useHere(botKey);
  const page = usePageLink('feed');
  const view = useView();
  return page && view ? { waits: here?.mine.reduce((n, f) => n + f.waits, 0) ?? 0 } : null;
}

/** Whether this Bot's Feed can stand beside its conversation: the Bot is in one, on the computer and in the realm the Hub shows
 *  (the cards are always of those). Everything else the tab says. null: its Feeds are still read. */
export function useFeedBeside(botKey: string): boolean | null {
  const here = useHere(botKey);
  const reading = useFeedsThere(botKey).now.k === 'reading';
  const shown = useCurrentComputer();
  const { realm } = useCore();
  const at = parseBotKey(botKey);
  if (!here) return reading ? null : false;
  return here.mine.length > 0 && at !== null && at.computerId === shown?.container.id && at.realm === (realm === 'all' ? 'global' : realm);
}

/** Kept like the width of a panel, and in the same place: 1, the Feed stands beside the conversation. */
const SIDE: PaneRange = { min: 0, max: 1, def: 0 };

/** The person's choice to have the Feed beside the conversation. This browser remembers it, for every Bot. */
export function useFeedSide(): [boolean, (on: boolean) => void] {
  const [kept, keep] = usePaneWidth('bots', 'feed-side', SIDE);
  return [kept === 1, useCallback((on: boolean) => keep(on ? 1 : 0), [keep])];
}

interface SideProps {
  botKey: string;
  /** As on the tab: '' while none was named. */
  feed: string;
  width: PanelWidth;
  onFeed: (feed: string) => void;
  /** Shows the same Feed in the tab. */
  onTab: () => void;
  onClose: () => void;
}

/** The example is no Feed an address can name: it would stand in the place of the cards that wait. */
const real = (feed: string): string => (feed === EXAMPLE ? '' : feed);

/** From this width of the panel the way to the tab has its words in every language; below it is a sign, so the head stays one line. */
const WORDS_FROM = 440;

/** The Feed beside the conversation, in the place Details has. The conversation stays as it is: its place, and what is written in
 *  the chat box. */
export function FeedSide({ botKey, feed: named, width, onFeed, onTab, onClose }: SideProps): ReactNode {
  const feed = real(named);
  const t = useStrings(strings);
  const View = useView()?.Component;
  const box = useRef<HTMLDivElement>(null);
  useCountAgain(box);
  /** The Feed's own menu stands in the head, between the two buttons. */
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const target = `${botKey}~`;
  return (
    <aside className={s.inspector} data-feed-panel="" aria-label={t('row')} tabIndex={-1}>
      <PanelEdge width={width} of="feed" onClose={onClose} />
      <PanelFrame title={t('row')} info={t('none.body')} actions={<>{width.value < WORDS_FROM ? <IconButton icon="maximize" label={t('side.tab')} onPress={onTab} /> : <Button size="sm" variant="ghost" onPress={onTab}>{t('side.tab')}</Button>}<span ref={setMenuAt} className={s.feedMenu} /><IconButton icon="x" label={t('side.close')} onPress={onClose} /></>}>
        {/* `data-panel-sections`: the frame around it gives up its padding, for the Feed has its own edge and scrolls by itself. */}
        <div ref={box} className={s.feedBeside} data-panel-sections="">
          {View && (
            <Suspense fallback={READING}>
              <View target={feed === '' ? botKey : `${target}${feed}`} onTarget={(to) => onFeed(to.startsWith(target) ? to.slice(target.length) : '')} menuAt={menuAt} />
            </Suspense>
          )}
        </div>
      </PanelFrame>
    </aside>
  );
}

/** Hands the keyboard to the side that was opened, or, once it is closed, to the Feed's own place in the line. A Feed that is read already stands there
 *  at once, and its keys (the answers' numbers) act only inside of it: then the card on show gets the keyboard, or the question of a
 *  new one that is begun. While it is still read the side has it, right before them, and so it has while only the end of the cards
 *  stands there ("The next card is coming"): that goes when a card comes, and the keyboard would go with it. */
export function focusFeed(pane: HTMLElement, what: 'panel' | 'toggle'): void {
  const to = what === 'panel' ? pane.querySelector<HTMLElement>('[data-feed-panel] :is([data-now], [data-feed-place]):not([data-feed-end])') ?? pane.querySelector<HTMLElement>('[data-feed-panel]') : pane.querySelector<HTMLElement>('[role="tab"][data-tab-id="feed"]');
  to?.focus({ preventScroll: true });
}

interface TabProps {
  botKey: string;
  name: string;
  /** The Bot's own computer, and its realm's name. */
  computer: Computer | undefined;
  realmName: string;
  /** The Bot's address is open to visitors: such a Bot can't be in a Feed. */
  visitors: boolean;
  /** The Feed that is shown: '' while none was named, NEW while a new one is begun, PUT while one is chosen for the Bot. */
  feed: string;
  /** Another one is shown now. */
  onFeed: (feed: string) => void;
  /** Shows it beside the conversation; not given where there is no room for both. */
  onBeside?: (() => void) | undefined;
  onOpenLink: () => void;
}

/** The cards of this Bot, and in every other case what is so and the one way on. It reads the Feeds of the Bot's own computer and
 *  realm. The cards themselves are of the computer and the realm the Hub shows, so for a Bot of another one the button changes the
 *  Hub to it and stays on this tab. */
export function FeedTab({ botKey, name, computer, realmName, visitors, feed: named, onFeed, onBeside, onOpenLink }: TabProps) {
  const feed = real(named);
  const t = useStrings(strings);
  const { now, retry } = useFeedsThere(botKey);
  const View = useView()?.Component;
  const go = useGo();
  const shown = useCurrentComputer();
  const { realm } = useCore();
  const cards = useRef<HTMLDivElement>(null);
  /** A button here that is gone with its press: the keyboard goes on in what came in its place. */
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current || !cards.current) return;
    pressed.current = false;
    if (focusLost()) cards.current.focus({ preventScroll: true });
  });
  const at = parseBotKey(botKey);
  if (!at || !View) return null;
  if (computer && computer.state !== 'running') {
    return (
      <Band
        size="table"
        tone={computer.state === 'starting' ? 'neutral' : 'warn'} /* noDetails: nothing failed; the computer does not run, and its page has Start or says why */
        actions={<LinkButton size="sm" href={computerHref(computerSel(computer))} iconEnd="arrow-right" literal>{t('goComputer', { computer: computer.name })}</LinkButton>}
      >
        {t(computer.state, { computer: computer.name })}
      </Band>
    );
  }
  if (now.k === 'reading') return READING;
  if (now.k === 'failed') return <ErrorState size="sm" title={t('failed')} error={now.error} onRetry={retry} />;
  if (now.k === 'old') return computer ? <AgentTooOld computer={computer} words={t('old', { computer: computer.name })} needs="feeds" onReady={retry} /> : <Band size="table">{t('oldAny')}</Band>;

  const isComputer = at.computerId === shown?.container.id;
  const isRealm = at.realm === (realm === 'all' ? 'global' : realm);
  const isHere = isComputer && isRealm;
  /** That address, with the Hub on the Bot's computer and in its realm. */
  const change = (path: string): void => {
    if (!isComputer) {
      const { project, container } = computerTarget(at.computerId);
      chooseComputer({ id: container.id, project_id: project.id, ...(container.server_name !== undefined ? { server_name: container.server_name } : {}) });
    }
    go(isRealm ? path : `${path}&open_realm=${isRealmId(at.realm) ? at.realm : 'all'}`);
  };
  const open = (which: string): void => {
    pressed.current = true;
    if (isHere) onFeed(which); else change(botLinks.withFeed(botKey, which));
  };
  const where = isHere ? undefined
    : !isComputer ? t('away.computer', { computer: computer?.name ?? '' })
    : isRealmId(at.realm) ? t('away.realm', { realm: realmName })
    : t('away.all');
  /** No cards to show: what is so, and the one way on. */
  const says = (words: Pick<EmptyStateProps, 'title' | 'body' | 'hint' | 'action' | 'secondary'>) => <EmptyState size="sm" icon="page-feed" picture={<Drawing art={artFeed} />} {...words} />;
  if (now.k === 'off') {
    return says({ title: t('off', { computer: computer?.name ?? '' }), body: where ?? t('none.body'), action: <Button variant="primary" onPress={() => change(fromBot(feedLinks.list, botKey))}>{t('page')}</Button> });
  }

  const mine = feedsWith(now.feeds, at.id);
  if (mine.length === 0 && visitors) {
    return says({ title: t('visited.title', { bot: name }), body: t('visited.body'), action: <Button variant="primary" onPress={onOpenLink}>{t('visited.go')}</Button> });
  }
  // Where its cards can be shown, the Feed's own view says that there are none, with an example (below). For a Bot of another computer
  // or realm that view reads nothing: the words and the way on stand here, and only the example comes from there.
  if (mine.length === 0 && !isHere) {
    return (
      <WithExample flush>
        <WithExampleHead title={t('none.title', { bot: name })} body={t('none.body')} hint={where}>
          <Row gap={3} wrap>
            <Button variant="primary" onPress={() => open(NEW)}>{t('begin')}</Button>
            {now.feeds.length > 0 && <TextButton onPress={() => open(PUT)}>{t('put')}</TextButton>}
          </Row>
        </WithExampleHead>
        <WithExampleCard><Suspense fallback={READING}><View target={`${botKey}~${EXAMPLE}`} /></Suspense></WithExampleCard>
      </WithExample>
    );
  }
  if (!isHere) {
    const meant = mine.find((f) => f.id === feed) ?? mine[0]!;
    return says({
      title: meant.waits > 0 ? t('away.waits', { count: meant.waits, feed: meant.name }) : t('away.in', { bot: name, feed: meant.name }),
      body: where,
      action: <Button variant="primary" literal onPress={() => open(meant.id)}>{t('openOne', { feed: meant.name })}</Button>,
    });
  }
  const target = `${botKey}~`;
  const onTarget = (to: string): void => {
    const next = to.startsWith(target) ? to.slice(target.length) : '';
    // In none yet: an address that leads to the list of those it can be put into stays as it is. A new one that is closed does not.
    if (next === '' && feed === PUT && mine.length === 0) return;
    rereadBotFeeds();
    // Where none was named yet it only says which one it shows: nobody pressed anything, and the keyboard stays where it is.
    if (feed !== '') pressed.current = true;
    onFeed(next);
  };
  return (
    <Cards box={cards}>
      <View
        target={feed === '' ? botKey : `${target}${feed}`}
        onTarget={onTarget}
        end={onBeside && <Button variant="secondary" chip={false} icon="panel-right" onPress={onBeside}>{t('side.show')}</Button>}
      />
    </Cards>
  );
}

/** How long after a press the number on the tab is read again: the answer is on the agent by then. */
const COUNT_AGAIN_MS = 1500;

/** What is answered in the Feed's view is not in the list of the Bots page yet, so that one is read again after each press in the
 *  box around the view, and once more when the box goes. */
function useCountAgain(box: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const el = box.current;
    let id: ReturnType<typeof setTimeout> | undefined;
    const soon = (): void => { clearTimeout(id); id = setTimeout(rereadBotFeeds, COUNT_AGAIN_MS); };
    for (const on of ['click', 'keyup'] as const) el?.addEventListener(on, soon);
    return () => {
      for (const on of ['click', 'keyup'] as const) el?.removeEventListener(on, soon);
      clearTimeout(id);
      rereadBotFeeds();
    };
  }, [box]);
}

/** The Feed's view in the tab. */
function Cards({ box, children }: { box: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const t = useStrings(strings);
  useCountAgain(box);
  return (
    <div ref={box} role="region" aria-label={t('row')} tabIndex={-1} className={s.feedTab}>
      <Suspense fallback={READING}>{children}</Suspense>
    </div>
  );
}

interface Ways {
  botKey: string;
  /** Opens this one of its Feeds, beside the conversation or in the tab; NEW and PUT always in the tab. */
  onOpen: (feed: string) => void;
}

/** "In the Feed Candle shop: 3 questions wait", over the chat box: the thread opens at its end, so there it is always in sight. */
export function InFeedLine({ botKey, onOpen }: Ways) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const feed = useHere(botKey)?.mine[0];
  if (!feed) return null;
  const name = <strong data-literal="">{feed.name}</strong>;
  return (
    <Band size="table" icon="page-feed" live="off" className={s.inFeed} actions={<Button size="sm" onPress={() => onOpen(feed.id)} aria-label={t('openOne', { feed: feed.name })}>{t('open')}</Button>}>
      {feed.waits > 0 ? tp('waits', { count: feed.waits, feed: name }) : tp('in', { feed: name })}
    </Band>
  );
}

/** The row under Access in Details. `visitors`: the Bot's address is open to visitors, and such a Bot can't be in a Feed. */
export function InFeedRow({ botKey, visitors, onOpen }: Ways & { visitors: boolean }) {
  const t = useStrings(strings);
  const here = useHere(botKey);
  if (!here) return null;
  const { mine, all } = here;
  return (
    <Row justify="between" wrap>
      <span className={s.help}>{t('row')}</span>
      {mine.length > 0
        ? <Row justify="end" gap={3} wrap>{mine.map((f) => <TextButton key={f.id} literal onPress={() => onOpen(f.id)} aria-label={t('openOne', { feed: f.name })}>{f.name}</TextButton>)}</Row>
        : visitors ? <span>{t('visitors')}</span>
        : <TextButton onPress={() => onOpen(all.length > 0 ? PUT : NEW)}>{t(all.length > 0 ? 'put' : 'begin')}</TextButton>}
    </Row>
  );
}
