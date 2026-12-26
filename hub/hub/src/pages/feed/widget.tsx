// Home's rows of the Feed: one quiet line per started Feed with an open card, "Candle shop: What should it cost?" and
// "Go on". Nothing is there while it reads, when a read fails, and without a started Feed: Home never waits for it.
import { TextButton, useGo, useStrings } from '@kit';
import { useAccess, useAt, useFeeds, useFirstCard } from './data';
import { links } from './links';
import type { Feed } from './types';
import strings from './strings.en.json';
import s from './feed.module.css';

export default function FeedRows() {
  const at = useAt();
  return typeof at === 'string' ? null : <Rows key={at.key} />;
}

function Rows() {
  const access = useAccess();
  const on = access.state === 'on';
  const { data } = useFeeds(on);
  // Asked only of a Feed that has a card waiting: the list says how many there are.
  const feeds = on ? (data ?? []).filter((f) => f.state !== 'new' && f.counts.waiting > 0) : [];
  if (feeds.length === 0) return null;
  return <>{feeds.map((f) => <FeedRow key={f.id} feed={f} />)}</>;
}

function FeedRow({ feed }: { feed: Feed }) {
  const t = useStrings(strings);
  const go = useGo();
  const { data: card } = useFirstCard(feed.id);
  if (!card) return null;
  return (
    <div className={s.homeRow} data-feed-row="">
      <span className={s.homeText} data-literal="">{t('home.row', { feed: feed.name, question: card.title })}</span>
      <TextButton aria-label={t('home.goTo', { feed: feed.name })} onPress={() => go(links.item(feed.id))}>{t('home.go')}</TextButton>
    </div>
  );
}
