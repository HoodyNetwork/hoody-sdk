// Home's rows of the Feed, under "Ask your agent": one per started Feed with an open card. The whole row is the way there:
// "CLI launch asks", the question itself, and what the press opens. At most three, then "All Feeds".
// Nothing is there while it reads, when a read fails, and without a started Feed: Home never waits for it.
import { Icon, LinkRows, useStrings, type LinkRow } from '@kit';
import { sayFeedAsks, useFeedAsksAt } from '@kit/feedAsks';
import { useEffect } from 'react';
import { useAccess, useAt, useFeeds, useFirstCard, useMade } from './data';
import { HomeRows } from './HomeRows';
import { links } from './links';
import { mayGoBack } from './measured';
import type { Feed } from './types';
import strings from './strings.en.json';
import s from './feed.module.css';

const MOST = 3;
const NOBODY = '';

export default function FeedRows() {
  const at = useAt();
  return typeof at === 'string' ? null : <Rows key={at.key} />;
}

function Rows() {
  const t = useStrings(strings);
  const place = useFeedAsksAt();
  const access = useAccess();
  const on = access.state === 'on';
  const { data, isError } = useFeeds(on);
  // Asked only of a Feed that has a card waiting: the list says how many there are.
  const feeds = on ? (data ?? []).filter((f) => f.state !== 'new' && f.counts.waiting > 0) : [];
  const read = [useRow(feeds[0]), useRow(feeds[1]), useRow(feeds[2])];
  const rows = read.filter((r) => r != null);
  // Home's number counts what stands here, and those behind "All Feeds". While something is read, the number from before stays;
  // what could not be read has no row, so it counts nothing.
  const known = access.state === 'reading' || (on && data === undefined && !isError) || read.includes(undefined) ? undefined : rows.length < MOST ? rows.length : feeds.length;
  useEffect(() => { if (known !== undefined) sayFeedAsks(place, known); }, [place, known]);
  if (rows.length === 0) return null;
  const all: LinkRow[] = feeds.length > MOST ? [{ id: 'all', icon: 'page-feed', pixel: 'feed',label: t('home.all'), href: links.list }] : [];
  return <HomeRows><LinkRows label={t('title')} rows={[...rows, ...all]} smallSigns /></HomeRows>;
}

/** What waits in one Feed; undefined while it is read, null when there is nothing or it could not be read. */
function useRow(feed: Feed | undefined): LinkRow | null | undefined {
  const t = useStrings(strings);
  const { data: card, isPending } = useFirstCard(feed?.id ?? NOBODY, feed !== undefined);
  // The row says that a draft is ready, and names it by its own title.
  const isDraft = card?.kind === 'result';
  const { data: made, isPending: madePending } = useMade(feed?.id ?? NOBODY, feed !== undefined && isDraft);
  if (!feed) return null;
  if (!card) return isPending ? undefined : null;
  const draft = isDraft ? made?.find((m) => m.id === card.made) : undefined;
  if (isDraft && !draft) return madePending ? undefined : null;
  const kind = isDraft ? 'draft' : card.kind === 'question' ? 'asks' : 'other';
  return {
    id: feed.id,
    icon: 'page-feed',
    pixel: 'feed',
    label: t(`home.${kind}`, { feed: feed.name }),
    // A sheet nobody has looked over can still go back to the Bot (measured.ts): the row does not call it finished.
    note: <><bdi>{draft ? draft.title : mayGoBack(card) ? '' : card.title}</bdi> <span className={s.homeGo} data-feed-go="">{t(`home.${kind}Go`)}<Icon name="chevron-right" size="sm" /></span></>,
    href: links.item(feed.id),
  };
}
