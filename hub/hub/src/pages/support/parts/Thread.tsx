// One ticket's thread. Oldest message at the top; it opens scrolled to the newest one (what was just answered), with
// Show older and how many of the newest messages are shown at the top; once every page is read, the top says it is the
// start of the ticket (the API sends no message total). Show older reads the page before the oldest loaded seq. Each
// body is TEXT (parts/Message.tsx). The ⋯ menu holds Close ticket… (one confirm) and Copy ticket
// reference. A close is held like a send (data.ts): while one may have gone through (a lost answer here, a reload,
// another tab) the menu offers no Close and the thread shows the pending banner; Check again reads the ticket, and only
// a closed status (or the warned Stop tracking) frees it. While this tab's own close waits for its answer its dialog
// says busy instead (a thread mounted again, with no dialog, shows the banner). A support 503 refusal says why in its
// own words. A reply that may have gone through keeps its pending banner (Check again, Stop tracking) when the ticket
// then reads closed for good: the reply box that normally shows it is gone there, and the hold would have no way out.
import {
  BackButton,
  Button,
  ConfirmDialog,
  DetailFooter,
  DetailPage,
  EmptyState,
  ErrorState,
  Facts,
  NoAccessState,
  OutcomeBanner,
  Row,
  RowNote,
  Skeleton,
  StatusLine,
  useLiveLocation,
  useSearchParam,
  useStrings,
  useWindow,
  type MenuEntry,
  formatTime,
} from '@kit';
import { hostEnv } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { closeLanded, closeLock, closeTicket, replyLock, stopTracking, useCloseWait, useHeld, useStopping, useThread, type CloseResult, type SendResult } from '../data';
import { closedForGood, noAccessOf, type Ticket } from '../logic';
import strings from '../strings.en.json';
import { AttemptBanner, answerOwed } from './Attempt';
import { MessageItem } from './Message';
import { ReplyBox, type ReplyEnd } from './ReplyBox';
import desk from './desk.module.css';
import s from './parts.module.css';
import { CategoryMark } from './CategoryMark';
import { CategoryWord, TicketStatus } from './Status';
import { busyUntil, refusalWords } from './words';

// The kit's one clock format (the Hub language; "—" for a time that does not read).
const clock = (ms: number): string => formatTime(ms);
/** A refused close as the send words take it: its verdict and its wait. */
const sendOf = (r: Exclude<CloseResult, { outcome: 'done' }>): SendResult => ({ verdict: r.verdict ?? 'other', ...(r.retryAfterMs !== undefined ? { retryAfterMs: r.retryAfterMs } : {}) });

/** On the web: the whole message is in sight already, above the reply box and a phone's bar. A short ticket then opens at its
 *  top, with its subject and the way back. */
function inSight(el: HTMLElement): boolean {
  if (hostEnv().browserPage !== true) return false;
  const box = el.getBoundingClientRect();
  const foot = el.closest('section')?.querySelector('footer')?.getBoundingClientRect().top ?? Infinity;
  return box.height > 0 && box.top >= 0 && box.bottom <= Math.min(foot, window.innerHeight - 90);
}

export function Thread({
  id,
  onBack,
  onNewTicket,
  onUnsent,
  covered = false,
}: {
  id: string;
  onBack: () => void;
  onNewTicket: (followUp?: Ticket, unsent?: string) => void;
  /** Whether a refused reply's text waits here: the page asks before it goes. */
  onUnsent: (waits: boolean) => void;
  covered?: boolean;
}) {
  const t = useStrings(strings);
  const isBrowser = hostEnv().browserPage === true;
  const th = useThread(id, { paused: covered });
  const [end, setEnd] = useState<{ id: string; end: ReplyEnd; text: string } | null>(null);
  const [confirm, setConfirm] = useWindow('close-ticket');
  const [, setWin] = useSearchParam('win');
  const location = useLiveLocation();
  const [closing, setClosing] = useState<CloseResult | null>(null);
  // When a close refused busy may be sent again: taken at its answer, so the banner names that one time on every draw.
  // Per account and ticket, outside this thread: leaving the ticket and coming back keeps it.
  const [closeTill, setCloseTill] = useCloseWait(id);
  const [checking, setChecking] = useState(false);
  const [closeHint, setCloseHint] = useState<{ open: boolean; at: number } | null>(null);
  const [closingNow, setClosingNow] = useState(false);
  const heldClose = useHeld(closeLock(id))[0];
  const closeStopping = useStopping(heldClose?.id ?? '');
  // A close refused busy is not sent again before the time its answer named: the confirm stays off until then, and the
  // wait ends by itself at that time (the refusal's words go with it).
  useEffect(() => {
    if (closeTill === undefined) return undefined;
    const timer = setTimeout(() => {
      setCloseTill(undefined);
      setClosing((c) => (c && c.outcome === 'failed' && c.verdict === 'busy' ? null : c));
    }, Math.max(0, closeTill - Date.now()));
    return () => clearTimeout(timer);
  }, [closeTill, setCloseTill]);
  const closeWait = closeTill !== undefined && Date.now() < closeTill;
  const heldReplies = useHeld(replyLock(id));
  const ended = end?.id === id ? end.end : null;
  // The reply this ticket refused for good: its box is gone, so its text waits here for the new ticket. Leaving before
  // that asks first (the page asks: view.tsx); once the new ticket has the text, the question is that drawer's own.
  const unsent = end?.id === id && end.text !== '' ? end.text : undefined;
  const [handed, setHanded] = useState(false);
  const goOn = (followUp?: Ticket) => {
    setHanded(true);
    onNewTicket(followUp, unsent);
  };
  const waits = unsent !== undefined && !handed;
  useEffect(() => {
    onUnsent(waits);
    return () => onUnsent(false);
  }, [waits, onUnsent]);
  // The reply box holds unsent words: a read the person did not ask for (the minute re-read) never takes the box away.
  const [drafting, setDrafting] = useState(false);
  const ticket = th.ticket;
  // Back or a different ticket can take the question away before the close answers.
  const sameQuestion = useCallback(() => {
    const { pathname, searchStr } = location();
    const params = new URLSearchParams(searchStr);
    return pathname === '/support' && params.get('sel') === id && params.get('win') === 'close-ticket';
  }, [id, location]);
  const unavailable = ticket?.status === 'closed' || !!heldClose || covered;
  useEffect(() => {
    // Replace an obsolete question so Back cannot keep landing on it.
    if (confirm && unavailable && !closingNow && sameQuestion()) setWin(undefined, { replace: true, keepScroll: true });
  }, [confirm, unavailable, closingNow, sameQuestion, setWin]);

  // Each message's element, by id: the thread brings one into view (the newest once it first loads, a possible match
  // of a reply that may have gone through).
  const items = useRef(new Map<string, HTMLLIElement>());
  const itemRef = useCallback((mid: string) => (el: HTMLLIElement | null) => {
    if (el) items.current.set(mid, el);
    else items.current.delete(mid);
  }, []);
  const newest = th.messages[th.messages.length - 1]?.id;
  const opened = useRef(false);
  // Opening a ticket shows its newest message, not the oldest loaded one: once, when the first page has loaded and laid
  // out (a second pass after the reply box and banners under it have their height). Show older never moves the view.
  // A banner above the messages (a close or a reply that may have gone through, with its Check again) is what the
  // ticket opens on instead: the jump would scroll it out of view.
  const bannerAbove = !!heldClose || !!closing || (!!th.ticket && closedForGood(th.ticket) && heldReplies.some(answerOwed));
  useEffect(() => {
    if (opened.current || newest === undefined) return undefined;
    if (bannerAbove) {
      opened.current = true;
      return undefined;
    }
    const go = () => {
      const el = items.current.get(newest);
      if (el && !inSight(el)) el.scrollIntoView?.({ block: 'start' });
    };
    const first = setTimeout(go, 0);
    const again = setTimeout(() => {
      go();
      opened.current = true;
    }, 120);
    return () => {
      clearTimeout(first);
      clearTimeout(again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the newest message is first known
  }, [newest]);
  // A message to bring into view (a possible match): shown once it is on screen; when it is not loaded yet the thread
  // reads its latest page again first.
  const [want, setWant] = useState<string | null>(null);
  const asked = useRef<string | null>(null);
  const { refetch } = th;
  useEffect(() => {
    if (want === null) return undefined;
    const el = items.current.get(want);
    if (!el) {
      if (asked.current !== want) {
        asked.current = want;
        void refetch();
      }
      return undefined;
    }
    // As on open: once laid out, and again once a message that just arrived has its height.
    const first = setTimeout(() => el.scrollIntoView?.({ block: 'start' }), 0);
    const again = setTimeout(() => {
      el.scrollIntoView?.({ block: 'start' });
      setWant(null);
    }, 120);
    return () => {
      clearTimeout(first);
      clearTimeout(again);
    };
  }, [want, th.messages, refetch]);
  const showMessage = useCallback((mid: string) => {
    asked.current = null;
    setWant(mid);
  }, []);

  const err = th.error as { code?: string | null; status?: number | null } | null;
  const no = err ? noAccessOf(err.code, err.status) : null;
  if (no) return <NoAccessState body={t(`access.${no}`)} signOut />;
  const gone = !!err && (err.code === 'SUPPORT_TICKET_NOT_FOUND' || err.status === 404);
  // A first read that failed for another reason (the network, a busy server) is not absence: it says the ticket did
  // not load and offers Try again, never "not found" with only Back.
  if (!ticket && err && !gone) return <ErrorState title={t('thread.readFailed')} error={th.error} onRetry={() => void th.refetch()} secondary={<BackButton onPress={onBack}>{t('action.back')}</BackButton>} />;
  if (!ticket && th.isPending && !gone) return <Skeleton variant="detail" rows={6} />;
  if (gone || !ticket || ended === 'notFound') {
    const back = <BackButton onPress={onBack}>{t('action.back')}</BackButton>;
    if (unsent === undefined) return <EmptyState icon="not-found" title={t('thread.notFound')} action={back} />;
    return (
      <EmptyState
        icon="not-found"
        title={t('thread.notFound')}
        body={t('thread.unsent')}
        action={
          <Button variant="primary" icon="plus" onPress={() => goOn()}>
            {t('action.new')}
          </Button>
        }
        secondary={back}
      />
    );
  }

  // Closed for good under an unsent reply (seen on a re-read): the box and its words stay until Send has its answer.
  const forGood = (closedForGood(ticket) && !drafting) || ended === 'closedForGood';
  const cap = ended === 'messageCap';
  const canClose = !unavailable;
  const menu: MenuEntry[] = [
    ...(canClose ? [{ id: 'close', label: t('action.close'), icon: 'x' as const, opens: true, onAction: () => setConfirm(true) }] : []),
    { id: 'copy', label: t('action.copyRef'), icon: 'copy' as const, copy: ticket.id, onAction: () => undefined },
  ];
  const doClose = async () => {
    if (!confirm || closingNow || closeWait || !canClose || !sameQuestion()) return;
    setClosingNow(true);
    setCloseHint(null);
    try {
      const r = await closeTicket(ticket.id);
      const answeredAt = Date.now();
      setClosing(r.outcome === 'done' ? null : r);
      setCloseTill(r.outcome === 'failed' && r.verdict === 'busy' ? busyUntil(sendOf(r), answeredAt) : undefined);
      if (sameQuestion()) setWin(undefined, { replace: true, keepScroll: true });
    } finally {
      setClosingNow(false);
    }
  };
  const checkClose = async (h: NonNullable<typeof heldClose>) => {
    setChecking(true);
    try {
      const landed = await closeLanded(h);
      if (landed === true) {
        setClosing(null);
        setCloseHint(null);
      } else setCloseHint({ open: landed === false, at: Date.now() });
    } finally {
      setChecking(false);
    }
  };
  // The wait is said once on screen: while the Close question is open it is the reason beside its disabled Confirm, so
  // the banner under it says only that the ticket was not closed (never the kit's general sentence for the error, which
  // names another wait); with the question shut the banner names the wait.
  const closeWords = closing && closing.outcome === 'failed' && closing.verdict ? (confirm && closeWait ? t('close.notClosed') : refusalWords(t, sendOf(closing), Date.now(), closeTill)) : null;

  return (
    <>
      <DetailPage
        titleWraps
        header={{
          title: ticket.subject,
          leading: <CategoryMark category={ticket.category} />,
          // Category and status sit together on the header's meta line (Copy reference lives in the ⋯ menu).
          subtitle: (
            <>
              <CategoryWord category={ticket.category} />
              <TicketStatus ticket={ticket} />
            </>
          ),
          // The line over Send says "or close the ticket": the way to do it is in sight, not only in the ⋯ menu.
          actions: isBrowser && canClose ? <span className={desk.close}><Button size="sm" chip={false} onPress={() => setConfirm(true)}>{t('action.close')}</Button></span> : undefined,
        }}
        menu={menu}
        // The kit DetailFooter, whatever the state: the reply box draws one (its field over Send). With no reply box the
        // footer says why on its notice line and its button is the way on, so it is the filled one (the page header's New
        // ticket is quiet while a ticket is open). At the message cap, and with a reply the ticket refused, it starts a
        // follow-up of this ticket, and says so.
        footer={
          forGood || cap ? (
            <DetailFooter notice={t(forGood ? 'thread.closedForGood' : 'thread.messageCap')} {...(unsent !== undefined ? { body: <StatusLine>{t('thread.unsent')}</StatusLine> } : {})}>
              <Button variant="primary" icon="plus" onPress={() => goOn(cap || unsent !== undefined ? ticket : undefined)}>
                {t(cap || unsent !== undefined ? 'action.followUp' : 'action.new')}
              </Button>
            </DetailFooter>
          ) : (
            <ReplyBox ticket={ticket} onEnd={(e, text) => setEnd({ id, end: e, text })} onShowMessage={showMessage} onDraft={setDrafting} />
          )
        }
      >
        {/* Hidden only beside the dialog that sent it, which stays up, busy, until the answer. Back on this ticket after
            leaving, nothing else would say a close is out. */}
        {heldClose && (answerOwed(heldClose) || !closingNow || !confirm) && (
          <OutcomeBanner
            kind="pending"
            // A close has its own title: the reply's "This may have gone through" would read as a message sent.
            title={t('close.pendingTitle')}
            {...(closing?.outcome === 'pending' ? { error: closing.error } : {})}
            known={closeHint ? t(closeHint.open ? 'close.stillOpen' : 'close.readFailed', { time: clock(closeHint.at) }) : t('close.unknown')}
            checkLine={t('close.checkLine')}
            onCheck={() => void checkClose(heldClose)}
            checking={checking}
            dismissing={closeStopping}
            attempt={heldClose.incarnation}
            onDismiss={() => {
              void stopTracking(heldClose).then((freed) => {
                if (freed) setClosing(null);
              });
            }}
            /* noDetails: a held close is read from storage (another tab, a reload); this tab's lost answer passes its error above */
          />
        )}
        {/* On the terminal, a closed/capped ticket has no reply box so held replies stay above the messages. */}
        {!isBrowser && (forGood || cap) && heldReplies.filter(answerOwed).map((h) => <AttemptBanner key={h.id} held={h} onShowMessage={showMessage} />)}
        {closing && closing.outcome !== 'pending' && closing.outcome !== 'done' && (
          <OutcomeBanner kind={closing.outcome === 'failed' ? 'failed' : closing.outcome} {...(closeWords ? { body: closeWords } : {})} error={closing.error} attempt={closing} onDismiss={() => setClosing(null)} />
        )}
        {th.olderError && <ErrorState size="compact" title={t('thread.olderFailed')} error={th.olderError} onRetry={th.showOlder} />}
        {/* Above the first message shown: how many are shown and a way to older ones, or a quiet start divider. */}
        {th.hasOlder ? (
          !th.olderError && (
            <Row gap={2} wrap align="center" justify="center">
              <RowNote>{t('thread.newest', { count: th.messages.length })}</RowNote>
              <Button size="sm" variant="ghost" onPress={th.showOlder} busy={th.loadingOlder}>
                {t('action.showOlder')}
              </Button>
            </Row>
          )
        ) : (
          th.olderLoaded && (
            <Row justify="center">
              <RowNote>{t('thread.startDivider')}</RowNote>
            </Row>
          )
        )}
        <ol className={s.messages}>
          {th.messages.map((m) => (
            <MessageItem key={m.seq} m={m} itemRef={itemRef(m.id)} />
          ))}
        </ol>
        {/* On the web, unconfirmed replies sit directly at the end of the thread rather than wedged into the footer. */}
        {isBrowser && heldReplies.filter(answerOwed).map((h) => (
          <AttemptBanner key={h.id} held={h} onShowMessage={showMessage} showDraft />
        ))}
      </DetailPage>
      <ConfirmDialog
        overlayId="support-close"
        sign="headset"
        isOpen={confirm && (closingNow || canClose)}
        onOpenChange={setConfirm}
        title={t('close.title')}
        body={t('close.body')}
        confirmLabel={t('close.confirm')}
        confirmDisabled={closingNow || closeWait}
        // Keep the original deadline and its UTC explanation. On a remount only the stored time is available.
        {...(closeWait && closeTill !== undefined ? {
          confirmDisabledReason: refusalWords(t,
            closing?.outcome === 'failed' && closing.verdict === 'busy' ? sendOf(closing) : { verdict: 'busy', retryAfterMs: Math.max(0, closeTill - Date.now()) },
            Date.now(), closeTill) ?? undefined,
        } : {})}
        busy={closingNow}
        onConfirm={() => void doClose()}
      >
        <Facts layout="plain" items={[{ label: t('col.subject'), value: ticket.subject }]} />
      </ConfirmDialog>
    </>
  );
}

