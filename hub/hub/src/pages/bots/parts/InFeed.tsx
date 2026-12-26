// A Bot and its Feed, from the Bot's side: over its chat box one framed line for the Feed it is in, with the way there; in Details
// one row that names its Feeds, or the quiet way to put it into one; and the Feed itself beside the conversation. None of them
// changes anything: that is the Feed's own page and its view here (pages/feed/beside.tsx).
import { capture, chooseComputer, isRealmId, useCore, useCurrentComputer } from '@core';
import { Band, Button, CountBadge, Drawer, Icon, IconButton, PanelFrame, Row, Skeleton, TextButton, useContributions, useGo, usePageLink, useStringParts, useStrings } from '@kit';
import { Suspense } from 'react';
import { links as feedLinks } from '../../feed/links';
import { computerTarget, useBotFeeds } from '../data';
import { feedsWith, type BotFeed } from '../inFeed';
import { parseBotKey } from '../logic';
import strings from './InFeed.strings.en.json';
import s from './pane.module.css';

interface Here {
  bot: string;
  /** The Feeds this Bot is in, first the one that is meant where nobody named one (feed/links.ts byNeed). */
  mine: readonly BotFeed[];
  all: readonly BotFeed[];
  open: (path: string) => void;
}

/** null: nothing is known of Feeds there, or this Hub has no Feed page. */
function useHere(botKey: string): Here | null {
  const feeds = useBotFeeds(botKey);
  const page = usePageLink('feed');
  const go = useGo();
  const { realm: shown } = useCore();
  const at = parseBotKey(botKey);
  // The Feed's page is of one realm. The Feeds of a Bot of Global are on it only while All realms is shown, so while one realm
  // is, nothing leads there.
  if (!feeds || !page || !at || !(isRealmId(at.realm) || (at.realm === 'global' && shown === 'all'))) return null;
  // The Feed's page shows the Hub's own computer and realm, and the Bot's may be others.
  const open = (path: string): void => {
    if (capture().target?.container.id !== at.computerId) {
      const { project, container } = computerTarget(at.computerId);
      chooseComputer({ id: container.id, project_id: project.id, ...(container.server_name !== undefined ? { server_name: container.server_name } : {}) });
    }
    go(isRealmId(at.realm) && shown !== at.realm ? `${path}&open_realm=${at.realm}` : path);
  };
  return { bot: at.id, mine: feedsWith(feeds, at.id), all: feeds, open };
}

/** The Feed page's own view for a Bot, as the shell hands it on; undefined where this Hub has none. */
const useView = () => useContributions().tileViews.find((v) => v.pageId === 'feed' && v.id === 'beside');

/** Whether the Feed can stand beside this Bot's conversation: its agent has Feeds, and the Bot is of the computer and the realm
 *  the Hub shows (All realms: Global), which are the ones the Feed's view reads. For any other Bot the ways here lead to the
 *  Feed's page. */
export function useFeedBeside(botKey: string): boolean {
  const feeds = useBotFeeds(botKey);
  const view = useView();
  const shown = useCurrentComputer();
  const { realm } = useCore();
  const at = parseBotKey(botKey);
  return feeds !== null && view !== undefined && at !== null && at.computerId === shown?.container.id && at.realm === (realm === 'all' ? 'global' : realm);
}

/** The Feed beside the conversation, in the place Details has; where there is no room for both (`sheet`), a drawer over it. The
 *  conversation stays as it is under both: its place, and what is written in the chat box. `feed` is the one it shows ('' while
 *  none was named, or the Bot is in none), and `onFeed` hears of another one chosen in it: its page button opens that same one. */
export function FeedPanel({ botKey, name, feed, sheet, onFeed, onClose }: { botKey: string; name: string; feed: string; sheet: boolean; onFeed: (feed: string) => void; onClose: () => void }) {
  const t = useStrings(strings);
  const here = useHere(botKey);
  const View = useView()?.Component;
  const shown = feed !== '' ? feed : here?.mine[0]?.id;
  const page = here ? <IconButton icon="maximize" label={t('page')} onPress={() => here.open(shown ? feedLinks.item(shown) : feedLinks.list)} /> : null;
  const target = `${botKey}~`;
  // `data-panel-sections`: the frame around it gives up its padding, for the Feed has its own edge and scrolls by itself.
  const body = (
    <div className={s.feedBeside} data-panel-sections="">
      {View && (
        <Suspense fallback={<Skeleton variant="card" rows={3} />}>
          <View target={feed === '' ? botKey : `${target}${feed}`} onTarget={(now) => onFeed(now.startsWith(target) ? now.slice(target.length) : '')} />
        </Suspense>
      )}
    </div>
  );
  if (sheet) {
    return (
      <Drawer overlayId="bots-feed-drawer" resizeKey="bots-feed" size="sm" title={t('row')} subtitle={name} actions={page} isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
        {body}
      </Drawer>
    );
  }
  return (
    <aside className={s.inspector} data-feed-panel="" aria-label={t('row')} tabIndex={-1}>
      <PanelFrame title={t('row')} actions={<>{page}<IconButton icon="x" label={t('close')} onPress={onClose} /></>}>{body}</PanelFrame>
    </aside>
  );
}

/** The header's button that opens the panel and closes it: its sign and its word, and the number of questions that wait. Where
 *  the room is short the word goes (.feedWord), never the sign; on a page without room for either it is an icon like the
 *  others (`asIcon`). */
export function FeedToggle({ botKey, isOpen, asIcon, onPress }: { botKey: string; isOpen: boolean; asIcon: boolean; onPress: () => void }) {
  const t = useStrings(strings);
  const at = parseBotKey(botKey);
  const waits = feedsWith(useBotFeeds(botKey) ?? [], at?.id ?? '').reduce((n, f) => n + f.waits, 0);
  const says = isOpen ? t('close') : waits > 0 ? t('besideWaits', { count: waits }) : t('beside');
  const same = { 'data-header-fold': 'feed', 'data-feed-toggle': '', pressed: isOpen, onPress };
  return asIcon
    ? <IconButton {...same} icon="page-feed" label={says} />
    : (
      <Button {...same} variant="secondary" chip={false} aria-label={says} nameTooltip>
        <span className={s.feedSays}><Icon name="page-feed" /><span className={s.feedWord}>{t('row')}</span>{waits > 0 && <CountBadge count={waits} tone="accent" hidden />}</span>
      </Button>
    );
}

/** Hands the keyboard to the panel that was opened, or back to the button that closed it. A Feed that is read already stands in
 *  the panel at once, and its keys (the answers' numbers) act only inside of it: then its question gets the keyboard. While it is
 *  still read the panel has it, and the Feed takes it from there (pages/feed/parts/Run.tsx). */
export function focusFeed(pane: HTMLElement, what: 'panel' | 'toggle'): void {
  const to = what === 'panel' ? pane.querySelector<HTMLElement>('[data-feed-panel] [data-feed-place]') ?? pane.querySelector<HTMLElement>('[data-feed-panel]') : pane.querySelector<HTMLElement>('[data-feed-toggle]');
  to?.focus({ preventScroll: true });
}

interface Ways {
  botKey: string;
  /** Opens the Feed beside the conversation, the one that was pressed; without it (see useFeedBeside) the way leads to the Feed's
   *  page. */
  onBeside?: ((feed?: string) => void) | undefined;
}

/** "In the Feed Candle shop: 3 questions wait", over the chat box: the thread opens at its end, so there it is always in sight. */
export function InFeedLine({ botKey, onBeside }: Ways) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const here = useHere(botKey);
  const feed = here?.mine[0];
  if (!here || !feed) return null;
  const name = <strong data-literal="">{feed.name}</strong>;
  return (
    <Band size="table" icon="page-feed" live="off" className={s.inFeed} actions={<Button size="sm" onPress={() => { if (onBeside) onBeside(feed.id); else here.open(feedLinks.item(feed.id)); }} aria-label={t('openOne', { feed: feed.name })}>{t('open')}</Button>}>
      {feed.waits > 0 ? tp('waits', { count: feed.waits, feed: name }) : tp('in', { feed: name })}
    </Band>
  );
}

/** The row under Access in Details. `visitors`: the Bot's address is open to visitors, and such a Bot can't be in a Feed. */
export function InFeedRow({ botKey, visitors, onBeside }: Ways & { visitors: boolean }) {
  const t = useStrings(strings);
  const here = useHere(botKey);
  if (!here) return null;
  const { bot, mine, all, open } = here;
  const first = all[0];
  const way = (path: string, feed?: string) => () => { if (onBeside) onBeside(feed); else open(path); };
  return (
    <Row justify="between" wrap>
      <span className={s.help}>{t('row')}</span>
      {mine.length > 0
        ? <Row justify="end" gap={3} wrap>{mine.map((f) => <TextButton key={f.id} literal onPress={way(feedLinks.item(f.id), f.id)} aria-label={t('openOne', { feed: f.name })}>{f.name}</TextButton>)}</Row>
        : visitors ? <span>{t('visitors')}</span>
        : <TextButton onPress={way(first ? feedLinks.sheet(first.id, 'settings') : feedLinks.beginWith(bot))}>{t(first ? 'put' : 'begin')}</TextButton>}
    </Row>
  );
}
