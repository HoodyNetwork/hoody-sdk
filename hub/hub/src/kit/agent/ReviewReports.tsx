// ReviewReports: Details > Reviews, the session's review reports as the agent keeps them (the newest 16), newest first: each one is
// the review strip's report (headline, why, counts, notes, the findings folded), with when it ended and whether a person asked for it.
// A read only, through the active source; it reads again when a review ends in this view, and on Read again. The reports are not
// placed on the turns of a chat read from history: the saved transcript names no turn, and a report is never put on a turn by guess.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../controls/Button';
import { formatDateTime } from '../format';
import { EmptyState, ErrorState, Skeleton } from '../states/States';
import { useStrings } from '../strings';
import { ReviewStrip } from './ReviewStrip';
import { newestDone } from './ReviewStrip.pure';
import { isActive, type ConversationSource, type ReviewReportsRead } from './source';
import type { agent } from '@core';
import strings from './DetailsPanel.strings.en.json';
import s from './DetailsPanel.module.css';

/** Details > Reviews for `source` (a source without the read shows nothing). */
export function ReviewReports({ source }: { source: ConversationSource }) {
  const t = useStrings(strings);
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  const read = isActive(source) ? source.reviewReports : undefined;
  const [state, setState] = useState<ReviewReportsRead | null>(null);
  const [n, setN] = useState(0);
  // A finished review, or a new turn (a requested review's report can leave the conversation as the next turn starts, before it was
  // ever drawn): either may have added a report, so the list reads again.
  const done = newestDone(snap.blocks) + '|' + snap.blocks.filter((b) => b.k === 'user').length + '|' + (snap.reviewsRev ?? 0);
  // Not bound yet: the next change of the conversation reads again (the one it was read at changes nothing).
  const at = useRef(snap);
  at.current = snap;
  const [waitedAt, setWaitedAt] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  // One read at a time: a change while one is out waits for its answer (the conversation it was asked at is what `wait` names).
  const reading = useRef(false);
  useEffect(() => { if (state?.ok === 'wait' && snap !== waitedAt && !reading.current) setAgain((x) => x + 1); }, [state, snap, waitedAt]);
  useEffect(() => {
    if (!read) return undefined;
    let live = true;
    const askedAt = at.current;
    reading.current = true;
    setState((x) => (x?.ok === 'wait' ? x : null));
    void read().then((r) => { reading.current = false; if (!live) return; if (r.ok === 'wait') setWaitedAt(askedAt); setState(r); });
    return () => { live = false; reading.current = false; };
  }, [read, done, n, again]);
  if (!read) return null;
  if (state === null || state.ok === 'wait') return <div aria-busy><p className={s.muted}>{t('det.reviews.reading')}</p><Skeleton variant="text" rows={3} /></div>;
  if (!state.ok) return <ErrorState size="compact" title={t('det.reviews.failed')} error={state.error} onRetry={() => setN((x) => x + 1)} />;
  if (state.reports.length === 0) return <EmptyState size="compact" icon="check" title={t('det.reviews.none')} action={<Button size="sm" variant="secondary" onPress={() => setN((x) => x + 1)}>{t('det.reviews.again')}</Button>} />;
  return (
    <div className={s.reviews}>
      <p className={s.muted}>{t('det.reviews.kept')}</p>
      <ul className={s.list}>
        {state.reports.map((r: agent.ReviewReport) => (
          <li key={r.turnId} className={s.review} data-review-report={r.turnId}>
            <p className={s.muted}>{t(r.requested ? 'det.reviews.asked' : 'det.reviews.auto', { when: formatDateTime(r.endedAt) })}</p>
            <ReviewStrip b={{ k: 'review', key: 'rr:' + r.turnId, review: r }} />
          </li>
        ))}
      </ul>
      <Button size="sm" variant="secondary" onPress={() => setN((x) => x + 1)}>{t('det.reviews.again')}</Button>
    </div>
  );
}
