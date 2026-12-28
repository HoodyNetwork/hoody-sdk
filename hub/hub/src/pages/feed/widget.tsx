// Home's rows of the Feed, under "Ask your agent": one per started Feed with an open card. The whole row is the way there:
// "Your Feed Candle shop has a question", the question itself, and what the press opens. At most three, then "All Feeds".
// Nothing is there while it reads, when a read fails, and without a started Feed: Home never waits for it.
import { LinkRows, useStrings, type LinkRow } from '@kit';
import { useAccess, useAt, useFeeds, useFirstCard, useMade } from './data';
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
  const access = useAccess();
  const on = access.state === 'on';
  const { data } = useFeeds(on);
  // Asked only of a Feed that has a card waiting: the list says how many there are.
  const feeds = on ? (data ?? []).filter((f) => f.state !== 'new' && f.counts.waiting > 0) : [];
  const rows = [useRow(feeds[0]), useRow(feeds[1]), useRow(feeds[2])].filter((r) => r !== null);
  if (rows.length === 0) return null;
  const all: LinkRow[] = feeds.length > MOST ? [{ id: 'all', icon: 'page-feed', label: t('home.all'), href: links.list }] : [];
  return <div className={s.homeRows} data-feed-rows=""><LinkRows label={t('title')} rows={[...rows, ...all]} /></div>;
}

/** What waits in one Feed; null while it is not known. */
function useRow(feed: Feed | undefined): LinkRow | null {
  const t = useStrings(strings);
  const { data: card } = useFirstCard(feed?.id ?? NOBODY, feed !== undefined);
  // The row says that a draft is ready, and names it by its own title.
  const isDraft = card?.kind === 'result';
  const { data: made } = useMade(feed?.id ?? NOBODY, feed !== undefined && isDraft);
  if (!feed || !card) return null;
  const draft = isDraft ? made?.find((m) => m.id === card.made) : undefined;
  if (isDraft && !draft) return null;
  const kind = isDraft ? 'draft' : card.kind === 'question' ? 'asks' : 'other';
  return {
    id: feed.id,
    icon: 'page-feed',
    label: t(`home.${kind}`, { feed: feed.name }),
    // A sheet nobody has looked over can still go back to the Bot (measured.ts): the row does not call it finished.
    note: <>{draft ? draft.title : mayGoBack(card) ? '' : card.title} <span className={s.homeGo}>{t(`home.${kind}Go`)}</span></>,
    href: links.item(feed.id),
  };
}
