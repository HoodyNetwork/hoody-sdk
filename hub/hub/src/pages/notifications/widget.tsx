// Home widget "Notifications": the latest unread notices in 32 px rows (level dot, title, time; 44 px on a touch screen) and
// Mark all read, which asks first and whose answer is the kit's Outcome (an unknown one shows Check again, never a resend).
// Empty and failing bodies are one line with one action; a held Mark all read keeps Check again under it.
// A session the account's notices are not open to gets one line and no action.
import {
  Button,
  EmptyState,
  ErrorState,
  Link,
  NotifyHint,
  OutcomeSlot,
  Skeleton,
  WidgetActions,
  WidgetList,
  WidgetRow,
  compactFootprint,
  formatRelative,
  useCardFootprint,
  useStrings,
} from '@kit';
import { useEffect, useRef, useState } from 'react';
import { type Severity, useAccountId, useMarkAllRead, useNotices, usePendingReadAll, useReadAllHolds } from './data';
import { readAllShown } from './logic';
import { AskReadAll } from './parts/AskReadAll';
import { ForgetReadAll } from './parts/ForgetReadAll';
import { links } from './links';
import strings from './strings.en.json';
import s from './widget.module.css';

/** A sign says a state. News and good news are none, as in the bell window: their row keeps the sign's place empty. */
const TONE = {
  INFO: undefined,
  SUCCESS: undefined,
  WARNING: 'warn',
  ERROR: 'danger',
} as const satisfies Record<Severity, string | undefined>;
const SHOWN = 4;

export default function NotificationsWidget() {
  const t = useStrings(strings);
  const unread = useNotices('unread');
  // A theme's xs footprint draws the compact form: the latest unread notice and Mark all read (same read).
  const compact = compactFootprint(useCardFootprint());
  const markAll = useMarkAllRead();
  // The hold outlives this widget and any list read: core's, not this press's.
  const pending = usePendingReadAll();
  const holds = useReadAllHolds();
  const [failed, setFailed] = useState(false);
  // A failure line belongs to the account it was shown for.
  const account = useAccountId().data?.id;
  // Mark all read asks before every press, Try again too (AskReadAll says why). The question goes with its button: another
  // account, nothing unread, or a mark that may have gone through closes it.
  const [ask, setAsk] = useState(false);
  const askable = !pending && (unread.data?.rows.length ?? 0) > 0;
  useEffect(() => {
    if (!askable) setAsk(false);
  }, [askable]);
  useEffect(() => {
    setFailed(false);
    setAsk(false);
  }, [account]);
  const shownFor = useRef(account);
  useEffect(() => {
    shownFor.current = account;
  }, [account]);

  const markAllRead = async () => {
    setFailed(false);
    const pressedFor = account;
    const r = await markAll.run();
    // The answer is for the account it was pressed on: a refusal that lands after a switch shows nothing on the new one.
    if (shownFor.current !== pressedFor) return;
    setFailed(readAllShown(r) === 'failed');
  };
  // A held Mark all read (core's, from any mount or tab, a reload too) keeps Check again and Stop tracking whatever the
  // list read is doing: loading or failed, the hold still needs its way out.
  const forget = pending ? <ForgetReadAll holds={holds} onForget={markAll.forget} overlayId="notifications-widget-forget-all" /> : null;
  const heldOnly = pending ? (
    <WidgetActions>
      <OutcomeSlot outcome="pending" /* noDetails: an unknown outcome has no rejection to show */ detail={t('widget.markPending')} onCheck={() => markAll.readBack()} wrap>
        {null}
      </OutcomeSlot>
      {forget}
    </WidgetActions>
  ) : null;

  if (unread.isPending)
    return (
      <>
        <Skeleton variant="widget" />
        {heldOnly}
      </>
    );
  // A shared-access (token) session: core refuses the account's notices unsent, so Try again could never work. The
  // line says where they are, as the page does, and offers no retry.
  const refused = unread.error?.code;
  const noAccess = refused === 'TOKEN_SESSION_REFUSED' || refused === 'TOKEN_LACKS';
  if (unread.isError && !unread.data)
    return (
      <>
        <ErrorState size="compact" title={t(noAccess ? 'token.title' : 'widget.error')} onRetry={noAccess ? undefined : () => void unread.refetch()} />
        {noAccess ? null : heldOnly}
      </>
    );
  const rows = unread.data?.rows ?? [];

  const empty = (
    <>
      <EmptyState
        size="compact"
        icon="bell"
        title={t('widget.empty')}
        // The card's own View all leads to the list.
      />
      <NotifyHint kind="bell" />
    </>
  );
  // An empty list does not end the hold: Check again (and Forget it) stay while it may have gone through.
  if (rows.length === 0 && !pending) return empty;

  return (
    <>
      {rows.length === 0 ? (
        empty
      ) : (
        <WidgetList label={t('title')}>
          {rows.slice(0, compact ? 1 : SHOWN).map((n) => (
            <WidgetRow
              key={n.id}
              className={TONE[n.severity] ? undefined : s.quiet}
              label={
                // The kit row's own link is 20 px high; this one is a 44 px target on a touch screen.
                <Link href={links.item(n.id)} variant="plain" className={s.rowLink}>
                  <span className={s.rowText}>{n.title}</span>
                </Link>
              }
              tone={TONE[n.severity]}
              meta={n.at ? formatRelative(n.at) : undefined}
            />
          ))}
        </WidgetList>
      )}
      <WidgetActions>
        <OutcomeSlot
          outcome={pending ? 'pending' : failed ? 'failed' : null}
          detail={pending ? t('widget.markPending') : failed ? t('widget.markFailed') : undefined}
          onCheck={() => markAll.readBack()}
          onRetry={() => setAsk(true)}
          wrap
        >
          <Button size="sm" isDisabled={markAll.running} onPress={() => setAsk(true)}>
            {t('readAll')}
          </Button>
        </OutcomeSlot>
        <AskReadAll isOpen={ask && askable} onClose={() => setAsk(false)} onYes={() => void markAllRead()} overlayId="notifications-widget-read-all" />
        {forget}
      </WidgetActions>
    </>
  );
}
